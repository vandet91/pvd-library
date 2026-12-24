"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import {
  ShoppingCart, BookOpen, Search,
  AlertCircle, ShoppingBag, Loader2, BookMarked,
  Plus, Minus, LogIn, X,
} from "lucide-react";
import PublicFooter from "@/components/shared/PublicFooter";
import FontLoader from "@/components/shared/FontLoader";
import MemberHeader from "@/components/shared/MemberHeader";
import Pagination from "@/components/shared/Pagination";
import { useLibraryName } from "@/context/library-name";
import { useLibraryLogo } from "@/context/library-logo";
import { formatPrice, formatSecondary } from "@/lib/price-format";
import { getOpacTheme } from "@/lib/opac-theme";
import type { BookCoverStyle, BookCoverFrame } from "@/components/BookCover";
import { CoverFrame } from "@/components/discover/BookCard";

/* ── Types ─────────────────────────────────────────────────────────────────── */

interface CopyItem {
  copyId:     string;
  copyNumber: number;
  condition:  string;
  price:      number | null;
  barcode:    string | null;
}

interface ForSaleBook {
  id:         string;
  title:      string;
  isbn:       string | null;
  coverImage: string | null;
  author:     { name: string } | null;
  category:   { name: string } | null;
  copies:     CopyItem[];
  lowestPrice: number | null;
}

/** Condition is always written out; the dot only helps when scanning a page. */
const CONDITION_DOT: Record<string, string> = {
  EXCELLENT: "bg-emerald-500", GOOD: "bg-emerald-500", FAIR: "bg-amber-500", POOR: "bg-orange-500", DAMAGED: "bg-rose-500",
};

const CONDITION_ORDER: Record<string, number> = {
  EXCELLENT: 0, GOOD: 1, FAIR: 2, POOR: 3, DAMAGED: 4,
};

interface RawCopy {
  id: string; copyId: string; copyNumber: number; barcode: string | null;
  condition: string; price: number | null;
  title: string; isbn: string | null; coverImage: string | null;
  author: { name: string } | null; category: { name: string } | null;
}

function groupBooks(raw: RawCopy[]): ForSaleBook[] {
  const map = new Map<string, ForSaleBook>();
  for (const c of raw) {
    let entry = map.get(c.id);
    if (!entry) {
      entry = {
        id: c.id, title: c.title, isbn: c.isbn, coverImage: c.coverImage,
        author: c.author, category: c.category,
        copies: [], lowestPrice: null,
      };
      map.set(c.id, entry);
    }
    entry.copies.push({
      copyId: c.copyId, copyNumber: c.copyNumber,
      condition: c.condition, price: c.price, barcode: c.barcode,
    });
    if (c.price != null && (entry.lowestPrice == null || c.price < entry.lowestPrice)) {
      entry.lowestPrice = c.price;
    }
  }
  for (const book of map.values()) {
    book.copies.sort((a, b) =>
      (CONDITION_ORDER[a.condition] ?? 9) - (CONDITION_ORDER[b.condition] ?? 9),
    );
  }
  return Array.from(map.values());
}

const isPriced = (c: CopyItem) => c.price != null && c.price > 0;

/* ── Main Component ─────────────────────────────────────────────────────────── */

