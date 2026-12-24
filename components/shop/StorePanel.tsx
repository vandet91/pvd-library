"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight } from "lucide-react";
import { BookCover, type BookCoverStyle } from "@/components/BookCover";
import { CoverFrame } from "@/components/discover/BookCard";
import { getOpacTheme } from "@/lib/opac-theme";

interface StoreBook { id: string; title: string; coverImage: string | null; author: { name: string } | null }
export interface StorePreview { books: StoreBook[]; total: number }

/** A few books that are really for sale. `null` until known. */
export function useStorePreview(enabled: boolean): StorePreview | null {
  const [preview, setPreview] = useState<StorePreview | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    fetch("/api/shop/books?page=1&limit=12")
      .then((r) => (r.ok ? r.json() : {}))
      .then((d: { forSale?: StoreBook[]; total?: number }) => {
        if (!current) return;
        // The list has one row per copy; books with a real cover go first
        const books = [...new Map((d.forSale ?? []).map((b) => [b.id, b])).values()]
          .sort((a, b) => Number(!!b.coverImage) - Number(!!a.coverImage))
          .slice(0, 3);
        setPreview({ books, total: d.total ?? books.length });
      })
      .catch(() => { if (current) setPreview({ books: [], total: 0 }); });
    return () => { current = false; };
  }, [enabled]);
  return preview;
}

/** Untitled covers for a store that has nothing listed yet: never pass off a loan book as for sale. */
const BLANKS: [string, string][] = [["#7a2e3a", "#591f29"], ["#27456b", "#1a3151"], ["#8a6a22", "#664d14"]];

function Covers({ preview, coverStyle, sizes }: { preview: StorePreview; coverStyle: BookCoverStyle; sizes: string[][] }) {
  const { books } = preview;
  const poses = sizes[(books.length || 3) - 1];
  return (
    <>
      {books.length > 0
        ? books.map((book, i) => (
            <div key={book.id} className={poses[i]}><CoverFrame book={book} coverStyle={coverStyle} coverFrame="none" /></div>
          ))
        : BLANKS.map(([from, to], i) => (
            <div key={from} className={poses[i]}>
              <div className="opac-book-shadow relative aspect-[2/3] overflow-hidden rounded-l-[3px] rounded-r-lg">
                <BookCover title="" style={coverStyle} gradFrom={from} gradTo={to} />
              </div>
            </div>
          ))}
    </>
  );
}

const HERO_POSES = [
  ["w-32"],
  ["w-28 -mr-3 -rotate-3", "w-28 rotate-3"],
  ["w-24 -mr-4 mt-5 -rotate-6", "z-10 w-32", "w-24 -ml-4 mt-5 rotate-6"],
];
const BANNER_POSES = [
  ["w-16 sm:w-20"],
  ["w-14 -mr-3 -rotate-3 sm:w-20", "w-14 rotate-3 sm:w-20"],
  ["w-12 -mr-5 mt-3 -rotate-6 sm:w-16 sm:-mr-3", "z-10 w-14 sm:w-20", "w-12 -ml-5 mt-3 rotate-6 sm:w-16 sm:-ml-3"],
];

/**
 * The way into the bookstore from Discover and the E-Library:
 * a card beside the search on large screens ("hero"), a strip in the page on small ones ("banner").
 */
export default function StorePanel({ preview, opacTheme, coverStyle, variant }: {
  preview: StorePreview | null; opacTheme: string; coverStyle: BookCoverStyle; variant: "hero" | "banner";
}) {
  const t      = useTranslations("shop");
  const to     = useTranslations("opac");
  const locale = useLocale();
  const theme  = getOpacTheme(opacTheme);
  const shelf  = { background: `color-mix(in srgb, ${theme.accentHex} 14%, transparent)` };
  const line   = preview && (preview.total > 0 ? t("titlesForSale", { count: preview.total }) : t("noBooksDesc"));
  const button = `flex-shrink-0 items-center gap-1.5 rounded-lg text-sm font-semibold text-white transition-colors ${theme.btnPrimary}`;

  if (variant === "hero") {
    return (
      <Link href={`/${locale}/shop`} className="group my-10 hidden w-80 flex-shrink-0 overflow-hidden rounded-xl bg-white shadow-lg lg:block">
        <div aria-hidden className="flex h-40 items-start justify-center overflow-hidden pt-6" style={shelf}>
          {preview && (
            <div className="flex animate-fade-in items-start transition-transform duration-300 ease-out group-hover:-translate-y-1.5 motion-reduce:transition-none">
              <Covers preview={preview} coverStyle={coverStyle} sizes={HERO_POSES} />
            </div>
          )}
        </div>
        <div className="p-5">
          <p className="text-lg font-bold leading-tight text-gray-900">{t("bookstore")}</p>
          <p className="mt-1 min-h-5 text-sm text-gray-600">{line}</p>
          <span className={`mt-4 flex h-11 justify-center px-4 ${button}`}>{to("visitStore")} <ArrowRight className="h-4 w-4" /></span>
        </div>
      </Link>
    );
  }

  return (
    <Link href={`/${locale}/shop`} className="group flex overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div aria-hidden className="flex w-32 flex-shrink-0 items-start justify-center overflow-hidden pt-4 sm:w-64" style={shelf}>
        {preview && <Covers preview={preview} coverStyle={coverStyle} sizes={BANNER_POSES} />}
      </div>
      <div className="flex min-h-28 min-w-0 flex-1 flex-col items-start justify-center gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0">
          <p className="text-lg font-bold leading-tight text-gray-900">{t("bookstore")}</p>
          <p className="mt-1 min-h-5 text-sm text-gray-600">{line}</p>
        </div>
        <span className={`flex h-10 px-4 ${button}`}>{to("visitStore")} <ArrowRight className="h-4 w-4" /></span>
      </div>
    </Link>
  );
}
