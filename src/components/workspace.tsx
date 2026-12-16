"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BriefcaseBusiness, CalendarClock, ChevronRight, FileText, Layers3, LayoutDashboard, Menu, Settings, SunMoon } from "lucide-react";
import { ApplicationActions } from "@/features/applications/actions";
import { getTheme } from "@/lib/theme";
import { Modal } from "./modal";

const navigation = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/applications", label: "My Applications", icon: BriefcaseBusiness },
  { href: "/resumes", label: "Resume Library", icon: FileText },
  { href: "/follow-ups", label: "Follow-ups", icon: CalendarClock },
  { href: "/settings", label: "Settings", icon: Settings },
];

function Brand() {
  return (
    <Link href="/" className="brand">
      <span className="brand-icon"><Layers3 size={22} strokeWidth={2.3} /></span>
      ApplyFlow
    </Link>
  );
}

function Navigation({ path, onNavigate }: { path: string; onNavigate?: () => void }) {
  return (
    <nav className="navigation" aria-label="Workspace navigation">
      {navigation.map(({ href, label, icon: Icon }) => (
        <Link href={href} key={href} aria-current={path === href ? "page" : undefined} onClick={onNavigate}>
          <Icon size={18} strokeWidth={1.8} /> {label}
        </Link>
      ))}
    </nav>
  );
}

export function Workspace({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [menuForPath, setMenuForPath] = useState<string | null>(null);
  const active = navigation.find(({ href }) => href === path);
  useEffect(() => {
    const syncTheme = () => { document.documentElement.dataset.theme = getTheme(); };
    window.addEventListener("storage", syncTheme);
    return () => window.removeEventListener("storage", syncTheme);
  }, []);

  return (
    <ApplicationActions>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <div className="workspace">
        <aside className="sidebar">
          <Brand />
          <div className="sidebar-main">
            <div className="nav-caption">Workspace</div>
            <Navigation path={path} />
          </div>
          <div className="sidebar-footer">
            <span className="workspace-avatar">A</span>
            <div><strong>Personal workspace</strong><span>Local storage</span></div>
          </div>
        </aside>
        <div className="workspace-body">
          <header className="topbar">
            <div className="mobile-brand">
              <button type="button" className="icon-button" aria-label="Open navigation" aria-haspopup="dialog"
                onClick={() => setMenuForPath(path)}><Menu size={21} /></button>
              <Brand />
            </div>
            <div className="breadcrumb"><span>Workspace</span><ChevronRight size={14} /><strong>{active?.label ?? "ApplyFlow"}</strong></div>
            <Link href="/settings#appearance" className="icon-button appearance-link" aria-label="Appearance settings" title="Appearance settings"><SunMoon size={19} strokeWidth={1.8} /></Link>
          </header>
          <main id="main-content" tabIndex={-1} className="content">{children}</main>
        </div>
      </div>
      {menuForPath === path && (
        <Modal title="Workspace" onClose={() => setMenuForPath(null)} compact>
          <div className="mobile-navigation"><Navigation path={path} onNavigate={() => setMenuForPath(null)} /></div>
        </Modal>
      )}
    </ApplicationActions>
  );
}
