"use client";

import {
  ArrowUpRight,
  BarChart3,
  ChevronDown,
  CircleDollarSign,
  FileDown,
  LayoutDashboard,
  LogOut,
  Package,
  Plus,
  ReceiptText,
  Settings2,
  ShoppingBag,
  Users,
  WalletCards,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getSupabaseBrowserClient } from "../../../../lib/supabase-browser";

// ── types ──────────────────────────────────────────────────────────────────
interface PnlRow {
  gross_sales: number;
  discounts: number;
  net_revenue: number;
  cogs: number;
  gross_profit: number;
  opex: number;
  net_profit: number;
  units_sold: number;
  gross_margin_percent: number;
}

interface InventoryValRow {
  category: string;
  units: number;
  inventory_value: number;
  estimated_margin_percent: number;
}

interface RecentOrder {
  id: string;
  order_code: string;
  sale_date: string;
  net_total: number;
  payment_status: string;
}

interface CashbookEntry {
  id: string;
  entry_date: string;
  entry_type: string;
  category: string;
  amount: number;
}

interface Profile {
  full_name: string;
  email: string;
}

interface Workspace {
  id: string;
  business_name: string;
  currency_code: string;
}

// ── helpers ────────────────────────────────────────────────────────────────
const kobo = (val: number, currency = "NGN") =>
  `${currency} ${(val / 100).toLocaleString("en-NG", { minimumFractionDigits: 0 })}`;

function todayMinus(days: number) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

const navItems = [
  { label: "Overview", icon: LayoutDashboard, segment: "overview" },
  { label: "Inventory", icon: Package, href: "/inventory" },
  { label: "Procurement", icon: ShoppingBag, href: "/procurement" },
  { label: "Sales & orders", icon: ReceiptText, href: "/sales" },
  { label: "Customers", icon: Users, href: "/customers" },
  { label: "Cashbook", icon: WalletCards, href: "/cashbook" },
  { label: "Reports", icon: BarChart3, href: "/reports" },
];

function MetricCard({
  label,
  value,
  note,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string;
  note: string;
  icon: typeof CircleDollarSign;
  accent: string;
}) {
  return (
    <article className="metric-card">
      <div className="metric-heading">
        <span>{label}</span>
        <span className={`metric-icon ${accent}`}>
          <Icon size={17} strokeWidth={2} />
        </span>
      </div>
      <strong>{value}</strong>
      <div className="metric-note">
        <ArrowUpRight size={14} />
        <span>{note}</span>
      </div>
    </article>
  );
}

