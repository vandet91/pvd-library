"use client";

import { useCallback, useEffect, useState } from "react";
import Sidebar from "@/components/admin/Sidebar";
import Header from "@/components/admin/Header";
import CommandPalette from "@/components/admin/CommandPalette";

interface Props {
  role:        string;
  libraryName: string;
  adminName:   string;
  adminEmail:  string;
  aiEnabled:   boolean;
  children:    React.ReactNode;
}

/** Client frame for the admin area: mobile drawer state + the Ctrl+K palette. */
export default function AdminShell({ role, libraryName, adminName, adminEmail, aiEnabled, children }: Props) {
  const [menuOpen,    setMenuOpen]    = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const closeMenu    = useCallback(() => setMenuOpen(false), []);
  const closePalette = useCallback(() => setPaletteOpen(false), []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      } else if (e.key === "Escape") {
        setMenuOpen(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="admin-shell flex h-dvh overflow-hidden" style={{ background: "var(--page-bg)" }}>
      {menuOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 animate-modal-backdrop lg:hidden" onClick={closeMenu} aria-hidden />
      )}
      <Sidebar role={role} aiEnabled={aiEnabled} open={menuOpen} onNavigate={closeMenu} />
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <Header
          title={libraryName}
          adminName={adminName}
          adminEmail={adminEmail}
          role={role}
          onMenuClick={() => setMenuOpen(true)}
          onSearchClick={() => setPaletteOpen(true)}
        />
        <main className="flex-1 overflow-y-auto p-4 md:p-6">{children}</main>
      </div>
      {paletteOpen && <CommandPalette role={role} aiEnabled={aiEnabled} onClose={closePalette} />}
    </div>
  );
}
