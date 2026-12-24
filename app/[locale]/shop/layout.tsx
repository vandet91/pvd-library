import { prisma } from "@/lib/prisma";
import { buildGoogleFontsUrl } from "@/lib/font-url";
import { ShopLookProvider, type ShopLook } from "@/components/shop/ShopShell";

// Always fetch fresh — settings can change any time
export const dynamic = "force-dynamic";

/**
 * Hands the public look (theme, fonts, covers, footer) to the cart, checkout and
 * order pages, so they match the shop from the first paint.
 */
export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const rows = await prisma.settings.findMany({
    where: {
      key: {
        in: [
          "OPAC_THEME", "OPAC_FULL_WIDTH", "OPAC_PAGE_BG", "OPAC_FONT", "OPAC_FONT_EN", "OPAC_FONT_KM", "OPAC_CUSTOM_FONTS",
          "BOOK_COVER_STYLE", "BOOK_COVER_FRAME", "PUBLIC_FOOTER_ENABLED", "PUBLIC_FOOTER_SHOW",
          "LIBRARY_PHONE", "LIBRARY_EMAIL", "LIBRARY_ADDRESS", "LIBRARY_TELEGRAM", "LIBRARY_HOURS", "LIBRARY_FACEBOOK", "LIBRARY_WEBSITE",
        ],
      },
    },
  });
  const s = Object.fromEntries(rows.map((r) => [r.key, r.value]));

  let customFonts: ShopLook["customFonts"] = [];
  try { customFonts = JSON.parse(s.OPAC_CUSTOM_FONTS ?? "[]"); } catch { /* keep the default fonts */ }

  const look: ShopLook = {
    opacTheme:  s.OPAC_THEME ?? "royal",
    fullWidth:  s.OPAC_FULL_WIDTH === "true",
    pageBg:     (s.OPAC_PAGE_BG ?? "light") as ShopLook["pageBg"],
    font:       s.OPAC_FONT ?? "default",
    fontEn:     s.OPAC_FONT_EN ?? "default",
    fontKm:     s.OPAC_FONT_KM ?? "default",
    customFonts,
    coverStyle: (s.BOOK_COVER_STYLE ?? "spine") as ShopLook["coverStyle"],
    coverFrame: (s.BOOK_COVER_FRAME ?? "none") as ShopLook["coverFrame"],
    footer: {
      enabled:  s.PUBLIC_FOOTER_ENABLED === "true",
      show:     (s.PUBLIC_FOOTER_SHOW ?? "phone,email,telegram,address").split(",").map((v) => v.trim()).filter(Boolean),
      phone:    s.LIBRARY_PHONE ?? "",
      email:    s.LIBRARY_EMAIL ?? "",
      address:  s.LIBRARY_ADDRESS ?? "",
      telegram: s.LIBRARY_TELEGRAM ?? "",
      hours:    s.LIBRARY_HOURS ?? "",
      facebook: s.LIBRARY_FACEBOOK ?? "",
      website:  s.LIBRARY_WEBSITE ?? "",
    },
  };

  const googleFontsUrl = buildGoogleFontsUrl([s.OPAC_FONT_EN, s.OPAC_FONT_KM, s.OPAC_FONT]);

  return (
    <>
      {googleFontsUrl && <link rel="stylesheet" href={googleFontsUrl} />}
      <ShopLookProvider look={look}>{children}</ShopLookProvider>
    </>
  );
}
