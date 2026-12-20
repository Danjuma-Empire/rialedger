"use client";

import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Check,
  CircleDollarSign,
  Copy,
  CreditCard,
  FileDown,
  Flame,
  LineChart as LineChartIcon,
  MessageCircle,
  Package,
  Plus,
  ReceiptText,
  Target,
  TrendingUp,
  WalletCards,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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

interface InventoryValRow {
  category: string;
  units: number;
  inventory_value: number;
  estimated_margin_percent: number;
}

interface CatalogHealthRow {
  id: string;
  sku: string;
  name: string;
  category: string;
  stock_on_hand: number;
  reorder_level: number;
  weighted_avg_cost: number;
  selling_price: number;
}

interface OrderLineRaw {
  item_id: string;
  quantity: number;
  unit_list_price: number;
  unit_discount: number;
  unit_cogs_snapshot: number;
  catalog_items:
    | { id: string; name: string; sku: string; category: string }
    | { id: string; name: string; sku: string; category: string }[]
    | null;
}

interface FullOrderRow {
  id: string;
  order_code: string;
  sale_date: string;
  sales_channel: string;
  gross_total: number;
  discount_total: number;
  net_total: number;
  amount_paid: number;
  payment_status: string;
  sales_order_items: OrderLineRaw[];
}

interface CashbookEntry {
  id: string;
  entry_date: string;
  entry_type: string;
  category: string;
  amount: number;
}

type PeriodFilter = "7D" | "30D" | "THIS_MONTH" | "90D" | "ALL";
type ChartView = "monthly" | "weekly" | "daily" | "products" | "channels";
type ChartStyle = "bar" | "line";

function unwrap<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

function formatNaira(kobo: number, currency = "NGN") {
  return `${currency} ${(kobo / 100).toLocaleString("en-NG", { minimumFractionDigits: 0 })}`;
}

function formatCompactNaira(naira: number, currency = "NGN") {
  if (Math.abs(naira) >= 1_000_000) return `${currency} ${(naira / 1_000_000).toFixed(1)}M`;
  if (Math.abs(naira) >= 1_000) return `${currency} ${(naira / 1_000).toFixed(0)}k`;
  return `${currency} ${naira.toLocaleString("en-NG")}`;
}

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function shiftIsoDate(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function getMondayKey(dateIso: string): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const day = dt.getDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diffToMon);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${names[(m || 1) - 1]} ${y}`;
}

function formatShortDate(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${names[(m || 1) - 1]} ${d}`;
}

