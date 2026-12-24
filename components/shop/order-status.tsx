"use client";

import { useTranslations } from "next-intl";

/** Status colours; the words are `status_…` under "shopOrder" in the messages files. */
const DOT: Record<string, string> = {
  PENDING_PAYMENT:   "bg-amber-500",
  PAYMENT_SUBMITTED: "bg-sky-500",
  PAYMENT_CONFIRMED: "bg-sky-500",
  PREPARING:         "bg-sky-500",
  READY_FOR_PICKUP:  "bg-emerald-500",
  SHIPPED:           "bg-sky-500",
  DELIVERED:         "bg-emerald-500",
  COMPLETED:         "bg-emerald-500",
  CANCELLED:         "bg-rose-500",
  RETURN_REQUESTED:  "bg-amber-500",
  RETURNED:          "bg-gray-400",
  REFUNDED:          "bg-gray-400",
};

function useStatusLabel() {
  const t = useTranslations("shopOrder");
  return (status: string) => (t.has(`status_${status}`) ? t(`status_${status}`) : status.replace(/_/g, " ").toLowerCase());
}

export function OrderStatus({ status, className = "" }: { status: string; className?: string }) {
  const label = useStatusLabel();
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-medium text-gray-700 ${className}`}>
      <span aria-hidden className={`h-2 w-2 flex-shrink-0 rounded-full ${DOT[status] ?? "bg-gray-400"}`} />
      {label(status)}
    </span>
  );
}

/** The order the statuses happen in; pickup and delivery each skip some of them. */
const FLOW = [
  "PENDING_PAYMENT", "PAYMENT_SUBMITTED", "PAYMENT_CONFIRMED", "PREPARING",
  "READY_FOR_PICKUP", "SHIPPED", "DELIVERED", "COMPLETED",
];

export function OrderProgress({ status, deliveryType, paymentMethod }: { status: string; deliveryType: string; paymentMethod: string | null }) {
  const t     = useTranslations("shopOrder");
  const label = useStatusLabel();
  const rank = FLOW.indexOf(status);
  if (rank < 0) return null; // cancelled, returned or refunded

  const skip  = deliveryType === "PICKUP" ? ["SHIPPED", "DELIVERED"] : ["READY_FOR_PICKUP"];
  if (paymentMethod !== "qr") skip.push("PAYMENT_SUBMITTED", "PAYMENT_CONFIRMED"); // cash is paid on collection
  const steps = FLOW.filter((s) => s === status || !skip.includes(s));
  const now   = steps.indexOf(status);

  return (
    <div className="print:hidden">
      <p className="mb-3 text-sm text-gray-600">
        <span className="font-semibold text-gray-900">{label(status)}</span>
        <span className="tabular-nums"> · {t("step", { now: now + 1, total: steps.length })}</span>
      </p>
      <ol className="flex gap-1.5">
        {steps.map((s, i) => (
          <li key={s} aria-current={i === now ? "step" : undefined} className="min-w-0 flex-1">
            <span className={`block h-1.5 rounded-full ${i <= now ? "bg-[color:var(--opac-accent)]" : "bg-gray-300 [.page-dark_&]:bg-slate-700"}`} />
            <span className={`mt-2 hidden text-xs leading-snug md:block ${i === now ? "font-semibold text-gray-900" : "text-gray-500"}`}>{label(s)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
