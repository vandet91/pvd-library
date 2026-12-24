"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { AlertCircle, Banknote, Loader2, MapPin, QrCode, Truck } from "lucide-react";
import ShopShell, { ChoiceButton, fieldCls, panelCls, ShopCover, ShopLoading, ShopMessage, SumRow, TotalRow, usePrimaryBtn } from "@/components/shop/ShopShell";
import { useShopError } from "@/components/shop/text";
import { formatPrice, formatSecondary } from "@/lib/price-format";

interface CartItem {
  copyId: string;
  copy:   { price: number | null };
  book:   { title: string; coverImage: string | null; author: { name: string } | null };
}
interface Branch { id: string; name: string; address: string | null }
interface Settings {
  BOOK_SALE_QR_IMAGE:           string;
  BOOK_SALE_BANK_NAME:          string;
  BOOK_SALE_ACCOUNT_NAME:       string;
  BOOK_SALE_ACCOUNT_NUMBER:     string;
  BOOK_SALE_PAYMENT_INSTRUCTIONS: string;
  BOOK_SALE_PAYMENT_METHODS:    string;
  BOOK_SALE_SHIPPING_FEE:       string;
  BOOK_SALE_TAX_RATE:           string;
  BOOK_SALE_DELIVERY_ENABLED:   string;
  BOOK_SALE_PICKUP_ENABLED:     string;
  STOCK_CURRENCY:                 string;
  STOCK_SECONDARY_CURRENCY:       string;
  STOCK_SECONDARY_RATE:           string;
}

