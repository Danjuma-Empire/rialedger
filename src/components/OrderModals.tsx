"use client";

import { AlertTriangle, Check, LoaderCircle, Plus, Trash2, X } from "lucide-react";
import React, { useMemo, useState } from "react";
import {
  BasicOrderItem,
  EditableOrderLineInput,
  deleteSalesOrder,
  updateSalesOrder,
} from "../lib/order-actions";
import { getSupabaseBrowserClient } from "../lib/supabase-browser";

export interface ModalProduct {
  id: string;
  sku: string;
  name: string;
  category: string;
  stock_on_hand: number;
  weighted_avg_cost: number; // Kobo
  selling_price: number; // Kobo
}

export interface ModalCustomer {
  id: string;
  full_name: string;
  phone: string | null;
}

export interface EditableSalesOrder {
  id: string;
  order_code: string;
  customer_id: string | null;
  sale_date: string;
  sales_channel: string;
  net_total: number;
  amount_paid: number;
  payment_status: "PAID" | "PARTIAL" | "UNPAID" | string;
  notes: string | null;
  sales_order_items: BasicOrderItem[];
}

export function EditOrderModal({
  order,
  products,
  customers,
  workspaceId,
  currency,
  onClose,
  onSaved,
}: {
  order: EditableSalesOrder;
  products: ModalProduct[];
  customers: ModalCustomer[];
  workspaceId: string;
  currency: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [saleDate, setSaleDate] = useState(order.sale_date.slice(0, 10));
  const [customerId, setCustomerId] = useState(order.customer_id || "");
  const [channel, setChannel] = useState(order.sales_channel || "IN_STORE");
  const [paymentStatus, setPaymentStatus] = useState<"PAID" | "PARTIAL" | "UNPAID">(
    (order.payment_status as "PAID" | "PARTIAL" | "UNPAID") || "PAID"
  );
  const [amountPaidNaira, setAmountPaidNaira] = useState((order.amount_paid / 100).toString());
  const [paymentMethod, setPaymentMethod] = useState("BANK_TRANSFER");
  const [notes, setNotes] = useState(order.notes || "");

  const [lines, setLines] = useState<EditableOrderLineInput[]>(() => {
    if (order.sales_order_items && order.sales_order_items.length > 0) {
      return order.sales_order_items.map((item) => {
        const prod = products.find((p) => p.id === item.item_id);
        return {
          productId: item.item_id,
          quantity: Number(item.quantity || 1),
          unitPriceNaira: Number(item.unit_list_price ?? prod?.selling_price ?? 0) / 100,
          unitCostNaira: Number(item.unit_cogs_snapshot ?? prod?.weighted_avg_cost ?? 0) / 100,
          discountNaira: Number(item.unit_discount ?? 0) / 100,
        };
      });
    }
    if (products.length > 0) {
      const p = products[0];
      return [
        {
          productId: p.id,
          quantity: 1,
          unitPriceNaira: p.selling_price / 100,
          unitCostNaira: p.weighted_avg_cost / 100,
          discountNaira: 0,
        },
      ];
    }
    return [];
  });

  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const totals = useMemo(() => {
    let gross = 0;
    let discount = 0;
    let cogs = 0;
    for (const l of lines) {
      gross += l.quantity * l.unitPriceNaira;
      discount += l.discountNaira || 0;
      cogs += l.quantity * l.unitCostNaira;
    }
    const net = Math.max(0, gross - discount);
    const profit = net - cogs;
    const margin = net > 0 ? ((profit / net) * 100).toFixed(1) : "0";
    return { gross, discount, net, cogs, profit, margin };
  }, [lines]);

  function updateLine(idx: number, patch: Partial<EditableOrderLineInput>) {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  }

  function handleProductChange(idx: number, newProductId: string) {
    const p = products.find((item) => item.id === newProductId);
    if (!p) return;
    updateLine(idx, {
      productId: newProductId,
      unitPriceNaira: p.selling_price / 100,
      unitCostNaira: p.weighted_avg_cost / 100,
    });
  }

  function addLine() {
    if (products.length === 0) return;
    const p = products[0];
    setLines((prev) => [
      ...prev,
      {
        productId: p.id,
        quantity: 1,
        unitPriceNaira: p.selling_price / 100,
        unitCostNaira: p.weighted_avg_cost / 100,
        discountNaira: 0,
      },
    ]);
  }

  function removeLine(idx: number) {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (lines.length === 0) {
      setError("Order must contain at least one product.");
      return;
    }

    setError("");
    setIsSaving(true);
    const client = getSupabaseBrowserClient();
    if (!client) {
      setError("Supabase is not configured.");
      setIsSaving(false);
      return;
    }

    try {
      await updateSalesOrder(client, workspaceId, {
        orderId: order.id,
        orderCode: order.order_code,
        originalItems: order.sales_order_items || [],
        customerId: customerId || null,
        saleDate,
        salesChannel: channel,
        paymentStatus,
        amountPaidNaira: Number(amountPaidNaira || 0),
        paymentMethod,
        notes,
        lines,
      });
      onSaved(`Order ${order.order_code} updated — inventory stock and cashbook synced.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update order.");
      setIsSaving(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-dialog"
        onClick={(e) => e.stopPropagation()}
        style={{ width: "min(760px, 100%)", maxHeight: "90vh", overflowY: "auto" }}
      >
        <div className="modal-header">
          <div>
            <span className="eyebrow">Edit Order &amp; Sync Inventory</span>
            <h3>Edit Order {order.order_code}</h3>
            <p>Change customer, sale date, products, quantities, prices, or payment status cleanly.</p>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {error && (
            <p className="login-error" style={{ marginBottom: 14 }} role="alert">
              {error}
            </p>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
            <div className="form-group">
              <label>Customer</label>
              <select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">— Walk-in / Anonymous customer —</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} {c.phone ? `(${c.phone})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Sale Date *</label>
              <input
                type="date"
                value={saleDate}
                onChange={(e) => setSaleDate(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label>Sales Channel</label>
              <select value={channel} onChange={(e) => setChannel(e.target.value)}>
                <option value="IN_STORE">In Store / Walk-in</option>
                <option value="WHATSAPP">WhatsApp</option>
                <option value="INSTAGRAM">Instagram</option>
                <option value="WEBSITE">Website</option>
                <option value="REFERRAL">Referral</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div className="form-group">
              <label>Payment Status</label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as "PAID" | "PARTIAL" | "UNPAID")}
              >
                <option value="PAID">Paid in full</option>
                <option value="PARTIAL">Partial payment</option>
                <option value="UNPAID">Unpaid (Credit)</option>
              </select>
            </div>

            {paymentStatus === "PARTIAL" && (
              <>
                <div className="form-group">
                  <label>Amount Paid ({currency})</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={amountPaidNaira}
                    onChange={(e) => setAmountPaidNaira(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>Payment Method</label>
                  <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                    <option value="BANK_TRANSFER">Bank transfer</option>
                    <option value="POS">POS Terminal</option>
                    <option value="CASH">Cash</option>
                  </select>
                </div>
              </>
            )}

            <div className="form-group" style={{ gridColumn: "span 2" }}>
              <label>Notes <small>(optional)</small></label>
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Delivery or order notes" />
            </div>
          </div>

          {/* Order Items Editor */}
          <div style={{ marginBottom: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <strong style={{ fontSize: 13 }}>Items Bought</strong>
              <button type="button" className="outline-button" style={{ padding: "5px 10px", fontSize: 12 }} onClick={addLine}>
                <Plus size={13} /> Add item
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {lines.map((line, idx) => (
                <div
                  key={idx}
                  style={{
                    background: "#faf8f3",
                    border: "1px solid var(--line)",
                    borderRadius: 8,
                    padding: 12,
                    display: "grid",
                    gridTemplateColumns: "2fr 0.65fr 0.9fr 0.85fr auto",
                    gap: 8,
                    alignItems: "end",
                  }}
                >
                  <div>
                    <label style={{ display: "block", fontSize: 11, fontWeight: 600, marginBottom: 3 }}>Product</label>
                    <select
                      value={line.productId}
                      onChange={(e) => handleProductChange(idx, e.target.value)}
                      style={{ fontSize: 12.5, padding: "7px 8px" }}
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          [{p.sku}] {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: 11, fontWeight: 600, marginBottom: 3 }}>Qty</label>
                    <input
                      type="number"
                      min="1"
                      value={line.quantity}
                      onChange={(e) => updateLine(idx, { quantity: Math.max(1, Number(e.target.value)) })}
                      style={{ padding: "7px 8px", fontSize: 12.5 }}
                    />
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: 11, fontWeight: 600, marginBottom: 3 }}>Price ({currency})</label>
                    <input
                      type="number"
                      min="0"
                      value={line.unitPriceNaira}
                      onChange={(e) => updateLine(idx, { unitPriceNaira: Math.max(0, Number(e.target.value)) })}
                      style={{ padding: "7px 8px", fontSize: 12.5 }}
                    />
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: 11, fontWeight: 600, marginBottom: 3 }}>Disc. ({currency})</label>
                    <input
                      type="number"
                      min="0"
                      value={line.discountNaira}
                      onChange={(e) => updateLine(idx, { discountNaira: Math.max(0, Number(e.target.value)) })}
                      style={{ padding: "7px 8px", fontSize: 12.5 }}
                    />
                  </div>

                  {lines.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => removeLine(idx)}
                      style={{ background: "none", border: 0, color: "var(--danger)", padding: "7px 4px", cursor: "pointer" }}
                      title="Remove line"
                    >
                      <Trash2 size={15} />
                    </button>
                  ) : (
                    <span />
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="profit-preview-banner" style={{ marginTop: 0, marginBottom: 18 }}>
            <div>
              <strong>Updated Total: {currency} {totals.net.toLocaleString("en-NG")}</strong>
              <span>Landed COGS: {currency} {totals.cogs.toLocaleString("en-NG")}</span>
            </div>
            <div style={{ textAlign: "right" }}>
              <strong style={{ color: totals.profit >= 0 ? "var(--teal-dark)" : "var(--danger)" }}>
                Profit: {totals.profit >= 0 ? "+" : ""}{currency} {totals.profit.toLocaleString("en-NG")} ({totals.margin}%)
              </strong>
              <span>Stock &amp; cashbook update automatically</span>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
            <button type="button" className="outline-button" onClick={onClose} disabled={isSaving}>
              Cancel
            </button>
            <button type="submit" className="primary-button" disabled={isSaving}>
              {isSaving ? <LoaderCircle size={15} className="spin" /> : <Check size={15} />}
              {isSaving ? "Saving changes…" : "Save order changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function DeleteOrderModal({
  order,
  workspaceId,
  currency,
  onClose,
  onDeleted,
}: {
  order: EditableSalesOrder;
  workspaceId: string;
  currency: string;
  onClose: () => void;
  onDeleted: (message: string) => void;
}) {
  const [restoreStock, setRestoreStock] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState("");

  async function handleConfirm() {
    setError("");
    setIsDeleting(true);
    const client = getSupabaseBrowserClient();
    if (!client) {
      setError("Supabase is not configured.");
      setIsDeleting(false);
      return;
    }

    try {
      await deleteSalesOrder(client, workspaceId, order, restoreStock);
      onDeleted(
        `Order ${order.order_code} removed${restoreStock ? " and sold stock restored to inventory" : ""}.`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to delete order.");
      setIsDeleting(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={() => !isDeleting && onClose()}>
      <div className="modal-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 450 }}>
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
            <h3 style={{ fontFamily: "Georgia, serif", fontSize: 19, margin: 0 }}>Delete Recorded Sale</h3>
            <p style={{ fontSize: 13, color: "var(--muted)", marginTop: 4 }}>
              Permanently delete <strong>{order.order_code}</strong> ({currency} {(order.net_total / 100).toLocaleString("en-NG")}) from sales history and remove its linked cashbook entry?
            </p>
          </div>
        </div>

        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            background: "#f7f5ef",
            border: "1px solid var(--line)",
            padding: "10px 12px",
            borderRadius: 8,
            fontSize: 13,
            cursor: "pointer",
            marginBottom: 14,
          }}
        >
          <input
            type="checkbox"
            checked={restoreStock}
            onChange={(e) => setRestoreStock(e.target.checked)}
            style={{ width: "auto" }}
          />
          <span>Restore sold units back into inventory stock</span>
        </label>

        {error && (
          <p className="login-error" style={{ marginBottom: 12 }} role="alert">
            {error}
          </p>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
          <button type="button" className="outline-button" onClick={onClose} disabled={isDeleting}>
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isDeleting}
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
            {isDeleting ? <LoaderCircle size={14} className="spin" /> : <Trash2 size={14} />}
            {isDeleting ? "Deleting…" : "Delete sale"}
          </button>
        </div>
      </div>
    </div>
  );
}
