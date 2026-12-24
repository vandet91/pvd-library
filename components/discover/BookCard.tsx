"use client";

import { useTranslations } from "next-intl";
import { CheckCircle, Loader2, ShoppingCart, Star } from "lucide-react";
import { BookCover, coverFrameStyle, type BookCoverFrame, type BookCoverStyle } from "@/components/BookCover";

export interface CardBook {
  id: string;
  title: string;
  coverImage?: string | null;
  availableCopies: number;
  totalCopies: number;
  referenceOnly?: boolean;
  author: { name: string } | null;
  avgRating?: number | null;
  _count?: { loans: number };
}

/** The physical-book shape shared by every cover on the page. */
export function CoverFrame({ book, coverStyle, coverFrame, className = "" }: {
  book: Pick<CardBook, "title" | "coverImage" | "author">; coverStyle: BookCoverStyle; coverFrame: BookCoverFrame; className?: string;
}) {
  return (
    <div
      className={`relative aspect-[2/3] overflow-hidden rounded-l-[3px] rounded-r-lg bg-gray-100 ${coverFrame === "none" ? "opac-book-shadow" : ""} ${className}`}
      style={coverFrame !== "none" ? coverFrameStyle(coverFrame) : undefined}
    >
      <BookCover coverImage={book.coverImage} title={book.title} author={book.author?.name} style={coverStyle} />
    </div>
  );
}

/** Availability in words, so it never depends on telling two colours apart. */
export function AvailabilityLabel({ book }: { book: CardBook }) {
  const t = useTranslations("opac");
  const [label, dot, text] =
    book.referenceOnly         ? [t("referenceOnlyBadge"), "bg-amber-500",   "text-amber-700"]
    : book.totalCopies === 0   ? [t("noCopiesShort"),      "bg-gray-400",    "text-gray-500"]
    : book.availableCopies > 0 ? [t("available"),          "bg-emerald-500", "text-emerald-700"]
    :                            [t("onLoan"),             "bg-rose-500",    "text-rose-700"];
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 text-xs font-medium ${text}`}>
      <span aria-hidden className={`h-1.5 w-1.5 flex-shrink-0 rounded-full ${dot}`} />
      <span className="truncate">{label}</span>
    </span>
  );
}

export function RatingLabel({ value }: { value?: number | null }) {
  if (!value) return null;
  return (
    <span className="inline-flex flex-shrink-0 items-center gap-0.5 text-xs font-semibold tabular-nums text-gray-700">
      <Star aria-hidden className="h-3 w-3 fill-amber-400 text-amber-400" />
      {value.toFixed(1)}
    </span>
  );
}

export default function BookCard({ book, authors, coverStyle, coverFrame, onOpen, reserve }: {
  book: CardBook;
  authors: string;
  coverStyle: BookCoverStyle;
  coverFrame: BookCoverFrame;
  onOpen: () => void;
  /** Quick-reserve button on hover. Touch screens reserve from the book details instead. */
  reserve?: { inBasket: boolean; busy: boolean; disabled: boolean; onReserve: () => void };
}) {
  const t = useTranslations("opac");
  const canReserve = reserve && !book.referenceOnly && book.totalCopies > 0;

  return (
    <article className="group relative flex h-full min-w-0 flex-col">
      <div className="relative transition-transform duration-300 ease-out group-hover:-translate-y-1.5">
        {/* Mouse target only: the title below is the keyboard and screen-reader button */}
        <button type="button" tabIndex={-1} aria-hidden onClick={onOpen} className="block w-full cursor-pointer">
          <CoverFrame book={book} coverStyle={coverStyle} coverFrame={coverFrame} />
        </button>
        {canReserve && (
          <button
            type="button"
            onClick={reserve.onReserve}
            disabled={reserve.disabled || reserve.busy || reserve.inBasket}
            className={`absolute inset-x-2 bottom-2 flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold shadow-lg
              opacity-0 transition-opacity duration-200 focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:hidden
              ${reserve.inBasket ? "bg-emerald-600 text-white" : "bg-white text-gray-900 hover:bg-gray-50"}`}
          >
            {reserve.busy
              ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
              : reserve.inBasket
                ? <><CheckCircle className="h-3.5 w-3.5 flex-shrink-0" />{t("alreadyInBasketBtn")}</>
                : <><ShoppingCart className="h-3.5 w-3.5 flex-shrink-0" />{t("reserve")}</>}
          </button>
        )}
      </div>

      <button type="button" onClick={onOpen} className="mt-3 block w-full cursor-pointer rounded text-left">
        <span className="line-clamp-2 text-sm font-semibold leading-snug text-gray-900 group-hover:underline decoration-1 underline-offset-2">
          {book.title}
        </span>
      </button>
      {authors && <p className="mt-0.5 truncate text-xs text-gray-500">{authors}</p>}
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <AvailabilityLabel book={book} />
        <RatingLabel value={book.avgRating} />
      </div>
    </article>
  );
}