export default function CheckoutPage() {
  const { data: session, status } = useSession();
  const locale      = useLocale();
  const router      = useRouter();
  const primary     = usePrimaryBtn();
  const errorText   = useShopError();
  const t           = useTranslations("shopOrder");
  const ts          = useTranslations("shop");

  const [items,       setItems]       = useState<CartItem[]>([]);
  const [branches,    setBranches]    = useState<Branch[]>([]);
  const [settings,    setSettings]    = useState<Settings | null>(null);
  const [loading,     setLoading]     = useState(true);
  const [submitting,  setSubmitting]  = useState(false);
  const [error,       setError]       = useState("");

  // Form state
  const [deliveryType,    setDeliveryType]    = useState<"PICKUP" | "DELIVERY">("PICKUP");
  const [branchId,        setBranchId]        = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [paymentMethod,   setPaymentMethod]   = useState<"qr" | "cash_on_pickup">("qr");
  const [memberNote,      setMemberNote]      = useState("");

  useEffect(() => {
    if (status === "loading") return;
    if (!session) { router.replace(`/${locale}/member/login`); return; }
    async function load() {
      const [cartRes, branchRes, settingsRes] = await Promise.all([
        fetch("/api/sale/cart"),
        fetch("/api/branches"),
        fetch("/api/settings"),
      ]);
      const cart       = cartRes.ok     ? await cartRes.json()     : {};
      const branchData = branchRes.ok   ? await branchRes.json()   : [];
      const s          = settingsRes.ok ? await settingsRes.json() : {};
      setItems(cart.items ?? []);
      const open: Branch[] = (branchData.branches ?? branchData).filter((b: Branch & { isActive?: boolean }) => b.isActive !== false);
      setBranches(open);
      if (open.length === 1) setBranchId(open[0].id);
      setSettings(s);
      if (s.BOOK_SALE_PICKUP_ENABLED  !== "true") setDeliveryType("DELIVERY");
      if (s.BOOK_SALE_DELIVERY_ENABLED !== "true") setDeliveryType("PICKUP");
      const methods = (s.BOOK_SALE_PAYMENT_METHODS ?? "qr").split(",").map((m: string) => m.trim());
      setPaymentMethod(methods[0] === "cash_on_pickup" ? "cash_on_pickup" : "qr");
      setLoading(false);
    }
    load();
  }, [session, status, locale, router]);

  const shippingFee = deliveryType === "DELIVERY" ? parseFloat(settings?.BOOK_SALE_SHIPPING_FEE ?? "2") : 0;
  const taxRate     = parseFloat(settings?.BOOK_SALE_TAX_RATE ?? "0") || 0;
  const subtotal    = items.reduce((s, i) => s + (i.copy.price ?? 0), 0);
  const taxAmount   = taxRate > 0 ? subtotal * (taxRate / 100) : 0;
  const total       = subtotal + taxAmount + shippingFee;
  const cur         = settings?.STOCK_CURRENCY ?? "USD";
  const secCur      = settings?.STOCK_SECONDARY_CURRENCY ?? "";
  const secRate     = parseFloat(settings?.STOCK_SECONDARY_RATE ?? "0") || 0;
  const fmt         = (n: number) => formatPrice(n, cur);
  const sec         = (n: number) => formatSecondary(n, secCur, secRate);
  const methods     = (settings?.BOOK_SALE_PAYMENT_METHODS ?? "qr").split(",").map((m) => m.trim());
  // Cash is handed over at a branch, so it only goes with pickup
  const available   = (["qr", "cash_on_pickup"] as const).filter((m) => methods.includes(m) && (m === "qr" || deliveryType === "PICKUP"));
  const payWith     = available.includes(paymentMethod) ? paymentMethod : available[0];

  async function submit() {
    setError("");
    if (deliveryType === "PICKUP" && !branchId)               { setError(t("needBranch")); return; }
    if (deliveryType === "DELIVERY" && !deliveryAddress.trim()) { setError(t("needAddress")); return; }
    setSubmitting(true);
    const res  = await fetch("/api/sale/checkout", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({
        deliveryType,
        branchId:        branchId        || undefined,
        deliveryAddress: deliveryAddress || undefined,
        paymentMethod: payWith,
        memberNote:      memberNote      || undefined,
        language:        locale,
      }),
    });
    const data = await res.json().catch(() => ({})) as Record<string, string>;
    if (!res.ok) { setError(errorText(data, "checkoutFailed")); setSubmitting(false); return; }
    router.push(`/${locale}/shop/orders/${data.id}`);
  }

  const back = { href: `/${locale}/shop/cart`, label: ts("cart") };

  if (loading) {
    return <ShopShell title={t("checkout")} back={back}><ShopLoading label={t("checkoutLoading")} /></ShopShell>;
  }
  if (items.length === 0) {
    return (
      <ShopShell title={t("checkout")} back={back}>
        <ShopMessage title={t("cartEmpty")} text={t("checkoutEmptyText")}
          action={{ href: `/${locale}/shop`, label: t("browseStore") }} />
      </ShopShell>
    );
  }

  return (
    <ShopShell title={t("checkout")} subtitle={t("checkoutSubtitle")} back={back} cartCount={items.length}>
      <div className="grid items-start gap-8 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">

          {/* ── Delivery ── */}
          <section className={panelCls}>
            <h2 className="mb-4 text-lg font-bold text-gray-900">{t("gettingBooks")}</h2>
            <div className="flex flex-wrap gap-3">
              {settings?.BOOK_SALE_PICKUP_ENABLED === "true" && (
                <ChoiceButton selected={deliveryType === "PICKUP"} onSelect={() => setDeliveryType("PICKUP")} icon={<MapPin className="h-5 w-5" />}>{t("pickupOption")}</ChoiceButton>
              )}
              {settings?.BOOK_SALE_DELIVERY_ENABLED === "true" && (
                <ChoiceButton selected={deliveryType === "DELIVERY"} onSelect={() => setDeliveryType("DELIVERY")} icon={<Truck className="h-5 w-5" />}>{t("homeDelivery")}</ChoiceButton>
              )}
            </div>

            {deliveryType === "PICKUP" ? (
              <div className="mt-5">
                <label htmlFor="branch" className="mb-1.5 block text-sm font-medium text-gray-800">{t("pickupBranch")}</label>
                <select id="branch" value={branchId} onChange={(e) => setBranchId(e.target.value)} className={`opac-select ${fieldCls}`}>
                  <option value="">{t("chooseBranch")}</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}{b.address ? ` · ${b.address}` : ""}</option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="mt-5">
                <label htmlFor="address" className="mb-1.5 block text-sm font-medium text-gray-800">{t("address")}</label>
                <textarea id="address" value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} rows={3}
                  placeholder={t("addressHint")} className={`${fieldCls} resize-none`} />
                <p className="mt-1.5 text-sm text-gray-500">{t("deliveryCost", { amount: fmt(shippingFee) })}</p>
              </div>
            )}
          </section>

          {/* ── Payment ── */}
          <section className={panelCls}>
            <h2 className="mb-4 text-lg font-bold text-gray-900">{t("payment")}</h2>
            {available.length === 0 ? (
              <p className="flex items-start gap-2 text-sm text-amber-700">
                <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                {methods.includes("cash_on_pickup")
                  ? t("cashNotForDelivery")
                  : t("noPaymentMethod")}
              </p>
            ) : (
              <div className="flex flex-wrap gap-3">
                {available.includes("qr") && (
                  <ChoiceButton selected={payWith === "qr"} onSelect={() => setPaymentMethod("qr")} icon={<QrCode className="h-5 w-5" />}>
                    {t("methodQr")}
                    <span className="block text-xs font-normal text-gray-500">{settings?.BOOK_SALE_BANK_NAME || t("methodQrHint")}</span>
                  </ChoiceButton>
                )}
                {available.includes("cash_on_pickup") && (
                  <ChoiceButton selected={payWith === "cash_on_pickup"} onSelect={() => setPaymentMethod("cash_on_pickup")} icon={<Banknote className="h-5 w-5" />}>
                    {t("methodCash")}
                    <span className="block text-xs font-normal text-gray-500">{t("methodCashHint")}</span>
                  </ChoiceButton>
                )}
              </div>
            )}
            {payWith && (
              <p className="mt-4 text-sm text-gray-600">
                {payWith === "qr"
                  ? t("qrLater")
                  : t.rich("cashLater", { b: (chunks) => <strong className="font-semibold text-gray-900">{chunks}</strong>, amount: fmt(total) })}
              </p>
            )}
          </section>

          {/* ── Note ── */}
          <section className={panelCls}>
            <label htmlFor="note" className="mb-1.5 block text-sm font-medium text-gray-800">
              {t("noteLabel")} <span className="font-normal text-gray-500">{t("optional")}</span>
            </label>
            <textarea id="note" value={memberNote} onChange={(e) => setMemberNote(e.target.value)} rows={2}
              placeholder={t("noteHint")} className={`${fieldCls} resize-none`} />
          </section>
        </div>

        {/* ── Summary ── */}
        <aside className={`${panelCls} lg:sticky lg:top-20`}>
          <h2 className="mb-4 text-lg font-bold text-gray-900">{t("summary")}</h2>
          <ul className="mb-5 space-y-3">
            {items.map((item) => (
              <li key={item.copyId} className="flex items-center gap-3">
                <ShopCover book={item.book} className="w-10" />
                <span className="line-clamp-2 min-w-0 flex-1 text-sm leading-snug text-gray-900">{item.book.title}</span>
                <span className="flex-shrink-0 text-sm font-medium tabular-nums text-gray-900">{item.copy.price != null ? fmt(item.copy.price) : "—"}</span>
              </li>
            ))}
          </ul>
          <div className="space-y-3 border-t border-gray-200 pt-4">
            <SumRow label={t("subtotal")} value={fmt(subtotal)} />
            {taxAmount > 0 && <SumRow label={t("taxRate", { rate: taxRate })} value={fmt(taxAmount)} />}
            {shippingFee > 0 && <SumRow label={t("delivery")} value={fmt(shippingFee)} />}
            <TotalRow label={t("total")} value={fmt(total)} note={sec(total)} />
          </div>

          {error && (
            <p role="alert" className="mt-5 flex items-start gap-2 text-sm font-medium text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" /> {error}
            </p>
          )}
          <button onClick={submit} disabled={submitting || !payWith} className={`mt-5 w-full ${primary}`}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />} {t("placeOrder")}
          </button>
          {payWith && (
            <p className="mt-3 text-center text-sm text-gray-500">
              {payWith === "qr" ? t("payNext") : t("payAtBranch")}
            </p>
          )}
        </aside>
      </div>
    </ShopShell>
  );
}
