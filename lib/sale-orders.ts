import type { Prisma, SaleOrderStatus } from "@prisma/client";

/**
 * Orders that still have a claim on their copies. A copy keeps the FOR_SALE status until its
 * order is completed, so "can this be bought?" must also ask whether an open order holds it.
 * Cancelled and refunded orders release the copy; a completed one has marked it SOLD.
 */
export const OPEN_ORDER_STATUSES: SaleOrderStatus[] = [
  "PENDING_PAYMENT", "PAYMENT_SUBMITTED", "PAYMENT_CONFIRMED", "PREPARING",
  "READY_FOR_PICKUP", "SHIPPED", "DELIVERED", "RETURN_REQUESTED", "RETURNED",
];

/** Stored as the cancel reason, and shown in the reader's own language. */
export const NOT_PAID_IN_TIME = "Not paid in time";

/** Hours a bank-transfer order may stay unpaid (BOOK_SALE_UNPAID_HOURS). 0 means forever. */
export function unpaidHours(setting: string | undefined): number {
  const hours = Number(setting ?? "24");
  return Number.isFinite(hours) && hours > 0 ? hours : 0;
}

/** Copies a buyer can really have: for sale, and not in anyone's open order. */
export const BUYABLE_COPY = {
  status:         "FOR_SALE",
  saleOrderItems: { none: { order: { status: { in: OPEN_ORDER_STATUSES } } } },
} satisfies Prisma.BookCopyWhereInput;

/**
 * Makes sales wait for each other until the transaction ends. Call it before checking copies
 * or taking an order number, so two buyers can't get the same copy or the same number.
 */
export async function lockSales(tx: Prisma.TransactionClient): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('pvd-library:sale-orders'))`;
}

/** Next order number, like SO-2026-0042. Only safe after lockSales(). */
export async function nextOrderNumber(tx: Prisma.TransactionClient): Promise<string> {
  const [{ last }] = await tx.$queryRaw<{ last: number }[]>`
    SELECT COALESCE(MAX(SUBSTRING("orderNumber" FROM '([0-9]+)$')::int), 0)::int AS last FROM "SaleOrder"`;
  return `SO-${new Date().getFullYear()}-${String(last + 1).padStart(4, "0")}`;
}

/** Everything the staff order panel shows. */
export const STAFF_ORDER_INCLUDE = {
  memberRel: { select: { id: true, memberId: true, name: true, email: true, phone: true } },
  branch:    { select: { id: true, name: true } },
  items: {
    include: {
      book: { select: { id: true, title: true, coverImage: true, author: { select: { name: true } } } },
      copy: { select: { id: true, copyNumber: true, barcode: true } },
    },
  },
} satisfies Prisma.SaleOrderInclude;
