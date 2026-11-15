"use client";

import { ArrowDownRight, ArrowLeft, ArrowUpRight, CircleDollarSign, Plus, WalletCards } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

type EntryType = "CAPITAL_IN" | "OWNER_DRAWING" | "OPEX" | "OTHER_INCOME";
const entries: { date: string; description: string; category: string; type: EntryType; amount: string; tone: string }[] = [];

const typeLabels: Record<EntryType, string> = { CAPITAL_IN: "Capital injection", OWNER_DRAWING: "Owner drawing", OPEX: "Operating expense", OTHER_INCOME: "Other income" };

export default function CashbookPage() {
  const [entryType, setEntryType] = useState<EntryType>("OPEX");
  return (
    <main className="cashbook-page">
      <header className="cashbook-header"><Link className="back-link" href="/"><ArrowLeft size={16} /> Back to overview</Link><button className="primary-button" type="button"><Plus size={16} /> Add entry</button></header>
      <section className="cashbook-content">
        <div className="cashbook-title"><div><span className="section-kicker">Money in and out</span><h1>Cashbook</h1><p>Keep owner equity, operating costs, and other income separate from sales revenue.</p></div><div className="cashbook-badge"><WalletCards size={18} /><span>Current cash position<strong>NGN 0</strong></span></div></div>
        <div className="cashbook-metrics"><div><ArrowUpRight size={17} /><span>Capital in<strong>NGN 0</strong></span></div><div><ArrowDownRight size={17} /><span>OPEX this period<strong>NGN 0</strong></span></div><div><CircleDollarSign size={17} /><span>Owner drawings<strong>NGN 0</strong></span></div></div>
        <section className="cashbook-form"><div className="form-heading"><div><h2>New cashbook entry</h2><p>Choose the economic meaning first, then add the payment details.</p></div><span>Quick entry</span></div><div className="entry-type-grid">{(Object.keys(typeLabels) as EntryType[]).map((type) => <button className={entryType === type ? "entry-type selected" : "entry-type"} key={type} onClick={() => setEntryType(type)} type="button"><strong>{typeLabels[type]}</strong><span>{type === "CAPITAL_IN" ? "Equity, not revenue" : type === "OPEX" ? "Excluded from COGS" : type === "OWNER_DRAWING" ? "Personal withdrawal" : "Non-sales income"}</span></button>)}</div><div className="cashbook-fields"><label>Amount<input placeholder="0" inputMode="numeric" /></label><label>Category<input placeholder={entryType === "OPEX" ? "e.g. Packaging, delivery" : "e.g. Seed capital"} /></label><label>Date<input type="date" defaultValue="2026-11-13" /></label><label>Payment method<select defaultValue="BANK_TRANSFER"><option value="BANK_TRANSFER">Bank transfer</option><option value="CASH">Cash</option><option value="POS">POS</option></select></label></div><button className="primary-button entry-submit" type="button"><Plus size={16} /> Save {typeLabels[entryType].toLowerCase()}</button></section>
        <section className="cashbook-table-panel"><div className="form-heading"><div><h2>Recent cashbook activity</h2><p>Audit-safe entries for the current workspace</p></div></div>{entries.length === 0 ? <div className="empty-panel compact"><WalletCards size={20} /><strong>No cashbook entries yet</strong><span>Record capital, OPEX, drawings, or other income to build the cash position.</span></div> : <div className="cashbook-table">{entries.map((entry) => <div className="cashbook-row" key={`${entry.date}-${entry.description}`}><div className={`cashbook-icon ${entry.tone}`}><WalletCards size={15} /></div><div className="cashbook-description"><strong>{entry.description}</strong><span>{entry.date} &middot; {entry.category}</span></div><span className="cashbook-type">{typeLabels[entry.type]}</span><strong className={entry.tone === "capital" ? "positive-amount" : "negative-amount"}>{entry.tone === "capital" ? "+" : "-"} {entry.amount}</strong></div>)}</div>}</section>
      </section>
    </main>
  );
}