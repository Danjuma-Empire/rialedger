"use client";

import { Decimal } from "decimal.js";
import { ArrowLeft, CircleHelp, Plus, Save, Truck } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

type AllocationMode = "EQUAL_UNIT" | "VALUE_WEIGHTED";
const products = [
  { name: "Aurelia Chronograph", category: "Watches", quantity: 6, rawCost: 98500 },
  { name: "Noir Oud 100ml", category: "Perfumes", quantity: 12, rawCost: 42000 },
  { name: "Vista Shield Black", category: "Sunglasses", quantity: 8, rawCost: 31500 },
];

const ngn = (value: Decimal.Value) => `NGN ${new Decimal(value).toDecimalPlaces(0).toNumber().toLocaleString("en-NG")}`;

export default function ProcurementPage() {
  const [mode, setMode] = useState<AllocationMode>("EQUAL_UNIT");
  const [logistics, setLogistics] = useState("150000");
  const allocation = useMemo(() => {
    const fee = new Decimal(logistics || 0);
    const totalUnits = products.reduce((sum, product) => sum.plus(product.quantity), new Decimal(0));
    const totalValue = products.reduce((sum, product) => sum.plus(new Decimal(product.quantity).times(product.rawCost)), new Decimal(0));
    return products.map((product) => {
      const allocated = mode === "EQUAL_UNIT" ? fee.div(totalUnits) : fee.times(product.rawCost).div(totalValue);
      return { ...product, allocated, landed: new Decimal(product.rawCost).plus(allocated) };
    });
  }, [logistics, mode]);

  const totalPurchase = allocation.reduce((sum, product) => sum.plus(new Decimal(product.quantity).times(product.landed)), new Decimal(0));

  return (
    <main className="procurement-page">
      <header className="procurement-header"><Link className="back-link" href="/"><ArrowLeft size={16} /> Back to overview</Link><button className="primary-button" type="button"><Save size={16} /> Save sourcing run</button></header>
      <section className="procurement-content">
        <div className="procurement-title"><div><span className="section-kicker">Stock in</span><h1>New sourcing run</h1><p>Capture the full landed cost before stock enters your inventory valuation.</p></div><div className="batch-badge"><Truck size={18} /><span>Next batch code<strong>BATCH-2026-010</strong></span></div></div>
        <section className="procurement-form"><div className="form-heading"><h2>Run details</h2><span>Step 1 of 2</span></div><div className="form-grid"><label>Purchase date<input type="date" defaultValue="2026-11-13" /></label><label>Supplier or market<input placeholder="e.g. Lagos Island Market" /></label><label>Receipt or reference<input placeholder="Optional receipt number" /></label></div></section>
        <section className="procurement-form"><div className="form-heading"><div><h2>Logistics allocation</h2><p>Transport, shipping, clearing, and other sourcing costs are spread across the batch.</p></div><CircleHelp size={17} /></div><div className="allocation-grid"><label>Total logistics cost<input value={logistics} onChange={(event) => setLogistics(event.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" /><small>{ngn(logistics || 0)}</small></label><div><span className="field-label">Allocation method</span><div className="allocation-options"><button className={mode === "EQUAL_UNIT" ? "allocation-option selected" : "allocation-option"} onClick={() => setMode("EQUAL_UNIT")} type="button"><strong>Equal per unit</strong><span>Best when products share similar value</span></button><button className={mode === "VALUE_WEIGHTED" ? "allocation-option selected" : "allocation-option"} onClick={() => setMode("VALUE_WEIGHTED")} type="button"><strong>Value-weighted</strong><span>Best when item values vary significantly</span></button></div></div></div></section>
        <section className="procurement-form"><div className="form-heading"><div><h2>Products in this run</h2><p>Preview each item&apos;s new landed unit cost before posting stock.</p></div><button className="text-button" type="button"><Plus size={15} /> Add product</button></div><div className="procurement-table-wrap"><table className="procurement-table"><thead><tr><th>Product</th><th>Quantity</th><th>Raw unit cost</th><th>Logistics / unit</th><th>Final landed cost</th></tr></thead><tbody>{allocation.map((product) => <tr key={product.name}><td><strong>{product.name}</strong><span>{product.category}</span></td><td>{product.quantity}</td><td>{ngn(product.rawCost)}</td><td className="allocation-value">+ {ngn(product.allocated)}</td><td><strong>{ngn(product.landed)}</strong></td></tr>)}</tbody></table></div><div className="procurement-total"><span>Total stock investment<strong>{ngn(totalPurchase)}</strong></span><span>Logistics allocated<strong>{ngn(logistics || 0)}</strong></span></div></section>
      </section>
    </main>
  );
}