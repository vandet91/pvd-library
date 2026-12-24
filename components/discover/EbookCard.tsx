"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { BookOpen, Eye, FileText, Link2, Lock, Music, Star, Video, type LucideIcon } from "lucide-react";
import type { BookCoverFrame, BookCoverStyle } from "@/components/BookCover";
import { CoverFrame, RatingLabel } from "@/components/discover/BookCard";

export interface Ebook {
  id: string; title: string; titleKm?: string; description?: string;
  ebookType: string; coverImage?: string; views: number; language: string;
  isPublic: boolean; fileUrl: string | null;
  category?: { name: string } | null;
  author?:   { name: string } | null;
  avgRating?:   number | null;
  ratingCount?: number;
}

export const EBOOK_TYPES: Record<string, { icon: LucideIcon; labelKey: string; actionKey: string }> = {
  PDF:   { icon: FileText, labelKey: "pdf",   actionKey: "read" },
  EPUB:  { icon: BookOpen, labelKey: "epub",  actionKey: "read" },
  VIDEO: { icon: Video,    labelKey: "video", actionKey: "watch" },
  AUDIO: { icon: Music,    labelKey: "audio", actionKey: "listen" },
  LINK:  { icon: Link2,    labelKey: "link",  actionKey: "open" },
};

/** Title in the reader's language, in the shape the shared cover expects. */
export function ebookCover(ebook: Ebook, locale: string) {
  return {
    title: locale === "km" && ebook.titleKm ? ebook.titleKm : ebook.title,
    coverImage: ebook.coverImage,
    author: ebook.author ?? null,
  };
}

/** What kind of file it is, and whether an account is needed. */
export function EbookTypeLabel({ ebook }: { ebook: Ebook }) {
  const t = useTranslations("ebooks");
  const type = EBOOK_TYPES[ebook.ebookType] ?? EBOOK_TYPES.LINK;
  const Icon = type.icon;
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-gray-600">
      <Icon aria-hidden className="h-3.5 w-3.5 flex-shrink-0" />
      <span className="truncate">{t(type.labelKey as Parameters<typeof t>[0])}</span>
      {!ebook.isPublic && (
        <span className="inline-flex flex-shrink-0 items-center text-amber-700" title={t("membersOnlyLabel")}>
          <Lock aria-hidden className="h-3 w-3" />
          <span className="sr-only">{t("membersOnlyLabel")}</span>
        </span>
      )}
    </span>
  );
}

export default function EbookCard({ ebook, coverStyle, coverFrame, signedIn, onRate }: {
  ebook: Ebook;
  coverStyle: BookCoverStyle;
  coverFrame: BookCoverFrame;
  signedIn: boolean;
  onRate?: () => void;
}) {
  const t      = useTranslations("ebooks");
  const trt    = useTranslations("ratings");
  const locale = useLocale();
  const cover  = ebookCover(ebook, locale);
  const type   = EBOOK_TYPES[ebook.ebookType] ?? EBOOK_TYPES.LINK;
  const locked = !ebook.isPublic && !signedIn;
  const Icon   = locked ? Lock : type.icon;

  return (
    <article className="flex h-full min-w-0 flex-col">
      <Link href={`/${locale}/ebooks/${ebook.id}`} className="group block rounded">
        <div className="relative transition-transform duration-300 ease-out group-hover:-translate-y-1.5">
          <CoverFrame book={cover} coverStyle={coverStyle} coverFrame={coverFrame} />
          <span aria-hidden className="absolute inset-x-2 bottom-2 flex items-center justify-center gap-1.5 rounded-lg bg-white px-2 py-2 text-xs font-semibold text-gray-900 opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:hidden">
            <Icon className="h-3.5 w-3.5 flex-shrink-0" />
            {locked ? t("loginToAccess") : t(type.actionKey as Parameters<typeof t>[0])}
          </span>
        </div>
        <span className="mt-3 line-clamp-2 text-sm font-semibold leading-snug text-gray-900 decoration-1 underline-offset-2 group-hover:underline">
          {cover.title}
        </span>
      </Link>
      {cover.author && <p className="mt-0.5 truncate text-xs text-gray-500">{cover.author.name}</p>}
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <EbookTypeLabel ebook={ebook} />
        <span className="inline-flex flex-shrink-0 items-center gap-1 text-xs tabular-nums text-gray-500">
          <Eye aria-hidden className="h-3.5 w-3.5" />{ebook.views}<span className="sr-only"> {t("views")}</span>
        </span>
      </div>
      {onRate && (
        <button type="button" onClick={onRate}
          className="mt-1 inline-flex h-8 items-center gap-1 self-start rounded text-xs font-medium text-gray-600 underline-offset-4 hover:text-gray-900 hover:underline">
          {ebook.avgRating
            ? <RatingLabel value={ebook.avgRating} />
            : <><Star aria-hidden className="h-3.5 w-3.5" />{trt("rateThisEbook")}</>}
        </button>
      )}
    </article>
  );
}
