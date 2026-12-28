"use client";

import {
  ArrowDownToLine,
  Calculator,
  Check,
  Copy,
  Edit3,
  Landmark,
  LoaderCircle,
  MessageCircle,
  Percent,
  PieChart,
  Plus,
  Trash2,
  TrendingUp,
  Users,
  Wallet,
  X,
} from "lucide-react";
import React, { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { openWhatsAppWithText } from "../../lib/receipts";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";
import { useWorkspace } from "../../lib/workspace-context";

type ReturnModel = "PROFIT_SHARE" | "FIXED_RATE";
type ProfitPeriod = "ALL" | "THIS_MONTH" | "30D" | "7D";

interface InvestorRecord {
  id: string;
  name: string;
  phone: string;
  principalNaira: number;
  investedDate: string;
  returnModel: ReturnModel;
  /** For PROFIT_SHARE: % of their capital pool's net profit allocated to investor (e.g. 50%). For FIXED_RATE: monthly % return (e.g. 10%). */
  ratePercent: number;
  paidOutNaira: number;
  notes: string;
}

interface OrderRow {
  id: string;
  sale_date: string;
  net_total: number;
  sales_order_items: Array<{
    quantity: number;
    unit_cogs_snapshot: number;
  }>;
}

interface CashRow {
  entry_date: string;
  entry_type: "CAPITAL_IN" | "OWNER_DRAWING" | "OPEX" | "OTHER_INCOME";
  amount: number;
}

function getLocalIsoDate(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function shiftIsoDate(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return getLocalIsoDate(dt);
}

function formatMoney(naira: number, currency = "NGN") {
  return `${currency} ${Math.round(naira).toLocaleString("en-NG")}`;
}

export default function InvestorsPage() {
  const { workspace, workspaceId, currency } = useWorkspace();

  const [investors, setInvestors] = useState<InvestorRecord[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [cashEntries, setCashEntries] = useState<CashRow[]>([]);
  const [inventoryValueNaira, setInventoryValueNaira] = useState(0);
  const [loading, setLoading] = useState(true);
  const [todayIso, setTodayIso] = useState("");
  const [period, setPeriod] = useState<ProfitPeriod>("THIS_MONTH");

  // What-If Calculator State
  const [calcAmount, setCalcAmount] = useState("100000");
  const [calcModel, setCalcModel] = useState<ReturnModel>("PROFIT_SHARE");
  const [calcRate, setCalcRate] = useState("50");

  // Add/Edit Investor Modal
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formAmount, setFormAmount] = useState("");
  const [formDate, setFormDate] = useState("");
  const [formModel, setFormModel] = useState<ReturnModel>("PROFIT_SHARE");
  const [formRate, setFormRate] = useState("50");
  const [formNotes, setFormNotes] = useState("");
  const [syncToCashbook, setSyncToCashbook] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Payout Modal
  const [payoutTarget, setPayoutTarget] = useState<InvestorRecord | null>(null);
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutSyncCashbook, setPayoutSyncCashbook] = useState(true);
  const [payoutBusy, setPayoutBusy] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const iso = getLocalIsoDate();
    setTodayIso(iso);
    setFormDate(iso);
  }, []);

  const storageKey = workspaceId ? `ria-investors-${workspaceId}` : "";

  const persistInvestors = useCallback(
    (next: InvestorRecord[]) => {
      setInvestors(next);
      if (storageKey && typeof window !== "undefined") {
        localStorage.setItem(storageKey, JSON.stringify(next));
      }
    },
    [storageKey]
  );

  const loadData = useCallback(async () => {
    if (!workspaceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(`ria-investors-${workspaceId}`);
        if (raw) setInvestors(JSON.parse(raw) as InvestorRecord[]);
        else setInvestors([]);
      } catch {
        setInvestors([]);
      }
    }

    const client = getSupabaseBrowserClient();
    if (!client) {
      setLoading(false);
      return;
    }

    const [{ data: ordData }, { data: cashData }, { data: invData }] = await Promise.all([
      client
        .from("sales_orders")
        .select("id, sale_date, net_total, sales_order_items(quantity, unit_cogs_snapshot)")
        .eq("workspace_id", workspaceId)
        .eq("is_voided", false),
      client
        .from("cashbook_entries")
        .select("entry_date, entry_type, amount")
        .eq("workspace_id", workspaceId)
        .eq("is_voided", false),
      client.rpc("get_workspace_inventory_valuation", { target_workspace: workspaceId }),
    ]);

    setOrders((ordData ?? []) as unknown as OrderRow[]);
    setCashEntries((cashData ?? []) as CashRow[]);
    const invKobo = ((invData ?? []) as Array<{ inventory_value: number }>).reduce(
      (s, r) => s + Number(r.inventory_value || 0),
      0
    );
    setInventoryValueNaira(invKobo / 100);
    setLoading(false);
  }, [workspaceId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Business Financial Metrics
  const businessMetrics = useMemo(() => {
    let liquidCashKobo = 0;
    let totalOpexAllKobo = 0;
    for (const c of cashEntries) {
      if (c.entry_type === "CAPITAL_IN" || c.entry_type === "OTHER_INCOME") liquidCashKobo += Number(c.amount || 0);
      if (c.entry_type === "OPEX" || c.entry_type === "OWNER_DRAWING") liquidCashKobo -= Number(c.amount || 0);
      if (c.entry_type === "OPEX") totalOpexAllKobo += Number(c.amount || 0);
    }

    const calcPeriodProfit = (startIso: string) => {
      let netRevKobo = 0;
      let cogsKobo = 0;
      for (const o of orders) {
        if (startIso && o.sale_date.slice(0, 10) < startIso) continue;
        netRevKobo += Number(o.net_total || 0);
        for (const it of o.sales_order_items || []) {
          cogsKobo += Number(it.quantity || 0) * Number(it.unit_cogs_snapshot || 0);
        }
      }
      let opexKobo = 0;
      for (const c of cashEntries) {
        if (c.entry_type !== "OPEX") continue;
        if (startIso && c.entry_date.slice(0, 10) < startIso) continue;
        opexKobo += Number(c.amount || 0);
      }
      return (netRevKobo - cogsKobo - opexKobo) / 100;
    };

    const allTimeNetProfit = calcPeriodProfit("");
    const monthStart = todayIso ? `${todayIso.slice(0, 7)}-01` : "";
    const monthNetProfit = calcPeriodProfit(monthStart);
    const last30NetProfit = todayIso ? calcPeriodProfit(shiftIsoDate(todayIso, -30)) : allTimeNetProfit;
    const last7NetProfit = todayIso ? calcPeriodProfit(shiftIsoDate(todayIso, -7)) : 0;

    // Estimate active months from earliest order
    const dates = orders.map((o) => o.sale_date.slice(0, 10)).sort();
    let activeDays = 30;
    if (dates.length > 0 && todayIso) {
      const first = new Date(`${dates[0]}T00:00:00`);
      const now = new Date(`${todayIso}T00:00:00`);
      activeDays = Math.max(7, Math.round((now.getTime() - first.getTime()) / 86400000) + 1);
    }
    const avgMonthlyNetProfit = Math.max(0, (allTimeNetProfit / activeDays) * 30);
    const avgWeeklyNetProfit = Math.max(0, (allTimeNetProfit / activeDays) * 7);
    const avgYearlyNetProfit = Math.max(0, (allTimeNetProfit / activeDays) * 365);

    const periodNetProfit =
      period === "ALL"
        ? allTimeNetProfit
        : period === "THIS_MONTH"
          ? monthNetProfit
          : period === "30D"
            ? last30NetProfit
            : last7NetProfit;

    const totalBusinessEquityNaira = Math.max(0, liquidCashKobo / 100) + inventoryValueNaira;

    return {
      liquidCashNaira: liquidCashKobo / 100,
      totalOpexAllNaira: totalOpexAllKobo / 100,
      totalBusinessEquityNaira,
      periodNetProfit,
      allTimeNetProfit,
      avgWeeklyNetProfit,
      avgMonthlyNetProfit,
      avgYearlyNetProfit,
    };
  }, [cashEntries, orders, inventoryValueNaira, todayIso, period]);

  const totalInvestorCapital = useMemo(
    () => investors.reduce((s, inv) => s + Number(inv.principalNaira || 0), 0),
    [investors]
  );

  // Total Capital Pool = max(Business Equity, Total Investor Capital) so ownership shares never exceed 100%
  const capitalPoolBase = Math.max(businessMetrics.totalBusinessEquityNaira, totalInvestorCapital, 1);

  const totalDistributed = useMemo(
    () => investors.reduce((s, inv) => s + Number(inv.paidOutNaira || 0), 0),
    [investors]
  );

  // Helper: compute earned profit for an investor in selected period
  function computeInvestorEarned(inv: InvestorRecord): {
    poolSharePct: number;
    earnedPeriodNaira: number;
    estWeeklyNaira: number;
    estMonthlyNaira: number;
    estYearlyNaira: number;
  } {
    const poolSharePct = (inv.principalNaira / capitalPoolBase) * 100;
    if (inv.returnModel === "FIXED_RATE") {
      const monthly = inv.principalNaira * (inv.ratePercent / 100);
      const weekly = monthly / 4.33;
      const yearly = monthly * 12;
      const earnedPeriod =
        period === "7D" ? weekly : period === "ALL" ? monthly * 3 : monthly;
      return {
        poolSharePct,
        earnedPeriodNaira: earnedPeriod,
        estWeeklyNaira: weekly,
        estMonthlyNaira: monthly,
        estYearlyNaira: yearly,
      };
    }

    // PROFIT_SHARE: Actual Period Net Profit * Capital Share % * Investor Profit-Share Ratio %
    const ratio = inv.ratePercent / 100;
    const shareFrac = inv.principalNaira / capitalPoolBase;
    return {
      poolSharePct,
      earnedPeriodNaira: Math.max(0, businessMetrics.periodNetProfit * shareFrac * ratio),
      estWeeklyNaira: Math.max(0, businessMetrics.avgWeeklyNetProfit * shareFrac * ratio),
      estMonthlyNaira: Math.max(0, businessMetrics.avgMonthlyNetProfit * shareFrac * ratio),
      estYearlyNaira: Math.max(0, businessMetrics.avgYearlyNetProfit * shareFrac * ratio),
    };
  }

  // What-If Calculator Projections
  const whatIf = useMemo(() => {
    const amt = Math.max(0, Number(calcAmount || 0));
    const rate = Math.max(0, Number(calcRate || 0));
    const newPool = capitalPoolBase + amt;
    const shareFrac = newPool > 0 ? amt / newPool : 0;
    const sharePct = shareFrac * 100;

    if (calcModel === "FIXED_RATE") {
      const monthly = amt * (rate / 100);
      const weekly = monthly / 4.33;
      const yearly = monthly * 12;
      return {
        sharePct,
        weeklyLow: weekly,
        weeklyHigh: weekly,
        monthlyLow: monthly,
        monthlyHigh: monthly,
        yearlyLow: yearly,
        yearlyHigh: yearly,
        worthInYear: amt + yearly,
      };
    }

    const ratio = rate / 100;
    const estWeekly = Math.max(0, businessMetrics.avgWeeklyNetProfit * shareFrac * ratio);
    const estMonthly = Math.max(0, businessMetrics.avgMonthlyNetProfit * shareFrac * ratio);
    const estYearly = Math.max(0, businessMetrics.avgYearlyNetProfit * shareFrac * ratio);

    return {
      sharePct,
      weeklyLow: estWeekly * 0.85,
      weeklyHigh: estWeekly * 1.15,
      monthlyLow: estMonthly * 0.85,
      monthlyHigh: estMonthly * 1.15,
      yearlyLow: estYearly * 0.85,
      yearlyHigh: estYearly * 1.15,
      worthInYear: amt + estYearly,
    };
  }, [calcAmount, calcModel, calcRate, capitalPoolBase, businessMetrics]);

  function openAddModal() {
    setEditingId(null);
    setFormName("");
    setFormPhone("");
    setFormAmount("");
    setFormDate(todayIso || getLocalIsoDate());
    setFormModel("PROFIT_SHARE");
    setFormRate("50");
    setFormNotes("");
    setSyncToCashbook(true);
    setError("");
    setShowModal(true);
  }

  function openEditModal(inv: InvestorRecord) {
    setEditingId(inv.id);
    setFormName(inv.name);
    setFormPhone(inv.phone);
    setFormAmount(String(inv.principalNaira));
    setFormDate(inv.investedDate);
    setFormModel(inv.returnModel);
    setFormRate(String(inv.ratePercent));
    setFormNotes(inv.notes);
    setSyncToCashbook(false);
    setError("");
    setShowModal(true);
  }

  async function handleSaveInvestor(e: FormEvent) {
    e.preventDefault();
    const principal = Number(formAmount);
    const rate = Number(formRate);
    if (!formName.trim()) {
      setError("Investor name is required.");
      return;
    }
    if (!Number.isFinite(principal) || principal <= 0) {
      setError("Investment amount must be greater than zero.");
      return;
    }
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      setError("Share / rate percentage must be between 0 and 100.");
      return;
    }

    setSaving(true);
    setError("");

    if (!editingId && syncToCashbook && workspaceId) {
      const client = getSupabaseBrowserClient();
      if (client) {
        const { error: cbErr } = await client.from("cashbook_entries").insert({
          workspace_id: workspaceId,
          entry_date: formDate || getLocalIsoDate(),
          entry_type: "CAPITAL_IN",
          category: `Investor Capital (${formName.trim()})`,
          amount: Math.round(principal * 100),
          payment_method: "BANK_TRANSFER",
          notes: formNotes.trim() || `${formModel === "PROFIT_SHARE" ? "Profit-share" : "Fixed rate"} capital injection`,
        });
        if (cbErr) {
          setError(cbErr.message);
          setSaving(false);
          return;
        }
      }
    }

    if (editingId) {
      persistInvestors(
        investors.map((inv) =>
          inv.id === editingId
            ? {
                ...inv,
                name: formName.trim(),
                phone: formPhone.trim(),
                principalNaira: principal,
                investedDate: formDate || getLocalIsoDate(),
                returnModel: formModel,
                ratePercent: rate,
                notes: formNotes.trim(),
              }
            : inv
        )
      );
    } else {
      const created: InvestorRecord = {
        id: `inv-${Date.now()}`,
        name: formName.trim(),
        phone: formPhone.trim(),
        principalNaira: principal,
        investedDate: formDate || getLocalIsoDate(),
        returnModel: formModel,
        ratePercent: rate,
        paidOutNaira: 0,
        notes: formNotes.trim(),
      };
      persistInvestors([created, ...investors]);
    }

    setSaving(false);
    setShowModal(false);
    if (!editingId && syncToCashbook) void loadData();
  }

  async function handleRecordPayout(e: FormEvent) {
    e.preventDefault();
    if (!payoutTarget) return;
    const amt = Number(payoutAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    setPayoutBusy(true);

    if (payoutSyncCashbook && workspaceId) {
      const client = getSupabaseBrowserClient();
      if (client) {
        await client.from("cashbook_entries").insert({
          workspace_id: workspaceId,
          entry_date: getLocalIsoDate(),
          entry_type: "OWNER_DRAWING",
          category: `Investor Payout (${payoutTarget.name})`,
          amount: Math.round(amt * 100),
          payment_method: "BANK_TRANSFER",
          notes: "Profit distribution payout",
        });
      }
    }

    persistInvestors(
      investors.map((inv) =>
        inv.id === payoutTarget.id
          ? { ...inv, paidOutNaira: Number(inv.paidOutNaira || 0) + amt }
          : inv
      )
    );
    setPayoutBusy(false);
    setPayoutTarget(null);
    setPayoutAmount("");
    if (payoutSyncCashbook) void loadData();
  }

  function buildStatementText(inv: InvestorRecord) {
    const calc = computeInvestorEarned(inv);
    const modelDesc =
      inv.returnModel === "PROFIT_SHARE"
        ? `Profit-Share Pool (${inv.ratePercent}% of capital share's actual net profit)`
        : `Fixed Rate (${inv.ratePercent}% per month)`;
    return [
      `📊 *${(workspace?.business_name || "RIA Ledger").toUpperCase()} — Investor Statement*`,
      `━━━━━━━━━━━━━━━━━━━━`,
      `👤 Investor: *${inv.name}*`,
      `💰 Capital Invested: *${formatMoney(inv.principalNaira, currency)}*`,
      `📈 Business Pool Share: *${calc.poolSharePct.toFixed(1)}%*`,
      `🤝 Return Model: ${modelDesc}`,
      `━━━━━━━━━━━━━━━━━━━━`,
      `• Period Earned Return: *${formatMoney(calc.earnedPeriodNaira, currency)}*`,
      `• Estimated Monthly Range: ${formatMoney(calc.estMonthlyNaira * 0.85, currency)} – ${formatMoney(calc.estMonthlyNaira * 1.15, currency)}`,
      `• Paid Out to Date: ${formatMoney(inv.paidOutNaira, currency)}`,
      `• Current Net Worth (Principal + Unpaid): *${formatMoney(inv.principalNaira + Math.max(0, calc.earnedPeriodNaira - inv.paidOutNaira), currency)}*`,
    ].join("\n");
  }

  return (
    <AppShell
      pageTitle="Investors & Profit Sharing"
      pageKicker={workspace?.business_name ? `${workspace.business_name} · Capital & ROI` : "Capital & ROI"}
      actions={
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as ProfitPeriod)}
            style={{ fontSize: 13, width: "auto" }}
          >
            <option value="THIS_MONTH">This Month</option>
            <option value="30D">Last 30 Days</option>
            <option value="7D">Last 7 Days</option>
            <option value="ALL">All Time</option>
          </select>
          <button type="button" className="primary-button" onClick={openAddModal}>
            <Plus size={16} /> Add Investor / Capital
          </button>
        </div>
      }
    >
      {/* KPI Summary Strip */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(215px, 1fr))", gap: 14, marginBottom: 20 }}>
        <article className="panel" style={{ padding: "16px 18px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5, color: "var(--muted)", marginBottom: 6 }}>
            <span>Investor capital raised</span>
            <Landmark size={17} style={{ color: "var(--teal)" }} />
          </div>
          <strong style={{ fontSize: 22, display: "block" }}>{formatMoney(totalInvestorCapital, currency)}</strong>
          <p style={{ fontSize: 12, color: "var(--muted)", margin: "4px 0 0" }}>{investors.length} active investor(s)</p>
        </article>

        <article className="panel" style={{ padding: "16px 18px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5, color: "var(--muted)", marginBottom: 6 }}>
            <span>Business valuation pool</span>
            <Wallet size={17} style={{ color: "#0369a1" }} />
          </div>
          <strong style={{ fontSize: 22, display: "block" }}>{formatMoney(businessMetrics.totalBusinessEquityNaira, currency)}</strong>
          <p style={{ fontSize: 12, color: "var(--muted)", margin: "4px 0 0" }}>Liquid cash + stock value</p>
        </article>

        <article className="panel" style={{ padding: "16px 18px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5, color: "var(--muted)", marginBottom: 6 }}>
            <span>Actual net profit (period)</span>
            <TrendingUp size={17} style={{ color: "var(--teal)" }} />
          </div>
          <strong style={{ fontSize: 22, display: "block", color: businessMetrics.periodNetProfit >= 0 ? "var(--teal-dark)" : "var(--danger)" }}>
            {formatMoney(businessMetrics.periodNetProfit, currency)}
          </strong>
          <p style={{ fontSize: 12, color: "var(--muted)", margin: "4px 0 0" }}>
            Avg/month: {formatMoney(businessMetrics.avgMonthlyNetProfit, currency)}
          </p>
        </article>

        <article className="panel" style={{ padding: "16px 18px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5, color: "var(--muted)", marginBottom: 6 }}>
            <span>Profit paid out</span>
            <ArrowDownToLine size={17} style={{ color: "#b45309" }} />
          </div>
          <strong style={{ fontSize: 22, display: "block" }}>{formatMoney(totalDistributed, currency)}</strong>
          <p style={{ fontSize: 12, color: "var(--muted)", margin: "4px 0 0" }}>Distributed to investors</p>
        </article>
      </div>

      {/* Transparent "What-If" Investment & ROI Calculator */}
      <section className="panel" style={{ padding: 24, marginBottom: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
          <div style={{ width: 38, height: 38, borderRadius: 9, background: "#edf7f4", color: "var(--teal)", display: "grid", placeItems: "center" }}>
            <Calculator size={20} />
          </div>
          <div>
            <h2 style={{ fontFamily: "Georgia, serif", fontSize: 19, margin: 0 }}>
              Transparent Investment &amp; Profit-Share Simulator
            </h2>
            <p style={{ fontSize: 12.5, color: "var(--muted)", margin: 0 }}>
              See what any investment amount is worth in your business and its projected weekly, monthly &amp; yearly return based on live store performance.
            </p>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 20, alignItems: "start" }}>
          <div style={{ display: "grid", gap: 14 }}>
            <div className="form-group">
              <label>If an investor brings ({currency})</label>
              <input
                type="number"
                min="0"
                value={calcAmount}
                onChange={(e) => setCalcAmount(e.target.value)}
                placeholder="100000"
              />
            </div>

            <div className="form-group">
              <label>Return / Profit-Sharing Model</label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <button
                  type="button"
                  onClick={() => {
                    setCalcModel("PROFIT_SHARE");
                    if (calcRate === "10") setCalcRate("50");
                  }}
                  style={{
                    padding: 12,
                    borderRadius: 8,
                    border: `1.5px solid ${calcModel === "PROFIT_SHARE" ? "var(--teal)" : "var(--line)"}`,
                    background: calcModel === "PROFIT_SHARE" ? "#edf7f4" : "#fff",
                    textAlign: "left",
                    cursor: "pointer",
                  }}
                >
                  <strong style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                    <PieChart size={14} color="var(--teal)" /> Profit-Share Pool
                  </strong>
                  <span style={{ display: "block", fontSize: 11.5, color: "var(--muted)", marginTop: 3 }}>
                    Divides actual net profit generated (no fixed rate)
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCalcModel("FIXED_RATE");
                    if (calcRate === "50") setCalcRate("10");
                  }}
                  style={{
                    padding: 12,
                    borderRadius: 8,
                    border: `1.5px solid ${calcModel === "FIXED_RATE" ? "var(--teal)" : "var(--line)"}`,
                    background: calcModel === "FIXED_RATE" ? "#edf7f4" : "#fff",
                    textAlign: "left",
                    cursor: "pointer",
                  }}
                >
                  <strong style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                    <Percent size={14} color="#0369a1" /> Fixed Percentage
                  </strong>
                  <span style={{ display: "block", fontSize: 11.5, color: "var(--muted)", marginTop: 3 }}>
                    Agreed fixed % return per month on capital
                  </span>
                </button>
              </div>
            </div>

            <div className="form-group">
              <label>
                {calcModel === "PROFIT_SHARE"
                  ? "Investor's Share of Profit Generated by Their Capital (%)"
                  : "Agreed Monthly Fixed Return (%)"}
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={calcRate}
                onChange={(e) => setCalcRate(e.target.value)}
              />
              <small style={{ fontSize: 11.5, color: "var(--muted)" }}>
                {calcModel === "PROFIT_SHARE"
                  ? "Example: 50% means 50/50 split of the actual profit earned by their capital share."
                  : "Example: 10% pays 10% of their invested capital each month."}
              </small>
            </div>
          </div>

          {/* Live Projection Output Card */}
          <div style={{ background: "#17211f", color: "#ffffff", borderRadius: 12, padding: 22 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <span style={{ fontSize: 11, letterSpacing: "0.08em", color: "#b7eee5", fontWeight: 700 }}>
                LIVE TRANSPARENT PROJECTION
              </span>
              <span style={{ background: "rgba(183, 238, 229, 0.16)", color: "#b7eee5", fontSize: 11.5, padding: "3px 10px", borderRadius: 999, fontWeight: 700 }}>
                {whatIf.sharePct.toFixed(1)}% of Capital Pool
              </span>
            </div>

            <div style={{ display: "grid", gap: 10, marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13.5, padding: "8px 0", borderBottom: "1px solid rgba(255,255,255,0.1)" }}>
                <span style={{ color: "#cbd5d1" }}>Weekly est. return</span>
                <strong>
                  {calcModel === "FIXED_RATE"
                    ? formatMoney(whatIf.weeklyLow, currency)
                    : `${formatMoney(whatIf.weeklyLow, currency)} – ${formatMoney(whatIf.weeklyHigh, currency)}`}
                </strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, padding: "8px 0", borderBottom: "1px solid rgba(255,255,255,0.1)" }}>
                <span style={{ color: "#cbd5d1" }}>Monthly est. return</span>
                <strong style={{ color: "#6ee7b7" }}>
                  {calcModel === "FIXED_RATE"
                    ? formatMoney(whatIf.monthlyLow, currency)
                    : `${formatMoney(whatIf.monthlyLow, currency)} – ${formatMoney(whatIf.monthlyHigh, currency)}`}
                </strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, padding: "8px 0", borderBottom: "1px solid rgba(255,255,255,0.1)" }}>
                <span style={{ color: "#cbd5d1" }}>Yearly est. return</span>
                <strong style={{ color: "#6ee7b7" }}>
                  {calcModel === "FIXED_RATE"
                    ? formatMoney(whatIf.yearlyLow, currency)
                    : `${formatMoney(whatIf.yearlyLow, currency)} – ${formatMoney(whatIf.yearlyHigh, currency)}`}
                </strong>
              </div>
            </div>

            <div style={{ background: "rgba(255,255,255,0.08)", borderRadius: 9, padding: "12px 14px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 12.5, color: "#dce6e3" }}>Projected 12-Month Value</span>
              <strong style={{ fontSize: 18, color: "#ffffff" }}>{formatMoney(whatIf.worthInYear, currency)}</strong>
            </div>
          </div>
        </div>
      </section>

      {/* Investor Directory */}
      <section className="panel" style={{ padding: 0 }}>
        <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--line)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div>
            <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Active Investors &amp; Capital Ledger</h3>
            <p style={{ color: "var(--muted)", fontSize: 12 }}>
              Track every investor&apos;s principal, share model, earned profit, and payouts
            </p>
          </div>
          <button type="button" className="outline-button" onClick={openAddModal}>
            <Plus size={15} /> Record new investor
          </button>
        </div>

        {loading ? (
          <div className="empty-panel compact">
            <LoaderCircle size={20} className="spin" />
            <span>Loading live business profit &amp; investor records…</span>
          </div>
        ) : investors.length === 0 ? (
          <div className="empty-panel" style={{ padding: "44px 20px" }}>
            <Users size={32} style={{ color: "var(--teal)" }} />
            <strong>No investors recorded yet</strong>
            <span>Add an investor using either Profit-Share Pool or Fixed Percentage returns to track capital and payouts transparently.</span>
            <button type="button" className="primary-button" style={{ marginTop: 14 }} onClick={openAddModal}>
              <Plus size={16} /> Add first investor
            </button>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 12, padding: 18 }}>
            {investors.map((inv) => {
              const calc = computeInvestorEarned(inv);
              const unpaidProfit = Math.max(0, calc.earnedPeriodNaira - inv.paidOutNaira);
              return (
                <article
                  key={inv.id}
                  style={{
                    border: "1px solid var(--line)",
                    background: "#faf9f6",
                    borderRadius: 10,
                    padding: 18,
                    display: "grid",
                    gap: 12,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <strong style={{ fontSize: 16 }}>{inv.name}</strong>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: "2px 9px",
                            borderRadius: 999,
                            background: inv.returnModel === "PROFIT_SHARE" ? "#d1fae5" : "#dbeafe",
                            color: inv.returnModel === "PROFIT_SHARE" ? "#065f46" : "#1e40af",
                          }}
                        >
                          {inv.returnModel === "PROFIT_SHARE"
                            ? `Profit-Share Pool (${inv.ratePercent}% split)`
                            : `Fixed Rate (${inv.ratePercent}%/mo)`}
                        </span>
                        <span style={{ fontSize: 11.5, color: "var(--muted)" }}>
                          Since {inv.investedDate} {inv.phone ? `· ${inv.phone}` : ""}
                        </span>
                      </div>
                      {inv.notes && (
                        <p style={{ fontSize: 12.5, color: "var(--muted)", margin: "4px 0 0" }}>{inv.notes}</p>
                      )}
                    </div>

                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="primary-button"
                        style={{ padding: "6px 11px", fontSize: 12 }}
                        onClick={() => {
                          setPayoutTarget(inv);
                          setPayoutAmount(String(Math.round(unpaidProfit)));
                        }}
                      >
                        Record Payout
                      </button>
                      <button
                        type="button"
                        className="outline-button"
                        style={{ padding: "6px 10px", fontSize: 12 }}
                        onClick={() => openWhatsAppWithText(buildStatementText(inv), inv.phone)}
                      >
                        <MessageCircle size={13} /> WhatsApp
                      </button>
                      <button
                        type="button"
                        className="outline-button"
                        style={{ padding: "6px 10px", fontSize: 12 }}
                        onClick={() => {
                          navigator.clipboard.writeText(buildStatementText(inv));
                          setCopiedId(inv.id);
                          setTimeout(() => setCopiedId(null), 2000);
                        }}
                      >
                        {copiedId === inv.id ? <Check size={13} /> : <Copy size={13} />}
                        {copiedId === inv.id ? "Copied" : "Copy"}
                      </button>
                      <button
                        type="button"
                        className="outline-button"
                        style={{ padding: "6px 9px", fontSize: 12 }}
                        onClick={() => openEditModal(inv)}
                      >
                        <Edit3 size={13} />
                      </button>
                      <button
                        type="button"
                        className="outline-button"
                        style={{ padding: "6px 9px", fontSize: 12, color: "var(--danger)", borderColor: "#fecaca" }}
                        onClick={() => persistInvestors(investors.filter((x) => x.id !== inv.id))}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
                    <div>
                      <span style={{ display: "block", fontSize: 11, color: "var(--muted)" }}>Invested Principal</span>
                      <strong style={{ fontSize: 15 }}>{formatMoney(inv.principalNaira, currency)}</strong>
                    </div>
                    <div>
                      <span style={{ display: "block", fontSize: 11, color: "var(--muted)" }}>Capital Pool Share</span>
                      <strong style={{ fontSize: 15 }}>{calc.poolSharePct.toFixed(1)}%</strong>
                    </div>
                    <div>
                      <span style={{ display: "block", fontSize: 11, color: "var(--muted)" }}>Period Earned Profit</span>
                      <strong style={{ fontSize: 15, color: "var(--teal-dark)" }}>
                        +{formatMoney(calc.earnedPeriodNaira, currency)}
                      </strong>
                    </div>
                    <div>
                      <span style={{ display: "block", fontSize: 11, color: "var(--muted)" }}>Est. Monthly Range</span>
                      <strong style={{ fontSize: 13.5 }}>
                        {inv.returnModel === "FIXED_RATE"
                          ? formatMoney(calc.estMonthlyNaira, currency)
                          : `${formatMoney(calc.estMonthlyNaira * 0.85, currency)}–${formatMoney(calc.estMonthlyNaira * 1.15, currency)}`}
                      </strong>
                    </div>
                    <div>
                      <span style={{ display: "block", fontSize: 11, color: "var(--muted)" }}>Paid Out</span>
                      <strong style={{ fontSize: 15 }}>{formatMoney(inv.paidOutNaira, currency)}</strong>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Add / Edit Investor Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
            <div className="modal-header">
              <div>
                <span className="eyebrow">Investor Capital</span>
                <h3>{editingId ? "Edit Investor Agreement" : "Add New Investor"}</h3>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setShowModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveInvestor} style={{ display: "grid", gap: 12 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label>Investor Name</label>
                  <input type="text" value={formName} onChange={(e) => setFormName(e.target.value)} required placeholder="e.g. Alhaji Musa" />
                </div>
                <div className="form-group">
                  <label>Phone / WhatsApp</label>
                  <input type="tel" value={formPhone} onChange={(e) => setFormPhone(e.target.value)} placeholder="080..." />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label>Invested Amount ({currency})</label>
                  <input type="number" min="1" value={formAmount} onChange={(e) => setFormAmount(e.target.value)} required placeholder="100000" />
                </div>
                <div className="form-group">
                  <label>Date Invested</label>
                  <input type="date" value={formDate} onChange={(e) => setFormDate(e.target.value)} required />
                </div>
              </div>

              <div className="form-group">
                <label>Return Model</label>
                <select
                  value={formModel}
                  onChange={(e) => {
                    const m = e.target.value as ReturnModel;
                    setFormModel(m);
                    setFormRate(m === "PROFIT_SHARE" ? "50" : "10");
                  }}
                >
                  <option value="PROFIT_SHARE">Profit-Share Pool (Divides actual net profit generated)</option>
                  <option value="FIXED_RATE">Fixed Percentage Return (Fixed % per month)</option>
                </select>
              </div>

              <div className="form-group">
                <label>
                  {formModel === "PROFIT_SHARE"
                    ? "Investor's Profit-Share Split (%)"
                    : "Fixed Monthly Return Rate (%)"}
                </label>
                <input type="number" min="0" max="100" step="0.5" value={formRate} onChange={(e) => setFormRate(e.target.value)} required />
              </div>

              <div className="form-group">
                <label>Agreement Notes</label>
                <input type="text" value={formNotes} onChange={(e) => setFormNotes(e.target.value)} placeholder="Optional terms or payout schedule" />
              </div>

              {!editingId && (
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={syncToCashbook}
                    onChange={(e) => setSyncToCashbook(e.target.checked)}
                    style={{ width: 16, height: 16 }}
                  />
                  Add this capital directly to Business Liquid Cash (Cashbook)
                </label>
              )}

              {error && <p className="login-error">{error}</p>}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 6 }}>
                <button type="button" className="outline-button" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="primary-button" disabled={saving}>
                  {saving ? <LoaderCircle size={15} className="spin" /> : null}
                  {saving ? "Saving…" : editingId ? "Save changes" : "Save investor"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payout Modal */}
      {payoutTarget && (
        <div className="modal-overlay" onClick={() => setPayoutTarget(null)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <div>
                <span className="eyebrow">Profit Distribution</span>
                <h3>Pay {payoutTarget.name}</h3>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setPayoutTarget(null)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleRecordPayout} style={{ display: "grid", gap: 12 }}>
              <div className="form-group">
                <label>Payout Amount ({currency})</label>
                <input type="number" min="1" value={payoutAmount} onChange={(e) => setPayoutAmount(e.target.value)} required />
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={payoutSyncCashbook}
                  onChange={(e) => setPayoutSyncCashbook(e.target.checked)}
                  style={{ width: 16, height: 16 }}
                />
                Deduct payout from Business Liquid Cash (Cashbook)
              </label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 6 }}>
                <button type="button" className="outline-button" onClick={() => setPayoutTarget(null)}>Cancel</button>
                <button type="submit" className="primary-button" disabled={payoutBusy}>
                  {payoutBusy ? <LoaderCircle size={15} className="spin" /> : null}
                  Confirm Payout
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
