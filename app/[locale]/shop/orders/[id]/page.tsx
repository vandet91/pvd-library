"use client";

import { use, useEffect, useState } from "react";
import { NOT_PAID_IN_TIME, unpaidHours } from "@/lib/sale-orders";
import { useSession } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { Loader2, Printer, RotateCcw, X } from "lucide-react";
import ShopShell, { fieldCls, panelCls, quietBtnCls, ShopCover, ShopLoading, ShopMessage, SumRow, TotalRow, usePrimaryBtn } from "@/components/shop/ShopShell";
import PaymentPanel from "@/components/shop/PaymentPanel";
import { OrderProgress, OrderStatus } from "@/components/shop/order-status";
import { useLibraryName } from "@/context/library-name";
import { useConditionLabel, useOrderDate, useShopError } from "@/components/shop/text";
import { formatPrice, formatSecondary } from "@/lib/price-format";

interface Order {
  id: string; orderNumber: string; status: string; deliveryType: string;
  deliveryAddress: string | null; paymentMethod: string | null;
  paymentProof: string | null; paymentRef: string | null;
  subtotal: number; taxAmount: number; shippingFee: number; total: number; currency: string;
  logisticsCompany: string | null; trackingNumber: string | null;
  expectedDelivery: string | null; memberNote: string | null; staffNote: string | null;
  cancelReason: string | null; createdAt: string;
  branch: { name: string; address: string | null; phone: string | null } | null;
  items: {
    id: string; unitPrice: number; currency: string;
    book: { title: string; coverImage: string | null; isbn: string | null; author: { name: string } | null };
    copy: { copyNumber: number; barcode: string | null; condition: string };
  }[];
}

