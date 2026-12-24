"use client";

import { useState, useEffect, useCallback } from "react";
import { useTranslations, useLocale } from "next-intl";
import Link from "next/link";
import PublicFooter from "@/components/shared/PublicFooter";
import FontLoader from "@/components/shared/FontLoader";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Search, BookOpen, BookMarked, ChevronLeft, ChevronRight, X, ShoppingBag, ArrowRight, Loader2,
} from "lucide-react";
import MemberHeader from "@/components/shared/MemberHeader";
import Pagination from "@/components/shared/Pagination";
import { StarDisplay, StarInput } from "@/components/shared/StarRating";
import { getOpacTheme } from "@/lib/opac-theme";
import { useLibraryName } from "@/context/library-name";
import { useLibraryLogo } from "@/context/library-logo";
import useEmblaCarousel from "embla-carousel-react";
import Autoplay from "embla-carousel-autoplay";
import BookSearchChat from "@/components/BookSearchChat";
import type { BookCoverStyle, BookCoverFrame } from "@/components/BookCover";
import { CoverFrame, RatingLabel } from "@/components/discover/BookCard";
import EbookCard, { EBOOK_TYPES, EbookTypeLabel, ebookCover, type Ebook } from "@/components/discover/EbookCard";

const TYPES = ["ALL", ...Object.keys(EBOOK_TYPES)];

/** With only a handful of titles the full list says it all, so the "new" and "most viewed" sections stay hidden. */
const MIN_FOR_SECTIONS = 7;

