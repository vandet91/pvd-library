"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, useCallback } from "react";
import { BookOpen, LogOut, Shield, ChevronDown, TrendingUp } from "lucide-react";
import { NAV_GROUPS, NAV_SECTIONS, PUBLIC_LINK, hasAccess, activeNavPath, type NavItem } from "@/components/admin/nav-items";
import { useLibraryName } from "@/context/library-name";
import { useLibraryLogo } from "@/context/library-logo";

const ROLE_CHIP: Record<string, { label: string; cls: string }> = {
  ADMIN:     { label: "Admin",     cls: "bg-white/15 text-white" },
  LIBRARIAN: { label: "Librarian", cls: "bg-white/15 text-white" },
  STAFF:     { label: "Staff",     cls: "bg-white/15 text-white"   },
  MEMBER:    { label: "Member",    cls: "bg-white/15 text-white"   },
};

/* ── Badge colours ──────────────────────────────────────────────── */
function Badge({ count, color = "red" }: { count: number; color?: "red" | "yellow" | "purple" | "orange" }) {
  if (count === 0) return null;
  const cls = {
    red:    "bg-red-500    text-white",
    yellow: "bg-yellow-400 text-yellow-900",
    purple: "bg-purple-500 text-white",
    orange: "bg-orange-400 text-white",
  }[color];
  return (
    <span className={`ml-auto min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-bold flex items-center justify-center ${cls}`}>
      {count > 99 ? "99+" : count}
    </span>
  );
}

interface Alerts {
  reservations:         number;
  approved:             number;
  readyPickup:          number;
  bookRequests:         number;
  overdue:              number;
  fines:                number;
  processing:           number;
  pendingTasks:         number;
  pendingMembers:       number;
  salePaymentSubmitted: number;
  saleReturnRequested:  number;
  serialIssuesMissing:  number;
  subscriptionsExpiring: number;
  ordersAwaitingReceive: number;
}

/** Pending-work badge for a nav item, or null when there is nothing to do. */
function navBadge(path: string, a: Alerts): React.ReactNode {
  switch (path) {
    case "/admin/circulation":      return <Badge count={a.overdue} color="red" />;
    case "/admin/reservations":
      return (
        <Badge
          count={a.reservations + a.approved + a.readyPickup}
          color={a.reservations > 0 ? "yellow" : a.approved > 0 ? "orange" : "purple"}
        />
      );
    case "/admin/members":          return <Badge count={a.pendingMembers} color="yellow" />;
    case "/admin/fines":            return <Badge count={a.fines} color="orange" />;
    case "/admin/book-requests":    return <Badge count={a.bookRequests} color="yellow" />;
    case "/admin/tasks":            return <Badge count={a.pendingTasks} color="purple" />;
    case "/admin/serials":
      return (
        <Badge
          count={a.serialIssuesMissing + a.subscriptionsExpiring}
          color={a.serialIssuesMissing > 0 ? "red" : "yellow"}
        />
      );
    case "/admin/books/processing": return <Badge count={a.processing} color="yellow" />;
    case "/admin/acquisitions":     return <Badge count={a.ordersAwaitingReceive} color="yellow" />;
    case "/admin/orders":
      return (
        <Badge
          count={a.salePaymentSubmitted + a.saleReturnRequested}
          color={a.saleReturnRequested > 0 ? "red" : "orange"}
        />
      );
    default: return null;
  }
}

