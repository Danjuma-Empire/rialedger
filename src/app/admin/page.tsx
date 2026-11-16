"use client";

import {
  Activity,
  ArrowLeft,
  Building2,
  CircleCheck,
  LoaderCircle,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";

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
  const [metrics, setMetrics] = useState<AdminMetrics>({
    registeredUsers: 0,
    activeBusinesses: 0,
    transactionsLogged: 0,
    systemHealth: "Checking…",
  });
  const [businesses, setBusinesses] = useState<BusinessRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [isSuperAdmin, setIsSuperAdmin] = useState<boolean | null>(null);
  const [error, setError] = useState("");

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    const client = getSupabaseBrowserClient();
    if (!client) {
      setError("Supabase is not configured.");
      setLoading(false);
      return;
    }

    const {
      data: { user },
    } = await client.auth.getUser();

    if (!user) {
      setError("Please sign in with a super admin account.");
      setLoading(false);
      return;
    }

    // Check platform role
    const { data: profile } = await client
      .from("profiles")
      .select("platform_role")
      .eq("id", user.id)
      .single();

    const role = profile?.platform_role;
    if (role !== "SUPER_ADMIN") {
      setIsSuperAdmin(false);
      setLoading(false);
      return;
    }

    setIsSuperAdmin(true);

    try {
      const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:4000";
      const res = await fetch(`${backendUrl}/api/admin/overview`, {
        headers: { "x-platform-role": "SUPER_ADMIN" },
      });

      if (res.ok) {
        const json = await res.json();
        setMetrics(json.metrics);
        setBusinesses(json.businesses ?? []);
        setLoading(false);
        return;
      }
    } catch {
      // Backend service not running locally; query Supabase directly
    }

    // Fallback direct Supabase queries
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

    const rows: BusinessRow[] = ((wsRows ?? []) as unknown as RawWs[]).map((w) => ({
      id: w.id,
      name: w.business_name,
      owner: w.profiles?.full_name ?? w.profiles?.email ?? "Owner",
      industry: w.industry_category.replace("_", " "),
      orders: "—",
      joined: w.created_at ? w.created_at.slice(0, 10) : "—",
      status: w.is_active ? "Active" : "Suspended",
    }));

    setMetrics({
      registeredUsers: userCount ?? 0,
      activeBusinesses: wsCount ?? 0,
      transactionsLogged: orderCount ?? 0,
      systemHealth: "Connected",
    });
    setBusinesses(rows);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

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

  if (isSuperAdmin === false) {
    return (
      <main className="admin-page">
        <header className="admin-header">
          <Link className="back-link" href="/">
            <ArrowLeft size={16} /> Back to workspace
          </Link>
          <div className="admin-identity">
            <ShieldAlert size={16} /> Access restricted
          </div>
        </header>
        <section className="admin-content" style={{ textAlign: "center", paddingTop: 80 }}>
          <ShieldAlert size={48} style={{ color: "#a55e46", margin: "0 auto 16px" }} />
          <h1 style={{ fontFamily: "Georgia, serif", fontSize: 28, marginBottom: 10 }}>
            Super Admin Access Required
          </h1>
          <p style={{ color: "var(--muted)", maxWidth: 480, margin: "0 auto 24px", fontSize: 13, lineHeight: 1.6 }}>
            This platform dashboard is restricted to RIA Ledger operators and system founders. Your current profile does not have platform-scale admin privileges.
          </p>
          <Link className="primary-button" href="/" style={{ textDecoration: "none", display: "inline-flex" }}>
            Return to your workspace
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="admin-page">
      <header className="admin-header">
        <Link className="back-link" href="/">
          <ArrowLeft size={16} /> Back to workspace
        </Link>
        <div className="admin-identity">
          <ShieldCheck size={16} /> Founder control plane
        </div>
      </header>
      <section className="admin-content">
        <div className="admin-title">
          <div>
            <span className="section-kicker">Platform administration</span>
            <h1>RIA Ledger at platform scale</h1>
            <p>
              Monitor adoption, workspace activity, and system health without exposing private customer records.
            </p>
          </div>
          <span className="admin-role">SUPER_ADMIN</span>
        </div>

        {error && (
          <p className="login-error" role="alert" style={{ marginBottom: 20 }}>
            {error}
          </p>
        )}

        <div className="admin-metrics">
          <div>
            <Users size={18} />
            <span>
              Registered users
              <strong>{metrics.registeredUsers}</strong>
              <small>Profiles in Supabase</small>
            </span>
          </div>
          <div>
            <Building2 size={18} />
            <span>
              Active businesses
              <strong>{metrics.activeBusinesses}</strong>
              <small>Workspaces initialized</small>
            </span>
          </div>
          <div>
            <Activity size={18} />
            <span>
              Transactions logged
              <strong>{metrics.transactionsLogged}</strong>
              <small>Auditable sales orders</small>
            </span>
          </div>
          <div>
            <CircleCheck size={18} />
            <span>
              System health
              <strong>{metrics.systemHealth}</strong>
              <small>Live service check</small>
            </span>
          </div>
        </div>

        <section className="admin-panel">
          <div className="admin-panel-heading">
            <div>
              <h2>All businesses</h2>
              <p>Platform adoption directory, not customer data</p>
            </div>
            <div className="admin-search">
              <Search size={15} />
              <input
                placeholder="Search business, owner, or industry"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          {loading ? (
            <div className="empty-panel">
              <LoaderCircle size={22} className="spin" />
              <strong>Loading platform adoption data…</strong>
            </div>
          ) : filtered.length === 0 ? (
            <div className="empty-panel">
              <Building2 size={22} />
              <strong>{search ? "No matching businesses" : "No businesses yet"}</strong>
              <span>
                {search
                  ? "Try adjusting your search query."
                  : "New workspaces will appear here after owners complete onboarding."}
              </span>
            </div>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Business</th>
                    <th>Owner</th>
                    <th>Industry</th>
                    <th>Orders</th>
                    <th>Date joined</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((business) => (
                    <tr key={business.id}>
                      <td>
                        <strong>{business.name}</strong>
                      </td>
                      <td>{business.owner}</td>
                      <td>{business.industry}</td>
                      <td>{business.orders}</td>
                      <td>{business.joined}</td>
                      <td>
                        <span className="admin-status">
                          <i />
                          {business.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="admin-privacy">
          <ShieldCheck size={16} />
          <span>
            <strong>Privacy guardrail</strong> Customer lists, customer contacts, and business-level financial details remain hidden from this console unless support access is explicitly granted.
          </span>
        </div>
      </section>
    </main>
  );
}