export default function EbooksClient({
  opacTheme,
  initialSaleEnabled,
  initialAiEnabled,
  ebookCount = 0,
  paginationMode = "loadmore",
  paginationLimit = 20,
  footerEnabled = false,
  footerShow = [],
  footerPhone = "", footerEmail = "", footerAddress = "",
  footerTelegram = "", footerHours = "", footerWhatsapp = "", footerWebsite = "",
  footerDescription = "",
  pageBg = "light" as "light" | "white" | "dark",
  pageFont = "default",
  pageFontEn = "default",
  pageFontKm = "default",
  pageCustomFonts = [] as {name:string;url:string}[],
  fullWidth = false,
  coverStyle = "spine" as BookCoverStyle,
  coverFrame = "none" as BookCoverFrame,
}: {
  opacTheme: string;
  initialSaleEnabled: boolean;
  initialAiEnabled: boolean;
  /** Known from the server, so space for the sections is held only when they will appear. */
  ebookCount?: number;
  paginationMode?: "loadmore" | "numbers";
  paginationLimit?: number;
  footerEnabled?: boolean;
  footerShow?: string[];
  footerPhone?: string; footerEmail?: string; footerAddress?: string;
  footerTelegram?: string; footerHours?: string; footerWhatsapp?: string; footerWebsite?: string;
  footerDescription?: string;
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
  const t   = useTranslations("ebooks");
  const tc  = useTranslations("common");
  const to  = useTranslations("opac");
  const trt = useTranslations("ratings");
  const locale = useLocale();
  const libraryName = useLibraryName();
  const libraryLogo = useLibraryLogo();
  const router = useRouter();
  const { status } = useSession();

  const [ebooks,      setEbooks]      = useState<Ebook[]>([]);
  const [featured,        setFeatured]        = useState<Ebook[]>([]);
  const [mostViewed,      setMostViewed]      = useState<Ebook[]>([]);
  const [sectionsLoading, setSectionsLoading] = useState(true);
  const [query,          setQuery]          = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [typeFilter,     setTypeFilter]     = useState("ALL");
  const [loading,        setLoading]        = useState(true);
  const [loadingMore,    setLoadingMore]    = useState(false);
  const [page,           setPage]           = useState(1);
  const [pages,          setPages]          = useState(1);
  const [hasMore,        setHasMore]        = useState(false);
  const [total,          setTotal]          = useState(0);
  const [aiEnabled,      setAiEnabled]      = useState(initialAiEnabled);
  const [saleEnabled,    setSaleEnabled]    = useState(initialSaleEnabled);
  // Initialise with the server-supplied theme key — no flash possible
  const [theme,          setTheme]          = useState(getOpacTheme(opacTheme));

  // ── Rating modal state ──
  const [ratingTarget,  setRatingTarget]  = useState<Ebook | null>(null);
  const [ratingData,    setRatingData]    = useState<{ avg: number | null; count: number; myRating: { id: string; score: number; review: string | null } | null } | null>(null);
  const [ratingScore,   setRatingScore]   = useState(0);
  const [ratingReview,  setRatingReview]  = useState("");
  const [ratingLoading, setRatingLoading] = useState(false);
  const [ratingToast,   setRatingToast]   = useState<string | null>(null);

  // Carousel
  const [carouselPlugins] = useState(() => [Autoplay({
    delay: 5000, stopOnInteraction: false, stopOnMouseEnter: true, stopOnFocusIn: true,
    breakpoints: { "(prefers-reduced-motion: reduce)": { active: false } },
  })]);
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: true, align: "start" }, carouselPlugins);

  // Keep in sync if settings changed since the page was SSR'd
  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.ok ? r.json() : {})
      .then((d: Record<string, string>) => {
        if ("AI_SEARCH_MEMBER"  in d) setAiEnabled(d.AI_SEARCH_MEMBER !== "false");
        if ("BOOK_SALE_ENABLED" in d) setSaleEnabled(d.BOOK_SALE_ENABLED === "true");
        if ("OPAC_THEME"        in d) setTheme(getOpacTheme(d.OPAC_THEME));
      })
      .catch(() => {});
  }, []);

  // Load featured (newest) and most viewed once
  useEffect(() => {
    Promise.all([
      fetch("/api/ebooks?sort=newest&limit=8").then((r) => r.json()),
      fetch("/api/ebooks?sort=views&limit=8").then((r) => r.json()),
    ]).then(([newest, viewed]: [Ebook[], Ebook[]]) => {
      setFeatured(newest.slice(0, 8));
      setMostViewed(viewed.slice(0, 8));
      setSectionsLoading(false);
    }).catch(() => setSectionsLoading(false));
  }, []);

  // Debounce the text query — type filter changes stay instant
  useEffect(() => {
    const id = setTimeout(() => setDebouncedQuery(query), 350);
    return () => clearTimeout(id);
  }, [query]);

  // Reset on filter/mode change
  useEffect(() => { setPage(1); setEbooks([]); }, [debouncedQuery, typeFilter, paginationMode]);

  const fetchEbooks = useCallback(async (pageToLoad: number, append: boolean) => {
    if (append) setLoadingMore(true); else setLoading(true);
    const params = new URLSearchParams();
    if (debouncedQuery)       params.set("q", debouncedQuery);
    if (typeFilter !== "ALL") params.set("type", typeFilter);
    params.set("page",  String(pageToLoad));
    params.set("limit", String(paginationLimit));
    const data = await fetch(`/api/ebooks?${params}`).then((r) => r.json());
    const newItems: Ebook[] = Array.isArray(data) ? data : (data.ebooks ?? []);
    setEbooks((prev) => append ? [...prev, ...newItems] : newItems);
    setPages(data.pages ?? 1);
    setHasMore(pageToLoad < (data.pages ?? 1));
    setTotal(data.total ?? 0);
    if (append) setLoadingMore(false); else setLoading(false);
  }, [debouncedQuery, typeFilter, paginationLimit]);

  useEffect(() => { fetchEbooks(1, false); }, [fetchEbooks]);

  // Fetch ratings when rating modal opens; clear on close
  useEffect(() => {
    if (!ratingTarget) { setRatingData(null); setRatingScore(0); setRatingReview(""); return; }
    fetch(`/api/ratings?ebookId=${ratingTarget.id}`)
      .then((r) => r.ok ? r.json() : null)
      .then((d) => {
        if (!d) return;
        setRatingData(d);
        if (d.myRating) { setRatingScore(d.myRating.score); setRatingReview(d.myRating.review ?? ""); }
      })
      .catch(() => {});
  }, [ratingTarget]);

  useEffect(() => {
    if (!ratingTarget) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setRatingTarget(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ratingTarget]);

  async function handleRatingSubmit() {
    if (!ratingTarget || !ratingScore) return;
    setRatingLoading(true);
    try {
      const res = await fetch("/api/ratings", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ ebookId: ratingTarget.id, score: ratingScore, review: ratingReview }),
      });
      if (res.ok) {
        const updated = await fetch(`/api/ratings?ebookId=${ratingTarget.id}`).then((r) => r.json());
        setRatingData(updated);
        const refresh = (list: Ebook[]) => list.map((e) =>
          e.id === ratingTarget.id
            ? { ...e, avgRating: updated.avg, ratingCount: updated.count }
            : e
        );
        setEbooks(refresh); setFeatured(refresh); setMostViewed(refresh);
        setRatingToast(ratingData?.myRating ? trt("ratingUpdated") : trt("ratingSubmitted"));
        setTimeout(() => setRatingToast(null), 3000);
      }
    } finally { setRatingLoading(false); }
  }

  async function handleRatingDelete() {
    if (!ratingData?.myRating || !ratingTarget) return;
    setRatingLoading(true);
    try {
      const res = await fetch(`/api/ratings/${ratingData.myRating.id}`, { method: "DELETE" });
      if (res.ok) {
        const updated = await fetch(`/api/ratings?ebookId=${ratingTarget.id}`).then((r) => r.json());
        setRatingData(updated); setRatingScore(0); setRatingReview("");
        const refresh = (list: Ebook[]) => list.map((e) =>
          e.id === ratingTarget.id
            ? { ...e, avgRating: updated.avg, ratingCount: updated.count }
            : e
        );
        setEbooks(refresh); setFeatured(refresh); setMostViewed(refresh);
        setRatingToast(trt("ratingDeleted"));
        setTimeout(() => setRatingToast(null), 3000);
      }
    } finally { setRatingLoading(false); }
  }

  const hasFilters      = !!query || typeFilter !== "ALL";
  const showHero        = !hasFilters;
  const showSections    = showHero && featured.length >= MIN_FOR_SECTIONS;
  const signedIn        = status === "authenticated";
  // Real covers first: they make the better display
  const displayBooks    = [...mostViewed].sort((a, b) => Number(!!b.coverImage) - Number(!!a.coverImage)).slice(0, 3);
  const typeLabel       = (type: string) => type === "ALL" ? t("allTypes") : t(EBOOK_TYPES[type].labelKey as Parameters<typeof t>[0]);
  const gridCols        = `grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-5 gap-y-8 ${fullWidth ? "xl:grid-cols-8 2xl:grid-cols-10" : ""}`;

  function clearFilters() { setQuery(""); setDebouncedQuery(""); setTypeFilter("ALL"); }
  function scrollToCatalog() {
    document.getElementById("ebook-catalog")?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }

  return (
    <>
    <div className={`min-h-screen opac-font-root ${pageBg === "white" ? "bg-white" : pageBg === "dark" ? "bg-slate-950 page-dark" : "bg-gray-200"}`}
      style={{ "--opac-accent": theme.accentHex } as React.CSSProperties}>
      <FontLoader
        fonts={pageFontEn !== "default" || pageFontKm !== "default"
          ? { en: pageFontEn, km: pageFontKm }
          : undefined}
        font={pageFont}
        customFonts={pageCustomFonts}
      />

      {/* ── Sticky top nav ──────────────────────────────────────────────── */}
      <nav className="sticky top-0 z-30 backdrop-blur border-b border-white/10" style={{ background: 'var(--m-nav-bg)' }}>
        <div className={`${cx} h-14 flex items-center justify-between gap-4`}>

          {/* Brand + page tabs */}
          <div className="flex items-center gap-1">
            <Link href={`/${locale}/discover`}
              className="flex items-center gap-2 pr-3 mr-2 border-r border-white/20">
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 overflow-hidden ${theme.navBrandBg}`}>
                {libraryLogo
                  ? <img src={libraryLogo} alt={libraryName} className="w-full h-full object-contain" /> // eslint-disable-line @next/next/no-img-element
                  : <BookMarked className={`w-4 h-4 ${theme.navBrandIcon}`} />}
              </div>
              <span className="text-sm font-bold text-white hidden sm:block leading-none">{libraryName}</span>
            </Link>

            <Link href={`/${locale}/discover`}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white/60 hover:text-white hover:bg-white/10 transition-colors">
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline whitespace-nowrap">{to("discover")}</span>
            </Link>

            <span className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white ${theme.navActiveTab} cursor-default whitespace-nowrap`}>
              <BookMarked className={`w-3.5 h-3.5 ${theme.navBrandIcon}`} />
              <span className="hidden sm:inline">{to("eLibrary")}</span>
            </span>

            {saleEnabled && (
              <Link href={`/${locale}/shop`}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white/60 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap">
                <ShoppingBag className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{to("shop")}</span>
              </Link>
            )}
          </div>

          {/* User actions */}
          <MemberHeader theme="dark" />
        </div>
      </nav>

      {/* ── Hero ────────────────────────────────────────────────────────── */}
      <header className="text-white overflow-hidden relative" style={{ background: 'var(--m-hero-bg)' }}>
        <div className={`${cx} relative`}>
          <div className="flex items-center gap-10">

            {/* ── Left: text + search ── */}
            <div className="flex-1 min-w-0 py-10 sm:py-14">
              <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold leading-tight text-balance mb-2">{t("title")}</h1>
              <p className="text-white/75 text-base mb-6">{t("subtitle")}</p>

              {/* Search — filters as you type */}
              <div className="opac-ring relative flex max-w-2xl items-center rounded-xl bg-white shadow-lg">
                <span className="pointer-events-none absolute left-4 text-gray-500">
                  {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Search className="h-5 w-5" />}
                </span>
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { setDebouncedQuery(query); scrollToCatalog(); } }}
                  placeholder={t("searchPlaceholder")}
                  aria-label={t("searchPlaceholder")}
                  className="h-14 w-full rounded-xl bg-transparent pl-12 pr-12 text-base text-gray-900 placeholder:text-gray-500 focus:outline-none"
                />
                {query && (
                  <button
                    onClick={() => { setQuery(""); setDebouncedQuery(""); }}
                    aria-label={to("clearFilters")}
                    className="absolute right-2 flex h-10 w-10 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-800 transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* Browse by type — scrolls sideways on phones */}
              <div role="group" aria-label={t("ebookType")}
                className="scrollbar-hide -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
                {TYPES.map((type) => {
                  const on   = typeFilter === type;
                  const Icon = EBOOK_TYPES[type]?.icon;
                  return (
                    <button key={type} aria-pressed={on} onClick={() => setTypeFilter(type)}
                      className={`flex h-9 flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition-colors
                        ${on ? "bg-white text-slate-900" : "bg-white/12 text-white hover:bg-white/25"}`}>
                      {Icon && <Icon aria-hidden className="h-3.5 w-3.5" />}
                      {typeLabel(type)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ── Right: bookstore card (when sale on) or decorative SVG ── */}
            {saleEnabled ? (
              <Link
                href={`/${locale}/shop`}
                className="hidden lg:block flex-shrink-0 select-none group"
                style={{ width: 270 }}
              >
                <div className="rounded-2xl overflow-hidden shadow-2xl border border-white/10 group-hover:-translate-y-1.5 group-hover:shadow-[0_24px_64px_rgba(0,0,0,0.55)] transition-all duration-300">
                  {/* Dark navy header */}
                  <div className="flex items-center justify-between px-4 py-2.5" style={{ background: "#16142e" }}>
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-md flex items-center justify-center" style={{ background: "rgba(255,255,255,0.12)" }}>
                        <BookOpen className="w-3.5 h-3.5 text-white" />
                      </div>
                      <span className="font-black text-white text-sm tracking-tight">BOOK</span>
                      <span className="text-white/40 font-light text-sm tracking-[0.18em]">store</span>
                    </div>
                    <span className="text-white/35 text-[11px]">{to("browseAndBuy")}</span>
                  </div>
                  {/* Warm cream bookshelf */}
                  <div className="px-3 pt-4 pb-0" style={{ background: "#f5ead5" }}>
                    <div className="flex items-end gap-[3px]">
                      {[
                        { w: 14, h: 52, c: "#8b5e3c" }, { w: 13, h: 44, c: "#5c3d2e" },
                        { w: 16, h: 58, c: "#3b4a6b" }, { w: 13, h: 48, c: "#7a5c3b" },
                        { w: 17, h: 62, c: "#c4a882" }, { w: 12, h: 42, c: "#4a3728" },
                        { w: 14, h: 56, c: "#2d3f5c" }, { w: 16, h: 47, c: "#9b7c55" },
                        { w: 13, h: 60, c: "#3d2b1e" }, { w: 12, h: 45, c: "#8a7065" },
                        { w: 15, h: 53, c: "#1e3a5f" }, { w: 13, h: 50, c: "#7c6550" },
                        { w: 16, h: 57, c: "#c8b89a" }, { w: 12, h: 41, c: "#5c4535" },
                      ].map((book, i) => (
                        <div key={i} className="rounded-t-[2px] flex-shrink-0"
                          style={{ width: book.w, height: book.h, backgroundColor: book.c }} />
                      ))}
                      {/* Plant + stacked books */}
                      <div className="ml-2 flex-shrink-0 flex flex-col items-center">
                        <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
                          <ellipse cx="10" cy="14" rx="7" ry="5" fill="#4ade80" transform="rotate(-25 10 14)" />
                          <ellipse cx="18" cy="12" rx="7" ry="5" fill="#22c55e" transform="rotate(20 18 12)" />
                          <ellipse cx="14" cy="16" rx="5" ry="3.5" fill="#16a34a" />
                          <rect x="12" y="19" width="4" height="7" rx="2" fill="#78350f" />
                          <rect x="8" y="25" width="12" height="2.5" rx="1.25" fill="#92400e" />
                        </svg>
                        <div className="w-10 h-2.5 rounded-sm mb-0.5" style={{ backgroundColor: "#8b5e3c" }} />
                        <div className="w-9 h-2.5 rounded-sm" style={{ backgroundColor: "#c4a882" }} />
                      </div>
                    </div>
                    {/* Wooden shelf board */}
                    <div className="h-3 w-full rounded-sm" style={{ background: "#9b6b3e", boxShadow: "0 2px 6px rgba(0,0,0,0.25)" }} />
                  </div>
                  {/* Cream CTA footer */}
                  <div className="flex items-center justify-between px-4 py-2.5" style={{ background: "#f5ead5" }}>
                    <span className="text-xs font-medium" style={{ color: "#5c4535" }}>{to("booksForPurchase")}</span>
                    <span className="flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-bold text-gray-900 group-hover:gap-1.5 transition-all"
                      style={{ background: "#f5b731" }}>
                      {to("visitStore")} <ArrowRight className="w-3 h-3" />
                    </span>
                  </div>
                </div>
              </Link>
            ) : displayBooks.length === 3 ? (
              /* The three most-opened e-books, standing on the edge of the page */
              <div className="hidden lg:flex flex-shrink-0 self-end items-end animate-fade-in pr-2" aria-hidden>
                {displayBooks.map((ebook, i) => (
                  <Link key={ebook.id} href={`/${locale}/ebooks/${ebook.id}`} tabIndex={-1}
                    className={`group block transition-transform duration-300 hover:-translate-y-2
                      ${["w-32 -mr-4 -rotate-6 translate-y-5", "z-10 w-44 translate-y-3", "w-32 -ml-4 rotate-6 translate-y-5"][i]}`}>
                    <CoverFrame book={ebookCover(ebook, locale)} coverStyle={coverStyle} coverFrame="shadow" />
                  </Link>
                ))}
              </div>
            ) : null}

          </div>
        </div>
      </header>

      {showHero && sectionsLoading && ebookCount >= MIN_FOR_SECTIONS && (
        <section aria-hidden className={`${cx} pt-12 w-full animate-pulse`}>
          <div className="mb-6 h-14 w-48 rounded bg-gray-200" />
          <div className="flex gap-5 overflow-hidden">
            {Array.from({ length: fullWidth ? 10 : 6 }).map((_, i) => (
              <div key={i} className={`flex-shrink-0 w-[42%] sm:w-[31%] md:w-[23%] lg:w-[calc(16.666%-1.05rem)] ${fullWidth ? "xl:w-[calc(12.5%-1.1rem)]" : ""}`}>
                <div className="aspect-[2/3] rounded-l-[3px] rounded-r-lg bg-gray-200" />
                <div className="mt-3 h-14 w-4/5 rounded bg-gray-200" />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── New in the E-Library ─────────────────────────────────────────── */}
      {showSections && (
        <section className={`${cx} pt-12 w-full`}>
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold leading-tight text-gray-900">{t("featured")}</h2>
              <p className="mt-1 text-sm text-gray-500">{t("featuredSubtitle", { count: featured.length })}</p>
            </div>
            <div className="flex flex-shrink-0 items-center gap-2">
              <button onClick={scrollToCatalog}
                className="hidden h-10 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-gray-700 hover:underline underline-offset-4 sm:flex">
                {t("viewAll")} <ChevronRight className="h-4 w-4" />
              </button>
              <button onClick={() => emblaApi?.scrollPrev()} aria-label={to("previous")}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-gray-300 bg-white text-gray-700 transition-colors hover:border-gray-500">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button onClick={() => emblaApi?.scrollNext()} aria-label={to("next")}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-gray-300 bg-white text-gray-700 transition-colors hover:border-gray-500">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Vertical padding leaves room for shadows and the hover lift inside overflow-hidden */}
          <div ref={emblaRef} className="-mx-3 -my-4 overflow-hidden px-3 py-4">
            <div className="-ml-5 flex">
              {featured.map((ebook) => (
                <div key={ebook.id}
                  className={`min-w-0 flex-[0_0_46%] pl-5 sm:flex-[0_0_33.333%] md:flex-[0_0_25%] lg:flex-[0_0_16.666%] ${fullWidth ? "xl:flex-[0_0_12.5%] 2xl:flex-[0_0_10%]" : ""}`}>
                  <EbookCard ebook={ebook} coverStyle={coverStyle} coverFrame={coverFrame} signedIn={signedIn} />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── Most viewed — a ranked list, numbers first ────────────────────── */}
      {showSections && mostViewed.length > 0 && (
        <section className={`${cx} pt-14 w-full`}>
          <h2 className="text-2xl font-bold leading-tight text-gray-900">{t("mostViewed")}</h2>
          <p className="mb-5 mt-1 text-sm text-gray-500">{t("mostViewedSubtitle")}</p>
          <ol className="grid gap-x-10 border-t border-gray-200 md:grid-flow-col md:grid-cols-2 md:grid-rows-4">
            {mostViewed.map((ebook, idx) => {
              const cover = ebookCover(ebook, locale);
              return (
                <li key={ebook.id} className="min-w-0 border-b border-gray-200">
                  <Link href={`/${locale}/ebooks/${ebook.id}`} className="group flex w-full items-center gap-4 py-3">
                    <span className={`w-8 flex-shrink-0 text-center text-2xl font-bold tabular-nums ${idx < 3 ? "text-gray-900" : "text-gray-400"}`}>
                      {idx + 1}
                    </span>
                    <CoverFrame book={cover} coverStyle={coverStyle} coverFrame={coverFrame} className="w-12 flex-shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-sm font-semibold leading-snug text-gray-900 group-hover:underline underline-offset-2">{cover.title}</span>
                      {cover.author && <span className="mt-0.5 block truncate text-xs text-gray-500">{cover.author.name}</span>}
                      <span className="mt-1 flex items-center gap-3"><EbookTypeLabel ebook={ebook} /><RatingLabel value={ebook.avgRating} /></span>
                    </span>
                    <span className="flex-shrink-0 whitespace-nowrap text-xs tabular-nums text-gray-500">{ebook.views.toLocaleString()} {t("views")}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* ── Bookstore Banner (hidden on lg — shown in hero right panel there) ── */}
      {showHero && saleEnabled && (
        <section className={`${cx} pt-12 w-full lg:hidden`}>
          <Link href={`/${locale}/shop`} className="block group">
            <div className="rounded-2xl overflow-hidden shadow-md hover:shadow-xl group-hover:-translate-y-0.5 transition-all duration-300 cursor-pointer">
              {/* Dark navy header */}
              <div className="flex items-center justify-between px-5 py-3" style={{ background: "#16142e" }}>
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: "rgba(255,255,255,0.12)" }}>
                    <BookOpen className="w-4 h-4 text-white" />
                  </div>
                  <span className="font-black text-white text-base tracking-tight">BOOK</span>
                  <span className="text-white/40 font-light text-base tracking-[0.18em]">store</span>
                </div>
                <span className="text-white/35 text-xs">{to("browseAndBuy")}</span>
              </div>
              {/* Warm cream bookshelf */}
              <div className="px-4 pt-5 pb-0" style={{ background: "#f5ead5" }}>
                <div className="flex items-end gap-[3px]">
                  {[
                    { w: 15, h: 54, c: "#8b5e3c" }, { w: 13, h: 46, c: "#5c3d2e" },
                    { w: 17, h: 60, c: "#3b4a6b" }, { w: 14, h: 50, c: "#7a5c3b" },
                    { w: 18, h: 65, c: "#c4a882" }, { w: 13, h: 44, c: "#4a3728" },
                    { w: 15, h: 58, c: "#2d3f5c" }, { w: 17, h: 49, c: "#9b7c55" },
                    { w: 14, h: 62, c: "#3d2b1e" }, { w: 13, h: 47, c: "#8a7065" },
                    { w: 16, h: 55, c: "#1e3a5f" }, { w: 14, h: 52, c: "#7c6550" },
                    { w: 17, h: 59, c: "#c8b89a" }, { w: 13, h: 43, c: "#5c4535" },
                    { w: 15, h: 56, c: "#3b5c8a" }, { w: 14, h: 48, c: "#6b4c35" },
                  ].map((book, i) => (
                    <div key={i} className="rounded-t-[2px] flex-shrink-0"
                      style={{ width: book.w, height: book.h, backgroundColor: book.c }} />
                  ))}
                  <div className="ml-auto flex-shrink-0 flex flex-col items-center">
                    <svg width="34" height="34" viewBox="0 0 28 28" fill="none">
                      <ellipse cx="10" cy="14" rx="7" ry="5" fill="#4ade80" transform="rotate(-25 10 14)" />
                      <ellipse cx="18" cy="12" rx="7" ry="5" fill="#22c55e" transform="rotate(20 18 12)" />
                      <ellipse cx="14" cy="16" rx="5" ry="3.5" fill="#16a34a" />
                      <rect x="12" y="19" width="4" height="7" rx="2" fill="#78350f" />
                      <rect x="8" y="25" width="12" height="2.5" rx="1.25" fill="#92400e" />
                    </svg>
                    <div className="w-12 h-3 rounded-sm mb-0.5" style={{ backgroundColor: "#8b5e3c" }} />
                    <div className="w-10 h-3 rounded-sm" style={{ backgroundColor: "#c4a882" }} />
                  </div>
                </div>
                <div className="h-3.5 w-full rounded-sm" style={{ background: "#9b6b3e", boxShadow: "0 2px 8px rgba(0,0,0,0.28)" }} />
              </div>
              {/* Cream CTA footer */}
              <div className="flex items-center justify-between px-5 py-3" style={{ background: "#f5ead5" }}>
                <span className="text-sm font-medium" style={{ color: "#5c4535" }}>{to("booksAvailableForPurchase")}</span>
                <span className="flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-gray-900 group-hover:gap-2 transition-all"
                  style={{ background: "#f5b731" }}>
                  {to("visitStore")} <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>
          </Link>
        </section>
      )}

      {/* ── Main catalog ──────────────────────────────────────────────────── */}
      <main id="ebook-catalog" className={`${cx} scroll-mt-14 pb-14 pt-12 min-h-[60vh] w-full`}>
        <div id="ebook-catalog-top" className="mb-7 flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="text-2xl font-bold leading-tight text-gray-900">{hasFilters ? to("results") : t("allEbooks")}</h2>
          {!loading && <span aria-live="polite" className="text-sm tabular-nums text-gray-500">{(total || ebooks.length).toLocaleString()}</span>}
          {hasFilters && (
            <button onClick={clearFilters}
              className="ml-auto flex h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-gray-700 hover:underline underline-offset-4">
              <X className="h-4 w-4" /> {to("clearFilters")}
            </button>
          )}
        </div>

        {loading ? (
          <div className={gridCols}>
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="animate-pulse">
                <div className="aspect-[2/3] w-full rounded-l-[3px] rounded-r-lg bg-gray-200" />
                <div className="mt-3 h-3.5 w-4/5 rounded bg-gray-200" />
                <div className="mt-2 h-3 w-3/5 rounded bg-gray-200" />
              </div>
            ))}
          </div>
        ) : ebooks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 px-6 py-16 text-center">
            <p className="text-base font-semibold text-gray-900">{hasFilters ? t("noEbooks") : t("emptyTitle")}</p>
            {!hasFilters && <p className="mx-auto mt-1 max-w-md text-sm text-gray-500">{t("emptyHint")}</p>}
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              {hasFilters && (
                <button onClick={clearFilters} className={`h-11 rounded-lg px-5 text-sm font-semibold text-white transition-colors ${theme.btnPrimary}`}>
                  {to("clearFilters")}
                </button>
              )}
              <Link href={`/${locale}/discover`} className="flex h-11 items-center rounded-lg border border-gray-300 bg-white px-5 text-sm font-semibold text-gray-800 transition-colors hover:border-gray-500">
                {t("browsePrinted")}
              </Link>
            </div>
          </div>
        ) : (
          <div className={gridCols}>
            {ebooks.map((ebook) => (
              <EbookCard key={ebook.id} ebook={ebook} coverStyle={coverStyle} coverFrame={coverFrame}
                signedIn={signedIn} onRate={() => setRatingTarget(ebook)} />
            ))}
          </div>
        )}

        {/* Pagination */}
        {paginationMode === "numbers" ? (
          pages > 1 && (
            <div className="mt-8">
              <Pagination page={page} pages={pages} total={total} limit={paginationLimit}
                onPage={(p) => {
                  setPage(p); fetchEbooks(p, false);
                  const el = document.getElementById("ebook-catalog-top");
                  if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 72, behavior: "instant" });
                }} />
            </div>
          )
        ) : (
          hasMore && (
            <div className="mt-8 flex justify-center">
              <button
                onClick={() => { const next = page + 1; setPage(next); fetchEbooks(next, true); }}
                disabled={loadingMore}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-all disabled:opacity-50">
                {loadingMore ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {loadingMore ? to("loadingMore") : to("loadMore")}
              </button>
            </div>
          )
        )}
      </main>

      {aiEnabled && <BookSearchChat locale={locale} mode="ebook" />}

      {/* ── Rating modal ─────────────────────────────────────────────────── */}
      {ratingTarget && (
        <div className="animate-modal-backdrop fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-[55]"
          onClick={() => setRatingTarget(null)}>
          <div role="dialog" aria-modal="true" aria-label={ratingTarget.title} className="animate-modal-in bg-white rounded-2xl max-w-sm w-full shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="flex items-start justify-between p-5 pb-3">
              <div>
                <h3 className="text-lg font-bold text-gray-900 leading-snug line-clamp-2">
                  {locale === "km" && ratingTarget.titleKm ? ratingTarget.titleKm : ratingTarget.title}
                </h3>
                {ratingTarget.author && (
                  <p className="text-xs text-gray-400 mt-0.5">{ratingTarget.author.name}</p>
                )}
                {/* Aggregate */}
                <div className="mt-2">
                  <StarDisplay
                    avg={ratingData?.avg ?? ratingTarget.avgRating ?? null}
                    count={ratingData?.count ?? ratingTarget.ratingCount ?? 0}
                    size="sm"
                  />
                  {!ratingData?.avg && !(ratingTarget.avgRating) && (
                    <span className="text-xs text-gray-400 ml-1">{trt("noRatings")}</span>
                  )}
                </div>
              </div>
              <button onClick={() => setRatingTarget(null)} aria-label={tc("close")} className="ml-2 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600 transition-colors hover:bg-gray-200">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Rate widget */}
            <div className="px-5 pb-5">
              {status === "authenticated" ? (
                <div className="bg-gray-50 rounded-xl p-3 space-y-2">
                  <p className="text-xs font-semibold text-gray-600">{trt("rateThisEbook")}</p>
                  <StarInput value={ratingScore} onChange={setRatingScore} size="md" disabled={ratingLoading} />
                  {ratingScore > 0 && (
                    <textarea
                      rows={2}
                      value={ratingReview}
                      onChange={(e) => setRatingReview(e.target.value)}
                      placeholder={trt("reviewPlaceholder")}
                      className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400 resize-none"
                    />
                  )}
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      onClick={handleRatingSubmit}
                      disabled={!ratingScore || ratingLoading}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium ${theme.ratingBtn} text-white disabled:opacity-40 transition-colors`}
                    >
                      {ratingLoading ? trt("loading") : ratingData?.myRating ? trt("updateRating") : trt("submitRating")}
                    </button>
                    {ratingData?.myRating && (
                      <button
                        onClick={handleRatingDelete}
                        disabled={ratingLoading}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-40 transition-colors"
                      >
                        {trt("deleteRating")}
                      </button>
                    )}
                    {ratingToast && <span className="text-xs text-green-600 font-medium">{ratingToast}</span>}
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => router.push(`/${locale}/member/login`)}
                  className="text-sm text-blue-600 hover:underline"
                >
                  {trt("loginToRate")}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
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
      whatsapp={footerWhatsapp}
      website={footerWebsite}
      description={footerDescription}
      fullWidth={fullWidth}
    />
    </>
  );
}
