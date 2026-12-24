"use client";

import { createContext, useContext } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, BookMarked, BookOpen, Check, Loader2, ShoppingBag, ShoppingCart } from "lucide-react";
import FontLoader from "@/components/shared/FontLoader";
import MemberHeader from "@/components/shared/MemberHeader";
import PublicFooter from "@/components/shared/PublicFooter";
import { CoverFrame } from "@/components/discover/BookCard";
import type { BookCoverFrame, BookCoverStyle } from "@/components/BookCover";
import { useLibraryName } from "@/context/library-name";
import { useLibraryLogo } from "@/context/library-logo";
import { getOpacTheme } from "@/lib/opac-theme";

/* ── Look: read once in app/[locale]/shop/layout.tsx ───────────────────────── */

export interface ShopLook {
  opacTheme:   string;
  fullWidth:   boolean;
  pageBg:      "light" | "white" | "dark";
  font:        string;
  fontEn:      string;
  fontKm:      string;
  customFonts: { name: string; url: string }[];
  coverStyle:  BookCoverStyle;
  coverFrame:  BookCoverFrame;
  footer: {
    enabled: boolean; show: string[];
    phone: string; email: string; address: string; telegram: string; hours: string; facebook: string; website: string;
  };
}

const LookContext = createContext<ShopLook | null>(null);

export function ShopLookProvider({ look, children }: { look: ShopLook; children: React.ReactNode }) {
  return <LookContext.Provider value={look}>{children}</LookContext.Provider>;
}

function useShopLook(): ShopLook {
  const look = useContext(LookContext);
  if (!look) throw new Error("Shop pages must be rendered inside app/[locale]/shop/layout.tsx");
  return look;
}

/* ── Shared class strings ──────────────────────────────────────────────────── */

export const panelCls = "rounded-xl border border-gray-200 bg-white p-5 sm:p-6";
export const fieldCls = "opac-ring w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-base text-gray-900 placeholder:text-gray-500 sm:text-sm";
export const quietBtnCls = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-5 text-sm font-semibold text-gray-800 transition-colors hover:border-gray-500 disabled:opacity-50";

/** The main action, in the library's own theme colour. */
export function usePrimaryBtn(): string {
  const theme = getOpacTheme(useShopLook().opacTheme);
  return `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 text-sm font-semibold text-white transition-colors disabled:opacity-50 ${theme.btnPrimary}`;
}

/* ── Page frame ────────────────────────────────────────────────────────────── */

