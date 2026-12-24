import { calculateFineWithCalendar } from "@/lib/calendar";
import { resolveCirculationRule } from "@/lib/circulation-rules";

/** What a loan must include so its fine can be worked out. */
export const LATE_FINE_INCLUDE = {
  member: { select: { memberType: true } },
  book:   { select: { materialType: true } },
} as const;

interface FinableLoan {
  loanType: string;
  dueDate:  Date;
  branchId: string | null;
  member:   { memberType: string };
  book:     { materialType: string };
}

/**
 * The late fine for a loan returned on `returnDate`.
 *
 * The only place late fines are worked out: returns, reminders, the fine reset and the database
 * cleanup all use it, so they always agree. The daily rate comes from the matching circulation
 * rule, else from Settings, and is 0 while fines are turned off. Closed days aren't counted.
 * Books read in the library (IN_LIBRARY) can be late but are never fined.
 */
export async function lateFine(loan: FinableLoan, returnDate: Date): Promise<{ daysLate: number; amount: number }> {
  const rule = await resolveCirculationRule({
    memberType:   loan.member.memberType,
    materialType: loan.book.materialType,
    branchId:     loan.branchId,
  });
  return calculateFineWithCalendar(loan.dueDate, returnDate, loan.loanType === "IN_LIBRARY" ? 0 : rule.finePerDay);
}
