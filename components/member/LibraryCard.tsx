"use client";

import { useEffect, useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import JsBarcode from "jsbarcode";
import { useLibraryName } from "@/context/library-name";

export interface CardInfo {
  memberId: string; name: string; memberType: "STUDENT" | "TEACHER" | "STAFF" | "PUBLIC";
  joinDate: string; expireDate: string | null;
}

/** Digital library card — the barcode is the same one printed on the plastic card. */
export default function LibraryCard({ card }: { card: CardInfo }) {
  const t           = useTranslations("account");
  const locale      = useLocale();
  const libraryName = useLibraryName();
  const barcodeRef  = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!barcodeRef.current) return;
    try {
      JsBarcode(barcodeRef.current, card.memberId, { format: "CODE128", width: 2, height: 56, margin: 0, displayValue: false });
    } catch { /* ID has characters CODE128 can't encode — the printed ID below still works */ }
  }, [card.memberId]);

  const fmt     = (d: string) => new Date(d).toLocaleDateString(locale, { dateStyle: "medium" });
  const expired = !!card.expireDate && new Date(card.expireDate) < new Date();

  return (
    <section aria-label={t("libraryCard")} className="rounded-2xl overflow-hidden shadow-lg text-white" style={{ background: "var(--m-hero-bg)" }}>
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm font-medium text-white/80">{libraryName}</p>
          <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-white/15">{t(`type${card.memberType}`)}</span>
        </div>
        <h2 className="mt-5 text-xl sm:text-2xl font-bold leading-tight break-words">{card.name}</h2>
        <p className="mt-1 text-sm text-white/80">
          {!card.expireDate ? t("noExpiry") : t(expired ? "expired" : "validUntil", { date: fmt(card.expireDate) })}
        </p>
      </div>
      {/* Always black on white so scanners can read it in any theme */}
      <div className="px-5 py-4 flex flex-col items-center gap-2" style={{ background: "#fff" }}>
        <svg ref={barcodeRef} className="max-w-full h-14" role="img" aria-label={card.memberId} />
        <p className="font-mono text-sm tracking-wider" style={{ color: "#111" }}>{card.memberId}</p>
      </div>
    </section>
  );
}
