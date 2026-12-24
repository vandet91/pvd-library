import { botTexts, esc, memberLanguage, TAGS, type BotTexts } from "@/lib/bot-texts";
import { formatOrderDate } from "@/lib/order-date";
import { notifyMember, TELEGRAM_ENABLED } from "@/lib/telegram";

/** What a member can be told about their loans, reservations, requests and membership. */
export type MemberMessage =
  | { type: "dueSoon"; book: string; due: Date; days: number }
  | { type: "overdue"; book: string; days: number; fine: number }
  | { type: "membershipExpiring"; expires: Date; days: number }
  | { type: "checkout"; books: string[]; due: Date }
  | { type: "returned"; book: string; daysLate: number; fine: number }
  | { type: "renewed"; book: string; due: Date; count: number }
  | { type: "lost"; book: string; cost: number }
  | { type: "requestApproved" | "requestRejected" | "requestFulfilled"; book: string; note?: string | null }
  | { type: "reservationCreated"; book: string; position: number }
  | { type: "reservationReady"; book: string; expires: Date | null }
  | { type: "reservationApproved" | "reservationCancelled"; book: string };

const money = (n: number) => `$${n.toFixed(2)}`;

export function memberMessage({ t, locale }: BotTexts, name: string, message: MemberMessage): string {
  const date   = (d: Date) => formatOrderDate(d, locale);
  const values = { ...TAGS, name: esc(name), book: "book" in message ? esc(message.book) : "" };
  const lines  = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join("\n\n");

  switch (message.type) {
    case "dueSoon":
      return t.markup("dueSoon", { ...values, days: message.days, date: date(message.due) });
    case "overdue":
      return lines(
        t.markup("overdue", { ...values, days: message.days }),
        message.fine > 0 && t.markup("currentFine", { ...values, amount: money(message.fine) }),
        t("returnSoon"),
      );
    case "membershipExpiring":
      return t.markup("membershipExpiring", { ...values, days: message.days, date: date(message.expires) });
    case "checkout": {
      const list = message.books.map((title, i) => `${i + 1}. <i>${esc(title)}</i>`).join("\n");
      return lines(
        message.books.length === 1
          ? t.markup("checkout", { ...values, book: esc(message.books[0]) })
          : `${t.markup("checkoutMany", { ...values, count: message.books.length })}\n${list}`,
        t.markup("dueDate", { ...values, date: date(message.due) }),
        t("seeLoans"),
      );
    }
    case "returned":
      return lines(
        t.markup("returned", values),
        message.fine > 0 ? t.markup("fineAdded", { ...values, amount: money(message.fine) }) : message.daysLate === 0 && t("thanksOnTime"),
      );
    case "renewed":
      return t.markup("renewed", { ...values, date: date(message.due), count: message.count });
    case "lost":
      return t.markup("lost", { ...values, amount: money(message.cost) });
    case "requestApproved":
    case "requestRejected":
    case "requestFulfilled":
      return lines(t.markup(message.type, values), message.note && t("note", { note: esc(message.note) }));
    case "reservationCreated":
      return t.markup("reservationCreated", { ...values, position: message.position });
    case "reservationReady":
      return lines(t.markup("reservationReady", values), message.expires && t.markup("holdUntil", { ...values, date: date(message.expires) }));
    default:
      return t.markup(message.type, values);
  }
}

/** Tells the member on Telegram, in their own language. Never throws. */
export async function tellMember(member: { id: string; name: string } | null | undefined, message: MemberMessage): Promise<void> {
  if (!TELEGRAM_ENABLED || !member) return;
  try {
    const texts = await botTexts(await memberLanguage(member.id) ?? "en");
    await notifyMember(member.id, memberMessage(texts, member.name, message));
  } catch (err) {
    console.error("[MemberMessage] could not be sent:", err);
  }
}
