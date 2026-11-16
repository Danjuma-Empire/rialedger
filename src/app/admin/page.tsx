"use client";

import {
  Activity,
  Building2,
  CircleCheck,
  LoaderCircle,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";
import { useWorkspace } from "../../lib/workspace-context";

interface BusinessRow {
  id: string;
  name: string;
  owner: string;
  industry: string;
  orders: string;
  joined: string;
  status: string;
}

interface AdminMetrics {
  registeredUsers: number;
  activeBusinesses: number;
  transactionsLogged: number;
  systemHealth: string;
}

export default function AdminPage() {
  const { profile } = useWorkspace();

  const [metrics, setMetrics] = useState<AdminMetrics>({
    registeredUsers: 0,
    activeBusinesses: 0,
    transactionsLogged: 0,
    systemHealth: "Checking…",
  });
  const [businesses, setBusinesses] = useState<BusinessRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const isSuperAdmin = profile?.platform_role === "SUPER_ADMIN";

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    const client = getSupabaseBrowserClient();
    if (!client) {
      setLoading(false);
      return;
    }

    try {
      const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:4000";
      const res = await fetch(`${backendUrl}/api/admin/overview`, {
        headers: { "x-platform-role": "SUPER_ADMIN" },
      });

      if (res.ok) {
        const json = await res.json();
        setMetrics(json.metrics);
        setBusinesses(json.businesses || []);
        setLoading(false);
        return;
      }
    } catch {
      // Backend service not reachable directly, query Supabase
    }

    const [{ count: userCount }, { count: wsCount }, { count: orderCount }, { data: wsRows }] =
      await Promise.all([
        client.from("profiles").select("*", { count: "exact", head: true }),
        client.from("workspaces").select("*", { count: "exact", head: true }),
        client.from("sales_orders").select("*", { count: "exact", head: true }),
        client
          .from("workspaces")
          .select("id, business_name, industry_category, is_active, created_at, profiles:owner_id(full_name, email)")
          .order("created_at", { ascending: false })
          .limit(50),
      ]);

    interface RawWs {
      id: string;
      business_name: string;
      industry_category: string;
      is_active: boolean;
      created_at: string;
      profiles?: { full_name?: string; email?: string } | null;
    }

    const rows: BusinessRow[] = ((wsRows || []) as unknown as RawWs[]).map((w) => ({
      id: w.id,
      name: w.business_name,
      owner: w.profiles?.full_name || w.profiles?.email || "Owner",
      industry: (w.industry_category || "").replace("_", " "),
      orders: "—",
      joined: w.created_at ? w.created_at.slice(0, 10) : "—",
      status: w.is_active ? "Active" : "Suspended",
    }));

    setMetrics({
      registeredUsers: userCount || 0,
      activeBusinesses: wsCount || 0,
      transactionsLogged: orderCount || 0,
      systemHealth: "Connected",
    });
    setBusinesses(rows);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (isSuperAdmin) {
      void loadAdminData();
    } else {
      setLoading(false);
    }
  }, [isSuperAdmin, loadAdminData]);

  const filtered = useMemo(() => {
    if (!search.trim()) return businesses;
    const q = search.toLowerCase();
    return businesses.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.owner.toLowerCase().includes(q) ||
        b.industry.toLowerCase().includes(q)
    );
  }, [businesses, search]);

  if (!isSuperAdmin && profile) {
    return (
      <AppShell pageTitle="Restricted" pageKicker="Access Control">
        <div style={{ textAlign: "center", padding: "60px 20px", maxWidth: 500, margin: "0 auto" }}>
          <ShieldAlert size={44} style={{ color: "var(--danger)", margin: "0 auto 16px" }} />
          <h2 style={{ fontFamily: "Georgia, serif", fontSize: 24, marginBottom: 8 }}>
            Super Admin Access Required
          </h2>
          <p style={{ color: "var(--muted)", fontSize: 13, marginBottom: 20, lineHeight: 1.6 }}>
            This platform dashboard is restricted to RIA Ledger operators and founders. Your current profile does not have platform-scale admin privileges.
          </p>
          <Link className="primary-button" href="/">
            Return to your workspace
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      pageTitle="Platform Scale Administration"
      pageKicker="Founder Control Plane"
      actions={
        <div style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--teal)", fontSize: 13, fontWeight: 600 }}>
          <ShieldCheck size={16} /> SUPER_ADMIN
        </div>
      }
    >
      <section className="metric-grid">
        <article className="metric-card">
          <div className="metric-heading">
            <span>Registered users</span>
            <span className="metric-icon teal"><Users size={17} /></span>
          </div>
          <strong>{metrics.registeredUsers}</strong>
          <div className="metric-note">
            <span>Profiles initialized in Supabase</span>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-heading">
            <span>Active businesses</span>
            <span className="metric-icon blue"><Building2 size={17} /></span>
          </div>
          <strong>{metrics.activeBusinesses}</strong>
          <div className="metric-note">
            <span>Tenants with isolated ledgers</span>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-heading">
            <span>Transactions logged</span>
            <span className="metric-icon ochre"><Activity size={17} /></span>
          </div>
          <strong>{metrics.transactionsLogged}</strong>
          <div className="metric-note">
            <span>Auditable sales orders platform-wide</span>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-heading">
            <span>Database status</span>
            <span className="metric-icon rose"><CircleCheck size={17} /></span>
          </div>
          <strong style={{ color: "var(--teal)" }}>{metrics.systemHealth}</strong>
          <div className="metric-note">
            <span>PostgreSQL session pooler healthy</span>
          </div>
        </article>
      </section>

      <section className="panel" style={{ padding: 0 }}>
        <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--line)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Business Adoption Directory</h3>
            <p style={{ color: "var(--muted)", fontSize: 12 }}>Platform-wide tenants (customer contacts remain private)</p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid var(--line)", borderRadius: 6, padding: "0 10px", background: "#fff", width: 300 }}>
            <Search size={15} style={{ color: "var(--muted)" }} />
            <input
              style={{ border: 0, padding: "8px 0", outline: 0, fontSize: 13, width: "100%" }}
              placeholder="Search business or owner…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <div className="empty-panel compact">
            <LoaderCircle size={20} className="spin" />
            <span>Loading platform directory…</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-panel compact">
            <Building2 size={24} style={{ color: "var(--teal)" }} />
            <strong>No businesses found</strong>
            <span>Workspaces will appear here after onboarding.</span>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="app-table">
              <thead>
                <tr>
                  <th>Business name</th>
                  <th>Owner</th>
                  <th>Industry</th>
                  <th>Date joined</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <strong style={{ fontSize: 14 }}>{b.name}</strong>
                    </td>
                    <td>{b.owner}</td>
                    <td>{b.industry}</td>
                    <td>{b.joined}</td>
                    <td>
                      <span className="stock-badge healthy">{b.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AppShell>
  );
}
