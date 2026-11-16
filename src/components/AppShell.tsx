"use client";

import {
  BarChart3,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  ReceiptText,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  Users,
  WalletCards,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import React, { useEffect, useState } from "react";
import { useWorkspace } from "../lib/workspace-context";

const navItems = [
  { label: "Overview", icon: LayoutDashboard, href: "/" },
  { label: "Inventory", icon: Package, href: "/inventory" },
  { label: "Sales & orders", icon: ReceiptText, href: "/sales" },
  { label: "Sourcing & stock in", icon: ShoppingBag, href: "/procurement" },
  { label: "Cashbook", icon: WalletCards, href: "/cashbook" },
  { label: "Customers", icon: Users, href: "/customers" },
  { label: "Reports", icon: BarChart3, href: "/reports" },
];

export function AppShell({
  children,
  pageTitle,
  pageKicker = "Workspace console",
  actions,
}: {
  children: React.ReactNode;
  pageTitle?: string;
  pageKicker?: string;
  actions?: React.ReactNode;
}) {
  const pathname = usePathname();
  const { workspace, workspaces, workspaceId, profile, switchWorkspace, signOut } = useWorkspace();

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [showWorkspaceMenu, setShowWorkspaceMenu] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("ria-sidebar-collapsed");
      if (saved === "true") setIsCollapsed(true);
    }
  }, []);

  function toggleSidebar() {
    setIsCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        localStorage.setItem("ria-sidebar-collapsed", String(next));
      }
      return next;
    });
  }

  const avatarInitials =
    profile?.full_name
      ?.split(" ")
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() ||
    workspace?.business_name?.[0]?.toUpperCase() ||
    "R";

  return (
    <div className={`app-shell-root ${isCollapsed ? "sidebar-collapsed" : ""}`}>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="mobile-backdrop"
          onClick={() => setIsMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Persistent Sidebar */}
      <aside className={`sidebar-shell ${isCollapsed ? "collapsed" : ""} ${isMobileOpen ? "mobile-open" : ""}`}>
        {/* Header / Brand */}
        <div className="sidebar-header">
          <div className="brand-lockup">
            <div className="brand-mark">R</div>
            {!isCollapsed && (
              <div className="brand-text">
                <strong>RIA Ledger</strong>
                <span>Business intelligence</span>
              </div>
            )}
          </div>
          <button
            type="button"
            className="collapse-toggle-btn"
            onClick={toggleSidebar}
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>

        {/* Workspace Switcher */}
        {!isCollapsed && (
          <div className="workspace-switcher-box">
            <span className="eyebrow">Active business</span>
            <div className="workspace-selector-relative">
              <button
                type="button"
                className="workspace-active-btn"
                onClick={() => setShowWorkspaceMenu((v) => !v)}
              >
                <div className="ws-btn-content">
                  <b>{workspace?.business_name?.[0] || "W"}</b>
                  <span>{workspace?.business_name || "Select business"}</span>
                </div>
                <ChevronDown size={14} className={showWorkspaceMenu ? "rotate-180" : ""} />
              </button>

              {showWorkspaceMenu && (
                <div className="workspace-dropdown-menu">
                  <div className="ws-menu-title">Switch business</div>
                  {workspaces.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      className={`ws-dropdown-item ${w.id === workspaceId ? "active" : ""}`}
                      onClick={() => {
                        switchWorkspace(w.id);
                        setShowWorkspaceMenu(false);
                      }}
                    >
                      <b>{w.business_name[0]}</b>
                      <div>
                        <strong>{w.business_name}</strong>
                        <small>{w.currency_code} · {w.role}</small>
                      </div>
                    </button>
                  ))}
                  <div className="ws-menu-divider" />
                  <Link
                    href="/onboarding"
                    className="ws-dropdown-item new-ws"
                    onClick={() => setShowWorkspaceMenu(false)}
                  >
                    <Plus size={14} />
                    <span>Create new workspace</span>
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Primary Navigation */}
        <nav className="sidebar-nav" aria-label="Primary navigation">
          {!isCollapsed && <span className="eyebrow nav-category">Workspace</span>}
          {navItems.map(({ label, icon: Icon, href }) => {
            const isActive =
              href === "/"
                ? pathname === "/" || pathname?.includes("/overview")
                : pathname?.startsWith(href);

            return (
              <Link
                key={label}
                href={href}
                className={`sidebar-nav-link ${isActive ? "active" : ""}`}
                title={isCollapsed ? label : undefined}
                onClick={() => setIsMobileOpen(false)}
              >
                <Icon size={18} className="nav-icon" />
                {!isCollapsed && <span className="nav-label">{label}</span>}
              </Link>
            );
          })}

          {profile?.platform_role === "SUPER_ADMIN" && (
            <>
              {!isCollapsed && <div className="nav-divider" />}
              <Link
                href="/admin"
                className={`sidebar-nav-link ${pathname === "/admin" ? "active" : ""}`}
                title={isCollapsed ? "Platform Admin" : undefined}
                onClick={() => setIsMobileOpen(false)}
              >
                <ShieldCheck size={18} className="nav-icon" />
                {!isCollapsed && <span className="nav-label">Platform Admin</span>}
              </Link>
            </>
          )}
        </nav>

        {/* Sidebar Footer */}
        <div className="sidebar-footer">
          {!isCollapsed && (
            <Link href="/onboarding" className="settings-link">
              <Settings2 size={16} />
              <span>Workspace settings</span>
            </Link>
          )}

          <div className={`user-chip ${isCollapsed ? "collapsed-chip" : ""}`}>
            <div className="avatar">{avatarInitials}</div>
            {!isCollapsed && (
              <div className="user-details">
                <strong>{profile?.full_name || "Business Owner"}</strong>
                <span>{profile?.email || ""}</span>
              </div>
            )}
            <button
              type="button"
              className="signout-button"
              onClick={signOut}
              title="Sign out of RIA Ledger"
              aria-label="Sign out"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <section className="app-main-area">
        <header className="app-topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-trigger"
              onClick={() => setIsMobileOpen((v) => !v)}
              aria-label="Toggle navigation menu"
            >
              {isMobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div>
              {pageKicker && <span className="topbar-kicker">{pageKicker}</span>}
              <h1 className="topbar-title">{pageTitle || "Overview"}</h1>
            </div>
          </div>

          <div className="topbar-right">
            {actions || (
              <>
                <Link className="outline-button" href="/reports">
                  <BarChart3 size={15} /> Reports
                </Link>
                <Link className="primary-button" href="/sales">
                  <Plus size={16} /> Record sale
                </Link>
              </>
            )}
          </div>
        </header>

        <div className="app-content-body">{children}</div>
      </section>
    </div>
  );
}
