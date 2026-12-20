"use client";

import {
  ArrowDownRight,
  ArrowUpRight,
  CircleDollarSign,
  Edit3,
  FileSpreadsheet,
  LoaderCircle,
  Plus,
  Search,
  Trash2,
  WalletCards,
  X,
} from "lucide-react";
import Link from "next/link";
import React, { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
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

function getLocalIsoDate(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function CashbookPage() {
  const { workspaceId, currency } = useWorkspace();

  const [entries, setEntries] = useState<CashbookEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"ALL" | EntryType>("ALL");

  // Edit & Delete Modal State
  const [editingEntry, setEditingEntry] = useState<CashbookEntry | null>(null);
  const [editType, setEditType] = useState<EntryType>("OPEX");
  const [editCategory, setEditCategory] = useState("");
  const [editAmountNaira, setEditAmountNaira] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editMethod, setEditMethod] = useState("BANK_TRANSFER");
  const [editNotes, setEditNotes] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState("");

  const [deletingEntry, setDeletingEntry] = useState<CashbookEntry | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Form state (in Naira)
  const [entryType, setEntryType] = useState<EntryType>("OPEX");
  const [amountNaira, setAmountNaira] = useState("");
  const [category, setCategory] = useState("");
  const [entryDate, setEntryDate] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("BANK_TRANSFER");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    setEntryDate(getLocalIsoDate());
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
      .limit(200);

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

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (typeFilter !== "ALL" && entry.entry_type !== typeFilter) return false;
      if (!q) return true;
      return (
        entry.category.toLowerCase().includes(q) ||
        (entry.notes || "").toLowerCase().includes(q) ||
        entry.payment_method.toLowerCase().includes(q)
      );
    });
  }, [entries, searchQuery, typeFilter]);

  function openEditModal(entry: CashbookEntry) {
    setEditingEntry(entry);
    setEditType(entry.entry_type);
    setEditCategory(entry.category);
    setEditAmountNaira(String(entry.amount / 100));
    setEditDate(entry.entry_date);
    setEditMethod(entry.payment_method || "BANK_TRANSFER");
    setEditNotes(entry.notes || "");
    setEditError("");
  }

  async function handleUpdateEntry(e: FormEvent) {
    e.preventDefault();
    if (!editingEntry || !workspaceId) return;
    const nairaVal = Number(editAmountNaira);
    if (!Number.isFinite(nairaVal) || nairaVal <= 0) {
      setEditError("Amount must be greater than zero.");
      return;
    }
    if (!editCategory.trim()) {
      setEditError("Category / description is required.");
      return;
    }
    setEditSaving(true);
    setEditError("");
    const client = getSupabaseBrowserClient();
    if (!client) {
      setEditSaving(false);
      return;
    }

    const { error: updError } = await client
      .from("cashbook_entries")
      .update({
        entry_type: editType,
        category: editCategory.trim(),
        amount: Math.round(nairaVal * 100),
        entry_date: editDate || getLocalIsoDate(),
        payment_method: editMethod,
        notes: editNotes.trim() || null,
      })
      .eq("id", editingEntry.id)
      .eq("workspace_id", workspaceId);

    if (updError) {
      setEditError(updError.message);
    } else {
      setEditingEntry(null);
      await loadEntries();
    }
    setEditSaving(false);
  }

  async function handleDeleteEntry() {
    if (!deletingEntry || !workspaceId) return;
    setDeleteBusy(true);
    const client = getSupabaseBrowserClient();
    if (!client) {
      setDeleteBusy(false);
      return;
    }

    const { error: delError } = await client
      .from("cashbook_entries")
      .update({ is_voided: true })
      .eq("id", deletingEntry.id)
      .eq("workspace_id", workspaceId);

    if (delError) {
      setError(delError.message);
    } else {
      setDeletingEntry(null);
      await loadEntries();
    }
    setDeleteBusy(false);
  }

  function exportCashbookExcel() {
    const rows = filteredEntries.map((e) => ({
      Date: e.entry_date,
      Description: e.category,
      Type: typeLabels[e.entry_type],
      Method: e.payment_method.replace(/_/g, " "),
      Amount: (e.entry_type === "CAPITAL_IN" || e.entry_type === "OTHER_INCOME" ? 1 : -1) * (e.amount / 100),
      Currency: currency,
      Notes: e.notes || "",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Cashbook");
    XLSX.writeFile(wb, `RIA-Cashbook-${getLocalIsoDate()}.xlsx`);
  }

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

  const opexBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of entries) {
      if (e.entry_type !== "OPEX") continue;
      map.set(e.category, (map.get(e.category) || 0) + Number(e.amount || 0));
    }
    return Array.from(map.entries())
      .map(([cat, amount]) => ({
        category: cat,
        amount,
        pct: opexTotal > 0 ? Math.round((amount / opexTotal) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 8);
  }, [entries, opexTotal]);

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

      {/* Operating Expense Breakdown */}
      {opexBreakdown.length > 0 && (
        <section className="panel" style={{ padding: "18px 22px", marginBottom: 20 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
            <div>
              <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Operating Expense Breakdown</h3>
              <p style={{ color: "var(--muted)", fontSize: 12 }}>
                Where your OPEX is going ({formatNaira(opexTotal, currency)} total)
              </p>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
            {opexBreakdown.map((item) => (
              <div key={item.category} style={{ background: "#faf9f6", border: "1px solid var(--line)", borderRadius: 8, padding: "10px 14px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}>
                  <strong>{item.category}</strong>
                  <span style={{ color: "var(--danger)", fontWeight: 700 }}>
                    {formatNaira(item.amount, currency)} ({item.pct}%)
                  </span>
                </div>
                <div style={{ width: "100%", height: 6, background: "#ece8de", borderRadius: 999, overflow: "hidden" }}>
                  <div style={{ width: `${item.pct}%`, height: "100%", background: "#b91c1c", borderRadius: 999 }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Ledger Table */}
      <section className="panel" style={{ padding: 0 }}>
        <div
          style={{
            padding: "16px 20px",
            borderBottom: "1px solid var(--line)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div>
            <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Cashbook Activity</h3>
            <p style={{ color: "var(--muted)", fontSize: 12 }}>
              Auditable log of operating costs, capital &amp; drawings ({filteredEntries.length} shown)
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <div style={{ position: "relative" }}>
              <Search size={14} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--muted)" }} />
              <input
                type="text"
                placeholder="Search category or notes…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ paddingLeft: 30, fontSize: 13, minWidth: 190 }}
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as "ALL" | EntryType)}
              style={{ fontSize: 13, width: "auto" }}
            >
              <option value="ALL">All types</option>
              <option value="OPEX">Operating expenses</option>
              <option value="CAPITAL_IN">Capital injections</option>
              <option value="OWNER_DRAWING">Owner drawings</option>
              <option value="OTHER_INCOME">Other income</option>
            </select>
            <button
              type="button"
              className="outline-button"
              onClick={exportCashbookExcel}
              disabled={filteredEntries.length === 0}
              style={{ fontSize: 12.5 }}
            >
              <FileSpreadsheet size={14} /> Export Excel
            </button>
          </div>
        </div>

        {loading ? (
          <div className="empty-panel compact">
            <LoaderCircle size={20} className="spin" />
            <span>Loading ledger records…</span>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="empty-panel" style={{ padding: "40px 20px" }}>
            <WalletCards size={32} style={{ color: "var(--teal)" }} />
            <strong>{entries.length === 0 ? "No cashbook entries recorded yet" : "No matching cashbook entries"}</strong>
            <span>
              {entries.length === 0
                ? "Log initial equity, operating expenses, or drawings to track live cash position."
                : "Try clearing your search or entry type filter."}
            </span>
            {entries.length === 0 && (
              <button
                className="primary-button"
                type="button"
                style={{ marginTop: 14 }}
                onClick={() => setShowAddForm(true)}
              >
                <Plus size={16} /> Record opening cash entry
              </button>
            )}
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
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredEntries.map((entry) => {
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
                      <td>{entry.payment_method.replace(/_/g, " ")}</td>
                      <td style={{ color: "var(--muted)", fontSize: 12.5 }}>{entry.notes || "—"}</td>
                      <td>
                        <strong style={{ fontSize: 14, color: isPositive ? "var(--teal)" : "var(--danger)" }}>
                          {isPositive ? "+" : "−"} {formatNaira(entry.amount, currency)}
                        </strong>
                      </td>
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        <button
                          type="button"
                          className="outline-button"
                          style={{ padding: "5px 9px", fontSize: 12, marginRight: 6 }}
                          onClick={() => openEditModal(entry)}
                          title="Edit entry"
                        >
                          <Edit3 size={13} /> Edit
                        </button>
                        <button
                          type="button"
                          className="outline-button"
                          style={{ padding: "5px 9px", fontSize: 12, color: "var(--danger)", borderColor: "#fecaca" }}
                          onClick={() => setDeletingEntry(entry)}
                          title="Delete entry"
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Edit Cashbook Entry Modal */}
      {editingEntry && (
        <div className="modal-overlay" onClick={() => setEditingEntry(null)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
            <div className="modal-header">
              <div>
                <span className="eyebrow">Correct Entry</span>
                <h3>Edit Cashbook Entry</h3>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setEditingEntry(null)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleUpdateEntry} style={{ display: "grid", gap: 12 }}>
              <div className="form-group">
                <label>Entry Type</label>
                <select value={editType} onChange={(e) => setEditType(e.target.value as EntryType)}>
                  <option value="OPEX">Operating expense (OPEX)</option>
                  <option value="CAPITAL_IN">Capital injection</option>
                  <option value="OWNER_DRAWING">Owner drawing</option>
                  <option value="OTHER_INCOME">Other income</option>
                </select>
              </div>
              <div className="form-group">
                <label>Category / Description</label>
                <input
                  type="text"
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label>Amount ({currency})</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={editAmountNaira}
                    onChange={(e) => setEditAmountNaira(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Date</label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Payment Method</label>
                <select value={editMethod} onChange={(e) => setEditMethod(e.target.value)}>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="CASH">Cash</option>
                  <option value="POS">POS / Card</option>
                </select>
              </div>
              <div className="form-group">
                <label>Notes</label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Optional notes"
                />
              </div>
              {editError && <p className="login-error">{editError}</p>}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 6 }}>
                <button type="button" className="outline-button" onClick={() => setEditingEntry(null)}>
                  Cancel
                </button>
                <button type="submit" className="primary-button" disabled={editSaving}>
                  {editSaving ? <LoaderCircle size={15} className="spin" /> : null}
                  {editSaving ? "Saving…" : "Save changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingEntry && (
        <div className="modal-overlay" onClick={() => setDeletingEntry(null)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <div>
                <span className="eyebrow">Remove Entry</span>
                <h3>Delete Cashbook Entry?</h3>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setDeletingEntry(null)}>
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: 13.5, color: "var(--muted)", marginBottom: 16 }}>
              Are you sure you want to remove <strong>{deletingEntry.category}</strong> (
              <strong>{formatNaira(deletingEntry.amount, currency)}</strong> on {deletingEntry.entry_date})? Your Cash at Hand and OPEX totals will update immediately.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="outline-button" onClick={() => setDeletingEntry(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="primary-button"
                style={{ background: "var(--danger)" }}
                disabled={deleteBusy}
                onClick={() => void handleDeleteEntry()}
              >
                {deleteBusy ? <LoaderCircle size={15} className="spin" /> : <Trash2 size={15} />}
                {deleteBusy ? "Deleting…" : "Delete entry"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
