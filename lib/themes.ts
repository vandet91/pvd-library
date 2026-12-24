/**
 * Staff UI themes — single source of truth.
 *
 * Every place that lists or validates a theme imports from here, so adding a
 * theme means: add an entry below + a [data-theme="…"] block in globals.css.
 */
export const THEMES = [
  { id: "ocean",     label: "Ocean",     color: "#1d4ed8", dark: false },
  { id: "slate",     label: "Slate",     color: "#0284c7", dark: false },
  { id: "academic",  label: "Academic",  color: "#0f766e", dark: false },
  { id: "emerald",   label: "Emerald",   color: "#059669", dark: false },
  { id: "parchment", label: "Parchment", color: "#b45309", dark: false },
  { id: "rosewood",  label: "Rosewood",  color: "#be123c", dark: false },
  { id: "graphite",  label: "Graphite",  color: "#3f3f46", dark: true  },
  { id: "midnight",  label: "Midnight",  color: "#7c3aed", dark: true  },
  { id: "terminal",  label: "Terminal",  color: "#22c55e", dark: true  },
] as const;

export type ThemeName = (typeof THEMES)[number]["id"];

export const THEME_IDS = THEMES.map((t) => t.id) as [ThemeName, ...ThemeName[]];

export function isThemeName(v: unknown): v is ThemeName {
  return typeof v === "string" && (THEME_IDS as string[]).includes(v);
}
