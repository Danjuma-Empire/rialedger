"use client";

import { ArrowLeft, ChevronDown, Filter, Package, Plus, Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";

const inventory: { sku: string; name: string; category: string; stock: number; reorder: number; cost: string; price: string; margin: string; status: string }[] = [];

export default function InventoryPage() {
  return (
    <main className="inventory-page">
      <header className="inventory-header"><Link className="back-link" href="/"><ArrowLeft size={16} /> Back to overview</Link><div className="inventory-actions"><button className="outline-button" type="button"><Filter size={16} /> Filters</button><button className="primary-button" type="button"><Plus size={17} /> Add product</button></div></header>
      <section className="inventory-content">
        <div className="inventory-title"><div><span className="section-kicker">Catalog and stock</span><h1>Inventory</h1><p>Know what is on hand, what it cost, and what needs attention before the next sale.</p></div><div className="stock-summary"><span>Inventory at WAC</span><strong>NGN 0</strong><small>No products recorded yet</small></div></div>
        <div className="inventory-metrics"><div><Package size={18} /><span>Active products<strong>0</strong></span></div><div><SlidersHorizontal size={18} /><span>Low-stock alerts<strong>0</strong></span></div><div><span className="metric-pulse" /> <span>Stock accuracy<strong>Not available</strong></span></div></div>
        <section className="inventory-panel"><div className="inventory-toolbar"><div className="search-box"><Search size={16} /><input aria-label="Search inventory" placeholder="Search by product, SKU, or category" /></div><button className="filter-button" type="button">All categories <ChevronDown size={15} /></button><button className="filter-button" type="button">Stock status <ChevronDown size={15} /></button></div>{inventory.length === 0 ? <div className="empty-panel"><Package size={22} /><strong>No inventory records yet</strong><span>Add your first product or record a procurement run to begin tracking WAC and stock.</span></div> : <div className="inventory-table-wrap"><table className="inventory-table"><thead><tr><th>Product</th><th>Category</th><th>On hand</th><th>Weighted avg cost</th><th>Selling price</th><th>Margin</th><th>Status</th></tr></thead><tbody>{inventory.map((item) => <tr key={item.sku}><td><strong>{item.name}</strong><span>{item.sku}</span></td><td>{item.category}</td><td><strong>{item.stock}</strong><small> / reorder {item.reorder}</small></td><td>{item.cost}</td><td>{item.price}</td><td className="margin-value">{item.margin}</td><td><span className={`stock-status ${item.status === "Reorder" ? "reorder" : "healthy"}`}>{item.status}</span></td></tr>)}</tbody></table></div>}<div className="inventory-footer"><span>No records loaded</span><button className="text-button" type="button">Add first product <Plus size={15} /></button></div></section>
      </section>
    </main>
  );
}