export default function WorkspaceOverviewContent() {
  const { workspaceId: paramWsId } = useParams<{ workspaceId: string }>();
  const { workspace, workspaceId: contextWsId, currency, profile } = useWorkspace();
  const activeId = paramWsId || contextWsId;

  const [orders, setOrders] = useState<FullOrderRow[]>([]);
  const [cashEntries, setCashEntries] = useState<CashbookEntry[]>([]);
  const [inventory, setInventory] = useState<InventoryValRow[]>([]);
  const [catalogItems, setCatalogItems] = useState<CatalogHealthRow[]>([]);
  const [inventoryTotal, setInventoryTotal] = useState(0);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [greeting, setGreeting] = useState("Good day");
  const [todayIso, setTodayIso] = useState("");

  // Interactive Period & Chart Switcher
  const [period, setPeriod] = useState<PeriodFilter>("ALL");
  const [chartView, setChartView] = useState<ChartView>("monthly");
  const [chartStyle, setChartStyle] = useState<ChartStyle>("bar");

  // Monthly Revenue Goal State (persisted per workspace in localStorage)
  const [monthlyGoalNaira, setMonthlyGoalNaira] = useState<number>(500000);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState("500000");

  useEffect(() => {
    if (!activeId || typeof window === "undefined") return;
    const saved = Number(localStorage.getItem(`ria-monthly-goal-${activeId}`) || 0);
    if (saved > 0) {
      setMonthlyGoalNaira(saved);
      setGoalInput(String(saved));
    }
  }, [activeId]);

  useEffect(() => {
    const h = new Date().getHours();
    if (h < 12) setGreeting("Good morning");
    else if (h < 17) setGreeting("Good afternoon");
    else setGreeting("Good evening");
    setTodayIso(getLocalTodayIso());
  }, []);

  const loadData = useCallback(async () => {
    if (!activeId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    const client = getSupabaseBrowserClient();
    if (!client) {
      setError("Supabase not configured.");
      setLoading(false);
      return;
    }

    const [{ data: invData }, { data: ordersData, error: ordErr }, { data: cashData, error: cashErr }, { data: catItemsData }] =
      await Promise.all([
        client.rpc("get_workspace_inventory_valuation", { target_workspace: activeId }),
        client
          .from("sales_orders")
          .select(`
            id, order_code, sale_date, sales_channel,
            gross_total, discount_total, net_total, amount_paid, payment_status,
            sales_order_items (
              item_id, quantity, unit_list_price, unit_discount, unit_cogs_snapshot,
              catalog_items ( id, name, sku, category )
            )
          `)
          .eq("workspace_id", activeId)
          .eq("is_voided", false)
          .order("sale_date", { ascending: true }),
        client
          .from("cashbook_entries")
          .select("id, entry_date, entry_type, category, amount")
          .eq("workspace_id", activeId)
          .eq("is_voided", false)
          .order("entry_date", { ascending: false }),
        client
          .from("catalog_items")
          .select("id, sku, name, category, stock_on_hand, reorder_level, weighted_avg_cost, selling_price")
          .eq("workspace_id", activeId)
          .eq("is_active", true),
      ]);

    if (ordErr) setError(ordErr.message);
    if (cashErr) setError(cashErr.message);

    if (invData) {
      setInventory(invData as InventoryValRow[]);
      const total = (invData as InventoryValRow[]).reduce((s, r) => s + Number(r.inventory_value || 0), 0);
      setInventoryTotal(total);
    }
    if (ordersData) setOrders(ordersData as unknown as FullOrderRow[]);
    if (cashData) setCashEntries(cashData as CashbookEntry[]);
    if (catItemsData) setCatalogItems(catItemsData as CatalogHealthRow[]);

    setLoading(false);
  }, [activeId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Period Date Bounds
  const periodStart = useMemo(() => {
    if (!todayIso || period === "ALL") return "";
    if (period === "7D") return shiftIsoDate(todayIso, -7);
    if (period === "30D") return shiftIsoDate(todayIso, -30);
    if (period === "90D") return shiftIsoDate(todayIso, -90);
    if (period === "THIS_MONTH") return `${todayIso.slice(0, 7)}-01`;
    return "";
  }, [period, todayIso]);

  const thisMonthRevenueNaira = useMemo(() => {
    if (!todayIso) return 0;
    const monthPrefix = todayIso.slice(0, 7);
    const kobo = orders
      .filter((o) => o.sale_date.slice(0, 7) === monthPrefix)
      .reduce((s, o) => s + Number(o.net_total || 0), 0);
    return kobo / 100;
  }, [orders, todayIso]);

  const goalPct = monthlyGoalNaira > 0 ? Math.min(100, Math.round((thisMonthRevenueNaira / monthlyGoalNaira) * 100)) : 0;

  function handleSaveGoal(e: React.FormEvent) {
    e.preventDefault();
    const val = Number(goalInput.replace(/[^0-9.]/g, ""));
    if (val > 0 && activeId && typeof window !== "undefined") {
      setMonthlyGoalNaira(val);
      localStorage.setItem(`ria-monthly-goal-${activeId}`, String(val));
    }
    setEditingGoal(false);
  }

  // Filtered Orders & Cashbook for Selected Period
  const periodOrders = useMemo(() => {
    if (!periodStart) return orders;
    return orders.filter((o) => o.sale_date.slice(0, 10) >= periodStart);
  }, [orders, periodStart]);

  const periodOpexEntries = useMemo(() => {
    return cashEntries.filter((e) => {
      if (e.entry_type !== "OPEX") return false;
      if (periodStart && e.entry_date.slice(0, 10) < periodStart) return false;
      return true;
    });
  }, [cashEntries, periodStart]);

  // Real-time Cash Position & Receivables (Always overall cashbook & debt truth)
  const cashPosition = useMemo(() => {
    return cashEntries.reduce((sum, e) => {
      if (e.entry_type === "CAPITAL_IN" || e.entry_type === "OTHER_INCOME") return sum + Number(e.amount || 0);
      if (e.entry_type === "OPEX" || e.entry_type === "OWNER_DRAWING") return sum - Number(e.amount || 0);
      return sum;
    }, 0);
  }, [cashEntries]);

  const totalReceivables = useMemo(() => {
    return orders.reduce((sum, o) => {
      if (o.payment_status === "PAID") return sum;
      return sum + Math.max(0, Number(o.net_total || 0) - Number(o.amount_paid || 0));
    }, 0);
  }, [orders]);

  // Exact Period P&L Metrics (100% consistent with get_workspace_pnl & Inventory/Velocity)
  const pnl = useMemo(() => {
    let grossSales = 0;
    let discounts = 0;
    let netRevenue = 0;
    let cogs = 0;
    let unitsSold = 0;

    for (const o of periodOrders) {
      grossSales += Number(o.gross_total || 0);
      discounts += Number(o.discount_total || 0);
      netRevenue += Number(o.net_total || 0);
      for (const l of o.sales_order_items || []) {
        const qty = Number(l.quantity || 0);
        unitsSold += qty;
        cogs += qty * Number(l.unit_cogs_snapshot || 0);
      }
    }

    const opex = periodOpexEntries.reduce((s, e) => s + Number(e.amount || 0), 0);
    const grossProfit = netRevenue - cogs;
    const netProfit = grossProfit - opex;
    const grossMarginPercent = netRevenue > 0 ? (grossProfit / netRevenue) * 100 : 0;
    const netMarginPercent = netRevenue > 0 ? (netProfit / netRevenue) * 100 : 0;
    const avgOrderValue = periodOrders.length > 0 ? Math.round(netRevenue / periodOrders.length) : 0;

    return {
      orderCount: periodOrders.length,
      grossSales,
      discounts,
      netRevenue,
      cogs,
      grossProfit,
      opex,
      netProfit,
      unitsSold,
      grossMarginPercent,
      netMarginPercent,
      avgOrderValue,
    };
  }, [periodOrders, periodOpexEntries]);

  // ── Multi-Chart Data Builders (All in Naira for Recharts) ─────────────────
  const monthlyChartData = useMemo(() => {
    const map = new Map<
      string,
      { key: string; label: string; revenue: number; grossProfit: number; expenses: number; netProfit: number; units: number }
    >();

    for (const o of periodOrders) {
      const ym = o.sale_date.slice(0, 7);
      const row = map.get(ym) || {
        key: ym,
        label: formatMonthLabel(ym),
        revenue: 0,
        grossProfit: 0,
        expenses: 0,
        netProfit: 0,
        units: 0,
      };
      const rev = Number(o.net_total || 0) / 100;
      const cogs = (o.sales_order_items || []).reduce(
        (s, l) => s + (Number(l.quantity || 0) * Number(l.unit_cogs_snapshot || 0)) / 100,
        0
      );
      const units = (o.sales_order_items || []).reduce((s, l) => s + Number(l.quantity || 0), 0);
      row.revenue += rev;
      row.grossProfit += rev - cogs;
      row.units += units;
      map.set(ym, row);
    }

    for (const e of periodOpexEntries) {
      const ym = e.entry_date.slice(0, 7);
      const row = map.get(ym) || {
        key: ym,
        label: formatMonthLabel(ym),
        revenue: 0,
        grossProfit: 0,
        expenses: 0,
        netProfit: 0,
        units: 0,
      };
      row.expenses += Number(e.amount || 0) / 100;
      map.set(ym, row);
    }

    return Array.from(map.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((r) => ({
        ...r,
        revenue: Math.round(r.revenue),
        grossProfit: Math.round(r.grossProfit),
        expenses: Math.round(r.expenses),
        netProfit: Math.round(r.grossProfit - r.expenses),
      }));
  }, [periodOrders, periodOpexEntries]);

  const weeklyChartData = useMemo(() => {
    const map = new Map<
      string,
      { key: string; label: string; revenue: number; grossProfit: number; expenses: number; netProfit: number; units: number }
    >();

    for (const o of periodOrders) {
      const weekKey = getMondayKey(o.sale_date.slice(0, 10));
      const row = map.get(weekKey) || {
        key: weekKey,
        label: `Wk ${formatShortDate(weekKey)}`,
        revenue: 0,
        grossProfit: 0,
        expenses: 0,
        netProfit: 0,
        units: 0,
      };
      const rev = Number(o.net_total || 0) / 100;
      const cogs = (o.sales_order_items || []).reduce(
        (s, l) => s + (Number(l.quantity || 0) * Number(l.unit_cogs_snapshot || 0)) / 100,
        0
      );
      const units = (o.sales_order_items || []).reduce((s, l) => s + Number(l.quantity || 0), 0);
      row.revenue += rev;
      row.grossProfit += rev - cogs;
      row.units += units;
      map.set(weekKey, row);
    }

    for (const e of periodOpexEntries) {
      const weekKey = getMondayKey(e.entry_date.slice(0, 10));
      const row = map.get(weekKey) || {
        key: weekKey,
        label: `Wk ${formatShortDate(weekKey)}`,
        revenue: 0,
        grossProfit: 0,
        expenses: 0,
        netProfit: 0,
        units: 0,
      };
      row.expenses += Number(e.amount || 0) / 100;
      map.set(weekKey, row);
    }

    return Array.from(map.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((r) => ({
        ...r,
        revenue: Math.round(r.revenue),
        grossProfit: Math.round(r.grossProfit),
        expenses: Math.round(r.expenses),
        netProfit: Math.round(r.grossProfit - r.expenses),
      }));
  }, [periodOrders, periodOpexEntries]);

  const dailyChartData = useMemo(() => {
    const map = new Map<string, { key: string; label: string; revenue: number; grossProfit: number; units: number }>();

    for (const o of periodOrders) {
      const day = o.sale_date.slice(0, 10);
      const row = map.get(day) || {
        key: day,
        label: formatShortDate(day),
        revenue: 0,
        grossProfit: 0,
        units: 0,
      };
      const rev = Number(o.net_total || 0) / 100;
      const cogs = (o.sales_order_items || []).reduce(
        (s, l) => s + (Number(l.quantity || 0) * Number(l.unit_cogs_snapshot || 0)) / 100,
        0
      );
      const units = (o.sales_order_items || []).reduce((s, l) => s + Number(l.quantity || 0), 0);
      row.revenue += rev;
      row.grossProfit += rev - cogs;
      row.units += units;
      map.set(day, row);
    }

    return Array.from(map.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((r) => ({
        ...r,
        revenue: Math.round(r.revenue),
        grossProfit: Math.round(r.grossProfit),
      }));
  }, [periodOrders]);

  const topProductsChartData = useMemo(() => {
    const map = new Map<string, { label: string; revenue: number; profit: number; units: number }>();
    for (const o of periodOrders) {
      for (const l of o.sales_order_items || []) {
        const cat = unwrap(l.catalog_items);
        const name = cat?.name || "Item";
        const row = map.get(l.item_id) || {
          label: name.length > 18 ? `${name.slice(0, 16)}…` : name,
          revenue: 0,
          profit: 0,
          units: 0,
        };
        const qty = Number(l.quantity || 0);
        const rev = Math.max(0, qty * Number(l.unit_list_price || 0) - Number(l.unit_discount || 0)) / 100;
        const cogs = (qty * Number(l.unit_cogs_snapshot || 0)) / 100;
        row.revenue += rev;
        row.profit += rev - cogs;
        row.units += qty;
        map.set(l.item_id, row);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8)
      .map((r) => ({
        ...r,
        revenue: Math.round(r.revenue),
        profit: Math.round(r.profit),
      }));
  }, [periodOrders]);

  const channelChartData = useMemo(() => {
    const map = new Map<string, { label: string; revenue: number; grossProfit: number; orders: number }>();
    for (const o of periodOrders) {
      const ch = (o.sales_channel || "OTHER").replace(/_/g, " ");
      const row = map.get(ch) || { label: ch, revenue: 0, grossProfit: 0, orders: 0 };
      const rev = Number(o.net_total || 0) / 100;
      const cogs = (o.sales_order_items || []).reduce(
        (s, l) => s + (Number(l.quantity || 0) * Number(l.unit_cogs_snapshot || 0)) / 100,
        0
      );
      row.revenue += rev;
      row.grossProfit += rev - cogs;
      row.orders += 1;
      map.set(ch, row);
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .map((r) => ({
        ...r,
        revenue: Math.round(r.revenue),
        grossProfit: Math.round(r.grossProfit),
      }));
  }, [periodOrders]);

  const recentOrders = useMemo(() => [...orders].reverse().slice(0, 5), [orders]);
  const recentCash = useMemo(() => cashEntries.slice(0, 5), [cashEntries]);
  const firstName = profile?.full_name?.split(" ")[0] || "there";

  // Product-by-Product Profitability Matrix (for selected period)
  const productProfitMatrix = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        name: string;
        sku: string;
        unitsSold: number;
        revenueKobo: number;
        cogsKobo: number;
        profitKobo: number;
        stockLeft: number;
      }
    >();
    const catMap = new Map(catalogItems.map((c) => [c.id, c]));

    for (const o of periodOrders) {
      for (const it of o.sales_order_items || []) {
        const itemMeta = Array.isArray(it.catalog_items) ? it.catalog_items[0] : it.catalog_items;
        const key = it.item_id || itemMeta?.name || "unknown";
        const qty = Number(it.quantity || 0);
        const lineRev = qty * (Number(it.unit_list_price || 0) - Number(it.unit_discount || 0));
        const lineCogs = qty * Number(it.unit_cogs_snapshot || 0);
        const cat = catMap.get(it.item_id);
        const cur = map.get(key) || {
          id: key,
          name: itemMeta?.name || cat?.name || "Product",
          sku: itemMeta?.sku || cat?.sku || "",
          unitsSold: 0,
          revenueKobo: 0,
          cogsKobo: 0,
          profitKobo: 0,
          stockLeft: Number(cat?.stock_on_hand || 0),
        };
        cur.unitsSold += qty;
        cur.revenueKobo += lineRev;
        cur.cogsKobo += lineCogs;
        cur.profitKobo += lineRev - lineCogs;
        map.set(key, cur);
      }
    }

    return Array.from(map.values()).sort((a, b) => b.profitKobo - a.profitKobo);
  }, [periodOrders, catalogItems]);

  // Slow / Dead-Stock Watchlist (in stock, 0 sold in selected period)
  const slowStockInfo = useMemo(() => {
    const soldIds = new Set(productProfitMatrix.map((p) => p.id));
    const slowItems = catalogItems
      .filter((c) => Number(c.stock_on_hand || 0) > 0 && !soldIds.has(c.id))
      .map((c) => ({
        ...c,
        tiedUpKobo: Number(c.stock_on_hand || 0) * Number(c.weighted_avg_cost || 0),
      }))
      .sort((a, b) => b.tiedUpKobo - a.tiedUpKobo);
    const totalTiedKobo = slowItems.reduce((s, c) => s + c.tiedUpKobo, 0);
    return { slowItems, totalTiedKobo };
  }, [catalogItems, productProfitMatrix]);

  const stockHealthCounts = useMemo(() => {
    let low = 0;
    let out = 0;
    for (const c of catalogItems) {
      const qty = Number(c.stock_on_hand || 0);
      if (qty === 0) out += 1;
      else if (qty <= Number(c.reorder_level || 0)) low += 1;
    }
    return { low, out, total: catalogItems.length };
  }, [catalogItems]);

  // Business Health Score (0-100)
  const healthMetrics = useMemo(() => {
    const marginPts = Math.min(30, Math.max(0, Math.round((pnl.netMarginPercent / 35) * 30)));
    const debtRatio = pnl.netRevenue > 0 ? totalReceivables / pnl.netRevenue : 0;
    const liquidityPts = Math.min(25, Math.max(0, Math.round((1 - Math.min(1, debtRatio * 2)) * 25)));
    const healthyRatio =
      stockHealthCounts.total > 0
        ? (stockHealthCounts.total - stockHealthCounts.out - stockHealthCounts.low * 0.5) / stockHealthCounts.total
        : 1;
    const stockPts = Math.min(25, Math.max(0, Math.round(healthyRatio * 25)));
    const goalPts = Math.min(20, Math.max(0, Math.round((goalPct / 100) * 20)));
    const score = Math.min(100, marginPts + liquidityPts + stockPts + goalPts);
    const label = score >= 80 ? "Strong" : score >= 55 ? "Healthy" : "Needs Attention";
    const color = score >= 80 ? "#0f766e" : score >= 55 ? "#b45309" : "#b91c1c";
    return { score, label, color, marginPts, liquidityPts, stockPts, goalPts };
  }, [pnl.netMarginPercent, pnl.netRevenue, totalReceivables, stockHealthCounts, goalPct]);

  function buildExecutiveSummaryText() {
    const biz = workspace?.business_name || "My Business";
    return [
      `📊 *${biz.toUpperCase()} — Business Snapshot* (${periodLabel})`,
      `━━━━━━━━━━━━━━━━━━━━`,
      `• Net Revenue: ${formatNaira(pnl.netRevenue, currency)}`,
      `• True Net Profit: ${formatNaira(pnl.netProfit, currency)} (${pnl.netMarginPercent.toFixed(1)}% margin)`,
      `• Units Sold: ${pnl.unitsSold} across ${pnl.orderCount} orders`,
      `• Liquid Cash: ${formatNaira(cashPosition, currency)}`,
      `• Customer Receivables: ${formatNaira(totalReceivables, currency)}`,
      `• Inventory Valuation: ${formatNaira(inventoryTotal, currency)}`,
      `• Business Health Score: ${healthMetrics.score}/100 (${healthMetrics.label})`,
      productProfitMatrix[0]
        ? `🏆 Top Earner: ${productProfitMatrix[0].name} (+${formatNaira(productProfitMatrix[0].profitKobo, currency)})`
        : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  const periodLabel =
    period === "ALL"
      ? "All time"
      : period === "7D"
        ? "Last 7 days"
        : period === "30D"
          ? "Last 30 days"
          : period === "90D"
            ? "Last 90 days"
            : "This month";

  const activeTimeSeries =
    chartView === "monthly" ? monthlyChartData : chartView === "weekly" ? weeklyChartData : dailyChartData;

  return (
    <AppShell
      pageTitle={`${greeting}, ${firstName}`}
      pageKicker={workspace?.business_name ? `${workspace.business_name} · Overview` : "Workspace Overview"}
      actions={
        <>
          <button
            type="button"
            className="outline-button"
            onClick={() => {
              navigator.clipboard.writeText(buildExecutiveSummaryText());
              setCopiedSummary(true);
              setTimeout(() => setCopiedSummary(false), 2500);
            }}
          >
            {copiedSummary ? <Check size={15} style={{ color: "var(--teal)" }} /> : <Copy size={15} />}
            {copiedSummary ? "Copied!" : "Copy summary"}
          </button>
          <button
            type="button"
            className="outline-button"
            onClick={() => {
              const url = `https://wa.me/?text=${encodeURIComponent(buildExecutiveSummaryText())}`;
              window.open(url, "_blank", "noopener,noreferrer");
            }}
          >
            <MessageCircle size={15} /> Share WhatsApp
          </button>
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
      {/* Period Switcher Bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 18,
          background: "var(--surface)",
          border: "1px solid var(--line)",
          borderRadius: 8,
          padding: "10px 16px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--muted)" }}>
          <CalendarDays size={16} style={{ color: "var(--teal)" }} />
          <span>Showing business performance for: <strong style={{ color: "var(--ink)" }}>{periodLabel}</strong></span>
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {[
            { id: "ALL", label: "All Time" },
            { id: "THIS_MONTH", label: "This Month" },
            { id: "7D", label: "Last 7D" },
            { id: "30D", label: "Last 30D" },
            { id: "90D", label: "Last 90D" },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              className={period === p.id ? "primary-button" : "outline-button"}
              style={{ padding: "6px 12px", fontSize: 12 }}
              onClick={() => setPeriod(p.id as PeriodFilter)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p className="login-error" style={{ marginBottom: 16 }} role="alert">
          {error}
        </p>
      )}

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
          <strong style={{ color: pnl.netProfit < 0 ? "var(--danger)" : "inherit" }}>
            {formatNaira(pnl.netProfit, currency)}
          </strong>
          <div className="metric-note">
            <ArrowUpRight size={14} />
            <span>
              {pnl.unitsSold} units sold · {pnl.orderCount} orders ({periodLabel})
            </span>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-heading">
            <span>{totalReceivables > 0 ? "Customer debts" : "Discount leakage"}</span>
            <span className="metric-icon rose">
              {totalReceivables > 0 ? <CreditCard size={17} /> : <ReceiptText size={17} />}
            </span>
          </div>
          <strong style={{ color: totalReceivables > 0 ? "var(--danger)" : "inherit" }}>
            {formatNaira(totalReceivables > 0 ? totalReceivables : pnl.discounts, currency)}
          </strong>
          <div className="metric-note">
            {totalReceivables > 0 ? (
              <Link href="/sales?tab=debts" style={{ color: "var(--danger)", fontWeight: 600, textDecoration: "none" }}>
                Collect open receivables →
              </Link>
            ) : (
              <>
                <ArrowUpRight size={14} />
                <span>Recorded separately from revenue</span>
              </>
            )}
          </div>
        </article>
      </section>

      {/* Monthly Revenue Target Progress Card */}
      <section className="panel" style={{ padding: "16px 22px", marginBottom: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 34, height: 34, borderRadius: 8, background: "#edf7f4", color: "var(--teal)", display: "grid", placeItems: "center" }}>
              <Target size={18} />
            </div>
            <div>
              <strong style={{ fontSize: 14.5, display: "block" }}>
                This Month&apos;s Revenue Goal ({todayIso ? todayIso.slice(0, 7) : "Current Month"})
              </strong>
              <span style={{ fontSize: 12, color: "var(--muted)" }}>
                {currency} {Math.round(thisMonthRevenueNaira).toLocaleString("en-NG")} of {currency}{" "}
                {Math.round(monthlyGoalNaira).toLocaleString("en-NG")} ({goalPct}%)
                {thisMonthRevenueNaira >= monthlyGoalNaira
                  ? ` · Target achieved! (+${currency} ${Math.round(thisMonthRevenueNaira - monthlyGoalNaira).toLocaleString("en-NG")})`
                  : ` · ${currency} ${Math.round(monthlyGoalNaira - thisMonthRevenueNaira).toLocaleString("en-NG")} remaining`}
              </span>
            </div>
          </div>

          {editingGoal ? (
            <form onSubmit={handleSaveGoal} style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input
                type="number"
                min="1"
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                style={{ width: 130, padding: "5px 10px", fontSize: 13 }}
                autoFocus
              />
              <button type="submit" className="primary-button" style={{ padding: "6px 12px", fontSize: 12 }}>
                Save
              </button>
              <button type="button" className="outline-button" style={{ padding: "6px 10px", fontSize: 12 }} onClick={() => setEditingGoal(false)}>
                Cancel
              </button>
            </form>
          ) : (
            <button type="button" className="outline-button" style={{ padding: "5px 12px", fontSize: 12 }} onClick={() => setEditingGoal(true)}>
              Edit goal
            </button>
          )}
        </div>

        <div style={{ width: "100%", height: 9, background: "#ece8de", borderRadius: 999, overflow: "hidden" }}>
          <div
            style={{
              width: `${goalPct}%`,
              height: "100%",
              background: goalPct >= 100 ? "#16a34a" : "var(--teal)",
              borderRadius: 999,
              transition: "width 0.35s ease",
            }}
          />
        </div>
      </section>

      {/* Business Health Score & Actionable Insights */}
      <section className="panel" style={{ padding: "18px 22px", marginBottom: 20 }}>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(220px, 0.9fr) 1.5fr", gap: 20, alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div
              style={{
                width: 68,
                height: 68,
                borderRadius: "50%",
                background: "#faf9f6",
                border: `4px solid ${healthMetrics.color}`,
                display: "grid",
                placeItems: "center",
                flexShrink: 0,
              }}
            >
              <div style={{ textAlign: "center", lineHeight: 1 }}>
                <strong style={{ fontSize: 20, color: healthMetrics.color, display: "block" }}>
                  {healthMetrics.score}
                </strong>
                <span style={{ fontSize: 9.5, color: "var(--muted)", fontWeight: 700 }}>/ 100</span>
              </div>
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Activity size={15} style={{ color: healthMetrics.color }} />
                <strong style={{ fontSize: 15 }}>Business Health: {healthMetrics.label}</strong>
              </div>
              <p style={{ fontSize: 12, color: "var(--muted)", margin: "4px 0 0" }}>
                Margin {healthMetrics.marginPts}/30 · Cash {healthMetrics.liquidityPts}/25 · Stock {healthMetrics.stockPts}/25 · Goal {healthMetrics.goalPts}/20
              </p>
            </div>
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {stockHealthCounts.out + stockHealthCounts.low > 0 && (
              <Link
                href="/inventory"
                style={{
                  flex: "1 1 180px",
                  textDecoration: "none",
                  background: "#fffbeb",
                  border: "1px solid #fde68a",
                  borderRadius: 8,
                  padding: "10px 12px",
                  color: "#92400e",
                  fontSize: 12.5,
                }}
              >
                <strong style={{ display: "block" }}>
                  <AlertTriangle size={13} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }} />
                  {stockHealthCounts.out} out · {stockHealthCounts.low} low stock
                </strong>
                <span>Tap to review reorder sheet →</span>
              </Link>
            )}
            {totalReceivables > 0 && (
              <Link
                href="/sales?tab=debts"
                style={{
                  flex: "1 1 180px",
                  textDecoration: "none",
                  background: "#fef2f2",
                  border: "1px solid #fecaca",
                  borderRadius: 8,
                  padding: "10px 12px",
                  color: "#991b1b",
                  fontSize: 12.5,
                }}
              >
                <strong style={{ display: "block" }}>
                  {formatNaira(totalReceivables, currency)} owed by buyers
                </strong>
                <span>Collect balances &amp; send reminders →</span>
              </Link>
            )}
            {slowStockInfo.slowItems.length > 0 && (
              <div
                style={{
                  flex: "1 1 180px",
                  background: "#f3f1ea",
                  border: "1px solid var(--line)",
                  borderRadius: 8,
                  padding: "10px 12px",
                  color: "var(--ink)",
                  fontSize: 12.5,
                }}
              >
                <strong style={{ display: "block" }}>
                  {slowStockInfo.slowItems.length} slow items ({formatNaira(slowStockInfo.totalTiedKobo, currency)})
                </strong>
                <span style={{ color: "var(--muted)" }}>Capital tied up with 0 sales ({periodLabel})</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Interactive Multi-Chart Suite & Investor Snapshot */}
      <div style={{ display: "grid", gridTemplateColumns: "1.45fr 1fr", gap: 20, marginBottom: 20 }}>
        {/* Chooseable Analytics Charts */}
        <article className="panel" style={{ padding: 22, marginBottom: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12, marginBottom: 14 }}>
            <div>
              <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>
                {chartView === "monthly" && "Monthly Revenue, Expenses & Net Profit"}
                {chartView === "weekly" && "Weekly Revenue & Profit Breakdown"}
                {chartView === "daily" && "Daily Sales & Profit Trend"}
                {chartView === "products" && "Top Products by Revenue & Profit"}
                {chartView === "channels" && "Sales Performance by Channel"}
              </h3>
              <p style={{ color: "var(--muted)", fontSize: 12 }}>
                Choose a chart below to inspect performance ({currency} · {periodLabel})
              </p>
            </div>

            {/* Chart Style Toggle for time series */}
            {(chartView === "monthly" || chartView === "weekly" || chartView === "daily") && (
              <div style={{ display: "flex", gap: 4, background: "#f2f0ea", padding: 3, borderRadius: 6 }}>
                <button
                  type="button"
                  onClick={() => setChartStyle("bar")}
                  style={{
                    border: 0,
                    padding: "4px 9px",
                    borderRadius: 4,
                    fontSize: 11.5,
                    fontWeight: 600,
                    background: chartStyle === "bar" ? "#fff" : "transparent",
                    color: chartStyle === "bar" ? "var(--ink)" : "var(--muted)",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  <BarChart3 size={13} /> Bars
                </button>
                <button
                  type="button"
                  onClick={() => setChartStyle("line")}
                  style={{
                    border: 0,
                    padding: "4px 9px",
                    borderRadius: 4,
                    fontSize: 11.5,
                    fontWeight: 600,
                    background: chartStyle === "line" ? "#fff" : "transparent",
                    color: chartStyle === "line" ? "var(--ink)" : "var(--muted)",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  <LineChartIcon size={13} /> Trend
                </button>
              </div>
            )}
          </div>

          {/* Chart Type Selector Pills */}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16 }}>
            {[
              { id: "monthly", label: "Monthly Profit" },
              { id: "weekly", label: "Weekly Profit" },
              { id: "daily", label: "Daily Trend" },
              { id: "products", label: "Top Products" },
              { id: "channels", label: "Channels" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setChartView(tab.id as ChartView)}
                style={{
                  padding: "5px 11px",
                  borderRadius: 6,
                  fontSize: 12,
                  fontWeight: chartView === tab.id ? 600 : 500,
                  border: `1px solid ${chartView === tab.id ? "#17211f" : "var(--line)"}`,
                  background: chartView === tab.id ? "#17211f" : "#fff",
                  color: chartView === tab.id ? "#fff" : "var(--ink)",
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="empty-panel" style={{ minHeight: 240 }}>
              <strong>Loading chart data…</strong>
            </div>
          ) : periodOrders.length === 0 ? (
            <div className="empty-panel" style={{ minHeight: 240 }}>
              <BarChart3 size={24} style={{ color: "var(--teal)" }} />
              <strong>No sales in {periodLabel.toLowerCase()}</strong>
              <span>Switch period above or record a sale to visualize charts.</span>
            </div>
          ) : chartView === "products" ? (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={topProductsChartData} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e1d7" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatCompactNaira(Number(v), "")} />
                <Tooltip formatter={(v) => `${currency} ${Number(v).toLocaleString("en-NG")}`} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="revenue" name="Revenue" fill="#0f766e" radius={[4, 4, 0, 0]} />
                <Bar dataKey="profit" name="Gross Profit" fill="#d5a142" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : chartView === "channels" ? (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={channelChartData} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e1d7" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatCompactNaira(Number(v), "")} />
                <Tooltip formatter={(v) => `${currency} ${Number(v).toLocaleString("en-NG")}`} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="revenue" name="Revenue" fill="#0f766e" radius={[4, 4, 0, 0]} />
                <Bar dataKey="grossProfit" name="Gross Profit" fill="#15803d" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : chartStyle === "bar" ? (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={activeTimeSeries} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e1d7" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatCompactNaira(Number(v), "")} />
                <Tooltip formatter={(v) => `${currency} ${Number(v).toLocaleString("en-NG")}`} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="revenue" name="Revenue" fill="#0f766e" radius={[4, 4, 0, 0]} />
                {chartView !== "daily" ? (
                  <>
                    <Bar dataKey="netProfit" name="Net Profit" fill="#d5a142" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expenses" name="OPEX Expenses" fill="#b91c1c" radius={[4, 4, 0, 0]} />
                  </>
                ) : (
                  <Bar dataKey="grossProfit" name="Gross Profit" fill="#d5a142" radius={[4, 4, 0, 0]} />
                )}
              </BarChart>
            </ResponsiveContainer>
          ) : chartView === "daily" ? (
            <ResponsiveContainer width="100%" height={250}>
              <AreaChart data={dailyChartData} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e1d7" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatCompactNaira(Number(v), "")} />
                <Tooltip formatter={(v) => `${currency} ${Number(v).toLocaleString("en-NG")}`} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#0f766e" fill="#ccfbf1" strokeWidth={2.5} />
                <Area type="monotone" dataKey="grossProfit" name="Gross Profit" stroke="#d5a142" fill="#fef3c7" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={activeTimeSeries} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e1d7" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatCompactNaira(Number(v), "")} />
                <Tooltip formatter={(v) => `${currency} ${Number(v).toLocaleString("en-NG")}`} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#0f766e" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="netProfit" name="Net Profit" stroke="#d5a142" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="expenses" name="OPEX Expenses" stroke="#b91c1c" strokeWidth={2} dot={{ r: 2 }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </article>

        {/* Investor Snapshot Card */}
        <article className="panel" style={{ padding: 22, marginBottom: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div>
              <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Investor Snapshot</h3>
              <p style={{ color: "var(--muted)", fontSize: 12 }}>Unit economics ({periodLabel})</p>
            </div>
            <span className="stock-badge healthy">{pnl.unitsSold > 0 ? "Live" : "Waiting"}</span>
          </div>

          <div style={{ background: "#edf7f4", padding: "14px 18px", borderRadius: 8, marginBottom: 14 }}>
            <span style={{ display: "block", color: "var(--muted)", fontSize: 11.5, textTransform: "uppercase" }}>Real Business Profit</span>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", margin: "4px 0" }}>
              <strong style={{ fontFamily: "Georgia, serif", fontSize: 26, color: pnl.netProfit < 0 ? "var(--danger)" : "var(--teal-dark)" }}>
                {formatNaira(pnl.netProfit, currency)}
              </strong>
              <span className={`stock-badge ${pnl.netProfit >= 0 ? "healthy" : "danger"}`}>
                {pnl.netMarginPercent.toFixed(1)}% net margin
              </span>
            </div>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 12, color: "#406057", marginTop: 6, borderTop: "1px dashed #bfe2d9", paddingTop: 6 }}>
              <span>Revenue: <strong>{formatNaira(pnl.netRevenue, currency)}</strong></span>
              <span>•</span>
              <span>Gross Profit: <strong>{formatNaira(pnl.grossProfit, currency)}</strong></span>
              <span>•</span>
              <span>OPEX: <strong>−{formatNaira(pnl.opex, currency)}</strong></span>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, marginBottom: 18, borderTop: "1px solid var(--line)", borderBottom: "1px solid var(--line)", padding: "12px 0" }}>
            <div>
              <span style={{ display: "block", color: "var(--muted)", fontSize: 11 }}>Units sold</span>
              <strong style={{ fontSize: 15 }}>{pnl.unitsSold}</strong>
            </div>
            <div>
              <span style={{ display: "block", color: "var(--muted)", fontSize: 11 }}>Gross margin</span>
              <strong style={{ fontSize: 15, color: "var(--teal)" }}>
                {pnl.grossMarginPercent.toFixed(1)}%
              </strong>
            </div>
            <div>
              <span style={{ display: "block", color: "var(--muted)", fontSize: 11 }}>Orders</span>
              <strong style={{ fontSize: 15 }}>{pnl.orderCount}</strong>
            </div>
            <div>
              <span style={{ display: "block", color: "var(--muted)", fontSize: 11 }}>Avg order</span>
              <strong style={{ fontSize: 14 }}>
                {formatNaira(pnl.avgOrderValue, currency)}
              </strong>
            </div>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <Link href="/sales?tab=velocity" className="outline-button" style={{ flex: 1, justifyContent: "center", fontSize: 12.5 }}>
              <Flame size={14} /> Fast-moving items
            </Link>
            <Link href="/reports" className="outline-button" style={{ flex: 1, justifyContent: "center", fontSize: 12.5 }}>
              <TrendingUp size={14} /> Full P&amp;L pack
            </Link>
          </div>
        </article>
      </div>

      {/* Activity & Category Margin */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
        {/* Recent Activity */}
        <article className="panel" style={{ padding: 22 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div>
              <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Recent Activity</h3>
              <p style={{ color: "var(--muted)", fontSize: 12 }}>Latest sales and cash movements</p>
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
            <div className="category-list" style={{ display: "grid", gap: 10 }}>
              {inventory.map((row) => (
                <div
                  className="category-row"
                  key={row.category}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                    padding: "12px 14px",
                    background: "#faf9f6",
                    border: "1px solid var(--line)",
                    borderRadius: 8,
                  }}
                >
                  <div>
                    <strong style={{ display: "block", fontSize: 14.5, color: "var(--ink)" }}>
                      {row.category}
                    </strong>
                    <span style={{ display: "block", fontSize: 12, color: "var(--muted)", marginTop: 2 }}>
                      {row.units} units in stock · {formatNaira(row.inventory_value, currency)}
                    </span>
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

      {/* Product Profitability Matrix & Slow/Tied-Up Stock */}
      <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 20, marginTop: 20 }}>
        <article className="panel" style={{ padding: 22 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <div>
              <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Product Profitability Matrix</h3>
              <p style={{ color: "var(--muted)", fontSize: 12 }}>
                Exact revenue, COGS, and profit contributed per product ({periodLabel})
              </p>
            </div>
            <Link href="/sales?tab=velocity" style={{ fontSize: 12, color: "var(--teal)", fontWeight: 600, textDecoration: "none" }}>
              Velocity view →
            </Link>
          </div>

          {productProfitMatrix.length === 0 ? (
            <div className="empty-panel compact">
              <BarChart3 size={22} style={{ color: "var(--teal)" }} />
              <strong>No product sales in this period</strong>
            </div>
          ) : (
            <div className="table-wrapper">
              <table className="app-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Sold</th>
                    <th>Revenue</th>
                    <th>Net Profit</th>
                    <th>Margin</th>
                    <th>Stock</th>
                  </tr>
                </thead>
                <tbody>
                  {productProfitMatrix.slice(0, 10).map((p) => {
                    const m = p.revenueKobo > 0 ? ((p.profitKobo / p.revenueKobo) * 100).toFixed(1) : "0.0";
                    return (
                      <tr key={p.id}>
                        <td>
                          <strong style={{ fontSize: 13 }}>{p.name}</strong>
                          {p.sku && <span style={{ display: "block", fontSize: 11, color: "var(--muted)" }}>{p.sku}</span>}
                        </td>
                        <td>{p.unitsSold}</td>
                        <td>{formatNaira(p.revenueKobo, currency)}</td>
                        <td style={{ color: p.profitKobo >= 0 ? "var(--teal-dark)" : "var(--danger)", fontWeight: 700 }}>
                          {formatNaira(p.profitKobo, currency)}
                        </td>
                        <td>{m}%</td>
                        <td>{p.stockLeft}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </article>

        <article className="panel" style={{ padding: 22 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <div>
              <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Slow &amp; Tied-Up Stock</h3>
              <p style={{ color: "var(--muted)", fontSize: 12 }}>
                In-stock items with 0 sales ({periodLabel}) · {formatNaira(slowStockInfo.totalTiedKobo, currency)} tied up
              </p>
            </div>
          </div>

          {slowStockInfo.slowItems.length === 0 ? (
            <div className="empty-panel compact">
              <Check size={22} style={{ color: "var(--teal)" }} />
              <strong>Every in-stock product is moving!</strong>
              <span>Zero stagnant capital in this period.</span>
            </div>
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              {slowStockInfo.slowItems.slice(0, 8).map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "10px 12px",
                    background: "#faf9f6",
                    border: "1px solid var(--line)",
                    borderRadius: 8,
                    fontSize: 13,
                  }}
                >
                  <div>
                    <strong style={{ display: "block" }}>{item.name}</strong>
                    <span style={{ fontSize: 11.5, color: "var(--muted)" }}>
                      {item.sku} · {item.stock_on_hand} units left
                    </span>
                  </div>
                  <strong style={{ color: "#b45309" }}>{formatNaira(item.tiedUpKobo, currency)}</strong>
                </div>
              ))}
            </div>
          )}
        </article>
      </div>
    </AppShell>
  );
}