export default function ShopClient({
  opacTheme,
  initialEnabled,
  initialCurrency,
  initialSecCur,
  initialSecRate,
  paginationMode = "loadmore",
  paginationLimit = 20,
  footerEnabled = false,
  footerShow = [],
  footerPhone = "", footerEmail = "", footerAddress = "",
  footerTelegram = "", footerHours = "", footerFacebook = "", footerWebsite = "",
  pageBg = "light" as "light" | "white" | "dark",
  pageFont = "default",
  pageFontEn = "default",
  pageFontKm = "default",
  pageCustomFonts = [] as {name:string;url:string}[],
  fullWidth = false,
  coverStyle = "spine" as BookCoverStyle,
  coverFrame = "none" as BookCoverFrame,
}: {
  opacTheme:       string;
  initialEnabled:  boolean;
  initialCurrency: string;
  initialSecCur:   string;
  initialSecRate:  number;
  paginationMode?: "loadmore" | "numbers";
  paginationLimit?: number;
  footerEnabled?: boolean;
  footerShow?: string[];
  footerPhone?: string; footerEmail?: string; footerAddress?: string;
  footerTelegram?: string; footerHours?: string; footerFacebook?: string; footerWebsite?: string;
  pageBg?: "light" | "white" | "dark";
  pageFont?: string;
  pageFontEn?: string;
  pageFontKm?: string;
  pageCustomFonts?: {name:string;url:string}[];
  fullWidth?: boolean;
  coverStyle?: BookCoverStyle;
  coverFrame?: BookCoverFrame;
}) {
  const cx = fullWidth ? "w-full px-4" : "max-w-6xl mx-auto px-4";
  const t                 = useTranslations("shop");
  const to                = useTranslations("opac");
  const { data: session } = useSession();
  const locale            = useLocale();
  const libraryName       = useLibraryName();
  const libraryLogo       = useLibraryLogo();

  const [books,       setBooks]       = useState<ForSaleBook[]>([]);
  const [showcase,    setShowcase]    = useState<ForSaleBook[]>([]); // three covers standing in the hero
  const [query,       setQuery]       = useState("");
  const [debouncedQ,  setDebouncedQ]  = useState("");
  const [page,        setPage]        = useState(1);
  const [pages,       setPages]       = useState(1);
  const [hasMore,     setHasMore]     = useState(false);
  const [total,       setTotal]       = useState(0);
  const [loading,     setLoading]     = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [cartIds,     setCartIds]     = useState<Set<string>>(new Set());
  const [adding,      setAdding]      = useState<string | null>(null);
  const [addError,    setAddError]    = useState<string | null>(null);
  const [enabled,     setEnabled]     = useState(initialEnabled);
  const [currency,    setCurrency]    = useState(initialCurrency);
  const [secCur,      setSecCur]      = useState(initialSecCur);
  const [secRate,     setSecRate]     = useState(initialSecRate);
  const [cartCount,   setCartCount]   = useState(0);
  const [theme,       setTheme]       = useState(() => getOpacTheme(opacTheme));

  // Condition label map
  const CONDITION_LABEL: Record<string, string> = {
    EXCELLENT: t("conditionExcellent"),
    GOOD:      t("conditionGood"),
    FAIR:      t("conditionFair"),
    POOR:      t("conditionPoor"),
    DAMAGED:   t("conditionDamaged"),
  };

  // Debounce search query
  useEffect(() => {
    const id = setTimeout(() => setDebouncedQ(query), 350);
    return () => clearTimeout(id);
  }, [query]);

  // Reset on filter/mode change
  useEffect(() => { setPage(1); setBooks([]); }, [debouncedQ, paginationMode]);

  const fetchBooks = useCallback(async (pageToLoad: number, append: boolean) => {
    if (append) setLoadingMore(true); else setLoading(true);
    const params = new URLSearchParams();
    if (debouncedQ) params.set("q", debouncedQ);
    params.set("page",  String(pageToLoad));
    params.set("limit", String(paginationLimit));
    const [booksRes, settingsRes] = await Promise.all([
      fetch(`/api/shop/books?${params}`),
      pageToLoad === 1 ? fetch("/api/settings") : Promise.resolve(null),
    ]);
    if (settingsRes?.ok) {
      const s: Record<string, string> = await settingsRes.json();
      if ("BOOK_SALE_ENABLED"        in s) setEnabled(s.BOOK_SALE_ENABLED === "true");
      if ("STOCK_CURRENCY"           in s) setCurrency(s.STOCK_CURRENCY ?? "USD");
      if ("STOCK_SECONDARY_CURRENCY" in s) setSecCur(s.STOCK_SECONDARY_CURRENCY ?? "");
      if ("STOCK_SECONDARY_RATE"     in s) setSecRate(parseFloat(s.STOCK_SECONDARY_RATE ?? "0") || 0);
      if ("OPAC_THEME"               in s) setTheme(getOpacTheme(s.OPAC_THEME));
    }
    const data = booksRes.ok ? await booksRes.json() : {};
    const newBooks = groupBooks(Array.isArray(data) ? data : (data.forSale ?? []));
    setBooks((prev) => append ? [...prev, ...newBooks] : newBooks);
    if (pageToLoad === 1 && !debouncedQ) {
      // Real covers first: they make the better display
      setShowcase([...newBooks].sort((a, b) => Number(!!b.coverImage) - Number(!!a.coverImage)).slice(0, 3));
    }
    setPages(data.pages ?? 1);
    setHasMore(pageToLoad < (data.pages ?? 1));
    setTotal(data.total ?? 0);
    if (pageToLoad === 1 && session) {
      const cartRes  = await fetch("/api/sale/cart");
      const cartData = cartRes.ok ? await cartRes.json() : {};
      const ids = new Set<string>((cartData.items ?? []).map((i: { copyId: string }) => i.copyId));
      setCartIds(ids);
      setCartCount(ids.size);
    }
    if (append) setLoadingMore(false); else setLoading(false);
  }, [debouncedQ, paginationLimit, session]);

  useEffect(() => { fetchBooks(1, false); }, [fetchBooks]);

  async function addToCart(bookId: string, copies: CopyItem[]) {
    if (!session) return;
    setAddError(null);
    const available = copies.filter((c) => !cartIds.has(c.copyId) && isPriced(c));
    if (available.length === 0) {
      setAddError(t("allCopiesReserved"));
      setTimeout(() => setAddError(null), 4000);
      return;
    }
    setAdding(bookId);
    for (const copy of available) {
      const res = await fetch("/api/sale/cart/items", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ copyId: copy.copyId }),
      });
      if (res.ok) {
        setCartIds((prev) => new Set([...prev, copy.copyId]));
        setCartCount((c) => c + 1);
        setAdding(null);
        return;
      }
      if (res.status !== 409) break;
    }
    setAdding(null);
    setAddError(t("allCopiesReserved"));
    setTimeout(() => setAddError(null), 4000);
  }

  async function removeFromCart(bookId: string, copyId: string) {
    if (!session) return;
    setAdding(bookId);
    await fetch("/api/sale/cart/items", {
      method:  "DELETE",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ copyId }),
    });
    setCartIds((prev) => { const n = new Set(prev); n.delete(copyId); return n; });
    setCartCount((c) => Math.max(0, c - 1));
    setAdding(null);
  }

  const priceLabel = (price: number | null) =>
    price != null ? formatPrice(price, currency) : null;
  const secLabel = (price: number | null) =>
    price != null ? formatSecondary(price, secCur, secRate) : null;

  const pageCls  = `min-h-screen opac-font-root ${pageBg === "white" ? "bg-white" : pageBg === "dark" ? "bg-slate-950 page-dark" : "bg-gray-200"}`;
  const pageVars = { "--opac-accent": theme.accentHex } as React.CSSProperties;
  const gridCols = `grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-5 gap-y-9 ${fullWidth ? "xl:grid-cols-8 2xl:grid-cols-10" : ""}`;
  const buyBtn   = `flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-60 ${theme.btnPrimary}`;

  function clearSearch() { setQuery(""); setDebouncedQ(""); }
  function scrollToBooks() {
    document.getElementById("shop-books")?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }

  /* ── Nav ── */
  const ThemedNav = (
    <nav className="sticky top-0 z-30 backdrop-blur border-b border-white/10" style={{ background: "var(--m-nav-bg)" }}>
      <div className={`${cx} h-14 flex items-center justify-between gap-2 sm:gap-4`}>
        <div className="flex items-center gap-1">
          <Link href={`/${locale}/discover`} className="flex items-center gap-2 pr-3 mr-2 border-r border-white/20">
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 overflow-hidden ${theme.navBrandBg}`}>
              {libraryLogo
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={libraryLogo} alt={libraryName} className="w-full h-full object-contain" />
                : <BookOpen className={`w-4 h-4 ${theme.navBrandIcon}`} />}
            </div>
            <span className="text-sm font-bold text-white hidden sm:block leading-none">{libraryName}</span>
          </Link>
          {/* The logo also leads to Discover, so phones drop this tab to make room for the cart */}
          <Link aria-label={t("discover")} href={`/${locale}/discover`}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white/60 hover:text-white hover:bg-white/10 transition-colors ${session && cartCount > 0 ? "max-sm:hidden" : ""}`}>
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{t("discover")}</span>
          </Link>
          <Link aria-label={t("eLibrary")} href={`/${locale}/ebooks`}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white/60 hover:text-white hover:bg-white/10 transition-colors">
            <BookMarked className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{t("eLibrary")}</span>
          </Link>
          <span className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white ${theme.navActiveTab} cursor-default`}>
            <ShoppingBag className={`w-3.5 h-3.5 ${theme.navBrandIcon}`} />
            <span className="hidden lg:inline">{t("bookstore")}</span>
          </span>
        </div>
        <div className="flex items-center gap-1">
          {session && cartCount > 0 && (
            <Link aria-label={t("cart")} href={`/${locale}/shop/cart`}
              className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white/60 hover:text-white hover:bg-white/10 transition-colors">
              <ShoppingCart className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">{t("cart")}</span>
              <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-white text-gray-900 text-[9px] font-bold rounded-full flex items-center justify-center leading-none">
                {cartCount}
              </span>
            </Link>
          )}
          <MemberHeader theme="dark" basketCount={0} />
        </div>
      </div>
    </nav>
  );

  /* ── Not available ── */
  if (!loading && !enabled) {
    return (
      <div className={pageCls} style={pageVars}>
      <FontLoader
        fonts={pageFontEn !== "default" || pageFontKm !== "default"
          ? { en: pageFontEn, km: pageFontKm }
          : undefined}
        font={pageFont}
        customFonts={pageCustomFonts}
      />
        {ThemedNav}
        <main className="mx-auto max-w-md px-4 py-24 text-center">
          <h1 className="text-2xl font-bold text-gray-900">{t("notAvailable")}</h1>
          <p className="mt-2 text-base text-gray-500">{t("notAvailableDesc")}</p>
          <Link href={`/${locale}/discover`} className={`mt-6 inline-flex h-11 items-center rounded-lg px-5 text-sm font-semibold text-white transition-colors ${theme.btnPrimary}`}>
            {t("browseLibrary")}
          </Link>
        </main>
      </div>
    );
  }

  return (
    <>
    <div className={pageCls} style={pageVars}>
      <FontLoader
        fonts={pageFontEn !== "default" || pageFontKm !== "default"
          ? { en: pageFontEn, km: pageFontKm }
          : undefined}
        font={pageFont}
        customFonts={pageCustomFonts}
      />
      {ThemedNav}

      {/* Problem adding to the cart: stays in view wherever the page is scrolled */}
      {addError && (
        <div role="alert" className="fixed right-4 top-4 z-[60] flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-xl bg-gray-900 px-4 py-3 text-sm text-white shadow-2xl">
          <AlertCircle className="h-4 w-4 flex-shrink-0 text-amber-400" />
          {addError}
          <button onClick={() => setAddError(null)} aria-label={to("close")}><X className="h-4 w-4 text-white/60 hover:text-white" /></button>
        </div>
      )}

      {/* ── Hero ── */}
      <header className="relative overflow-hidden text-white" style={{ background: "var(--m-hero-bg)" }}>
        <div className={`${cx} relative`}>
          <div className="flex items-center gap-10">
            <div className="min-w-0 flex-1 py-10 sm:py-14">
              <h1 className="mb-2 text-3xl font-bold leading-tight text-balance sm:text-4xl lg:text-[2.75rem]">{t("heroStoreTitle")}</h1>
              <p className="mb-6 text-base text-white/75">{t("heroStoreSubtitle")}</p>
              <div className="opac-ring relative flex max-w-2xl items-center rounded-xl bg-white shadow-lg">
                <span className="pointer-events-none absolute left-4 text-gray-500">
                  {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Search className="h-5 w-5" />}
                </span>
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { setDebouncedQ(query); scrollToBooks(); } }}
                  placeholder={t("searchPlaceholder")}
                  aria-label={t("searchPlaceholder")}
                  className="h-14 w-full rounded-xl bg-transparent pl-12 pr-12 text-base text-gray-900 placeholder:text-gray-500 focus:outline-none"
                />
                {query && (
                  <button onClick={clearSearch} aria-label={to("clearFilters")}
                    className="absolute right-2 flex h-10 w-10 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-500/10 hover:text-gray-800">
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {showcase.length === 3 && (
              <div className="hidden flex-shrink-0 items-end self-end pr-2 animate-fade-in lg:flex" aria-hidden>
                {showcase.map((book, i) => (
                  <div key={book.id} className={["w-32 -mr-4 -rotate-6 translate-y-5", "z-10 w-44 translate-y-3", "w-32 -ml-4 rotate-6 translate-y-5"][i]}>
                    <CoverFrame book={book} coverStyle={coverStyle} coverFrame="shadow" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ── Books ── */}
      <main id="shop-books" className={`${cx} min-h-[50vh] scroll-mt-14 pb-14 pt-12`}>
        <div id="shop-books-top" className="mb-7 flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="text-2xl font-bold leading-tight text-gray-900">{debouncedQ ? to("results") : t("availableTitles")}</h2>
          {!loading && <span aria-live="polite" className="text-sm tabular-nums text-gray-500">{(total || books.length).toLocaleString()}</span>}
        </div>

        {loading ? (
          <div className={gridCols}>
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="animate-pulse">
                <div className="aspect-[2/3] rounded-l-[3px] rounded-r-lg bg-gray-200" />
                <div className="mt-3 h-3.5 w-4/5 rounded bg-gray-200" />
                <div className="mt-2 h-3 w-3/5 rounded bg-gray-200" />
                <div className="mt-3 h-10 rounded-lg bg-gray-200" />
              </div>
            ))}
          </div>

        ) : books.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 px-6 py-16 text-center">
            <p className="text-base font-semibold text-gray-900">{debouncedQ ? to("noResults") : t("noBooksTitle")}</p>
            {!debouncedQ && <p className="mt-1 text-sm text-gray-500">{t("noBooksDesc")}</p>}
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              {debouncedQ && (
                <button onClick={clearSearch} className={`h-11 rounded-lg px-5 text-sm font-semibold text-white transition-colors ${theme.btnPrimary}`}>{to("clearFilters")}</button>
              )}
              <Link href={`/${locale}/discover`} className="flex h-11 items-center rounded-lg border border-gray-300 bg-white px-5 text-sm font-semibold text-gray-800 transition-colors hover:border-gray-500">
                {t("browseLibrary")}
              </Link>
            </div>
          </div>

        ) : (
          <>
            <div className={gridCols}>
              {books.map((book) => {
                const priced      = book.copies.filter(isPriced);
                const cartCopies  = book.copies.filter((c) => cartIds.has(c.copyId));
                const nextCopy    = priced.find((c) => !cartIds.has(c.copyId));
                // Price and condition both describe the copy the button would add
                const shown       = nextCopy ?? priced[0] ?? book.copies[0];
                const secondary   = isPriced(shown) ? secLabel(shown.price) : null;
                const busy        = adding === book.id;

                return (
                  <article key={book.id} className="group flex min-w-0 flex-col">
                    <div className="transition-transform duration-300 ease-out group-hover:-translate-y-1.5">
                      <CoverFrame book={book} coverStyle={coverStyle} coverFrame={coverFrame} />
                    </div>

                    <h3 className="mt-3 line-clamp-2 text-sm font-semibold leading-snug text-gray-900">{book.title}</h3>
                    <p className="mt-0.5 truncate text-xs text-gray-500">{book.author?.name ?? t("unknownAuthor")}</p>

                    <div className="mb-3 mt-auto pt-2">
                      {isPriced(shown) && (
                        <p className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
                          <span className="text-base font-bold text-gray-900">{priceLabel(shown.price)}</span>
                          {secondary && <span className="text-xs text-gray-500">≈ {secondary}</span>}
                        </p>
                      )}
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-gray-600">
                        <span aria-hidden className={`h-1.5 w-1.5 flex-shrink-0 rounded-full ${CONDITION_DOT[shown.condition] ?? "bg-gray-400"}`} />
                        <span className="truncate">
                          {CONDITION_LABEL[shown.condition] ?? shown.condition}
                          {book.copies.length > 1 && <> · {t("copies", { count: book.copies.length })}</>}
                        </span>
                      </p>
                    </div>

                    {priced.length === 0 ? (
                      <p className="flex min-h-10 items-center justify-center rounded-lg border border-gray-200 px-2 py-2 text-center text-xs text-gray-600">{t("contactLibraryForPrice")}</p>
                    ) : !session ? (
                      <Link href={`/${locale}/member/login`} className={buyBtn}>{t("signInToBuy")}</Link>
                    ) : cartCopies.length > 0 ? (
                      <div className="flex min-h-10 items-center justify-between rounded-lg border border-gray-300 bg-white">
                        <button onClick={() => removeFromCart(book.id, cartCopies[cartCopies.length - 1].copyId)} disabled={busy}
                          aria-label={t("removeOne", { title: book.title })}
                          className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-700 transition-colors hover:bg-gray-500/10 disabled:opacity-40">
                          <Minus className="h-4 w-4" />
                        </button>
                        <span aria-live="polite" className="text-xs font-semibold tabular-nums text-gray-900">
                          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : t("inCart", { count: cartCopies.length })}
                        </span>
                        <button onClick={() => addToCart(book.id, book.copies)} disabled={busy || !nextCopy}
                          aria-label={t("addOne", { title: book.title })}
                          className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-700 transition-colors hover:bg-gray-500/10 disabled:opacity-40">
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <button onClick={() => addToCart(book.id, book.copies)} disabled={busy} className={buyBtn}>
                        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShoppingCart className="h-4 w-4 flex-shrink-0" />}
                        {t("addToCart")}
                      </button>
                    )}
                  </article>
                );
              })}
            </div>

            {/* Pagination */}
            {paginationMode === "numbers" ? (
              pages > 1 && (
                <div className="mt-8">
                  <Pagination page={page} pages={pages} total={total} limit={paginationLimit}
                    onPage={(p) => {
                      setPage(p); fetchBooks(p, false);
                      const el = document.getElementById("shop-books-top");
                      if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 72, behavior: "instant" });
                    }} />
                </div>
              )
            ) : (
              hasMore && (
                <div className="mt-8 flex justify-center">
                  <button
                    onClick={() => { const next = page + 1; setPage(next); fetchBooks(next, true); }}
                    disabled={loadingMore}
                    className="flex items-center gap-2 px-6 py-2.5 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-all disabled:opacity-50">
                    {loadingMore ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    {loadingMore ? to("loadingMore") : to("loadMore")}
                  </button>
                </div>
              )
            )}

            {/* Sign-in CTA */}
            {!session && (
              <div className={`mt-14 flex flex-col items-center justify-between gap-4 rounded-xl p-6 sm:flex-row sm:p-8 ${theme.ctaBg}`}>
                <div>
                  <h3 className="text-lg font-bold text-white">{t("readyToBuy")}</h3>
                  <p className="mt-1 text-sm text-white/75">{t("signInPrompt")}</p>
                </div>
                <Link href={`/${locale}/member/login`}
                  className="flex h-11 flex-shrink-0 items-center gap-2 rounded-lg bg-white px-5 text-sm font-semibold text-gray-800 transition-colors hover:bg-gray-50">
                  <LogIn className="h-4 w-4" />{t("signIn")}
                </Link>
              </div>
            )}
          </>
        )}
      </main>
    </div>

    <PublicFooter
      enabled={footerEnabled}
      show={footerShow}
      navCss={theme.navCss}
      accentHex={theme.accentHex}
      phone={footerPhone}
      email={footerEmail}
      address={footerAddress}
      telegram={footerTelegram}
      hours={footerHours}
      facebook={footerFacebook}
      website={footerWebsite}
      fullWidth={fullWidth}
    />
    </>
  );
}
