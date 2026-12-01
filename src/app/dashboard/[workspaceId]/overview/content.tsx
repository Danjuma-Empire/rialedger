"use client";

import {
  ArrowUpRight,
  BarChart3,
  ChevronDown,
  CircleDollarSign,
  FileDown,
  Package,
  Plus,
  ReceiptText,
  WalletCards,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import React, { useCallback, useEffect, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "../../../../components/AppShell";
import { getSupabaseBrowserClient } from "../../../../lib/supabase-browser";
import { useWorkspace } from "../../../../lib/workspace-context";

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

function formatNaira(kobo: number, currency = "NGN") {
  return `${currency} ${(kobo / 100).toLocaleString("en-NG", { minimumFractionDigits: 0 })}`;
}

export default function WorkspaceOverviewContent() {
  const { workspaceId: paramWsId } = useParams<{ workspaceId: string }>();
  const { workspace, workspaceId: contextWsId, currency, profile } = useWorkspace();
  const activeId = paramWsId || contextWsId;

  const [pnl, setPnl] = useState<PnlRow | null>(null);
  const [inventory, setInventory] = useState<InventoryValRow[]>([]);
  const [recentOrders, setRecentOrders] = useState<RecentOrder[]>([]);
  const [recentCash, setRecentCash] = useState<CashbookEntry[]>([]);
  const [cashPosition, setCashPosition] = useState(0);
  const [inventoryTotal, setInventoryTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [greeting, setGreeting] = useState("Good day");

  useEffect(() => {
    const h = new Date().getHours();
    if (h < 12) setGreeting("Good morning");
    else if (h < 17) setGreeting("Good afternoon");
    else setGreeting("Good evening");
  }, []);

  const loadData = useCallback(async () => {
    if (!activeId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const client = getSupabaseBrowserClient();
    if (!client) {
      setError("Supabase not configured.");
      setLoading(false);
      return;
    }

    const d = new Date();
    d.setDate(d.getDate() - 30);
    const from = d.toISOString().slice(0, 10);
    const to = new Date().toISOString().slice(0, 10);

    const [
      { data: pnlData },
      { data: invData },
      { data: ordersData },
      { data: cashData },
      { data: cashSumData },
    ] = await Promise.all([
      client.rpc("get_workspace_pnl", { target_workspace: activeId, period_start: from, period_end: to }),
      client.rpc("get_workspace_inventory_valuation", { target_workspace: activeId }),
      client.from("sales_orders").select("id, order_code, sale_date, net_total, payment_status").eq("workspace_id", activeId).eq("is_voided", false).order("sale_date", { ascending: false }).limit(5),
      client.from("cashbook_entries").select("id, entry_date, entry_type, category, amount").eq("workspace_id", activeId).eq("is_voided", false).order("entry_date", { ascending: false }).limit(5),
      client.from("cashbook_entries").select("amount, entry_type").eq("workspace_id", activeId).eq("is_voided", false),
    ]);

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

    setLoading(false);
  }, [activeId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const firstName = profile?.full_name?.split(" ")[0] || "there";

  return (
    <AppShell
      pageTitle={`${greeting}, ${firstName}`}
      pageKicker={workspace?.business_name ? `${workspace.business_name} · Overview` : "Workspace Overview"}
      actions={
        <>
          <Link className="outline-button" href="/cashbook">
            <WalletCards size={15} /> Log expense
          </Link>
          <Link className="outline-button" href="/reports">
            <FileDown size={15} /> Investor pack
          </Link>
          <Link className="primary-button" href="/sales">
            <Plus size={16} /> Record sale
          </Link>
        </>
      }
    >
      {/* KPI Cards */}
      <section className="metric-grid" aria-label="Business KPIs">
        <article className="metric-card">
          <div className="metric-heading">
            <span>Liquid cash</span>
            <span className="metric-icon teal"><CircleDollarSign size={17} /></span>
          </div>
          <strong>{formatNaira(cashPosition, currency)}</strong>
          <div className="metric-note">
            <ArrowUpRight size={14} />
            <span>From real cashbook entries</span>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-heading">
            <span>Unsold inventory</span>
            <span className="metric-icon ochre"><Package size={17} /></span>
          </div>
          <strong>{formatNaira(inventoryTotal, currency)}</strong>
          <div className="metric-note">
            <ArrowUpRight size={14} />
            <span>At weighted average cost</span>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-heading">
            <span>True net profit</span>
            <span className="metric-icon blue"><BarChart3 size={17} /></span>
          </div>
          <strong style={{ color: (pnl?.net_profit || 0) < 0 ? "var(--danger)" : "inherit" }}>
            {formatNaira(pnl?.net_profit || 0, currency)}
          </strong>
          <div className="metric-note">
            <ArrowUpRight size={14} />
            <span>{pnl?.units_sold ? `${pnl.units_sold} units sold` : "Last 30 days"}</span>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-heading">
            <span>Discount leakage</span>
            <span className="metric-icon rose"><ReceiptText size={17} /></span>
          </div>
          <strong>{formatNaira(pnl?.discounts || 0, currency)}</strong>
          <div className="metric-note">
            <ArrowUpRight size={14} />
            <span>Recorded separately from revenue</span>
          </div>
        </article>
      </section>

      {/* Charts & Investor snapshot */}
      <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 20, marginBottom: 20 }}>
        {/* Revenue Trend Chart */}
        <article className="panel" style={{ padding: 22 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
            <div>
              <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Revenue & Profit Trend</h3>
              <p style={{ color: "var(--muted)", fontSize: 12 }}>Sales orders across time ({currency})</p>
            </div>
          </div>

          {recentOrders.length === 0 ? (
            <div className="empty-panel" style={{ minHeight: 200 }}>
              <BarChart3 size={24} style={{ color: "var(--teal)" }} />
              <strong>No performance data yet</strong>
              <span>Complete your first sale to visualize revenue and profit trends.</span>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={210}>
              <LineChart
                data={recentOrders.map((o) => ({
                  date: o.sale_date.slice(5, 10),
                  revenue: o.net_total / 100,
                }))}
                margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e1d7" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => `${currency} ${Number(v).toLocaleString()}`} />
                <Line type="monotone" dataKey="revenue" stroke="#0f766e" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </article>

        {/* Investor Snapshot Card */}
        <article className="panel" style={{ padding: 22 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div>
              <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Investor Snapshot</h3>
              <p style={{ color: "var(--muted)", fontSize: 12 }}>Unit economics overview</p>
            </div>
            <span className="stock-badge healthy">{pnl?.units_sold ? "Live" : "Waiting"}</span>
          </div>

          <div style={{ background: "#edf7f4", padding: "14px 18px", borderRadius: 8, marginBottom: 14 }}>
            <span style={{ display: "block", color: "var(--muted)", fontSize: 11.5, textTransform: "uppercase" }}>Real Business Profit</span>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", margin: "4px 0" }}>
              <strong style={{ fontFamily: "Georgia, serif", fontSize: 26, color: (pnl?.net_profit || 0) < 0 ? "var(--danger)" : "var(--teal-dark)" }}>
                {formatNaira(pnl?.net_profit || 0, currency)}
              </strong>
              <span className={`stock-badge ${(pnl?.net_profit || 0) >= 0 ? "healthy" : "danger"}`}>
                {pnl?.net_revenue ? `${((Number(pnl.net_profit) / Number(pnl.net_revenue)) * 100).toFixed(1)}% net margin` : "0% net margin"}
              </span>
            </div>
            <div style={{ display: "flex", gap: 16, fontSize: 12, color: "#406057", marginTop: 6, borderTop: "1px dashed #bfe2d9", paddingTop: 6 }}>
              <span>Gross Profit: <strong>{formatNaira(pnl?.gross_profit || 0, currency)}</strong></span>
              <span>•</span>
              <span>Expenses: <strong>−{formatNaira(pnl?.opex || 0, currency)}</strong></span>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, marginBottom: 18, borderTop: "1px solid var(--line)", borderBottom: "1px solid var(--line)", padding: "12px 0" }}>
            <div>
              <span style={{ display: "block", color: "var(--muted)", fontSize: 11 }}>Units sold</span>
              <strong style={{ fontSize: 15 }}>{pnl?.units_sold || 0}</strong>
            </div>
            <div>
              <span style={{ display: "block", color: "var(--muted)", fontSize: 11 }}>Gross margin</span>
              <strong style={{ fontSize: 15, color: "var(--teal)" }}>
                {pnl?.gross_margin_percent ? `${Number(pnl.gross_margin_percent).toFixed(1)}%` : "0%"}
              </strong>
            </div>
            <div>
              <span style={{ display: "block", color: "var(--muted)", fontSize: 11 }}>Expenses (OPEX)</span>
              <strong style={{ fontSize: 15, color: "var(--danger)" }}>
                {formatNaira(pnl?.opex || 0, currency)}
              </strong>
            </div>
            <div>
              <span style={{ display: "block", color: "var(--muted)", fontSize: 11 }}>Avg order</span>
              <strong style={{ fontSize: 14 }}>
                {pnl?.units_sold ? formatNaira(Math.round((pnl.net_revenue || 0) / pnl.units_sold), currency) : formatNaira(0, currency)}
              </strong>
            </div>
          </div>

          <Link href="/reports" className="outline-button" style={{ width: "100%", justifyContent: "center", fontSize: 13 }}>
            Open full investor report <ArrowUpRight size={14} />
          </Link>
        </article>
      </div>

      {/* Activity & Category Margin */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
        {/* Recent Activity */}
        <article className="panel" style={{ padding: 22 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div>
              <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Recent Activity</h3>
              <p style={{ color: "var(--muted)", fontSize: 12 }}>Sales and cash movements</p>
            </div>
            <Link href="/sales?tab=ledger" style={{ fontSize: 12, color: "var(--teal)", fontWeight: 600, textDecoration: "none" }}>
              All sales →
            </Link>
          </div>

          {recentOrders.length === 0 && recentCash.length === 0 ? (
            <div className="empty-panel compact">
              <ReceiptText size={22} style={{ color: "var(--teal)" }} />
              <strong>No activity yet</strong>
              <span>Transactions will appear here in real time.</span>
            </div>
          ) : (
            <div className="activity-list">
              {recentOrders.map((o) => (
                <div className="activity-row" key={o.id}>
                  <div className="activity-icon teal"><ReceiptText size={15} /></div>
                  <div className="activity-desc">
                    <strong>{o.order_code}</strong>
                    <span>{o.sale_date.slice(0, 10)} · {o.payment_status}</span>
                  </div>
                  <strong className="positive-amount">+{formatNaira(o.net_total, currency)}</strong>
                </div>
              ))}
              {recentCash.map((e) => (
                <div className="activity-row" key={e.id}>
                  <div className={`activity-icon ${e.entry_type === "CAPITAL_IN" || e.entry_type === "OTHER_INCOME" ? "teal" : "rose"}`}>
                    <WalletCards size={15} />
                  </div>
                  <div className="activity-desc">
                    <strong>{e.category}</strong>
                    <span>{e.entry_date} · {e.entry_type.replace("_", " ")}</span>
                  </div>
                  <strong className={e.entry_type === "OPEX" || e.entry_type === "OWNER_DRAWING" ? "negative-amount" : "positive-amount"}>
                    {e.entry_type === "OPEX" || e.entry_type === "OWNER_DRAWING" ? "−" : "+"}
                    {formatNaira(e.amount, currency)}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </article>

        {/* Category Margin */}
        <article className="panel" style={{ padding: 22 }}>
          <div style={{ marginBottom: 16 }}>
            <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Category Profitability</h3>
            <p style={{ color: "var(--muted)", fontSize: 12 }}>Margin performance by product category</p>
          </div>

          {inventory.length === 0 ? (
            <div className="empty-panel compact">
              <Package size={22} style={{ color: "var(--teal)" }} />
              <strong>No inventory yet</strong>
              <span>Add products to track category margins.</span>
            </div>
          ) : (
            <div className="category-list">
              {inventory.map((row) => (
                <div className="category-row" key={row.category}>
                  <div>
                    <strong>{row.category}</strong>
                    <span>{row.units} units in stock · {formatNaira(row.inventory_value, currency)}</span>
                  </div>
                  <span className={`margin-pill ${Number(row.estimated_margin_percent) > 20 ? "good" : "low"}`}>
                    {Number(row.estimated_margin_percent).toFixed(1)}% margin
                  </span>
                </div>
              ))}
            </div>
          )}
        </article>
      </div>
    </AppShell>
  );
}
