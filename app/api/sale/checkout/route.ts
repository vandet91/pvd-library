import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { z } from "zod";
import { logActivity, actorFromSession, Actions } from "@/lib/activity-log";
import { saveMemberLanguage } from "@/lib/bot-texts";
import { notifyOrder } from "@/lib/order-messages";
import { notifyAdmin, tg } from "@/lib/telegram";
import { lockSales, nextOrderNumber, OPEN_ORDER_STATUSES } from "@/lib/sale-orders";

const schema = z.object({
  deliveryType:    z.enum(["PICKUP", "DELIVERY"]),
  branchId:        z.string().optional(),          // required if PICKUP
  deliveryAddress: z.string().optional(),          // required if DELIVERY
  paymentMethod:   z.enum(["qr", "cash_on_pickup"]),
  memberNote:      z.string().optional(),
  language:        z.string().max(10).optional(),  // the member's site language, for Telegram messages
});

/**
 * POST /api/sale/checkout
 * Creates a SaleOrder from the member's cart.
 * Cart items are cleared. Copies stay FOR_SALE until the order is completed, but no one
 * else can buy them while the order is open (see lib/sale-orders).
 */
export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body   = await request.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues.map((e) => e.message).join(", ") }, { status: 400 });

  const { deliveryType, branchId, deliveryAddress, paymentMethod, memberNote, language } = parsed.data;

  if (deliveryType === "PICKUP" && !branchId)
    return NextResponse.json({ error: "branchId is required for pickup" }, { status: 400 });
  if (deliveryType === "DELIVERY" && !deliveryAddress)
    return NextResponse.json({ error: "deliveryAddress is required for delivery" }, { status: 400 });

  // Sale enabled?
  const saleSetting = await prisma.settings.findUnique({ where: { key: "BOOK_SALE_ENABLED" } });
  if (saleSetting?.value !== "true")
    return NextResponse.json({ code: "SALE_OFF", error: "Book sale is not enabled" }, { status: 403 });

  // Only accept what the library offers: the page hides the rest, but a request can still ask for it
  const offered = Object.fromEntries((await prisma.settings.findMany({
    where: { key: { in: ["BOOK_SALE_PAYMENT_METHODS", "BOOK_SALE_DELIVERY_ENABLED", "BOOK_SALE_PICKUP_ENABLED"] } },
  })).map((r) => [r.key, r.value]));
  const methods = (offered.BOOK_SALE_PAYMENT_METHODS ?? "qr").split(",").map((m) => m.trim());
  if ((deliveryType === "PICKUP" ? offered.BOOK_SALE_PICKUP_ENABLED : offered.BOOK_SALE_DELIVERY_ENABLED) === "false")
    return NextResponse.json({ code: `${deliveryType}_OFF`, error: `${deliveryType === "PICKUP" ? "Pickup" : "Home delivery"} is not available` }, { status: 400 });
  if (!methods.includes(paymentMethod) || (paymentMethod === "cash_on_pickup" && deliveryType !== "PICKUP"))
    return NextResponse.json({ code: "METHOD_OFF", error: "This payment method is not available for your order" }, { status: 400 });

  const member = await prisma.member.findFirst({
    where: { userId: session.user?.id ?? "" },
    select: { id: true, name: true },
  });
  if (!member) return NextResponse.json({ error: "Member not found" }, { status: 404 });

  // Load settings for shipping fee, tax rate, currency
  const [shippingFeeSetting, taxRateSetting, currencySetting] = await Promise.all([
    prisma.settings.findUnique({ where: { key: "BOOK_SALE_SHIPPING_FEE" } }),
    prisma.settings.findUnique({ where: { key: "BOOK_SALE_TAX_RATE" } }),
    prisma.settings.findUnique({ where: { key: "STOCK_CURRENCY" } }),
  ]);
  const shippingFee = deliveryType === "DELIVERY" ? parseFloat(shippingFeeSetting?.value ?? "2.00") : 0;
  const taxRate     = parseFloat(taxRateSetting?.value ?? "0") || 0;
  const currency    = currencySetting?.value ?? "USD";

  // Checking the copies and creating the order happen under one lock, so two buyers
  // pressing "Place order" together can't end up with the same copy or order number.
  const result = await prisma.$transaction(async (tx) => {
    await lockSales(tx);

    const cart = await tx.saleCart.findUnique({
      where:   { memberId: member.id },
      include: {
        items: {
          include: {
            copy: {
              select: {
                status: true, price: true,
                saleOrderItems: { where: { order: { status: { in: OPEN_ORDER_STATUSES } } }, select: { id: true }, take: 1 },
              },
            },
            book: { select: { title: true, price: true } },
          },
        },
      },
    });
    if (!cart || cart.items.length === 0)
      return { status: 400, problem: { code: "CART_EMPTY", error: "Your cart is empty" } };

    const titlesOf = (items: typeof cart.items) => items.map((i) => i.book.title).join(", ");

    const taken = cart.items.filter((i) => i.copy.status !== "FOR_SALE" || i.copy.saleOrderItems.length > 0);
    if (taken.length > 0) {
      const titles = titlesOf(taken);
      return { status: 409, problem: { code: "UNAVAILABLE", titles, error: `Some items are no longer available: ${titles}` } };
    }

    // A copy without its own price sells at the book's price, which is also what the
    // shop and the cart show.
    const priceOf  = (i: (typeof cart.items)[number]) => i.copy.price ?? i.book.price ?? 0;
    const unpriced = cart.items.filter((i) => priceOf(i) <= 0);
    if (unpriced.length > 0) {
      const titles = titlesOf(unpriced);
      return { status: 400, problem: { code: "NO_PRICE", titles, error: `Some items do not have a price set: ${titles}. Please contact the library.` } };
    }

    const subtotal  = cart.items.reduce((s, i) => s + priceOf(i), 0);
    const taxAmount = taxRate > 0 ? subtotal * (taxRate / 100) : 0;

    const order = await tx.saleOrder.create({
      data: {
        orderNumber:     await nextOrderNumber(tx),
        memberId:        member.id,
        deliveryType,
        branchId:        branchId        ?? null,
        deliveryAddress: deliveryAddress ?? null,
        paymentMethod,
        subtotal,
        taxAmount,
        shippingFee,
        total:           subtotal + taxAmount + shippingFee,
        currency,
        memberNote:      memberNote ?? null,
        items: {
          create: cart.items.map((i) => ({
            copyId:    i.copyId,
            bookId:    i.bookId,
            unitPrice: priceOf(i),
            currency,
          })),
        },
      },
      include: { items: true },
    });

    await tx.saleCartItem.deleteMany({ where: { cartId: cart.id } });

    return { order };
  });

  if (!result.order) return NextResponse.json(result.problem, { status: result.status });
  const { order } = result;

  await logActivity(actorFromSession(session), Actions.SALE_ORDER_CREATED, {
    entityType: "SaleOrder",
    entityId:   order.id,
    entityName: order.orderNumber,
    detail:     { total: order.total, currency, itemCount: order.items.length, deliveryType },
  });

  // Fire-and-forget Telegram notifications
  await saveMemberLanguage(member, language);
  void notifyOrder(member, order, { type: "placed", paymentMethod });
  notifyAdmin(tg.adminNewOrder(member.name, order.orderNumber, order.total, order.currency, deliveryType, paymentMethod)).catch(() => {});

  return NextResponse.json(order, { status: 201 });
}
