import { botTexts, esc, memberLanguage, TAGS, type BotTexts } from "@/lib/bot-texts";
import { formatOrderDate } from "@/lib/order-date";
import { formatPrice } from "@/lib/price-format";
import { NOT_PAID_IN_TIME } from "@/lib/sale-orders";
import { notifyMember, TELEGRAM_ENABLED } from "@/lib/telegram";

type Order = { id: string; orderNumber: string; total: number; currency: string };

/** What a member can be told about an order, with the details each message needs. */
export type OrderMessage =
  | { type: "placed"; paymentMethod: string }
  | { type: "reminder"; hoursLeft: number }
  | { type: "proofReceived" | "confirmed" | "preparing" | "completed" | "returnApproved" | "refunded" }
  | { type: "ready"; branch: string | null }
  | { type: "shipped"; company: string; tracking?: string | null; expected?: Date | null }
  | { type: "cancelled"; reason?: string | null };

export function orderMessage({ orders: t, shop, locale }: BotTexts, name: string, order: Order, message: OrderMessage): string {
  const values = { ...TAGS, name: esc(name), number: order.orderNumber, total: formatPrice(order.total, order.currency) };
  switch (message.type) {
    case "placed":
      return t.markup(message.paymentMethod === "cash_on_pickup" ? "placedCash" : "placed", values);
    case "reminder":
      return t.markup("reminder", { ...values, hours: message.hoursLeft < 1 ? 0 : Math.round(message.hoursLeft) });
    case "ready":
      return message.branch ? t.markup("readyAt", { ...values, branch: esc(message.branch) }) : t.markup("ready", values);
    case "shipped":
      return [
        t.markup("shipped", { ...values, company: esc(message.company) }),
        message.tracking && t.markup("tracking", { ...values, tracking: esc(message.tracking) }),
        message.expected && t.markup("expected", { ...values, date: formatOrderDate(message.expected, locale) }),
      ].filter(Boolean).join("\n");
    case "cancelled": {
      // This one already says to contact the library
      if (message.reason === NOT_PAID_IN_TIME) return `${t.markup("cancelled", values)}\n\n${esc(shop("notPaidInTime"))}`;
      const reason = message.reason && esc(message.reason);
      return [
        t.markup("cancelled", values),
        reason && t.markup("reason", { ...values, reason }),
        t("contact"),
      ].filter(Boolean).join("\n\n");
    }
    default:
      return t.markup(message.type, values);
  }
}

/** Tells the member about their order on Telegram, in their own language. Never throws. */
export async function notifyOrder(member: { id: string; name: string } | null, order: Order, message: OrderMessage): Promise<void> {
  if (!TELEGRAM_ENABLED || !member) return;
  try {
    const texts = await botTexts(await memberLanguage(member.id) ?? "en");
    await notifyMember(member.id, orderMessage(texts, member.name, order, message));
  } catch (err) {
    console.error("[OrderMessage] could not be sent:", err);
  }
}
