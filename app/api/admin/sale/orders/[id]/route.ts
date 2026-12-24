import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { z } from "zod";
import type { Prisma, SaleOrder, SaleOrderStatus } from "@prisma/client";
import { lockSales, STAFF_ORDER_INCLUDE } from "@/lib/sale-orders";
import { logActivity, actorFromSession, Actions } from "@/lib/activity-log";
import { notifyOrder, type OrderMessage } from "@/lib/order-messages";

const schema = z.object({
  action:          z.enum(["confirm_payment", "prepare", "ready_for_pickup", "ship", "complete", "cancel", "approve_return", "decline_return", "refund"]),
  staffNote:       z.string().optional(),
  // ship fields
  logisticsCompany: z.string().optional(),
  trackingNumber:   z.string().optional(),
  expectedDelivery: z.string().optional(),   // ISO date string
  // refund
  refundNote:      z.string().optional(),
  cancelReason:    z.string().optional(),
});

/** Rolls the whole step back when a copy can't be sold any more. */
class CopyChanged extends Error {
  constructor(public title: string, public copy: number) {
    super(`"${title}" copy #${copy} is no longer marked for sale. Set it back to For Sale, or cancel this order.`);
  }
}

type Action = z.infer<typeof schema>["action"];

const NEXT_STATUS: Record<Action, SaleOrderStatus> = {
  confirm_payment:  "PAYMENT_CONFIRMED",
  prepare:          "PREPARING",
  ready_for_pickup: "READY_FOR_PICKUP",
  ship:             "SHIPPED",
  complete:         "COMPLETED",
  cancel:           "CANCELLED",
  approve_return:   "RETURNED",
  decline_return:   "COMPLETED",
  refund:           "REFUNDED",
};

/** The stages an order may be in for each action. */
function allowedFrom(action: Action, order: Pick<SaleOrder, "deliveryType" | "paymentMethod">): SaleOrderStatus[] {
  const pickup = order.deliveryType === "PICKUP";
  switch (action) {
    case "confirm_payment":  return ["PAYMENT_SUBMITTED"];
    // Cash is paid when the books are collected, so preparing doesn't wait for it
    case "prepare":          return order.paymentMethod === "cash_on_pickup" ? ["PENDING_PAYMENT", "PAYMENT_CONFIRMED"] : ["PAYMENT_CONFIRMED"];
    case "ready_for_pickup": return pickup ? ["PREPARING"] : [];
    case "ship":             return pickup ? [] : ["PREPARING"];
    case "complete":         return ["READY_FOR_PICKUP", "SHIPPED", "DELIVERED"];
    case "cancel":           return ["PENDING_PAYMENT", "PAYMENT_SUBMITTED", "PAYMENT_CONFIRMED", "PREPARING", "READY_FOR_PICKUP", "SHIPPED"];
    case "approve_return":
    case "decline_return":   return ["RETURN_REQUESTED"];
    case "refund":           return ["RETURN_REQUESTED", "RETURNED"];
  }
}

