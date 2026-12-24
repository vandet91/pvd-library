"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import PublicFooter from "@/components/shared/PublicFooter";
import FontLoader from "@/components/shared/FontLoader";
import { useTranslations, useLocale } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Search, BookOpen, BookMarked, ChevronLeft, ChevronRight,
  ShoppingCart, CheckCircle, X, PlusCircle, Send, Loader2,
  ShoppingBag, ArrowRight, Share2, Clock, Ban,
} from "lucide-react";
import MemberHeader from "@/components/shared/MemberHeader";
import Pagination from "@/components/shared/Pagination";
import BookSearchChat from "@/components/BookSearchChat";
import SimilarBooks from "@/components/SimilarBooks";
import { StarDisplay, StarInput } from "@/components/shared/StarRating";
import type { BookCoverStyle, BookCoverFrame } from "@/components/BookCover";
import BookCard, { AvailabilityLabel, CoverFrame, RatingLabel } from "@/components/discover/BookCard";
import { shortCategoryLabel } from "@/lib/category-label";
import { getOpacTheme } from "@/lib/opac-theme";
import { useLibraryName } from "@/context/library-name";
import { useLibraryLogo } from "@/context/library-logo";
import useEmblaCarousel from "embla-carousel-react";
import Autoplay from "embla-carousel-autoplay";

/* ── Types ─────────────────────────────────────────────────────────────────── */

interface Book {
  id: string; title: string; subtitle?: string | null; edition?: string | null;
  isbn: string | null; availableCopies: number; totalCopies: number;
  referenceOnly?: boolean;
  callNumber?: string | null; location?: string | null;
  shelfLocation?: { name: string } | null;
  author: { name: string } | null;
  coAuthors?: { id: string; name: string }[];
  category: { name: string } | null;
  description: string | null; publishYear: number | null; pages: number | null;
  language: string | null; coverImage?: string | null; materialType?: string | null;
  _count?: { loans: number };
  avgRating?: number | null;
  ratingCount?: number;
}

interface Category { id: string; name: string }


/* ── Helpers ────────────────────────────────────────────────────────────────── */

function allAuthors(b: Pick<Book, "author" | "coAuthors">): string {
  const names: string[] = [];
  if (b.author?.name) names.push(b.author.name);
  for (const ca of b.coAuthors ?? []) {
    if (ca.name && ca.name !== b.author?.name) names.push(ca.name);
  }
  return names.join(", ");
}


const MATERIAL_TYPE_KEYS = ["BOOK","MAGAZINE","JOURNAL","NEWSPAPER","DVD","AUDIO_CD","THESIS","MAP","OTHER"] as const;
const MAT_CLS: Record<string, string> = {
  BOOK:"bg-blue-50 text-blue-700", MAGAZINE:"bg-pink-50 text-pink-700",
  JOURNAL:"bg-purple-50 text-purple-700", NEWSPAPER:"bg-yellow-50 text-yellow-700",
  DVD:"bg-red-50 text-red-700", AUDIO_CD:"bg-orange-50 text-orange-700",
  THESIS:"bg-teal-50 text-teal-700", MAP:"bg-green-50 text-green-700",
  OTHER:"bg-gray-100 text-gray-600",
};
const MAT_KEY: Record<string, string> = {
  BOOK:"materialBook", MAGAZINE:"materialMagazine", JOURNAL:"materialJournal",
  NEWSPAPER:"materialNewspaper", DVD:"materialDvd", AUDIO_CD:"materialAudioCd",
  THESIS:"materialThesis", MAP:"materialMap", OTHER:"materialOther",
};

/* ── Main Component ─────────────────────────────────────────────────────────── */

