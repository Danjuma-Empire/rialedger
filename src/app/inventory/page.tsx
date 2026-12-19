"use client";

import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  CheckCircle2,
  Copy,
  DollarSign,
  Edit3,
  FileSpreadsheet,
  Filter,
  LoaderCircle,
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  Tag,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import React, { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { AppShell } from "../../components/AppShell";
import {
  INDUSTRY_CATEGORIES,
  ALL_DEFAULT_SUBCATEGORIES,
  LUXURY_CATEGORIES,
  generateSmartSku,
  getCategoryPrefix,
  getWorkspaceCustomCategories,
  saveWorkspaceCustomCategory,
  Subcategory,
} from "../../lib/categories";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";
import { useWorkspace } from "../../lib/workspace-context";

interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  stock_on_hand: number;
  weighted_avg_cost: number; // in Kobo
  selling_price: number;     // in Kobo
  reorder_level: number;
  created_at: string;
}

function formatNaira(kobo: number, currency = "NGN") {
  const naira = kobo / 100;
  return `${currency} ${naira.toLocaleString("en-NG", { minimumFractionDigits: 0 })}`;
}

export default function InventoryPage() {
  const { workspace, workspaceId, currency, isLoading: wsLoading } = useWorkspace();

  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successNotice, setSuccessNotice] = useState("");

  // Modal / Form state — shared by Add & Edit
  const [showModal, setShowModal] = useState(false);
  const [editItemId, setEditItemId] = useState(""); // "" = add mode, non-empty = edit mode
  const [itemToDelete, setItemToDelete] = useState<InventoryItem | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState("");
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [category, setCategory] = useState("Wristwatches");
  const [costPriceNaira, setCostPriceNaira] = useState("");
  const [sellingPriceNaira, setSellingPriceNaira] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [reorderLevel, setReorderLevel] = useState("2");

  // Custom categories state
  const [customCategories, setCustomCategories] = useState<Subcategory[]>([]);
  const [showCustomCatInput, setShowCustomCatInput] = useState(false);
  const [customCatName, setCustomCatName] = useState("");
  const [customCatPrefix, setCustomCatPrefix] = useState("");

  // Reorder Sheet Modal state (Feature 3)
  const [showReorderModal, setShowReorderModal] = useState(false);
  const [copiedList, setCopiedList] = useState(false);

  // Filter & Sort state
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCategory, setFilterCategory] = useState("ALL");
  const [filterStatus, setFilterStatus] = useState("ALL");
  const [sortBy, setSortBy] = useState<"NEWEST" | "NAME_ASC" | "STOCK_ASC" | "PRICE_DESC" | "MARGIN_DESC">("NEWEST");

  useEffect(() => {
    if (workspaceId) {
      setCustomCategories(getWorkspaceCustomCategories(workspaceId));
    }
  }, [workspaceId]);

  const loadInventory = useCallback(async () => {
    if (!workspaceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const client = getSupabaseBrowserClient();
    if (!client) {
      setError("Supabase is not configured.");
      setLoading(false);
      return;
    }

    const { data, error: loadError } = await client
      .from("catalog_items")
      .select("id, sku, name, category, stock_on_hand, weighted_avg_cost, selling_price, reorder_level, created_at")
      .eq("workspace_id", workspaceId)
      .eq("is_active", true)
      .order("created_at", { ascending: false });

    if (loadError) {
      setError(loadError.message);
    } else {
      setInventory((data ?? []) as InventoryItem[]);
    }
    setLoading(false);
  }, [workspaceId]);

  useEffect(() => {
    void loadInventory();
  }, [loadInventory]);

  // Live Unit Economics Calculation for Modal
  const costNaira = Number(costPriceNaira.replace(/[^0-9.]/g, "") || 0);
  const sellNaira = Number(sellingPriceNaira.replace(/[^0-9.]/g, "") || 0);
  const countUnits = Number(quantity.replace(/[^0-9.]/g, "") || 0);
  const profitPerUnit = Math.max(0, sellNaira - costNaira);
  const marginPercent = sellNaira > 0 ? ((profitPerUnit / sellNaira) * 100).toFixed(1) : "0";
  const totalStockInvestment = costNaira * countUnits;
  const potentialTotalRevenue = sellNaira * countUnits;
  const potentialGrossProfit = profitPerUnit * countUnits;

  // ── Reset form fields ──
  function resetFormFields() {
    setName("");
    setSku("");
    setCategory("Wristwatches");
    setCostPriceNaira("");
    setSellingPriceNaira("");
    setQuantity("1");
    setReorderLevel("2");
    setEditItemId("");
  }

  // ── Open modal in ADD mode ──
  function openAddModal() {
    resetFormFields();
    const defaultCat = "Wristwatches";
    setCategory(defaultCat);
    setSku(generateSmartSku(defaultCat, inventory.map((i) => i.sku)));
    setError("");
    setShowModal(true);
  }

  function handleCategoryChange(newCat: string) {
    setCategory(newCat);
    if (!editItemId) {
      setSku(generateSmartSku(newCat, inventory.map((i) => i.sku), name));
    }
  }

  // ── Open modal in EDIT mode (pre-fill with item data) ──
  async function quickAdjustStock(item: InventoryItem, delta: number) {
    if (!workspaceId) return;
    const nextStock = Math.max(0, Number(item.stock_on_hand || 0) + delta);
    if (nextStock === Number(item.stock_on_hand)) return;

    setInventory((prev) => prev.map((it) => (it.id === item.id ? { ...it, stock_on_hand: nextStock } : it)));
    const client = getSupabaseBrowserClient();
    if (!client) return;
    await client.from("catalog_items").update({ stock_on_hand: nextStock }).eq("id", item.id).eq("workspace_id", workspaceId);
  }

  function openEditModal(item: InventoryItem) {
    setEditItemId(item.id);
    setName(item.name);
    setSku(item.sku);
    setCategory(item.category);
    setCostPriceNaira((item.weighted_avg_cost / 100).toString());
    setSellingPriceNaira((item.selling_price / 100).toString());
    setQuantity(item.stock_on_hand.toString());
    setReorderLevel(item.reorder_level.toString());
    setError("");
    setShowModal(true);
  }

  // ── Close modal ──
  function closeModal() {
    setShowModal(false);
    resetFormFields();
    setError("");
  }

  // ── Save handler (Add or Update) ──
  async function handleSaveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccessNotice("");

    if (!workspaceId) {
      setError("No active workspace found. Please select or create a workspace.");
      return;
    }
    if (!name.trim()) {
      setError("Please enter a product name.");
      return;
    }
    if (sellNaira < 0) {
      setError("Selling price must be valid.");
      return;
    }

    setIsSaving(true);
    const client = getSupabaseBrowserClient();
    if (!client) {
      setError("Supabase is not configured.");
      setIsSaving(false);
      return;
    }

    const costKobo = Math.round(costNaira * 100);
    const sellKobo = Math.round(sellNaira * 100);
    const finalSku = sku.trim() || `SKU-${Date.now().toString().slice(-6)}`;
    const finalQty = Math.max(0, countUnits);
    const finalReorder = Math.max(0, Number(reorderLevel || 2));

    // ─── ADD NEW PRODUCT ───
    if (!editItemId) {
      const { data: item, error: itemError } = await client
        .from("catalog_items")
        .insert({
          workspace_id: workspaceId,
          sku: finalSku,
          name: name.trim(),
          category: category.trim() || "General Merchandise",
          stock_on_hand: finalQty,
          weighted_avg_cost: costKobo,
          selling_price: sellKobo,
          reorder_level: finalReorder,
        })
        .select("id")
        .single();

      if (itemError || !item) {
        setError(itemError?.message || "Failed to create product.");
        setIsSaving(false);
        return;
      }

      // Log opening procurement batch if initial stock & cost were specified
      if (finalQty > 0 && costKobo > 0) {
        const batchCode = `OPENING-${Date.now().toString().slice(-6)}`;
        const { data: batch } = await client
          .from("procurement_batches")
          .insert({
            workspace_id: workspaceId,
            batch_code: batchCode,
            purchase_date: new Date().toISOString().slice(0, 10),
            supplier_or_market: "Initial Stock In",
            logistics_cost: 0,
            allocation_mode: "EQUAL_UNIT",
          })
          .select("id")
          .single();

        if (batch) {
          await client.from("procurement_items").insert({
            batch_id: batch.id,
            item_id: item.id,
            quantity: finalQty,
            raw_unit_cost: costKobo,
            allocated_logistics_unit: 0,
            final_landed_unit_cost: costKobo,
          });
        }
      }

      setSuccessNotice(`"${name}" was successfully added to inventory!`);
    }

    // ─── UPDATE EXISTING PRODUCT ───
    else {
      const { error: updateError } = await client
        .from("catalog_items")
        .update({
          sku: finalSku,
          name: name.trim(),
          category: category.trim() || "General Merchandise",
          stock_on_hand: finalQty,
          weighted_avg_cost: costKobo,
          selling_price: sellKobo,
          reorder_level: finalReorder,
        })
        .eq("id", editItemId);

      if (updateError) {
        setError(updateError.message);
        setIsSaving(false);
        return;
      }

      setSuccessNotice(`"${name}" was successfully updated!`);
    }

    // Common post-save cleanup
    closeModal();
    setIsSaving(false);
    await loadInventory();
  }

  // ── Custom Delete Confirmation handler with complete record cleanup ──
  async function confirmDeleteProduct() {
    if (!itemToDelete) return;
    const item = itemToDelete;

    setIsDeleting(item.id);
    setError("");
    const client = getSupabaseBrowserClient();
    if (!client) {
      setError("Supabase is not configured.");
      setIsDeleting("");
      setItemToDelete(null);
      return;
    }

    try {
      // 1. Remove references from sales_order_items and clean up empty sales orders
      const { data: orderLines } = await client
        .from("sales_order_items")
        .select("id, order_id")
        .eq("item_id", item.id);

      if (orderLines && orderLines.length > 0) {
        const orderIds = Array.from(new Set(orderLines.map((l: { order_id: string }) => l.order_id)));

        await client
          .from("sales_order_items")
          .delete()
          .eq("item_id", item.id);

        for (const orderId of orderIds) {
          const { data: remainingItems } = await client
            .from("sales_order_items")
            .select("quantity, unit_sold_price, unit_discount, unit_list_price")
            .eq("order_id", orderId);

          if (!remainingItems || remainingItems.length === 0) {
            await client.from("sales_orders").delete().eq("id", orderId);
          } else {
            const newGross = remainingItems.reduce((acc: number, r: { quantity: number; unit_list_price: number }) => acc + Number(r.quantity) * Number(r.unit_list_price), 0);
            const newDiscount = remainingItems.reduce((acc: number, r: { quantity: number; unit_discount: number }) => acc + Number(r.quantity) * Number(r.unit_discount), 0);
            const newNet = newGross - newDiscount;
            await client.from("sales_orders").update({
              gross_total: newGross,
              discount_total: newDiscount,
              net_total: newNet,
            }).eq("id", orderId);
          }
        }
      }

      // 2. Remove references from procurement_items and clean up empty batches
      const { data: procLines } = await client
        .from("procurement_items")
        .select("id, batch_id")
        .eq("item_id", item.id);

      if (procLines && procLines.length > 0) {
        const batchIds = Array.from(new Set(procLines.map((p: { batch_id: string }) => p.batch_id)));
        await client
          .from("procurement_items")
          .delete()
          .eq("item_id", item.id);

        for (const batchId of batchIds) {
          const { data: remainingProc } = await client
            .from("procurement_items")
            .select("id")
            .eq("batch_id", batchId);

          if (!remainingProc || remainingProc.length === 0) {
            await client.from("procurement_batches").delete().eq("id", batchId);
          }
        }
      }

      // 3. Remove the item from catalog_items
      const { error: catalogError } = await client
        .from("catalog_items")
        .delete()
        .eq("id", item.id);

      if (catalogError) {
        // Fallback soft-delete if any remaining constraint blocks it
        await client
          .from("catalog_items")
          .update({
            is_active: false,
            sku: `${item.sku}_del_${Date.now().toString().slice(-4)}`,
          })
          .eq("id", item.id);
      }

      setSuccessNotice(`"${item.name}" and all associated past records were removed.`);
      setIsDeleting("");
      setItemToDelete(null);
      await loadInventory();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to delete product and past records.");
      setIsDeleting("");
      setItemToDelete(null);
    }
  }

  // Ordered industry groups (workspace's primary industry first)
  const orderedIndustries = useMemo(() => {
    const primaryId = workspace?.industry_category;
    if (!primaryId) return INDUSTRY_CATEGORIES;
    return [...INDUSTRY_CATEGORIES].sort((a, b) => {
      if (a.id === primaryId) return -1;
      if (b.id === primaryId) return 1;
      return 0;
    });
  }, [workspace?.industry_category]);

  function handleSaveCustomCategory() {
    if (!workspaceId || !customCatName.trim()) return;
    const saved = saveWorkspaceCustomCategory(
      workspaceId,
      customCatName.trim(),
      customCatPrefix.trim() || undefined
    );
    setCustomCategories(getWorkspaceCustomCategories(workspaceId));
    setCategory(saved.name);
    if (!editItemId) {
      setSku(generateSmartSku(saved.name, inventory.map((i) => i.sku), name));
    }
    setCustomCatName("");
    setCustomCatPrefix("");
    setShowCustomCatInput(false);
  }

  // Categories list for filtering (inventory used categories + custom + defaults)
  const allCategoryOptions = useMemo(() => {
    const set = new Set([
      ...inventory.map((item) => item.category).filter(Boolean),
      ...customCategories.map((c) => c.name),
      ...ALL_DEFAULT_SUBCATEGORIES.map((c) => c.name),
    ]);
    return Array.from(set);
  }, [inventory, customCategories]);

  // Total valuation at WAC
  const totalStockAtWac = useMemo(() => {
    return inventory.reduce(
      (sum, item) => sum + Number(item.stock_on_hand || 0) * Number(item.weighted_avg_cost || 0),
      0
    );
  }, [inventory]);

  // Total estimated retail value
  const totalRetailValue = useMemo(() => {
    return inventory.reduce(
      (sum, item) => sum + Number(item.stock_on_hand || 0) * Number(item.selling_price || 0),
      0
    );
  }, [inventory]);

  const lowStockCount = useMemo(() => {
    return inventory.filter(
      (item) => Number(item.stock_on_hand) <= Number(item.reorder_level)
    ).length;
  }, [inventory]);

  // Copy restock list to clipboard for WhatsApp
  function copyReorderList() {
    const lowStockItems = inventory.filter((item) => Number(item.stock_on_hand) <= Number(item.reorder_level));
    if (lowStockItems.length === 0) return;

    const lines = [
      `📦 *RESTOCK SHOPPING LIST* — ${workspace?.business_name || "RIA Ledger"}`,
      `📅 Generated: ${new Date().toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}`,
      `━━━━━━━━━━━━━━━━━━━━━━━━`,
      ...lowStockItems.map((item, idx) => {
        const needed = Math.max(2, Number(item.reorder_level) * 2 - Number(item.stock_on_hand));
        return `${idx + 1}. [${item.sku}] *${item.name}* (${item.category})\n   Stock: ${item.stock_on_hand} | Need: *${needed} units* | Est. Landed: ₦${(item.weighted_avg_cost / 100).toLocaleString()}/unit`;
      }),
      `━━━━━━━━━━━━━━━━━━━━━━━━`,
      `Total items to restock: ${lowStockItems.length}`,
      `Total estimated capital: ${formatNaira(
        lowStockItems.reduce((acc, item) => {
          const needed = Math.max(2, Number(item.reorder_level) * 2 - Number(item.stock_on_hand));
          return acc + needed * item.weighted_avg_cost;
        }, 0),
        currency
      )}`,
    ];

    navigator.clipboard.writeText(lines.join("\n"));
    setCopiedList(true);
    setTimeout(() => setCopiedList(false), 3000);
  }

  // Export reorder sheet to Excel
  function exportReorderExcel() {
    const lowStockItems = inventory.filter((item) => Number(item.stock_on_hand) <= Number(item.reorder_level));
    const wb = XLSX.utils.book_new();
    const rows = [
      ["RIA Ledger — Reorder & Restock Plan"],
      [`Workspace: ${workspaceId}`],
      [`Date: ${new Date().toISOString().slice(0, 10)}`],
      [],
      ["SKU", "Product Name", "Category", "Stock on Hand", "Reorder Level", "Suggested Restock", "Landed Unit Cost (NGN)", "Est. Capital Required (NGN)"],
      ...lowStockItems.map((item) => {
        const needed = Math.max(2, Number(item.reorder_level) * 2 - Number(item.stock_on_hand));
        const cost = item.weighted_avg_cost / 100;
        return [
          item.sku,
          item.name,
          item.category,
          item.stock_on_hand,
          item.reorder_level,
          needed,
          cost,
          needed * cost,
        ];
      }),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Reorder Sheet");
    XLSX.writeFile(wb, `ria-reorder-sheet-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  // Filtered & sorted inventory list
  const filteredList = useMemo(() => {
    const filtered = inventory.filter((item) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          item.name.toLowerCase().includes(q) ||
          item.sku.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (filterCategory !== "ALL" && item.category !== filterCategory) {
        return false;
      }
      if (filterStatus === "HEALTHY") {
        return Number(item.stock_on_hand) > Number(item.reorder_level);
      }
      if (filterStatus === "LOW") {
        return Number(item.stock_on_hand) > 0 && Number(item.stock_on_hand) <= Number(item.reorder_level);
      }
      if (filterStatus === "OUT") {
        return Number(item.stock_on_hand) === 0;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "NAME_ASC") return a.name.localeCompare(b.name);
      if (sortBy === "STOCK_ASC") return Number(a.stock_on_hand) - Number(b.stock_on_hand);
      if (sortBy === "PRICE_DESC") return Number(b.selling_price) - Number(a.selling_price);
      if (sortBy === "MARGIN_DESC") {
        const marginA = a.selling_price > 0 ? (a.selling_price - a.weighted_avg_cost) / a.selling_price : 0;
        const marginB = b.selling_price > 0 ? (b.selling_price - b.weighted_avg_cost) / b.selling_price : 0;
        return marginB - marginA;
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [inventory, searchQuery, filterCategory, filterStatus, sortBy]);

  return (
    <AppShell
      pageTitle="Inventory & Products"
      pageKicker="Stock & Landed Cost"
      actions={
        <div style={{ display: "flex", gap: 10 }}>
          {lowStockCount > 0 && (
            <button
              className="outline-button"
              type="button"
              onClick={() => setShowReorderModal(true)}
              style={{ borderColor: "#fca5a5", color: "var(--danger)", display: "flex", alignItems: "center", gap: 6 }}
            >
              <AlertTriangle size={15} /> Reorder sheet ({lowStockCount})
            </button>
          )}
          <button
            className="primary-button"
            type="button"
            onClick={openAddModal}
          >
            <Plus size={16} /> Add new product
          </button>
        </div>
      }
    >
      {/* Success Banner */}
      {successNotice && (
        <div style={{ background: "#edf7f4", border: "1px solid #b7eee5", padding: "12px 18px", borderRadius: 8, marginBottom: 20, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--teal-dark)" }}>
            <CheckCircle2 size={18} />
            <strong>{successNotice}</strong>
          </div>
          <button type="button" onClick={() => setSuccessNotice("")} style={{ background: "none", border: 0, color: "var(--muted)" }}>
            <X size={15} />
          </button>
        </div>
      )}

      {/* Error Banner */}
      {error && !showModal && (
        <div style={{ background: "var(--danger-light)", border: "1px solid #fca5a5", padding: "12px 18px", borderRadius: 8, marginBottom: 20, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--danger)" }}>
            <AlertTriangle size={18} />
            <strong>{error}</strong>
          </div>
          <button type="button" onClick={() => setError("")} style={{ background: "none", border: 0, color: "var(--muted)" }}>
            <X size={15} />
          </button>
        </div>
      )}

      {/* KPI Overview Grid */}
      <section className="metric-grid">
        <article className="metric-card">
          <div className="metric-heading">
            <span>Inventory at WAC</span>
            <span className="metric-icon teal"><DollarSign size={17} /></span>
          </div>
          <strong>{formatNaira(totalStockAtWac, currency)}</strong>
          <div className="metric-note">
            <span>Total landed capital locked in stock</span>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-heading">
            <span>Expected retail value</span>
            <span className="metric-icon blue"><TrendingUp size={17} /></span>
          </div>
          <strong>{formatNaira(totalRetailValue, currency)}</strong>
          <div className="metric-note">
            <span>Potential revenue if sold at list price</span>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-heading">
            <span>Active products</span>
            <span className="metric-icon ochre"><Package size={17} /></span>
          </div>
          <strong>{inventory.length}</strong>
          <div className="metric-note">
            <span>Unique catalog SKUs registered</span>
          </div>
        </article>

        <article
          className="metric-card"
          onClick={() => {
            if (lowStockCount > 0) setShowReorderModal(true);
          }}
          style={{ cursor: lowStockCount > 0 ? "pointer" : "default" }}
          title={lowStockCount > 0 ? "Click to open Reorder Sheet" : undefined}
        >
          <div className="metric-heading">
            <span>Low stock alert</span>
            <span className="metric-icon rose"><AlertTriangle size={17} /></span>
          </div>
          <strong style={{ color: lowStockCount > 0 ? "var(--danger)" : "inherit" }}>
            {lowStockCount}
          </strong>
          <div className="metric-note">
            <span>{lowStockCount > 0 ? "Click to view Reorder Sheet →" : "All products healthy"}</span>
          </div>
        </article>
      </section>

      {/* Main Panel */}
      <section className="panel" style={{ padding: 0 }}>
        {/* Toolbar */}
        <div style={{ display: "flex", gap: 12, padding: "16px 20px", borderBottom: "1px solid var(--line)", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 10, flex: "1 1 320px", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid var(--line)", borderRadius: 6, padding: "0 12px", background: "#fff", flex: 1 }}>
              <Search size={16} style={{ color: "var(--muted)" }} />
              <input
                style={{ border: 0, padding: "9px 0", outline: 0, width: "100%", fontSize: 13 }}
                placeholder="Search products by name, SKU, or category…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button type="button" onClick={() => setSearchQuery("")} style={{ background: "none", border: 0, color: "var(--muted)", cursor: "pointer" }}>
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <select
              style={{ padding: "8px 12px", border: "1px solid var(--line)", borderRadius: 6, background: "#fff", fontSize: 13 }}
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
            >
              <option value="ALL">All categories</option>
              {allCategoryOptions.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <select
              style={{ padding: "8px 12px", border: "1px solid var(--line)", borderRadius: 6, background: "#fff", fontSize: 13 }}
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
            >
              <option value="ALL">All stock status</option>
              <option value="HEALTHY">In stock</option>
              <option value="LOW">Low stock alert</option>
              <option value="OUT">Out of stock</option>
            </select>

            <select
              style={{ padding: "8px 12px", border: "1px solid var(--line)", borderRadius: 6, background: "#fff", fontSize: 13 }}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sort inventory"
            >
              <option value="NEWEST">Sort: Newest first</option>
              <option value="NAME_ASC">Sort: Name (A–Z)</option>
              <option value="STOCK_ASC">Sort: Lowest stock</option>
              <option value="PRICE_DESC">Sort: Highest price</option>
              <option value="MARGIN_DESC">Sort: Highest margin</option>
            </select>
          </div>
        </div>

        {/* Content / Table */}
        {loading ? (
          <div className="empty-panel">
            <LoaderCircle size={24} className="spin" />
            <strong>Loading catalog inventory…</strong>
          </div>
        ) : filteredList.length === 0 ? (
          <div className="empty-panel" style={{ padding: "48px 24px" }}>
            <Package size={36} style={{ color: "var(--teal)" }} />
            <strong style={{ fontSize: 19 }}>
              {searchQuery || filterCategory !== "ALL" || filterStatus !== "ALL"
                ? "No products match your filter"
                : "No products in this workspace yet"}
            </strong>
            <span style={{ fontSize: 13, marginTop: 4 }}>
              {searchQuery || filterCategory !== "ALL" || filterStatus !== "ALL"
                ? "Try clearing your filters or search keywords."
                : "Add your first product with its cost price, selling price, and stock count."}
            </span>
            <button
              className="primary-button"
              type="button"
              style={{ marginTop: 16 }}
              onClick={openAddModal}
            >
              <Plus size={16} /> Add product now
            </button>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="app-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Stock on hand</th>
                  <th>Cost price (WAC)</th>
                  <th>Selling price</th>
                  <th>Unit profit</th>
                  <th>Status</th>
                  <th style={{ width: 100, textAlign: "center" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredList.map((item) => {
                  const cost = item.weighted_avg_cost / 100;
                  const price = item.selling_price / 100;
                  const profit = price - cost;
                  const margin = price > 0 ? ((profit / price) * 100).toFixed(1) : "0";

                  const isOut = Number(item.stock_on_hand) === 0;
                  const isLow = !isOut && Number(item.stock_on_hand) <= Number(item.reorder_level);
                  const deleting = isDeleting === item.id;

                  return (
                    <tr key={item.id} style={{ opacity: deleting ? 0.5 : 1 }}>
                      <td>
                        <strong style={{ display: "block", fontSize: 14 }}>{item.name}</strong>
                        <span style={{ color: "var(--muted)", fontSize: 11.5 }}>{item.sku}</span>
                      </td>
                      <td>
                        <span style={{ background: "#f2f0ea", padding: "3px 8px", borderRadius: 4, fontSize: 12 }}>
                          {item.category}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          <button
                            type="button"
                            onClick={() => void quickAdjustStock(item, -1)}
                            disabled={Number(item.stock_on_hand) <= 0}
                            title="Decrease stock by 1"
                            style={{
                              width: 22,
                              height: 22,
                              borderRadius: 4,
                              border: "1px solid var(--line)",
                              background: "#faf9f6",
                              cursor: Number(item.stock_on_hand) <= 0 ? "not-allowed" : "pointer",
                              fontWeight: 700,
                              fontSize: 13,
                              lineHeight: 1,
                              color: "var(--ink)",
                            }}
                          >
                            −
                          </button>
                          <strong style={{ fontSize: 15, minWidth: 22, textAlign: "center" }}>
                            {item.stock_on_hand}
                          </strong>
                          <button
                            type="button"
                            onClick={() => void quickAdjustStock(item, 1)}
                            title="Increase stock by 1"
                            style={{
                              width: 22,
                              height: 22,
                              borderRadius: 4,
                              border: "1px solid var(--line)",
                              background: "#faf9f6",
                              cursor: "pointer",
                              fontWeight: 700,
                              fontSize: 13,
                              lineHeight: 1,
                              color: "var(--teal-dark)",
                            }}
                          >
                            +
                          </button>
                        </div>
                        {isLow && (
                          <small style={{ color: "#aa7417", display: "block", fontSize: 11, marginTop: 2 }}>
                            Reorder alert (≤ {item.reorder_level})
                          </small>
                        )}
                      </td>
                      <td>
                        <strong>{formatNaira(item.weighted_avg_cost, currency)}</strong>
                      </td>
                      <td>
                        <strong style={{ color: "var(--ink)" }}>
                          {formatNaira(item.selling_price, currency)}
                        </strong>
                      </td>
                      <td>
                        <div style={{ color: profit >= 0 ? "var(--teal)" : "var(--danger)", fontWeight: 600 }}>
                          {currency} {profit.toLocaleString("en-NG")}
                          <small style={{ display: "block", fontWeight: 400, color: "var(--muted)", fontSize: 11 }}>
                            {margin}% margin
                          </small>
                        </div>
                      </td>
                      <td>
                        {isOut ? (
                          <span className="stock-badge danger">Out of stock</span>
                        ) : isLow ? (
                          <span className="stock-badge warning">Low stock</span>
                        ) : (
                          <span className="stock-badge healthy">In stock</span>
                        )}
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 6, justifyContent: "center" }}>
                          <button
                            type="button"
                            title="Edit product"
                            onClick={() => openEditModal(item)}
                            disabled={deleting}
                            style={{
                              background: "none",
                              border: "1px solid var(--line)",
                              borderRadius: 6,
                              padding: "6px 8px",
                              cursor: "pointer",
                              color: "var(--teal)",
                              display: "inline-flex",
                              alignItems: "center",
                              transition: "background 0.15s",
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.background = "#edf7f4")}
                            onMouseLeave={(e) => (e.currentTarget.style.background = "none")}
                          >
                            <Edit3 size={15} />
                          </button>
                          <button
                            type="button"
                            title="Delete product"
                            onClick={() => setItemToDelete(item)}
                            disabled={deleting}
                            style={{
                              background: "none",
                              border: "1px solid var(--line)",
                              borderRadius: 6,
                              padding: "6px 8px",
                              cursor: "pointer",
                              color: "var(--danger)",
                              display: "inline-flex",
                              alignItems: "center",
                              transition: "background 0.15s",
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.background = "var(--danger-light)")}
                            onMouseLeave={(e) => (e.currentTarget.style.background = "none")}
                          >
                            {deleting ? <LoaderCircle size={15} className="spin" /> : <Trash2 size={15} />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Footer info */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 20px", borderTop: "1px solid var(--line)", fontSize: 12, color: "var(--muted)" }}>
          <span>Showing {filteredList.length} of {inventory.length} items</span>
          <button
            type="button"
            className="outline-button"
            style={{ padding: "6px 12px", fontSize: 12 }}
            onClick={openAddModal}
          >
            <Plus size={14} /> Add another product
          </button>
        </div>
      </section>

      {/* ── ADD / EDIT PRODUCT MODAL ── */}
      {showModal && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>{editItemId ? "Edit Product" : "Add New Product to Inventory"}</h3>
                <p>
                  {editItemId
                    ? "Update the product details below. Changes take effect immediately."
                    : "Record what you bought, your purchase cost, and your selling price."}
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={closeModal}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveProduct}>
              {error && (
                <p className="login-error" style={{ marginBottom: 14 }} role="alert">
                  {error}
                </p>
              )}

              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div className="form-group">
                  <label>
                    Product name *
                  </label>
                  <input
                    placeholder="e.g. Designer Slim-fit Tuxedo, Rolex Submariner"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    autoFocus
                  />
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1.15fr 0.85fr", gap: 12 }}>
                  <div className="form-group">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                      <label style={{ margin: 0 }}>
                        Category *
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowCustomCatInput((v) => !v)}
                        style={{ background: "none", border: 0, color: "var(--teal)", fontSize: 11, cursor: "pointer", textDecoration: "underline", padding: 0 }}
                      >
                        {showCustomCatInput ? "Cancel new" : "+ Add custom category"}
                      </button>
                    </div>
                    <select
                      value={category}
                      onChange={(e) => handleCategoryChange(e.target.value)}
                      required
                      style={{ padding: "9px 12px", border: "1px solid var(--line)", borderRadius: 6, background: "#fff", fontSize: 13 }}
                    >
                      {customCategories.length > 0 && (
                        <optgroup label="🏷️ Your Custom Categories">
                          {customCategories.map((cat) => (
                            <option key={`custom-${cat.name}`} value={cat.name}>
                              {cat.icon} {cat.name} ({cat.prefix})
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {orderedIndustries.map((ind) => (
                        <optgroup key={ind.id} label={`${ind.icon} ${ind.label}`}>
                          {ind.subcategories.map((cat) => (
                            <option key={`${ind.id}-${cat.name}`} value={cat.name}>
                              {cat.icon} {cat.name} ({cat.prefix})
                            </option>
                          ))}
                        </optgroup>
                      ))}
                      {allCategoryOptions.some(
                        (c) =>
                          !ALL_DEFAULT_SUBCATEGORIES.some((dc) => dc.name === c) &&
                          !customCategories.some((cc) => cc.name === c)
                      ) && (
                        <optgroup label="📁 Existing Catalog Categories">
                          {allCategoryOptions
                            .filter(
                              (c) =>
                                !ALL_DEFAULT_SUBCATEGORIES.some((dc) => dc.name === c) &&
                                !customCategories.some((cc) => cc.name === c)
                            )
                            .map((c) => (
                              <option key={`existing-${c}`} value={c}>
                                {c}
                              </option>
                            ))}
                        </optgroup>
                      )}
                    </select>
                    <small style={{ color: "var(--muted)", fontSize: 11 }}>
                      Organized by industry; only the product category shows on catalog rows.
                    </small>
                  </div>

                  <div className="form-group">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                      <label style={{ margin: 0 }}>
                        Product ID / SKU *
                      </label>
                      <button
                        type="button"
                        onClick={() => setSku(generateSmartSku(category, inventory.map((i) => i.sku), name))}
                        style={{ background: "none", border: 0, color: "var(--teal)", fontSize: 11, cursor: "pointer", textDecoration: "underline", padding: 0 }}
                      >
                        Auto-generate
                      </button>
                    </div>
                    <input
                      placeholder={`e.g. ${getCategoryPrefix(category)}-001`}
                      value={sku}
                      onChange={(e) => setSku(e.target.value)}
                      required
                    />
                    <small style={{ color: "var(--muted)", fontSize: 11 }}>
                      Smart prefix <strong>{getCategoryPrefix(category, name)}</strong> matches {category}
                    </small>
                  </div>
                </div>

                {/* Inline Custom Category Creator */}
                {showCustomCatInput && (
                  <div
                    style={{
                      background: "#f2f7f5",
                      border: "1px solid #bde0d7",
                      borderRadius: 8,
                      padding: 12,
                      display: "grid",
                      gridTemplateColumns: "1.4fr 0.7fr auto",
                      gap: 10,
                      alignItems: "end",
                    }}
                  >
                    <div className="form-group">
                      <label style={{ fontSize: 11.5 }}>New category name</label>
                      <input
                        placeholder="e.g. Designer Caps, Fresh Bread"
                        value={customCatName}
                        onChange={(e) => {
                          setCustomCatName(e.target.value);
                          if (!customCatPrefix) {
                            // preview prefix automatically
                          }
                        }}
                      />
                    </div>
                    <div className="form-group">
                      <label style={{ fontSize: 11.5 }}>SKU Prefix (3 letters)</label>
                      <input
                        maxLength={4}
                        placeholder={customCatName ? getCategoryPrefix(customCatName) : "CAP"}
                        value={customCatPrefix}
                        onChange={(e) => setCustomCatPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                      />
                    </div>
                    <button
                      type="button"
                      className="primary-button"
                      style={{ padding: "10px 14px", fontSize: 12.5 }}
                      onClick={handleSaveCustomCategory}
                      disabled={!customCatName.trim()}
                    >
                      <Tag size={14} /> Add
                    </button>
                  </div>
                )}

                {/* Pricing & Stock Grid */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                  <div className="form-group">
                    <label>
                      Cost price ({currency}) *
                      <small style={{ display: "block" }}>How much you bought it</small>
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="e.g. 25000"
                      value={costPriceNaira}
                      onChange={(e) => setCostPriceNaira(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>
                      Selling price ({currency}) *
                      <small style={{ display: "block" }}>How much you sell it</small>
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="e.g. 45000"
                      value={sellingPriceNaira}
                      onChange={(e) => setSellingPriceNaira(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>
                      {editItemId ? "Stock on hand *" : "Quantity bought *"}
                      <small style={{ display: "block" }}>{editItemId ? "Current units" : "Units on hand now"}</small>
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="1"
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      required
                    />
                  </div>
                </div>

                {/* Live Unit Economics Preview Banner */}
                {(sellNaira > 0 || costNaira > 0) && (
                  <div className="profit-preview-banner">
                    <div>
                      <strong>
                        Profit per unit: {currency} {profitPerUnit.toLocaleString("en-NG")} ({marginPercent}% margin)
                      </strong>
                      <span>
                        {countUnits > 0
                          ? `Total stock investment: ${currency} ${totalStockInvestment.toLocaleString("en-NG")}`
                          : "Enter count to see total investment"}
                      </span>
                    </div>

                    <div className="profit-preview-stats">
                      <div>
                        <span>Expected revenue</span>
                        <strong>{currency} {potentialTotalRevenue.toLocaleString("en-NG")}</strong>
                      </div>
                      <div>
                        <span>Gross profit</span>
                        <strong style={{ color: "var(--teal-dark)" }}>
                          +{currency} {potentialGrossProfit.toLocaleString("en-NG")}
                        </strong>
                      </div>
                    </div>
                  </div>
                )}

                <div className="form-group">
                  <label>
                    Reorder alert level <small>(units)</small>
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="2"
                    value={reorderLevel}
                    onChange={(e) => setReorderLevel(e.target.value)}
                  />
                  <small style={{ color: "var(--muted)", fontSize: 11 }}>
                    You will be alerted when remaining stock falls to or below this number.
                  </small>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 22, paddingTop: 16, borderTop: "1px solid var(--line)" }}>
                <button
                  type="button"
                  className="outline-button"
                  onClick={closeModal}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={isSaving}
                >
                  {isSaving ? <LoaderCircle className="spin" size={16} /> : editItemId ? <Edit3 size={16} /> : <Plus size={16} />}
                  {isSaving
                    ? (editItemId ? "Updating…" : "Saving product…")
                    : (editItemId ? "Update product" : "Save to inventory")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ── CUSTOM IN-APP DELETE CONFIRMATION MODAL ── */}
      {itemToDelete && (
        <div
          className="modal-overlay"
          onClick={() => {
            if (!isDeleting) setItemToDelete(null);
          }}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 21, 0.65)",
            backdropFilter: "blur(4px)",
            display: "grid",
            placeItems: "center",
            padding: 20,
            zIndex: 100,
          }}
        >
          <div
            className="modal-dialog"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#fffefa",
              border: "1px solid var(--line, #dedad0)",
              borderRadius: 12,
              padding: 26,
              maxWidth: 440,
              width: "100%",
              boxShadow: "0 24px 48px rgba(0, 0, 0, 0.2)",
              display: "flex",
              flexDirection: "column",
              gap: 18,
            }}
          >
            <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 10,
                  background: "var(--danger-light, #fee2e2)",
                  color: "var(--danger, #b91c1c)",
                  display: "grid",
                  placeItems: "center",
                  flexShrink: 0,
                }}
              >
                <Trash2 size={22} />
              </div>
              <div style={{ flex: 1 }}>
                <h3
                  style={{
                    fontFamily: "Georgia, serif",
                    fontSize: 20,
                    fontWeight: 600,
                    color: "var(--ink, #17211f)",
                    margin: 0,
                  }}
                >
                  Delete Product
                </h3>
                <p style={{ color: "var(--muted, #67756f)", fontSize: 13, marginTop: 4 }}>
                  Are you sure you want to permanently remove this product from your inventory catalog?
                </p>
              </div>
            </div>

            {/* Product Snapshot Card */}
            <div
              style={{
                background: "#f7f5ef",
                border: "1px solid #e7e3d8",
                borderRadius: 8,
                padding: "12px 14px",
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
            >
              <strong style={{ fontSize: 14.5, color: "var(--ink, #17211f)" }}>
                {itemToDelete.name}
              </strong>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, fontSize: 12, color: "var(--muted, #67756f)" }}>
                <span>SKU: {itemToDelete.sku || "N/A"}</span>
                <span>•</span>
                <span>{itemToDelete.category}</span>
                <span>•</span>
                <span>{itemToDelete.stock_on_hand} in stock</span>
                <span>•</span>
                <span>{formatNaira(itemToDelete.selling_price, currency)}</span>
              </div>
            </div>

            <p style={{ color: "var(--danger, #b91c1c)", fontSize: 12, margin: 0, fontWeight: 500 }}>
              ⚠ This will permanently remove this product and wipe its past order lines and sourcing records.
            </p>

            {/* Action buttons */}
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 10,
                paddingTop: 8,
              }}
            >
              <button
                type="button"
                className="outline-button"
                onClick={() => setItemToDelete(null)}
                disabled={Boolean(isDeleting)}
                style={{
                  padding: "9px 16px",
                  fontSize: 13,
                  borderRadius: 6,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteProduct}
                disabled={Boolean(isDeleting)}
                style={{
                  background: "var(--danger, #b91c1c)",
                  color: "#ffffff",
                  border: 0,
                  borderRadius: 6,
                  padding: "9px 18px",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: isDeleting ? "not-allowed" : "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  boxShadow: "0 2px 6px rgba(185, 28, 28, 0.25)",
                  transition: "background 0.15s, opacity 0.15s",
                  opacity: isDeleting ? 0.7 : 1,
                }}
              >
                {isDeleting ? <LoaderCircle size={15} className="spin" /> : <Trash2 size={15} />}
                {isDeleting ? "Deleting…" : "Delete product"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ── REORDER & RESTOCK SHEET MODAL (FEATURE 3) ── */}
      {showReorderModal && (() => {
        const lowStockItems = inventory.filter(
          (item) => Number(item.stock_on_hand) <= Number(item.reorder_level)
        );
        const totalRestockCapital = lowStockItems.reduce((acc, item) => {
          const needed = Math.max(2, Number(item.reorder_level) * 2 - Number(item.stock_on_hand));
          return acc + needed * Number(item.weighted_avg_cost || 0);
        }, 0);

        return (
          <div className="modal-overlay" onClick={() => setShowReorderModal(false)}>
            <div
              className="modal-dialog"
              onClick={(e) => e.stopPropagation()}
              style={{ width: "min(760px, 100%)", maxHeight: "90vh", overflowY: "auto" }}
            >
              <div className="modal-header">
                <div>
                  <span className="eyebrow" style={{ color: "var(--danger)" }}>Stock Replenishment Plan</span>
                  <h3>Restock & Reorder Shopping Sheet</h3>
                  <p>{lowStockItems.length} item(s) at or below reorder alert level — ready to share with suppliers.</p>
                </div>
                <button
                  type="button"
                  className="modal-close-btn"
                  onClick={() => setShowReorderModal(false)}
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>

              {lowStockItems.length === 0 ? (
                <div className="empty-panel compact">
                  <CheckCircle2 size={28} style={{ color: "var(--teal)" }} />
                  <strong>All stock levels are healthy!</strong>
                  <span>No products currently need restocking.</span>
                </div>
              ) : (
                <>
                  <div
                    style={{
                      background: "#fdf6e6",
                      border: "1px solid #f5dfa6",
                      borderRadius: 8,
                      padding: "12px 16px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 16,
                      flexWrap: "wrap",
                      gap: 10,
                    }}
                  >
                    <div>
                      <span style={{ fontSize: 11.5, color: "#92400e", textTransform: "uppercase", fontWeight: 700 }}>
                        Estimated Restock Capital Needed
                      </span>
                      <strong style={{ display: "block", fontSize: 20, color: "var(--ink)" }}>
                        {formatNaira(totalRestockCapital, currency)}
                      </strong>
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="outline-button"
                        onClick={copyReorderList}
                        style={{ padding: "8px 12px", fontSize: 12.5, background: "#fff" }}
                      >
                        {copiedList ? <Check size={14} style={{ color: "var(--teal)" }} /> : <Copy size={14} />}
                        {copiedList ? "Copied for WhatsApp!" : "Copy WhatsApp list"}
                      </button>
                      <button
                        type="button"
                        className="primary-button"
                        onClick={exportReorderExcel}
                        style={{ padding: "8px 14px", fontSize: 12.5 }}
                      >
                        <FileSpreadsheet size={14} /> Export Excel
                      </button>
                    </div>
                  </div>

                  <div className="table-wrapper" style={{ border: "1px solid var(--line)", borderRadius: 8 }}>
                    <table className="app-table">
                      <thead>
                        <tr>
                          <th>Product & SKU</th>
                          <th>Stock left</th>
                          <th>Suggested buy</th>
                          <th>Unit cost</th>
                          <th>Est. total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {lowStockItems.map((item) => {
                          const needed = Math.max(2, Number(item.reorder_level) * 2 - Number(item.stock_on_hand));
                          const estTotal = needed * Number(item.weighted_avg_cost || 0);
                          return (
                            <tr key={item.id}>
                              <td>
                                <strong style={{ display: "block", fontSize: 13.5 }}>{item.name}</strong>
                                <span style={{ fontSize: 11.5, color: "var(--muted)" }}>
                                  {item.sku} · {item.category}
                                </span>
                              </td>
                              <td>
                                <span className={`stock-badge ${Number(item.stock_on_hand) === 0 ? "danger" : "warning"}`}>
                                  {item.stock_on_hand} left (≤{item.reorder_level})
                                </span>
                              </td>
                              <td>
                                <strong style={{ color: "var(--teal-dark)" }}>+{needed} units</strong>
                              </td>
                              <td>{formatNaira(item.weighted_avg_cost, currency)}</td>
                              <td>
                                <strong>{formatNaira(estTotal, currency)}</strong>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 18 }}>
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => setShowReorderModal(false)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </AppShell>
  );
}
