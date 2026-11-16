"use client";

import {
  ArrowLeft,
  Edit2,
  LoaderCircle,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";

interface Customer {
  id: string;
  full_name: string;
  phone: string | null;
  handle_or_email: string | null;
  notes: string | null;
  created_at: string;
  total_orders?: number;
  total_spend?: number;
  outstanding?: number;
}

function kobo(val: number) {
  return `NGN ${(val / 100).toLocaleString("en-NG")}`;
}

export default function CustomersPage() {
  const [workspaceId] = useState(() =>
    typeof window === "undefined" ? "" : localStorage.getItem("ria-ledger-active-workspace") ?? ""
  );

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [filtered, setFiltered] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  // Form state
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [handleOrEmail, setHandleOrEmail] = useState("");
  const [formNotes, setFormNotes] = useState("");

  const loadCustomers = useCallback(async () => {
    if (!workspaceId) return;
    const client = getSupabaseBrowserClient();
    if (!client) return;
    const { data, error: loadError } = await client
      .from("customers")
      .select("id, full_name, phone, handle_or_email, notes, created_at")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false });
    if (loadError) { setError(loadError.message); setLoading(false); return; }
    const rows = (data ?? []) as Customer[];
    setCustomers(rows);
    setFiltered(rows);
    setLoading(false);
  }, [workspaceId]);

  useEffect(() => { void loadCustomers(); }, [loadCustomers]);

  useEffect(() => {
    if (!search.trim()) { setFiltered(customers); return; }
    const q = search.toLowerCase();
    setFiltered(
      customers.filter(
        (c) =>
          c.full_name.toLowerCase().includes(q) ||
          (c.phone ?? "").includes(q) ||
          (c.handle_or_email ?? "").toLowerCase().includes(q)
      )
    );
  }, [search, customers]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId) { setError("No active workspace."); return; }
    if (!fullName.trim()) { setError("Full name is required."); return; }
    setError("");
    setIsSaving(true);
    const client = getSupabaseBrowserClient();
    if (!client) { setError("Supabase not configured."); setIsSaving(false); return; }
    const { error: insertError } = await client.from("customers").insert({
      workspace_id: workspaceId,
      full_name: fullName.trim(),
      phone: phone.trim() || null,
      handle_or_email: handleOrEmail.trim() || null,
      notes: formNotes.trim() || null,
    });
    if (insertError) {
      setError(insertError.message);
    } else {
      setFullName(""); setPhone(""); setHandleOrEmail(""); setFormNotes("");
      setShowForm(false);
      await loadCustomers();
    }
    setIsSaving(false);
  }

  const totalCustomers = customers.length;

  return (
    <main className="customers-page">
      <header className="customers-header">
        <Link className="back-link" href={workspaceId ? `/dashboard/${workspaceId}/overview` : "/"}>
          <ArrowLeft size={16} /> Back to overview
        </Link>
        <button className="primary-button" type="button" onClick={() => setShowForm((v) => !v)}>
          {showForm ? <X size={16} /> : <Plus size={16} />}
          {showForm ? "Close" : "Add customer"}
        </button>
      </header>

      <section className="customers-content">
        <div className="customers-title">
          <div>
            <span className="section-kicker">Customer directory</span>
            <h1>Customers</h1>
            <p>Keep buyer history and outstanding balances connected to the right workspace.</p>
          </div>
          <div className="customer-count">
            <Users size={18} />
            <span>
              Active buyers
              <strong>{totalCustomers}</strong>
            </span>
          </div>
        </div>

        <div className="customer-metrics">
          <div>
            <span>Total customers<strong>{totalCustomers}</strong></span>
          </div>
          <div>
            <span>Repeat buyers<strong>—</strong></span>
          </div>
          <div>
            <span>Receivables<strong>NGN 0</strong></span>
          </div>
        </div>

        {showForm && (
          <section className="cashbook-form" style={{ marginBottom: 24 }}>
            <div className="form-heading">
              <div>
                <h2>Add customer</h2>
                <p>Customers are linked to this workspace and can be selected when recording sales.</p>
              </div>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="cashbook-fields">
                <label>
                  Full name *
                  <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Amara Okonkwo" required />
                </label>
                <label>
                  Phone
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+234…" />
                </label>
                <label>
                  Email or handle
                  <input value={handleOrEmail} onChange={(e) => setHandleOrEmail(e.target.value)} placeholder="@handle or email" />
                </label>
                <label style={{ gridColumn: "1 / -1" }}>
                  Notes <span className="optional">(optional)</span>
                  <input value={formNotes} onChange={(e) => setFormNotes(e.target.value)} placeholder="VIP, referral source, etc." />
                </label>
              </div>
              {error && <p className="login-error" role="alert">{error}</p>}
              <button className="primary-button entry-submit" disabled={isSaving} type="submit">
                {isSaving ? <LoaderCircle className="spin" size={16} /> : <Plus size={16} />}
                {isSaving ? "Saving…" : "Save customer"}
              </button>
            </form>
          </section>
        )}

        <section className="customers-panel">
          <div className="customers-toolbar">
            <div className="search-box">
              <Search size={16} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, phone, or handle"
              />
            </div>
            <button className="filter-button" type="button" onClick={() => setSearch("")}>
              All customers
            </button>
          </div>

          {loading ? (
            <div className="empty-panel">
              <LoaderCircle size={22} className="spin" />
              <strong>Loading customers…</strong>
            </div>
          ) : filtered.length === 0 ? (
            <div className="empty-panel">
              <Users size={22} />
              <strong>{search ? "No customers match your search" : "No customers yet"}</strong>
              <span>{search ? "Try a different name, phone, or email." : "Add a customer when recording the first real order."}</span>
            </div>
          ) : (
            <div className="customers-table-wrap">
              <table className="customers-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Contact</th>
                    <th>Added</th>
                    <th>Notes</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <strong>{c.full_name}</strong>
                        <span>{c.phone ?? "—"}</span>
                      </td>
                      <td>{c.handle_or_email ?? "—"}</td>
                      <td>{c.created_at.slice(0, 10)}</td>
                      <td>{c.notes ?? "—"}</td>
                      <td>
                        <button className="icon-button" type="button" aria-label="Edit customer">
                          <Edit2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </section>
    </main>
  );
}
