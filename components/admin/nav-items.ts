import {
  LayoutDashboard, BookOpen, BookMarked, Users, ArrowLeftRight, AlertCircle, BarChart3, Search,
  Settings, ShoppingCart, ShieldCheck, Inbox, ClipboardList, ShoppingBasket, Barcode, DatabaseBackup,
  Bell, Tags, Activity, Bot, Tag, Trash2, PackagePlus, Warehouse, ShoppingBag, CheckSquare,
  ArrowDownToLine, Hash, Languages, Wand2, UserRound, Wrench, ScrollText, Newspaper, CalendarDays,
  TrendingUp, type LucideIcon,
} from "lucide-react";

/**
 * Admin navigation — shared by the sidebar and the Ctrl+K palette so a new
 * page only has to be registered once.
 */
export type StaffRole = "STAFF" | "LIBRARIAN" | "ADMIN";

export interface NavItem {
  /** Path after the locale, e.g. "/admin/books" */
  path:     string;
  /** Key in the `nav` message namespace */
  labelKey: string;
  icon:     LucideIcon;
  minRole:  StaffRole;
}

export interface NavGroup {
  labelKey: string;
  items:    NavItem[];
}

export interface NavSection extends NavGroup {
  id:   "settings" | "database" | "tools";
  icon: LucideIcon;
}

const LEVEL: Record<string, number> = { STAFF: 1, LIBRARIAN: 2, ADMIN: 3 };
export function hasAccess(userRole: string, minRole: string) {
  return (LEVEL[userRole] ?? 0) >= (LEVEL[minRole] ?? 99);
}

export const NAV_GROUPS: NavGroup[] = [
  {
    labelKey: "groupDaily",
    items: [
      { path: "/admin",               labelKey: "dashboard",    icon: LayoutDashboard, minRole: "STAFF"     },
      { path: "/admin/circulation",   labelKey: "circulation",  icon: ArrowLeftRight,  minRole: "STAFF"     },
      { path: "/admin/reservations",  labelKey: "reservations", icon: ShoppingCart,    minRole: "STAFF"     },
      { path: "/admin/members",       labelKey: "members",      icon: Users,           minRole: "STAFF"     },
      { path: "/admin/fines",         labelKey: "fines",        icon: AlertCircle,     minRole: "STAFF"     },
      { path: "/admin/book-requests", labelKey: "bookRequests", icon: Inbox,           minRole: "LIBRARIAN" },
      { path: "/admin/tasks",         labelKey: "staffTasks",   icon: CheckSquare,     minRole: "STAFF"     },
    ],
  },
  {
    labelKey: "groupCatalog",
    items: [
      { path: "/admin/books",            labelKey: "books",      icon: BookOpen,       minRole: "LIBRARIAN" },
      { path: "/admin/ebooks",           labelKey: "ebooks",     icon: BookMarked,     minRole: "LIBRARIAN" },
      { path: "/admin/serials",          labelKey: "serials",    icon: Newspaper,      minRole: "LIBRARIAN" },
      { path: "/admin/books/processing", labelKey: "processing", icon: Tag,            minRole: "STAFF"     },
      { path: "/admin/barcode",          labelKey: "barcode",    icon: Barcode,        minRole: "LIBRARIAN" },
      { path: "/admin/baskets",          labelKey: "baskets",    icon: ShoppingBasket, minRole: "LIBRARIAN" },
    ],
  },
  {
    labelKey: "groupStock",
    items: [
      { path: "/admin/acquisitions",      labelKey: "acquisitions", icon: PackagePlus,   minRole: "LIBRARIAN" },
      { path: "/admin/books/acquisition", labelKey: "demandIntel",  icon: TrendingUp,    minRole: "LIBRARIAN" },
      { path: "/admin/stock",             labelKey: "stock",        icon: Warehouse,     minRole: "LIBRARIAN" },
      { path: "/admin/inventory",         labelKey: "inventory",    icon: ClipboardList, minRole: "LIBRARIAN" },
      { path: "/admin/books/weeding",     labelKey: "weeding",      icon: Trash2,        minRole: "LIBRARIAN" },
      { path: "/admin/orders",            labelKey: "saleOrders",   icon: ShoppingBag,   minRole: "STAFF"     },
    ],
  },
  {
    labelKey: "groupManage",
    items: [
      { path: "/admin/reports",      labelKey: "reports",     icon: BarChart3,   minRole: "LIBRARIAN" },
      { path: "/admin/ai-assistant", labelKey: "aiAssistant", icon: Bot,         minRole: "STAFF"     },
      { path: "/admin/users",        labelKey: "users",       icon: ShieldCheck, minRole: "ADMIN"     },
    ],
  },
];

/** Collapsible sections shown below the groups. */
export const NAV_SECTIONS: NavSection[] = [
  {
    id: "settings", labelKey: "settingsSection", icon: Settings,
    items: [
      { path: "/admin/settings",          labelKey: "settings",         icon: Settings,     minRole: "ADMIN"     },
      { path: "/admin/circulation-rules", labelKey: "circulationRules", icon: ScrollText,   minRole: "LIBRARIAN" },
      { path: "/admin/calendar",          labelKey: "calendar",         icon: CalendarDays, minRole: "ADMIN"     },
      { path: "/admin/taxonomy",          labelKey: "taxonomy",         icon: Tags,         minRole: "LIBRARIAN" },
      { path: "/admin/notifications",     labelKey: "notifications",    icon: Bell,         minRole: "ADMIN"     },
      { path: "/admin/logs",              labelKey: "activityLogs",     icon: Activity,     minRole: "ADMIN"     },
      { path: "/admin/translations",      labelKey: "translations",     icon: Languages,    minRole: "LIBRARIAN" },
    ],
  },
  {
    id: "database", labelKey: "databaseSection", icon: DatabaseBackup,
    items: [
      { path: "/admin/database",  labelKey: "database",  icon: DatabaseBackup,  minRole: "ADMIN" },
      { path: "/admin/migration", labelKey: "migration", icon: ArrowDownToLine, minRole: "ADMIN" },
    ],
  },
  {
    id: "tools", labelKey: "tools", icon: Wrench,
    items: [
      { path: "/admin/tools/isbn",             labelKey: "fixIsbn",        icon: Hash,      minRole: "LIBRARIAN" },
      { path: "/admin/tools/dedup-books",      labelKey: "dedupBooks",     icon: BookOpen,  minRole: "LIBRARIAN" },
      { path: "/admin/tools/dedup-authors",    labelKey: "dedupAuthors",   icon: UserRound, minRole: "LIBRARIAN" },
      { path: "/admin/tools/members",          labelKey: "dedupMembers",   icon: Users,     minRole: "LIBRARIAN" },
      { path: "/admin/tools/regen-member-ids", labelKey: "regenMemberIds", icon: Wand2,     minRole: "ADMIN"     },
    ],
  },
];

export const PUBLIC_LINK: NavItem = { path: "/discover", labelKey: "opac", icon: Search, minRole: "STAFF" };

const ALL_ITEMS = [...NAV_GROUPS, ...NAV_SECTIONS].flatMap((g) => g.items);

/** The most specific nav path for a URL, so /admin/books/weeding doesn't also light up Books. */
export function activeNavPath(pathname: string, locale: string): string | null {
  const path = pathname.startsWith(`/${locale}/`) ? pathname.slice(locale.length + 1) : pathname;
  return ALL_ITEMS
    .filter((i) => path === i.path || (i.path !== "/admin" && path.startsWith(`${i.path}/`)))
    .sort((a, b) => b.path.length - a.path.length)[0]?.path ?? null;
}
