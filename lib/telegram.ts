/**
 * Telegram Bot client — thin wrapper around the Bot API.
 * No external library needed; just fetch.
 *
 * Set TELEGRAM_BOT_TOKEN in .env to enable.
 * After deploying, register your webhook once:
 *   curl "https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://yourdomain.com/api/telegram/webhook"
 */

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;

export const TELEGRAM_ENABLED = !!BOT_TOKEN;

/* ── Send a plain or HTML message ───────────────────────────────────────── */
export async function sendTelegram(
  chatId: string | number,
  text:   string,
  parseMode: "HTML" | "Markdown" = "HTML",
): Promise<{ ok: boolean; error?: string }> {
  if (!BOT_TOKEN) return { ok: false, error: "TELEGRAM_BOT_TOKEN not set" };

  try {
    const res = await fetch(
      `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`,
      {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          chat_id:    chatId,
          text,
          parse_mode: parseMode,
        }),
      },
    );
    const data = await res.json() as { ok: boolean; description?: string };
    return data.ok ? { ok: true } : { ok: false, error: data.description };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Network error" };
  }
}

/* ── Register webhook with Telegram (call once after deploy) ────────────── */
export async function setWebhook(url: string): Promise<{ ok: boolean; error?: string }> {
  if (!BOT_TOKEN) return { ok: false, error: "TELEGRAM_BOT_TOKEN not set" };
  const res  = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setWebhook`, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify({ url }),
  });
  const data = await res.json() as { ok: boolean; description?: string };
  return data.ok ? { ok: true } : { ok: false, error: data.description };
}

/* ── Notify a member by their memberId (fire-and-forget safe) ────────────── */
export async function notifyMember(memberId: string, text: string): Promise<void> {
  if (!BOT_TOKEN) return;
  try {
    const { prisma } = await import("@/lib/prisma");
    const [setting, member] = await Promise.all([
      prisma.settings.findUnique({ where: { key: "TELEGRAM_NOTIFICATIONS_ENABLED" } }),
      prisma.member.findUnique({ where: { id: memberId }, select: { telegramChatId: true } }),
    ]);
    if (setting?.value === "false") return;
    if (!member?.telegramChatId) return;
    await sendTelegram(member.telegramChatId, text);
  } catch {
    // Never let notification errors bubble up to the caller
  }
}

/* ── Notify admin/staff via configured chat ID (fire-and-forget safe) ─────── */
export async function notifyAdmin(text: string): Promise<void> {
  if (!BOT_TOKEN) return;
  try {
    const { prisma } = await import("@/lib/prisma");
    const [enabledSetting, chatIdSetting] = await Promise.all([
      prisma.settings.findUnique({ where: { key: "TELEGRAM_NOTIFICATIONS_ENABLED" } }),
      prisma.settings.findUnique({ where: { key: "TELEGRAM_ADMIN_CHAT_ID" } }),
    ]);
    if (enabledSetting?.value === "false") return;
    if (!chatIdSetting?.value?.trim()) return;
    await sendTelegram(chatIdSetting.value.trim(), text);
  } catch {
    // Never let notification errors bubble up to the caller
  }
}

/* ── Staff alerts (sent to TELEGRAM_ADMIN_CHAT_ID) ──────────────────────────
   Messages to members are in lib/member-messages.ts and lib/order-messages.ts,
   in the member's own language. */
export const tg = {
  adminNewOrder: (memberName: string, orderNumber: string, total: number, currency: string, deliveryType: string, paymentMethod: string) =>
    `🛒 <b>New Sale Order</b>\n\nOrder <code>${orderNumber}</code> placed by <b>${memberName}</b>.\n\nTotal: <b>${currency} ${total.toFixed(2)}</b>\nDelivery: ${deliveryType === "PICKUP" ? "Branch pickup" : "Home delivery"}\nPayment: ${paymentMethod === "qr" ? "QR / Bank transfer" : "Cash on pickup"}\n\nGo to the Admin → Orders page to review.`,

  adminPaymentProof: (memberName: string, orderNumber: string) =>
    `💳 <b>Payment Proof Submitted</b>\n\nMember <b>${memberName}</b> has uploaded their payment screenshot for order <code>${orderNumber}</code>.\n\n⚠️ Please verify and confirm the payment in Admin → Orders.`,

  adminReturnRequest: (memberName: string, orderNumber: string, note?: string | null) =>
    `↩️ <b>Return Requested</b>\n\nMember <b>${memberName}</b> has requested a return for order <code>${orderNumber}</code>.` +
    (note ? `\n\nReason: <i>${note}</i>` : "") +
    `\n\nReview in Admin → Orders.`,

};
