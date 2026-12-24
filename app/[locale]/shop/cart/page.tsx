"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { AlertCircle, ArrowRight, Loader2, Minus, Plus, Trash2 } from "lucide-react";
import ShopShell, { panelCls, quietBtnCls, ShopCover, ShopLoading, ShopMessage, SumRow, TotalRow, usePrimaryBtn } from "@/components/shop/ShopShell";
import { useConditionLabel } from "@/components/shop/text";
import { formatPrice, formatSecondary } from "@/lib/price-format";

/* ── Types ─────────────────────────────────────────────────────────────────── */

interface CartItem {
  id:      string;
  copyId:  string;
  bookId:  string;
  addedAt: string;
  copy:    { id: string; copyNumber: number; barcode: string | null; condition: string; status: string; price: number | null };
  book:    { id: string; title: string; coverImage: string | null; author: { name: string } | null };
}

// Flat copy record from /api/shop/books — tells us which copies are still FOR_SALE
interface ShopCopy {
  id:        string;   // bookId
  copyId:    string;
  condition: string;
  price:     number | null;
}

/* ── Component ──────────────────────────────────────────────────────────────── */

export default function CartPage() {
  const { data: session, status } = useSession();
  const locale      = useLocale();
  const primary     = usePrimaryBtn();
  const conditionLabel = useConditionLabel();
  const t           = useTranslations("shopOrder");
  const ts          = useTranslations("shop");

  const [items,       setItems]       = useState<CartItem[]>([]);
  const [shopCopies,  setShopCopies]  = useState<ShopCopy[]>([]);   // all FOR_SALE copies
  const [loaded,      setLoaded]      = useState(false);
  const [removing,    setRemoving]    = useState<string | null>(null); // copyId being removed
  const [removingAll, setRemovingAll] = useState<string | null>(null); // bookId being bulk-cleared
  const [adding,      setAdding]      = useState<string | null>(null); // bookId being added to
  const [addError,    setAddError]    = useState<string | null>(null);
  const [currency,    setCurrency]    = useState("USD");
  const [secCur,      setSecCur]      = useState("");
  const [secRate,     setSecRate]     = useState(0);
  const [taxRate,     setTaxRate]     = useState(0);

  const signedIn = status === "authenticated";
  const loading  = status === "loading" || (signedIn && !loaded);

  // ── Load cart + available shop copies ─────────────────────────────────────
  const loadCart = useCallback(async () => {
    const res = await fetch("/api/sale/cart");
    const data = res.ok ? await res.json() : {};
    setItems(data.items ?? []);
  }, []);

  useEffect(() => {
    if (!signedIn) return;

    async function load() {
      const [cartRes, settingsRes, booksRes] = await Promise.all([
        fetch("/api/sale/cart"),
        fetch("/api/settings"),
        fetch("/api/shop/books"),
      ]);
      const cart     = cartRes.ok     ? await cartRes.json()     : {};
      const settings = settingsRes.ok ? await settingsRes.json() : {};
      const books    = booksRes.ok    ? await booksRes.json()    : {};
      setCurrency(settings.STOCK_CURRENCY ?? "USD");
      setSecCur(settings.STOCK_SECONDARY_CURRENCY ?? "");
      setSecRate(parseFloat(settings.STOCK_SECONDARY_RATE ?? "0") || 0);
      setTaxRate(parseFloat(settings.BOOK_SALE_TAX_RATE ?? "0") || 0);
      setItems(cart.items ?? []);
      setShopCopies(books.forSale ?? []);
      setLoaded(true);
    }
    load();
  }, [signedIn]);

  // ── Group items by book ───────────────────────────────────────────────────
  const grouped = useMemo(() => {
    const map = new Map<string, CartItem[]>();
    for (const item of items) {
      const g = map.get(item.bookId) ?? [];
      g.push(item);
      map.set(item.bookId, g);
    }
    return Array.from(map.values());
  }, [items]);

  // ── Available FOR_SALE copies not yet in any cart (by bookId) ────────────
  const availableByBook = useMemo(() => {
    const inCart = new Set(items.map((i) => i.copyId));
    const map    = new Map<string, string[]>(); // bookId → copyIds available to add
    for (const copy of shopCopies) {
      if (!inCart.has(copy.copyId) && copy.price != null && copy.price > 0) {
        const arr = map.get(copy.id) ?? [];
        arr.push(copy.copyId);
        map.set(copy.id, arr);
      }
    }
    return map;
  }, [shopCopies, items]);

  // ── Remove one copy ───────────────────────────────────────────────────────
  async function removeOne(copyId: string) {
    setRemoving(copyId);
    await fetch("/api/sale/cart/items", {
      method:  "DELETE",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ copyId }),
    });
    setItems((prev) => prev.filter((i) => i.copyId !== copyId));
    setRemoving(null);
  }

  // ── Remove all copies of a book ───────────────────────────────────────────
  async function removeGroup(bookId: string, group: CartItem[]) {
    setRemovingAll(bookId);
    await Promise.all(
      group.map((item) =>
        fetch("/api/sale/cart/items", {
          method:  "DELETE",
          headers: { "Content-Type": "application/json" },
          body:    JSON.stringify({ copyId: item.copyId }),
        }),
      ),
    );
    setItems((prev) => prev.filter((i) => i.bookId !== bookId));
    setRemovingAll(null);
  }

  // ── Add another copy of a book ────────────────────────────────────────────
  async function addOne(bookId: string) {
    const available = availableByBook.get(bookId);
    if (!available || available.length === 0) return;
    setAdding(bookId);
    setAddError(null);

    for (const copyId of available) {
      const res = await fetch("/api/sale/cart/items", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ copyId }),
      });
      if (res.ok) {
        // Re-fetch cart to get full copy+book details for the new item
        await loadCart();
        setAdding(null);
        return;
      }
      if (res.status !== 409) break; // unexpected error — stop retrying
    }
    setAddError(t("addFailed"));
    setTimeout(() => setAddError(null), 4000);
    setAdding(null);
  }

  const subtotal        = items.reduce((s, i) => s + (i.copy.price ?? 0), 0);
  const taxAmount       = taxRate > 0 && !items.some((i) => i.copy.price == null) ? subtotal * (taxRate / 100) : 0;
  const hasMissingPrice = items.some((i) => !i.copy.price);
  const fmt             = (n: number) => formatPrice(n, currency);
  const sec             = (n: number) => formatSecondary(n, secCur, secRate);
  const totalTitles     = grouped.length;
  const totalCopies     = items.length;
  const estimate        = subtotal + taxAmount;

  return (
    <ShopShell
      title={t("cartTitle")}
      subtitle={totalCopies > 0
        ? t(totalCopies > totalTitles ? "cartTitlesCopies" : "cartTitles", { titles: totalTitles, copies: totalCopies })
        : undefined}
      back={{ href: `/${locale}/shop`, label: ts("bookstore") }}
      cartCount={totalCopies}
    >
      {addError && (
        <div role="alert" className="fixed right-4 top-4 z-[60] flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-xl bg-gray-900 px-4 py-3 text-sm text-white shadow-2xl">
          <AlertCircle className="h-4 w-4 flex-shrink-0 text-amber-400" /> {addError}
        </div>
      )}

      {loading ? (
        <ShopLoading label={t("cartLoading")} />
      ) : !session ? (
        <ShopMessage title={t("cartSignIn")} text={t("cartSignInText")}
          action={{ href: `/${locale}/member/login`, label: ts("signIn") }} />
      ) : grouped.length === 0 ? (
        <ShopMessage title={t("cartEmpty")} text={t("cartEmptyText")}
          action={{ href: `/${locale}/shop`, label: t("browseStore") }} />
      ) : (
        <div className="grid items-start gap-8 lg:grid-cols-3">

          {/* ── Books ── */}
          <ul className="divide-y divide-gray-200 border-y border-gray-200 lg:col-span-2 [.page-dark_&]:divide-slate-700">
            {grouped.map((group) => {
              const { book, bookId } = group[0];
              const qty        = group.length;
              const groupTotal = group.reduce((s, i) => s + (i.copy.price ?? 0), 0);
              const allPriced  = group.every((i) => i.copy.price);
              const unavailable = group.some((i) => i.copy.status !== "FOR_SALE");
              const canAdd     = (availableByBook.get(bookId)?.length ?? 0) > 0;
              const busy       = adding === bookId || removingAll === bookId || group.some((i) => removing === i.copyId);
              const conditions = [...new Set(group.map((i) => i.copy.condition))]
                .map(conditionLabel).join(", ");

              return (
                <li key={bookId} className="flex gap-4 py-5 sm:gap-5">
                  <ShopCover book={book} className="w-20 sm:w-24" />

                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <h2 className="line-clamp-2 text-base font-semibold leading-snug text-gray-900">{book.title}</h2>
                        <p className="mt-0.5 text-sm text-gray-500">{book.author?.name ?? ts("unknownAuthor")}</p>
                        <p className="mt-1 text-sm text-gray-600">{conditions}</p>
                      </div>
                      <div className="flex-shrink-0 text-right tabular-nums">
                        <p className={allPriced ? "text-base font-bold text-gray-900" : "text-sm font-medium text-amber-700"}>
                          {allPriced ? fmt(groupTotal) : t("noPriceYet")}
                        </p>
                        {allPriced && sec(groupTotal) && <p className="text-xs text-gray-500">≈ {sec(groupTotal)}</p>}
                      </div>
                    </div>

                    {unavailable && (
                      <p className="mt-2 flex items-center gap-1.5 text-sm text-rose-700"><AlertCircle className="h-4 w-4" /> {t("notAvailableAnymore")}</p>
                    )}

                    <div className="mt-auto flex items-center justify-between gap-3 pt-3">
                      <div className="flex items-center rounded-lg border border-gray-300 bg-white">
                        <button onClick={() => removeOne(group[qty - 1].copyId)} disabled={busy} aria-label={ts("removeOne", { title: book.title })}
                          className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-700 transition-colors hover:bg-gray-500/10 disabled:opacity-40">
                          <Minus className="h-4 w-4" />
                        </button>
                        <span aria-live="polite" className="flex w-7 justify-center text-sm font-semibold tabular-nums text-gray-900">
                          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : qty}
                        </span>
                        <button onClick={() => addOne(bookId)} disabled={busy || !canAdd} aria-label={ts("addOne", { title: book.title })}
                          title={canAdd ? undefined : t("noMoreCopies")}
                          className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-700 transition-colors hover:bg-gray-500/10 disabled:opacity-40">
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                      <button onClick={() => removeGroup(bookId, group)} disabled={busy} aria-label={t("removeTitle", { title: book.title })}
                        className="flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-gray-600 transition-colors hover:text-gray-900 disabled:opacity-40">
                        <Trash2 className="h-4 w-4" /> {t("remove")}
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* ── Summary ── */}
          <aside className={`${panelCls} lg:sticky lg:top-20`}>
            <h2 className="mb-4 text-lg font-bold text-gray-900">{t("summary")}</h2>
            <div className="space-y-3">
              <SumRow label={t("booksCount", { count: totalCopies })} value={hasMissingPrice ? "—" : fmt(subtotal)} />
              {taxAmount > 0 && <SumRow label={t("taxRate", { rate: taxRate })} value={fmt(taxAmount)} />}
              <SumRow label={t("delivery")} value={t("deliveryLater")} />
              <TotalRow label={t("estimatedTotal")} value={hasMissingPrice ? "—" : fmt(estimate)} note={hasMissingPrice ? null : sec(estimate)} />
            </div>

            {hasMissingPrice ? (
              <p className="mt-5 flex items-start gap-2 text-sm text-amber-700">
                <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                {t("missingPrice")}
              </p>
            ) : (
              <Link href={`/${locale}/shop/checkout`} className={`mt-5 w-full ${primary}`}>
                {t("goToCheckout")} <ArrowRight className="h-4 w-4" />
              </Link>
            )}
            <Link href={`/${locale}/shop`} className={`mt-3 w-full ${quietBtnCls}`}>{t("continueShopping")}</Link>
          </aside>
        </div>
      )}
    </ShopShell>
  );
}