// ── component ──────────────────────────────────────────────────────────────
export default function DashboardOverviewContent() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const router = useRouter();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [pnl, setPnl] = useState<PnlRow | null>(null);
  const [inventory, setInventory] = useState<InventoryValRow[]>([]);
  const [recentOrders, setRecentOrders] = useState<RecentOrder[]>([]);
  const [recentCash, setRecentCash] = useState<CashbookEntry[]>([]);
  const [cashPosition, setCashPosition] = useState(0);
  const [inventoryTotal, setInventoryTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [greeting, setGreeting] = useState("Good morning");

  useEffect(() => {
    const h = new Date().getHours();
    if (h < 12) setGreeting("Good morning");
    else if (h < 17) setGreeting("Good afternoon");
    else setGreeting("Good evening");
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    const client = getSupabaseBrowserClient();
    if (!client) { setError("Supabase not configured."); setLoading(false); return; }

    const from = todayMinus(30);
    const to = new Date().toISOString().slice(0, 10);

    const [
      { data: userData },
      { data: wsData },
      { data: pnlData },
      { data: invData },
      { data: ordersData },
      { data: cashData },
      { data: cashSumData },
    ] = await Promise.all([
      client.auth.getUser(),
      client.from("workspaces").select("id, business_name, currency_code").eq("id", workspaceId).single(),
      client.rpc("get_workspace_pnl", { target_workspace: workspaceId, period_start: from, period_end: to }),
      client.rpc("get_workspace_inventory_valuation", { target_workspace: workspaceId }),
      client.from("sales_orders").select("id, order_code, sale_date, net_total, payment_status").eq("workspace_id", workspaceId).eq("is_voided", false).order("sale_date", { ascending: false }).limit(5),
      client.from("cashbook_entries").select("id, entry_date, entry_type, category, amount").eq("workspace_id", workspaceId).eq("is_voided", false).order("entry_date", { ascending: false }).limit(5),
      client.from("cashbook_entries").select("amount, entry_type").eq("workspace_id", workspaceId).eq("is_voided", false),
    ]);

    if (userData.user) {
      const { data: prof } = await client.from("profiles").select("full_name, email").eq("id", userData.user.id).single();
      if (prof) setProfile(prof as Profile);
    }

    if (wsData) setWorkspace(wsData as Workspace);
    if (pnlData && pnlData.length > 0) setPnl(pnlData[0] as PnlRow);
    if (invData) {
      setInventory(invData as InventoryValRow[]);
      const total = (invData as InventoryValRow[]).reduce((s, r) => s + r.inventory_value, 0);
      setInventoryTotal(total);
    }
    if (ordersData) setRecentOrders(ordersData as RecentOrder[]);
    if (cashData) setRecentCash(cashData as CashbookEntry[]);
    if (cashSumData) {
      const pos = (cashSumData as { amount: number; entry_type: string }[]).reduce((sum, e) => {
        if (e.entry_type === "CAPITAL_IN" || e.entry_type === "OTHER_INCOME") return sum + e.amount;
        if (e.entry_type === "OPEX" || e.entry_type === "OWNER_DRAWING") return sum - e.amount;
        return sum;
      }, 0);
      setCashPosition(pos);
    }
    if (!wsData) setError("Workspace not found or you don't have access.");
    setLoading(false);
  }, [workspaceId]);

  useEffect(() => { void load(); }, [load]);

  async function handleSignOut() {
    const client = getSupabaseBrowserClient();
    if (client) await client.auth.signOut();
    document.cookie = "ria-active-workspace=; path=/; max-age=0";
    localStorage.removeItem("ria-ledger-active-workspace");
    router.push("/login");
  }

  const currency = workspace?.currency_code ?? "NGN";
  const firstName = profile?.full_name?.split(" ")[0] ?? "there";
  const avatarInitials = profile?.full_name?.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase() ?? "--";

  return (
    <main className="app-shell">
      {/* ── Sidebar ── */}
      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-mark">R</div>
          <div>
            <strong>RIA Ledger</strong>
            <span>Business intelligence</span>
          </div>
        </div>

        <div className="workspace-switcher">
          <span className="eyebrow">Active workspace</span>
          <button type="button">
            <span>
              <b>{workspace?.business_name?.[0] ?? "--"}</b>
              {workspace?.business_name ?? "Loading…"}
            </span>
            <ChevronDown size={16} />
          </button>
        </div>

        <nav className="primary-nav" aria-label="Primary navigation">
          <span className="eyebrow">Workspace</span>
          {navItems.map(({ label, icon: Icon, href, segment }) => {
            const isActive = segment === "overview" || (href ? false : false);
            const dest = href ?? `/dashboard/${workspaceId}/overview`;
            return (
              <Link className={isActive ? "active" : ""} href={dest} key={label}>
                <Icon size={17} strokeWidth={isActive ? 2.3 : 1.8} />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <Link href="/onboarding">
            <Settings2 size={17} /> Workspace settings
          </Link>
          <div className="user-chip">
            <div className="avatar">{avatarInitials}</div>
            <div>
              <strong>{profile?.full_name ?? "Loading…"}</strong>
              <span>{profile?.email ?? ""}</span>
            </div>
            <button
              type="button"
              aria-label="Sign out"
              onClick={handleSignOut}
              style={{ background: "none", border: 0, color: "#8d9d97", cursor: "pointer", marginLeft: "auto", padding: 4 }}
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>

      {/* ── Main content ── */}
      <section className="content-area">
        <header className="topbar">
          <div>
            <span className="eyebrow">Workspace overview</span>
            <h1>{greeting}{profile ? `, ${firstName}` : ""}</h1>
          </div>
          <div className="top-actions">
            <Link className="outline-button" href="/reports">
              <FileDown size={16} /> Investor pack
            </Link>
            <Link className="primary-button" href="/sales">
              <Plus size={17} /> Record sale
            </Link>
          </div>
        </header>

        <div className="content-scroll">
          {loading && (
            <div className="empty-panel" style={{ minHeight: 320 }}>
              <BarChart3 size={22} className="spin" />
              <strong>Loading workspace data…</strong>
            </div>
          )}

          {!loading && error && (
            <p className="login-error" role="alert">{error}</p>
          )}

          {!loading && !error && (
            <>
              <div className="page-intro">
                <div>
                  <p className="section-kicker">Executive overview</p>
                  <h2>Your business at a glance</h2>
                  <p className="muted-copy">Last 30 days • {workspace?.business_name}</p>
                </div>
                <div className="period-control">
                  <span>Reporting period</span>
                  <button type="button">Last 30 days <ChevronDown size={15} /></button>
                </div>
              </div>

              {/* KPI cards */}
              <section className="metric-grid" aria-label="Business KPIs">
                <MetricCard
                  label="Liquid cash"
                  value={kobo(cashPosition, currency)}
                  note={cashPosition > 0 ? "From cashbook entries" : "No cashbook entries yet"}
                  icon={CircleDollarSign}
                  accent="teal"
                />
                <MetricCard
                  label="Unsold inventory"
                  value={kobo(inventoryTotal, currency)}
                  note={inventoryTotal > 0 ? "At weighted average cost" : "No stock recorded yet"}
                  icon={Package}
                  accent="ochre"
                />
                <MetricCard
                  label="True net profit"
                  value={kobo(pnl?.net_profit ?? 0, currency)}
                  note={pnl?.units_sold ? `${pnl.units_sold} units sold` : "No sales recorded yet"}
                  icon={BarChart3}
                  accent="blue"
                />
                <MetricCard
                  label="Discount leakage"
                  value={kobo(pnl?.discounts ?? 0, currency)}
                  note={pnl?.discounts ? "Given away this period" : "No discounts recorded yet"}
                  icon={ReceiptText}
                  accent="rose"
                />
              </section>

              {/* Charts + investor snapshot */}
              <section className="insight-grid">
                <article className="panel chart-panel">
                  <div className="panel-header">
                    <div>
                      <h3>Revenue and profit</h3>
                      <p>Last 30 days, {currency}</p>
                    </div>
                  </div>
                  {recentOrders.length === 0 ? (
                    <div className="empty-panel">
                      <BarChart3 size={22} />
                      <strong>No performance data yet</strong>
                      <span>Complete your first sale to see revenue and profit trends.</span>
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height={220}>
                      <LineChart
                        data={recentOrders.map((o) => ({
                          date: o.sale_date.slice(5),
                          revenue: o.net_total / 100,
                        }))}
                        margin={{ top: 10, right: 20, left: 10, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e1d7" />
                        <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 10 }} />
                        <Tooltip formatter={(v) => `${currency} ${Number(v).toLocaleString()}`} />
                        <Line type="monotone" dataKey="revenue" stroke="#0f766e" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </article>

                <article className="panel investor-panel">
                  <div className="panel-header">
                    <div>
                      <h3>Investor snapshot</h3>
                      <p>Generated from workspace records</p>
                    </div>
                    <span className="status-dot">{pnl?.units_sold ? "Live" : "Waiting"}</span>
                  </div>
                  <div className="snapshot-hero">
                    <span>Business value created</span>
                    <strong>{kobo(pnl?.gross_profit ?? 0, currency)}</strong>
                    <small>
                      {pnl?.gross_profit
                        ? "Gross profit (net revenue minus COGS)"
                        : "Appears after sales and landed COGS are recorded"}
                    </small>
                  </div>
                  <div className="snapshot-lines">
                    <div>
                      <span>Units sold</span>
                      <strong>{pnl?.units_sold ?? 0}</strong>
                    </div>
                    <div>
                      <span>Average order value</span>
                      <strong>
                        {pnl?.units_sold
                          ? kobo(Math.round((pnl.net_revenue ?? 0) / pnl.units_sold), currency)
                          : kobo(0, currency)}
                      </strong>
                    </div>
                    <div>
                      <span>Gross margin</span>
                      <strong>
                        {pnl?.gross_margin_percent != null ? `${Number(pnl.gross_margin_percent).toFixed(1)}%` : "0%"}
                      </strong>
                    </div>
                  </div>
                  <Link className="text-button" href="/reports">
                    Open full investor report <ArrowUpRight size={15} />
                  </Link>
                </article>
              </section>

              {/* Activity + category margin */}
              <section className="lower-grid">
                <article className="panel activity-panel">
                  <div className="panel-header">
                    <div>
                      <h3>Recent activity</h3>
                      <p>Sales, stock movements, and operating costs</p>
                    </div>
                  </div>
                  {recentOrders.length === 0 && recentCash.length === 0 ? (
                    <div className="empty-panel compact">
                      <ReceiptText size={20} />
                      <strong>No activity yet</strong>
                      <span>Your real ledger activity will appear here.</span>
                    </div>
                  ) : (
                    <div className="activity-list">
                      {recentOrders.map((o) => (
                        <div className="activity-row" key={o.id}>
                          <div className="activity-icon teal"><ReceiptText size={14} /></div>
                          <div className="activity-desc">
                            <strong>{o.order_code}</strong>
                            <span>{o.sale_date.slice(0, 10)} · {o.payment_status}</span>
                          </div>
                          <strong className="positive-amount">+{kobo(o.net_total, currency)}</strong>
                        </div>
                      ))}
                      {recentCash.map((e) => (
                        <div className="activity-row" key={e.id}>
                          <div className={`activity-icon ${e.entry_type === "CAPITAL_IN" || e.entry_type === "OTHER_INCOME" ? "teal" : "rose"}`}>
                            <WalletCards size={14} />
                          </div>
                          <div className="activity-desc">
                            <strong>{e.category}</strong>
                            <span>{e.entry_date} · {e.entry_type.replace("_", " ")}</span>
                          </div>
                          <strong className={e.entry_type === "OPEX" || e.entry_type === "OWNER_DRAWING" ? "negative-amount" : "positive-amount"}>
                            {e.entry_type === "OPEX" || e.entry_type === "OWNER_DRAWING" ? "-" : "+"}
                            {kobo(e.amount, currency)}
                          </strong>
                        </div>
                      ))}
                    </div>
                  )}
                </article>

                <article className="panel category-panel">
                  <div className="panel-header">
                    <div>
                      <h3>Category margin</h3>
                      <p>Profitability by product group</p>
                    </div>
                  </div>
                  {inventory.length === 0 ? (
                    <div className="empty-panel compact">
                      <Package size={20} />
                      <strong>No categories yet</strong>
                      <span>Add inventory to calculate margins.</span>
                    </div>
                  ) : (
                    <div className="category-list">
                      {inventory.map((row) => (
                        <div className="category-row" key={row.category}>
                          <div>
                            <strong>{row.category}</strong>
                            <span>{row.units} units · {kobo(row.inventory_value, currency)}</span>
                          </div>
                          <span className={`margin-pill ${Number(row.estimated_margin_percent) > 20 ? "good" : "low"}`}>
                            {Number(row.estimated_margin_percent).toFixed(1)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              </section>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