export default function ShopShell({ title, subtitle, back, cartCount = 0, children }: {
  title: string;
  subtitle?: string;
  back: { href: string; label: string };
  cartCount?: number;
  children: React.ReactNode;
}) {
  const t           = useTranslations("shop");
  const locale      = useLocale();
  const look        = useShopLook();
  const theme       = getOpacTheme(look.opacTheme);
  const libraryName = useLibraryName();
  const libraryLogo = useLibraryLogo();

  const cx      = look.fullWidth ? "w-full px-4" : "max-w-6xl mx-auto px-4";
  const pageCls = look.pageBg === "white" ? "bg-white" : look.pageBg === "dark" ? "bg-slate-950 page-dark" : "bg-gray-200";
  const tabCls  = "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white/60 hover:text-white hover:bg-white/10 transition-colors";

  return (
    <>
      <div className={`min-h-screen opac-font-root print:min-h-0 print:bg-white ${pageCls}`} style={{ "--opac-accent": theme.accentHex } as React.CSSProperties}>
        <FontLoader
          fonts={look.fontEn !== "default" || look.fontKm !== "default" ? { en: look.fontEn, km: look.fontKm } : undefined}
          font={look.font}
          customFonts={look.customFonts}
        />

        <nav className="sticky top-0 z-30 border-b border-white/10 backdrop-blur print:hidden" style={{ background: "var(--m-nav-bg)" }}>
          <div className={`${cx} flex h-14 items-center justify-between gap-2 sm:gap-4`}>
            <div className="flex items-center gap-1">
              <Link href={`/${locale}/discover`} className="mr-2 flex items-center gap-2 border-r border-white/20 pr-3">
                <div className={`flex h-9 w-9 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg ${theme.navBrandBg}`}>
                  {libraryLogo
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={libraryLogo} alt={libraryName} className="h-full w-full object-contain" />
                    : <BookOpen className={`h-4 w-4 ${theme.navBrandIcon}`} />}
                </div>
                <span className="hidden text-sm font-bold leading-none text-white sm:block">{libraryName}</span>
              </Link>
              {/* The logo also leads to Discover, so phones drop this tab to make room for the cart */}
              <Link href={`/${locale}/discover`} aria-label={t("discover")} className={`${tabCls} ${cartCount > 0 ? "max-sm:hidden" : ""}`}>
                <BookOpen className="h-3.5 w-3.5" /><span className="hidden lg:inline">{t("discover")}</span>
              </Link>
              <Link href={`/${locale}/ebooks`} aria-label={t("eLibrary")} className={tabCls}>
                <BookMarked className="h-3.5 w-3.5" /><span className="hidden lg:inline">{t("eLibrary")}</span>
              </Link>
              <Link href={`/${locale}/shop`} aria-label={t("bookstore")}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white ${theme.navActiveTab}`}>
                <ShoppingBag className={`h-3.5 w-3.5 ${theme.navBrandIcon}`} /><span className="hidden lg:inline">{t("bookstore")}</span>
              </Link>
            </div>
            <div className="flex items-center gap-1">
              {cartCount > 0 && (
                <Link href={`/${locale}/shop/cart`} aria-label={t("cart")} className={`relative ${tabCls}`}>
                  <ShoppingCart className="h-3.5 w-3.5" /><span className="hidden lg:inline">{t("cart")}</span>
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-white text-[9px] font-bold leading-none text-gray-900 [.page-dark_&]:!text-white">
                    {cartCount}
                  </span>
                </Link>
              )}
              <MemberHeader theme="dark" />
            </div>
          </div>
        </nav>

        <header className="text-white print:hidden" style={{ background: "var(--m-hero-bg)" }}>
          <div className={`${cx} pb-9 pt-5 sm:pb-11`}>
            <Link href={back.href} className="-ml-1 inline-flex min-h-9 items-center gap-1.5 rounded px-1 text-sm font-medium text-white/75 transition-colors hover:text-white">
              <ArrowLeft className="h-4 w-4" />{back.label}
            </Link>
            <h1 className="mt-2 text-3xl font-bold leading-tight text-balance sm:text-4xl">{title}</h1>
            {subtitle && <p className="mt-2 text-base text-white/75">{subtitle}</p>}
          </div>
        </header>

        <main className={`${cx} pb-14 pt-8 sm:pt-10 print:p-0`}>{children}</main>
      </div>

      <div className="print:hidden">
        <PublicFooter {...look.footer} navCss={theme.navCss} accentHex={theme.accentHex} fullWidth={look.fullWidth} />
      </div>
    </>
  );
}

/* ── Small shared pieces ───────────────────────────────────────────────────── */

export function ShopCover({ book, className }: {
  book: { title: string; coverImage: string | null; author?: { name: string } | null }; className: string;
}) {
  const look = useShopLook();
  return (
    <div className={`flex-shrink-0 ${className}`}>
      <CoverFrame book={{ ...book, author: book.author ?? null }} coverStyle={look.coverStyle} coverFrame={look.coverFrame} />
    </div>
  );
}

/** Used for "nothing here", "sign in first" and similar one-step pages. */
export function ShopMessage({ title, text, action }: { title: string; text?: string; action?: { href: string; label: string } }) {
  const primary = usePrimaryBtn();
  return (
    <div className="rounded-xl border border-dashed border-gray-300 px-6 py-16 text-center">
      <p className="text-base font-semibold text-gray-900">{title}</p>
      {text && <p className="mt-1 text-sm text-gray-500">{text}</p>}
      {action && <Link href={action.href} className={`mt-5 ${primary}`}>{action.label}</Link>}
    </div>
  );
}

export function ShopLoading({ label }: { label: string }) {
  return (
    <p role="status" className="flex items-center justify-center gap-2.5 py-24 text-sm text-gray-500">
      <Loader2 className="h-5 w-5 animate-spin" />{label}
    </p>
  );
}

/** One of a few either/or answers, such as pickup or delivery. */
export function ChoiceButton({ selected, onSelect, icon, children }: {
  selected: boolean; onSelect: () => void; icon: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <button type="button" aria-pressed={selected} onClick={onSelect}
      className={`flex min-h-14 flex-1 basis-52 items-center gap-3 rounded-lg border bg-white px-4 py-3 text-left text-sm font-semibold text-gray-900 transition-colors ${
        selected ? "!border-[color:var(--opac-accent)] ring-1 ring-[color:var(--opac-accent)]" : "border-gray-300 hover:border-gray-500"
      }`}>
      <span className="text-gray-500">{icon}</span>
      <span className="flex-1">{children}</span>
      <span aria-hidden className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border ${
        selected ? "border-transparent bg-[color:var(--opac-accent)] text-white" : "border-gray-300"
      }`}>{selected && <Check className="h-3 w-3" strokeWidth={3} />}</span>
    </button>
  );
}

export function SumRow({ label, value, note }: { label: string; value: string; note?: string | null }) {
  return (
    <div className="flex justify-between gap-4 text-sm text-gray-600">
      <span>{label}</span>
      <span className="text-right tabular-nums">{value}{note && <span className="block text-xs text-gray-500">≈ {note}</span>}</span>
    </div>
  );
}

export function TotalRow({ label, value, note }: { label: string; value: string; note?: string | null }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-t border-gray-200 pt-3">
      <span className="text-sm font-semibold text-gray-900">{label}</span>
      <span className="text-right tabular-nums">
        <span className="block text-xl font-bold leading-tight text-gray-900">{value}</span>
        {note && <span className="text-xs text-gray-500">≈ {note}</span>}
      </span>
    </div>
  );
}