export default function OrderDetailPage({ params }: { params: Promise<{ id: string; locale: string }> }) {
  const { id }      = use(params);
  const { data: session, status } = useSession();
  const locale      = useLocale();
  const libraryName = useLibraryName();
  const primary     = usePrimaryBtn();
  const day         = useOrderDate();
  const errorText   = useShopError();
  const conditionLabel = useConditionLabel();
  const t           = useTranslations("shopOrder");
  const ts          = useTranslations("shop");

  const [order,      setOrder]      = useState<Order | null>(null);
  const [loading,    setLoading]    = useState(true);
  const [settings,   setSettings]   = useState<Record<string, string>>({});

  // Other actions
  const [cancelling,  setCancelling]  = useState(false);
  const [returning,   setReturning]   = useState(false);
  const [returnNote,  setReturnNote]  = useState("");
  const [showReturn,  setShowReturn]  = useState(false);

  useEffect(() => {
    if (status === "loading") return;
    Promise.all([
      fetch(`/api/sale/orders/${id}`).then((r) => r.ok ? r.json() : null),
      fetch("/api/settings").then((r) => r.ok ? r.json() : {}) as Promise<Record<string, string>>,
    ]).then(([data, settings]) => {
      setOrder(data?.id ? data : null);
      setSettings(settings);
      setLoading(false);
    });
  }, [id, status]);

  async function cancelOrder() {
    if (!confirm(t("cancelConfirm"))) return;
    setCancelling(true);
    const res  = await fetch(`/api/sale/orders/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel" }),
    });
    const data = await res.json().catch(() => ({})) as Record<string, unknown>;
    if (res.ok) setOrder(data as unknown as Order);
    else alert(errorText(data, "cancelFailed"));
    setCancelling(false);
  }

  async function requestReturn() {
    setReturning(true);
    const res  = await fetch(`/api/sale/orders/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "request_return", note: returnNote }),
    });
    const data = await res.json().catch(() => ({})) as Record<string, unknown>;
    if (res.ok) { setOrder(data as unknown as Order); setShowReturn(false); }
    else alert(errorText(data, "returnFailed"));
    setReturning(false);
  }

  const back = { href: `/${locale}/shop/orders`, label: t("myOrders") };

  if (loading) {
    return <ShopShell title={t("order")} back={back}><ShopLoading label={t("orderLoading")} /></ShopShell>;
  }
  if (!order) {
    return (
      <ShopShell title={t("order")} back={back}>
        {session
          ? <ShopMessage title={t("orderNotFound")} text={t("orderNotFoundText")} action={{ href: back.href, label: t("seeMyOrders") }} />
          : <ShopMessage title={t("orderSignIn")} action={{ href: `/${locale}/member/login`, label: ts("signIn") }} />}
      </ShopShell>
    );
  }

  const fmt      = (n: number) => formatPrice(n, order.currency);
  const sec      = (n: number) => formatSecondary(n, settings.STOCK_SECONDARY_CURRENCY ?? "", parseFloat(settings.STOCK_SECONDARY_RATE ?? "0") || 0);
  // The return request is stored in the staff note with these fixed English words around it
  const returnReason = order.staffNote?.match(/^Return request: ([\s\S]*)$/)?.[1];
  const libraryNote  = returnReason || order.staffNote === "Member requested return" ? null : order.staffNote;
  const hours    = unpaidHours(settings.BOOK_SALE_UNPAID_HOURS);
  const due      = new Date(new Date(order.createdAt).getTime() + hours * 3_600_000);
  const payBy    = hours ? `${day(due.toISOString())}, ${due.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : null;
  const isPickup = order.deliveryType === "PICKUP";

  return (
    <ShopShell title={order.orderNumber} subtitle={t("placedOn", { date: day(order.createdAt) })} back={back}>

      {/* Printed receipts have no page header, so say what they are for */}
      <div className="mb-6 hidden print:block">
        <p className="text-xl font-bold">{libraryName}</p>
        <p className="text-sm">{t("orderNumber", { number: order.orderNumber })} · {day(order.createdAt)}</p>
      </div>

      <div className="mb-8 print:mb-4">
        <OrderProgress status={order.status} deliveryType={order.deliveryType} paymentMethod={order.paymentMethod} />
        {["CANCELLED", "RETURN_REQUESTED", "RETURNED", "REFUNDED"].includes(order.status) && <OrderStatus status={order.status} className="!text-base" />}
        {order.cancelReason && <p className="mt-2 text-sm text-gray-600">{t("reason", { reason: order.cancelReason === "Cancelled by member" ? t("cancelledByYou") : order.cancelReason === NOT_PAID_IN_TIME ? t("notPaidInTime") : order.cancelReason })}</p>}
        {returnReason && <p className="mt-3 text-sm text-gray-600"><span className="font-semibold text-gray-900">{t("yourReturnReason")}</span> {returnReason}</p>}
        {libraryNote && <p className="mt-3 text-sm text-gray-600"><span className="font-semibold text-gray-900">{t("libraryNote")}</span> {libraryNote}</p>}
      </div>

      <div className="grid items-start gap-8 lg:grid-cols-3 print:block">
        <div className="space-y-6 lg:col-span-2">

          {/* ── Payment ── */}
          {order.status === "PENDING_PAYMENT" && order.paymentMethod === "qr" && (
            <PaymentPanel<Order> orderId={order.id} orderNumber={order.orderNumber} amount={order.total}
              amountLabel={fmt(order.total)} secondary={sec(order.total)} deadline={payBy} settings={settings} onSubmitted={setOrder} />
          )}
          {["PENDING_PAYMENT", "PREPARING", "READY_FOR_PICKUP"].includes(order.status) && order.paymentMethod === "cash_on_pickup" && (
            <section className={panelCls}>
              <h2 className="text-lg font-bold text-gray-900">{t("payOnPickup")}</h2>
              <p className="mt-1 text-sm text-gray-600">
                {t.rich("bringCash", { b: (chunks) => <strong className="font-semibold text-gray-900">{chunks}</strong>, amount: fmt(order.total), branch: order.branch?.name ?? t("theBranch"), number: order.orderNumber })}
              </p>
            </section>
          )}

          {/* ── Books ── */}
          <section className={panelCls}>
            <h2 className="mb-4 text-lg font-bold text-gray-900">{t("books")}</h2>
            <ul className="space-y-4">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-center gap-4">
                  <ShopCover book={item.book} className="w-14 print:hidden" />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-semibold leading-snug text-gray-900 sm:text-base">{item.book.title}</p>
                    <p className="mt-0.5 text-sm text-gray-500">
                      {[item.book.author?.name, conditionLabel(item.copy.condition)].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <p className="flex-shrink-0 text-sm font-semibold tabular-nums text-gray-900">{fmt(item.unitPrice)}</p>
                </li>
              ))}
            </ul>
            <div className="mt-5 space-y-3 border-t border-gray-200 pt-4">
              <SumRow label={t("subtotal")} value={fmt(order.subtotal)} note={sec(order.subtotal)} />
              {order.taxAmount > 0 && <SumRow label={t("tax")} value={fmt(order.taxAmount)} note={sec(order.taxAmount)} />}
              {order.shippingFee > 0 && <SumRow label={t("delivery")} value={fmt(order.shippingFee)} note={sec(order.shippingFee)} />}
              <TotalRow label={t("total")} value={fmt(order.total)} note={sec(order.total)} />
            </div>
          </section>
        </div>

        <aside className="space-y-6 print:mt-4">
          {/* ── Delivery ── */}
          <section className={panelCls}>
            <h2 className="mb-2 text-lg font-bold text-gray-900">{isPickup ? t("pickup") : t("delivery")}</h2>
            {isPickup && order.branch && (
              <p className="text-sm text-gray-700">
                <span className="font-semibold text-gray-900">{order.branch.name}</span>
                {order.branch.address && <span className="block">{order.branch.address}</span>}
                {order.branch.phone && <span className="block">{order.branch.phone}</span>}
              </p>
            )}
            {!isPickup && order.deliveryAddress && <p className="whitespace-pre-wrap text-sm text-gray-700">{order.deliveryAddress}</p>}
            {order.logisticsCompany && (
              <div className="mt-4 space-y-1 border-t border-gray-200 pt-4 text-sm text-gray-700">
                <p>{t("sentWith", { company: order.logisticsCompany })}</p>
                {order.trackingNumber && <p>{t("tracking")} <span className="font-mono text-gray-900">{order.trackingNumber}</span></p>}
                {order.expectedDelivery && <p>{t("expected", { date: day(order.expectedDelivery) })}</p>}
              </div>
            )}
          </section>

          {/* ── Submitted proof ── */}
          {order.paymentProof && (
            <section className={`${panelCls} print:hidden`}>
              <h2 className="mb-2 text-lg font-bold text-gray-900">{t("proof")}</h2>
              {order.status === "PAYMENT_SUBMITTED" && <p className="mb-3 text-sm text-gray-600">{t("proofWaiting")}</p>}
              <Image src={order.paymentProof} alt={t("proof")} width={220} height={220} className="rounded-lg border border-gray-200" />
              {order.paymentRef && <p className="mt-2 text-sm text-gray-500">{t("reference")} <span className="font-mono">{order.paymentRef}</span></p>}
            </section>
          )}

          {/* ── Actions ── */}
          <div className="flex flex-col gap-3 print:hidden">
            <button onClick={() => window.print()} className={quietBtnCls}><Printer className="h-4 w-4" /> {t("printReceipt")}</button>
            {["COMPLETED", "DELIVERED"].includes(order.status) && (
              <button onClick={() => setShowReturn(true)} className={quietBtnCls}><RotateCcw className="h-4 w-4" /> {t("requestReturn")}</button>
            )}
            {order.status === "PENDING_PAYMENT" && (
              <button onClick={cancelOrder} disabled={cancelling} className={`${quietBtnCls} !text-rose-700`}>
                {cancelling ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />} {t("cancelOrder")}
              </button>
            )}
          </div>
        </aside>
      </div>

      {/* ── Return request ── */}
      {showReturn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden"
          onClick={(e) => { if (e.target === e.currentTarget) setShowReturn(false); }}
          onKeyDown={(e) => { if (e.key === "Escape") setShowReturn(false); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="return-title" className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
            <h2 id="return-title" className="text-lg font-bold text-gray-900">{t("requestReturn")}</h2>
            <label htmlFor="return-note" className="mb-3 mt-1 block text-sm text-gray-600">{t("returnText")}</label>
            <textarea id="return-note" autoFocus value={returnNote} onChange={(e) => setReturnNote(e.target.value)} rows={3} className={`${fieldCls} resize-none`} />
            <div className="mt-5 flex justify-end gap-3">
              <button onClick={() => setShowReturn(false)} className={quietBtnCls}>{t("keepOrder")}</button>
              <button onClick={requestReturn} disabled={returning} className={primary}>
                {returning && <Loader2 className="h-4 w-4 animate-spin" />} {t("sendRequest")}
              </button>
            </div>
          </div>
        </div>
      )}
    </ShopShell>
  );
}
