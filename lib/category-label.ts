/**
 * Category names are often stored bilingually ("000 Generalities / ទូរទៅ").
 * Returns just the part a reader of this language needs, for compact labels.
 */
export function shortCategoryLabel(name: string, locale: string): string {
  const parts = name.replace(/^\d{3}\s+/, "").split("/").map((p) => p.trim()).filter(Boolean);
  const isKhmer = (s: string) => /[\u1780-\u17FF]/.test(s);
  const wanted  = locale === "km" ? parts.find(isKhmer) : parts.find((p) => !isKhmer(p));
  const label   = wanted ?? parts[0] ?? name;
  return label.replace(/\s*\([^)]*\)\s*$/, "") || label;
}
