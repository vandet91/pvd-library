"use client";

import { useSession } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter }  from "next/navigation";
import { useEffect, useState } from "react";
import Link           from "next/link";
import { BookOpen, ChevronLeft, ChevronRight, Send, Inbox, Search, CalendarClock, AlertCircle } from "lucide-react";
import LibraryCard, { type CardInfo } from "@/components/member/LibraryCard";
import MemberHeader        from "@/components/shared/MemberHeader";
import TelegramLinkWidget  from "@/components/member/TelegramLinkWidget";
import { useLibraryName }  from "@/context/library-name";

interface Summary {
  card:    CardInfo;
  stats:   { borrowed: number; overdue: number; readTotal: number; readThisYear: number; unpaidFines: number };
  nextDue: { title: string; dueDate: string } | null;
}

export default function AccountPage() {
  const t = useTranslations("account");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error,   setError]   = useState<"loadFailed" | "noMember" | null>(null);

  const { data: session, status } = useSession();
  const locale      = useLocale();
  const router      = useRouter();
  const libraryName = useLibraryName();

  // Redirect if not a member
  useEffect(() => {
    if (status === "unauthenticated") {
      router.push(`/${locale}/member/login`);
    }
  }, [status, locale, router]);

  useEffect(() => {
    if (status !== "authenticated") return;
    fetch("/api/member/summary")
      .then(async (r) => {
        if (r.ok) setSummary(await r.json());
        else setError(r.status === 404 ? "noMember" : "loadFailed");
      })
      .catch(() => setError("loadFailed"));
  }, [status]);

  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-blue-900 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const role = (session?.user as { role?: string })?.role;
  if (role && role !== "MEMBER") {
    router.push(`/${locale}/admin`);
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50">

      {/* Nav */}
      <nav className="sticky top-0 z-30 backdrop-blur border-b border-white/10" style={{ background: "var(--m-nav-bg)" }}>
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Link href={`/${locale}/discover`}
              className="flex items-center gap-1.5 text-white/60 hover:text-white text-xs transition-colors">
              <ChevronLeft className="w-4 h-4" />
              {libraryName}
            </Link>
          </div>
          <MemberHeader theme="dark" />
        </div>
      </nav>

      <main className="max-w-2xl mx-auto px-4 py-8 space-y-6">

        <h1 className="text-2xl font-bold text-gray-900">{t("title")}</h1>

        {error ? (
          <p role="alert" className="bg-white rounded-2xl border border-gray-200 p-6 text-sm text-gray-600">{t(error)}</p>
        ) : !summary ? (
          <div className="h-64 rounded-2xl bg-gray-200 animate-pulse" />
        ) : (
          <>
            <div>
              <LibraryCard card={summary.card} />
              <p className="mt-2 text-sm text-gray-500 text-center">{t("cardHint")}</p>
            </div>

            <dl className="bg-white rounded-2xl border border-gray-200 grid grid-cols-2 sm:grid-cols-4 gap-y-5 p-5">
              {(["borrowed", "overdue", "readThisYear", "readTotal"] as const).map((key) => (
                <div key={key} className="flex flex-col-reverse justify-end">
                  <dt className="text-sm text-gray-500">{t(key)}</dt>
                  <dd className={`text-2xl font-bold tabular-nums ${key === "overdue" && summary.stats.overdue > 0 ? "text-red-600" : "text-gray-900"}`}>
                    {summary.stats[key]}
                  </dd>
                </div>
              ))}
            </dl>

            {summary.nextDue && (
              <p className="flex items-start gap-2 text-sm text-gray-700">
                <CalendarClock className="w-4 h-4 mt-0.5 text-gray-400 shrink-0" />
                {t("nextDue", {
                  title: summary.nextDue.title,
                  date:  new Date(summary.nextDue.dueDate).toLocaleDateString(locale, { dateStyle: "medium" }),
                })}
              </p>
            )}
            {summary.stats.unpaidFines > 0 && (
              <p className="flex items-center gap-2 flex-wrap text-sm text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {t("unpaidFines", { amount: `$${summary.stats.unpaidFines.toFixed(2)}` })}
                <Link href={`/${locale}/fines`} className="font-medium underline">{t("viewFines")}</Link>
              </p>
            )}
          </>
        )}

        {/* Quick links */}
        <nav className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100 overflow-hidden">
          {([
            { href: "loans",         Icon: BookOpen, label: t("myLoans") },
            { href: "discover",      Icon: Search,   label: t("discover") },
            { href: "book-requests", Icon: Inbox,    label: t("bookRequests") },
          ]).map(({ href, Icon, label }) => (
            <Link key={href} href={`/${locale}/${href}`}
              className="flex items-center gap-3 px-5 py-4 text-sm font-medium text-gray-800 hover:bg-gray-50 transition-colors">
              <Icon className="w-4 h-4 text-gray-400" />
              <span className="flex-1">{label}</span>
              <ChevronRight className="w-4 h-4 text-gray-400" />
            </Link>
          ))}
        </nav>

        {/* Telegram linking */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2 mb-1">
            <Send className="w-4 h-4 text-blue-500" />
            <h2 className="text-sm font-semibold text-gray-800">{t("telegram")}</h2>
          </div>
          <TelegramLinkWidget />
        </div>

      </main>
    </div>
  );
}
