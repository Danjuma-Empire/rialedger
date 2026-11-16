"use client";

import { jsPDF } from "jspdf";
import {
  ArrowLeft,
  CalendarDays,
  Download,
  FileSpreadsheet,
  FileText,
  LoaderCircle,
  Package,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import * as XLSX from "xlsx";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";

// ── types ───────────────────────────────────────────────────────────────────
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

interface WorkspaceInfo {
  business_name: string;
  currency_code: string;
}

// ── helpers ─────────────────────────────────────────────────────────────────
function kobo(val: number, currency = "NGN") {
  return `${currency} ${(val / 100).toLocaleString("en-NG")}`;
}

function todayMinus(days: number) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

export default function ReportsPage() {
  const [workspaceId] = useState(() =>
    typeof window === "undefined" ? "" : localStorage.getItem("ria-ledger-active-workspace") ?? ""
  );

  const [workspace, setWorkspace] = useState<WorkspaceInfo | null>(null);
  const [pnl, setPnl] = useState<PnlRow | null>(null);
  const [inventory, setInventory] = useState<InvRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const loadReport = useCallback(async (periodFrom?: string, periodTo?: string) => {
    if (!workspaceId) return;
    const f = periodFrom ?? from;
    const t = periodTo ?? to;
    if (!f || !t) return;
    setLoading(true);
    setError("");
    const client = getSupabaseBrowserClient();
    if (!client) { setError("Supabase not configured."); setLoading(false); return; }

    const [{ data: wsData }, { data: pnlData }, { data: invData }] = await Promise.all([
      client.from("workspaces").select("business_name, currency_code").eq("id", workspaceId).single(),
      client.rpc("get_workspace_pnl", { target_workspace: workspaceId, period_start: f, period_end: t }),
      client.rpc("get_workspace_inventory_valuation", { target_workspace: workspaceId }),
    ]);

    if (wsData) setWorkspace(wsData as WorkspaceInfo);
    if (pnlData && (pnlData as PnlRow[]).length > 0) setPnl((pnlData as PnlRow[])[0]);
    if (invData) setInventory(invData as InvRow[]);
    setLoading(false);
  }, [workspaceId, from, to]);

  useEffect(() => {
    const end = new Date().toISOString().slice(0, 10);
    const start = todayMinus(30);
    setFrom(start);
    setTo(end);
    void loadReport(start, end);
  }, [loadReport]);

  const currency = workspace?.currency_code ?? "NGN";
  const totalInventoryValue = inventory.reduce((s, r) => s + r.inventory_value, 0);

  // ── Export helpers ────────────────────────────────────────────────────────
  function downloadWorkbook() {
    const wb = XLSX.utils.book_new();

    // P&L sheet
    const pnlData = [
      ["RIA Ledger — Investor Report Pack"],
      [`Workspace: ${workspace?.business_name ?? workspaceId}`],
      [`Period: ${from} to ${to}`],
      [],
      ["Metric", "Amount (Kobo)", "Amount (NGN)"],
      ["Gross sales", pnl?.gross_sales ?? 0, kobo(pnl?.gross_sales ?? 0, currency)],
      ["Discounts given", pnl?.discounts ?? 0, kobo(pnl?.discounts ?? 0, currency)],
      ["Net revenue", pnl?.net_revenue ?? 0, kobo(pnl?.net_revenue ?? 0, currency)],
      ["COGS (landed)", pnl?.cogs ?? 0, kobo(pnl?.cogs ?? 0, currency)],
      ["Gross profit", pnl?.gross_profit ?? 0, kobo(pnl?.gross_profit ?? 0, currency)],
      ["Gross margin %", `${Number(pnl?.gross_margin_percent ?? 0).toFixed(2)}%`, ""],
      ["Operating expenses", pnl?.opex ?? 0, kobo(pnl?.opex ?? 0, currency)],
      ["Net profit", pnl?.net_profit ?? 0, kobo(pnl?.net_profit ?? 0, currency)],
      ["Units sold", pnl?.units_sold ?? 0, ""],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(pnlData), "P&L Summary");

    // Inventory sheet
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
    const line = (text: string, indent = 0, bold = false) => {
      pdf.setFont("helvetica", bold ? "bold" : "normal");
      pdf.setFontSize(bold ? 11 : 10);
      pdf.text(text, 20 + indent, y);
      y += 7;
    };

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(18);
    pdf.text("RIA Ledger — Investor Pack", 20, y); y += 10;

    pdf.setFontSize(10);
    pdf.setFont("helvetica", "normal");
    pdf.text(`Workspace: ${workspace?.business_name ?? workspaceId}`, 20, y); y += 6;
    pdf.text(`Period: ${from} to ${to}`, 20, y); y += 10;

    line("PROFIT & LOSS", 0, true); y += 2;
    line(`Gross sales:          ${kobo(pnl?.gross_sales ?? 0, currency)}`);
    line(`Discounts given:      ${kobo(pnl?.discounts ?? 0, currency)}`);
    line(`Net revenue:          ${kobo(pnl?.net_revenue ?? 0, currency)}`);
    line(`COGS (landed):        ${kobo(pnl?.cogs ?? 0, currency)}`);
    line(`Gross profit:         ${kobo(pnl?.gross_profit ?? 0, currency)}`);
    line(`Gross margin:         ${Number(pnl?.gross_margin_percent ?? 0).toFixed(2)}%`);
    line(`Operating expenses:   ${kobo(pnl?.opex ?? 0, currency)}`);
    line(`NET PROFIT:           ${kobo(pnl?.net_profit ?? 0, currency)}`, 0, true);
    line(`Units sold:           ${pnl?.units_sold ?? 0}`);
    y += 6;

    line("INVENTORY VALUATION", 0, true); y += 2;
    for (const row of inventory) {
      line(`${row.category}: ${row.units} units @ WAC = ${kobo(row.inventory_value, currency)} (est. margin ${Number(row.estimated_margin_percent).toFixed(1)}%)`);
    }
    line(`Total inventory value: ${kobo(totalInventoryValue, currency)}`, 0, true);

    pdf.save(`ria-ledger-investor-pack-${from}-to-${to}.pdf`);
  }

  return (
    <main className="reports-page">
      <header className="reports-header">
        <Link className="back-link" href={workspaceId ? `/dashboard/${workspaceId}/overview` : "/"}>
          <ArrowLeft size={16} /> Back to overview
        </Link>
        <div className="report-actions">
          <button className="outline-button" type="button" onClick={downloadPdf} disabled={loading || !pnl}>
            <FileText size={16} /> Download PDF
          </button>
          <button className="primary-button" type="button" onClick={downloadWorkbook} disabled={loading || !pnl}>
            <FileSpreadsheet size={16} /> Export Excel
          </button>
        </div>
      </header>

      <section className="report-content">
        <div className="report-title">
          <div>
            <span className="section-kicker">Investor Export Pack</span>
            <h1>Workspace financial report</h1>
            <p>{workspace?.business_name ?? "Loading workspace…"}</p>
          </div>
          <div className="report-status">
            <span>WORKSPACE</span>
            <strong>{workspace?.business_name ?? "—"}</strong>
          </div>
        </div>

        {/* Period selector */}
        <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 24, flexWrap: "wrap" }}>
          <CalendarDays size={16} style={{ color: "var(--muted)" }} />
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12 }}>
            From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={{ fontSize: 12, border: "1px solid var(--line)", padding: "5px 8px" }} />
          </label>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12 }}>
            To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} style={{ fontSize: 12, border: "1px solid var(--line)", padding: "5px 8px" }} />
          </label>
          <button className="outline-button" type="button" onClick={() => loadReport()} style={{ padding: "5px 12px", fontSize: 12 }}>
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="empty-panel" style={{ minHeight: 320 }}>
            <LoaderCircle size={22} className="spin" />
            <strong>Loading workspace report…</strong>
          </div>
        ) : error ? (
          <p className="login-error" role="alert">{error}</p>
        ) : (
          <>
            {/* Highlights */}
            <div className="report-highlights">
              <div>
                <TrendingUp size={18} />
                <span>True net profit<strong>{kobo(pnl?.net_profit ?? 0, currency)}</strong></span>
              </div>
              <div>
                <Package size={18} />
                <span>Units sold<strong>{pnl?.units_sold ?? 0} units</strong></span>
              </div>
              <div>
                <Download size={18} />
                <span>Gross margin<strong>{Number(pnl?.gross_margin_percent ?? 0).toFixed(1)}%</strong></span>
              </div>
            </div>

            <div className="report-grid">
              {/* P&L panel */}
              <article className="report-panel">
                <div className="report-panel-heading">
                  <div>
                    <h2>Profit &amp; loss</h2>
                    <p>{from} to {to}</p>
                  </div>
                  <span>{currency}</span>
                </div>

                {!pnl || pnl.gross_sales === 0 ? (
                  <div className="empty-panel compact">
                    <FileText size={20} />
                    <strong>No P&amp;L records yet</strong>
                    <span>Complete sales and cashbook entries to populate this statement.</span>
                  </div>
                ) : (
                  <div className="report-table">
                    {[
                      ["Gross sales", pnl.gross_sales],
                      ["Discounts given", -pnl.discounts],
                      ["Net revenue", pnl.net_revenue],
                      ["COGS (landed)", -pnl.cogs],
                      ["Gross profit", pnl.gross_profit],
                      ["Operating expenses", -pnl.opex],
                      ["Net profit", pnl.net_profit],
                    ].map(([label, val]) => (
                      <div key={label as string} style={label === "Net profit" ? { borderTop: "2px solid var(--line)", marginTop: 6, paddingTop: 8 } : {}}>
                        <span style={label === "Net profit" || label === "Gross profit" ? { fontWeight: 600 } : {}}>{label as string}</span>
                        <strong style={{ color: (val as number) < 0 ? "#a55e46" : "inherit" }}>
                          {kobo(Math.abs(val as number), currency)}
                          {(val as number) < 0 ? " (expense)" : ""}
                        </strong>
                      </div>
                    ))}
                    <div>
                      <span>Units sold</span>
                      <strong>{pnl.units_sold}</strong>
                    </div>
                    <div>
                      <span>Gross margin</span>
                      <strong>{Number(pnl.gross_margin_percent).toFixed(2)}%</strong>
                    </div>
                  </div>
                )}
              </article>

              {/* Inventory valuation */}
              <article className="report-panel">
                <div className="report-panel-heading">
                  <div>
                    <h2>Inventory valuation</h2>
                    <p>Current stock at weighted average landed cost</p>
                  </div>
                  <span>WAC</span>
                </div>

                {inventory.length === 0 ? (
                  <div className="empty-panel compact">
                    <Package size={20} />
                    <strong>No inventory records yet</strong>
                    <span>Record a procurement run to calculate stock value.</span>
                  </div>
                ) : (
                  <>
                    <div className="report-table inventory-table">
                      {inventory.map((row) => (
                        <div key={row.category}>
                          <span>{row.category}</span>
                          <span>{row.units} units</span>
                          <strong>{kobo(row.inventory_value, currency)}</strong>
                          <span style={{ color: Number(row.estimated_margin_percent) > 20 ? "#28715f" : "#a55e46" }}>
                            {Number(row.estimated_margin_percent).toFixed(1)}%
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="report-note">
                      <strong>{kobo(totalInventoryValue, currency)}</strong>
                      <span>Total inventory value at WAC</span>
                    </div>
                  </>
                )}
              </article>
            </div>

            <section className="report-footer">
              <div>
                <h2>Investor-ready when your ledger is ready</h2>
                <p>
                  Cash flow, unit economics, discount leakage, accounts receivable, category performance,
                  procurement detail, and inventory risk will populate from workspace-scoped records.
                </p>
              </div>
              <span>Generated from real workspace data</span>
            </section>
          </>
        )}
      </section>
    </main>
  );
}
