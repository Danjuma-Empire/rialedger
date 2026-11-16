"use client";

import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  Filter,
  LoaderCircle,
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";

interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  stock_on_hand: number;
  weighted_avg_cost: number;
  selling_price: number;
  reorder_level: number;
}

function kobo(val: number) {
  return `NGN ${(val / 100).toLocaleString("en-NG", { minimumFractionDigits: 0 })}`;
}

export default function InventoryPage() {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [workspaceId] = useState(() =>
    typeof window === "undefined" ? "" : localStorage.getItem("ria-ledger-active-workspace") ?? ""
  );
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [category, setCategory] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [reorderLevel, setReorderLevel] = useState("2");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [selectedStatus, setSelectedStatus] = useState("ALL");

  async function loadInventory(id: string) {
    const client = getSupabaseBrowserClient();
    if (!client) return;
    const { data, error: loadError } = await client
      .from("catalog_items")
      .select("id, sku, name, category, stock_on_hand, weighted_avg_cost, selling_price, reorder_level")
      .eq("workspace_id", id)
      .eq("is_active", true)
      .order("created_at", { ascending: false });
    if (loadError) setError(loadError.message);
    else setInventory((data ?? []) as InventoryItem[]);
  }

  useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    const client = getSupabaseBrowserClient();
    if (!client) return;
    void client
      .from("catalog_items")
      .select("id, sku, name, category, stock_on_hand, weighted_avg_cost, selling_price, reorder_level")
      .eq("workspace_id", workspaceId)
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .then(({ data, error: loadError }: { data: InventoryItem[] | null; error: { message: string } | null }) => {
        if (cancelled) return;
        if (loadError) setError(loadError.message);
        else setInventory((data ?? []) as InventoryItem[]);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!workspaceId) {
      setError("Create or select a workspace before adding products.");
      return;
    }
    const client = getSupabaseBrowserClient();
    if (!client) {
      setError("Supabase is not configured in the frontend environment.");
      return;
    }
    setIsSaving(true);
    const { error: insertError } = await client.from("catalog_items").insert({
      workspace_id: workspaceId,
      sku: sku.trim(),
      name: name.trim(),
      category: category.trim(),
      selling_price: Number(sellingPrice.replace(/[^0-9]/g, "") || 0),
      reorder_level: Number(reorderLevel || 2),
    });
    if (insertError) {
      setError(insertError.message);
    } else {
      setName("");
      setSku("");
      setCategory("");
      setSellingPrice("");
      setReorderLevel("2");
      setShowForm(false);
      await loadInventory(workspaceId);
    }
    setIsSaving(false);
  }

  // Categories list
  const categories = useMemo(() => {
    const set = new Set(inventory.map((item) => item.category).filter(Boolean));
    return Array.from(set);
  }, [inventory]);

  // Computed metrics
  const inventoryAtWac = useMemo(() => {
    return inventory.reduce(
      (sum, item) => sum + Number(item.stock_on_hand || 0) * Number(item.weighted_avg_cost || 0),
      0
    );
  }, [inventory]);

  const lowStockCount = useMemo(() => {
    return inventory.filter(
      (item) => Number(item.stock_on_hand) <= Number(item.reorder_level)
    ).length;
  }, [inventory]);

  // Filtered inventory
  const filteredInventory = useMemo(() => {
    return inventory.filter((item) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          item.name.toLowerCase().includes(q) ||
          item.sku.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (selectedCategory !== "ALL" && item.category !== selectedCategory) {
        return false;
      }
      if (selectedStatus === "OUT") {
        return Number(item.stock_on_hand) === 0;
      }
      if (selectedStatus === "LOW") {
        return Number(item.stock_on_hand) > 0 && Number(item.stock_on_hand) <= Number(item.reorder_level);
      }
      if (selectedStatus === "HEALTHY") {
        return Number(item.stock_on_hand) > Number(item.reorder_level);
      }
      return true;
    });
  }, [inventory, searchQuery, selectedCategory, selectedStatus]);

  return (
    <main className="inventory-page">
      <header className="inventory-header">
        <Link className="back-link" href={workspaceId ? `/dashboard/${workspaceId}/overview` : "/"}>
          <ArrowLeft size={16} /> Back to overview
        </Link>
        <div className="inventory-actions">
          <button
            className="primary-button"
            onClick={() => setShowForm((visible) => !visible)}
            type="button"
          >
            {showForm ? <X size={17} /> : <Plus size={17} />}
            {showForm ? "Cancel" : "Add product"}
          </button>
        </div>
      </header>

      <section className="inventory-content">
        <div className="inventory-title">
          <div>
            <span className="section-kicker">Catalog and stock</span>
            <h1>Inventory</h1>
            <p>Products are loaded from your active Supabase workspace.</p>
          </div>
          <div className="stock-summary">
            <span>Inventory at WAC</span>
            <strong>{kobo(inventoryAtWac)}</strong>
            <small>{inventory.length} products currently registered</small>
          </div>
        </div>

        {showForm && (
          <form className="inventory-add-form" onSubmit={handleSubmit}>
            <div>
              <strong>Add product</strong>
              <span>Money values are stored in Kobo.</span>
            </div>
            <label>
              Product name
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                placeholder="e.g. Signature watch"
              />
            </label>
            <label>
              SKU
              <input
                value={sku}
                onChange={(event) => setSku(event.target.value)}
                required
                placeholder="e.g. SKU-001"
              />
            </label>
            <label>
              Category
              <input
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                required
                placeholder="e.g. Watches"
              />
            </label>
            <label>
              Selling price (Kobo)
              <input
                value={sellingPrice}
                onChange={(event) => setSellingPrice(event.target.value.replace(/[^0-9]/g, ""))}
                required
                inputMode="numeric"
                placeholder="0"
              />
              {sellingPrice && <small>= {kobo(Number(sellingPrice))}</small>}
            </label>
            <label>
              Reorder level (units)
              <input
                type="number"
                min="0"
                value={reorderLevel}
                onChange={(event) => setReorderLevel(event.target.value)}
                placeholder="2"
              />
            </label>
            <button className="primary-button" disabled={isSaving} type="submit">
              {isSaving ? <LoaderCircle className="spin" size={16} /> : <Plus size={16} />}
              {isSaving ? "Saving…" : "Save product"}
            </button>
          </form>
        )}

        {error && (
          <p className="login-error inventory-error" role="alert">
            {error}
          </p>
        )}

        <div className="inventory-metrics">
          <div>
            <Package size={18} />
            <span>
              Active products
              <strong>{inventory.length}</strong>
            </span>
          </div>
          <div>
            <SlidersHorizontal size={18} />
            <span>
              Low-stock alerts
              <strong style={{ color: lowStockCount > 0 ? "#aa7417" : "inherit" }}>
                {lowStockCount}
              </strong>
            </span>
          </div>
          <div>
            <span className="metric-pulse" />
            <span>
              Workspace
              <strong>{workspaceId ? "Connected" : "Not selected"}</strong>
            </span>
          </div>
        </div>

        <section className="inventory-panel">
          <div className="inventory-toolbar">
            <div className="search-box">
              <Search size={16} />
              <input
                aria-label="Search inventory"
                placeholder="Search by product, SKU, or category"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  style={{ background: "none", border: 0, color: "var(--muted)", cursor: "pointer" }}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <select
              aria-label="Filter category"
              className="filter-button"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
            >
              <option value="ALL">All categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter status"
              className="filter-button"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
            >
              <option value="ALL">All statuses</option>
              <option value="HEALTHY">In stock</option>
              <option value="LOW">Low stock</option>
              <option value="OUT">Out of stock</option>
            </select>
          </div>

          {filteredInventory.length === 0 ? (
            <div className="empty-panel">
              <Package size={22} />
              <strong>{searchQuery || selectedCategory !== "ALL" || selectedStatus !== "ALL" ? "No matching products found" : "No inventory records yet"}</strong>
              <span>
                {searchQuery || selectedCategory !== "ALL" || selectedStatus !== "ALL"
                  ? "Try adjusting your filters or search keywords."
                  : "Add your first product to begin tracking WAC and stock."}
              </span>
            </div>
          ) : (
            <div className="inventory-table-wrap">
              <table className="inventory-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th>On hand</th>
                    <th>Weighted avg cost</th>
                    <th>Selling price</th>
                    <th>Margin</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInventory.map((item) => {
                    const margin =
                      item.selling_price > 0
                        ? `${(((item.selling_price - item.weighted_avg_cost) / item.selling_price) * 100).toFixed(1)}%`
                        : "—";

                    const isOutOfStock = Number(item.stock_on_hand) === 0;
                    const isLowStock =
                      !isOutOfStock && Number(item.stock_on_hand) <= Number(item.reorder_level);

                    return (
                      <tr key={item.id}>
                        <td>
                          <strong>{item.name}</strong>
                          <span>{item.sku}</span>
                        </td>
                        <td>{item.category}</td>
                        <td>
                          <strong>{item.stock_on_hand}</strong>
                          {isLowStock && (
                            <small style={{ color: "#aa7417", display: "block" }}>
                              Reorder at {item.reorder_level}
                            </small>
                          )}
                        </td>
                        <td>{kobo(item.weighted_avg_cost)}</td>
                        <td>{kobo(item.selling_price)}</td>
                        <td className="margin-value">{margin}</td>
                        <td>
                          {isOutOfStock ? (
                            <span className="stock-status critical">Out of stock</span>
                          ) : isLowStock ? (
                            <span className="stock-status reorder">Low stock</span>
                          ) : (
                            <span className="stock-status healthy">In stock</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="inventory-footer">
            <span>{filteredInventory.length} of {inventory.length} records shown</span>
            <button className="text-button" onClick={() => setShowForm(true)} type="button">
              Add product <Plus size={15} />
            </button>
          </div>
        </section>
      </section>
    </main>
  );
}
