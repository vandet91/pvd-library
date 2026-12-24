import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";

/** GET /api/member/summary — the signed-in member's library card and reading totals. */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const member = await prisma.member.findUnique({
    where:  { userId: session.user.id },
    select: { id: true, memberId: true, name: true, memberType: true, joinDate: true, expireDate: true, isActive: true },
  });
  if (!member) return NextResponse.json({ error: "No member account linked" }, { status: 404 });

  const now       = new Date();
  const yearStart = new Date(now.getFullYear(), 0, 1);
  const onLoan    = { memberId: member.id, status: { in: ["ACTIVE" as const, "OVERDUE" as const] } };

  const [borrowed, overdue, readTotal, readThisYear, fines, nextDue] = await Promise.all([
    prisma.loan.count({ where: onLoan }),
    prisma.loan.count({ where: { ...onLoan, dueDate: { lt: now } } }),
    prisma.loan.count({ where: { memberId: member.id, status: "RETURNED" } }),
    prisma.loan.count({ where: { memberId: member.id, status: "RETURNED", returnDate: { gte: yearStart } } }),
    prisma.fine.aggregate({ where: { memberId: member.id, status: "UNPAID" }, _sum: { amount: true } }),
    prisma.loan.findFirst({
      where:   { ...onLoan, dueDate: { gte: now } },
      orderBy: { dueDate: "asc" },
      select:  { dueDate: true, book: { select: { title: true } } },
    }),
  ]);

  const { memberId, name, memberType, joinDate, expireDate } = member;
  return NextResponse.json({
    card: { memberId, name, memberType, joinDate, expireDate },
    stats: { borrowed, overdue, readTotal, readThisYear, unpaidFines: fines._sum.amount ?? 0 },
    nextDue: nextDue ? { title: nextDue.book.title, dueDate: nextDue.dueDate } : null,
  });
}
