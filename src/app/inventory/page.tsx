"use client";

import { ArrowLeft, ChevronDown, Filter, Package, Plus, Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";

type InventoryItem = { id: string; sku: string; name: string; category: string; stock_on_hand: number; weighted_avg_cost: number; selling_price: number; reorder_level: number };

export default function InventoryPage() {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [workspaceId] = useState(() => typeof window === "undefined" ? "" : localStorage.getItem("ria-ledger-active-workspace") ?? "");
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [category, setCategory] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function loadInventory(id: string) {
    const client = getSupabaseBrowserClient();
    if (!client) return;
    const { data, error: loadError } = await client.from("catalog_items").select("id, sku, name, category, stock_on_hand, weighted_avg_cost, selling_price, reorder_level").eq("workspace_id", id).order("created_at", { ascending: false });
    if (loadError) setError(loadError.message);
    else setInventory((data ?? []) as InventoryItem[]);
  }

  useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    const client = getSupabaseBrowserClient();
    if (!client) return;
    void client.from("catalog_items").select("id, sku, name, category, stock_on_hand, weighted_avg_cost, selling_price, reorder_level").eq("workspace_id", workspaceId).order("created_at", { ascending: false }).then(({ data, error: loadError }: { data: InventoryItem[] | null; error: { message: string } | null }) => {
      if (cancelled) return;
      if (loadError) setError(loadError.message);
      else setInventory((data ?? []) as InventoryItem[]);
    });
    return () => { cancelled = true; };
  }, [workspaceId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!workspaceId) { setError("Create or select a workspace before adding products."); return; }
    const client = getSupabaseBrowserClient();
    if (!client) { setError("Supabase is not configured in the frontend environment."); return; }
    setIsSaving(true);
    const { error: insertError } = await client.from("catalog_items").insert({ workspace_id: workspaceId, sku, name, category, selling_price: Number(sellingPrice || 0), reorder_level: 2 });
    if (insertError) setError(insertError.message);
    else { setName(""); setSku(""); setCategory(""); setSellingPrice(""); setShowForm(false); await loadInventory(workspaceId); }
    setIsSaving(false);
  }

  return <main className="inventory-page"><header className="inventory-header"><Link className="back-link" href="/"><ArrowLeft size={16} /> Back to overview</Link><div className="inventory-actions"><button className="outline-button" type="button"><Filter size={16} /> Filters</button><button className="primary-button" onClick={() => setShowForm((visible) => !visible)} type="button"><Plus size={17} /> Add product</button></div></header><section className="inventory-content"><div className="inventory-title"><div><span className="section-kicker">Catalog and stock</span><h1>Inventory</h1><p>Products are loaded from your active Supabase workspace.</p></div><div className="stock-summary"><span>Inventory at WAC</span><strong>NGN 0</strong><small>{inventory.length} products currently loaded</small></div></div>{showForm && <form className="inventory-add-form" onSubmit={handleSubmit}><div><strong>Add product</strong><span>Money values are stored in Kobo.</span></div><label>Product name<input value={name} onChange={(event) => setName(event.target.value)} required placeholder="e.g. Signature watch" /></label><label>SKU<input value={sku} onChange={(event) => setSku(event.target.value)} required placeholder="e.g. SKU-001" /></label><label>Category<input value={category} onChange={(event) => setCategory(event.target.value)} required placeholder="e.g. Watches" /></label><label>Selling price (Kobo)<input value={sellingPrice} onChange={(event) => setSellingPrice(event.target.value.replace(/[^0-9]/g, ""))} required inputMode="numeric" placeholder="0" /></label><button className="primary-button" disabled={isSaving} type="submit">{isSaving ? "Saving" : "Save product"}</button></form>}{error && <p className="login-error inventory-error" role="alert">{error}</p>}<div className="inventory-metrics"><div><Package size={18} /><span>Active products<strong>{inventory.length}</strong></span></div><div><SlidersHorizontal size={18} /><span>Low-stock alerts<strong>0</strong></span></div><div><span className="metric-pulse" /> <span>Workspace<strong>{workspaceId ? "Connected" : "Not selected"}</strong></span></div></div><section className="inventory-panel"><div className="inventory-toolbar"><div className="search-box"><Search size={16} /><input aria-label="Search inventory" placeholder="Search by product, SKU, or category" /></div><button className="filter-button" type="button">All categories <ChevronDown size={15} /></button><button className="filter-button" type="button">Stock status <ChevronDown size={15} /></button></div>{inventory.length === 0 ? <div className="empty-panel"><Package size={22} /><strong>No inventory records yet</strong><span>Add your first product to begin tracking WAC and stock.</span></div> : <div className="inventory-table-wrap"><table className="inventory-table"><thead><tr><th>Product</th><th>Category</th><th>On hand</th><th>Weighted avg cost</th><th>Selling price</th><th>Margin</th><th>Status</th></tr></thead><tbody>{inventory.map((item) => <tr key={item.id}><td><strong>{item.name}</strong><span>{item.sku}</span></td><td>{item.category}</td><td>{item.stock_on_hand}</td><td>NGN {item.weighted_avg_cost.toLocaleString("en-NG")}</td><td>NGN {item.selling_price.toLocaleString("en-NG")}</td><td className="margin-value">Not available</td><td><span className="stock-status healthy">Active</span></td></tr>)}</tbody></table></div>}<div className="inventory-footer"><span>{inventory.length} real records loaded</span><button className="text-button" onClick={() => setShowForm(true)} type="button">Add first product <Plus size={15} /></button></div></section></section></main>;
}
