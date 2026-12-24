"use client";

import { useState } from "react";

export type BookCoverStyle = "spine" | "vignette" | "tilt" | "hardcover";

export type BookCoverFrame = "none" | "accent" | "glow" | "classic" | "shadow";

/**
 * Returns a React.CSSProperties object to apply as the `style` prop on the
 * card's image container (the overflow:hidden wrapper around <BookCover>).
 * Combines the frame ring/glow with a base depth shadow.
 */
export function coverFrameStyle(frame: BookCoverFrame): React.CSSProperties {
  const depth = "0 4px 16px rgba(0,0,0,0.13)";
  switch (frame) {
    case "accent":
      return { boxShadow: `0 0 0 2.5px var(--accent), ${depth}` };
    case "glow":
      return { boxShadow: `0 0 0 2px var(--accent), 0 0 18px 4px color-mix(in srgb, var(--accent) 40%, transparent), ${depth}` };
    case "classic":
      return { boxShadow: `0 0 0 1.5px rgba(255,255,255,0.85), 0 0 0 4px var(--accent), 0 0 0 5px rgba(255,255,255,0.3), ${depth}` };
    case "shadow":
      return { boxShadow: `5px 10px 28px rgba(0,0,0,0.45), 2px 4px 8px rgba(0,0,0,0.22)` };
    default:
      return {};
  }
}

/** Cloth-binding colours for generated covers: [light side, dark side, ink]. */
const CLOTHS: [string, string, string][] = [
  ["#27456b", "#1a3151", "#f3e6c4"], // navy
  ["#7a2e3a", "#591f29", "#f6dfc8"], // oxblood
  ["#2f5d50", "#1f4238", "#f1e7c9"], // bottle green
  ["#a8562f", "#7f3d1f", "#fdeed8"], // terracotta
  ["#4a4168", "#332c4b", "#eadff2"], // aubergine
  ["#1f6470", "#134650", "#dff0ea"], // petrol
  ["#8a6a22", "#664d14", "#fdf3d6"], // ochre
  ["#45505c", "#2e3740", "#eceae2"], // slate
];

/** Spreads neighbouring titles across colours and layouts; same title, same cover. */
function hashTitle(title: string): number {
  let h = 2166136261;
  for (let i = 0; i < title.length; i++) h = Math.imul(h ^ title.charCodeAt(i), 16777619);
  return (h ^ (h >>> 15)) >>> 0;
}

/**
 * BookCover — drop-in cover renderer for all public catalog pages.
 *
 * Props:
 *   coverImage  – real image URL (renders as <img> when provided)
 *   title       – book/ebook title (also picks the generated colour + layout)
 *   author      – optional author name shown in placeholder modes
 *   style       – "spine" | "vignette" | "tilt" | "hardcover"  (default "spine")
 *   gradFrom/To – override the auto gradient (useful for ebook-type colours)
 *   className   – extra classes forwarded to the root element
 *
 * Designed to fill its parent completely (w-full h-full).
 * Works inside overflow:hidden parent containers.
 */
