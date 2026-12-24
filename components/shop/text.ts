"use client";

import { useLocale, useTranslations } from "next-intl";
import { formatOrderDate } from "@/lib/order-date";

/** Order dates in the reader's own language. */
export function useOrderDate() {
  const locale = useLocale();
  return (date: string, month: "short" | "long" = "long") => formatOrderDate(date, locale, month);
}

/** "GOOD" → "Good", "Bon", "ល្អ" */
export function useConditionLabel() {
  const t = useTranslations("shop");
  return (condition: string) => {
    const key = `condition${condition.charAt(0)}${condition.slice(1).toLowerCase()}`;
    return t.has(key) ? t(key) : condition;
  };
}

/**
 * The bookstore API sends a `code` with the problems a buyer can run into, plus any details
 * the sentence needs. Anything without a known code gets the general message for that action.
 */
export function useShopError() {
  const t = useTranslations("shopOrder");
  return (data: Record<string, unknown>, fallback: string) => {
    const key = `error_${String(data.code)}`;
    if (!data.code || !t.has(key)) return t(fallback);
    return t(key, { titles: String(data.titles ?? ""), days: Number(data.days ?? 0) });
  };
}
