import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendTelegram } from "@/lib/telegram";
import { botTexts, esc, memberLanguage, saveMemberLanguage, TAGS } from "@/lib/bot-texts";
import { getEnabledLocales } from "@/lib/get-enabled-locales";
import { formatOrderDate } from "@/lib/order-date";
import { formatPrice } from "@/lib/price-format";

/* ── Telegram update types (minimal) ───────────────────────────────────── */
interface TgUser    { id: number; first_name: string; username?: string; language_code?: string }
interface TgChat    { id: number }
interface TgMessage { message_id: number; from?: TgUser; chat: TgChat; text?: string }
interface TgUpdate  { update_id: number; message?: TgMessage }

/* ── Verify the request comes from Telegram ─────────────────────────────── */
function isValidRequest(request: NextRequest): boolean {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret) return true; // skip check if no secret configured
  return request.headers.get("x-telegram-bot-api-secret-token") === secret;
}

export async function POST(request: NextRequest) {
  if (!isValidRequest(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let update: TgUpdate;
  try {
    update = await request.json() as TgUpdate;
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const message = update.message;
  if (!message?.text) return NextResponse.json({ ok: true });

  const chatId = message.chat.id;
  const text   = message.text.trim();
  const done   = () => NextResponse.json({ ok: true });

  // Answer in the member's language, or else the one their Telegram app is set to
  const member = await prisma.member.findUnique({ where: { telegramChatId: String(chatId) } });
  const { t, orders: to, shop, locale } = await botTexts(
    (member && await memberLanguage(member.id)) ?? message.from?.language_code?.split("-")[0] ?? "en",
  );
  const reply = (html: string) => sendTelegram(chatId, html);

  /* ── Link account helper (used by /start and plain code) ── */
  async function linkWithCode(code: string) {
    const owner = await prisma.member.findFirst({
      where: {
        telegramLinkCode:   code,
        telegramLinkExpiry: { gt: new Date() },
      },
    });

    if (!owner) {
      await reply(t.markup("invalidCode", { ...TAGS, chatId: String(chatId) }));
      return;
    }
    if (member && member.id !== owner.id) {
      await reply(t("alreadyLinked"));
      return;
    }

    await prisma.member.update({
      where: { id: owner.id },
      data: {
        telegramChatId:     String(chatId),
        telegramLinkedAt:   new Date(),
        telegramLinkCode:   null,
        telegramLinkExpiry: null,
      },
    });

    // The language was saved on the website when they asked for the code
    const own = await botTexts(await memberLanguage(owner.id) ?? locale);
    await reply(own.t.markup("linked", { ...TAGS, name: esc(owner.name) }));
  }

  /* ── /start [code] — link account ── */
  if (text.startsWith("/start")) {
    const code = text.split(/\s+/)[1]?.trim();
    if (code) await linkWithCode(code);
    else await reply(t.markup("welcome", TAGS));
    return done();
  }

  /* ── Plain 6-digit code — member typed it manually ── */
  if (/^\d{6}$/.test(text)) {
    await linkWithCode(text);
    return done();
  }

  /* ── /help ── */
  if (text === "/help") {
    await reply(t.markup("help", TAGS));
    return done();
  }

  const picked = text.match(/^\/lang_([a-z]{2,5})(?:_([A-Z]{2}))?$/);
  if (!picked && !["/myloans", "/status", "/myorders", "/language"].includes(text)) {
    await reply(t("unknown"));
    return done();
  }

  /* ── Everything below is about the member's own account ── */
  if (!member) {
    await reply(t.markup("notLinked", TAGS));
    return done();
  }

  /* ── /language and /lang_xx — choose the bot's language ── */
  if (picked || text === "/language") {
    const code = picked && [picked[1], picked[2]].filter(Boolean).join("-");
    if (code && await saveMemberLanguage(member, code)) {
      await reply((await botTexts(code)).t("languageSaved"));
    } else {
      const choices = (await getEnabledLocales()).map((l) => `/lang_${l.code.replace("-", "_")} — ${esc(l.nativeLabel)}`);
      await reply(`${t.markup("chooseLanguage", TAGS)}\n\n${choices.join("\n")}`);
    }
    return done();
  }

  /* ── /myloans — list active loans ── */
  if (text === "/myloans") {
    const loans = await prisma.loan.findMany({
      where:   { memberId: member.id, status: { in: ["ACTIVE", "OVERDUE"] } },
      include: { book: { select: { title: true } } },
      orderBy: { dueDate: "asc" },
    });
    if (loans.length === 0) {
      await reply(t("noLoans"));
      return done();
    }

    const now   = new Date();
    const lines = loans.map((l, i) => {
      const overdue = l.dueDate < now;
      const due     = t.markup(overdue ? "loanOverdue" : "loanDue", { ...TAGS, date: formatOrderDate(l.dueDate, locale) });
      return `${overdue ? "⚠️" : "📖"} ${i + 1}. <i>${esc(l.book.title)}</i>\n   ${due}`;
    });
    await reply(`${t.markup("yourLoans", TAGS)}\n\n${lines.join("\n\n")}`);
    return done();
  }

  /* ── /status — membership info ── */
  if (text === "/status") {
    const [activeLoans, unpaidFines] = await Promise.all([
      prisma.loan.count({ where: { memberId: member.id, status: { in: ["ACTIVE", "OVERDUE"] } } }),
      prisma.fine.aggregate({ where: { memberId: member.id, status: "UNPAID" }, _sum: { amount: true } }),
    ]);
    await reply(t.markup("status", {
      ...TAGS,
      name:    esc(member.name),
      id:      esc(member.memberId),
      active:  member.isActive ? `✅ ${t("active")}` : `❌ ${t("inactive")}`,
      expires: member.expireDate ? formatOrderDate(member.expireDate, locale) : t("never"),
      loans:   activeLoans,
      fines:   `$${Number(unpaidFines._sum.amount ?? 0).toFixed(2)}`,
    }));
    return done();
  }

  /* ── /myorders — list recent sale orders ── */
  const orders = await prisma.saleOrder.findMany({
    where:   { memberId: member.id },
    orderBy: { createdAt: "desc" },
    take:    5,
    include: { items: { select: { id: true } } },
  });
  if (orders.length === 0) {
    await reply(t("noOrders"));
    return done();
  }

  const statusEmoji: Record<string, string> = {
    PENDING_PAYMENT:   "⏳",
    PAYMENT_SUBMITTED: "📤",
    PAYMENT_CONFIRMED: "✅",
    PREPARING:         "📦",
    READY_FOR_PICKUP:  "🎉",
    SHIPPED:           "🚚",
    DELIVERED:         "📬",
    COMPLETED:         "🎊",
    CANCELLED:         "❌",
    RETURN_REQUESTED:  "↩️",
    RETURNED:          "📮",
    REFUNDED:          "💰",
  };

  const lines = orders.map((o) => {
    const emoji  = statusEmoji[o.status] ?? "📋";
    const count  = to("items", { count: o.items.length });
    const placed = shop("placedOn", { date: formatOrderDate(o.createdAt, locale) });
    return `${emoji} <code>${o.orderNumber}</code>\n   <i>${shop(`status_${o.status}`)}</i> · ${count} · ${formatPrice(o.total, o.currency)}\n   ${placed}`;
  });
  await reply(`🛒 <b>${to("recentOrders")}</b>\n\n${lines.join("\n\n")}\n\n${to("seeWebsite")}`);
  return done();
}
