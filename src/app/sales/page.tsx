"use client";

import { Decimal } from "decimal.js";
import {
  ArrowLeft,
  CheckCircle2,
  CircleDollarSign,
  CircleHelp,
  LoaderCircle,
  Package,
  Plus,
  ReceiptText,
  Trash2,
  TrendingUp,
  UserPlus,
  X,
} from "lucide-react";
import Link from "next/link";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "../../components/AppShell";
import {
  LUXURY_CATEGORIES,
  generateSmartSku,
  getCategoryPrefix,
} from "../../lib/categories";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";
import { useWorkspace } from "../../lib/workspace-context";

interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  stock_on_hand: number;
  weighted_avg_cost: number; // in Kobo
  selling_price: number;     // in Kobo
}

interface Customer {
  id: string;
  full_name: string;
  phone: string | null;
}

interface SaleLineItem {
  productId: string;
  quantity: number;
  unitPriceNaira: number;  // editable if negotiated
  unitCostNaira: number;   // WAC locked as COGS
  discountNaira: number;   // discount in Naira
}

type PaymentStatus = "PAID" | "PARTIAL" | "UNPAID";
type SalesChannel = "WHATSAPP" | "INSTAGRAM" | "IN_STORE" | "REFERRAL" | "WEBSITE" | "OTHER";

