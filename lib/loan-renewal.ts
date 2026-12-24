import { prisma } from "@/lib/prisma";
import { resolveCirculationRule } from "@/lib/circulation-rules";

/** Why a loan can't be renewed. The member UI translates these; staff see `error`. */
export type RenewalBlock =
  | "NOT_ACTIVE" | "IN_LIBRARY" | "OVERDUE" | "MAX_RENEWALS"
  | "RESTRICTED" | "WAITING_LIST" | "DISABLED";

export type RenewalCheck =
  | { ok: true;  renewalDays: number; renewalsLeft: number }
  | { ok: false; code: RenewalBlock; error: string };

interface RenewableLoan {
  status:       string;
  loanType:     string;
  dueDate:      Date;
  renewalCount: number;
  branchId:     string | null;
  bookId:       string;
  member: { memberType: string; restrictionStatus: string };
  book:   { materialType: string };
}

export const RENEWAL_INCLUDE = {
  member: { select: { memberType: true, restrictionStatus: true, userId: true } },
  book:   { select: { materialType: true } },
} as const;

const no = (code: RenewalBlock, error: string): RenewalCheck => ({ ok: false, code, error });

/**
 * Shared renewal policy for the staff desk and member self-service.
 *
 * `selfService` adds the checks staff are trusted to judge for themselves:
 * the library's on/off switch, account restrictions, and other people waiting.
 */
export async function checkRenewal(
  loan: RenewableLoan,
  { selfService }: { selfService: boolean },
): Promise<RenewalCheck> {
  if (loan.status === "RETURNED")
    return no("NOT_ACTIVE", "Cannot renew a returned loan");
  if (loan.status === "LOST")
    return no("NOT_ACTIVE", "Cannot renew a loan that was reported lost");
  if (loan.loanType === "IN_LIBRARY")
    return no("IN_LIBRARY", "In-library loans cannot be renewed — the book must be returned today");
  if (loan.dueDate < new Date())
    return no("OVERDUE", "Overdue loans cannot be renewed — please return the book and pay any fines first");

  if (selfService) {
    const toggle = await prisma.settings.findUnique({ where: { key: "MEMBER_SELF_RENEW" } });
    if (toggle?.value !== "true")
      return no("DISABLED", "Online renewal is turned off — please ask at the library desk");

    if (loan.member.restrictionStatus !== "NONE")
      return no("RESTRICTED", "Your account is restricted — please contact the librarian");

    const waiting = await prisma.reservation.count({
      where: { bookId: loan.bookId, status: { in: ["PENDING", "APPROVED"] } },
    });
    if (waiting > 0)
      return no("WAITING_LIST", "Another member is waiting for this book, so it cannot be renewed");
  }

  const rule = await resolveCirculationRule({
    memberType:   loan.member.memberType,
    materialType: loan.book.materialType,
    branchId:     loan.branchId,
  });
  if (loan.renewalCount >= rule.maxRenewals)
    return no("MAX_RENEWALS", `Maximum renewals (${rule.maxRenewals}) reached`);

  return { ok: true, renewalDays: rule.renewalDays, renewalsLeft: rule.maxRenewals - loan.renewalCount };
}

/** Extend the due date. Returns null if the loan changed since it was checked. */
export async function applyRenewal(
  loan: { id: string; dueDate: Date; renewalCount: number },
  renewalDays: number,
) {
  const dueDate = new Date(Math.max(Date.now(), loan.dueDate.getTime()));
  dueDate.setDate(dueDate.getDate() + renewalDays);

  // Guard on renewalCount so a double-click can't use up two renewals
  const { count } = await prisma.loan.updateMany({
    where: { id: loan.id, status: "ACTIVE", renewalCount: loan.renewalCount },
    data:  { dueDate, renewalCount: { increment: 1 } },
  });
  if (count === 0) return null;

  return prisma.loan.findUniqueOrThrow({
    where:   { id: loan.id },
    include: { member: true, book: { select: { title: true } } },
  });
}
