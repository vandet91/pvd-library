import { createTranslator } from "next-intl";
import { prisma } from "@/lib/prisma";
import { Actions, logActivity } from "@/lib/activity-log";
import { getEnabledLocales } from "@/lib/get-enabled-locales";
import en from "@/messages/en.json";

/**
 * Words for the Telegram bot, in each member's language.
 *
 * A member's language is remembered in the activity log: when they link Telegram, when they
 * place an order, and when they pick one with /language. The latest entry counts. If the log
 * is cleared, messages are in English until one of those happens again.
 */

/** Telegram reads messages as HTML, so names and titles people typed must not look like tags. */
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const TAGS = {
  b:    (text: string) => `<b>${text}</b>`,
  i:    (text: string) => `<i>${text}</i>`,
  code: (text: string) => `<code>${text}</code>`,
};

export async function memberLanguage(memberId: string): Promise<string | null> {
  const entry = await prisma.activityLog.findFirst({
    where:   { entityId: memberId, action: Actions.MEMBER_LANGUAGE },
    orderBy: { createdAt: "desc" },
    select:  { detail: true },
  });
  const language = (entry?.detail as { language?: unknown } | null)?.language;
  return typeof language === "string" ? language : null;
}

/** Remembers the language, if the library offers it. Returns whether it does. */
export async function saveMemberLanguage(member: { id: string; name: string }, language: unknown): Promise<boolean> {
  if (typeof language !== "string") return false;
  if (!(await getEnabledLocales()).some((l) => l.code === language)) return false;
  if (await memberLanguage(member.id) !== language) {
    await logActivity(null, Actions.MEMBER_LANGUAGE, {
      entityType: "Member",
      entityId:   member.id,
      entityName: member.name,
      detail:     { language },
    });
  }
  return true;
}

const PARTS = ["telegram", "telegramOrders", "shopOrder"] as const;

/** Translations for a language, with English wherever something isn't translated yet. */
export async function botTexts(locale: string) {
  const messages = { telegram: { ...en.telegram }, telegramOrders: { ...en.telegramOrders }, shopOrder: { ...en.shopOrder } };
  if (locale !== "en") {
    try {
      if (!/^[a-z]{2,5}(-[A-Z]{2})?$/.test(locale)) throw new Error("not a language code");
      const own = (await import(`../messages/${locale}.json`)).default as Partial<typeof messages>;
      for (const part of PARTS) {
        Object.assign(messages[part], Object.fromEntries(Object.entries(own[part] ?? {}).filter(([, text]) => text)));
      }
    } catch {
      locale = "en";
    }
  }
  return {
    locale,
    t:      createTranslator({ locale, messages, namespace: "telegram" }),
    orders: createTranslator({ locale, messages, namespace: "telegramOrders" }),
    shop:   createTranslator({ locale, messages, namespace: "shopOrder" }),
  };
}

export type BotTexts = Awaited<ReturnType<typeof botTexts>>;
