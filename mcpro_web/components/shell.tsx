"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight, ClipboardList, LogOut, Menu, PanelLeftClose, PanelLeftOpen, UserRound, X } from "lucide-react";
import { NotificationDropdown } from "@/features/owner/dashboard";
import { canAccess, roleNames } from "@/lib/access";
import { apiClient, errorMessage, notify } from "@/lib/apiClient";
import type { Profile } from "@/lib/models";
import { masterLinks, serviceLinks, supplementalLabels, workspaceLinks } from "@/lib/navigation";
import { Brand } from "./brand";
import { GuideDownload } from "@/components/guide-download";

const isCurrent = (pathname: string, href: string) => pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
const initial = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();

export function Shell({ user, demo, children }: { user: Profile; demo: boolean; children: ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [masterOpen, setMasterOpen] = useState(pathname.startsWith("/master"));
  const [signingOut, setSigningOut] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileMenu = useRef<HTMLDivElement>(null);
  const current = [...masterLinks, ...workspaceLinks, ...serviceLinks].find((link) => isCurrent(pathname, link.href));
  const currentLabel = current?.label ?? supplementalLabels[pathname] ?? "Dashboard";
  const services = serviceLinks.filter((item) => canAccess(user, item.section));

  useEffect(() => {
    function close(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDrawer(false);
        setProfileOpen(false);
      }
    }
    function dismiss(event: PointerEvent) {
      if (!profileMenu.current?.contains(event.target as Node)) setProfileOpen(false);
    }
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", dismiss);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerdown", dismiss);
    };
  }, []);

  async function logout() {
    setSigningOut(true);
    try {
      await apiClient.post("/auth/logout");
      window.location.replace("/login");
    } catch (error) {
      notify(errorMessage(error), "error");
      setSigningOut(false);
    }
  }

  function link(item: (typeof workspaceLinks | typeof masterLinks | typeof serviceLinks)[number]) {
    const active = isCurrent(pathname, item.href);
    const Icon = item.icon;
    return <Link key={item.href} href={item.href} prefetch={false} title={collapsed ? item.label : undefined}
      aria-label={item.label} aria-current={active ? "page" : undefined}
      className={`sidebar-link${active ? " sidebar-link-active" : ""}`} onClick={() => setDrawer(false)}>
      <Icon size={18} strokeWidth={1.8} /><span>{item.label}</span>
    </Link>;
  }

  return <div className={`workspace${collapsed ? " workspace-collapsed" : ""}${drawer ? " workspace-drawer" : ""}`}>
    {drawer && <button className="sidebar-backdrop" aria-label="Tutup navigasi" onClick={() => setDrawer(false)} />}
    <aside className="sidebar" aria-label="Navigasi utama">
      <div className="sidebar-brand"><Link href="/" prefetch={false} aria-label="Beranda MCPRO" onClick={() => setDrawer(false)}><Brand /></Link>
        <button className="icon-button mobile-close" aria-label="Tutup navigasi" onClick={() => setDrawer(false)}><X size={20} /></button>
      </div>
      <nav className="sidebar-nav">
        <p className="sidebar-label">Ruang kerja</p>
        {workspaceLinks.filter((item) => canAccess(user, item.section)).map(link)}
        {services.length > 0 && <p className="sidebar-label">Operasional</p>}
        {services.map(link)}
        {canAccess(user, "master") && <>
          <p className="sidebar-label">Administrasi</p>
          <button type="button" className="sidebar-link sidebar-toggle"
            aria-label="Master data" aria-expanded={masterOpen} onClick={() => {
              if (collapsed) {
                setCollapsed(false);
                setMasterOpen(true);
              } else setMasterOpen(!masterOpen);
            }}>
            <ClipboardList size={18} /><span>Master data</span><ChevronDown className="sidebar-chevron" size={15} />
          </button>
          {masterOpen && <div className="sidebar-submenu">{masterLinks.map(link)}</div>}
        </>}
      </nav>
      <div className="sidebar-footer">
        <GuideDownload />
        <Link href="/profile" prefetch={false} onClick={() => setDrawer(false)} className="sidebar-account" aria-label="Profil saya">
          <span className="avatar" aria-hidden="true">{initial(user.name)}</span>
          <span className="account-copy"><strong>{user.name}</strong><small>{roleNames[user.role]}</small></span>
          <ChevronRight className="account-chevron" size={15} />
        </Link>
      </div>
    </aside>
    <div className="workspace-body">
      <header className="topbar">
        <div className="topbar-start">
          <button className="icon-button desktop-toggle" type="button" aria-label={collapsed ? "Lebarkan sidebar" : "Ciutkan sidebar"}
            aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
            {collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
          </button>
          <button className="icon-button mobile-menu" type="button" aria-label="Buka navigasi" aria-expanded={drawer}
            onClick={() => setDrawer(true)}><Menu size={21} /></button>
          <nav className="breadcrumb" aria-label="Posisi halaman">
            <Link href="/" prefetch={false}>Ruang kerja</Link>
            <ChevronRight size={14} aria-hidden="true" />
            <span aria-current="page">{currentLabel}</span>
          </nav>
        </div>
        <div className="topbar-actions">
          {demo && <span className="demo-tag"><i /> Mode demo</span>}
          <NotificationDropdown />
          <div className="topbar-profile" ref={profileMenu}>
            <button className="icon-button profile-trigger" type="button" aria-label="Menu akun" aria-expanded={profileOpen}
              onClick={() => setProfileOpen(!profileOpen)}>
              <span className="avatar" aria-hidden="true">{initial(user.name)}</span><ChevronDown size={13} />
            </button>
            {profileOpen && <div className="account-menu">
              <div className="account-menu-title"><strong>{user.name}</strong><span>{user.email}</span></div>
              <Link prefetch={false} href="/profile" onClick={() => setProfileOpen(false)}><UserRound size={17} /> Profil saya</Link>
              <button type="button" disabled={signingOut} onClick={logout}><LogOut size={17} /> {signingOut ? "Keluar…" : "Keluar"}</button>
            </div>}
          </div>
        </div>
      </header>
      <main className="workspace-main" id="main-content">{children}</main>
    </div>
  </div>;
}
