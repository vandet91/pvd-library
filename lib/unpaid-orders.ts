import { prisma } from "@/lib/prisma";
import { logActivity, Actions } from "@/lib/activity-log";
import { TELEGRAM_ENABLED } from "@/lib/telegram";
import { notifyOrder } from "@/lib/order-messages";
import { lockSales, NOT_PAID_IN_TIME, unpaidHours } from "@/lib/sale-orders";

const HOUR = 3_600_000;

/** Online bank-transfer orders the library hasn't received a payment proof for. */
const UNPAID = { status: "PENDING_PAYMENT", saleChannel: "ONLINE", paymentMethod: "qr" } as const;

async function hoursToPay(): Promise<number> {
  const setting = await prisma.settings.findUnique({ where: { key: "BOOK_SALE_UNPAID_HOURS" } });
  return unpaidHours(setting?.value);
}

/**
 * Cancels online bank-transfer orders whose payment proof didn't arrive in time, which puts
 * their books back on sale. Cash orders are paid at pickup, so they are left alone.
 * Runs every few minutes from instrumentation.ts. Returns how many orders it cancelled.
 */
export async function cancelUnpaidOrders(): Promise<number> {
  const hours = await hoursToPay();
  if (!hours) return 0;

  const unpaid = { ...UNPAID, createdAt: { lt: new Date(Date.now() - hours * HOUR) } };
  const orders = await prisma.saleOrder.findMany({
    where:  unpaid,
    select: { id: true, orderNumber: true, total: true, currency: true, memberRel: { select: { id: true, name: true } } },
  });

  let cancelled = 0;
  for (const order of orders) {
    // Checked again in the update itself: the member may have sent the proof a moment ago
    const { count } = await prisma.saleOrder.updateMany({
      where: { ...unpaid, id: order.id },
      data:  { status: "CANCELLED", cancelledAt: new Date(), cancelReason: NOT_PAID_IN_TIME },
    });
    if (count === 0) continue;
    cancelled++;

    await logActivity(null, Actions.SALE_ORDER_CANCELLED, {
      entityType: "SaleOrder",
      entityId:   order.id,
      entityName: order.orderNumber,
      detail:     { reason: NOT_PAID_IN_TIME, hours },
    });
    void notifyOrder(order.memberRel, order, { type: "cancelled", reason: NOT_PAID_IN_TIME });
  }
  return cancelled;
}

/**
 * Reminds members on Telegram when a quarter of their time to pay is left. Each order gets one
 * reminder: the activity log entry is written first and stops a second one.
 * Returns how many reminders went out.
 */
export async function remindUnpaidOrders(): Promise<number> {
  if (!TELEGRAM_ENABLED) return 0;
  const enabled = await prisma.settings.findUnique({ where: { key: "TELEGRAM_NOTIFICATIONS_ENABLED" } });
  if (enabled?.value === "false") return 0;
  const hours = await hoursToPay();
  if (!hours) return 0;

  const now    = Date.now();
  const orders = await prisma.saleOrder.findMany({
    where: {
      ...UNPAID,
      createdAt: { gt: new Date(now - hours * HOUR), lte: new Date(now - hours * 0.75 * HOUR) },
      memberRel: { telegramChatId: { not: null } },
    },
    select: { id: true, orderNumber: true, total: true, currency: true, createdAt: true, memberRel: { select: { id: true, name: true } } },
  });

  let sent = 0;
  for (const order of orders) {
    if (!order.memberRel) continue;
    const first = await prisma.$transaction(async (tx) => {
      await lockSales(tx);
      const entry = { action: Actions.SALE_PAYMENT_REMINDER, entityType: "SaleOrder", entityId: order.id };
      if (await tx.activityLog.count({ where: entry })) return false;
      // They may have paid or cancelled since the list was read
      if (!await tx.saleOrder.count({ where: { id: order.id, ...UNPAID } })) return false;
      await tx.activityLog.create({ data: { ...entry, entityName: order.orderNumber } });
      return true;
    });
    if (!first) continue;
    const hoursLeft = hours - (now - order.createdAt.getTime()) / HOUR;
    await notifyOrder(order.memberRel, order, { type: "reminder", hoursLeft });
    sent++;
  }
  return sent;
}
