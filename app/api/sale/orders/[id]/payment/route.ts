import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { z } from "zod";
import { notifyOrder } from "@/lib/order-messages";
import { notifyAdmin, tg } from "@/lib/telegram";

const schema = z.object({
  // Only a file from our own upload step, never a link the member typed in
  paymentProof: z.string().regex(/^\/uploads\/payment-proofs\/[0-9a-f-]{36}\.(jpe?g|png|gif|webp)$/, "Please upload your payment screenshot first"),
  paymentRef:   z.string().optional(),
});

/**
 * POST /api/sale/orders/[id]/payment
 * Member submits QR payment proof screenshot.
 * Transitions order from PENDING_PAYMENT → PAYMENT_SUBMITTED.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const member = await prisma.member.findFirst({
    where: { userId: session.user?.id ?? "" },
    select: { id: true, name: true },
  });
  if (!member) return NextResponse.json({ error: "Member not found" }, { status: 404 });

  const order = await prisma.saleOrder.findFirst({
    where: { id, memberId: member.id },
  });
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });

  if (order.status !== "PENDING_PAYMENT") {
    return NextResponse.json(
      { code: "NOT_PENDING", error: "Payment proof can only be submitted for orders pending payment." },
      { status: 400 },
    );
  }

  const body   = await request.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((e) => e.message).join(", ");
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  // The stage is checked again in the update, so a proof can't bring back an order that was
  // cancelled a moment ago and whose books may already be someone else's
  const { count } = await prisma.saleOrder.updateMany({
    where: { id, status: "PENDING_PAYMENT" },
    data: {
      status:       "PAYMENT_SUBMITTED",
      paymentProof: parsed.data.paymentProof,
      paymentRef:   parsed.data.paymentRef ?? null,
    },
  });
  if (count === 0) {
    return NextResponse.json(
      { code: "NOT_PENDING", error: "Payment proof can only be submitted for orders pending payment." },
      { status: 400 },
    );
  }

  const updated = await prisma.saleOrder.findUnique({
    where: { id },
    include: {
      branch: { select: { id: true, name: true, address: true, phone: true } },
      items: {
        include: {
          book: {
            select: {
              id: true, title: true, coverImage: true, isbn: true,
              author: { select: { name: true } },
            },
          },
          copy: { select: { id: true, copyNumber: true, barcode: true, condition: true } },
        },
      },
    },
  });

  // Notify member that proof was received + alert admin to confirm payment
  void notifyOrder(member, order, { type: "proofReceived" });
  notifyAdmin(tg.adminPaymentProof(member.name, order.orderNumber)).catch(() => {});

  return NextResponse.json(updated);
}
