"use client";

import {
  AlertTriangle,
  ArrowDownToLine,
  Award,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Edit3,
  Eye,
  LoaderCircle,
  MessageCircle,
  Package,
  Plus,
  ReceiptText,
  Search,
  ShoppingBag,
  Trash2,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import React, { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "../../components/AppShell";
import {
  DeleteOrderModal,
  EditOrderModal,
  ModalProduct,
} from "../../components/OrderModals";
import { deleteCustomerRecord } from "../../lib/order-actions";
import {
  ReceiptPayload,
  buildWhatsAppDebtReminderText,
  buildWhatsAppReceiptText,
  downloadReceiptPdf,
  openWhatsAppWithText,
} from "../../lib/receipts";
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

interface OrderLine {
  id: string;
  item_id: string;
  quantity: number;
  unit_list_price: number;
  unit_discount: number;
  unit_sold_price: number;
  unit_cogs_snapshot: number;
  catalog_items:
    | { id: string; name: string; sku: string; category: string }
    | { id: string; name: string; sku: string; category: string }[]
    | null;
}

interface CustomerOrder {
  id: string;
  order_code: string;
  customer_id: string | null;
  sale_date: string;
  sales_channel: string;
  gross_total: number;
  discount_total: number;
  net_total: number;
  payment_status: string;
  amount_paid: number;
  notes: string | null;
  sales_order_items: OrderLine[];
}

function unwrap<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

function formatMoneyKobo(kobo: number, currency = "NGN") {
  return `${currency} ${(kobo / 100).toLocaleString("en-NG", { minimumFractionDigits: 0 })}`;
}

export default function CustomersPage() {
  const { workspace, workspaceId, currency } = useWorkspace();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [products, setProducts] = useState<ModalProduct[]>([]);
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<"ALL" | "REPEAT" | "OWING" | "NO_ORDERS">("ALL");
  const [sortBy, setSortBy] = useState<"SPENT_DESC" | "ORDERS_DESC" | "RECENT_DESC" | "DEBT_DESC" | "NAME_ASC">("SPENT_DESC");

  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingCustomerId, setEditingCustomerId] = useState<string>("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Delete Customer Modal
  const [customerToDelete, setCustomerToDelete] = useState<{ customer: Customer; orderCount: number } | null>(null);
  const [deleteOrderMode, setDeleteOrderMode] = useState<"UNLINK_ORDERS" | "DELETE_ORDERS">("UNLINK_ORDERS");
  const [isDeletingCustomer, setIsDeletingCustomer] = useState(false);

  // Customer Detail Drawer / Modal
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [copiedOrderCode, setCopiedOrderCode] = useState<string | null>(null);

  // Edit / Drop Order Modals inside Customer History
  const [orderToEdit, setOrderToEdit] = useState<CustomerOrder | null>(null);
  const [orderToDelete, setOrderToDelete] = useState<CustomerOrder | null>(null);

  // Add/Edit Form state
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [handleOrEmail, setHandleOrEmail] = useState("");
  const [formNotes, setFormNotes] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const cid = params.get("customerId");
      if (cid) setSelectedCustomerId(cid);
    }
  }, []);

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

    const [{ data: custData, error: custErr }, { data: ordData }, { data: prodData }] = await Promise.all([
      client
        .from("customers")
        .select("id, full_name, phone, handle_or_email, notes, created_at")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false }),
      client
        .from("sales_orders")
        .select(`
          id, order_code, customer_id, sale_date, sales_channel,
          gross_total, discount_total, net_total, payment_status, amount_paid, notes,
          sales_order_items (
            id, item_id, quantity, unit_list_price, unit_discount, unit_sold_price, unit_cogs_snapshot,
            catalog_items ( id, name, sku, category )
          )
        `)
        .eq("workspace_id", workspaceId)
        .eq("is_voided", false)
        .order("sale_date", { ascending: false }),
      client
        .from("catalog_items")
        .select("id, sku, name, category, stock_on_hand, weighted_avg_cost, selling_price")
        .eq("workspace_id", workspaceId)
        .eq("is_active", true)
        .order("name"),
    ]);

    if (custErr) {
      setError(custErr.message);
    } else {
      setCustomers((custData ?? []) as Customer[]);
    }
    if (ordData) {
      setOrders(ordData as unknown as CustomerOrder[]);
    }
    if (prodData) {
      setProducts(prodData as ModalProduct[]);
    }
    setLoading(false);
  }, [workspaceId]);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  function openNewCustomerForm() {
    setEditingCustomerId("");
    setFullName("");
    setPhone("");
    setHandleOrEmail("");
    setFormNotes("");
    setError("");
    setShowAddForm(true);
  }

  function openEditCustomerForm(c: Customer) {
    setEditingCustomerId(c.id);
    setFullName(c.full_name);
    setPhone(c.phone || "");
    setHandleOrEmail(c.handle_or_email || "");
    setFormNotes(c.notes || "");
    setError("");
    setShowAddForm(true);
  }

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

    const payload = {
      workspace_id: workspaceId,
      full_name: fullName.trim(),
      phone: phone.trim() || null,
      handle_or_email: handleOrEmail.trim() || null,
      notes: formNotes.trim() || null,
    };

    const { error: saveErr } = editingCustomerId
      ? await client.from("customers").update(payload).eq("id", editingCustomerId)
      : await client.from("customers").insert(payload);

    if (saveErr) {
      setError(saveErr.message);
    } else {
      const savedName = fullName.trim();
      const wasEdit = Boolean(editingCustomerId);
      setEditingCustomerId("");
      setFullName("");
      setPhone("");
      setHandleOrEmail("");
      setFormNotes("");
      setShowAddForm(false);
      setNotice(wasEdit ? `Updated customer "${savedName}".` : `Added customer "${savedName}".`);
      await loadCustomers();
    }
    setIsSaving(false);
  }

  async function handleConfirmDeleteCustomer() {
    if (!customerToDelete || !workspaceId) return;
    setIsDeletingCustomer(true);
    setError("");
    const client = getSupabaseBrowserClient();
    if (!client) {
      setIsDeletingCustomer(false);
      return;
    }

    try {
      await deleteCustomerRecord(
        client,
        workspaceId,
        customerToDelete.customer.id,
        customerToDelete.orderCount > 0 ? deleteOrderMode : "UNLINK_ORDERS"
      );
      if (selectedCustomerId === customerToDelete.customer.id) {
        setSelectedCustomerId(null);
      }
      setNotice(
        `Customer "${customerToDelete.customer.full_name}" removed${
          customerToDelete.orderCount > 0 && deleteOrderMode === "DELETE_ORDERS"
            ? " along with their orders (stock restored)"
            : ""
        }.`
      );
      setCustomerToDelete(null);
      await loadCustomers();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to delete customer.");
    } finally {
      setIsDeletingCustomer(false);
    }
  }

  // Aggregate lifetime stats per customer
  const customerWithStats = useMemo(() => {
    const ordersByCust = new Map<string, CustomerOrder[]>();
    for (const o of orders) {
      if (!o.customer_id) continue;
      const arr = ordersByCust.get(o.customer_id) || [];
      arr.push(o);
      ordersByCust.set(o.customer_id, arr);
    }

    return customers.map((c) => {
      const custOrders = ordersByCust.get(c.id) || [];
      const orderCount = custOrders.length;
      const totalSpent = custOrders.reduce((s, o) => s + Number(o.net_total || 0), 0);
      const totalPaid = custOrders.reduce((s, o) => s + Number(o.amount_paid || 0), 0);
      const balanceDue = Math.max(0, totalSpent - totalPaid);
      const totalItems = custOrders.reduce(
        (s, o) => s + (o.sales_order_items || []).reduce((ls, l) => ls + Number(l.quantity), 0),
        0
      );
      const lastOrderDate = custOrders[0]?.sale_date.slice(0, 10) || "";

      const itemCounts = new Map<string, { name: string; sku: string; category: string; qty: number; spentKobo: number }>();
      for (const o of custOrders) {
        for (const l of o.sales_order_items || []) {
          const cat = unwrap(l.catalog_items);
          const key = l.item_id;
          const prev = itemCounts.get(key) || {
            name: cat?.name || "Product",
            sku: cat?.sku || "—",
            category: cat?.category || "",
            qty: 0,
            spentKobo: 0,
          };
          prev.qty += Number(l.quantity);
          prev.spentKobo += Math.max(0, Number(l.quantity) * Number(l.unit_list_price || 0) - Number(l.unit_discount || 0));
          itemCounts.set(key, prev);
        }
      }

      const purchasedProducts = Array.from(itemCounts.values()).sort((a, b) => b.qty - a.qty);

      return {
        customer: c,
        orders: custOrders,
        orderCount,
        totalItems,
        totalSpent,
        totalPaid,
        balanceDue,
        lastOrderDate,
        purchasedProducts,
      };
    });
  }, [customers, orders]);

  const kpiSummary = useMemo(() => {
    const repeatBuyers = customerWithStats.filter((x) => x.orderCount >= 2).length;
    const trackedRevenue = customerWithStats.reduce((s, x) => s + x.totalSpent, 0);
    const totalOwing = customerWithStats.reduce((s, x) => s + x.balanceDue, 0);
    return { repeatBuyers, trackedRevenue, totalOwing };
  }, [customerWithStats]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = customerWithStats.filter(({ customer: c, orderCount, balanceDue }) => {
      if (filterMode === "REPEAT" && orderCount < 2) return false;
      if (filterMode === "OWING" && balanceDue <= 0) return false;
      if (filterMode === "NO_ORDERS" && orderCount > 0) return false;

      if (q) {
        const match =
          c.full_name.toLowerCase().includes(q) ||
          (c.phone || "").toLowerCase().includes(q) ||
          (c.handle_or_email || "").toLowerCase().includes(q) ||
          (c.notes || "").toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "ORDERS_DESC") return b.orderCount - a.orderCount || b.totalSpent - a.totalSpent;
      if (sortBy === "RECENT_DESC") return b.lastOrderDate.localeCompare(a.lastOrderDate);
      if (sortBy === "DEBT_DESC") return b.balanceDue - a.balanceDue;
      if (sortBy === "NAME_ASC") return a.customer.full_name.localeCompare(b.customer.full_name);
      return b.totalSpent - a.totalSpent || b.orderCount - a.orderCount;
    });
  }, [customerWithStats, search, filterMode, sortBy]);

  const selectedEntry = useMemo(
    () => customerWithStats.find((x) => x.customer.id === selectedCustomerId) || null,
    [customerWithStats, selectedCustomerId]
  );

  function orderToReceipt(order: CustomerOrder, customer: Customer): ReceiptPayload {
    return {
      businessName: workspace?.business_name || "RIA Ledger",
      orderCode: order.order_code,
      saleDate: order.sale_date.slice(0, 10),
      currency,
      customerName: customer.full_name,
      customerPhone: customer.phone,
      channel: order.sales_channel,
      paymentStatus: order.payment_status,
      grossTotalNaira: order.gross_total / 100,
      discountTotalNaira: order.discount_total / 100,
      netTotalNaira: order.net_total / 100,
      amountPaidNaira: order.amount_paid / 100,
      notes: order.notes,
      items: (order.sales_order_items || []).map((l) => {
        const cat = unwrap(l.catalog_items);
        return {
          name: cat?.name || "Product",
          sku: cat?.sku,
          quantity: Number(l.quantity),
          unitPriceNaira: l.unit_list_price / 100,
          discountNaira: l.unit_discount / 100,
        };
      }),
    };
  }

  return (
    <AppShell
      pageTitle="Customer Directory & CRM"
      pageKicker="Buyers, Loyalty & Purchase History"
      actions={
        <button
          className="primary-button"
          type="button"
          onClick={openNewCustomerForm}
        >
          <Plus size={16} /> Add customer
        </button>
      }
    >
      {notice && (
        <div style={{ background: "#edf7f4", border: "1px solid #b7eee5", padding: "12px 18px", borderRadius: 8, marginBottom: 18, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--teal-dark)" }}>
            <CheckCircle2 size={18} />
            <strong>{notice}</strong>
          </div>
          <button type="button" onClick={() => setNotice("")} style={{ background: "none", border: 0, color: "var(--muted)" }}>
            <X size={15} />
          </button>
        </div>
      )}

      {error && !showAddForm && !customerToDelete && (
        <p className="login-error" style={{ marginBottom: 16 }} role="alert">
          {error}
        </p>
      )}

      {/* KPI Strip */}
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

        <article className="metric-card">
          <div className="metric-heading">
            <span>Repeat VIP buyers</span>
            <span className="metric-icon blue"><Award size={17} /></span>
          </div>
          <strong>{kpiSummary.repeatBuyers}</strong>
          <div className="metric-note">
            <span>Customers with 2+ separate orders</span>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-heading">
            <span>Tracked customer spend</span>
            <span className="metric-icon ochre"><ShoppingBag size={17} /></span>
          </div>
          <strong>{formatMoneyKobo(kpiSummary.trackedRevenue, currency)}</strong>
          <div className="metric-note">
            <span>Total sales linked to customers</span>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-heading">
            <span>Balances owing</span>
            <span className="metric-icon rose"><CreditCard size={17} /></span>
          </div>
          <strong style={{ color: kpiSummary.totalOwing > 0 ? "var(--danger)" : "inherit" }}>
            {formatMoneyKobo(kpiSummary.totalOwing, currency)}
          </strong>
          <div className="metric-note">
            {kpiSummary.totalOwing > 0 ? (
              <Link href="/sales?tab=debts" style={{ color: "var(--danger)", fontWeight: 600, textDecoration: "none" }}>
                Collect in Receivables →
              </Link>
            ) : (
              <span>All customer accounts settled</span>
            )}
          </div>
        </article>
      </section>

      {/* Directory Table */}
      <section className="panel" style={{ padding: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--line)", flexWrap: "wrap", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid var(--line)", borderRadius: 6, padding: "0 12px", background: "#fff", flex: "1 1 280px" }}>
            <Search size={16} style={{ color: "var(--muted)" }} />
            <input
              style={{ border: 0, padding: "9px 0", outline: 0, width: "100%", fontSize: 13 }}
              placeholder="Search by customer name, phone, handle, or notes…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <select
              value={filterMode}
              onChange={(e) => setFilterMode(e.target.value as typeof filterMode)}
              style={{ width: 185, padding: "8px 10px", fontSize: 13 }}
            >
              <option value="ALL">All customers</option>
              <option value="REPEAT">Repeat buyers (2+ orders)</option>
              <option value="OWING">Has balance owing</option>
              <option value="NO_ORDERS">No purchases yet</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              style={{ width: 205, padding: "8px 10px", fontSize: 13 }}
            >
              <option value="SPENT_DESC">Sort: Highest spender</option>
              <option value="ORDERS_DESC">Sort: Most orders</option>
              <option value="RECENT_DESC">Sort: Latest purchase</option>
              <option value="DEBT_DESC">Sort: Highest balance due</option>
              <option value="NAME_ASC">Sort: Name (A–Z)</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="empty-panel compact">
            <LoaderCircle size={20} className="spin" />
            <span>Loading customers &amp; purchase history…</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-panel" style={{ padding: "40px 20px" }}>
            <Users size={32} style={{ color: "var(--teal)" }} />
            <strong>{search || filterMode !== "ALL" ? "No customers match your filter" : "No customers registered yet"}</strong>
            <span>{search || filterMode !== "ALL" ? "Try clearing your filters or search keywords." : "Add buyers to track repeat purchases and send WhatsApp receipts."}</span>
            <button
              className="primary-button"
              type="button"
              style={{ marginTop: 14 }}
              onClick={openNewCustomerForm}
            >
              <Plus size={16} /> Add first customer
            </button>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="app-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Contact</th>
                  <th>Orders &amp; Items</th>
                  <th>Total Spent</th>
                  <th>Balance</th>
                  <th>Last Purchase</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(({ customer: c, orderCount, totalItems, totalSpent, balanceDue, lastOrderDate }) => (
                  <tr
                    key={c.id}
                    style={{ cursor: "pointer" }}
                    onClick={() => setSelectedCustomerId(c.id)}
                  >
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <strong style={{ fontSize: 14 }}>{c.full_name}</strong>
                        {orderCount >= 2 && (
                          <span
                            className="stock-badge healthy"
                            style={{ padding: "2px 7px", fontSize: 10.5 }}
                            title={`${orderCount} separate sales orders linked to this buyer. Click row to inspect or edit/drop orders.`}
                          >
                            ★ Repeat ({orderCount})
                          </span>
                        )}
                      </div>
                      {c.notes && (
                        <span style={{ display: "block", fontSize: 11.5, color: "var(--muted)", marginTop: 2 }}>
                          {c.notes}
                        </span>
                      )}
                    </td>
                    <td>
                      <div style={{ fontSize: 13 }}>{c.phone || "—"}</div>
                      <span style={{ fontSize: 11.5, color: "var(--muted)" }}>{c.handle_or_email || ""}</span>
                    </td>
                    <td>
                      <strong style={{ fontSize: 14 }}>{orderCount}</strong>{" "}
                      <span style={{ fontSize: 12, color: "var(--muted)" }}>
                        {orderCount === 1 ? "order" : "orders"} · {totalItems} {totalItems === 1 ? "item" : "items"}
                      </span>
                    </td>
                    <td>
                      <strong>{formatMoneyKobo(totalSpent, currency)}</strong>
                    </td>
                    <td>
                      {balanceDue > 0 ? (
                        <span className="stock-badge danger">
                          Owes {formatMoneyKobo(balanceDue, currency)}
                        </span>
                      ) : orderCount > 0 ? (
                        <span className="stock-badge healthy">Settled</span>
                      ) : (
                        <span style={{ color: "var(--muted)", fontSize: 12 }}>—</span>
                      )}
                    </td>
                    <td style={{ fontSize: 12.5, color: "var(--muted)" }}>
                      {lastOrderDate || "No orders yet"}
                    </td>
                    <td style={{ textAlign: "right" }} onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                        <button
                          type="button"
                          className="outline-button"
                          style={{ padding: "5px 10px", fontSize: 12 }}
                          onClick={() => setSelectedCustomerId(c.id)}
                          title="View & edit purchase history"
                        >
                          <Eye size={13} /> History
                        </button>
                        <button
                          type="button"
                          className="outline-button"
                          style={{ padding: "5px 8px", color: "var(--teal)" }}
                          onClick={() => openEditCustomerForm(c)}
                          title="Edit customer details"
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          type="button"
                          className="outline-button"
                          style={{ padding: "5px 8px", color: "var(--danger)", borderColor: "#fecaca" }}
                          onClick={() => {
                            setDeleteOrderMode("UNLINK_ORDERS");
                            setCustomerToDelete({ customer: c, orderCount });
                          }}
                          title="Delete / drop customer"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ── MODAL: ADD / EDIT CUSTOMER ── */}
      {showAddForm && (
        <div className="modal-overlay" onClick={() => setShowAddForm(false)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 540 }}>
            <div className="modal-header">
              <div>
                <span className="eyebrow">Customer CRM</span>
                <h3>{editingCustomerId ? "Edit Customer Profile" : "Add New Customer"}</h3>
                <p>Update contact details or open their orders to edit items, dates, and quantities.</p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setShowAddForm(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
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

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div className="form-group">
                    <label>WhatsApp / Phone number</label>
                    <input
                      placeholder="e.g. 0802 000 0000"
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
                </div>

                <div className="form-group">
                  <label>Notes <small>(optional)</small></label>
                  <input
                    placeholder="e.g. VIP buyer, prefers gold chronographs, delivery Victoria Island"
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                  />
                </div>

                {editingCustomerId && (
                  <div
                    style={{
                      background: "#f7f5ef",
                      border: "1px solid var(--line)",
                      borderRadius: 8,
                      padding: "10px 14px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <span style={{ fontSize: 12.5, color: "var(--muted)" }}>
                      Need to edit or drop what this customer bought?
                    </span>
                    <button
                      type="button"
                      className="outline-button"
                      style={{ padding: "5px 10px", fontSize: 12, background: "#fff" }}
                      onClick={() => {
                        const cid = editingCustomerId;
                        setShowAddForm(false);
                        setSelectedCustomerId(cid);
                      }}
                    >
                      Manage their orders →
                    </button>
                  </div>
                )}
              </div>

              {error && (
                <p className="login-error" style={{ marginTop: 12 }} role="alert">
                  {error}
                </p>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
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
                  {isSaving ? <LoaderCircle className="spin" size={16} /> : <Check size={16} />}
                  {isSaving ? "Saving…" : editingCustomerId ? "Update customer" : "Save customer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: DELETE / DROP CUSTOMER ── */}
      {customerToDelete && (
        <div className="modal-overlay" onClick={() => !isDeletingCustomer && setCustomerToDelete(null)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div style={{ display: "flex", gap: 14, alignItems: "flex-start", marginBottom: 14 }}>
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 10,
                  background: "var(--danger-light)",
                  color: "var(--danger)",
                  display: "grid",
                  placeItems: "center",
                  flexShrink: 0,
                }}
              >
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 style={{ fontFamily: "Georgia, serif", fontSize: 19, margin: 0 }}>Delete Customer</h3>
                <p style={{ fontSize: 13, color: "var(--muted)", marginTop: 4 }}>
                  Remove <strong>{customerToDelete.customer.full_name}</strong> from your customer directory?
                </p>
              </div>
            </div>

            {customerToDelete.orderCount > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 14 }}>
                <p style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink)" }}>
                  This customer has {customerToDelete.orderCount} linked sales order(s). What should happen to them?
                </p>

                <label
                  style={{
                    display: "flex",
                    gap: 10,
                    alignItems: "flex-start",
                    background: deleteOrderMode === "UNLINK_ORDERS" ? "#edf7f4" : "#f7f5ef",
                    border: `1px solid ${deleteOrderMode === "UNLINK_ORDERS" ? "var(--teal)" : "var(--line)"}`,
                    borderRadius: 8,
                    padding: "10px 12px",
                    fontSize: 12.5,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="radio"
                    name="deleteOrderMode"
                    checked={deleteOrderMode === "UNLINK_ORDERS"}
                    onChange={() => setDeleteOrderMode("UNLINK_ORDERS")}
                    style={{ width: "auto", marginTop: 2 }}
                  />
                  <div>
                    <strong>Keep sales orders as &quot;Walk-in Customer&quot;</strong>
                    <span style={{ display: "block", color: "var(--muted)", fontSize: 11.5 }}>
                      Preserves your revenue, stock, and cashbook history cleanly.
                    </span>
                  </div>
                </label>

                <label
                  style={{
                    display: "flex",
                    gap: 10,
                    alignItems: "flex-start",
                    background: deleteOrderMode === "DELETE_ORDERS" ? "#fef2f2" : "#f7f5ef",
                    border: `1px solid ${deleteOrderMode === "DELETE_ORDERS" ? "var(--danger)" : "var(--line)"}`,
                    borderRadius: 8,
                    padding: "10px 12px",
                    fontSize: 12.5,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="radio"
                    name="deleteOrderMode"
                    checked={deleteOrderMode === "DELETE_ORDERS"}
                    onChange={() => setDeleteOrderMode("DELETE_ORDERS")}
                    style={{ width: "auto", marginTop: 2 }}
                  />
                  <div>
                    <strong style={{ color: "var(--danger)" }}>Drop all their orders &amp; restore stock</strong>
                    <span style={{ display: "block", color: "var(--muted)", fontSize: 11.5 }}>
                      Removes their orders, returns items to inventory, and removes linked cashbook collections.
                    </span>
                  </div>
                </label>
              </div>
            )}

            {error && (
              <p className="login-error" style={{ marginBottom: 12 }} role="alert">
                {error}
              </p>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="outline-button"
                onClick={() => setCustomerToDelete(null)}
                disabled={isDeletingCustomer}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteCustomer}
                disabled={isDeletingCustomer}
                style={{
                  background: "var(--danger)",
                  color: "#fff",
                  border: 0,
                  borderRadius: 6,
                  padding: "9px 16px",
                  fontSize: 13,
                  fontWeight: 600,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                {isDeletingCustomer ? <LoaderCircle size={14} className="spin" /> : <Trash2 size={14} />}
                {isDeletingCustomer ? "Deleting…" : "Delete customer"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: CUSTOMER PURCHASE HISTORY & ITEMIZED CRM DETAIL ── */}
      {selectedEntry && (
        <div className="modal-overlay" onClick={() => setSelectedCustomerId(null)}>
          <div
            className="modal-dialog"
            onClick={(e) => e.stopPropagation()}
            style={{ width: "min(840px, 100%)", maxHeight: "90vh", overflowY: "auto" }}
          >
            <div className="modal-header">
              <div>
                <span className="eyebrow">Customer Purchase Profile</span>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <h3>{selectedEntry.customer.full_name}</h3>
                  {selectedEntry.orderCount >= 2 && (
                    <span className="stock-badge healthy">★ Repeat Buyer ({selectedEntry.orderCount} orders)</span>
                  )}
                </div>
                <p>
                  {selectedEntry.customer.phone || "No phone"} · {selectedEntry.customer.handle_or_email || "No handle"}
                  {selectedEntry.customer.notes ? ` · ${selectedEntry.customer.notes}` : ""}
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setSelectedCustomerId(null)}
              >
                <X size={18} />
              </button>
            </div>

            {/* Quick Actions Bar */}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 18 }}>
              <Link
                href={`/sales?tab=record&customerId=${selectedEntry.customer.id}`}
                className="primary-button"
                style={{ padding: "8px 14px", fontSize: 12.5 }}
              >
                <Plus size={14} /> Record new sale for {selectedEntry.customer.full_name.split(" ")[0]}
              </Link>
              {selectedEntry.customer.phone && (
                <button
                  type="button"
                  className="outline-button"
                  style={{ padding: "8px 14px", fontSize: 12.5, color: "#15803d", borderColor: "#bbf7d0" }}
                  onClick={() =>
                    openWhatsAppWithText(
                      `Hello ${selectedEntry.customer.full_name.split(" ")[0]}, thank you for shopping with *${workspace?.business_name || "us"}*!`,
                      selectedEntry.customer.phone
                    )
                  }
                >
                  <MessageCircle size={14} /> Message on WhatsApp
                </button>
              )}
              <button
                type="button"
                className="outline-button"
                style={{ padding: "8px 12px", fontSize: 12.5 }}
                onClick={() => {
                  const cust = selectedEntry.customer;
                  setSelectedCustomerId(null);
                  openEditCustomerForm(cust);
                }}
              >
                <Edit3 size={14} /> Edit details
              </button>
              <button
                type="button"
                className="outline-button"
                style={{ padding: "8px 12px", fontSize: 12.5, color: "var(--danger)", borderColor: "#fecaca" }}
                onClick={() => {
                  setDeleteOrderMode("UNLINK_ORDERS");
                  setCustomerToDelete({ customer: selectedEntry.customer, orderCount: selectedEntry.orderCount });
                }}
              >
                <Trash2 size={14} /> Delete customer
              </button>
            </div>

            {/* 4 Mini Summary Metrics */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 20 }}>
              <div style={{ background: "#edf7f4", padding: "12px 14px", borderRadius: 8 }}>
                <span style={{ fontSize: 11, color: "var(--muted)", textTransform: "uppercase", display: "block" }}>Lifetime Spend</span>
                <strong style={{ fontSize: 17, color: "var(--teal-dark)" }}>
                  {formatMoneyKobo(selectedEntry.totalSpent, currency)}
                </strong>
              </div>
              <div style={{ background: "#f7f5ef", padding: "12px 14px", borderRadius: 8 }}>
                <span style={{ fontSize: 11, color: "var(--muted)", textTransform: "uppercase", display: "block" }}>Total Orders</span>
                <strong style={{ fontSize: 17 }}>{selectedEntry.orderCount}</strong>
              </div>
              <div style={{ background: "#f7f5ef", padding: "12px 14px", borderRadius: 8 }}>
                <span style={{ fontSize: 11, color: "var(--muted)", textTransform: "uppercase", display: "block" }}>Items Bought</span>
                <strong style={{ fontSize: 17 }}>{selectedEntry.totalItems} units</strong>
              </div>
              <div style={{ background: selectedEntry.balanceDue > 0 ? "#fef2f2" : "#f7f5ef", padding: "12px 14px", borderRadius: 8 }}>
                <span style={{ fontSize: 11, color: "var(--muted)", textTransform: "uppercase", display: "block" }}>Balance Due</span>
                <strong style={{ fontSize: 17, color: selectedEntry.balanceDue > 0 ? "var(--danger)" : "var(--teal-dark)" }}>
                  {formatMoneyKobo(selectedEntry.balanceDue, currency)}
                </strong>
              </div>
            </div>

            {/* Aggregated Products Bought */}
            {selectedEntry.purchasedProducts.length > 0 && (
              <div style={{ marginBottom: 20 }}>
                <h4 style={{ fontFamily: "Georgia, serif", fontSize: 15, marginBottom: 10 }}>
                  Everything {selectedEntry.customer.full_name.split(" ")[0]} Has Bought
                </h4>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {selectedEntry.purchasedProducts.map((p) => (
                    <div
                      key={p.sku + p.name}
                      style={{
                        background: "#fff",
                        border: "1px solid var(--line)",
                        borderRadius: 6,
                        padding: "7px 12px",
                        fontSize: 12.5,
                      }}
                    >
                      <strong style={{ color: "var(--teal-dark)" }}>{p.qty}×</strong>{" "}
                      <strong>{p.name}</strong>{" "}
                      <span style={{ color: "var(--muted)", fontSize: 11 }}>
                        ({formatMoneyKobo(p.spentKobo, currency)})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Order-by-Order History with Edit & Drop Actions */}
            <div>
              <h4 style={{ fontFamily: "Georgia, serif", fontSize: 15, marginBottom: 10 }}>
                Order-by-Order History ({selectedEntry.orders.length})
              </h4>

              {selectedEntry.orders.length === 0 ? (
                <div className="empty-panel compact" style={{ border: "1px dashed var(--line)", borderRadius: 8 }}>
                  <Package size={24} style={{ color: "var(--teal)" }} />
                  <strong>No sales orders linked yet</strong>
                  <span>Select this customer when recording a sale to track their orders here.</span>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {selectedEntry.orders.map((ord) => {
                    const receipt = orderToReceipt(ord, selectedEntry.customer);
                    const ordBal = Math.max(0, ord.net_total - ord.amount_paid);
                    const txt = buildWhatsAppReceiptText(receipt);

                    return (
                      <div
                        key={ord.id}
                        style={{
                          background: "#fff",
                          border: "1px solid var(--line)",
                          borderRadius: 8,
                          padding: 14,
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
                          <div>
                            <strong style={{ fontSize: 14 }}>{ord.order_code}</strong>{" "}
                            <span style={{ color: "var(--muted)", fontSize: 12 }}>
                              · {ord.sale_date.slice(0, 10)} · {ord.sales_channel.replace("_", " ")}
                            </span>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span
                              className={`stock-badge ${
                                ord.payment_status === "PAID"
                                  ? "healthy"
                                  : ord.payment_status === "PARTIAL"
                                    ? "warning"
                                    : "danger"
                              }`}
                            >
                              {ord.payment_status}
                            </span>
                            <strong style={{ fontSize: 14.5 }}>{formatMoneyKobo(ord.net_total, currency)}</strong>
                          </div>
                        </div>

                        <div style={{ background: "#faf8f3", borderRadius: 6, padding: "8px 12px", fontSize: 12.5, marginBottom: 10 }}>
                          {(ord.sales_order_items || []).map((l) => {
                            const cat = unwrap(l.catalog_items);
                            const lineNet = Math.max(
                              0,
                              Number(l.quantity) * Number(l.unit_list_price || 0) - Number(l.unit_discount || 0)
                            );
                            return (
                              <div key={l.id} style={{ display: "flex", justifyContent: "space-between", padding: "3px 0" }}>
                                <span>
                                  <strong>{l.quantity}×</strong> {cat?.name || "Item"}{" "}
                                  <span style={{ color: "var(--muted)", fontSize: 11 }}>({cat?.sku || "—"})</span>
                                </span>
                                <span>{formatMoneyKobo(lineNet, currency)}</span>
                              </div>
                            );
                          })}
                          {ordBal > 0 && (
                            <div style={{ color: "var(--danger)", fontWeight: 600, marginTop: 4, borderTop: "1px dashed #e5e0d5", paddingTop: 4 }}>
                              Balance owing: {formatMoneyKobo(ordBal, currency)}
                            </div>
                          )}
                        </div>

                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "space-between", alignItems: "center" }}>
                          <div style={{ display: "flex", gap: 6 }}>
                            <button
                              type="button"
                              className="outline-button"
                              style={{ padding: "5px 10px", fontSize: 12, color: "var(--teal)" }}
                              onClick={() => setOrderToEdit(ord)}
                              title="Edit order customer, date, products, or quantity"
                            >
                              <Edit3 size={13} /> Edit order
                            </button>
                            <button
                              type="button"
                              className="outline-button"
                              style={{ padding: "5px 10px", fontSize: 12, color: "var(--danger)", borderColor: "#fecaca" }}
                              onClick={() => setOrderToDelete(ord)}
                              title="Delete this order and restore stock"
                            >
                              <Trash2 size={13} /> Delete
                            </button>
                          </div>

                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                            <button
                              type="button"
                              className="outline-button"
                              style={{ padding: "5px 10px", fontSize: 12, color: "#15803d", borderColor: "#bbf7d0" }}
                              onClick={() => openWhatsAppWithText(txt, selectedEntry.customer.phone)}
                            >
                              <MessageCircle size={13} /> WhatsApp Receipt
                            </button>
                            {ordBal > 0 && (
                              <button
                                type="button"
                                className="outline-button"
                                style={{ padding: "5px 10px", fontSize: 12, color: "var(--danger)", borderColor: "#fecaca" }}
                                onClick={() =>
                                  openWhatsAppWithText(
                                    buildWhatsAppDebtReminderText(receipt),
                                    selectedEntry.customer.phone
                                  )
                                }
                              >
                                <ReceiptText size={13} /> Debt Reminder
                              </button>
                            )}
                            <button
                              type="button"
                              className="outline-button"
                              style={{ padding: "5px 10px", fontSize: 12 }}
                              onClick={() => {
                                navigator.clipboard.writeText(txt);
                                setCopiedOrderCode(ord.order_code);
                                setTimeout(() => setCopiedOrderCode(null), 2000);
                              }}
                            >
                              {copiedOrderCode === ord.order_code ? <Check size={13} /> : <Copy size={13} />}
                              {copiedOrderCode === ord.order_code ? "Copied" : "Copy"}
                            </button>
                            <button
                              type="button"
                              className="outline-button"
                              style={{ padding: "5px 10px", fontSize: 12 }}
                              onClick={() => downloadReceiptPdf(receipt)}
                            >
                              <ArrowDownToLine size={13} /> PDF
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: EDIT ORDER FROM CUSTOMER HISTORY ── */}
      {orderToEdit && workspaceId && (
        <EditOrderModal
          order={orderToEdit}
          products={products}
          customers={customers}
          workspaceId={workspaceId}
          currency={currency}
          onClose={() => setOrderToEdit(null)}
          onSaved={(msg) => {
            setOrderToEdit(null);
            setNotice(msg);
            void loadCustomers();
          }}
        />
      )}

      {/* ── MODAL: DROP / DELETE ORDER FROM CUSTOMER HISTORY ── */}
      {orderToDelete && workspaceId && (
        <DeleteOrderModal
          order={orderToDelete}
          workspaceId={workspaceId}
          currency={currency}
          onClose={() => setOrderToDelete(null)}
          onDeleted={(msg) => {
            setOrderToDelete(null);
            setNotice(msg);
            void loadCustomers();
          }}
        />
      )}
    </AppShell>
  );
}