export default function DiscoverClient({
  opacTheme,
  initialQuery = "",
  initialCategoryId = "",
  initialBook = null,
  initialSaleEnabled,
  initialAiEnabled,
  paginationMode = "loadmore",
  paginationLimit = 20,
  initialCategories = [],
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
  initialQuery?: string;
  initialCategoryId?: string;
  initialBook?: Book | null;
  initialSaleEnabled: boolean;
  initialAiEnabled: boolean;
  paginationMode?: "loadmore" | "numbers";
  paginationLimit?: number;
  initialCategories?: Category[];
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
  const t   = useTranslations("opac");
  const tb  = useTranslations("books");
  const tc  = useTranslations("common");
  const tr  = useTranslations("requests");
  const trt = useTranslations("ratings");
  const locale      = useLocale();
  const libraryName = useLibraryName();
  const libraryLogo = useLibraryLogo();
  const router      = useRouter();
  const { data: session, status } = useSession();

  /* ── State ── */
  const [books,             setBooks]             = useState<Book[]>([]);
  const [newArrivals,       setNewArrivals]        = useState<Book[]>([]);
  const [mostBorrowed,      setMostBorrowed]       = useState<Book[]>([]);
  const [sectionsLoading,   setSectionsLoading]    = useState(true);
  const [categories,        setCategories]         = useState<Category[]>(initialCategories);
  const [query,             setQuery]              = useState(initialQuery);
  const [categoryId,        setCategoryId]         = useState(initialCategoryId);
  const [materialType,      setMaterialType]       = useState("");
  const [audienceLevel,     setAudienceLevel]      = useState("");
  const [audienceLabels,    setAudienceLabels]     = useState<Record<string, string>>({});
  const [availableOnly,     setAvailableOnly]      = useState(false);
  const [sortBy,            setSortBy]             = useState("title");
  const [loading,           setLoading]            = useState(true);
  const [selected,          setSelected]           = useState<Book | null>(initialBook);
  const [availability,      setAvailability]       = useState<{
    totalCopies: number; availableNow: number; borrowed: number;
    inQueue: number; onHoldShelf: number; canReserve: boolean;
    queueFull: boolean; nextPosition: number; queueCapacity: number;
  } | false | null>(null); // null: loading, false: not known (the queue is only shown to signed-in visitors)
  const [basket,            setBasket]             = useState<Set<string>>(new Set());
  const [reserving,         setReserving]          = useState<string | null>(null);
  const [toast,             setToast]              = useState<string | null>(null);
  const [reqOpen,           setReqOpen]            = useState(false);
  const [reqForm,           setReqForm]            = useState({ title: "", author: "", isbn: "", notes: "" });
  const [reqLoading,        setReqLoading]         = useState(false);
  const [aiEnabled,         setAiEnabled]          = useState(initialAiEnabled);
  const [theme,             setTheme]              = useState(getOpacTheme(opacTheme));
  const [saleEnabled,       setSaleEnabled]        = useState(initialSaleEnabled);
  const [debouncedQuery,    setDebouncedQuery]     = useState(initialQuery);
  const [page,              setPage]               = useState(1);
  const [pages,             setPages]              = useState(1);
  const [hasMore,           setHasMore]            = useState(false);
  const [loadingMore,       setLoadingMore]        = useState(false);
  const [total,             setTotal]              = useState(0);

  /* Rating state */
  const [ratingData,    setRatingData]    = useState<{
    avg: number | null; count: number;
    myRating: { id: string; score: number; review: string | null } | null;
  } | null>(null);
  const [ratingScore,   setRatingScore]   = useState(0);
  const [ratingReview,  setRatingReview]  = useState("");
  const [ratingLoading, setRatingLoading] = useState(false);
  const [ratingToast,   setRatingToast]   = useState<string | null>(null);

  const autoplay = useRef(Autoplay({
    delay: 5000, stopOnInteraction: false, stopOnMouseEnter: true, stopOnFocusIn: true,
    breakpoints: { "(prefers-reduced-motion: reduce)": { active: false } },
  }));
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: true, align: "start" }, [autoplay.current]);
  const [allCategoriesShown, setAllCategoriesShown] = useState(false);

  /* ── Effects ── */
  useEffect(() => {
    // categories already loaded server-side via initialCategories prop
    Promise.all([
      fetch("/api/books?limit=8&sort=newest").then((r) => r.json()),
      fetch("/api/books?sort=popular&limit=8").then((r) => r.json()),
    ]).then(([newest, popular]: [Book[], Book[]]) => {
      setNewArrivals(newest.slice(0, 8));
      setMostBorrowed(popular.slice(0, 8));
      setSectionsLoading(false);
    }).catch(() => setSectionsLoading(false));
    fetch("/api/settings").then((r) => r.ok ? r.json() : {})
      .then((s: Record<string, string>) => {
        // Keep in sync if settings changed since the page was SSR'd
        if ("AI_SEARCH_MEMBER"  in s) setAiEnabled(s.AI_SEARCH_MEMBER !== "false");
        if ("BOOK_SALE_ENABLED" in s) setSaleEnabled(s.BOOK_SALE_ENABLED === "true");
        if ("OPAC_THEME"        in s) setTheme(getOpacTheme(s.OPAC_THEME));
        if ("AUDIENCE_LEVEL_LABELS" in s) {
          try { setAudienceLabels(JSON.parse(s.AUDIENCE_LEVEL_LABELS)); } catch { /* ignore */ }
        }
      }).catch(() => {});
  }, []);

  useEffect(() => {
    if (status !== "authenticated") return;
    fetch("/api/reservations?status=PENDING")
      .then((r) => r.ok ? r.json() : [])
      .then((data: { bookId: string }[]) => {
        if (Array.isArray(data)) setBasket(new Set(data.map((r) => r.bookId)));
      }).catch(() => {});
  }, [status]);

  // Debounce the text query — filter/sort changes stay instant
  useEffect(() => {
    const id = setTimeout(() => setDebouncedQuery(query), 350);
    return () => clearTimeout(id);
  }, [query]);

  // Reset to page 1 when any filter/sort/mode changes
  useEffect(() => { setPage(1); setBooks([]); }, [debouncedQuery, categoryId, materialType, audienceLevel, availableOnly, sortBy, paginationMode]);

  // Only the latest request may update the list — a slow earlier one must not overwrite it
  const requestId = useRef(0);

  const fetchBooks = useCallback(async (pageToLoad: number, append: boolean) => {
    const id = ++requestId.current;
    if (append) setLoadingMore(true); else setLoading(true);
    const params = new URLSearchParams();
    if (debouncedQuery) params.set("q", debouncedQuery);
    if (categoryId)     params.set("categoryId", categoryId);
    if (materialType)   params.set("materialType", materialType);
    if (audienceLevel)  params.set("audienceLevel", audienceLevel);
    if (availableOnly)  params.set("available", "true");
    if (sortBy)         params.set("sort", sortBy);
    params.set("page",  String(pageToLoad));
    params.set("limit", String(paginationLimit));
    const data = await fetch(`/api/books?${params}`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    if (id !== requestId.current) return;
    if (!data) { setLoading(false); setLoadingMore(false); return; }
    const newBooks: Book[] = Array.isArray(data) ? data : (data.books ?? []);
    setBooks((prev) => append ? [...prev, ...newBooks] : newBooks);
    setPages(data.pages ?? 1);
    setHasMore(pageToLoad < (data.pages ?? 1));
    setTotal(data.total ?? 0);
    setLoading(false); setLoadingMore(false);
  }, [debouncedQuery, categoryId, materialType, audienceLevel, availableOnly, sortBy, paginationLimit]);

  useEffect(() => { fetchBooks(1, false); }, [fetchBooks]);

  // Keep the address bar in step, so refresh and copy-paste return to the same place
  const selectedId = selected?.id;
  useEffect(() => {
    const url = new URL(window.location.href);
    const put = (key: string, value?: string) => value ? url.searchParams.set(key, value) : url.searchParams.delete(key);
    put("q", debouncedQuery.trim());
    put("category", categoryId);
    put("book", selectedId);
    if (url.href !== window.location.href) window.history.replaceState(null, "", url);
  }, [debouncedQuery, categoryId, selectedId]);

  // Escape closes the book details
  useEffect(() => {
    if (!selectedId) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSelected(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId]);

  useEffect(() => {
    if (!selected) { setAvailability(null); return; }
    let cancelled = false;
    fetch(`/api/books/${selected.id}/availability`)
      .then((r) => r.ok ? r.json() : null)
      .then((d) => { if (!cancelled) setAvailability(d ?? false); })
      .catch(() => { if (!cancelled) setAvailability(false); });
    return () => { cancelled = true; };
  }, [selected]);

  useEffect(() => {
    if (!selected) { setRatingData(null); setRatingScore(0); setRatingReview(""); return; }
    fetch(`/api/ratings?bookId=${selected.id}`)
      .then((r) => r.ok ? r.json() : null)
      .then((d) => {
        if (!d) return;
        setRatingData(d);
        if (d.myRating) { setRatingScore(d.myRating.score); setRatingReview(d.myRating.review ?? ""); }
      }).catch(() => {});
  }, [selected]);

  /* ── Handlers ── */
  function patchBookRating(bookId: string, avg: number | null, count: number) {
    const patch = (list: Book[]) =>
      list.map((b) => b.id === bookId ? { ...b, avgRating: avg, ratingCount: count } : b);
    setBooks(patch); setNewArrivals(patch); setMostBorrowed(patch);
  }

  async function handleRatingSubmit() {
    if (!selected || !ratingScore) return;
    setRatingLoading(true);
    const wasExisting = !!ratingData?.myRating;
    try {
      const res = await fetch("/api/ratings", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId: selected.id, score: ratingScore, review: ratingReview }),
      });
      if (res.ok) {
        const updated = await fetch(`/api/ratings?bookId=${selected.id}`).then((r) => r.json());
        setRatingData(updated);
        patchBookRating(selected.id, updated.avg, updated.count);
        setRatingToast(wasExisting ? trt("ratingUpdated") : trt("ratingSubmitted"));
        setTimeout(() => setRatingToast(null), 3000);
      }
    } finally { setRatingLoading(false); }
  }

  async function handleRatingDelete() {
    if (!ratingData?.myRating || !selected) return;
    setRatingLoading(true);
    try {
      const res = await fetch(`/api/ratings/${ratingData.myRating.id}`, { method: "DELETE" });
      if (res.ok) {
        const updated = await fetch(`/api/ratings?bookId=${selected.id}`).then((r) => r.json());
        setRatingData(updated); setRatingScore(0); setRatingReview("");
        patchBookRating(selected.id, updated.avg, updated.count);
        setRatingToast(trt("ratingDeleted"));
        setTimeout(() => setRatingToast(null), 3000);
      }
    } finally { setRatingLoading(false); }
  }

  function showToast(msg: string) { setToast(msg); setTimeout(() => setToast(null), 3000); }

  async function shareBook(book: Book) {
    const url = `${window.location.origin}/${locale}/discover?book=${book.id}`;
    // Phones get the native share sheet; elsewhere copy the link
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ title: book.title, url }); } catch { /* dismissed */ }
      return;
    }
    try { await navigator.clipboard.writeText(url); showToast(t("linkCopied")); }
    catch { showToast(t("linkCopyFailed")); }
  }

  function openReqModal() {
    if (status === "loading") return;
    if (status !== "authenticated") { router.push(`/${locale}/member/login`); return; }
    setReqOpen(true);
  }

  async function handleBookRequest(e: React.FormEvent) {
    e.preventDefault(); setReqLoading(true);
    const res = await fetch("/api/book-requests", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(reqForm),
    });
    setReqLoading(false);
    if (res.ok) { showToast(tr("successToast")); setReqOpen(false); setReqForm({ title: "", author: "", isbn: "", notes: "" }); }
    else { const d = await res.json().catch(() => ({})); showToast(d.error ?? tr("errorToast")); }
  }

  async function handleReserve(bookId: string) {
    if (status === "loading") return;
    if (status !== "authenticated") { router.push(`/${locale}/member/login`); return; }
    setReserving(bookId);
    const res = await fetch("/api/reservations", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookId }),
    });
    setReserving(null);
    if (res.ok) {
      setBasket((prev) => new Set([...prev, bookId]));
      const data = await res.json().catch(() => ({}));
      const pos: number | undefined = data?.queuePosition;
      const avail: number | undefined = data?.availableNow;
      if (typeof pos === "number" && pos > 1)
        showToast(typeof avail === "number" && avail > 0 ? t("reservedQueueAvail", { pos, avail }) : t("reservedQueue", { pos }));
      else showToast(t("addedToBasket"));
    } else if (res.status === 401) {
      router.push(`/${locale}/member/login`);
    } else if (res.status === 404) {
      showToast(t("noMemberLinked"));
    } else if (res.status === 409) {
      const data = await res.json().catch(() => ({}));
      const errMsg = typeof data.error === "string" ? data.error : "";
      if (errMsg === "Already in basket") setBasket((prev) => new Set([...prev, bookId]));
      else showToast(errMsg || t("basketError"));
    } else {
      const data = await res.json().catch(() => ({}));
      showToast(typeof data.error === "string" ? data.error : t("basketError"));
    }
  }

  /* ── Computed ── */
  const heroBooks    = newArrivals.length > 0 ? newArrivals : (sectionsLoading ? [] : books.slice(0, 8));
  const showSections = !query && !categoryId && !materialType && !audienceLevel && !availableOnly;
  const hasFilters   = !!(query || categoryId || materialType || audienceLevel || availableOnly);
  // Real covers first: they make the better display
  const displayBooks = [...mostBorrowed].sort((a, b) => Number(!!b.coverImage) - Number(!!a.coverImage)).slice(0, 3);
  // The chosen category stays visible even when the list is folded
  const FOLDED = 8;
  const visibleCategories = allCategoriesShown
    ? categories
    : categories.filter((c, i) => i < FOLDED || c.id === categoryId);

  function clearFilters() {
    setQuery(""); setCategoryId(""); setMaterialType(""); setAudienceLevel(""); setAvailableOnly(false);
  }
  function scrollToCatalog() {
    document.getElementById("catalog")?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }

  const queueClosed = !!availability && availability.queueFull && availability.availableNow === 0;

  /* ── Render ── */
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

      {/* Toast */}
      {toast && (
        <div className="fixed top-4 right-4 z-[60] flex items-center gap-3 bg-gray-900 text-white px-4 py-3 rounded-xl shadow-2xl text-sm">
          <CheckCircle className="w-4 h-4 text-green-400 flex-shrink-0" />
          {toast}
          <button onClick={() => setToast(null)}><X className="w-4 h-4 text-white/60 hover:text-white" /></button>
        </div>
      )}

      {/* Top Nav */}
      <nav className="sticky top-0 z-30 backdrop-blur border-b border-white/10" style={{ background: 'var(--m-nav-bg)' }}>
        <div className={`${cx} h-14 flex items-center justify-between gap-4`}>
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

            <span className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white ${theme.navActiveTab} cursor-default`}>
              <BookOpen className={`w-3.5 h-3.5 ${theme.navBrandIcon}`} />
              <span className="hidden sm:inline">{t("discover")}</span>
            </span>

            <Link href={`/${locale}/ebooks`}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white/60 hover:text-white hover:bg-white/10 transition-colors">
              <BookMarked className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("eLibrary")}</span>
            </Link>

            {saleEnabled && (
              <Link href={`/${locale}/shop`}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white/60 hover:text-white hover:bg-white/10 transition-colors">
                <ShoppingBag className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t("shop")}</span>
              </Link>
            )}
          </div>

          <MemberHeader basketCount={basket.size} theme="dark" />
        </div>
      </nav>

        {/* ── Hero ── */}
        <header className="text-white overflow-hidden relative" style={{ background: 'var(--m-hero-bg)' }}>
          <div className={`${cx} relative`}>
            <div className="flex items-center gap-10">
              <div className="flex-1 min-w-0 py-10 sm:py-14">
                <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold leading-tight text-balance mb-2">{t("heroTitle")}</h1>
                <p className="text-white/75 text-base mb-6">{t("heroSubtitle")}</p>

                {/* Search — filters as you type */}
                <div className="opac-ring relative flex max-w-2xl items-center rounded-xl bg-white shadow-lg">
                  <span className="pointer-events-none absolute left-4 text-gray-500">
                    {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Search className="h-5 w-5" />}
                  </span>
                  <input
                    id="search-input"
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
                      aria-label={t("clearFilters")}
                      className="absolute right-2 flex h-10 w-10 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-800 transition-colors"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Browse by category — scrolls sideways on phones, wraps on larger screens */}
                {categories.length > 0 && (
                  <div role="group" aria-label={t("category")}
                    className="scrollbar-hide -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:max-w-3xl sm:flex-wrap sm:overflow-visible sm:px-0">
                    {visibleCategories.map((c) => {
                      const on = c.id === categoryId;
                      return (
                        <button key={c.id} title={c.name} aria-pressed={on}
                          onClick={() => setCategoryId(on ? "" : c.id)}
                          className={`flex h-9 flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition-colors
                            ${on ? "bg-white text-slate-900" : "bg-white/12 text-white hover:bg-white/25"}`}>
                          {shortCategoryLabel(c.name, locale)}
                          {on && <X aria-hidden className="h-3.5 w-3.5" />}
                        </button>
                      );
                    })}
                    {categories.length > FOLDED && (
                      <button onClick={() => setAllCategoriesShown((v) => !v)} aria-expanded={allCategoriesShown}
                        className="h-9 flex-shrink-0 whitespace-nowrap rounded-full px-3 text-sm font-medium text-white/80 underline underline-offset-4 hover:text-white">
                        {allCategoriesShown ? t("showLess") : t("moreCategories", { count: categories.length - visibleCategories.length })}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Hero right panel — bookstore card or decorative SVG (value known from SSR) */}
              {saleEnabled ? (
                <Link
                  href={`/${locale}/shop`}
                  className="hidden xl:block flex-shrink-0 select-none group"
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
                      <span className="text-white/35 text-[11px]">{t("browseAndBuy")}</span>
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
                      <span className="text-xs font-medium" style={{ color: "#5c4535" }}>{t("booksForPurchase")}</span>
                      <span className="flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-bold text-gray-900 group-hover:gap-1.5 transition-all"
                        style={{ background: "#f5b731" }}>
                        {t("visitStore")} <ArrowRight className="w-3 h-3" />
                      </span>
                    </div>

                  </div>
                </Link>
              ) : displayBooks.length === 3 ? (
                /* The library's three most borrowed books, standing on the edge of the page */
                <div className="hidden lg:flex flex-shrink-0 self-end items-end animate-fade-in pr-2" aria-hidden>
                  {displayBooks.map((book, i) => (
                    <button key={book.id} type="button" tabIndex={-1} onClick={() => setSelected(book)}
                      className={`group block cursor-pointer transition-transform duration-300 hover:-translate-y-2
                        ${["w-32 -mr-4 -rotate-6 translate-y-5", "z-10 w-44 translate-y-3", "w-32 -ml-4 rotate-6 translate-y-5"][i]}`}>
                      <CoverFrame book={book} coverStyle={coverStyle} coverFrame="shadow" />
                    </button>
                  ))}
                </div>
              ) : sectionsLoading ? (
                <div className="hidden w-[25.5rem] flex-shrink-0 lg:block" aria-hidden /> /* holds the space so nothing shifts */
              ) : null}
            </div>
          </div>
        </header>

        {/* ── New arrivals ── */}
        {showSections && sectionsLoading && (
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
        {showSections && heroBooks.length > 0 && (
          <section id="new-arrivals" className={`${cx} pt-12 w-full`}>
            <div className="mb-6 flex items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold leading-tight text-gray-900">{t("newArrivals")}</h2>
                <p className="mt-1 text-sm text-gray-500">{t("freshlyAddedSubtitle", { count: heroBooks.length })}</p>
              </div>
              <div className="flex flex-shrink-0 items-center gap-2">
                <button onClick={() => { setSortBy("newest"); scrollToCatalog(); }}
                  className="hidden h-10 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-gray-700 hover:underline underline-offset-4 sm:flex">
                  {t("viewAll")} <ChevronRight className="h-4 w-4" />
                </button>
                <button onClick={() => emblaApi?.scrollPrev()} aria-label={t("previous")}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-gray-300 bg-white text-gray-700 transition-colors hover:border-gray-500">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button onClick={() => emblaApi?.scrollNext()} aria-label={t("next")}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-gray-300 bg-white text-gray-700 transition-colors hover:border-gray-500">
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Vertical padding leaves room for shadows and the hover lift inside overflow-hidden */}
            <div ref={emblaRef} className="-mx-3 -my-4 overflow-hidden px-3 py-4">
              <div className="-ml-5 flex">
                {heroBooks.map((book) => (
                  <div key={book.id}
                    className={`min-w-0 flex-[0_0_46%] pl-5 sm:flex-[0_0_33.333%] md:flex-[0_0_25%] lg:flex-[0_0_16.666%] ${fullWidth ? "xl:flex-[0_0_12.5%] 2xl:flex-[0_0_10%]" : ""}`}>
                    <BookCard book={book} authors={allAuthors(book)} coverStyle={coverStyle} coverFrame={coverFrame} onOpen={() => setSelected(book)} />
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ── Most borrowed — a ranked list, numbers first ── */}
        {showSections && mostBorrowed.length > 0 && (
          <section id="most-borrowed" className={`${cx} pt-14 w-full`}>
            <div className="mb-5 flex items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold leading-tight text-gray-900">{t("mostBorrowed")}</h2>
                <p className="mt-1 text-sm text-gray-500">{t("trendingSubtitle")}</p>
              </div>
              <button onClick={() => { setSortBy("popular"); scrollToCatalog(); }}
                className="-mr-2 flex h-10 flex-shrink-0 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-gray-700 hover:underline underline-offset-4">
                {t("viewAll")} <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <ol className="grid gap-x-10 border-t border-gray-200 md:grid-flow-col md:grid-cols-2 md:grid-rows-4">
              {mostBorrowed.map((book, idx) => (
                <li key={book.id} className="min-w-0 border-b border-gray-200">
                  <button onClick={() => setSelected(book)} className="group flex w-full cursor-pointer items-center gap-4 py-3 text-left">
                    <span className={`w-8 flex-shrink-0 text-center text-2xl font-bold tabular-nums ${idx < 3 ? "text-gray-900" : "text-gray-400"}`}>
                      {idx + 1}
                    </span>
                    <CoverFrame book={book} coverStyle={coverStyle} coverFrame={coverFrame} className="w-12 flex-shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-sm font-semibold leading-snug text-gray-900 group-hover:underline underline-offset-2">{book.title}</span>
                      {allAuthors(book) && <span className="mt-0.5 block truncate text-xs text-gray-500">{allAuthors(book)}</span>}
                      <span className="mt-1 flex items-center gap-3"><AvailabilityLabel book={book} /><RatingLabel value={book.avgRating} /></span>
                    </span>
                    {(book._count?.loans ?? 0) > 0 && (
                      <span className="flex-shrink-0 whitespace-nowrap text-xs text-gray-500">{t("timesBorrowed", { count: book._count!.loans })}</span>
                    )}
                  </button>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* ── Bookstore Banner (hidden on xl — shown in hero right panel there) ── */}
        {showSections && saleEnabled && (
          <section className={`${cx} pt-12 w-full xl:hidden`}>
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
                  <span className="text-white/35 text-xs">{t("browseAndBuy")}</span>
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
                    {/* Plant + stacked books */}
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
                  {/* Wooden shelf board */}
                  <div className="h-3.5 w-full rounded-sm" style={{ background: "#9b6b3e", boxShadow: "0 2px 8px rgba(0,0,0,0.28)" }} />
                </div>

                {/* Cream CTA footer */}
                <div className="flex items-center justify-between px-5 py-3" style={{ background: "#f5ead5" }}>
                  <span className="text-sm font-medium" style={{ color: "#5c4535" }}>{t("booksAvailableForPurchase")}</span>
                  <span className="flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-gray-900 group-hover:gap-2 transition-all"
                    style={{ background: "#f5b731" }}>
                    {t("visitStore")} <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>

              </div>
            </Link>
          </section>
        )}

        {/* ── Catalog ── */}
        <main id="catalog" className={`${cx} scroll-mt-14 pb-12 pt-14 min-h-[60vh] w-full`}>
          <div id="catalog-filters" className="mb-7">
            <div className="mb-4 flex items-baseline gap-3">
              <h2 className="text-2xl font-bold leading-tight text-gray-900">{hasFilters ? t("results") : t("allBooks")}</h2>
              {!loading && <span aria-live="polite" className="text-sm tabular-nums text-gray-500">{total.toLocaleString()}</span>}
            </div>

            {/* One scrolling row on phones, wrapping from sm up */}
            <div className="scrollbar-hide -mx-4 flex items-center gap-2.5 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label={t("sortLabel")} className="opac-select h-11 flex-shrink-0 rounded-lg border border-gray-300 bg-white pl-3 text-sm text-gray-800 font-semibold">
                <option value="barcode">{t("sortNumber")}</option>
                <option value="title">{t("sortTitleAZ")}</option>
                <option value="title_z">{t("sortTitleZA")}</option>
                <option value="popular">{t("sortPopular")}</option>
                <option value="newest">{t("sortNewest")}</option>
                <option value="year">{t("sortYearDesc")}</option>
                <option value="avail">{t("sortAvailableFirst")}</option>
              </select>

              <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label={t("category")} className="opac-select h-11 flex-shrink-0 rounded-lg border border-gray-300 bg-white pl-3 text-sm text-gray-800 max-w-[220px] truncate">
                <option value="">{t("allCategories")}</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>

              <select value={materialType} onChange={(e) => setMaterialType(e.target.value)} aria-label={t("allTypes")} className="opac-select h-11 flex-shrink-0 rounded-lg border border-gray-300 bg-white pl-3 text-sm text-gray-800">
                <option value="">{t("allTypes")}</option>
                {MATERIAL_TYPE_KEYS.map((mt) => (
                  <option key={mt} value={mt}>{tb(MAT_KEY[mt] as Parameters<typeof tb>[0])}</option>
                ))}
              </select>

              <select value={audienceLevel} onChange={(e) => setAudienceLevel(e.target.value)} aria-label={t("audienceAll")} className="opac-select h-11 flex-shrink-0 rounded-lg border border-gray-300 bg-white pl-3 text-sm text-gray-800">
                <option value="">{t("audienceAll")}</option>
                <option value="CHILDREN">{audienceLabels["CHILDREN"] ?? "Children"}</option>
                <option value="YOUTH">{audienceLabels["YOUTH"] ?? "Youth"}</option>
                <option value="ADULTS">{audienceLabels["ADULTS"] ?? "Adults"}</option>
              </select>

              <label className="flex h-11 flex-shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-gray-300 bg-white px-3">
                <input type="checkbox" checked={availableOnly} onChange={(e) => setAvailableOnly(e.target.checked)}
                  className="h-4 w-4" style={{ accentColor: theme.accentHex }} />
                <span className="whitespace-nowrap text-sm text-gray-800">{t("availableOnly")}</span>
              </label>

              {hasFilters && (
                <button onClick={clearFilters}
                  className="flex h-11 flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-semibold text-gray-700 hover:underline underline-offset-4">
                  <X className="h-4 w-4" /> {t("clearFilters")}
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <div className={`grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-5 gap-y-8 ${fullWidth ? "xl:grid-cols-8 2xl:grid-cols-10" : ""}`}>
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} className="animate-pulse">
                  <div className="aspect-[2/3] w-full rounded-l-[3px] rounded-r-lg bg-gray-200" />
                  <div className="mt-3 h-3.5 w-4/5 rounded bg-gray-200" />
                  <div className="mt-2 h-3 w-3/5 rounded bg-gray-200" />
                </div>
              ))}
            </div>
          ) : books.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-300 px-6 py-16 text-center">
              <p className="text-base font-semibold text-gray-900">{t("noResults")}</p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                {hasFilters && (
                  <button onClick={clearFilters} className={`h-11 rounded-lg px-5 text-sm font-semibold text-white transition-colors ${theme.btnPrimary}`}>
                    {t("clearFilters")}
                  </button>
                )}
                <button onClick={openReqModal} className="h-11 rounded-lg border border-gray-300 bg-white px-5 text-sm font-semibold text-gray-800 transition-colors hover:border-gray-500">
                  {t("requestABook")}
                </button>
              </div>
            </div>
          ) : (
            <div className={`grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-5 gap-y-8 ${fullWidth ? "xl:grid-cols-8 2xl:grid-cols-10" : ""}`}>
              {books.map((book) => (
                <BookCard key={book.id} book={book} authors={allAuthors(book)} coverStyle={coverStyle} coverFrame={coverFrame}
                  onOpen={() => setSelected(book)}
                  reserve={{
                    inBasket: basket.has(book.id), busy: reserving === book.id,
                    disabled: status === "loading", onReserve: () => handleReserve(book.id),
                  }} />
              ))}
            </div>
          )}

          {/* Pagination */}
          {paginationMode === "numbers" ? (
            pages > 1 && (
              <div className="mt-8">
                <Pagination page={page} pages={pages} total={total} limit={paginationLimit}
                  onPage={(p) => {
                    setPage(p); fetchBooks(p, false);
                    const el = document.getElementById("catalog-filters");
                    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 56, behavior: "instant" });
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
                  {loadingMore ? t("loadingMore") : t("loadMore")}
                </button>
              </div>
            )
          )}

          {/* CTA */}
          <div className="mt-14">
            <div className={`${theme.ctaBg} rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-4`}>
              <div>
                <h3 className="text-white font-bold text-lg">{t("ctaTitle")}</h3>
                <p className="text-white/75 text-sm mt-1">{t("ctaSubtitle")}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button onClick={openReqModal}
                  className="flex items-center gap-2 bg-white text-gray-800 px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-gray-50 transition-colors">
                  <PlusCircle className="w-4 h-4" />{t("requestABook")}
                </button>
                <Link href={`/${locale}/requests`}
                  className="flex items-center gap-2 bg-white/15 text-white px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-white/25 transition-colors">
                  {t("myRequests")}
                </Link>
              </div>
            </div>
          </div>
        </main>

        {/* ── Book Detail Modal ── */}
        {selected && (
          <div className="animate-modal-backdrop fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-[55]" onClick={() => setSelected(null)}>
            <div role="dialog" aria-modal="true" aria-label={selected.title} className="animate-modal-in bg-white rounded-2xl max-w-2xl w-full max-h-[90dvh] overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex gap-4 p-5 sm:gap-7 sm:p-7">
                <CoverFrame book={selected} coverStyle={coverStyle} coverFrame={coverFrame} className="w-28 flex-shrink-0 self-start sm:w-44" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <h2 className="text-lg sm:text-2xl font-bold text-gray-900 leading-snug">{selected.title}</h2>
                      {selected.subtitle && <p className="text-sm text-gray-500 mt-0.5">{selected.subtitle}</p>}
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {selected.materialType && selected.materialType !== "BOOK" && (
                          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${MAT_CLS[selected.materialType] ?? "bg-gray-100 text-gray-600"}`}>
                            {tb((MAT_KEY[selected.materialType] ?? "materialOther") as Parameters<typeof tb>[0])}
                          </span>
                        )}
                        {selected.edition && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold uppercase">
                            {selected.edition} {t("editionSuffix")}
                          </span>
                        )}
                        {selected.referenceOnly && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 font-bold uppercase">
                            {t("referenceOnlyBadge")}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button
                        onClick={() => shareBook(selected)} aria-label={t("share")} title={t("share")}
                        className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-500 hover:text-gray-800 transition-colors"
                      >
                        <Share2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setSelected(null)} aria-label={t("close")}
                        className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-500 hover:text-gray-800 transition-colors"
                      >
                        <X className="w-4.5 h-4.5" strokeWidth={2.5} />
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 space-y-1.5 text-sm">
                    {allAuthors(selected) && <div className="flex gap-2"><span className="text-gray-500 w-20 shrink-0">{t("author")}</span><span className="text-gray-700">{allAuthors(selected)}</span></div>}
                    {selected.isbn && <div className="flex gap-2"><span className="text-gray-500 w-20 shrink-0">{t("isbn")}</span><span className="text-gray-700 font-mono">{selected.isbn}</span></div>}
                    {selected.category && <div className="flex gap-2"><span className="text-gray-500 w-20 shrink-0">{t("category")}</span><span className="text-gray-700">{selected.category.name}</span></div>}
                    {selected.publishYear && <div className="flex gap-2"><span className="text-gray-500 w-20 shrink-0">{t("year")}</span><span className="text-gray-700">{selected.publishYear}</span></div>}
                    {(selected.shelfLocation?.name || selected.location || selected.callNumber) && (
                      <div className="flex gap-2">
                        <span className="text-gray-500 w-20 shrink-0">{t("shelf")}</span>
                        <span className="text-gray-700 font-medium">
                          {[selected.shelfLocation?.name || selected.location, selected.callNumber].filter(Boolean).join(" · ")}
                        </span>
                      </div>
                    )}
                    <div className="flex gap-2">
                      <span className="text-gray-500 w-20 shrink-0">{t("copies")}</span>
                      <span className={`font-semibold ${selected.availableCopies > 0 ? "text-green-600" : "text-red-500"}`}>
                        {selected.availableCopies}/{selected.totalCopies}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Availability */}
              <div key={availability === null ? "loading" : "loaded"} className="px-5 pb-3 sm:px-7 animate-fade-in">
                {selected.referenceOnly ? (
                  <div className="rounded-xl px-4 py-3 text-sm bg-amber-50 border border-amber-200 text-amber-800">
                    <p className="font-semibold">{t("inLibraryUseOnly")}</p>
                    <p className="text-xs mt-1 opacity-85">{t("referenceOnlyDesc")}</p>
                  </div>
                ) : selected.totalCopies === 0 ? (
                  <div className="rounded-xl px-4 py-3 text-sm bg-gray-50 border border-gray-200 text-gray-500">
                    <p className="font-semibold">{t("noCopiesMsg")}</p>
                  </div>
                ) : availability === null ? (
                  <div className="rounded-xl px-4 py-3 bg-gray-50 border border-gray-100 animate-pulse h-12" />
                ) : availability ? (
                  availability.totalCopies === 0 ? null : (
                  <div className={`rounded-xl px-4 py-3 text-sm border ${
                    availability.availableNow > 0 ? "bg-green-50 border-green-200 text-green-800"
                      : availability.queueFull ? "bg-red-50 border-red-200 text-red-700"
                      : "bg-amber-50 border-amber-200 text-amber-800"
                  }`}>
                    {availability.availableNow > 0
                      ? <p className="flex items-center gap-2 font-semibold"><CheckCircle className="h-4 w-4 flex-shrink-0" />{t("availableNowMsg", { count: availability.availableNow })}</p>
                      : availability.queueFull
                        ? <p className="flex items-center gap-2 font-semibold"><Ban className="h-4 w-4 flex-shrink-0" />{t("queueFullMsg", { waiting: availability.inQueue + availability.onHoldShelf, max: availability.queueCapacity })}</p>
                        : <p className="flex items-center gap-2 font-semibold"><Clock className="h-4 w-4 flex-shrink-0" />{t("allCopiesOut", { pos: availability.nextPosition, ahead: availability.inQueue + availability.onHoldShelf })}</p>
                    }
                    <p className="text-xs mt-1 opacity-85">
                      {t("availabilityStats", { total: availability.totalCopies, borrowed: availability.borrowed ?? 0, onHoldShelf: availability.onHoldShelf, inQueue: availability.inQueue })}
                    </p>
                  </div>
                  )
                ) : null}
              </div>

              {/* Always render button area so modal height stays stable while availability loads */}
              {selected.totalCopies !== 0 && (
              <div className="px-5 pb-6 sm:px-7">
                {availability === null ? (
                  <div className="w-full h-12 rounded-xl bg-gray-100 animate-pulse" />
                ) : (
                <button
                  onClick={() => {
                    handleReserve(selected.id);
                    // Closing rewrites the address, which would cancel the move to the sign-in page
                    if (status === "authenticated") setSelected(null);
                  }}
                  disabled={basket.has(selected.id) || !!selected.referenceOnly || queueClosed}
                  className={`w-full flex items-center justify-center gap-2 h-12 rounded-xl text-sm font-semibold transition-colors ${
                    basket.has(selected.id) ? "bg-green-100 text-green-700"
                      : selected.referenceOnly ? "bg-amber-100 text-amber-700 cursor-not-allowed"
                      : queueClosed ? "bg-gray-100 text-gray-400 cursor-not-allowed"
                      : `${theme.btnPrimary} text-white`
                  }`}>
                  {basket.has(selected.id) ? <><CheckCircle className="w-4 h-4" /> {t("alreadyInBasketBtn")}</>
                    : selected.referenceOnly ? <><BookOpen className="w-4 h-4" /> {t("referenceOnlyBtn")}</>
                    : queueClosed ? <>{t("queueFullBtn")}</>
                    : <><ShoppingCart className="w-4 h-4" /> {t("reserve")}</>}
                </button>
                )}
              </div>
              )}

              {selected.description && (
                <p className="whitespace-pre-line border-t border-gray-100 px-5 py-5 text-sm leading-relaxed text-gray-700 sm:px-7">{selected.description}</p>
              )}

              {/* Rating */}
              <div className="border-t border-gray-100 px-5 py-5 sm:px-7">
                <div className="flex items-center gap-2 mb-2">
                  <StarDisplay avg={ratingData?.avg ?? selected.avgRating ?? null} count={ratingData?.count ?? selected.ratingCount ?? 0} size="sm" />
                  {!ratingData && !selected.avgRating && <span className="text-sm text-gray-500">{trt("noRatings")}</span>}
                </div>
                {status === "authenticated" ? (
                  <div className="bg-gray-50 rounded-xl p-3 space-y-2">
                    <p className="text-sm font-semibold text-gray-700">{trt("rateThisBook")}</p>
                    <StarInput value={ratingScore} onChange={setRatingScore} size="md" disabled={ratingLoading} />
                    {ratingScore > 0 && (
                      <textarea rows={2} value={ratingReview} onChange={(e) => setRatingReview(e.target.value)}
                        placeholder={trt("reviewPlaceholder")}
                        className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400 resize-none" />
                    )}
                    <div className="flex items-center gap-2">
                      <button onClick={handleRatingSubmit} disabled={!ratingScore || ratingLoading}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium ${theme.ratingBtn} text-white disabled:opacity-40 transition-colors`}>
                        {ratingLoading ? trt("loading") : ratingData?.myRating ? trt("updateRating") : trt("submitRating")}
                      </button>
                      {ratingData?.myRating && (
                        <button onClick={handleRatingDelete} disabled={ratingLoading}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-40 transition-colors">
                          {trt("deleteRating")}
                        </button>
                      )}
                      {ratingToast && <span className="text-xs text-green-600 font-medium">{ratingToast}</span>}
                    </div>
                  </div>
                ) : (
                  <button onClick={() => router.push(`/${locale}/member/login`)} className="text-sm font-semibold text-gray-800 underline underline-offset-4">
                    {trt("loginToRate")}
                  </button>
                )}
              </div>

              <SimilarBooks<Book> key={selected.id} bookId={selected.id} coverStyle={coverStyle} onSelect={setSelected} />
            </div>
          </div>
        )}

        {/* ── Book Request Modal ── */}
        {reqOpen && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-[55]" onClick={() => setReqOpen(false)}>
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-lg font-bold text-gray-900">{tr("requestBook")}</h2>
                <button onClick={() => setReqOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
              </div>
              <form onSubmit={handleBookRequest} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{tr("bookTitleRequired")}</label>
                  <input type="text" required value={reqForm.title}
                    onChange={(e) => setReqForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder={tr("bookTitlePlaceholder")}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{tr("author")}</label>
                  <input type="text" value={reqForm.author}
                    onChange={(e) => setReqForm((f) => ({ ...f, author: e.target.value }))}
                    placeholder={tr("authorPlaceholder")}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t("isbn")}</label>
                  <input type="text" value={reqForm.isbn}
                    onChange={(e) => setReqForm((f) => ({ ...f, isbn: e.target.value }))}
                    placeholder={tr("isbnPlaceholder")}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{tr("notes")}</label>
                  <textarea rows={3} value={reqForm.notes}
                    onChange={(e) => setReqForm((f) => ({ ...f, notes: e.target.value }))}
                    placeholder={tr("notesPlaceholder")}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none" />
                </div>
                <button type="submit" disabled={reqLoading}
                  className={`w-full flex items-center justify-center gap-2 ${theme.btnPrimary} text-white py-2.5 rounded-xl text-sm font-medium transition-colors disabled:opacity-60`}>
                  <Send className="w-4 h-4" />
                  {reqLoading ? tr("submitting") : tr("submitBtn")}
                </button>
              </form>
            </div>
          </div>
        )}

      {aiEnabled && <BookSearchChat locale={locale} />}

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
