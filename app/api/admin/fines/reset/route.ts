import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { lateFine, LATE_FINE_INCLUDE } from "@/lib/late-fines";

/** POST /api/admin/fines/reset — work out every unpaid late fine again, as a return would. */
export async function POST() {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // With fines off every amount would become 0, which would wipe what members still owe
    const enabled = await prisma.settings.findUnique({ where: { key: "FINES_ENABLED" } });
    if (enabled?.value === "false") {
      return NextResponse.json({ error: "Fines are turned off, so there is nothing to recalculate" }, { status: 409 });
    }

    // A lost book has no return date to count to, so its late fine stays as it was
    const unpaidFines = await prisma.fine.findMany({
      where:   { status: "UNPAID", type: "LATE_FEE", loan: { status: { not: "LOST" } } },
      include: { loan: { include: LATE_FINE_INCLUDE } },
    });

    let updatedCount = 0;

    for (const fine of unpaidFines) {
      const { daysLate, amount } = await lateFine(fine.loan, fine.loan.returnDate ?? new Date());
      if (amount === fine.amount && daysLate === fine.daysLate) continue;

      // Skipped if it was paid in the meantime
      const { count } = await prisma.fine.updateMany({
        where: { id: fine.id, status: "UNPAID" },
        data:  { amount, daysLate },
      });
      updatedCount += count;
    }

    return NextResponse.json({
      success: true,
      updatedCount,
      message: `Recalculated ${updatedCount} unpaid late fine${updatedCount !== 1 ? "s" : ""}`,
    });
  } catch (error) {
    console.error("Error resetting fines:", error);
    return NextResponse.json({ error: "Failed to reset fines" }, { status: 500 });
  }
}
