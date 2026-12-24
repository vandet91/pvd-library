"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import {
  BookOpen, ChevronLeft, ChevronRight, Download, ExternalLink, FileText, Loader2, Maximize2, Minimize2,
  Minus, Plus, RotateCw, ScrollText, StretchHorizontal, type LucideIcon,
} from "lucide-react";
import { PAPERS, ReaderBar, ReaderIconButton, readerVars, type Paper } from "@/components/shared/ReaderShell";

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

type Layout = "page" | "width" | "spread" | "scroll";

const LAYOUTS: { id: Layout; icon: LucideIcon; label: "layoutPage" | "layoutWidth" | "layoutSpread" | "layoutScroll" }[] = [
  { id: "page",   icon: FileText,          label: "layoutPage" },
  { id: "width",  icon: StretchHorizontal, label: "layoutWidth" },
  { id: "spread", icon: BookOpen,          label: "layoutSpread" },
  { id: "scroll", icon: ScrollText,        label: "layoutScroll" },
];

/** Two facing pages need at least this much room to stay readable. */
const SPREAD_MIN_WIDTH = 700;
const GAP = 20;
const EDGE_BUTTON = "absolute top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--r-line)] bg-[var(--r-bar)] shadow-md transition-transform hover:scale-105 sm:flex";
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/* ── Remembered on this device only; storage may be blocked, which is fine ── */
const SETTINGS_KEY = "pvd-reader";
const pageKey = (id: string) => `pvd-reader-page:${id}`;
function load(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function save(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* reading still works */ }
}
function loadSettings(): { layout: Layout; paper: Paper } {
  let s: { layout?: string; paper?: string } = {};
  try { s = JSON.parse(load(SETTINGS_KEY) ?? "{}") ?? {}; } catch { /* use defaults */ }
  return {
    layout: LAYOUTS.find((l) => l.id === s.layout)?.id ?? "page",
    paper:  PAPERS.find((p) => p === s.paper) ?? "light",
  };
}

type PageEl = (n: number, w: number) => React.ReactNode;

/** One drawn page. A spinner shows if drawing takes a moment (large scans can). */
function DrawnPage({ n, w, rotate }: { n: number; w: number; rotate: number }) {
  const [drawn, setDrawn] = useState(false);
  return (
    <>
      <Page pageNumber={n} width={w} rotate={rotate} loading="" error="" onRenderSuccess={() => setDrawn(true)} onRenderError={() => setDrawn(true)} />
      {!drawn && (
        <span className="absolute inset-0 flex animate-fade-in items-center justify-center text-[var(--r-text)] opacity-50 [animation-delay:.3s]">
          <Loader2 className="h-6 w-6 animate-spin" />
        </span>
      )}
    </>
  );
}

/* ═══ Two pages ═══════════════════════════════════════════════════════════════
   Built like a real book: each leaf carries an even page on the front and the
   next odd page on the back. Turning a page only changes a leaf's angle, so CSS
   animates it and pages already drawn stay on screen. */