export function BookCover({
  coverImage: coverSrc,
  title,
  author,
  style = "spine",
  gradFrom: gFromProp,
  gradTo:   gToProp,
  className = "",
}: {
  coverImage?: string | null;
  title: string;
  author?: string | null;
  style?: BookCoverStyle;
  gradFrom?: string;
  gradTo?: string;
  className?: string;
}) {
  // A cover whose file is missing falls back to the generated cover.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const coverImage = coverSrc && coverSrc !== failedSrc ? coverSrc : null;

  const hash = hashTitle(title);
  const [clothFrom, clothTo, ink] = CLOTHS[hash % CLOTHS.length];
  const gFrom  = gFromProp ?? clothFrom;
  const gTo    = gToProp   ?? clothTo;
  const layout = (hash >>> 8) % 3;
  // Long words in Latin script shrink to fit; Khmer has no spaces and wraps by itself
  const longestWord = Math.max(0, ...(title.match(/[A-Za-z\u00C0-\u024F]+/g) ?? []).map((w) => w.length));
  const titleSize   = Math.min(title.length > 42 ? 9.5 : 12, longestWord ? 112 / longestWord : 12);

  /* ── Generated cover ─────────────────────────────────────────────────────
     Sized in container units, so it reads the same as a thumbnail or full size. */
  const Placeholder = () => (
    <div style={{
      position: "relative", width: "100%", height: "100%", containerType: "size",
      background: `linear-gradient(135deg, ${gFrom}, ${gTo})`, color: ink,
    }}>
      {layout === 0 && (
        <div style={{ position: "absolute", inset: "6cqw 6cqw 6cqw 11cqw", border: "0.8cqw double currentColor", opacity: 0.55 }} />
      )}
      {layout === 1 && (
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "30%", background: "currentColor", opacity: 0.14 }} />
      )}
      {layout === 2 && (
        <div style={{ position: "absolute", right: "-34cqw", bottom: "-26cqw", width: "100cqw", height: "100cqw", borderRadius: "50%", border: "9cqw solid currentColor", opacity: 0.13 }} />
      )}
      <div style={{
        position: "absolute", inset: "15cqw 12cqw 12cqw 17cqw",
        display: "flex", flexDirection: "column", justifyContent: "space-between",
        textAlign: layout === 0 ? "center" : "left",
      }}>
        <span style={{
          fontSize: `${titleSize.toFixed(1)}cqw`, fontWeight: 700, lineHeight: 1.45,
          overflow: "hidden", overflowWrap: "anywhere", display: "-webkit-box",
          WebkitLineClamp: 6, WebkitBoxOrient: "vertical" as const,
        }}>
          {title}
        </span>
        {author && (
          <span style={{
            fontSize: "7.5cqw", lineHeight: 1.5, opacity: 0.85, flexShrink: 0,
            overflow: "hidden", display: "-webkit-box",
            WebkitLineClamp: 2, WebkitBoxOrient: "vertical" as const,
          }}>
            {author}
          </span>
        )}
      </div>
    </div>
  );

  /* ── Image ───────────────────────────────────────────────────────────── */
  const Img = () => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={coverImage!}
      alt={title}
      onError={() => setFailedSrc(coverImage)}
      // The image may already have failed before React attached onError
      ref={(el) => { if (el?.complete && el.naturalWidth === 0) setFailedSrc(coverImage); }}
      style={{ width: "100%", height: "100%", objectFit: "cover" }} />
  );

  /* ════════════════════════════════════════════════════════════════════════
     TILT + SHINE
     Adds a perspective rotateY at rest; flattens on hover.
     Works inside overflow:hidden — inner div is scale(0.95) so it never clips.
  ════════════════════════════════════════════════════════════════════════ */
  if (style === "tilt") {
    return (
      <div
        className={`w-full h-full ${className}`}
        style={{ perspective: "600px" }}
      >
        <div
          style={{
            width: "100%", height: "100%",
            transform: "rotateY(-12deg) rotateX(1.5deg) scale(0.95)",
            transformOrigin: "center center",
            transition: "transform .3s ease",
            position: "relative",
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLDivElement).style.transform = "rotateY(-2deg) rotateX(0) scale(1)";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLDivElement).style.transform = "rotateY(-12deg) rotateX(1.5deg) scale(0.95)";
          }}
        >
          {coverImage ? <Img /> : <Placeholder />}

          {/* Gloss shine overlay */}
          <div style={{
            position: "absolute", inset: 0, pointerEvents: "none", zIndex: 2,
            background: "linear-gradient(110deg, rgba(255,255,255,.2) 0%, transparent 44%)",
          }} />
          {/* Left spine shadow */}
          <div style={{
            position: "absolute", left: 0, top: 0, bottom: 0, width: 7,
            background: "linear-gradient(to right, rgba(0,0,0,.35), transparent)",
            pointerEvents: "none", zIndex: 3,
          }} />
        </div>
      </div>
    );
  }

  /* ════════════════════════════════════════════════════════════════════════
     VIGNETTE + GRAIN
     Darkens cover edges with a radial gradient + subtle SVG noise.
  ════════════════════════════════════════════════════════════════════════ */
  if (style === "vignette") {
    return (
      <div className={`w-full h-full relative ${className}`}>
        {coverImage ? <Img /> : <Placeholder />}

        {/* Vignette */}
        <div style={{
          position: "absolute", inset: 0, pointerEvents: "none",
          background: "radial-gradient(ellipse at 50% 50%, transparent 28%, rgba(0,0,0,.64) 100%)",
        }} />
        {/* Film grain */}
        <div style={{
          position: "absolute", inset: 0, opacity: .07, pointerEvents: "none",
          backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='200' height='200' filter='url(%23n)'/%3E%3C/svg%3E\")",
        }} />
      </div>
    );
  }

  /* ════════════════════════════════════════════════════════════════════════
     HARDCOVER BINDING
     Spine stripe, cloth texture, corner fold, book-icon emblem.
     Real cover images just get the spine shadow overlay.
  ════════════════════════════════════════════════════════════════════════ */
  if (style === "hardcover") {
    if (coverImage) {
      return (
        <div className={`w-full h-full relative ${className}`}>
          <Img />
          {/* Spine overlay */}
          <div style={{
            position: "absolute", left: 0, top: 0, bottom: 0, width: 8,
            background: "linear-gradient(to right, rgba(0,0,0,.42), transparent)",
            pointerEvents: "none",
          }} />
        </div>
      );
    }

    return (
      <div
        className={`w-full h-full relative ${className}`}
        style={{ background: `linear-gradient(160deg, ${gFrom}, ${gTo})` }}
      >
        {/* Spine stripe */}
        <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 10, background: "rgba(0,0,0,.26)", zIndex: 2 }} />
        {/* Cloth texture lines */}
        <div style={{
          position: "absolute", inset: 0,
          background: "repeating-linear-gradient(155deg, rgba(255,255,255,.04) 0, rgba(255,255,255,.04) 1px, transparent 1px, transparent 7px)",
        }} />
        {/* Corner fold */}
        <div style={{
          position: "absolute", top: 0, right: 0, width: 14, height: 14,
          background: "linear-gradient(135deg, rgba(255,255,255,.22) 50%, transparent 50%)",
        }} />
        {/* Title — top-left aligned, consistent with Placeholder */}
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "flex-start", justifyContent: "flex-start", padding: "14px 6px 36px 16px", zIndex: 3 }}>
          {/* Decorative top rule */}
          <div style={{ width: "55%", height: 1, background: "rgba(255,255,255,.3)", marginBottom: 8, flexShrink: 0 }} />
          <div style={{
            fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,.95)", lineHeight: 1.45, textAlign: "left",
            overflow: "hidden", display: "-webkit-box",
            WebkitLineClamp: 6, WebkitBoxOrient: "vertical" as const,
          }}>
            {title}
          </div>
          {/* Decorative bottom rule */}
          <div style={{ width: "35%", height: 1, background: "rgba(255,255,255,.18)", marginTop: 6, flexShrink: 0 }} />
        </div>
        {/* Left spine dark edge */}
        <div style={{ position: "absolute", left: 10, top: 0, bottom: 0, width: 4, background: "linear-gradient(to right, rgba(0,0,0,.2), transparent)", zIndex: 4, pointerEvents: "none" }} />
      </div>
    );
  }

  /* ════════════════════════════════════════════════════════════════════════
     SPINE (default)
     The hinge where a cover folds, plus a faint light edge.
  ════════════════════════════════════════════════════════════════════════ */
  return (
    <div className={`w-full h-full relative ${className}`}>
      {coverImage ? <Img /> : <Placeholder />}

      <div style={{
        position: "absolute", inset: 0, pointerEvents: "none",
        background: "linear-gradient(to right, rgba(255,255,255,.16) 0, rgba(255,255,255,.04) 2.5%, rgba(0,0,0,.24) 5%, rgba(255,255,255,.10) 6.5%, transparent 11%)",
        boxShadow: "inset 0 0 0 1px rgba(0,0,0,.07)",
      }} />
    </div>
  );
}
