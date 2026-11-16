"use client";

import {
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  CircleDollarSign,
  LoaderCircle,
  Plus,
  WalletCards,
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";

type EntryType = "CAPITAL_IN" | "OWNER_DRAWING" | "OPEX" | "OTHER_INCOME";

interface CashbookEntry {
  id: string;
  entry_date: string;
  entry_type: EntryType;
  category: string;
  amount: number;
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

function kobo(val: number) {
  return `NGN ${(val / 100).toLocaleString("en-NG")}`;
}

export default function CashbookPage() {
  const [workspaceId] = useState(() =>
    typeof window === "undefined" ? "" : localStorage.getItem("ria-ledger-active-workspace") ?? ""
  );

  const [entries, setEntries] = useState<CashbookEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // Form state
  const [entryType, setEntryType] = useState<EntryType>("OPEX");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [entryDate, setEntryDate] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("BANK_TRANSFER");
  const [notes, setNotes] = useState("");

  const loadEntries = useCallback(async () => {
    if (!workspaceId) return;
    const client = getSupabaseBrowserClient();
    if (!client) return;
    const { data, error: loadError } = await client
      .from("cashbook_entries")
      .select("id, entry_date, entry_type, category, amount, payment_method, notes")
      .eq("workspace_id", workspaceId)
      .eq("is_voided", false)
      .order("entry_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(50);
    if (loadError) setError(loadError.message);
    else setEntries((data ?? []) as CashbookEntry[]);
    setLoading(false);
  }, [workspaceId]);

  useEffect(() => {
    setEntryDate(new Date().toISOString().slice(0, 10));
    void loadEntries();
  }, [loadEntries]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId) { setError("No active workspace — please sign in again."); return; }
    const amountVal = Number(amount.replace(/[^0-9]/g, ""));
    if (!amountVal) { setError("Amount must be greater than zero."); return; }
    if (!category.trim()) { setError("Category is required."); return; }

    setError("");
    setIsSaving(true);
    const client = getSupabaseBrowserClient();
    if (!client) { setError("Supabase not configured."); setIsSaving(false); return; }

    const { error: insertError } = await client.from("cashbook_entries").insert({
      workspace_id: workspaceId,
      entry_date: entryDate,
      entry_type: entryType,
      category: category.trim(),
      amount: amountVal,
      payment_method: paymentMethod,
      notes: notes.trim() || null,
    });

    if (insertError) {
      setError(insertError.message);
    } else {
      setAmount("");
      setCategory("");
      setNotes("");
      await loadEntries();
    }
    setIsSaving(false);
  }

  // Computed metrics from loaded entries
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
  const cashPosition = capitalIn + otherIncome - opexTotal - drawings;

  return (
    <main className="cashbook-page">
      <header className="cashbook-header">
        <Link className="back-link" href={workspaceId ? `/dashboard/${workspaceId}/overview` : "/"}>
          <ArrowLeft size={16} /> Back to overview
        </Link>
        <button className="primary-button" type="button" onClick={() => document.getElementById("cashbook-form")?.scrollIntoView({ behavior: "smooth" })}>
          <Plus size={16} /> Add entry
        </button>
      </header>

      <section className="cashbook-content">
        <div className="cashbook-title">
          <div>
            <span className="section-kicker">Money in and out</span>
            <h1>Cashbook</h1>
            <p>Keep owner equity, operating costs, and other income separate from sales revenue.</p>
          </div>
          <div className="cashbook-badge">
            <WalletCards size={18} />
            <span>
              Current cash position
              <strong>{kobo(cashPosition)}</strong>
            </span>
          </div>
        </div>

        <div className="cashbook-metrics">
          <div>
            <ArrowUpRight size={17} />
            <span>Capital in<strong>{kobo(capitalIn)}</strong></span>
          </div>
          <div>
            <ArrowDownRight size={17} />
            <span>OPEX this period<strong>{kobo(opexTotal)}</strong></span>
          </div>
          <div>
            <CircleDollarSign size={17} />
            <span>Owner drawings<strong>{kobo(drawings)}</strong></span>
          </div>
        </div>

        <section className="cashbook-form" id="cashbook-form">
          <div className="form-heading">
            <div>
              <h2>New cashbook entry</h2>
              <p>Choose the economic meaning first, then add the payment details.</p>
            </div>
            <span>Quick entry</span>
          </div>

          <div className="entry-type-grid">
            {(Object.keys(typeLabels) as EntryType[]).map((type) => (
              <button
                className={entryType === type ? "entry-type selected" : "entry-type"}
                key={type}
                onClick={() => setEntryType(type)}
                type="button"
              >
                <strong>{typeLabels[type]}</strong>
                <span>
                  {type === "CAPITAL_IN"
                    ? "Equity, not revenue"
                    : type === "OPEX"
                    ? "Excluded from COGS"
                    : type === "OWNER_DRAWING"
                    ? "Personal withdrawal"
                    : "Non-sales income"}
                </span>
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit}>
            <div className="cashbook-fields">
              <label>
                Amount (Kobo)
                <input
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))}
                  placeholder="0"
                  inputMode="numeric"
                  required
                />
                {amount && <small>= {kobo(Number(amount))}</small>}
              </label>
              <label>
                Category
                <input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder={entryType === "OPEX" ? "e.g. Packaging, delivery" : "e.g. Seed capital"}
                  required
                />
              </label>
              <label>
                Date
                <input
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  required
                />
              </label>
              <label>
                Payment method
                <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                  <option value="BANK_TRANSFER">Bank transfer</option>
                  <option value="CASH">Cash</option>
                  <option value="POS">POS</option>
                </select>
              </label>
              <label style={{ gridColumn: "1 / -1" }}>
                Notes <span className="optional">(optional)</span>
                <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Any relevant context" />
              </label>
            </div>
            {error && <p className="login-error" role="alert">{error}</p>}
            <button className="primary-button entry-submit" disabled={isSaving} type="submit">
              {isSaving ? <LoaderCircle className="spin" size={16} /> : <Plus size={16} />}
              {isSaving ? "Saving…" : `Save ${typeLabels[entryType].toLowerCase()}`}
            </button>
          </form>
        </section>

        <section className="cashbook-table-panel">
          <div className="form-heading">
            <div>
              <h2>Recent cashbook activity</h2>
              <p>Audit-safe entries for the current workspace</p>
            </div>
          </div>
          {loading ? (
            <div className="empty-panel compact">
              <LoaderCircle size={20} className="spin" />
              <strong>Loading entries…</strong>
            </div>
          ) : entries.length === 0 ? (
            <div className="empty-panel compact">
              <WalletCards size={20} />
              <strong>No cashbook entries yet</strong>
              <span>Record capital, OPEX, drawings, or other income to build the cash position.</span>
            </div>
          ) : (
            <div className="cashbook-table">
              {entries.map((entry) => {
                const tone = typeTone[entry.entry_type];
                const isPositive = entry.entry_type === "CAPITAL_IN" || entry.entry_type === "OTHER_INCOME";
                return (
                  <div className="cashbook-row" key={entry.id}>
                    <div className={`cashbook-icon ${tone}`}>
                      <WalletCards size={15} />
                    </div>
                    <div className="cashbook-description">
                      <strong>{entry.category}</strong>
                      <span>{entry.entry_date} · {entry.payment_method.replace("_", " ")}</span>
                    </div>
                    <span className="cashbook-type">{typeLabels[entry.entry_type]}</span>
                    <strong className={isPositive ? "positive-amount" : "negative-amount"}>
                      {isPositive ? "+" : "−"} {kobo(entry.amount)}
                    </strong>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </section>
    </main>
  );
}
