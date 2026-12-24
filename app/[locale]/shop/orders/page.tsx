"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import ShopShell, { ShopCover, ShopLoading, ShopMessage } from "@/components/shop/ShopShell";
import { OrderStatus } from "@/components/shop/order-status";
import { useOrderDate } from "@/components/shop/text";
import { formatPrice, formatSecondary } from "@/lib/price-format";

interface Order {
  id: string; orderNumber: string; status: string;
  total: number; currency: string; deliveryType: string; paymentMethod: string | null;
  deliveryAddress: string | null;
  branch: { name: string } | null;
  createdAt: string;
  items: { id: string; book: { title: string; coverImage: string | null; author: { name: string } | null } }[];
}

export default function ShopOrdersPage() {
  const { data: session, status } = useSession();
  const locale = useLocale();
  const t      = useTranslations("shopOrder");
  const ts     = useTranslations("shop");
  const day    = useOrderDate();

  const [orders,  setOrders]  = useState<Order[]>([]);
  const [loaded,  setLoaded]  = useState(false);
  const [secCur,  setSecCur]  = useState("");
  const [secRate, setSecRate] = useState(0);

  const signedIn = status === "authenticated";
  const loading  = status === "loading" || (signedIn && !loaded);

  useEffect(() => {
    if (!signedIn) return;
    Promise.all([
      fetch("/api/sale/orders").then((r) => r.json()),
      fetch("/api/settings").then((r) => r.ok ? r.json() : {}) as Promise<Record<string, string>>,
    ]).then(([data, settings]) => {
      setOrders(Array.isArray(data) ? data : []);
      setSecCur(settings.STOCK_SECONDARY_CURRENCY ?? "");
      setSecRate(parseFloat(settings.STOCK_SECONDARY_RATE ?? "0") || 0);
      setLoaded(true);
    });
  }, [signedIn]);

  return (
    <ShopShell title={t("myOrders")} subtitle={t("ordersSubtitle")} back={{ href: `/${locale}/shop`, label: ts("bookstore") }}>
      {loading ? (
        <ShopLoading label={t("ordersLoading")} />
      ) : !session ? (
        <ShopMessage title={t("ordersSignIn")} text={t("ordersSignInText")}
          action={{ href: `/${locale}/member/login`, label: ts("signIn") }} />
      ) : orders.length === 0 ? (
        <ShopMessage title={t("ordersEmpty")} text={t("ordersEmptyText")}
          action={{ href: `/${locale}/shop`, label: t("browseStore") }} />
      ) : (
        <>
          <h2 className="mb-5 flex items-baseline gap-3 text-2xl font-bold text-gray-900">
            {t("history")} <span className="text-sm font-normal tabular-nums text-gray-500">{orders.length}</span>
          </h2>
          <ul className="divide-y divide-gray-200 overflow-hidden rounded-xl border border-gray-200 bg-white [.page-dark_&]:divide-slate-700">
            {orders.map((order) => {
              const secondary = formatSecondary(order.total, secCur, secRate);
              const first     = order.items[0]?.book;
              const more      = order.items.length - 1;
              const needsYou  = order.status === "PENDING_PAYMENT" && order.paymentMethod === "qr";
              const where     = order.deliveryType === "PICKUP"
                ? (order.branch ? t("pickupAt", { branch: order.branch.name }) : t("pickup"))
                : t("homeDelivery");

              return (
                <li key={order.id}>
                  <Link href={`/${locale}/shop/orders/${order.id}`} className="group flex items-center gap-4 p-4 transition-colors hover:bg-gray-500/5 sm:gap-5 sm:p-5">
                    {first && <ShopCover book={first} className="w-14 sm:w-16" />}
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-semibold leading-snug text-gray-900 decoration-1 underline-offset-2 group-hover:underline sm:text-base">
                        {first && more > 0 ? t("andMore", { title: first.title, count: more }) : first?.title ?? order.orderNumber}
                      </p>
                      <p className="mt-1 text-xs text-gray-500 sm:text-sm">
                        {order.orderNumber} · {day(order.createdAt, "short")}
                        <span className="hidden sm:inline"> · {where}</span>
                      </p>
                      <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <OrderStatus status={order.status} />
                        {needsYou && <span className="text-xs font-semibold text-amber-700">{t("uploadNeeded")}</span>}
                      </p>
                    </div>
                    <div className="flex-shrink-0 text-right tabular-nums">
                      <p className="text-base font-bold text-gray-900">{formatPrice(order.total, order.currency)}</p>
                      {secondary && <p className="text-xs text-gray-500">≈ {secondary}</p>}
                    </div>
                    <ChevronRight aria-hidden className="hidden h-5 w-5 flex-shrink-0 text-gray-400 sm:block" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </ShopShell>
  );
}
