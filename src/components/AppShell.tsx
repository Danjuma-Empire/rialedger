"use client";

import {
  BarChart3,
  ChevronDown,
  Landmark,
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
  { label: "Investors", icon: Landmark, href: "/investors" },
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
  const { workspace, workspaces, workspaceId, user, profile, switchWorkspace, signOut } = useWorkspace();
  const [localAvatar, setLocalAvatar] = useState("");

  useEffect(() => {
    if (!user?.id || typeof window === "undefined") return;
    const syncAvatar = () => {
      setLocalAvatar(localStorage.getItem(`ria-avatar-${user.id}`) || "");
    };
    syncAvatar();
    window.addEventListener("ria-avatar-updated", syncAvatar);
    return () => window.removeEventListener("ria-avatar-updated", syncAvatar);
  }, [user?.id]);

  const avatarUrl =
    localAvatar ||
    (typeof user?.user_metadata?.avatar_url === "string" ? user.user_metadata.avatar_url : "");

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
    <div
      className={`app-shell app-shell-root ${isCollapsed ? "sidebar-collapsed" : ""}`}
      style={{
        display: "flex",
        flexDirection: "row",
        minHeight: "100vh",
        background: "var(--canvas, #f7f5ef)",
        position: "relative",
      }}
    >
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="mobile-backdrop"
          onClick={() => setIsMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Persistent & Collapsible Sidebar */}
      <aside
        className={`sidebar sidebar-shell ${isCollapsed ? "collapsed" : ""} ${isMobileOpen ? "mobile-open" : ""}`}
        style={{
          width: isCollapsed ? 72 : 254,
          flex: isCollapsed ? "0 0 72px" : "0 0 254px",
          background: "#17211f",
          color: "#eef4ed",
          display: "flex",
          flexDirection: "column",
          position: "sticky",
          top: 0,
          height: "100vh",
          overflowY: "auto",
          overflowX: "hidden",
          transition: "width 0.25s cubic-bezier(0.4, 0, 0.2, 1), flex 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
          zIndex: 40,
          borderRight: "1px solid #283733",
          padding: 0,
        }}
      >
        {/* Header / Brand */}
        <div
          className="sidebar-header"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: isCollapsed ? "center" : "space-between",
            padding: isCollapsed ? "16px 0 14px" : "16px 14px 14px",
            borderBottom: "1px solid #283733",
            margin: "0 0 10px",
          }}
        >
          <div className="brand-lockup" style={{ display: "flex", alignItems: "center", gap: 11 }}>
            <div
              className="brand-mark"
              style={{
                width: 36,
                height: 36,
                display: "grid",
                placeItems: "center",
                background: "#1e302c",
                border: "1px solid #6cc4b8",
                color: "#b7eee5",
                fontFamily: "Georgia, serif",
                fontSize: 20,
                fontWeight: 700,
                borderRadius: 6,
                flexShrink: 0,
              }}
            >
              R
            </div>
            {!isCollapsed && (
              <div className="brand-text">
                <strong style={{ display: "block", fontSize: 15, fontWeight: 600, color: "#eef4ed", letterSpacing: "0.01em" }}>
                  RIA Ledger
                </strong>
                <span style={{ display: "block", color: "#8d9d97", fontSize: 11, marginTop: 1 }}>
                  Business intelligence
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            className="collapse-toggle-btn"
            onClick={toggleSidebar}
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            style={{
              background: "transparent",
              border: 0,
              color: "#8d9d97",
              cursor: "pointer",
              padding: 6,
              borderRadius: 6,
              display: isCollapsed ? "none" : "grid",
              placeItems: "center",
            }}
          >
            <PanelLeftClose size={18} />
          </button>
        </div>

        {/* Expand button when collapsed */}
        {isCollapsed && (
          <button
            type="button"
            className="collapse-toggle-btn"
            onClick={toggleSidebar}
            title="Expand sidebar"
            aria-label="Expand sidebar"
            style={{
              background: "transparent",
              border: 0,
              color: "#8d9d97",
              cursor: "pointer",
              padding: "6px 0 12px",
              display: "grid",
              placeItems: "center",
            }}
          >
            <PanelLeftOpen size={18} />
          </button>
        )}

        {/* Workspace Switcher */}
        {!isCollapsed && (
          <div
            className="workspace-switcher-box"
            style={{ padding: "0 12px 14px", borderBottom: "1px solid #283733", marginBottom: 12 }}
          >
            <span className="eyebrow" style={{ color: "#8d9d97", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Active business
            </span>
            <div className="workspace-selector-relative" style={{ position: "relative", marginTop: 6 }}>
              <button
                type="button"
                className="workspace-active-btn"
                onClick={() => setShowWorkspaceMenu((v) => !v)}
                style={{
                  width: "100%",
                  background: "#20312d",
                  border: "1px solid #2f453f",
                  borderRadius: 6,
                  color: "#f6f7f2",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "8px 10px",
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                  <b
                    style={{
                      display: "grid",
                      placeItems: "center",
                      width: 24,
                      height: 24,
                      background: "var(--gold, #d5a142)",
                      color: "#17211f",
                      fontSize: 11,
                      fontWeight: 700,
                      borderRadius: 4,
                      flexShrink: 0,
                    }}
                  >
                    {workspace?.business_name?.[0] || "W"}
                  </b>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 500 }}>
                    {workspace?.business_name || "Select business"}
                  </span>
                </div>
                <ChevronDown size={14} />
              </button>

              {showWorkspaceMenu && (
                <div
                  className="workspace-dropdown-menu"
                  style={{
                    position: "absolute",
                    top: "calc(100% + 4px)",
                    left: 0,
                    right: 0,
                    background: "#1b2825",
                    border: "1px solid #364e47",
                    borderRadius: 6,
                    boxShadow: "0 10px 25px rgba(0,0,0,0.5)",
                    padding: 6,
                    zIndex: 100,
                    display: "flex",
                    flexDirection: "column",
                    gap: 2,
                  }}
                >
                  <div style={{ fontSize: 10, color: "#8d9d97", textTransform: "uppercase", letterSpacing: "0.08em", padding: "6px 8px 4px", fontWeight: 600 }}>
                    Switch business
                  </div>
                  {workspaces.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 9,
                        padding: 8,
                        borderRadius: 4,
                        background: w.id === workspaceId ? "#244440" : "transparent",
                        border: 0,
                        borderLeft: w.id === workspaceId ? "2px solid #6cc4b8" : "none",
                        color: "#eef4ed",
                        textAlign: "left",
                        width: "100%",
                        fontSize: 13,
                        cursor: "pointer",
                      }}
                      onClick={() => {
                        switchWorkspace(w.id);
                        setShowWorkspaceMenu(false);
                      }}
                    >
                      <b style={{ width: 22, height: 22, display: "grid", placeItems: "center", background: "#d5a142", color: "#17211f", borderRadius: 4, fontSize: 10, flexShrink: 0 }}>
                        {w.business_name[0]}
                      </b>
                      <div>
                        <strong style={{ display: "block", fontSize: 13, lineHeight: 1.2 }}>{w.business_name}</strong>
                        <small style={{ display: "block", color: "#8d9d97", fontSize: 10, marginTop: 2 }}>{w.currency_code} · {w.role}</small>
                      </div>
                    </button>
                  ))}
                  <div style={{ height: 1, background: "#283733", margin: "4px 0" }} />
                  <Link
                    href="/onboarding"
                    style={{ color: "#6cc4b8", fontSize: 12, textDecoration: "none", padding: "8px 10px", display: "flex", alignItems: "center", gap: 6 }}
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
        <nav
          className="sidebar-nav primary-nav"
          aria-label="Primary navigation"
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 3,
            flex: 1,
            padding: isCollapsed ? "0 8px" : "0 10px",
          }}
        >
          {!isCollapsed && (
            <span
              className="eyebrow"
              style={{ padding: "4px 10px 8px", color: "#8d9d97", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}
            >
              Workspace
            </span>
          )}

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
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  color: isActive ? "#ffffff" : "#a4b3ad",
                  background: isActive ? "#244440" : "transparent",
                  borderLeft: isActive ? "3px solid #6cc4b8" : "3px solid transparent",
                  textDecoration: "none",
                  padding: isCollapsed ? "11px 0" : "10px 12px",
                  justifyContent: isCollapsed ? "center" : "flex-start",
                  fontSize: 13.5,
                  fontWeight: isActive ? 600 : 400,
                  borderRadius: 6,
                  transition: "background 0.15s, color 0.15s",
                }}
              >
                <Icon size={18} style={{ flexShrink: 0 }} />
                {!isCollapsed && (
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {label}
                  </span>
                )}
              </Link>
            );
          })}

          {profile?.platform_role === "SUPER_ADMIN" && (
            <>
              <div style={{ height: 1, background: "#283733", margin: "8px 10px" }} />
              <Link
                href="/admin"
                className={`sidebar-nav-link ${pathname === "/admin" ? "active" : ""}`}
                title={isCollapsed ? "Platform Admin" : undefined}
                onClick={() => setIsMobileOpen(false)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  color: pathname === "/admin" ? "#ffffff" : "#a4b3ad",
                  background: pathname === "/admin" ? "#244440" : "transparent",
                  borderLeft: pathname === "/admin" ? "3px solid #6cc4b8" : "3px solid transparent",
                  textDecoration: "none",
                  padding: isCollapsed ? "11px 0" : "10px 12px",
                  justifyContent: isCollapsed ? "center" : "flex-start",
                  fontSize: 13.5,
                  borderRadius: 6,
                }}
              >
                <ShieldCheck size={18} style={{ flexShrink: 0 }} />
                {!isCollapsed && <span>Platform Admin</span>}
              </Link>
            </>
          )}
        </nav>

        {/* Sidebar Footer */}
        <div
          className="sidebar-footer"
          style={{
            marginTop: "auto",
            display: "flex",
            flexDirection: "column",
            gap: 10,
            padding: isCollapsed ? "12px 6px" : "14px 12px",
            borderTop: "1px solid #283733",
          }}
        >
          {!isCollapsed && (
            <Link
              href="/settings"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                color: pathname === "/settings" ? "#edf2eb" : "#8d9d97",
                background: pathname === "/settings" ? "#244440" : "transparent",
                borderRadius: 6,
                textDecoration: "none",
                fontSize: 13,
                padding: "7px 8px",
              }}
            >
              <Settings2 size={16} />
              <span>Workspace settings</span>
            </Link>
          )}

          <div
            className="user-chip"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: isCollapsed ? "6px 0" : "8px 10px",
              background: isCollapsed ? "transparent" : "#1e2c29",
              borderRadius: 6,
              color: "#edf2eb",
              justifyContent: isCollapsed ? "center" : "flex-start",
            }}
          >
            <div
              className="avatar"
              style={{
                width: 32,
                height: 32,
                display: "grid",
                placeItems: "center",
                borderRadius: "50%",
                background: "var(--gold, #d5a142)",
                color: "#17211f",
                fontSize: 12,
                fontWeight: 700,
                flexShrink: 0,
                overflow: "hidden",
              }}
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={profile?.full_name || "Profile"}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                avatarInitials
              )}
            </div>

            {!isCollapsed && (
              <div style={{ minWidth: 0, flex: 1 }}>
                <strong style={{ display: "block", fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {profile?.full_name || workspace?.business_name || "Business Owner"}
                </strong>
                <span style={{ display: "block", color: "#8d9d97", fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {profile?.email || ""}
                </span>
              </div>
            )}

            <button
              type="button"
              className="signout-button"
              onClick={signOut}
              title="Sign out of RIA Ledger"
              aria-label="Sign out"
              style={{
                background: "transparent",
                border: 0,
                color: "#8d9d97",
                cursor: "pointer",
                padding: 6,
                borderRadius: 4,
                display: isCollapsed ? "none" : "grid",
                placeItems: "center",
                marginLeft: "auto",
              }}
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <section
        className="content-area app-main-area"
        style={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <header
          className="topbar app-topbar"
          style={{
            minHeight: 70,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "14px 36px",
            borderBottom: "1px solid var(--line, #dedad0)",
            background: "rgba(255, 254, 250, 0.95)",
            backdropFilter: "blur(8px)",
            position: "sticky",
            top: 0,
            zIndex: 30,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <button
              type="button"
              className="mobile-menu-trigger"
              onClick={() => setIsMobileOpen((v) => !v)}
              aria-label="Toggle navigation menu"
            >
              {isMobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div>
              {pageKicker && (
                <span style={{ display: "block", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--teal)", fontWeight: 700 }}>
                  {pageKicker}
                </span>
              )}
              <h1 style={{ fontFamily: "Georgia, serif", fontSize: 24, fontWeight: 400, color: "var(--ink)", lineHeight: 1.2 }}>
                {pageTitle || "Overview"}
              </h1>
            </div>
          </div>

          <div className="topbar-right" style={{ display: "flex", alignItems: "center", gap: 10 }}>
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

        <div
          className="content-scroll app-content-body"
          style={{
            flex: 1,
            padding: "32px 36px 64px",
            maxWidth: 1440,
            width: "100%",
            margin: "0 auto",
          }}
        >
          {children}
        </div>
      </section>
    </div>
  );
}
