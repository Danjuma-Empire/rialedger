"use client";

import { Decimal } from "decimal.js";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  CircleHelp,
  Edit3,
  History,
  LoaderCircle,
  Package,
  Plus,
  Save,
  Search,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import Link from "next/link";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";
import { useWorkspace } from "../../lib/workspace-context";

type AllocationMode = "EQUAL_UNIT" | "VALUE_WEIGHTED";

interface CatalogItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  stock_on_hand: number;
  weighted_avg_cost: number;
}

interface ProcLine {
  itemId: string;
  quantity: string;
  rawUnitCostNaira: string;
}

interface ProcurementItemRecord {
  id: string;
  item_id: string;
  quantity: number;
  raw_unit_cost: number;
  allocated_logistics_unit: number;
  final_landed_unit_cost: number;
  catalog_items?: { id: string; sku: string; name: string; category: string } | null;
}

interface ProcurementBatchRecord {
  id: string;
  batch_code: string;
  purchase_date: string;
  supplier_or_market: string | null;
  logistics_cost: number;
  allocation_mode: AllocationMode;
  receipt_url: string | null;
  created_at: string;
  procurement_items: ProcurementItemRecord[];
}

function getLocalIsoDate(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function ProcurementPage() {
  const { workspaceId, currency } = useWorkspace();

  const [activeTab, setActiveTab] = useState<"RECORD" | "HISTORY">("RECORD");
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [batches, setBatches] = useState<ProcurementBatchRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [savedBatchCode, setSavedBatchCode] = useState<string | null>(null);
  const [error, setError] = useState("");

  // History filters & modals
  const [batchSearch, setBatchSearch] = useState("");
  const [batchSort, setBatchSort] = useState<"NEWEST" | "COST_DESC">("NEWEST");
  const [editingBatch, setEditingBatch] = useState<ProcurementBatchRecord | null>(null);
  const [editBatchDate, setEditBatchDate] = useState("");
  const [editBatchSupplier, setEditBatchSupplier] = useState("");
  const [editBatchReceipt, setEditBatchReceipt] = useState("");
  const [editBatchBusy, setEditBatchBusy] = useState(false);

  const [deletingBatch, setDeletingBatch] = useState<ProcurementBatchRecord | null>(null);
  const [reverseStockOnDelete, setReverseStockOnDelete] = useState(true);
  const [deleteBatchBusy, setDeleteBatchBusy] = useState(false);

  // Run form
  const [batchCode, setBatchCode] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [supplier, setSupplier] = useState("");
  const [receipt, setReceipt] = useState("");
  const [logisticsNaira, setLogisticsNaira] = useState("0");
  const [mode, setMode] = useState<AllocationMode>("EQUAL_UNIT");
  const [deductFromCashAtHand, setDeductFromCashAtHand] = useState(true);
  const [liquidCashKobo, setLiquidCashKobo] = useState<number | null>(null);
  const [lines, setLines] = useState<ProcLine[]>([{ itemId: "", quantity: "1", rawUnitCostNaira: "0" }]);

  useEffect(() => {
    setBatchCode(`BATCH-${Date.now().toString().slice(-6)}`);
    setPurchaseDate(getLocalIsoDate());
  }, []);

  const loadCatalog = useCallback(async () => {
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
    const [{ data }, { data: batchRows }, { data: cashRows }] = await Promise.all([
      client
        .from("catalog_items")
        .select("id, sku, name, category, stock_on_hand, weighted_avg_cost")
        .eq("workspace_id", workspaceId)
        .eq("is_active", true)
        .order("name"),
      client
        .from("procurement_batches")
        .select(`
          id, batch_code, purchase_date, supplier_or_market, logistics_cost, allocation_mode, receipt_url, created_at,
          procurement_items (
            id, item_id, quantity, raw_unit_cost, allocated_logistics_unit, final_landed_unit_cost,
            catalog_items (id, sku, name, category)
          )
        `)
        .eq("workspace_id", workspaceId)
        .order("purchase_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(150),
      client
        .from("cashbook_entries")
        .select("entry_type, amount")
        .eq("workspace_id", workspaceId)
        .eq("is_voided", false),
    ]);

    const prods = (data ?? []) as CatalogItem[];
    setCatalog(prods);
    if (prods.length > 0) {
      setLines((prev) => (prev[0]?.itemId ? prev : [{ itemId: prods[0].id, quantity: "1", rawUnitCostNaira: "0" }]));
    }
    setBatches((batchRows ?? []) as unknown as ProcurementBatchRecord[]);
    const totalLiquid = (cashRows ?? []).reduce((sum: number, row: { entry_type: string; amount: number }) => {
      if (row.entry_type === "CAPITAL_IN" || row.entry_type === "OTHER_INCOME") return sum + Number(row.amount || 0);
      if (row.entry_type === "OPEX" || row.entry_type === "OWNER_DRAWING") return sum - Number(row.amount || 0);
      return sum;
    }, 0);
    setLiquidCashKobo(totalLiquid);
    setLoading(false);
  }, [workspaceId]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  // Computed allocation
  const allocation = useMemo(() => {
    const fee = new Decimal(logisticsNaira || 0);
    const totalUnits = lines.reduce((s, l) => s.plus(new Decimal(l.quantity || 0)), new Decimal(0));
    const totalValue = lines.reduce(
      (s, l) => s.plus(new Decimal(l.quantity || 0).times(new Decimal(l.rawUnitCostNaira || 0))),
      new Decimal(0)
    );

    return lines.map((line) => {
      const qty = new Decimal(line.quantity || 0);
      const raw = new Decimal(line.rawUnitCostNaira || 0);
      let allocated = new Decimal(0);
      if (!fee.isZero()) {
        if (mode === "EQUAL_UNIT" && !totalUnits.isZero()) {
          allocated = fee.div(totalUnits);
        } else if (mode === "VALUE_WEIGHTED" && !totalValue.isZero()) {
          allocated = fee.times(raw).div(totalValue);
        }
      }
      const landed = raw.plus(allocated);
      return { ...line, qty, raw, allocated, landed, lineTotal: qty.times(landed) };
    });
  }, [lines, logisticsNaira, mode]);

  const totalPurchase = allocation.reduce((s, l) => s.plus(l.lineTotal), new Decimal(0));

  function addLine() {
    setLines((prev) => [...prev, { itemId: catalog[0]?.id || "", quantity: "1", rawUnitCostNaira: "0" }]);
  }

  function removeLine(idx: number) {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  }

  function updateLine(idx: number, patch: Partial<ProcLine>) {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  }

  async function handleSave() {
    if (!workspaceId) {
      setError("No active workspace found.");
      return;
    }
    if (lines.length === 0 || !lines[0].itemId) {
      setError("Please add at least one product.");
      return;
    }
    setError("");
    setIsSaving(true);
    const client = getSupabaseBrowserClient();
    if (!client) {
      setError("Supabase not configured.");
      setIsSaving(false);
      return;
    }

    const logisticsKobo = Math.round(Number(logisticsNaira || 0) * 100);

    // 1. Create procurement batch
    const { data: batch, error: batchError } = await client
      .from("procurement_batches")
      .insert({
        workspace_id: workspaceId,
        batch_code: batchCode,
        purchase_date: purchaseDate,
        supplier_or_market: supplier.trim() || null,
        logistics_cost: logisticsKobo,
        allocation_mode: mode,
        receipt_url: receipt.trim() || null,
      })
      .select("id")
      .single();

    if (batchError || !batch) {
      setError(batchError?.message || "Failed to create sourcing run.");
      setIsSaving(false);
      return;
    }

    // 2. Insert procurement items
    const procItems = allocation.map((l) => {
      const rawKobo = Math.round(l.raw.toNumber() * 100);
      const allocKobo = Math.round(l.allocated.toNumber() * 100);
      const landedKobo = Math.round(l.landed.toNumber() * 100);

      return {
        batch_id: batch.id,
        item_id: l.itemId,
        quantity: l.qty.toNumber(),
        raw_unit_cost: rawKobo,
        allocated_logistics_unit: allocKobo,
        final_landed_unit_cost: landedKobo,
      };
    });

    const { error: itemsError } = await client.from("procurement_items").insert(procItems);
    if (itemsError) {
      setError(itemsError.message);
      setIsSaving(false);
      return;
    }

    // 3. Update stock_on_hand and recalculate Weighted Average Cost (WAC)
    for (const l of allocation) {
      const item = catalog.find((c) => c.id === l.itemId);
      if (!item) continue;

      const existingQty = new Decimal(item.stock_on_hand);
      const existingWacKobo = new Decimal(item.weighted_avg_cost);
      const newQty = l.qty;
      const newLandedKobo = new Decimal(Math.round(l.landed.toNumber() * 100));

      const totalQty = existingQty.plus(newQty);
      const newWacKobo = totalQty.isZero()
        ? new Decimal(0)
        : existingQty.times(existingWacKobo).plus(newQty.times(newLandedKobo)).div(totalQty);

      await client
        .from("catalog_items")
        .update({
          stock_on_hand: totalQty.toNumber(),
          weighted_avg_cost: Math.round(newWacKobo.toNumber()),
        })
        .eq("id", l.itemId);
    }

    // 4. Optional Liquid Cash deduction (when reinvesting business balance)
    const totalBatchKobo = Math.round(totalPurchase.toNumber() * 100);
    if (deductFromCashAtHand && totalBatchKobo > 0) {
      const { error: cashError } = await client.from("cashbook_entries").insert({
        workspace_id: workspaceId,
        entry_date: purchaseDate || getLocalIsoDate(),
        entry_type: "OWNER_DRAWING",
        category: `Stock Purchase (${batchCode})`,
        amount: totalBatchKobo,
        payment_method: "LIQUID_CASH",
        notes: supplier.trim()
          ? `Sourcing run from ${supplier.trim()} (deducted from liquid cash)`
          : `Sourcing run ${batchCode} (deducted from liquid cash)`,
      });
      if (cashError) {
        setError(`Stock updated, but failed to record liquid cash deduction: ${cashError.message}`);
        setIsSaving(false);
        return;
      }
    }

    setSavedBatchCode(batchCode);
    setIsSaving(false);
    void loadCatalog();
  }

  const batchSummary = useMemo(() => {
    let totalUnits = 0;
    let totalLogisticsKobo = 0;
    let totalLandedKobo = 0;
    for (const b of batches) {
      totalLogisticsKobo += Number(b.logistics_cost || 0);
      for (const it of b.procurement_items || []) {
        const qty = Number(it.quantity || 0);
        totalUnits += qty;
        totalLandedKobo += qty * Number(it.final_landed_unit_cost || 0);
      }
    }
    return { totalUnits, totalLogisticsKobo, totalLandedKobo };
  }, [batches]);

  const filteredBatches = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    const list = batches.filter((b) => {
      if (!q) return true;
      const hitMeta =
        b.batch_code.toLowerCase().includes(q) ||
        (b.supplier_or_market || "").toLowerCase().includes(q) ||
        b.purchase_date.includes(q);
      const hitItem = (b.procurement_items || []).some(
        (it) =>
          (it.catalog_items?.name || "").toLowerCase().includes(q) ||
          (it.catalog_items?.sku || "").toLowerCase().includes(q)
      );
      return hitMeta || hitItem;
    });
    return [...list].sort((a, b) => {
      if (batchSort === "COST_DESC") {
        const aCost = (a.procurement_items || []).reduce((s, it) => s + Number(it.quantity) * Number(it.final_landed_unit_cost), 0);
        const bCost = (b.procurement_items || []).reduce((s, it) => s + Number(it.quantity) * Number(it.final_landed_unit_cost), 0);
        return bCost - aCost;
      }
      return b.purchase_date.localeCompare(a.purchase_date) || b.created_at.localeCompare(a.created_at);
    });
  }, [batches, batchSearch, batchSort]);

  async function handleUpdateBatch(e: React.FormEvent) {
    e.preventDefault();
    if (!editingBatch || !workspaceId) return;
    setEditBatchBusy(true);
    const client = getSupabaseBrowserClient();
    if (!client) {
      setEditBatchBusy(false);
      return;
    }
    const { error: updErr } = await client
      .from("procurement_batches")
      .update({
        purchase_date: editBatchDate || getLocalIsoDate(),
        supplier_or_market: editBatchSupplier.trim() || null,
        receipt_url: editBatchReceipt.trim() || null,
      })
      .eq("id", editingBatch.id)
      .eq("workspace_id", workspaceId);

    if (updErr) {
      setError(updErr.message);
    } else {
      setEditingBatch(null);
      await loadCatalog();
    }
    setEditBatchBusy(false);
  }

  async function handleDeleteBatch() {
    if (!deletingBatch || !workspaceId) return;
    setDeleteBatchBusy(true);
    const client = getSupabaseBrowserClient();
    if (!client) {
      setDeleteBatchBusy(false);
      return;
    }

    if (reverseStockOnDelete) {
      for (const it of deletingBatch.procurement_items || []) {
        const prod = catalog.find((c) => c.id === it.item_id);
        if (prod) {
          const nextStock = Math.max(0, Number(prod.stock_on_hand || 0) - Number(it.quantity || 0));
          await client.from("catalog_items").update({ stock_on_hand: nextStock }).eq("id", it.item_id);
        }
      }
    }

    await client
      .from("cashbook_entries")
      .update({ is_voided: true })
      .eq("workspace_id", workspaceId)
      .eq("category", `Stock Purchase (${deletingBatch.batch_code})`);

    await client.from("procurement_items").delete().eq("batch_id", deletingBatch.id);
    await client.from("procurement_batches").delete().eq("id", deletingBatch.id).eq("workspace_id", workspaceId);

    setDeletingBatch(null);
    setDeleteBatchBusy(false);
    await loadCatalog();
  }

  if (savedBatchCode) {
    return (
      <AppShell pageTitle="Sourcing Run Posted" pageKicker="Stock In Completed">
        <div style={{ maxWidth: 540, margin: "40px auto", textAlign: "center", background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 10, padding: 36 }}>
          <CheckCircle2 size={44} style={{ color: "var(--teal)", margin: "0 auto 16px" }} />
          <h2 style={{ fontFamily: "Georgia, serif", fontSize: 26, marginBottom: 8 }}>
            Batch {savedBatchCode} Posted
          </h2>
          <p style={{ color: "var(--muted)", fontSize: 13, marginBottom: 20 }}>
            New stock has been received and added to inventory. Weighted average costs (WAC) and logistics allocations have been automatically updated!
          </p>

          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <button
              className="primary-button"
              type="button"
              onClick={() => {
                setSavedBatchCode(null);
                setBatchCode(`BATCH-${Date.now().toString().slice(-6)}`);
                void loadCatalog();
              }}
            >
              <Plus size={16} /> Record another batch
            </button>
            <button
              className="outline-button"
              type="button"
              onClick={() => {
                setSavedBatchCode(null);
                setActiveTab("HISTORY");
                void loadCatalog();
              }}
            >
              <History size={16} /> View sourcing history
            </button>
            <Link className="outline-button" href="/inventory">
              View inventory catalog
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      pageTitle="Sourcing & Stock In"
      pageKicker="Landed Cost & Batch Ledger"
      actions={
        activeTab === "RECORD" ? (
          <button
            className="primary-button"
            type="button"
            disabled={isSaving || loading || catalog.length === 0}
            onClick={handleSave}
          >
            {isSaving ? <LoaderCircle className="spin" size={16} /> : <Save size={16} />}
            {isSaving ? "Saving run…" : "Post sourcing run"}
          </button>
        ) : (
          <button
            className="primary-button"
            type="button"
            onClick={() => setActiveTab("RECORD")}
          >
            <Plus size={16} /> New sourcing run
          </button>
        )
      }
    >
      {/* Top Tab Switcher */}
      <div style={{ display: "flex", gap: 8, marginBottom: 18, flexWrap: "wrap", maxWidth: 1080, margin: "0 auto 18px" }}>
        <button
          type="button"
          className={activeTab === "RECORD" ? "primary-button" : "outline-button"}
          onClick={() => setActiveTab("RECORD")}
        >
          <Truck size={15} /> Record Sourcing Run
        </button>
        <button
          type="button"
          className={activeTab === "HISTORY" ? "primary-button" : "outline-button"}
          onClick={() => setActiveTab("HISTORY")}
        >
          <History size={15} /> Sourcing History &amp; Batches ({batches.length})
        </button>
      </div>

      {activeTab === "RECORD" && (
      <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 1080, margin: "0 auto" }}>
        {error && (
          <p className="login-error" role="alert">
            {error}
          </p>
        )}

        {/* Section 1: Batch Info */}
        <section className="panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, borderBottom: "1px solid var(--line)", paddingBottom: 12 }}>
            <div>
              <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Run Details</h3>
              <p style={{ color: "var(--muted)", fontSize: 12 }}>Purchase date, market source, and invoice reference</p>
            </div>
            <span style={{ fontSize: 13, fontWeight: 700, color: "var(--teal)" }}>{batchCode}</span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>
            <div className="form-group">
              <label>Purchase date *</label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label>Supplier or market</label>
              <input
                placeholder="e.g. Lagos Island Market, Dubai Trade, Canton Fair"
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label>Receipt or reference</label>
              <input
                placeholder="e.g. INV-2026-904"
                value={receipt}
                onChange={(e) => setReceipt(e.target.value)}
              />
            </div>
          </div>
        </section>

        {/* Section 2: Logistics Allocation */}
        <section className="panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, borderBottom: "1px solid var(--line)", paddingBottom: 12 }}>
            <div>
              <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Logistics & Shipping Cost</h3>
              <p style={{ color: "var(--muted)", fontSize: 12 }}>Freight, delivery, and clearing are spread across every item in this batch</p>
            </div>
            <CircleHelp size={17} style={{ color: "var(--muted)" }} />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1.5fr", gap: 20 }}>
            <div className="form-group">
              <label>Total logistics fee ({currency})</label>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={logisticsNaira}
                onChange={(e) => setLogisticsNaira(e.target.value)}
              />
              <small style={{ color: "var(--muted)", fontSize: 11 }}>
                Added to raw unit cost to derive true landed cost.
              </small>
            </div>

            <div className="form-group">
              <label>Allocation method</label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 4 }}>
                <button
                  type="button"
                  style={{
                    padding: 12,
                    borderRadius: 6,
                    border: `1px solid ${mode === "EQUAL_UNIT" ? "var(--teal)" : "var(--line)"}`,
                    background: mode === "EQUAL_UNIT" ? "var(--teal-light)" : "#fff",
                    textAlign: "left",
                    color: "var(--ink)",
                  }}
                  onClick={() => setMode("EQUAL_UNIT")}
                >
                  <strong style={{ display: "block", fontSize: 13 }}>Equal per unit</strong>
                  <span style={{ fontSize: 11, color: "var(--muted)" }}>Best when products share similar shipping bulk</span>
                </button>

                <button
                  type="button"
                  style={{
                    padding: 12,
                    borderRadius: 6,
                    border: `1px solid ${mode === "VALUE_WEIGHTED" ? "var(--teal)" : "var(--line)"}`,
                    background: mode === "VALUE_WEIGHTED" ? "var(--teal-light)" : "#fff",
                    textAlign: "left",
                    color: "var(--ink)",
                  }}
                  onClick={() => setMode("VALUE_WEIGHTED")}
                >
                  <strong style={{ display: "block", fontSize: 13 }}>Value-weighted</strong>
                  <span style={{ fontSize: 11, color: "var(--muted)" }}>Proportional to item cost value</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Products in this batch */}
        <section className="panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, borderBottom: "1px solid var(--line)", paddingBottom: 12 }}>
            <div>
              <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Products in Sourcing Batch</h3>
              <p style={{ color: "var(--muted)", fontSize: 12 }}>Preview final landed cost per unit before receiving into stock</p>
            </div>

            <button type="button" className="outline-button" onClick={addLine}>
              <Plus size={15} /> Add product line
            </button>
          </div>

          {loading ? (
            <div className="empty-panel compact">
              <LoaderCircle size={20} className="spin" />
              <span>Loading catalog…</span>
            </div>
          ) : catalog.length === 0 ? (
            <div className="empty-panel compact">
              <Truck size={24} style={{ color: "var(--teal)" }} />
              <strong>No catalog items created yet</strong>
              <Link href="/inventory" className="primary-button" style={{ marginTop: 10 }}>
                Create your first product in inventory
              </Link>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {lines.map((line, idx) => {
                const alloc = allocation[idx];
                return (
                  <div
                    key={idx}
                    style={{
                      background: "#fff",
                      border: "1px solid var(--line)",
                      borderRadius: 8,
                      padding: 14,
                      display: "flex",
                      alignItems: "flex-end",
                      gap: 12,
                      flexWrap: "wrap",
                    }}
                  >
                    <div style={{ flex: 2, minWidth: 200 }}>
                      <label style={{ display: "block", fontSize: 12, fontWeight: 500, marginBottom: 4 }}>
                        Product
                      </label>
                      <select
                        value={line.itemId}
                        onChange={(e) => updateLine(idx, { itemId: e.target.value })}
                        style={{ width: "100%", fontSize: 13.5 }}
                      >
                        {catalog.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.sku}) · On hand: {c.stock_on_hand}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div style={{ flex: 1, minWidth: 90 }}>
                      <label style={{ display: "block", fontSize: 12, fontWeight: 500, marginBottom: 4 }}>
                        Count bought
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={line.quantity}
                        onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                      />
                    </div>

                    <div style={{ flex: 1.2, minWidth: 120 }}>
                      <label style={{ display: "block", fontSize: 12, fontWeight: 500, marginBottom: 4 }}>
                        Raw cost ({currency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={line.rawUnitCostNaira}
                        onChange={(e) => updateLine(idx, { rawUnitCostNaira: e.target.value })}
                      />
                    </div>

                    {alloc && (
                      <div style={{ flex: 1.5, background: "#f8faf9", padding: "8px 12px", borderRadius: 6, fontSize: 12 }}>
                        <div>
                          <span style={{ color: "var(--muted)" }}>Logistics/unit: </span>
                          <strong style={{ color: "#aa7417" }}>+{currency} {alloc.allocated.toDecimalPlaces(0).toNumber().toLocaleString("en-NG")}</strong>
                        </div>
                        <div style={{ marginTop: 2 }}>
                          <span style={{ color: "var(--muted)" }}>Final Landed/unit: </span>
                          <strong style={{ color: "var(--teal-dark)", fontSize: 13.5 }}>
                            {currency} {alloc.landed.toDecimalPlaces(0).toNumber().toLocaleString("en-NG")}
                          </strong>
                        </div>
                      </div>
                    )}

                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeLine(idx)}
                        style={{ background: "none", border: 0, color: "var(--danger)", padding: 8, cursor: "pointer" }}
                        title="Remove item"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                );
              })}

              {/* Total Summary */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#edf7f4", padding: "16px 20px", borderRadius: 8, marginTop: 10 }}>
                <div>
                  <span style={{ display: "block", fontSize: 12, color: "var(--muted)" }}>Logistics allocated</span>
                  <strong>{currency} {Number(logisticsNaira || 0).toLocaleString("en-NG")}</strong>
                </div>

                <div style={{ textAlign: "right" }}>
                  <span style={{ display: "block", fontSize: 12, color: "var(--muted)" }}>Total batch stock investment</span>
                  <strong style={{ fontSize: 20, color: "var(--teal-dark)" }}>
                    {currency} {totalPurchase.toDecimalPlaces(0).toNumber().toLocaleString("en-NG")}
                  </strong>
                </div>
              </div>

              {/* Liquid Cash Funding Source Toggle */}
              <div
                style={{
                  border: `1px solid ${deductFromCashAtHand ? "var(--teal)" : "var(--line)"}`,
                  background: deductFromCashAtHand ? "#f3fbf9" : "#faf9f6",
                  borderRadius: 8,
                  padding: "14px 16px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 14,
                  flexWrap: "wrap",
                }}
              >
                <label style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer", flex: "1 1 280px" }}>
                  <input
                    type="checkbox"
                    checked={deductFromCashAtHand}
                    onChange={(e) => setDeductFromCashAtHand(e.target.checked)}
                    style={{ width: 17, height: 17, marginTop: 2, accentColor: "var(--teal)" }}
                  />
                  <div>
                    <strong style={{ display: "block", fontSize: 13.5, color: "var(--ink)" }}>
                      Deduct this purchase from Liquid Cash (Current Balance)
                    </strong>
                    <span style={{ display: "block", fontSize: 12, color: "var(--muted)", marginTop: 2 }}>
                      {deductFromCashAtHand
                        ? "Reinvesting store balance: deducts once from your total Liquid Cash in the Cashbook (without inflating OPEX)."
                        : "External / fresh money: inventory & WAC will update, and your Liquid Cash balance stays untouched."}
                    </span>
                  </div>
                </label>

                {liquidCashKobo !== null && (
                  <div style={{ textAlign: "right", fontSize: 12.5 }}>
                    <span style={{ display: "block", color: "var(--muted)", fontSize: 11 }}>
                      Current Liquid Cash
                    </span>
                    <strong style={{ color: "var(--ink)" }}>
                      {currency} {Math.round(liquidCashKobo / 100).toLocaleString("en-NG")}
                    </strong>
                    {deductFromCashAtHand && totalPurchase.greaterThan(0) && (
                      <span style={{ display: "block", fontSize: 11.5, color: "var(--teal-dark)", marginTop: 2 }}>
                        After batch: {currency}{" "}
                        {Math.round(liquidCashKobo / 100 - totalPurchase.toNumber()).toLocaleString("en-NG")}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
      )}

      {/* TAB 2: SOURCING HISTORY & BATCH LEDGER */}
      {activeTab === "HISTORY" && (
        <div style={{ display: "grid", gap: 18, maxWidth: 1080, margin: "0 auto" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14 }}>
            <article className="panel" style={{ padding: "16px 18px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5, color: "var(--muted)", marginBottom: 6 }}>
                <span>Sourcing runs</span>
                <Truck size={17} style={{ color: "var(--teal)" }} />
              </div>
              <strong style={{ fontSize: 22, display: "block", color: "var(--ink)" }}>{batches.length} batches</strong>
              <p style={{ fontSize: 12, color: "var(--muted)", margin: "4px 0 0" }}>Total stock-in postings</p>
            </article>
            <article className="panel" style={{ padding: "16px 18px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5, color: "var(--muted)", marginBottom: 6 }}>
                <span>Units restocked</span>
                <Package size={17} style={{ color: "var(--teal)" }} />
              </div>
              <strong style={{ fontSize: 22, display: "block", color: "var(--ink)" }}>
                {batchSummary.totalUnits.toLocaleString("en-NG")} units
              </strong>
              <p style={{ fontSize: 12, color: "var(--muted)", margin: "4px 0 0" }}>Across all sourcing runs</p>
            </article>
            <article className="panel" style={{ padding: "16px 18px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5, color: "var(--muted)", marginBottom: 6 }}>
                <span>Logistics spent</span>
                <CalendarDays size={17} style={{ color: "#b45309" }} />
              </div>
              <strong style={{ fontSize: 22, display: "block", color: "var(--ink)" }}>
                {currency} {Math.round(batchSummary.totalLogisticsKobo / 100).toLocaleString("en-NG")}
              </strong>
              <p style={{ fontSize: 12, color: "var(--muted)", margin: "4px 0 0" }}>Allocated into landed costs</p>
            </article>
            <article className="panel" style={{ padding: "16px 18px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5, color: "var(--muted)", marginBottom: 6 }}>
                <span>Total landed investment</span>
                <CheckCircle2 size={17} style={{ color: "var(--teal)" }} />
              </div>
              <strong style={{ fontSize: 22, display: "block", color: "var(--teal-dark)" }}>
                {currency} {Math.round(batchSummary.totalLandedKobo / 100).toLocaleString("en-NG")}
              </strong>
              <p style={{ fontSize: 12, color: "var(--muted)", margin: "4px 0 0" }}>Stock + logistics combined</p>
            </article>
          </div>

          <section className="panel" style={{ padding: "14px 18px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div style={{ position: "relative", flex: "1 1 260px" }}>
              <Search size={15} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--muted)" }} />
              <input
                type="text"
                placeholder="Search by batch code, supplier, date, or product…"
                value={batchSearch}
                onChange={(e) => setBatchSearch(e.target.value)}
                style={{ paddingLeft: 32, width: "100%" }}
              />
            </div>
            <select
              value={batchSort}
              onChange={(e) => setBatchSort(e.target.value as "NEWEST" | "COST_DESC")}
              style={{ width: "auto" }}
            >
              <option value="NEWEST">Sort: Newest first</option>
              <option value="COST_DESC">Sort: Highest cost</option>
            </select>
          </section>

          {loading ? (
            <div className="panel empty-panel compact">
              <LoaderCircle size={20} className="spin" />
              <span>Loading sourcing history…</span>
            </div>
          ) : filteredBatches.length === 0 ? (
            <div className="panel empty-panel" style={{ padding: "40px 20px" }}>
              <Truck size={32} style={{ color: "var(--teal)" }} />
              <strong>{batches.length === 0 ? "No sourcing runs posted yet" : "No matching sourcing batches"}</strong>
              <span>
                {batches.length === 0
                  ? "Record your first market purchase or restock batch to see landed cost history here."
                  : "Try adjusting your search query."}
              </span>
            </div>
          ) : (
            <div style={{ display: "grid", gap: 14 }}>
              {filteredBatches.map((batch) => {
                const batchTotalKobo = (batch.procurement_items || []).reduce(
                  (s, it) => s + Number(it.quantity || 0) * Number(it.final_landed_unit_cost || 0),
                  0
                );
                const batchUnits = (batch.procurement_items || []).reduce((s, it) => s + Number(it.quantity || 0), 0);

                return (
                  <article key={batch.id} className="panel" style={{ padding: 0, overflow: "hidden" }}>
                    <div
                      style={{
                        padding: "14px 18px",
                        background: "#faf9f6",
                        borderBottom: "1px solid var(--line)",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 12,
                        flexWrap: "wrap",
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <strong style={{ fontSize: 15 }}>#{batch.batch_code}</strong>
                          <span style={{ background: "#edf7f4", color: "var(--teal-dark)", fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 999 }}>
                            {batch.purchase_date}
                          </span>
                          <span style={{ background: "#f2f0ea", fontSize: 11, padding: "2px 8px", borderRadius: 4 }}>
                            {batch.allocation_mode === "EQUAL_UNIT" ? "Equal / unit" : "Value-weighted"}
                          </span>
                        </div>
                        <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 4 }}>
                          Supplier: <strong>{batch.supplier_or_market || "Not specified"}</strong> · {batchUnits} units · Logistics:{" "}
                          {currency} {(Number(batch.logistics_cost || 0) / 100).toLocaleString("en-NG")}
                          {batch.receipt_url ? ` · Ref: ${batch.receipt_url}` : ""}
                        </div>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                        <div style={{ textAlign: "right", marginRight: 6 }}>
                          <span style={{ display: "block", fontSize: 11, color: "var(--muted)" }}>Total Landed</span>
                          <strong style={{ fontSize: 16, color: "var(--teal-dark)" }}>
                            {currency} {(batchTotalKobo / 100).toLocaleString("en-NG")}
                          </strong>
                        </div>
                        <button
                          type="button"
                          className="outline-button"
                          style={{ padding: "5px 10px", fontSize: 12 }}
                          onClick={() => {
                            setEditingBatch(batch);
                            setEditBatchDate(batch.purchase_date);
                            setEditBatchSupplier(batch.supplier_or_market || "");
                            setEditBatchReceipt(batch.receipt_url || "");
                          }}
                        >
                          <Edit3 size={13} /> Edit
                        </button>
                        <button
                          type="button"
                          className="outline-button"
                          style={{ padding: "5px 10px", fontSize: 12, color: "var(--danger)", borderColor: "#fecaca" }}
                          onClick={() => {
                            setDeletingBatch(batch);
                            setReverseStockOnDelete(true);
                          }}
                        >
                          <Trash2 size={13} /> Delete
                        </button>
                      </div>
                    </div>

                    <div className="table-wrapper">
                      <table className="app-table">
                        <thead>
                          <tr>
                            <th>Product</th>
                            <th>Qty</th>
                            <th>Raw Unit Cost</th>
                            <th>Logistics / Unit</th>
                            <th>Final Landed / Unit</th>
                            <th style={{ textAlign: "right" }}>Line Total</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(batch.procurement_items || []).map((it) => {
                            const lineKobo = Number(it.quantity || 0) * Number(it.final_landed_unit_cost || 0);
                            return (
                              <tr key={it.id}>
                                <td>
                                  <strong style={{ fontSize: 13 }}>{it.catalog_items?.name || "Item"}</strong>
                                  {it.catalog_items?.sku && (
                                    <span style={{ display: "block", fontSize: 11, color: "var(--muted)" }}>
                                      {it.catalog_items.sku}
                                    </span>
                                  )}
                                </td>
                                <td>{it.quantity}</td>
                                <td>{currency} {(Number(it.raw_unit_cost || 0) / 100).toLocaleString("en-NG")}</td>
                                <td style={{ color: "#b45309" }}>
                                  +{currency} {(Number(it.allocated_logistics_unit || 0) / 100).toLocaleString("en-NG")}
                                </td>
                                <td style={{ color: "var(--teal-dark)", fontWeight: 600 }}>
                                  {currency} {(Number(it.final_landed_unit_cost || 0) / 100).toLocaleString("en-NG")}
                                </td>
                                <td style={{ textAlign: "right", fontWeight: 700 }}>
                                  {currency} {(lineKobo / 100).toLocaleString("en-NG")}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Edit Batch Metadata Modal */}
      {editingBatch && (
        <div className="modal-overlay" onClick={() => setEditingBatch(null)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <div>
                <span className="eyebrow">Sourcing Batch</span>
                <h3>Edit #{editingBatch.batch_code}</h3>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setEditingBatch(null)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleUpdateBatch} style={{ display: "grid", gap: 12 }}>
              <div className="form-group">
                <label>Purchase Date</label>
                <input type="date" value={editBatchDate} onChange={(e) => setEditBatchDate(e.target.value)} required />
              </div>
              <div className="form-group">
                <label>Supplier or Market</label>
                <input
                  type="text"
                  value={editBatchSupplier}
                  onChange={(e) => setEditBatchSupplier(e.target.value)}
                  placeholder="e.g. Balogun Market"
                />
              </div>
              <div className="form-group">
                <label>Invoice / Receipt Reference</label>
                <input
                  type="text"
                  value={editBatchReceipt}
                  onChange={(e) => setEditBatchReceipt(e.target.value)}
                  placeholder="Optional reference"
                />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 6 }}>
                <button type="button" className="outline-button" onClick={() => setEditingBatch(null)}>
                  Cancel
                </button>
                <button type="submit" className="primary-button" disabled={editBatchBusy}>
                  {editBatchBusy ? <LoaderCircle size={15} className="spin" /> : null}
                  {editBatchBusy ? "Saving…" : "Save changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Batch Confirmation Modal */}
      {deletingBatch && (
        <div className="modal-overlay" onClick={() => setDeletingBatch(null)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <div>
                <span className="eyebrow">Remove Sourcing Run</span>
                <h3>Delete #{deletingBatch.batch_code}?</h3>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setDeletingBatch(null)}>
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: 13.5, color: "var(--muted)", marginBottom: 14 }}>
              This will delete the sourcing batch record and void any linked Cashbook deduction for{" "}
              <strong>Stock Purchase ({deletingBatch.batch_code})</strong>.
            </p>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, marginBottom: 18, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={reverseStockOnDelete}
                onChange={(e) => setReverseStockOnDelete(e.target.checked)}
                style={{ width: 16, height: 16 }}
              />
              Also subtract the batch quantities from current Inventory Stock on Hand
            </label>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="outline-button" onClick={() => setDeletingBatch(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="primary-button"
                style={{ background: "var(--danger)" }}
                disabled={deleteBatchBusy}
                onClick={() => void handleDeleteBatch()}
              >
                {deleteBatchBusy ? <LoaderCircle size={15} className="spin" /> : <Trash2 size={15} />}
                {deleteBatchBusy ? "Deleting…" : "Delete batch"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
