"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowLeft, Lock } from "lucide-react";

export const PAPERS = ["light", "sepia", "dim", "night"] as const;
export type Paper = (typeof PAPERS)[number];

/** Colours of the reader for each paper: surroundings, bars, and the page itself. */
const COLOURS: Record<Paper, { bg: string; bar: string; ink: string; muted: string; line: string; hover: string; page: string; text: string }> = {
  light: { bg: "#e4e7eb", bar: "#ffffff", ink: "#1c2430", muted: "#5b6675", line: "#d5dae1", hover: "#eef0f3", page: "#ffffff", text: "#1c2430" },
  sepia: { bg: "#ddceb0", bar: "#f3e8d0", ink: "#43331d", muted: "#735f42", line: "#d9c8a6", hover: "#e8d9ba", page: "#f7edd8", text: "#43331d" },
  dim:   { bg: "#3b3e43", bar: "#2c2e32", ink: "#ececea", muted: "#b3b5b8", line: "#484b51", hover: "#3d4046", page: "#d3d3cf", text: "#1f2124" },
  night: { bg: "#0d0e10", bar: "#17181b", ink: "#dcdcd8", muted: "#9b9da1", line: "#2c2e33", hover: "#26282c", page: "#1a1b1e", text: "#dcdcd8" },
};

export function readerVars(paper: Paper): React.CSSProperties {
  return Object.fromEntries(Object.entries(COLOURS[paper]).map(([k, v]) => [`--r-${k}`, v])) as React.CSSProperties;
}

export function ReaderIconButton({ label, onClick, disabled, children }: {
  label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode;
}) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled}
      className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[var(--r-hover)] disabled:cursor-not-allowed disabled:opacity-35">
      {children}
    </button>
  );
}

/** Top bar shared by the reader and the video, audio and link pages. */
export function ReaderBar({ title, author, membersOnly, backHref, children }: {
  title: string; author?: string; membersOnly?: boolean; backHref: string; children?: React.ReactNode;
}) {
  const t = useTranslations("reader");
  return (
    <header className="relative z-20 flex h-14 flex-shrink-0 items-center gap-2 border-b border-[var(--r-line)] bg-[var(--r-bar)] px-2 sm:px-4">
      <Link href={backHref} aria-label={t("back")} title={t("back")}
        className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[var(--r-hover)]">
        <ArrowLeft className="h-5 w-5" />
      </Link>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-sm font-semibold leading-normal">{title}</h1>
        {(author || membersOnly) && (
          <p className="flex items-center gap-2 truncate text-xs leading-normal text-[var(--r-muted)]">
            {author && <span className="truncate">{author}</span>}
            {membersOnly && <span className="flex flex-shrink-0 items-center gap-1"><Lock aria-hidden className="h-3 w-3" />{t("membersOnly")}</span>}
          </p>
        )}
      </div>
      <div className="flex flex-shrink-0 items-center gap-1">{children}</div>
    </header>
  );
}