function NavLink({ item, href, label, active, small, badge }: {
  item: NavItem; href: string; label: string; active: boolean; small?: boolean; badge?: React.ReactNode;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
        active ? "bg-white/20 text-white" : "text-white/75 hover:bg-white/10 hover:text-white"
      }`}
    >
      <Icon className={`${small ? "w-3.5 h-3.5" : "w-4 h-4"} flex-shrink-0`} />
      <span className="flex-1">{label}</span>
      {badge}
    </Link>
  );
}

interface SidebarProps {
  role:       string;
  aiEnabled:  boolean;
  /** Mobile drawer state — on large screens the sidebar is always visible */
  open:       boolean;
  onNavigate: () => void;
}

export default function Sidebar({ role, aiEnabled, open, onNavigate }: SidebarProps) {
  const t        = useTranslations("nav");
  const locale   = useLocale();
  const pathname = usePathname();
  const libraryName = useLibraryName();
  const libraryLogo = useLibraryLogo();

  const [alerts, setAlerts] = useState<Alerts>({
    reservations: 0, approved: 0, readyPickup: 0, bookRequests: 0, overdue: 0, fines: 0,
    processing: 0, pendingTasks: 0, pendingMembers: 0,
    salePaymentSubmitted: 0, saleReturnRequested: 0,
    serialIssuesMissing: 0, subscriptionsExpiring: 0, ordersAwaitingReceive: 0,
  });

  const [updateAvailable, setUpdateAvailable] = useState<string | null>(null);
  const [updateUrl, setUpdateUrl] = useState<string>("");

  const fetchAlerts = useCallback(async () => {
    try {
      const res = await fetch("/api/alerts");
      if (res.ok) setAlerts(await res.json());
    } catch { /* silent */ }
  }, []);

  useEffect(() => {
    fetchAlerts();
    const id = setInterval(fetchAlerts, 60_000); // background refresh every 60 s

    // Immediately re-fetch whenever any page signals a data change
    window.addEventListener("alertsChanged", fetchAlerts);
    return () => {
      clearInterval(id);
      window.removeEventListener("alertsChanged", fetchAlerts);
    };
  }, [fetchAlerts]);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.ok ? r.json() : {})
      .then((d: Record<string, string>) => {
        setUpdateAvailable(d.__UPDATE_AVAILABLE || null);
        setUpdateUrl(d.__UPDATE_URL || "");
      })
      .catch(() => {});
  }, []);

  const activePath = activeNavPath(pathname, locale);
  const visible    = (items: NavItem[]) =>
    items.filter((i) => hasAccess(role, i.minRole) && (aiEnabled || i.path !== "/admin/ai-assistant"));
  const chip       = ROLE_CHIP[role] ?? ROLE_CHIP.MEMBER;

  /* Sections the user opened or closed by hand; otherwise the active one is open */
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  /* Total urgent count for the page <title> */
  const totalUrgent = alerts.reservations + alerts.approved + alerts.readyPickup + alerts.bookRequests
    + alerts.overdue + alerts.fines + alerts.processing + alerts.pendingTasks + alerts.pendingMembers
    + alerts.salePaymentSubmitted + alerts.saleReturnRequested
    + alerts.serialIssuesMissing + alerts.subscriptionsExpiring + alerts.ordersAwaitingReceive;

  return (
    <aside
      onClick={(e) => { if ((e.target as HTMLElement).closest("a")) onNavigate(); }}
      className={`fixed inset-y-0 left-0 z-50 w-64 h-dvh flex flex-col flex-shrink-0 transition-[transform,visibility] duration-200
        lg:static lg:translate-x-0 lg:visible ${open ? "translate-x-0 visible shadow-2xl" : "-translate-x-full invisible"}`}
      style={{ background: "var(--sidebar)", color: "var(--sidebar-foreground)" }}>
      {/* ── Brand ── */}
      <div className="px-5 py-4 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="relative w-11 h-11 flex-shrink-0">
            <div className="w-full h-full rounded-xl flex items-center justify-center overflow-hidden bg-white/20">
              {libraryLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={libraryLogo}
                  alt={libraryName}
                  className="w-full h-full object-contain"
                />
              ) : (
                <BookOpen className="w-6 h-6 text-white" />
              )}
            </div>
            {/* Global alert dot — outside the overflow-hidden inner div so it's never clipped */}
            {totalUrgent > 0 && (
              <span className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full border-2 border-[var(--sidebar)] animate-pulse" />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="font-bold text-white text-sm">{libraryName}</h1>
            <p className="text-white/70 text-xs">{t("managementSystem")}</p>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${chip.cls}`}>
            <Shield className="w-3 h-3" />
            {chip.label}
          </span>
          {totalUrgent > 0 && (
            <span className="text-xs text-white/70">{totalUrgent} {t("pending")}</span>
          )}
        </div>
      </div>

      {/* ── Nav links ── */}
      <nav className="flex-1 px-3 py-3 overflow-y-auto" aria-label={t("managementSystem")}>
        {NAV_GROUPS.map((group) => {
          const items = visible(group.items);
          if (items.length === 0) return null;
          return (
            <div key={group.labelKey} className="mb-4">
              <p className="px-3 mb-1 text-xs font-medium text-white/60">{t(group.labelKey)}</p>
              <div className="space-y-0.5">
                {items.map((item) => (
                  <NavLink
                    key={item.path} item={item} href={`/${locale}${item.path}`} label={t(item.labelKey)}
                    active={activePath === item.path} badge={navBadge(item.path, alerts)}
                  />
                ))}
              </div>
            </div>
          );
        })}

        <div className="space-y-0.5 pt-3 border-t border-white/10">
          {NAV_SECTIONS.map((section) => {
            const items = visible(section.items);
            if (items.length === 0) return null;
            const isOpen = toggled[section.id] ?? items.some((i) => i.path === activePath);
            const Icon   = section.icon;
            return (
              <div key={section.id}>
                <button
                  onClick={() => setToggled((prev) => ({ ...prev, [section.id]: !isOpen }))}
                  aria-expanded={isOpen}
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-white/75 hover:bg-white/10 hover:text-white transition-colors"
                >
                  <Icon className="w-4 h-4 flex-shrink-0" />
                  <span className="flex-1 text-left">{t(section.labelKey)}</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`} />
                </button>
                {isOpen && (
                  <div className="ml-3 pl-3 border-l border-white/10 mt-0.5 space-y-0.5">
                    {items.map((item) => (
                      <NavLink
                        key={item.path} item={item} href={`/${locale}${item.path}`} label={t(item.labelKey)}
                        active={activePath === item.path} small
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          <NavLink item={PUBLIC_LINK} href={`/${locale}${PUBLIC_LINK.path}`} label={t(PUBLIC_LINK.labelKey)} active={false} />
        </div>
      </nav>

      {/* ── Bottom bar ── */}
      <div className="p-3 border-t border-white/10 space-y-2">
        {role === "ADMIN" && updateAvailable && (
          updateUrl ? (
            <a
              href={updateUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-amber-400/20 text-white hover:bg-amber-400/30 transition-colors"
            >
              <TrendingUp className="w-3.5 h-3.5 flex-shrink-0" />
              <span>Update available: v{updateAvailable}</span>
            </a>
          ) : (
            <Link
              href={`/${locale}/admin/settings`}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-amber-400/20 text-white hover:bg-amber-400/30 transition-colors"
            >
              <TrendingUp className="w-3.5 h-3.5 flex-shrink-0" />
              <span>Update available: v{updateAvailable}</span>
            </Link>
          )
        )}
        <form action="/api/auth/signout" method="POST">
          <input type="hidden" name="callbackUrl" value={`/${locale}/auth/login`} />
          <button type="submit"
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-white/70 hover:bg-white/10 hover:text-white transition-colors">
            <LogOut className="w-4 h-4" />
            {t("logout")}
          </button>
        </form>
      </div>
    </aside>
  );
}
