"use client";

import {
  ArrowLeft,
  LoaderCircle,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";
import React, { FormEvent, useCallback, useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";
import { useWorkspace } from "../../lib/workspace-context";

interface Customer {
  id: string;
  full_name: string;
  phone: string | null;
  handle_or_email: string | null;
  notes: string | null;
  created_at: string;
}

export default function CustomersPage() {
  const { workspaceId, currency } = useWorkspace();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  // Form state
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [handleOrEmail, setHandleOrEmail] = useState("");
  const [formNotes, setFormNotes] = useState("");

  const loadCustomers = useCallback(async () => {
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
      .from("customers")
      .select("id, full_name, phone, handle_or_email, notes, created_at")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false });

    if (loadError) {
      setError(loadError.message);
    } else {
      setCustomers((data ?? []) as Customer[]);
    }
    setLoading(false);
  }, [workspaceId]);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId) {
      setError("No active workspace.");
      return;
    }
    if (!fullName.trim()) {
      setError("Full name is required.");
      return;
    }
    setError("");
    setIsSaving(true);
    const client = getSupabaseBrowserClient();
    if (!client) {
      setIsSaving(false);
      return;
    }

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
      setFullName("");
      setPhone("");
      setHandleOrEmail("");
      setFormNotes("");
      setShowAddForm(false);
      await loadCustomers();
    }
    setIsSaving(false);
  }

  const filtered = customers.filter(
    (c) =>
      c.full_name.toLowerCase().includes(search.toLowerCase()) ||
      (c.phone || "").includes(search) ||
      (c.handle_or_email || "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <AppShell
      pageTitle="Customer Directory"
      pageKicker="Buyers & CRM"
      actions={
        <button
          className="primary-button"
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
        >
          {showAddForm ? <X size={16} /> : <Plus size={16} />}
          {showAddForm ? "Close" : "Add customer"}
        </button>
      }
    >
      <section className="metric-grid">
        <article className="metric-card">
          <div className="metric-heading">
            <span>Total buyers</span>
            <span className="metric-icon teal"><Users size={17} /></span>
          </div>
          <strong>{customers.length}</strong>
          <div className="metric-note">
            <span>Registered customer profiles</span>
          </div>
        </article>
      </section>

      {/* Add Customer Form */}
      {showAddForm && (
        <section className="panel" style={{ border: "2px solid var(--teal)", marginBottom: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, borderBottom: "1px solid var(--line)", paddingBottom: 12 }}>
            <div>
              <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Add New Customer</h3>
              <p style={{ color: "var(--muted)", fontSize: 12 }}>Store contacts to link against sales orders and receivables</p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              style={{ background: "none", border: 0, color: "var(--muted)" }}
            >
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>
              <div className="form-group">
                <label>Customer full name *</label>
                <input
                  placeholder="e.g. Adebayo Ogunlesi"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  autoFocus
                />
              </div>

              <div className="form-group">
                <label>Phone number</label>
                <input
                  placeholder="e.g. +234 802 000 0000"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Instagram / Handle / Email</label>
                <input
                  placeholder="e.g. @amara_luxe"
                  value={handleOrEmail}
                  onChange={(e) => setHandleOrEmail(e.target.value)}
                />
              </div>

              <div className="form-group" style={{ gridColumn: "span 3" }}>
                <label>Notes <small>(optional)</small></label>
                <input
                  placeholder="e.g. VIP buyer, preferred delivery location Victoria Island"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                />
              </div>
            </div>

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
                {isSaving ? "Saving…" : "Save customer"}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Directory Table */}
      <section className="panel" style={{ padding: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--line)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid var(--line)", borderRadius: 6, padding: "0 12px", background: "#fff", width: 360 }}>
            <Search size={16} style={{ color: "var(--muted)" }} />
            <input
              style={{ border: 0, padding: "9px 0", outline: 0, width: "100%", fontSize: 13 }}
              placeholder="Search by customer name, phone, or handle…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <span style={{ fontSize: 12, color: "var(--muted)" }}>{filtered.length} customers found</span>
        </div>

        {loading ? (
          <div className="empty-panel compact">
            <LoaderCircle size={20} className="spin" />
            <span>Loading customers…</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-panel" style={{ padding: "40px 20px" }}>
            <Users size={32} style={{ color: "var(--teal)" }} />
            <strong>{search ? "No customers match your search" : "No customers registered yet"}</strong>
            <span>{search ? "Try searching with a different term." : "Add buyers to easily attach customer details to sales orders."}</span>
            <button
              className="primary-button"
              type="button"
              style={{ marginTop: 14 }}
              onClick={() => setShowAddForm(true)}
            >
              <Plus size={16} /> Add first customer
            </button>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="app-table">
              <thead>
                <tr>
                  <th>Customer name</th>
                  <th>Phone contact</th>
                  <th>Handle / Email</th>
                  <th>Notes</th>
                  <th>Date joined</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong style={{ fontSize: 14 }}>{c.full_name}</strong>
                    </td>
                    <td>{c.phone || "—"}</td>
                    <td>{c.handle_or_email || "—"}</td>
                    <td style={{ color: "var(--muted)", fontSize: 12.5 }}>{c.notes || "—"}</td>
                    <td>{c.created_at.slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AppShell>
  );
}
