"use client";

import { jsPDF } from "jspdf";
import {
  CalendarDays,
  FileSpreadsheet,
  FileText,
  LoaderCircle,
  Package,
  TrendingUp,
} from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import * as XLSX from "xlsx";
import { AppShell } from "../../components/AppShell";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";
import { useWorkspace } from "../../lib/workspace-context";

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

interface InvRow {
  category: string;
  units: number;
  inventory_value: number;
  average_selling_price: number;
  estimated_margin_percent: number;
}

function formatNaira(kobo: number, currency = "NGN") {
  return `${currency} ${(kobo / 100).toLocaleString("en-NG", { minimumFractionDigits: 0 })}`;
}

function getLocalIso(deltaDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + deltaDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function ReportsPage() {
  const { workspace, workspaceId, currency } = useWorkspace();

  const [pnl, setPnl] = useState<PnlRow | null>(null);
  const [inventory, setInventory] = useState<InvRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const loadReport = useCallback(
    async (periodFrom: string, periodTo: string) => {
      if (!workspaceId) {
        setLoading(false);
        return;
      }
      if (!periodFrom || !periodTo) return;

      setLoading(true);
      setError("");
      const client = getSupabaseBrowserClient();
      if (!client) {
        setLoading(false);
        return;
      }

      const [{ data: pnlData }, { data: invData }] = await Promise.all([
        client.rpc("get_workspace_pnl", { target_workspace: workspaceId, period_start: periodFrom, period_end: periodTo }),
        client.rpc("get_workspace_inventory_valuation", { target_workspace: workspaceId }),
      ]);

      if (pnlData && (pnlData as PnlRow[]).length > 0) setPnl((pnlData as PnlRow[])[0]);
      if (invData) setInventory(invData as InvRow[]);
      setLoading(false);
    },
    [workspaceId]
  );

  useEffect(() => {
    const start = "2020-01-01";
    const end = getLocalIso(0);
    setFrom(start);
    setTo(end);
    void loadReport(start, end);
  }, [loadReport]);

  const totalInventoryValue = inventory.reduce((s, r) => s + r.inventory_value, 0);

  function downloadWorkbook() {
    const wb = XLSX.utils.book_new();

    const pnlData = [
      ["RIA Ledger — Investor Report Pack"],
      [`Workspace: ${workspace?.business_name || workspaceId}`],
      [`Period: ${from} to ${to}`],
      [],
      ["Metric", "Amount (Kobo)", "Amount (NGN)"],
      ["Gross sales", pnl?.gross_sales || 0, formatNaira(pnl?.gross_sales || 0, currency)],
      ["Discounts given", pnl?.discounts || 0, formatNaira(pnl?.discounts || 0, currency)],
      ["Net revenue", pnl?.net_revenue || 0, formatNaira(pnl?.net_revenue || 0, currency)],
      ["COGS (landed)", pnl?.cogs || 0, formatNaira(pnl?.cogs || 0, currency)],
      ["Gross profit", pnl?.gross_profit || 0, formatNaira(pnl?.gross_profit || 0, currency)],
      ["Gross margin %", `${Number(pnl?.gross_margin_percent || 0).toFixed(2)}%`, ""],
      ["Operating expenses", pnl?.opex || 0, formatNaira(pnl?.opex || 0, currency)],
      ["Net profit", pnl?.net_profit || 0, formatNaira(pnl?.net_profit || 0, currency)],
      ["Units sold", pnl?.units_sold || 0, ""],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(pnlData), "P&L Summary");

    const invSheet = [
      ["Category", "Units", "Inventory Value (Kobo)", "Avg Selling Price (Kobo)", "Est. Margin %"],
      ...inventory.map((r) => [
        r.category,
        r.units,
        r.inventory_value,
        r.average_selling_price,
        `${Number(r.estimated_margin_percent).toFixed(2)}%`,
      ]),
      ["TOTAL", inventory.reduce((s, r) => s + r.units, 0), totalInventoryValue, "", ""],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(invSheet), "Inventory Valuation");

    XLSX.writeFile(wb, `ria-ledger-investor-pack-${from}-to-${to}.xlsx`);
  }

  function downloadPdf() {
    const pdf = new jsPDF();
    let y = 20;
    const line = (text: string, bold = false) => {
      pdf.setFont("helvetica", bold ? "bold" : "normal");
      pdf.setFontSize(bold ? 11 : 10);
      pdf.text(text, 20, y);
      y += 7;
    };

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(18);
    pdf.text("RIA Ledger — Investor Pack", 20, y);
    y += 10;

    pdf.setFontSize(10);
    pdf.setFont("helvetica", "normal");
    pdf.text(`Workspace: ${workspace?.business_name || workspaceId}`, 20, y);
    y += 6;
    pdf.text(`Reporting Period: ${from} to ${to}`, 20, y);
    y += 10;

    line("PROFIT & LOSS STATEMENT", true);
    y += 2;
    line(`Gross sales:          ${formatNaira(pnl?.gross_sales || 0, currency)}`);
    line(`Discounts given:      ${formatNaira(pnl?.discounts || 0, currency)}`);
    line(`Net revenue:          ${formatNaira(pnl?.net_revenue || 0, currency)}`);
    line(`Landed COGS:          ${formatNaira(pnl?.cogs || 0, currency)}`);
    line(`Gross profit:         ${formatNaira(pnl?.gross_profit || 0, currency)}`);
    line(`Gross margin:         ${Number(pnl?.gross_margin_percent || 0).toFixed(2)}%`);
    line(`Operating expenses:   ${formatNaira(pnl?.opex || 0, currency)}`);
    line(`NET PROFIT:           ${formatNaira(pnl?.net_profit || 0, currency)}`, true);
    line(`Units sold:           ${pnl?.units_sold || 0}`);
    y += 6;

    line("INVENTORY VALUATION AT WAC", true);
    y += 2;
    for (const row of inventory) {
      line(`${row.category}: ${row.units} units @ WAC = ${formatNaira(row.inventory_value, currency)} (${Number(row.estimated_margin_percent).toFixed(1)}% margin)`);
    }
    line(`Total inventory value: ${formatNaira(totalInventoryValue, currency)}`, true);

    pdf.save(`ria-ledger-investor-pack-${from}-to-${to}.pdf`);
  }

  return (
    <AppShell
      pageTitle="Investor Export Pack"
      pageKicker="Financial Reporting & Valuation"
      actions={
        <>
          <button
            className="outline-button"
            type="button"
            onClick={downloadPdf}
            disabled={loading || !pnl}
          >
            <FileText size={15} /> Download PDF
          </button>
          <button
            className="primary-button"
            type="button"
            onClick={downloadWorkbook}
            disabled={loading || !pnl}
          >
            <FileSpreadsheet size={16} /> Export Excel
          </button>
        </>
      }
    >
      {/* Date selector toolbar */}
      <section className="panel" style={{ padding: "14px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--muted)", fontSize: 13 }}>
            <CalendarDays size={16} />
            <span>Reporting period:</span>
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            From
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              style={{ padding: "6px 10px", fontSize: 13 }}
            />
          </label>

          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            To
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              style={{ padding: "6px 10px", fontSize: 13 }}
            />
          </label>

          <button
            className="outline-button"
            type="button"
            onClick={() => void loadReport(from, to)}
            style={{ padding: "7px 14px", fontSize: 13 }}
          >
            Update report
          </button>

          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {[
              { id: "ALL", label: "All Time" },
              { id: "MONTH", label: "This Month" },
              { id: "30D", label: "Last 30D" },
              { id: "90D", label: "Last 90D" },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                className="outline-button"
                style={{ padding: "6px 10px", fontSize: 12 }}
                onClick={() => {
                  const t = getLocalIso(0);
                  const f =
                    p.id === "ALL"
                      ? "2020-01-01"
                      : p.id === "MONTH"
                        ? `${t.slice(0, 7)}-01`
                        : p.id === "30D"
                          ? getLocalIso(-30)
                          : getLocalIso(-90);
                  setFrom(f);
                  setTo(t);
                  void loadReport(f, t);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <span style={{ fontSize: 12, color: "var(--muted)" }}>
          Scoped strictly to {workspace?.business_name || "Active business"}
        </span>
      </section>

      {/* KPI Highlights */}
      <section className="metric-grid">
        <article className="metric-card">
          <div className="metric-heading">
            <span>True net profit</span>
            <span className="metric-icon teal"><TrendingUp size={17} /></span>
          </div>
          <strong>{formatNaira(pnl?.net_profit || 0, currency)}</strong>
          <div className="metric-note">
            <span>After COGS and operating expenses</span>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-heading">
            <span>Units sold</span>
            <span className="metric-icon blue"><Package size={17} /></span>
          </div>
          <strong>{pnl?.units_sold || 0} units</strong>
          <div className="metric-note">
            <span>Across all sales orders in period</span>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-heading">
            <span>Gross margin</span>
            <span className="metric-icon ochre"><TrendingUp size={17} /></span>
          </div>
          <strong>{Number(pnl?.gross_margin_percent || 0).toFixed(1)}%</strong>
          <div className="metric-note">
            <span>Gross profit margin on net sales</span>
          </div>
        </article>
      </section>

      {/* Report Statements Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 20 }}>
        {/* P&L Panel */}
        <section className="panel" style={{ padding: 24 }}>
          <div style={{ borderBottom: "1px solid var(--line)", paddingBottom: 14, marginBottom: 18, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <h3 style={{ fontFamily: "Georgia, serif", fontSize: 19 }}>Profit & Loss Statement</h3>
              <p style={{ color: "var(--muted)", fontSize: 12 }}>{from} to {to}</p>
            </div>
            <span style={{ fontSize: 12, fontWeight: 700, color: "var(--teal)" }}>{currency}</span>
          </div>

          {loading ? (
            <div className="empty-panel compact">
              <LoaderCircle size={20} className="spin" />
              <span>Calculating financials…</span>
            </div>
          ) : !pnl || pnl.gross_sales === 0 ? (
            <div className="empty-panel compact">
              <FileText size={22} style={{ color: "var(--teal)" }} />
              <strong>No statement activity recorded</strong>
              <span>Complete sales and cashbook entries to populate this P&L statement.</span>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12, fontSize: 14 }}>
              {[
                ["Gross sales", pnl.gross_sales, false],
                ["Discounts given", -pnl.discounts, false],
                ["Net revenue", pnl.net_revenue, true],
                ["Landed COGS", -pnl.cogs, false],
                ["Gross profit", pnl.gross_profit, true],
                ["Operating expenses (OPEX)", -pnl.opex, false],
                ["Net profit", pnl.net_profit, true],
              ].map(([label, val, isKey]) => (
                <div
                  key={label as string}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    padding: isKey ? "8px 0" : "4px 0",
                    borderTop: label === "Net profit" ? "2px solid var(--line)" : "none",
                    fontWeight: isKey ? 700 : 400,
                  }}
                >
                  <span style={{ color: isKey ? "var(--ink)" : "var(--muted)" }}>{label as string}</span>
                  <strong style={{ color: (val as number) < 0 ? "var(--danger)" : "var(--ink)" }}>
                    {formatNaira(Math.abs(val as number), currency)}
                    {(val as number) < 0 ? " (cost)" : ""}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Inventory Valuation Panel */}
        <section className="panel" style={{ padding: 24 }}>
          <div style={{ borderBottom: "1px solid var(--line)", paddingBottom: 14, marginBottom: 18, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <h3 style={{ fontFamily: "Georgia, serif", fontSize: 19 }}>Inventory Valuation at WAC</h3>
              <p style={{ color: "var(--muted)", fontSize: 12 }}>Stock value by category</p>
            </div>
            <span style={{ fontSize: 12, fontWeight: 700, color: "var(--gold)" }}>WAC</span>
          </div>

          {inventory.length === 0 ? (
            <div className="empty-panel compact">
              <Package size={22} style={{ color: "var(--teal)" }} />
              <strong>No inventory stock on hand</strong>
              <span>Record procurement batches to establish valuation.</span>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {inventory.map((row) => (
                <div key={row.category} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid #f0eee8" }}>
                  <div>
                    <strong style={{ display: "block", fontSize: 13.5 }}>{row.category}</strong>
                    <span style={{ color: "var(--muted)", fontSize: 12 }}>{row.units} units on hand</span>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <strong style={{ display: "block", fontSize: 14 }}>{formatNaira(row.inventory_value, currency)}</strong>
                    <span style={{ color: Number(row.estimated_margin_percent) > 20 ? "var(--teal)" : "#aa7417", fontSize: 11.5 }}>
                      {Number(row.estimated_margin_percent).toFixed(1)}% est. margin
                    </span>
                  </div>
                </div>
              ))}

              <div style={{ background: "#edf7f4", padding: "12px 16px", borderRadius: 6, display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
                <span>Total stock asset value:</span>
                <strong style={{ fontSize: 16, color: "var(--teal-dark)" }}>
                  {formatNaira(totalInventoryValue, currency)}
                </strong>
              </div>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
