"use client";

import { Decimal } from "decimal.js";
import {
  ArrowLeft,
  CheckCircle2,
  CircleHelp,
  LoaderCircle,
  Plus,
  ReceiptText,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";

// ── types ──────────────────────────────────────────────────────────────────
interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  stock_on_hand: number;
  weighted_avg_cost: number;
  selling_price: number;
}

interface Customer {
  id: string;
  full_name: string;
  phone: string | null;
}

interface LineItem {
  productId: string;
  quantity: number;
  discount: number; // in kobo
}

type PaymentStatus = "PAID" | "PARTIAL" | "UNPAID";
type SalesChannel = "WHATSAPP" | "INSTAGRAM" | "IN_STORE" | "REFERRAL" | "WEBSITE" | "OTHER";

const CHANNELS: SalesChannel[] = ["WHATSAPP", "INSTAGRAM", "IN_STORE", "REFERRAL", "WEBSITE", "OTHER"];

const money = (val: Decimal | number) =>
  `NGN ${new Decimal(val).toDecimalPlaces(0).toNumber().toLocaleString("en-NG")}`;

function generateOrderCode() {
  return `ORD-${Date.now().toString().slice(-5)}`;
}

// ── component ──────────────────────────────────────────────────────────────
export default function SalesPage() {
  const [workspaceId] = useState(() =>
    typeof window === "undefined" ? "" : localStorage.getItem("ria-ledger-active-workspace") ?? ""
  );

  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null); // order_code on success
  const [error, setError] = useState("");

  // Order form state
  const [customerId, setCustomerId] = useState("");
  const [channel, setChannel] = useState<SalesChannel>("WHATSAPP");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>("PAID");
  const [amountPaid, setAmountPaid] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [lines, setLines] = useState<LineItem[]>([{ productId: "", quantity: 1, discount: 0 }]);
  const [orderCode, setOrderCode] = useState("");

  const loadData = useCallback(async () => {
    if (!workspaceId) return;
    const client = getSupabaseBrowserClient();
    if (!client) return;
    const [{ data: inv }, { data: cust }] = await Promise.all([
      client
        .from("catalog_items")
        .select("id, sku, name, category, stock_on_hand, weighted_avg_cost, selling_price")
        .eq("workspace_id", workspaceId)
        .eq("is_active", true)
        .gt("stock_on_hand", 0)
        .order("name"),
      client.from("customers").select("id, full_name, phone").eq("workspace_id", workspaceId).order("full_name"),
    ]);
    if (inv) setProducts(inv as Product[]);
    if (cust) setCustomers(cust as Customer[]);
    if (inv && inv.length > 0) {
      setLines([{ productId: (inv as Product[])[0].id, quantity: 1, discount: 0 }]);
    }
    setLoading(false);
  }, [workspaceId]);

  useEffect(() => {
    setOrderCode(`ORD-${Date.now().toString().slice(-5)}`);
    void loadData();
  }, [loadData]);

  // ── Line helpers ───────────────────────────────────────────────────────
  function addLine() {
    setLines((prev) => [...prev, { productId: products[0]?.id ?? "", quantity: 1, discount: 0 }]);
  }

  function removeLine(index: number) {
    setLines((prev) => prev.filter((_, i) => i !== index));
  }

  function updateLine(index: number, patch: Partial<LineItem>) {
    setLines((prev) => prev.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  }

  // ── Totals ──────────────────────────────────────────────────────────────
  const totals = useMemo(() => {
    let grossSales = new Decimal(0);
    let discountsTotal = new Decimal(0);
    let cogsTotal = new Decimal(0);

    for (const line of lines) {
      const product = products.find((p) => p.id === line.productId);
      if (!product) continue;
      const qty = new Decimal(line.quantity);
      const lineGross = qty.times(product.selling_price);
      const lineDiscount = new Decimal(line.discount);
      grossSales = grossSales.plus(lineGross);
      discountsTotal = discountsTotal.plus(lineDiscount);
      cogsTotal = cogsTotal.plus(qty.times(product.weighted_avg_cost));
    }

    const netRevenue = Decimal.max(0, grossSales.minus(discountsTotal));
    const grossProfit = netRevenue.minus(cogsTotal);
    const receivable = paymentStatus === "PAID" ? netRevenue : new Decimal(amountPaid || 0);

    return { grossSales, discountsTotal, netRevenue, cogsTotal, grossProfit, receivable };
  }, [lines, products, paymentStatus, amountPaid]);

  // ── Complete sale ───────────────────────────────────────────────────────
  async function handleCompleteSale() {
    if (!workspaceId) { setError("No active workspace."); return; }
    if (lines.length === 0 || !lines[0].productId) { setError("Add at least one item."); return; }
    setError("");
    setIsSaving(true);
    const client = getSupabaseBrowserClient();
    if (!client) { setError("Supabase not configured."); setIsSaving(false); return; }

    // 1. Create the sales order
    const { data: order, error: orderError } = await client
      .from("sales_orders")
      .insert({
        workspace_id: workspaceId,
        order_code: orderCode,
        customer_id: customerId || null,
        sales_channel: channel,
        gross_total: totals.grossSales.toFixed(0),
        discount_total: totals.discountsTotal.toFixed(0),
        net_total: totals.netRevenue.toFixed(0),
        payment_status: paymentStatus,
        amount_paid: paymentStatus === "PAID"
          ? totals.netRevenue.toFixed(0)
          : new Decimal(amountPaid || 0).toFixed(0),
        notes: orderNotes.trim() || null,
      })
      .select("id")
      .single();

    if (orderError || !order) {
      setError(orderError?.message ?? "Failed to create order.");
      setIsSaving(false);
      return;
    }

    // 2. Insert order items
    const orderItems = lines
      .map((line) => {
        const product = products.find((p) => p.id === line.productId);
        if (!product) return null;
        const qty = new Decimal(line.quantity);
        const unitDiscount = qty.isZero() ? new Decimal(0) : new Decimal(line.discount).div(qty);
        return {
          order_id: order.id,
          item_id: line.productId,
          quantity: line.quantity,
          unit_list_price: product.selling_price,
          unit_discount: unitDiscount.toDecimalPlaces(0).toNumber(),
          unit_sold_price: Math.max(0, product.selling_price - unitDiscount.toDecimalPlaces(0).toNumber()),
          unit_cogs_snapshot: product.weighted_avg_cost,
        };
      })
      .filter(Boolean);

    const { error: itemsError } = await client.from("sales_order_items").insert(orderItems);
    if (itemsError) { setError(itemsError.message); setIsSaving(false); return; }

    // 3. Decrement stock for each product
    for (const line of lines) {
      const product = products.find((p) => p.id === line.productId);
      if (!product) continue;
      await client
        .from("catalog_items")
        .update({ stock_on_hand: Math.max(0, product.stock_on_hand - line.quantity) })
        .eq("id", line.productId);
    }

    setSaved(orderCode);
    setIsSaving(false);
  }

  // ── Render ──────────────────────────────────────────────────────────────
  if (saved) {
    return (
      <main className="workspace-created-page">
        <section className="workspace-created-card">
          <CheckCircle2 size={32} />
          <span className="section-kicker">Sale completed</span>
          <h1>Order {saved} recorded</h1>
          <p>Revenue, COGS snapshot, and stock levels have been updated in your workspace.</p>
          <div className="workspace-created-actions">
            <Link className="primary-button" href="/sales" onClick={() => setSaved(null)}>
              Record another sale
            </Link>
            <Link className="outline-button" href={workspaceId ? `/dashboard/${workspaceId}/overview` : "/"}>
              Back to overview
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="sales-page">
      <header className="sales-header">
        <Link className="back-link" href={workspaceId ? `/dashboard/${workspaceId}/overview` : "/"}>
          <ArrowLeft size={16} /> Back to overview
        </Link>
        <button
          className="primary-button"
          type="button"
          disabled={isSaving || loading || products.length === 0}
          onClick={handleCompleteSale}
        >
          {isSaving ? <LoaderCircle className="spin" size={16} /> : <ReceiptText size={16} />}
          {isSaving ? "Completing sale…" : "Complete sale"}
        </button>
      </header>

      <section className="sales-content">
        <div className="sales-title">
          <div>
            <span className="section-kicker">Stock out</span>
            <h1>Record a sale</h1>
            <p>Capture revenue, customer payment, and sale-time COGS in one auditable order.</p>
          </div>
          <div className="order-badge">
            <span>ORDER CODE</span>
            <strong>{orderCode}</strong>
          </div>
        </div>

        <div className="sales-layout">
          <div className="sales-main">
            {/* Order details */}
            <section className="sales-form">
              <div className="form-heading">
                <div>
                  <h2>Order details</h2>
                  <p>Customer and payment information</p>
                </div>
                <span>Step 1 of 2</span>
              </div>
              <div className="sales-fields">
                <label>
                  Customer
                  <select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                    <option value="">— Walk-in / no customer —</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.full_name}{c.phone ? ` · ${c.phone}` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Sales channel
                  <select value={channel} onChange={(e) => setChannel(e.target.value as SalesChannel)}>
                    {CHANNELS.map((ch) => (
                      <option key={ch} value={ch}>{ch.replace("_", " ")}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Payment status
                  <select value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}>
                    <option value="PAID">Paid in full</option>
                    <option value="PARTIAL">Partial payment</option>
                    <option value="UNPAID">Unpaid (invoice)</option>
                  </select>
                </label>
                {paymentStatus === "PARTIAL" && (
                  <label>
                    Amount paid (Kobo)
                    <input
                      value={amountPaid}
                      onChange={(e) => setAmountPaid(e.target.value.replace(/[^0-9]/g, ""))}
                      inputMode="numeric"
                      placeholder="0"
                    />
                  </label>
                )}
                <label style={{ gridColumn: "1 / -1" }}>
                  Notes <span className="optional">(optional)</span>
                  <input value={orderNotes} onChange={(e) => setOrderNotes(e.target.value)} placeholder="Any notes about this order" />
                </label>
              </div>
            </section>

            {/* Line items */}
            <section className="sales-form">
              <div className="form-heading">
                <div>
                  <h2>Items in this order</h2>
                  <p>Current WAC is locked as COGS when the sale is completed.</p>
                </div>
                <CircleHelp size={17} />
              </div>

              {loading ? (
                <div className="empty-panel compact">
                  <LoaderCircle size={20} className="spin" />
                  <strong>Loading inventory…</strong>
                </div>
              ) : products.length === 0 ? (
                <div className="empty-panel compact">
                  <ReceiptText size={20} />
                  <strong>No inventory available</strong>
                  <span>Record a procurement run before recording a sale.</span>
                </div>
              ) : (
                <>
                  {lines.map((line, idx) => {
                    const product = products.find((p) => p.id === line.productId);
                    return (
                      <div className="sale-line" key={idx}>
                        <div>
                          <span className="field-label">Product</span>
                          <select
                            value={line.productId}
                            onChange={(e) => updateLine(idx, { productId: e.target.value })}
                          >
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} (stock: {p.stock_on_hand})
                              </option>
                            ))}
                          </select>
                        </div>
                        <label>
                          <span className="field-label">Qty</span>
                          <input
                            min="1"
                            max={product?.stock_on_hand ?? 1}
                            type="number"
                            value={line.quantity}
                            onChange={(e) => updateLine(idx, { quantity: Math.max(1, Number(e.target.value)) })}
                          />
                        </label>
                        <label>
                          <span className="field-label">Discount (kobo)</span>
                          <input
                            min="0"
                            type="number"
                            value={line.discount}
                            onChange={(e) => updateLine(idx, { discount: Math.max(0, Number(e.target.value)) })}
                          />
                        </label>
                        <div className="line-amount">
                          <span>Line total</span>
                          <strong>
                            {product
                              ? money(new Decimal(product.selling_price).times(line.quantity).minus(line.discount))
                              : "—"}
                          </strong>
                        </div>
                        {lines.length > 1 && (
                          <button className="icon-button" type="button" aria-label="Remove item" onClick={() => removeLine(idx)}>
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                  <button className="text-button add-line" type="button" onClick={addLine}>
                    <Plus size={15} /> Add another item
                  </button>
                </>
              )}
            </section>
          </div>

          {/* Order summary sidebar */}
          <aside className="sale-summary">
            <div className="summary-heading">
              <span>Order summary</span>
              <strong>NGN</strong>
            </div>
            <div className="summary-lines">
              <div><span>Gross sales</span><strong>{money(totals.grossSales)}</strong></div>
              <div><span>Discount</span><strong className="discount-number">− {money(totals.discountsTotal)}</strong></div>
              <div className="summary-total"><span>Net revenue</span><strong>{money(totals.netRevenue)}</strong></div>
              <div><span>COGS snapshot</span><strong>{money(totals.cogsTotal)}</strong></div>
              <div className="profit-line">
                <span>Gross profit</span>
                <strong style={{ color: totals.grossProfit.lt(0) ? "#a55e46" : "#28715f" }}>
                  {money(totals.grossProfit)}
                </strong>
              </div>
            </div>
            <div className="receivable-box">
              <span>{paymentStatus === "PAID" ? "Amount collected" : "Accounts receivable"}</span>
              <strong>{money(totals.receivable)}</strong>
              <small>
                {paymentStatus === "PAID" ? "No outstanding balance" : "Due from this customer"}
              </small>
            </div>
            {error && <p className="login-error" role="alert" style={{ marginTop: 8 }}>{error}</p>}
            <button
              className="primary-button summary-button"
              type="button"
              disabled={isSaving || loading || products.length === 0}
              onClick={handleCompleteSale}
            >
              {isSaving ? <LoaderCircle className="spin" size={16} /> : <ReceiptText size={16} />}
              {isSaving ? "Processing…" : "Complete sale"}
            </button>
          </aside>
        </div>
      </section>
    </main>
  );
}
