"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Search, BookOpen, User, Loader2, BookPlus, UserPlus, CornerDownLeft } from "lucide-react";
import { NAV_GROUPS, NAV_SECTIONS, PUBLIC_LINK, hasAccess } from "@/components/admin/nav-items";

interface BookHit   { id: string; title: string; isbn: string | null; availableCopies: number; totalCopies: number; author: { name: string } | null }
interface MemberHit { id: string; name: string; memberId: string; hasOverdue?: boolean }

interface Entry {
  key:    string;
  group:  string;
  label:  string;
  sub?:   string;
  href:   string;
  icon:   React.ElementType;
  alert?: string;
}

const MIN_CHARS = 2;

/** Ctrl+K search over pages, books and members. Mounted only while open. */
export default function CommandPalette({ role, aiEnabled, onClose }: { role: string; aiEnabled: boolean; onClose: () => void }) {
  const t      = useTranslations("palette");
  const tn     = useTranslations("nav");
  const locale = useLocale();
  const router = useRouter();

  const [query,   setQuery]   = useState("");
  const [books,   setBooks]   = useState<BookHit[]>([]);
  const [members, setMembers] = useState<MemberHit[]>([]);
  const [busy,    setBusy]    = useState(false);
  const [failed,  setFailed]  = useState(false);
  const [index,   setIndex]   = useState(0);

  const listRef  = useRef<HTMLDivElement>(null);
  const timer    = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const inflight = useRef<AbortController | null>(null);

  // Return focus to whatever opened the palette, and drop any pending search
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    return () => {
      clearTimeout(timer.current);
      inflight.current?.abort();
      opener?.focus?.();
    };
  }, []);

  function onQueryChange(value: string) {
    setQuery(value);
    setIndex(0);
    clearTimeout(timer.current);
    inflight.current?.abort();

    const q = value.trim();
    if (q.length < MIN_CHARS) {
      setBooks([]); setMembers([]); setBusy(false); setFailed(false);
      return;
    }
    setBusy(true);
    timer.current = setTimeout(async () => {
      const ctrl = new AbortController();
      inflight.current = ctrl;
      const get = async (url: string) => {
        const res = await fetch(url, { signal: ctrl.signal });
        if (!res.ok) throw new Error(String(res.status));
        return res.json();
      };
      try {
        const enc = encodeURIComponent(q);
        const [b, m] = await Promise.all([
          get(`/api/books?q=${enc}&page=1&limit=5&sort=title`),
          get(`/api/members?q=${enc}&limit=4`),
        ]);
        setBooks(b.books ?? []);
        setMembers(m.members ?? []);
        setFailed(false);
        setBusy(false);
      } catch {
        if (ctrl.signal.aborted) return; // superseded by newer typing
        setBooks([]); setMembers([]); setFailed(true); setBusy(false);
      }
    }, 250);
  }

  const canCatalog = hasAccess(role, "LIBRARIAN");

  const entries = useMemo<Entry[]>(() => {
    const q = query.trim().toLowerCase();

    const pages: Entry[] = [...NAV_GROUPS, ...NAV_SECTIONS, { items: [PUBLIC_LINK] }]
      .flatMap((g) => g.items)
      .filter((i) => hasAccess(role, i.minRole) && (aiEnabled || i.path !== "/admin/ai-assistant"))
      .map((i) => ({
        key: i.path, group: t("pages"), label: tn(i.labelKey), href: `/${locale}${i.path}`, icon: i.icon,
      }));

    const actions: Entry[] = canCatalog ? [
      { key: "new-book",   group: t("actions"), label: t("addBook"),   href: `/${locale}/admin/books/new`,   icon: BookPlus },
      { key: "new-member", group: t("actions"), label: t("addMember"), href: `/${locale}/admin/members/new`, icon: UserPlus },
    ] : [];

    if (!q) return [...actions, ...pages.slice(0, 7)];

    const match = (e: Entry) => e.label.toLowerCase().includes(q) || e.href.toLowerCase().includes(q);
    return [
      ...members.map((m): Entry => ({
        key: `m-${m.id}`, group: t("members"), label: m.name, sub: m.memberId, icon: User,
        href: `/${locale}/admin/members/${m.id}`,
        alert: m.hasOverdue ? t("overdue") : undefined,
      })),
      ...books.map((b): Entry => ({
        key: `b-${b.id}`, group: t("books"), label: b.title, icon: BookOpen,
        sub: [b.author?.name, t("copies", { available: b.availableCopies, total: b.totalCopies })].filter(Boolean).join(" · "),
        // Desk staff can't open the catalogue editor, so show them the public page
        href: canCatalog ? `/${locale}/admin/books/${b.id}` : `/${locale}/discover?book=${b.id}`,
      })),
      ...actions.filter(match),
      ...pages.filter(match).slice(0, 6),
    ];
  }, [query, books, members, role, aiEnabled, canCatalog, locale, t, tn]);

  const current = Math.min(index, Math.max(0, entries.length - 1));

  function go(entry?: Entry) {
    if (!entry) return;
    onClose();
    router.push(entry.href);
  }

  function move(step: number) {
    if (!entries.length) return;
    const next = (current + step + entries.length) % entries.length;
    setIndex(next);
    listRef.current?.querySelector(`[data-i="${next}"]`)?.scrollIntoView({ block: "nearest" });
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.nativeEvent.isComposing) return;
    if      (e.key === "ArrowDown") { e.preventDefault(); move(1); }
    else if (e.key === "ArrowUp")   { e.preventDefault(); move(-1); }
    else if (e.key === "Enter")     { e.preventDefault(); if (!busy) go(entries[current]); }
    else if (e.key === "Escape")    { e.preventDefault(); onClose(); }
    else if (e.key === "Tab")       { e.preventDefault(); } // the input is the only focus stop
  }

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/50 animate-modal-backdrop flex items-start justify-center px-4 pt-[12vh]"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        role="dialog" aria-modal="true" aria-label={t("title")}
        className="animate-modal-in w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 border-b border-gray-200">
          {busy
            ? <Loader2 className="w-4 h-4 text-gray-400 animate-spin shrink-0" />
            : <Search  className="w-4 h-4 text-gray-400 shrink-0" />}
          <input
            autoFocus
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={t("placeholder")}
            role="combobox" aria-expanded="true" aria-controls="palette-list"
            aria-activedescendant={entries.length ? `palette-${current}` : undefined}
            autoComplete="off" spellCheck={false}
            className="palette-input flex-1 min-w-0 py-4 text-sm text-gray-900 bg-transparent"
          />
          <kbd className="text-[10px] font-medium text-gray-500 border border-gray-200 rounded px-1.5 py-0.5">Esc</kbd>
        </div>

        <div ref={listRef} id="palette-list" role="listbox" aria-label={t("title")} className="max-h-[50vh] overflow-y-auto p-2">
          {entries.map((e, i) => (
            <div key={e.key}>
              {(i === 0 || entries[i - 1].group !== e.group) && (
                <p className="px-3 pt-2 pb-1 text-xs font-medium text-gray-500">{e.group}</p>
              )}
              <div
                id={`palette-${i}`} data-i={i} role="option" aria-selected={i === current}
                onMouseMove={() => { if (i !== current) setIndex(i); }}
                onClick={() => go(e)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg cursor-pointer ${i === current ? "bg-indigo-50" : ""}`}
              >
                <e.icon className={`w-4 h-4 shrink-0 ${i === current ? "text-indigo-600" : "text-gray-400"}`} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{e.label}</p>
                  {e.sub && <p className="text-xs text-gray-500 truncate">{e.sub}</p>}
                </div>
                {e.alert && <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-red-50 text-red-700 shrink-0">{e.alert}</span>}
                {i === current && <CornerDownLeft className="w-3.5 h-3.5 text-gray-400 shrink-0" />}
              </div>
            </div>
          ))}
          {failed && <p className="px-3 py-4 text-sm text-red-600">{t("failed")}</p>}
          {!busy && !failed && entries.length === 0 && (
            <p className="px-3 py-8 text-sm text-gray-500 text-center">{t("empty", { query: query.trim() })}</p>
          )}
        </div>
      </div>
    </div>
  );
}
