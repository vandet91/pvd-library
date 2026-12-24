import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { logActivity, actorFromSession, Actions } from "@/lib/activity-log";
import { tellMember } from "@/lib/member-messages";
import { checkRenewal, applyRenewal, RENEWAL_INCLUDE } from "@/lib/loan-renewal";

/**
 * POST /api/loans/[id]/renew — extend the due date using the circulation rule.
 * Staff may renew any loan; members may renew only their own.
 */
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const isStaff = can(session.user.role, "STAFF");

  const loan = await prisma.loan.findUnique({ where: { id }, include: RENEWAL_INCLUDE });

  // Same 404 for "missing" and "someone else's" so loan IDs can't be probed
  if (!loan || (!isStaff && loan.member.userId !== session.user.id))
    return NextResponse.json({ error: "Loan not found" }, { status: 404 });

  const check = await checkRenewal(loan, { selfService: !isStaff });
  if (!check.ok)
    return NextResponse.json({ error: check.error, code: check.code }, { status: 400 });

  const updated = await applyRenewal(loan, check.renewalDays);
  if (!updated)
    return NextResponse.json({ error: "This loan was just updated — please refresh" }, { status: 409 });

  await logActivity(actorFromSession(session), Actions.LOAN_RENEWED, {
    entityType: "Loan",
    entityId:   id,
    entityName: `${updated.book.title} — ${updated.member.name}`,
    detail:     { renewalCount: updated.renewalCount, newDueDate: updated.dueDate, selfService: !isStaff },
  });
  void tellMember({ id: updated.memberId, name: updated.member.name }, { type: "renewed", book: updated.book.title, due: updated.dueDate, count: updated.renewalCount });

  return NextResponse.json({ id: updated.id, dueDate: updated.dueDate, renewalCount: updated.renewalCount });
}
