"use client";

import { ArrowLeft, ChevronDown, Filter, Package, Plus, Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";

const inventory = [
  { sku: "RL-WCH-001", name: "Aurelia Chronograph", category: "Watches", stock: 12, reorder: 3, cost: "NGN 98,500", price: "NGN 185,000", margin: "46.8%", status: "Healthy" },
  { sku: "RL-PRF-014", name: "Noir Oud 100ml", category: "Perfumes", stock: 4, reorder: 6, cost: "NGN 42,000", price: "NGN 85,000", margin: "50.6%", status: "Reorder" },
  { sku: "RL-SUN-006", name: "Vista Shield Black", category: "Sunglasses", stock: 8, reorder: 3, cost: "NGN 31,500", price: "NGN 65,000", margin: "51.5%", status: "Healthy" },
  { sku: "RL-ACC-031", name: "Sterling Cufflinks", category: "Accessories", stock: 2, reorder: 4, cost: "NGN 18,500", price: "NGN 35,000", margin: "47.1%", status: "Reorder" },
  { sku: "RL-WCH-008", name: "Atlas Automatic", category: "Watches", stock: 7, reorder: 3, cost: "NGN 127,000", price: "NGN 240,000", margin: "47.1%", status: "Healthy" },
];

export default function InventoryPage() {
  return (
    <main className="inventory-page">
      <header className="inventory-header"><Link className="back-link" href="/"><ArrowLeft size={16} /> Back to overview</Link><div className="inventory-actions"><button className="outline-button" type="button"><Filter size={16} /> Filters</button><button className="primary-button" type="button"><Plus size={17} /> Add product</button></div></header>
      <section className="inventory-content">
        <div className="inventory-title"><div><span className="section-kicker">Catalog and stock</span><h1>Inventory</h1><p>Know what is on hand, what it cost, and what needs attention before the next sale.</p></div><div className="stock-summary"><span>Inventory at WAC</span><strong>NGN 12,450,000</strong><small>78 units across 6 categories</small></div></div>
        <div className="inventory-metrics"><div><Package size={18} /><span>Active products<strong>38</strong></span></div><div><SlidersHorizontal size={18} /><span>Low-stock alerts<strong>4</strong></span></div><div><span className="metric-pulse" /> <span>Stock accuracy<strong>98.6%</strong></span></div></div>
        <section className="inventory-panel"><div className="inventory-toolbar"><div className="search-box"><Search size={16} /><input aria-label="Search inventory" placeholder="Search by product, SKU, or category" /></div><button className="filter-button" type="button">All categories <ChevronDown size={15} /></button><button className="filter-button" type="button">Stock status <ChevronDown size={15} /></button></div><div className="inventory-table-wrap"><table className="inventory-table"><thead><tr><th>Product</th><th>Category</th><th>On hand</th><th>Weighted avg cost</th><th>Selling price</th><th>Margin</th><th>Status</th></tr></thead><tbody>{inventory.map((item) => <tr key={item.sku}><td><strong>{item.name}</strong><span>{item.sku}</span></td><td>{item.category}</td><td><strong>{item.stock}</strong><small> / reorder {item.reorder}</small></td><td>{item.cost}</td><td>{item.price}</td><td className="margin-value">{item.margin}</td><td><span className={`stock-status ${item.status === "Reorder" ? "reorder" : "healthy"}`}>{item.status}</span></td></tr>)}</tbody></table></div><div className="inventory-footer"><span>Showing 5 of 38 active products</span><button className="text-button" type="button">View all products <ChevronDown size={15} /></button></div></section>
      </section>
    </main>
  );
}