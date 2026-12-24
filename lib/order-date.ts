// Neither Chrome nor every Node build has Khmer date names; both would fall back to English ones
const KHMER_MONTHS = ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"];

/** Order dates in the reader's own language, like "20 December 2026". */
export function formatOrderDate(date: string | Date, locale: string, month: "short" | "long" = "long"): string {
  const d = new Date(date);
  if (locale === "km") return `${d.getDate()} ${KHMER_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  return d.toLocaleDateString(locale === "en" ? "en-GB" : locale, { day: "numeric", month, year: "numeric" });
}