/**
 * PATCH /api/admin/sale/orders/[id]
 * Staff moves an order one step along its lifecycle. Steps out of order are refused.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session || !can(session.user?.role, "STAFF"))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id }   = await params;
  const body     = await request.json().catch(() => ({}));
  const parsed   = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues.map((e) => e.message).join(", ") }, { status: 400 });

  const order = await prisma.saleOrder.findUnique({
    where:   { id },
    include: {
      items:     { select: { copyId: true, bookId: true, copy: { select: { copyNumber: true } }, book: { select: { title: true } } } },
      memberRel: { select: { id: true, name: true } },
      branch:    { select: { name: true } },
    },
  });
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });

  const { action, staffNote, logisticsCompany, trackingNumber, expectedDelivery, refundNote, cancelReason } = parsed.data;
  const updateData: Prisma.SaleOrderUpdateManyMutationInput = { status: NEXT_STATUS[action] };
  if (staffNote) updateData.staffNote = staffNote;

  if (action === "confirm_payment" || (action === "complete" && !order.paidAt)) {
    updateData.paidAt = new Date();
  }

  if (action === "cancel") {
    updateData.cancelledAt  = new Date();
    updateData.cancelReason = cancelReason ?? "Cancelled by staff";
  }

  if (action === "ship") {
    if (!logisticsCompany) return NextResponse.json({ code: "NEED_COMPANY", error: "logisticsCompany is required" }, { status: 400 });
    updateData.logisticsCompany = logisticsCompany;
    updateData.trackingNumber   = trackingNumber ?? null;
    updateData.expectedDelivery = expectedDelivery ? new Date(expectedDelivery) : null;
    updateData.shippedAt        = new Date();
  }

  const problem = await prisma.$transaction(async (tx) => {
    await lockSales(tx);

    // Matching on the current stage also stops two librarians doing the same step twice
    const { count } = await tx.saleOrder.updateMany({
      where: { id, status: { in: allowedFrom(action, order) } },
      data:  updateData,
    });
    if (count === 0) return { code: "WRONG_STAGE", error: "This step isn't possible at the order's current stage. The order may have changed, so refresh and check it." };

    // Completing sells the copies; a refund puts them back on sale
    const move = action === "complete" ? { from: "FOR_SALE", to: "SOLD",     type: "SOLD",          notes: `Order ${order.orderNumber}` } as const
               : action === "refund"   ? { from: "SOLD",     to: "FOR_SALE", type: "SALE_RETURNED", notes: `Refund for order ${order.orderNumber}. ${refundNote ?? ""}`.trim() } as const
               : null;
    if (!move) return null;

    for (const item of order.items) {
      const moved = await tx.bookCopy.updateMany({
        where: { id: item.copyId, status: move.from },
        data:  { status: move.to },
      });
      if (moved.count === 0) {
        // Someone changed the copy by hand. Selling it anyway would hide that; for a refund
        // the money still goes back, and the copy keeps the status staff gave it.
        if (action === "refund") continue;
        throw new CopyChanged(item.book.title, item.copy.copyNumber);
      }
      await tx.stockMovement.create({
        data: {
          copyId:     item.copyId,
          bookId:     item.bookId,
          type:       move.type,
          fromStatus: move.from,
          toStatus:   move.to,
          notes:      move.notes,
          actorId:    session.user?.id   ?? null,
          actorName:  session.user?.name ?? null,
        },
      });
    }
    return null;
  }).catch((e) => {
    if (e instanceof CopyChanged) return { code: "COPY_CHANGED", title: e.title, copy: e.copy, error: e.message };
    throw e;
  });
  if (problem) return NextResponse.json(problem, { status: 409 });

  const actionMap: Record<string, string> = {
    confirm_payment: Actions.SALE_PAYMENT_CONFIRMED,
    ship:            Actions.SALE_ORDER_SHIPPED,
    complete:        Actions.SALE_ORDER_COMPLETED,
    cancel:          Actions.SALE_ORDER_CANCELLED,
    refund:          Actions.SALE_REFUNDED,
  };
  if (actionMap[action]) {
    await logActivity(actorFromSession(session), actionMap[action], {
      entityType: "SaleOrder",
      entityId:   id,
      entityName: order.orderNumber,
    });
  }

  // ── Telegram notification (fire-and-forget) ──────────────────────────────
  const messages: Record<Action, OrderMessage | null> = {
    confirm_payment:  { type: "confirmed" },
    prepare:          { type: "preparing" },
    ready_for_pickup: { type: "ready", branch: order.branch?.name ?? null },
    ship:             { type: "shipped", company: logisticsCompany ?? "", tracking: trackingNumber, expected: expectedDelivery ? new Date(expectedDelivery) : null },
    complete:         { type: "completed" },
    cancel:           { type: "cancelled", reason: cancelReason },
    approve_return:   { type: "returnApproved" },
    decline_return:   null,
    refund:           { type: "refunded" },
  };
  const message = messages[action];
  if (message) void notifyOrder(order.memberRel, order, message);
  // ─────────────────────────────────────────────────────────────────────────

  const updated = await prisma.saleOrder.findUnique({ where: { id }, include: STAFF_ORDER_INCLUDE });
  return NextResponse.json(updated);
}
