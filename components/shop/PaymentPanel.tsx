"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { AlertCircle, Check, Copy, Download, ImagePlus, Loader2, Upload, X } from "lucide-react";
import { fieldCls, panelCls, quietBtnCls, usePrimaryBtn } from "@/components/shop/ShopShell";
import { useShopError } from "@/components/shop/text";

/** Works on plain-http library servers too, where the clipboard API is missing. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const el = document.createElement("textarea");
    el.value = text;
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    el.remove();
    return ok;
  }
}

function CopyRow({ label, value, copy, note, large }: { label: string; value: string; copy?: string; note?: string | null; large?: boolean }) {
  const t = useTranslations("shopOrder");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <div className="flex min-h-12 items-center justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <dt className="text-xs text-gray-500">{label}</dt>
        <dd className={`tabular-nums text-gray-900 [overflow-wrap:anywhere] ${large ? "text-3xl font-bold leading-tight" : "text-sm font-semibold"}`}>
          {value}
          {note && <span className="block text-sm font-normal text-gray-500">≈ {note}</span>}
        </dd>
      </div>
      {copy && (
        <button type="button" onClick={async () => setCopied(await copyText(copy))} aria-label={t("copyWhat", { what: label })}
          className="flex min-h-10 flex-shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-500/10">
          {copied ? <Check className="h-4 w-4 text-emerald-700" /> : <Copy className="h-4 w-4" />}
          <span aria-live="polite">{copied ? t("copied") : t("copy")}</span>
        </button>
      )}
    </div>
  );
}

/** Pay by QR or transfer, then send the screenshot. Shown until the library has something to check. */
export default function PaymentPanel<T>({ orderId, orderNumber, amount, amountLabel, secondary, deadline, settings, onSubmitted }: {
  orderId: string; orderNumber: string; amount: number; amountLabel: string; secondary: string | null;
  /** When an unpaid order is cancelled, ready to show; null if it never is. */
  deadline: string | null;
  settings: Record<string, string>;
  onSubmitted: (order: T) => void;
}) {
  const t = useTranslations("shopOrder");
  const errorText = useShopError();
  const primary = usePrimaryBtn();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file,      setFile]      = useState<File | null>(null);
  const [preview,   setPreview]   = useState("");
  const [reference, setReference] = useState("");
  const [sending,   setSending]   = useState(false);
  const [error,     setError]     = useState("");

  const qr      = settings.BOOK_SALE_QR_IMAGE;
  const account = settings.BOOK_SALE_ACCOUNT_NUMBER;

  function choose(next: File | undefined) {
    setError("");
    if (!next) return;
    if (!/\.(jpe?g|png|gif|webp)$/i.test(next.name)) { setError(t("badType")); return; }
    if (next.size > 10 * 1024 * 1024)                { setError(t("tooLarge")); return; }
    setFile(next);
    const reader = new FileReader();
    reader.onload = () => setPreview(reader.result as string);
    reader.readAsDataURL(next);
  }

  async function send() {
    if (!file) return;
    setSending(true); setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      const up     = await fetch(`/api/sale/orders/${orderId}/upload`, { method: "POST", body: form });
      const upData = await up.json().catch(() => ({})) as { url?: string; code?: string };
      if (!up.ok || !upData.url) throw new Error(errorText(upData, "uploadFailed"));

      const res  = await fetch(`/api/sale/orders/${orderId}/payment`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentProof: upData.url, paymentRef: reference.trim() || undefined }),
      });
      const data = await res.json().catch(() => ({})) as T & Record<string, unknown>;
      if (!res.ok) throw new Error(errorText(data, "proofFailed"));
      onSubmitted(data);
    } catch (e) {
      // fetch itself throws a TypeError when the network is down
      setError(e instanceof TypeError ? t("offline") : (e as Error).message);
      setSending(false);
    }
  }

  return (
    <section className={`${panelCls} print:hidden`}>
      <h2 className="text-lg font-bold text-gray-900">{t("payStep")}</h2>
      {deadline && (
        <p className="mt-1 text-sm text-gray-600">
          {t.rich("payBy", { b: (chunks) => <strong className="font-semibold text-gray-900">{chunks}</strong>, date: deadline })}
        </p>
      )}

      {!qr && !account ? (
        <p className="mt-3 flex items-start gap-2 text-sm text-amber-700">
          <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          {t("noDetails", { amount: amountLabel })}
        </p>
      ) : (
        <div className="mt-4 flex flex-col gap-6 sm:flex-row">
          {qr && (
            <div className="mx-auto w-56 flex-shrink-0 sm:mx-0">
              {/* Always on white, and never recompressed: scanners need a crisp image */}
              <div className="rounded-lg border border-gray-200 p-2" style={{ background: "#fff" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qr} alt={t("qrAlt")} className="mx-auto block max-h-80 w-full object-contain" />
              </div>
              {/* Someone paying on this same phone can't scan its screen; bank apps can open a saved image */}
              <a href={qr} download="payment-qr" className={`mt-3 w-full ${quietBtnCls}`}><Download className="h-4 w-4" /> {t("saveQr")}</a>
            </div>
          )}
          <div className="min-w-0 flex-1">
            <dl className="divide-y divide-gray-200 border-b border-gray-200 [.page-dark_&]:divide-slate-700">
              <CopyRow large label={t("amountToPay")} value={amountLabel} note={secondary} copy={amount.toFixed(2)} />
              {settings.BOOK_SALE_BANK_NAME && <CopyRow label={t("bank")} value={settings.BOOK_SALE_BANK_NAME} />}
              {settings.BOOK_SALE_ACCOUNT_NAME && <CopyRow label={t("accountName")} value={settings.BOOK_SALE_ACCOUNT_NAME} />}
              {account && <CopyRow label={t("accountNumber")} value={account} copy={account} />}
              <CopyRow label={t("paymentNote")} value={orderNumber} copy={orderNumber} />
            </dl>
            <p className="mt-3 text-sm text-gray-600">
              {settings.BOOK_SALE_PAYMENT_INSTRUCTIONS || t("paymentNoteHint")}
            </p>
          </div>
        </div>
      )}

      <div className="mt-6 border-t border-gray-200 pt-6">
        <h2 className="text-lg font-bold text-gray-900">{t("uploadStep")}</h2>
        <p className="mb-4 mt-1 text-sm text-gray-600">{t("uploadText")}</p>

        {preview ? (
          <div className="mb-4 flex items-start gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt={t("screenshotAlt")} className="max-h-64 min-w-0 rounded-lg border border-gray-200 object-contain" />
            <button type="button" onClick={() => { setFile(null); setPreview(""); }} disabled={sending} aria-label={t("removeScreenshot")}
              className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg text-gray-600 transition-colors hover:bg-gray-500/10 hover:text-gray-900">
              <X className="h-5 w-5" />
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); choose(e.dataTransfer.files?.[0]); }}
            className="mb-4 flex w-full flex-col items-center rounded-lg border-2 border-dashed border-gray-300 px-4 py-8 text-center transition-colors hover:border-gray-500">
            <ImagePlus className="mb-2 h-7 w-7 text-gray-500" />
            <span className="text-sm font-semibold text-gray-900">{t("chooseScreenshot")}</span>
            <span className="mt-1 text-xs text-gray-500">{t("screenshotTypes")}</span>
          </button>
        )}
        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/gif,image/webp" className="hidden"
          onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} />

        <label htmlFor="proof-ref" className="mb-1.5 block text-sm font-medium text-gray-800">
          {t("transactionRef")} <span className="font-normal text-gray-500">{t("optional")}</span>
        </label>
        <input id="proof-ref" value={reference} onChange={(e) => setReference(e.target.value)} className={fieldCls} />

        {error && (
          <p role="alert" className="mt-3 flex items-center gap-2 text-sm font-medium text-rose-700"><AlertCircle className="h-4 w-4 flex-shrink-0" />{error}</p>
        )}
        <button type="button" onClick={send} disabled={!file || sending} className={`mt-5 w-full sm:w-auto ${primary}`}>
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          {sending ? t("sending") : t("sendProof")}
        </button>
      </div>
    </section>
  );
}
