"use client";

import {
  ArrowDownRight,
  ArrowUpRight,
  CircleDollarSign,
  LoaderCircle,
  Plus,
  WalletCards,
  X,
} from "lucide-react";
import Link from "next/link";
import React, { FormEvent, useCallback, useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";
import { useWorkspace } from "../../lib/workspace-context";

type EntryType = "CAPITAL_IN" | "OWNER_DRAWING" | "OPEX" | "OTHER_INCOME";

interface CashbookEntry {
  id: string;
  entry_date: string;
  entry_type: EntryType;
  category: string;
  amount: number; // in Kobo
  payment_method: string;
  notes: string | null;
}

const typeLabels: Record<EntryType, string> = {
  CAPITAL_IN: "Capital injection",
  OWNER_DRAWING: "Owner drawing",
  OPEX: "Operating expense",
  OTHER_INCOME: "Other income",
};

const typeTone: Record<EntryType, string> = {
  CAPITAL_IN: "capital",
  OWNER_DRAWING: "drawing",
  OPEX: "expense",
  OTHER_INCOME: "capital",
};

const COMMON_EXPENSE_PRESETS = [
  { label: "Branding & Packaging", desc: "Boxes, bags, tags, ribbons" },
  { label: "Transport & Logistics", desc: "Waybill, dispatch, fuel" },
  { label: "Marketing & Ads", desc: "Instagram ads, TikTok promote" },
  { label: "Shop / Stall Rent", desc: "Physical space or pop-up" },
  { label: "Utilities & Data", desc: "Data, electricity, airtime" },
  { label: "Staff Salary / Stipend", desc: "Wages, assistance" },
];

function formatNaira(kobo: number, currency = "NGN") {
  return `${currency} ${(kobo / 100).toLocaleString("en-NG")}`;
}

export default function CashbookPage() {
  const { workspaceId, currency } = useWorkspace();

  const [entries, setEntries] = useState<CashbookEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);

  // Form state (in Naira)
  const [entryType, setEntryType] = useState<EntryType>("OPEX");
  const [amountNaira, setAmountNaira] = useState("");
  const [category, setCategory] = useState("");
  const [entryDate, setEntryDate] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("BANK_TRANSFER");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    setEntryDate(new Date().toISOString().slice(0, 10));
  }, []);

  const loadEntries = useCallback(async () => {
    if (!workspaceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const client = getSupabaseBrowserClient();
    if (!client) {
      setLoading(false);
      return;
    }

    const { data, error: loadError } = await client
      .from("cashbook_entries")
      .select("id, entry_date, entry_type, category, amount, payment_method, notes")
      .eq("workspace_id", workspaceId)
      .eq("is_voided", false)
      .order("entry_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(60);

    if (loadError) {
      setError(loadError.message);
    } else {
      setEntries((data ?? []) as CashbookEntry[]);
    }
    setLoading(false);
  }, [workspaceId]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId) {
      setError("No active workspace found.");
      return;
    }
    const nairaVal = Number(amountNaira.replace(/[^0-9.]/g, "") || 0);
    if (nairaVal <= 0) {
      setError("Please enter an amount greater than zero.");
      return;
    }
    if (!category.trim()) {
      setError("Category or purpose is required.");
      return;
    }

    setError("");
    setIsSaving(true);
    const client = getSupabaseBrowserClient();
    if (!client) {
      setIsSaving(false);
      return;
    }

    const amountKobo = Math.round(nairaVal * 100);

    const { error: insertError } = await client.from("cashbook_entries").insert({
      workspace_id: workspaceId,
      entry_date: entryDate || new Date().toISOString().slice(0, 10),
      entry_type: entryType,
      category: category.trim(),
      amount: amountKobo,
      payment_method: paymentMethod,
      notes: notes.trim() || null,
    });

    if (insertError) {
      setError(insertError.message);
    } else {
      setAmountNaira("");
      setCategory("");
      setNotes("");
      setShowAddForm(false);
      await loadEntries();
    }
    setIsSaving(false);
  }

  // Computed metrics
  const capitalIn = entries
    .filter((e) => e.entry_type === "CAPITAL_IN")
    .reduce((s, e) => s + e.amount, 0);

  const opexTotal = entries
    .filter((e) => e.entry_type === "OPEX")
    .reduce((s, e) => s + e.amount, 0);

  const drawings = entries
    .filter((e) => e.entry_type === "OWNER_DRAWING")
    .reduce((s, e) => s + e.amount, 0);

  const otherIncome = entries
    .filter((e) => e.entry_type === "OTHER_INCOME")
    .reduce((s, e) => s + e.amount, 0);

  const netCashFlow = capitalIn + otherIncome - opexTotal - drawings;

  return (
    <AppShell
      pageTitle="Cashbook & Liquidity"
      pageKicker="Equity, Expenses & Movements"
      actions={
        <button
          className="primary-button"
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
        >
          {showAddForm ? <X size={16} /> : <Plus size={16} />}
          {showAddForm ? "Close form" : "Record cash entry"}
        </button>
      }
    >
      {/* KPI Cards */}
      <section className="metric-grid">
        <article className="metric-card">
          <div className="metric-heading">
            <span>Current cash balance</span>
            <span className="metric-icon teal"><WalletCards size={17} /></span>
          </div>
          <strong>{formatNaira(netCashFlow, currency)}</strong>
          <div className="metric-note">
            <span>Net cash position from all logged entries</span>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-heading">
            <span>Capital injected</span>
            <span className="metric-icon blue"><ArrowUpRight size={17} /></span>
          </div>
          <strong>{formatNaira(capitalIn, currency)}</strong>
          <div className="metric-note">
            <span>Equity capital (kept strictly separate from revenue)</span>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-heading">
            <span>Operating expenses (OPEX)</span>
            <span className="metric-icon rose"><ArrowDownRight size={17} /></span>
          </div>
          <strong style={{ color: "var(--danger)" }}>{formatNaira(opexTotal, currency)}</strong>
          <div className="metric-note">
            <span>Rent, salaries, packaging, utilities</span>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-heading">
            <span>Owner drawings</span>
            <span className="metric-icon ochre"><CircleDollarSign size={17} /></span>
          </div>
          <strong>{formatNaira(drawings, currency)}</strong>
          <div className="metric-note">
            <span>Personal withdrawals from business</span>
          </div>
        </article>
      </section>

      {/* New Cashbook Entry Panel */}
      {showAddForm && (
        <section className="panel" style={{ border: "2px solid var(--teal)", marginBottom: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18, borderBottom: "1px solid var(--line)", paddingBottom: 12 }}>
            <div>
              <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>New Cashbook Transaction</h3>
              <p style={{ color: "var(--muted)", fontSize: 12 }}>Select the economic category to keep your accounting audit-proof</p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              style={{ background: "none", border: 0, color: "var(--muted)" }}
            >
              <X size={18} />
            </button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, marginBottom: 18 }}>
            {(Object.keys(typeLabels) as EntryType[]).map((type) => (
              <button
                key={type}
                type="button"
                style={{
                  padding: "12px",
                  borderRadius: 6,
                  border: `1px solid ${entryType === type ? "var(--teal)" : "var(--line)"}`,
                  background: entryType === type ? "var(--teal-light)" : "#fff",
                  textAlign: "left",
                }}
                onClick={() => setEntryType(type)}
              >
                <strong style={{ display: "block", fontSize: 13, color: entryType === type ? "var(--teal-dark)" : "var(--ink)" }}>
                  {typeLabels[type]}
                </strong>
                <span style={{ fontSize: 11, color: "var(--muted)" }}>
                  {type === "CAPITAL_IN"
                    ? "Equity injection"
                    : type === "OPEX"
                    ? "Excluded from COGS"
                    : type === "OWNER_DRAWING"
                    ? "Personal withdrawal"
                    : "Non-sales income"}
                </span>
              </button>
            ))}
          </div>

          {/* Quick Expense Presets for OPEX */}
          {entryType === "OPEX" && (
            <div style={{ marginBottom: 16 }}>
              <span style={{ display: "block", fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--teal)", letterSpacing: "0.08em", marginBottom: 8 }}>
                Quick Expense Presets
              </span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {COMMON_EXPENSE_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setCategory(p.label)}
                    style={{
                      background: category === p.label ? "var(--teal)" : "#f7f5ef",
                      color: category === p.label ? "#ffffff" : "var(--ink)",
                      border: `1px solid ${category === p.label ? "var(--teal)" : "var(--line)"}`,
                      borderRadius: 20,
                      padding: "5px 12px",
                      fontSize: 12,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      fontWeight: category === p.label ? 600 : 400,
                      transition: "all 0.15s",
                    }}
                  >
                    <span>{p.label}</span>
                    <small style={{ opacity: 0.75, fontSize: 10 }}>({p.desc})</small>
                  </button>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 14 }}>
              <div className="form-group">
                <label>Amount ({currency}) *</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="e.g. 50000"
                  value={amountNaira}
                  onChange={(e) => setAmountNaira(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>Category / Purpose *</label>
                <input
                  placeholder={entryType === "OPEX" ? "e.g. Branding, Transport, Delivery" : "e.g. Additional equity"}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>Date *</label>
                <input
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>Payment method</label>
                <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                  <option value="BANK_TRANSFER">Bank transfer</option>
                  <option value="POS">POS Terminal</option>
                  <option value="CASH">Cash</option>
                </select>
              </div>

              <div className="form-group" style={{ gridColumn: "span 4" }}>
                <label>Notes <small>(optional)</small></label>
                <input
                  placeholder="e.g. Paid to dispatch rider or branding vendor"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>

            {/* Live Profit Impact Notice */}
            {entryType === "OPEX" && Number(amountNaira || 0) > 0 && (
              <div
                style={{
                  background: "#fef2f2",
                  border: "1px solid #fecaca",
                  borderRadius: 6,
                  padding: "10px 14px",
                  marginTop: 14,
                  fontSize: 12.5,
                  color: "#991b1b",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <ArrowDownRight size={16} style={{ flexShrink: 0 }} />
                <span>
                  This <strong>{currency} {Number(amountNaira).toLocaleString()}</strong> Operating Expense will be deducted directly from your Gross Profit to calculate your <strong>True Net Profit & Real Margin</strong>.
                </span>
              </div>
            )}

            {error && (
              <p className="login-error" style={{ marginTop: 12 }} role="alert">
                {error}
              </p>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 16 }}>
              <button
                type="button"
                className="outline-button"
                onClick={() => setShowAddForm(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="primary-button"
                disabled={isSaving}
              >
                {isSaving ? <LoaderCircle className="spin" size={16} /> : <Plus size={16} />}
                {isSaving ? "Saving…" : `Save ${typeLabels[entryType].toLowerCase()}`}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Ledger Table */}
      <section className="panel" style={{ padding: 0 }}>
        <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--line)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Recent Cashbook Activity</h3>
            <p style={{ color: "var(--muted)", fontSize: 12 }}>Auditable log of operating costs and capital</p>
          </div>
          <span style={{ fontSize: 12, color: "var(--muted)" }}>{entries.length} entries recorded</span>
        </div>

        {loading ? (
          <div className="empty-panel compact">
            <LoaderCircle size={20} className="spin" />
            <span>Loading ledger records…</span>
          </div>
        ) : entries.length === 0 ? (
          <div className="empty-panel" style={{ padding: "40px 20px" }}>
            <WalletCards size={32} style={{ color: "var(--teal)" }} />
            <strong>No cashbook entries recorded yet</strong>
            <span>Log initial equity, operating expenses, or drawings to track live cash position.</span>
            <button
              className="primary-button"
              type="button"
              style={{ marginTop: 14 }}
              onClick={() => setShowAddForm(true)}
            >
              <Plus size={16} /> Record opening cash entry
            </button>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="app-table">
              <thead>
                <tr>
                  <th>Description</th>
                  <th>Entry Type</th>
                  <th>Date</th>
                  <th>Method</th>
                  <th>Notes</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => {
                  const isPositive = entry.entry_type === "CAPITAL_IN" || entry.entry_type === "OTHER_INCOME";
                  return (
                    <tr key={entry.id}>
                      <td>
                        <strong style={{ fontSize: 13.5 }}>{entry.category}</strong>
                      </td>
                      <td>
                        <span style={{ background: "#f2f0ea", padding: "3px 8px", borderRadius: 4, fontSize: 12 }}>
                          {typeLabels[entry.entry_type]}
                        </span>
                      </td>
                      <td>{entry.entry_date}</td>
                      <td>{entry.payment_method.replace("_", " ")}</td>
                      <td style={{ color: "var(--muted)", fontSize: 12.5 }}>{entry.notes || "—"}</td>
                      <td>
                        <strong style={{ fontSize: 14, color: isPositive ? "var(--teal)" : "var(--danger)" }}>
                          {isPositive ? "+" : "−"} {formatNaira(entry.amount, currency)}
                        </strong>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AppShell>
  );
}
