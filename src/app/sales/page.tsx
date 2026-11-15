"use client";

import { Decimal } from "decimal.js";
import { ArrowLeft, ChevronDown, CircleHelp, Plus, ReceiptText, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

const products: { id: string; name: string; price: number; cogs: number; stock: number }[] = [];

const money = (value: Decimal.Value) => `NGN ${new Decimal(value).toDecimalPlaces(0).toNumber().toLocaleString("en-NG")}`;

export default function SalesPage() {
  const [selectedId, setSelectedId] = useState("watch");
  const [quantity, setQuantity] = useState(1);
  const [discount, setDiscount] = useState("0");
  const [paymentStatus, setPaymentStatus] = useState("PAID");
  const selectedProduct = useMemo(() => products.find((product) => product.id === selectedId) ?? { id: "", name: "No inventory available", price: 0, cogs: 0, stock: 0 }, [selectedId]);
  const totals = useMemo(() => {
    const gross = new Decimal(selectedProduct.price).times(quantity);
    const discountValue = new Decimal(discount || 0);
    const net = Decimal.max(0, gross.minus(discountValue));
    const cogs = new Decimal(selectedProduct.cogs).times(quantity);
    return { gross, discount: discountValue, net, cogs, profit: net.minus(cogs) };
  }, [discount, quantity, selectedProduct]);

  return (
    <main className="sales-page">
      <header className="sales-header"><Link className="back-link" href="/"><ArrowLeft size={16} /> Back to overview</Link><button className="primary-button" type="button"><ReceiptText size={16} /> Complete sale</button></header>
      <section className="sales-content">
        <div className="sales-title"><div><span className="section-kicker">Stock out</span><h1>Record a sale</h1><p>Capture revenue, customer payment, and sale-time COGS in one auditable order.</p></div><div className="order-badge"><span>ORDER CODE</span><strong>ORD-01049</strong></div></div>
        <div className="sales-layout"><div className="sales-main"><section className="sales-form"><div className="form-heading"><div><h2>Order details</h2><p>Customer and payment information</p></div><span>Step 1 of 2</span></div><div className="sales-fields"><label>Customer name<input placeholder="Enter customer name" /></label><label>Phone or email<input placeholder="Optional contact" /></label><label>Sales channel<button className="select-button" type="button">Choose channel <ChevronDown size={15} /></button></label><label>Payment status<button className="select-button" type="button" onClick={() => setPaymentStatus(paymentStatus === "PAID" ? "PARTIAL" : "PAID")}>{paymentStatus === "PAID" ? "Paid" : "Partial payment"} <ChevronDown size={15} /></button></label></div></section><section className="sales-form"><div className="form-heading"><div><h2>Items in this order</h2><p>Current WAC is locked as COGS when the sale is completed.</p></div><CircleHelp size={17} /></div>{products.length === 0 ? <div className="empty-panel compact"><ReceiptText size={20} /><strong>No inventory available</strong><span>Record a procurement run before recording a sale.</span></div> : <div className="sale-line"><div><span className="field-label">Product</span><select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>{products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select></div><label><span className="field-label">Quantity</span><input min="1" max={selectedProduct.stock} type="number" value={quantity} onChange={(event) => setQuantity(Math.max(1, Number(event.target.value)))} /></label><div className="line-amount"><span>Line total</span><strong>{money(new Decimal(selectedProduct.price).times(quantity))}</strong></div><button className="icon-button" type="button" aria-label="Remove item"><Trash2 size={16} /></button></div>}<button className="text-button add-line" type="button"><Plus size={15} /> Add another item</button></section><section className="sales-form"><div className="form-heading"><div><h2>Discount</h2><p>Record discount leakage separately from gross sales.</p></div></div><div className="discount-row"><label>Discount amount<input value={discount} onChange={(event) => setDiscount(event.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" /></label><span>Net revenue after discount<strong>{money(totals.net)}</strong></span></div></section></div><aside className="sale-summary"><div className="summary-heading"><span>Order summary</span><strong>NGN</strong></div><div className="summary-lines"><div><span>Gross sales</span><strong>{money(totals.gross)}</strong></div><div><span>Discount</span><strong className="discount-number">- {money(totals.discount)}</strong></div><div className="summary-total"><span>Net revenue</span><strong>{money(totals.net)}</strong></div><div><span>COGS snapshot</span><strong>{money(totals.cogs)}</strong></div><div className="profit-line"><span>Gross profit</span><strong>{money(totals.profit)}</strong></div></div><div className="receivable-box"><span>{paymentStatus === "PAID" ? "Amount collected" : "Accounts receivable"}</span><strong>{paymentStatus === "PAID" ? money(totals.net) : money(totals.net.div(2))}</strong><small>{paymentStatus === "PAID" ? "No outstanding balance" : "Due from this customer"}</small></div><button className="primary-button summary-button" type="button"><ReceiptText size={16} /> Complete sale</button></aside></div>
      </section>
    </main>
  );
}