function BookSpread({ left, numPages, pageEl, w, h }: {
  left: number; numPages: number; pageEl: PageEl; w: number; h: number;
}) {
  const turned = (left - 1) / 2; // index of the last leaf lying on the left
  const leaves = [turned - 1, turned, turned + 1, turned + 2].filter((k) => k >= 0 && 2 * k <= numPages);
  const face = (n: number, back: boolean) => n >= 1 && n <= numPages && (
    <div className="absolute inset-0 [backface-visibility:hidden]" style={{ transform: back ? "rotateY(180deg)" : undefined }}>
      <div className={`relative h-full w-full overflow-hidden bg-[var(--r-page)] ${back ? "rounded-l" : "rounded-r"}`}>
        {pageEl(n, w)}
        {/* Shading where the page curves into the binding */}
        <div className="pointer-events-none absolute inset-0"
          style={{ background: `linear-gradient(to ${back ? "left" : "right"}, rgba(0,0,0,.22), rgba(0,0,0,.05) 5%, transparent 12%)` }} />
      </div>
    </div>
  );

  return (
    <div className="m-auto flex-shrink-0" style={{ width: w * 2, height: h, perspective: 3200 }}>
      <div className="relative h-full w-full [transform-style:preserve-3d]">
        {leaves.map((k) => {
          const isTurned = k <= turned;
          const depth = isTurned ? k - turned : turned + 1 - k; // 0 is the top of its pile
          return (
            <div key={k} aria-hidden={k !== turned && k !== turned + 1}
              className="absolute top-0 origin-left transition-transform duration-700 ease-in-out [transform-style:preserve-3d] motion-reduce:transition-none"
              style={{ left: w, width: w, height: h, transform: `translateZ(${depth * 0.5}px) rotateY(${isTurned ? -180 : 0}deg)` }}>
              {face(2 * k, false)}
              {face(2 * k + 1, true)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ═══ Reader ══════════════════════════════════════════════════════════════════ */
interface PdfReaderProps {
  bookId: string; url: string; title: string; author?: string; membersOnly?: boolean;
  backHref: string; originalUrl?: string;
}

export default function PdfReader({ bookId, url, title, author, membersOnly, backHref, originalUrl }: PdfReaderProps) {
  const t = useTranslations("reader");
  // Loaded in the browser only (dynamic, ssr: false), so storage can be read here
  const [{ layout: chosenLayout, paper }, setSettings] = useState(loadSettings);
  const [page,       setPage]       = useState(() => Math.max(1, parseInt(load(pageKey(bookId)) ?? "1", 10) || 1));
  const [numPages,   setNumPages]   = useState(0);
  const [aspect,     setAspect]     = useState(1.414);
  const [failed,     setFailed]     = useState(false);
  const [zoom,       setZoom]       = useState(1);
  const [rotate,     setRotate]     = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [menuOpen,   setMenuOpen]   = useState(false);
  const [drag,       setDrag]       = useState<number | null>(null); // slider position while it is being moved
  const [area,       setArea]       = useState({ w: 0, h: 0 });

  const rootRef  = useRef<HTMLDivElement>(null);
  const areaRef  = useRef<HTMLDivElement>(null);
  const menuRef  = useRef<HTMLDivElement>(null);
  const touchRef = useRef<{ x: number; y: number } | null>(null);

  const ready     = numPages > 0 && area.w > 0;
  const canSpread = area.w >= SPREAD_MIN_WIDTH;
  const layout    = chosenLayout === "spread" && !canSpread ? "page" : chosenLayout;
  const left      = page % 2 ? page : page - 1; // odd pages sit on the left
  const atStart   = layout === "spread" ? left <= 1 : page <= 1;
  const atEnd     = layout === "spread" ? left + 1 >= numPages : page >= numPages;

  /* ── Sizes ── */
  const ratio = rotate % 180 ? 1 / aspect : aspect;
  const side  = area.w >= 640 ? 72 : 12; // room for the page-turn buttons
  const fitH  = (area.h - 40) / ratio;
  const pageW = Math.max(120, Math.floor(zoom * {
    page:   Math.min(area.w - side * 2, fitH),
    width:  Math.min(area.w - side * 2, 1100),
    spread: Math.min((area.w - side * 2) / 2, fitH),
    scroll: Math.min(area.w - 24, 860),
  }[layout]));
  const pageH = Math.floor(pageW * ratio);

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setArea({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* ── Remember ── */
  useEffect(() => { save(SETTINGS_KEY, JSON.stringify({ layout: chosenLayout, paper })); }, [chosenLayout, paper]);
  useEffect(() => { if (numPages) save(pageKey(bookId), String(page)); }, [bookId, page, numPages]);

  /* ── Moving around ── */
  const scrollToPage = useCallback((n: number) => {
    const el = areaRef.current?.querySelector<HTMLElement>(`[data-page="${n}"]`);
    if (el && areaRef.current) areaRef.current.scrollTop = el.offsetTop - GAP;
  }, []);

  function goTo(n: number) {
    const next = clamp(n, 1, numPages || 1);
    setPage(next);
    if (layout === "scroll") scrollToPage(next);
    else areaRef.current?.scrollTo({ top: 0 });
  }
  function goNext() { if (!atEnd)   goTo(layout === "spread" ? left + 2 : page + 1); }
  function goPrev() { if (!atStart) goTo(layout === "spread" ? left - 2 : page - 1); }

  // Entering scroll layout, or resizing in it, keeps the reader on the same page
  const pageRef = useRef(page);
  useEffect(() => { pageRef.current = page; }, [page]);
  useLayoutEffect(() => {
    if (ready && layout === "scroll") scrollToPage(pageRef.current);
  }, [ready, layout, pageW, pageH, scrollToPage]);

  function onScroll() {
    const el = areaRef.current;
    if (layout !== "scroll" || !el) return;
    const middle = el.scrollTop + el.clientHeight / 2;
    let current = 1;
    for (const node of el.querySelectorAll<HTMLElement>("[data-page]")) {
      if (node.offsetTop > middle) break;
      current = Number(node.dataset.page);
    }
    setPage(current);
  }

  const zoomBy = (step: number) => setZoom((z) => clamp(+(z + step).toFixed(2), 0.5, 3));

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else rootRef.current?.requestFullscreen?.().catch(() => {});
  }
  useEffect(() => {
    const fn = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", fn);
    return () => document.removeEventListener("fullscreenchange", fn);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") { setMenuOpen(false); return; }
      if (e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement) return;
      const paged = layout !== "scroll"; // the browser already scrolls with these keys
      if (e.key === "ArrowRight" || (paged && e.key === "PageDown")) { e.preventDefault(); goNext(); }
      else if (e.key === "ArrowLeft" || (paged && e.key === "PageUp")) { e.preventDefault(); goPrev(); }
      else if (e.key === "+" || e.key === "=") zoomBy(0.15);
      else if (e.key === "-") zoomBy(-0.15);
      else if (e.key.toLowerCase() === "f") toggleFullscreen();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false); };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [menuOpen]);

  /* Swipe to turn, unless zoomed in, where a drag moves around the page */
  function onTouchEnd(e: React.TouchEvent) {
    const start = touchRef.current;
    touchRef.current = null;
    if (!start || layout === "scroll" || zoom > 1 || window.getSelection()?.toString()) return;
    const dx = e.changedTouches[0].clientX - start.x, dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 2) return;
    if (dx < 0) goNext(); else goPrev();
  }

  const pageEl: PageEl = (n, w) => <DrawnPage key={`${n}-${w}-${rotate}`} n={n} w={w} rotate={rotate} />;
  const sheet = (n: number, near = true, extra = "") => (
    <div key={n} data-page={n} className={`relative flex-shrink-0 overflow-hidden rounded-[3px] bg-[var(--r-page)] shadow-[0_2px_18px_rgba(0,0,0,.28)] ${extra}`}
      style={{ width: pageW, minHeight: pageH }}>
      {near && pageEl(n, pageW)}
    </div>
  );
  // The pages on either side are drawn ahead, out of sight, so turning is instant
  const stack = [page - 1, page, page + 1].filter((n) => n >= 1 && n <= numPages);

  const shownPage = drag ?? page;
  const percent   = numPages ? Math.round((shownPage / numPages) * 100) : 0;
  const optionCls = (on: boolean) =>
    `flex min-w-0 flex-col items-center gap-1.5 rounded-lg border px-1 py-2.5 text-xs font-medium transition-colors
     ${on ? "border-[var(--r-ink)] bg-[var(--r-hover)]" : "border-[var(--r-line)] hover:bg-[var(--r-hover)]"}`;

  return (
    <div ref={rootRef} data-paper={paper} style={readerVars(paper)}
      className="reader-paper flex h-dvh flex-col overflow-hidden bg-[var(--r-bg)] text-[var(--r-ink)]">

      <ReaderBar title={title} author={author} membersOnly={membersOnly} backHref={backHref}>
        <div className="hidden items-center sm:flex">
          <ReaderIconButton label={t("zoomOut")} onClick={() => zoomBy(-0.15)} disabled={zoom <= 0.5}><Minus className="h-4 w-4" /></ReaderIconButton>
          <button type="button" onClick={() => setZoom(1)} title={t("zoomReset")}
            className="h-10 w-14 rounded-lg text-center text-sm tabular-nums hover:bg-[var(--r-hover)]">{Math.round(zoom * 100)}%</button>
          <ReaderIconButton label={t("zoomIn")} onClick={() => zoomBy(0.15)} disabled={zoom >= 3}><Plus className="h-4 w-4" /></ReaderIconButton>
        </div>

        <div ref={menuRef} className="relative">
          <button type="button" aria-label={t("settings")} title={t("settings")} aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
            className={`flex h-10 min-w-10 items-center justify-center rounded-lg px-2 transition-colors hover:bg-[var(--r-hover)] ${menuOpen ? "bg-[var(--r-hover)]" : ""}`}>
            <span aria-hidden className="font-serif text-lg leading-none">A<span className="text-sm">a</span></span>
          </button>

          {menuOpen && (
            <div role="group" aria-label={t("settings")}
              className="fixed inset-x-3 top-16 z-30 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-xl border border-[var(--r-line)] bg-[var(--r-bar)] p-4 shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-80">
              <p className="mb-2 text-sm font-semibold">{t("paper")}</p>
              <div className="grid grid-cols-4 gap-2">
                {PAPERS.map((p) => (
                  <button key={p} type="button" aria-pressed={paper === p} onClick={() => setSettings((s) => ({ ...s, paper: p }))} className={optionCls(paper === p)}>
                    <span aria-hidden style={readerVars(p)}
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-black/20 bg-[var(--r-page)] font-serif text-sm text-[var(--r-text)]">A</span>
                    <span className="max-w-full truncate">{t(p)}</span>
                  </button>
                ))}
              </div>
              {paper === "night" && <p className="mt-2 text-xs leading-relaxed text-[var(--r-muted)]">{t("nightHint")}</p>}

              <p className="mb-2 mt-5 text-sm font-semibold">{t("layout")}</p>
              <div className={`grid gap-2 ${canSpread ? "grid-cols-4" : "grid-cols-3"}`}>
                {LAYOUTS.filter((l) => l.id !== "spread" || canSpread).map(({ id, icon: Icon, label }) => (
                  <button key={id} type="button" aria-pressed={layout === id} onClick={() => setSettings((s) => ({ ...s, layout: id }))} className={optionCls(layout === id)}>
                    <Icon aria-hidden className="h-5 w-5" />
                    <span className="max-w-full text-center leading-snug">{t(label)}</span>
                  </button>
                ))}
              </div>

              <div className="mt-5 flex items-center justify-between sm:hidden">
                <span className="text-sm font-semibold">{t("zoom")}</span>
                <span className="flex items-center">
                  <ReaderIconButton label={t("zoomOut")} onClick={() => zoomBy(-0.15)} disabled={zoom <= 0.5}><Minus className="h-4 w-4" /></ReaderIconButton>
                  <button type="button" onClick={() => setZoom(1)} className="h-10 w-14 text-sm tabular-nums">{Math.round(zoom * 100)}%</button>
                  <ReaderIconButton label={t("zoomIn")} onClick={() => zoomBy(0.15)} disabled={zoom >= 3}><Plus className="h-4 w-4" /></ReaderIconButton>
                </span>
              </div>

              <div className="mt-4 border-t border-[var(--r-line)] pt-2">
                <button type="button" onClick={() => setRotate((r) => (r + 90) % 360)}
                  className="flex h-11 w-full items-center gap-3 rounded-lg px-2 text-sm hover:bg-[var(--r-hover)]">
                  <RotateCw aria-hidden className="h-4 w-4" />{t("rotate")}
                </button>
                <a href={url} download className="flex h-11 w-full items-center gap-3 rounded-lg px-2 text-sm hover:bg-[var(--r-hover)]">
                  <Download aria-hidden className="h-4 w-4" />{t("download")}
                </a>
                {originalUrl && (
                  <a href={originalUrl} target="_blank" rel="noopener noreferrer" className="flex h-11 w-full items-center gap-3 rounded-lg px-2 text-sm hover:bg-[var(--r-hover)]">
                    <ExternalLink aria-hidden className="h-4 w-4" />{t("openOriginal")}
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        <ReaderIconButton label={fullscreen ? t("exitFullscreen") : t("fullscreen")} onClick={toggleFullscreen}>
          {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </ReaderIconButton>
      </ReaderBar>

      <div className="relative min-h-0 flex-1">
        <div ref={areaRef} onScroll={onScroll}
          onTouchStart={(e) => { touchRef.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }}
          onTouchEnd={onTouchEnd}
          className={`absolute inset-0 ${layout === "spread" && zoom <= 1 ? "overflow-hidden" : "overflow-auto"}`}>
          <Document file={url} loading="" error="" noData=""
            onLoadSuccess={async (pdf) => {
              const { width, height } = (await pdf.getPage(1)).getViewport({ scale: 1 });
              setAspect(height / width);
              setNumPages(pdf.numPages);
              setPage((p) => clamp(p, 1, pdf.numPages));
            }}
            onLoadError={() => setFailed(true)}
            className={`flex min-h-full min-w-full ${layout === "scroll" ? "w-fit flex-col items-center" : "w-fit"}`}>
            {ready && (
              layout === "scroll" ? (
                <div className="flex flex-col items-center" style={{ gap: GAP, padding: `${GAP}px 12px` }}>
                  {/* Only pages near the reader are drawn, so long books stay fast */}
                  {Array.from({ length: numPages }, (_, i) => sheet(i + 1, Math.abs(i + 1 - page) <= 2))}
                </div>
              ) : layout === "spread" ? (
                <div className="flex flex-1 p-5"><BookSpread left={left} numPages={numPages} pageEl={pageEl} w={pageW} h={pageH} /></div>
              ) : (
                <div className="flex flex-1 p-3 sm:p-5"><div className="m-auto grid">{stack.map((n) => sheet(n, true, `[grid-area:1/1] ${n === page ? "" : "invisible"}`))}</div></div>
              )
            )}
          </Document>
        </div>

        {!ready && !failed && (
          <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center text-sm text-[var(--r-muted)]">
            <Loader2 className="h-7 w-7 animate-spin" />{t("loading", { title })}
          </div>
        )}
        {failed && (
          <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
            <p className="text-lg font-semibold">{t("loadFailed")}</p>
            <p className="mt-1 max-w-md text-sm text-[var(--r-muted)]">{t("loadFailedHint")}</p>
            <a href={url} target="_blank" rel="noopener noreferrer"
              className="mt-5 flex h-11 items-center gap-2 rounded-lg bg-[var(--r-ink)] px-5 text-sm font-semibold text-[var(--r-bar)]">
              <ExternalLink className="h-4 w-4" />{t("openOriginal")}
            </a>
          </div>
        )}

        {/* Page-turn buttons at the edges; phones swipe or use the bar below */}
        {ready && layout !== "scroll" && !atStart && (
          <button type="button" onClick={goPrev} aria-label={t("previousPage")} title={t("previousPage")} className={`${EDGE_BUTTON} left-3`}>
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        {ready && layout !== "scroll" && !atEnd && (
          <button type="button" onClick={goNext} aria-label={t("nextPage")} title={t("nextPage")} className={`${EDGE_BUTTON} right-3`}>
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      {ready && (
        <div className="flex flex-shrink-0 items-center gap-2 border-t border-[var(--r-line)] bg-[var(--r-bar)] px-2 py-1.5 sm:gap-4 sm:px-4">
          <ReaderIconButton label={t("previousPage")} onClick={goPrev} disabled={atStart}><ChevronLeft className="h-5 w-5" /></ReaderIconButton>
          <input type="range" min={1} max={numPages} value={shownPage}
            aria-label={t("goToPage")} aria-valuetext={t("pageOf", { page: shownPage, total: numPages })}
            onChange={(e) => setDrag(Number(e.target.value))}
            onPointerUp={() => { if (drag !== null) { goTo(drag); setDrag(null); } }}
            onKeyUp={() => { if (drag !== null) { goTo(drag); setDrag(null); } }}
            onBlur={() => { if (drag !== null) { goTo(drag); setDrag(null); } }}
            className="h-10 min-w-0 flex-1 cursor-pointer" style={{ accentColor: "var(--r-ink)" }} />
          <span className="flex-shrink-0 text-sm tabular-nums">
            {t("pageOf", { page: shownPage, total: numPages })}
            <span className="ml-2 hidden text-[var(--r-muted)] sm:inline">{percent}%</span>
          </span>
          <ReaderIconButton label={t("nextPage")} onClick={goNext} disabled={atEnd}><ChevronRight className="h-5 w-5" /></ReaderIconButton>
        </div>
      )}
    </div>
  );
}