export default function SalesPage() {
  const { workspaceId, currency } = useWorkspace();

  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [savedOrderCode, setSavedOrderCode] = useState<string | null>(null);
  const [error, setError] = useState("");

  // Order Details
  const [orderCode, setOrderCode] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [channel, setChannel] = useState<SalesChannel>("IN_STORE");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>("PAID");
  const [paymentMethod, setPaymentMethod] = useState("BANK_TRANSFER");
  const [amountPaidNaira, setAmountPaidNaira] = useState("");
  const [orderNotes, setOrderNotes] = useState("");

  // Line items
  const [lines, setLines] = useState<SaleLineItem[]>([]);

  // On-the-fly "Add New Product" Modal
  const [showQuickAddProduct, setShowQuickAddProduct] = useState(false);
  const [newProdName, setNewProdName] = useState("");
  const [newProdCategory, setNewProdCategory] = useState("Wristwatches");
  const [newProdCostNaira, setNewProdCostNaira] = useState("");
  const [newProdSellNaira, setNewProdSellNaira] = useState("");
  const [newProdQty, setNewProdQty] = useState("1");
  const [isQuickAdding, setIsQuickAdding] = useState(false);

  // Initialize order code
  useEffect(() => {
    setOrderCode(`ORD-${Date.now().toString().slice(-5)}`);
  }, []);

  const loadData = useCallback(async () => {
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

    const [{ data: inv }, { data: cust }] = await Promise.all([
      client
        .from("catalog_items")
        .select("id, sku, name, category, stock_on_hand, weighted_avg_cost, selling_price")
        .eq("workspace_id", workspaceId)
        .eq("is_active", true)
        .order("name"),
      client
        .from("customers")
        .select("id, full_name, phone")
        .eq("workspace_id", workspaceId)
        .order("full_name"),
    ]);

    const prods = (inv ?? []) as Product[];
    setProducts(prods);
    if (cust) setCustomers(cust as Customer[]);

    // If lines are empty and products exist, default to first product
    setLines((prev) => {
      if (prev.length === 0 && prods.length > 0) {
        const first = prods[0];
        return [
          {
            productId: first.id,
            quantity: 1,
            unitPriceNaira: first.selling_price / 100,
            unitCostNaira: first.weighted_avg_cost / 100,
            discountNaira: 0,
          },
        ];
      }
      return prev;
    });

    setLoading(false);
  }, [workspaceId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // ── Line helpers ─────────────────────────────────────────────────────────
  function addLine() {
    if (products.length === 0) return;
    const prod = products[0];
    setLines((prev) => [
      ...prev,
      {
        productId: prod.id,
        quantity: 1,
        unitPriceNaira: prod.selling_price / 100,
        unitCostNaira: prod.weighted_avg_cost / 100,
        discountNaira: 0,
      },
    ]);
  }

  function removeLine(index: number) {
    setLines((prev) => prev.filter((_, i) => i !== index));
  }

  function handleProductChange(index: number, newProductId: string) {
    const prod = products.find((p) => p.id === newProductId);
    if (!prod) return;
    setLines((prev) =>
      prev.map((line, i) =>
        i === index
          ? {
              ...line,
              productId: newProductId,
              unitPriceNaira: prod.selling_price / 100,
              unitCostNaira: prod.weighted_avg_cost / 100,
            }
          : line
      )
    );
  }

  function updateLine(index: number, patch: Partial<SaleLineItem>) {
    setLines((prev) => prev.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  }

  // ── Live Profit & Totals Calculation ──────────────────────────────────────
  const totals = useMemo(() => {
    let grossTotal = 0;
    let discountTotal = 0;
    let cogsTotal = 0;

    for (const line of lines) {
      const lineGross = line.quantity * line.unitPriceNaira;
      const lineCogs = line.quantity * line.unitCostNaira;
      grossTotal += lineGross;
      discountTotal += line.discountNaira || 0;
      cogsTotal += lineCogs;
    }

    const netRevenue = Math.max(0, grossTotal - discountTotal);
    const netProfit = netRevenue - cogsTotal;
    const marginPercent = netRevenue > 0 ? ((netProfit / netRevenue) * 100).toFixed(1) : "0";

    return {
      grossTotal,
      discountTotal,
      netRevenue,
      cogsTotal,
      netProfit,
      marginPercent,
    };
  }, [lines]);

  // ── On-the-fly Product Creation ──────────────────────────────────────────
  async function handleQuickAddProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!workspaceId) return;
    if (!newProdName.trim()) return;

    setIsQuickAdding(true);
    setError("");

    const client = getSupabaseBrowserClient();
    if (!client) {
      setIsQuickAdding(false);
      return;
    }

    const costKobo = Math.round(Number(newProdCostNaira || 0) * 100);
    const sellKobo = Math.round(Number(newProdSellNaira || 0) * 100);
    const initialQty = Math.max(1, Number(newProdQty || 1));
    const generatedSku = generateSmartSku(newProdCategory, products.map((p) => p.sku), newProdName);

    // 1. Insert product
    const { data: item, error: itemErr } = await client
      .from("catalog_items")
      .insert({
        workspace_id: workspaceId,
        sku: generatedSku,
        name: newProdName.trim(),
        category: newProdCategory.trim() || "General Merchandise",
        stock_on_hand: initialQty,
        weighted_avg_cost: costKobo,
        selling_price: sellKobo,
        reorder_level: 2,
      })
      .select("id, sku, name, category, stock_on_hand, weighted_avg_cost, selling_price")
      .single();

    if (itemErr || !item) {
      setError(itemErr?.message || "Failed to add product.");
      setIsQuickAdding(false);
      return;
    }

    const newProd = item as Product;

    // 2. Add to products list & automatically select it for the current sale
    setProducts((prev) => [newProd, ...prev]);
    setLines((prev) => [
      ...prev,
      {
        productId: newProd.id,
        quantity: 1,
        unitPriceNaira: newProd.selling_price / 100,
        unitCostNaira: newProd.weighted_avg_cost / 100,
        discountNaira: 0,
      },
    ]);

    setNewProdName("");
    setNewProdCostNaira("");
    setNewProdSellNaira("");
    setNewProdQty("1");
    setShowQuickAddProduct(false);
    setIsQuickAdding(false);
  }

  // ── Complete Sale Execution ──────────────────────────────────────────────
  async function handleCompleteSale() {
    if (!workspaceId) {
      setError("No active workspace found.");
      return;
    }
    if (lines.length === 0 || !lines[0].productId) {
      setError("Please add at least one product to the sale.");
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

    const grossKobo = Math.round(totals.grossTotal * 100);
    const discountKobo = Math.round(totals.discountTotal * 100);
    const netKobo = Math.round(totals.netRevenue * 100);
    const paidKobo =
      paymentStatus === "PAID"
        ? netKobo
        : Math.round(Number(amountPaidNaira || 0) * 100);

    // 1. Insert Sales Order
    const { data: order, error: orderError } = await client
      .from("sales_orders")
      .insert({
        workspace_id: workspaceId,
        order_code: orderCode,
        customer_id: customerId || null,
        sales_channel: channel,
        gross_total: grossKobo,
        discount_total: discountKobo,
        net_total: netKobo,
        payment_status: paymentStatus,
        amount_paid: paidKobo,
        notes: orderNotes.trim() || null,
      })
      .select("id")
      .single();

    if (orderError || !order) {
      setError(orderError?.message || "Failed to create order.");
      setIsSaving(false);
      return;
    }

    // 2. Insert Sales Order Items
    const orderItems = lines.map((line) => {
      const listPriceKobo = Math.round(line.unitPriceNaira * 100);
      const discountKobo = Math.round((line.discountNaira || 0) * 100);
      const soldPriceKobo = Math.max(0, listPriceKobo - discountKobo);
      const cogsKobo = Math.round(line.unitCostNaira * 100);

      return {
        order_id: order.id,
        item_id: line.productId,
        quantity: line.quantity,
        unit_list_price: listPriceKobo,
        unit_discount: discountKobo,
        unit_sold_price: soldPriceKobo,
        unit_cogs_snapshot: cogsKobo,
      };
    });

    const { error: itemsError } = await client.from("sales_order_items").insert(orderItems);
    if (itemsError) {
      setError(itemsError.message);
      setIsSaving(false);
      return;
    }

    // 3. Decrement stock for each product in catalog
    for (const line of lines) {
      const product = products.find((p) => p.id === line.productId);
      if (product) {
        const remaining = Math.max(0, Number(product.stock_on_hand) - line.quantity);
        await client
          .from("catalog_items")
          .update({ stock_on_hand: remaining })
          .eq("id", line.productId);
      }
    }

    // 4. If paid and money collected, optionally record inflow into cashbook
    if (paidKobo > 0) {
      await client.from("cashbook_entries").insert({
        workspace_id: workspaceId,
        entry_date: new Date().toISOString().slice(0, 10),
        entry_type: "OTHER_INCOME",
        category: `Sale Collection (${orderCode})`,
        amount: paidKobo,
        payment_method: paymentMethod,
        notes: `Auto-recorded from Order ${orderCode}`,
      });
    }

    setSavedOrderCode(orderCode);
    setIsSaving(false);
  }

  // ── Success Confirmation Screen ──
  if (savedOrderCode) {
    return (
      <AppShell pageTitle="Sale Completed" pageKicker="Receipt & Confirmation">
        <div style={{ maxWidth: 540, margin: "40px auto", textAlign: "center", background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 10, padding: 36 }}>
          <CheckCircle2 size={44} style={{ color: "var(--teal)", margin: "0 auto 16px" }} />
          <h2 style={{ fontFamily: "Georgia, serif", fontSize: 26, marginBottom: 8 }}>Order {savedOrderCode} Completed</h2>
          <p style={{ color: "var(--muted)", fontSize: 13, marginBottom: 20 }}>
            Sale recorded successfully! Stock has been decremented, COGS locked, and profit added to your ledger.
          </p>

          <div style={{ background: "#edf7f4", padding: "16px 20px", borderRadius: 8, textAlign: "left", marginBottom: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
              <span>Total revenue collected:</span>
              <strong>{currency} {totals.netRevenue.toLocaleString("en-NG")}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", color: "var(--teal-dark)", fontSize: 15 }}>
              <span>Net profit made:</span>
              <strong>+{currency} {totals.netProfit.toLocaleString("en-NG")} ({totals.marginPercent}%)</strong>
            </div>
          </div>

          <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
            <button
              className="primary-button"
              type="button"
              onClick={() => {
                setSavedOrderCode(null);
                setOrderCode(`ORD-${Date.now().toString().slice(-5)}`);
                void loadData();
              }}
            >
              <Plus size={16} /> Record another sale
            </button>
            <Link className="outline-button" href="/">
              View dashboard
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      pageTitle="Record a Sale"
      pageKicker="Stock Out & Revenue"
      actions={
        <button
          className="primary-button"
          type="button"
          disabled={isSaving || lines.length === 0}
          onClick={handleCompleteSale}
        >
          {isSaving ? <LoaderCircle className="spin" size={16} /> : <ReceiptText size={16} />}
          {isSaving ? "Completing sale…" : "Complete sale"}
        </button>
      }
    >
      <div style={{ display: "grid", gridTemplateColumns: "1.6fr 1fr", gap: 24, alignItems: "start" }}>
        {/* Left Column: Form Details & Line Items */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {error && (
            <p className="login-error" role="alert" style={{ marginBottom: 4 }}>
              {error}
            </p>
          )}

          {/* Section 1: Customer & Channel */}
          <section className="panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, borderBottom: "1px solid var(--line)", paddingBottom: 12 }}>
              <div>
                <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Order Details</h3>
                <p style={{ color: "var(--muted)", fontSize: 12 }}>Customer contact, channel, and payment mode</p>
              </div>
              <span style={{ fontSize: 12, color: "var(--teal)", fontWeight: 600 }}>{orderCode}</span>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
              <div className="form-group">
                <label>Customer</label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                >
                  <option value="">— Walk-in / Anonymous customer —</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name} {c.phone ? `(${c.phone})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Sales channel</label>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as SalesChannel)}
                >
                  <option value="IN_STORE">In Store / Walk-in</option>
                  <option value="WHATSAPP">WhatsApp</option>
                  <option value="INSTAGRAM">Instagram</option>
                  <option value="WEBSITE">Website</option>
                  <option value="REFERRAL">Referral / Word of Mouth</option>
                  <option value="OTHER">Other Channel</option>
                </select>
              </div>

              <div className="form-group">
                <label>Payment status</label>
                <select
                  value={paymentStatus}
                  onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                >
                  <option value="PAID">Paid in full</option>
                  <option value="PARTIAL">Partial payment (Deposit)</option>
                  <option value="UNPAID">Unpaid (Credit / Invoice)</option>
                </select>
              </div>

              <div className="form-group">
                <label>Payment method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  <option value="BANK_TRANSFER">Bank transfer</option>
                  <option value="POS">POS Terminal</option>
                  <option value="CASH">Cash</option>
                </select>
              </div>

              {paymentStatus === "PARTIAL" && (
                <div className="form-group" style={{ gridColumn: "span 2" }}>
                  <label>Amount paid now ({currency})</label>
                  <input
                    type="number"
                    placeholder="0"
                    value={amountPaidNaira}
                    onChange={(e) => setAmountPaidNaira(e.target.value)}
                  />
                  <small style={{ color: "var(--muted)", fontSize: 11 }}>
                    Remaining balance will be automatically tracked under Accounts Receivable.
                  </small>
                </div>
              )}
            </div>
          </section>

          {/* Section 2: Items in this order */}
          <section className="panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, borderBottom: "1px solid var(--line)", paddingBottom: 12 }}>
              <div>
                <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Items Sold</h3>
                <p style={{ color: "var(--muted)", fontSize: 12 }}>Pick from catalog or add a new product directly</p>
              </div>

              <button
                type="button"
                className="outline-button"
                style={{ padding: "6px 12px", fontSize: 12, color: "var(--teal)", borderColor: "var(--teal)" }}
                onClick={() => setShowQuickAddProduct(true)}
              >
                <Plus size={14} /> Add new product on the fly
              </button>
            </div>

            {loading ? (
              <div className="empty-panel compact">
                <LoaderCircle size={20} className="spin" />
                <span>Loading available inventory…</span>
              </div>
            ) : products.length === 0 ? (
              <div className="empty-panel compact">
                <Package size={24} style={{ color: "var(--teal)" }} />
                <strong>No products in inventory yet</strong>
                <span>Click &quot;Add new product on the fly&quot; above to add what you sold right now!</span>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {lines.map((line, idx) => {
                  const product = products.find((p) => p.id === line.productId);
                  const lineProfit = (line.unitPriceNaira - line.unitCostNaira) * line.quantity - (line.discountNaira || 0);
                  const lineTotal = line.quantity * line.unitPriceNaira - (line.discountNaira || 0);

                  return (
                    <div
                      key={idx}
                      style={{
                        background: "#fff",
                        border: "1px solid var(--line)",
                        borderRadius: 8,
                        padding: 16,
                        display: "flex",
                        flexDirection: "column",
                        gap: 12,
                      }}
                    >
                      <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                        <div style={{ flex: 2 }}>
                          <label style={{ display: "block", fontSize: 12, fontWeight: 500, marginBottom: 4 }}>
                            Product
                          </label>
                          <select
                            value={line.productId}
                            onChange={(e) => handleProductChange(idx, e.target.value)}
                            style={{ width: "100%", fontSize: 13.5 }}
                          >
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} — {currency} {(p.selling_price / 100).toLocaleString("en-NG")} ({p.stock_on_hand} in stock)
                              </option>
                            ))}
                          </select>
                        </div>

                        <div style={{ flex: 1 }}>
                          <label style={{ display: "block", fontSize: 12, fontWeight: 500, marginBottom: 4 }}>
                            Qty sold
                          </label>
                          <input
                            type="number"
                            min="1"
                            max={product?.stock_on_hand || 9999}
                            value={line.quantity}
                            onChange={(e) => updateLine(idx, { quantity: Math.max(1, Number(e.target.value)) })}
                          />
                        </div>

                        <div style={{ flex: 1.2 }}>
                          <label style={{ display: "block", fontSize: 12, fontWeight: 500, marginBottom: 4 }}>
                            Price ({currency})
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={line.unitPriceNaira}
                            onChange={(e) => updateLine(idx, { unitPriceNaira: Math.max(0, Number(e.target.value)) })}
                          />
                        </div>

                        {lines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeLine(idx)}
                            style={{ background: "none", border: 0, color: "var(--danger)", padding: "26px 4px 0", cursor: "pointer" }}
                            title="Remove item"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>

                      {/* Line Profit Breakdown */}
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8faf9", padding: "8px 12px", borderRadius: 6, fontSize: 12.5 }}>
                        <div>
                          <span style={{ color: "var(--muted)" }}>Cost (what you bought it): </span>
                          <strong>{currency} {(line.unitCostNaira * line.quantity).toLocaleString("en-NG")}</strong>
                        </div>

                        <div>
                          <span style={{ color: "var(--muted)" }}>Line total: </span>
                          <strong style={{ fontSize: 14 }}>{currency} {lineTotal.toLocaleString("en-NG")}</strong>
                        </div>

                        <div style={{ color: lineProfit >= 0 ? "var(--teal-dark)" : "var(--danger)", fontWeight: 600 }}>
                          Profit on this item: +{currency} {lineProfit.toLocaleString("en-NG")}
                        </div>
                      </div>
                    </div>
                  );
                })}

                <button
                  type="button"
                  className="outline-button"
                  style={{ alignSelf: "flex-start", marginTop: 4 }}
                  onClick={addLine}
                >
                  <Plus size={15} /> Add another line item
                </button>
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Order Summary & Real-time Profit Calculation */}
        <aside style={{ position: "sticky", top: 90 }}>
          <div className="panel" style={{ background: "#fff", borderColor: "#cce9e2" }}>
            <div style={{ borderBottom: "1px solid var(--line)", paddingBottom: 12, marginBottom: 16 }}>
              <span className="eyebrow">Real-time Economics</span>
              <h3 style={{ fontFamily: "Georgia, serif", fontSize: 20 }}>Order Summary</h3>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 12, fontSize: 13.5 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "var(--muted)" }}>Gross sales:</span>
                <strong>{currency} {totals.grossTotal.toLocaleString("en-NG")}</strong>
              </div>

              {totals.discountTotal > 0 && (
                <div style={{ display: "flex", justifyContent: "space-between", color: "var(--danger)" }}>
                  <span>Discount:</span>
                  <strong>− {currency} {totals.discountTotal.toLocaleString("en-NG")}</strong>
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid var(--line)", paddingTop: 10, fontSize: 15 }}>
                <span>Net revenue:</span>
                <strong style={{ fontSize: 17, color: "var(--ink)" }}>
                  {currency} {totals.netRevenue.toLocaleString("en-NG")}
                </strong>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", color: "var(--muted)" }}>
                <span>Landed cost (COGS):</span>
                <span>{currency} {totals.cogsTotal.toLocaleString("en-NG")}</span>
              </div>

              {/* Instant Profit Highlight Box */}
              <div
                style={{
                  background: totals.netProfit >= 0 ? "#edf7f4" : "#fef2f2",
                  border: `1px solid ${totals.netProfit >= 0 ? "#b7eee5" : "#fecaca"}`,
                  borderRadius: 8,
                  padding: "14px 16px",
                  marginTop: 8,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <span style={{ display: "block", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: totals.netProfit >= 0 ? "var(--teal)" : "var(--danger)", fontWeight: 700 }}>
                      True Gross Profit
                    </span>
                    <strong style={{ fontSize: 20, color: totals.netProfit >= 0 ? "var(--teal-dark)" : "var(--danger)" }}>
                      +{currency} {totals.netProfit.toLocaleString("en-NG")}
                    </strong>
                  </div>
                  <span style={{ fontSize: 14, fontWeight: 700, color: totals.netProfit >= 0 ? "var(--teal-dark)" : "var(--danger)" }}>
                    {totals.marginPercent}% margin
                  </span>
                </div>
                <small style={{ display: "block", color: "var(--muted)", fontSize: 11, marginTop: 4 }}>
                  Calculated from exact purchase cost snapshot.
                </small>
              </div>

              <button
                className="primary-button"
                type="button"
                style={{ width: "100%", justifyContent: "center", padding: 13, fontSize: 15, marginTop: 12 }}
                disabled={isSaving || lines.length === 0}
                onClick={handleCompleteSale}
              >
                {isSaving ? <LoaderCircle className="spin" size={17} /> : <ReceiptText size={17} />}
                {isSaving ? "Saving order…" : "Complete sale"}
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* ── QUICK ADD PRODUCT MODAL (ON-THE-FLY) ── */}
      {showQuickAddProduct && (
        <div className="modal-overlay" onClick={() => setShowQuickAddProduct(false)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>Add Product On The Fly</h3>
                <p>Not in the catalog yet? Add it here with cost and selling price to sell it right now.</p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setShowQuickAddProduct(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleQuickAddProduct}>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div className="form-group">
                  <label>Product name *</label>
                  <input
                    placeholder="e.g. Italian Leather Oxford Shoes"
                    value={newProdName}
                    onChange={(e) => setNewProdName(e.target.value)}
                    required
                    autoFocus
                  />
                </div>

                <div className="form-group">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                    <label style={{ margin: 0 }}>Category *</label>
                    <span style={{ fontSize: 11, color: "var(--teal)" }}>
                      Smart prefix: <strong>{getCategoryPrefix(newProdCategory)}</strong>
                    </span>
                  </div>
                  <select
                    value={newProdCategory}
                    onChange={(e) => setNewProdCategory(e.target.value)}
                    required
                    style={{ padding: "9px 12px", border: "1px solid var(--line)", borderRadius: 6, background: "#fff", fontSize: 13 }}
                  >
                    {LUXURY_CATEGORIES.map((cat) => (
                      <option key={cat.name} value={cat.name}>
                        {cat.icon} {cat.name} ({cat.prefix})
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                  <div className="form-group">
                    <label>
                      Cost price ({currency}) *
                      <small style={{ display: "block" }}>What you bought it</small>
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="e.g. 15000"
                      value={newProdCostNaira}
                      onChange={(e) => setNewProdCostNaira(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>
                      Selling price ({currency}) *
                      <small style={{ display: "block" }}>What you sell it</small>
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="e.g. 28000"
                      value={newProdSellNaira}
                      onChange={(e) => setNewProdSellNaira(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>
                      Count received *
                      <small style={{ display: "block" }}>Stock on hand</small>
                    </label>
                    <input
                      type="number"
                      min="1"
                      placeholder="1"
                      value={newProdQty}
                      onChange={(e) => setNewProdQty(e.target.value)}
                      required
                    />
                  </div>
                </div>

                {Number(newProdSellNaira) > 0 && (
                  <div style={{ background: "#edf7f4", padding: "10px 14px", borderRadius: 6, fontSize: 12, color: "var(--teal-dark)" }}>
                    Profit on this item will be <strong>+{currency} {(Number(newProdSellNaira) - Number(newProdCostNaira || 0)).toLocaleString("en-NG")}</strong> per unit!
                  </div>
                )}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => setShowQuickAddProduct(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={isQuickAdding}
                >
                  {isQuickAdding ? <LoaderCircle className="spin" size={16} /> : <Plus size={16} />}
                  {isQuickAdding ? "Saving…" : "Save & select for this sale"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
