"use client";

import { Decimal } from "decimal.js";
import {
  ArrowLeft,
  CheckCircle2,
  CircleHelp,
  LoaderCircle,
  Plus,
  Save,
  Trash2,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";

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
  rawUnitCost: string; // in kobo
}

const ngn = (val: Decimal | number | string) =>
  `NGN ${new Decimal(val).toDecimalPlaces(0).toNumber().toLocaleString("en-NG")}`;

function generateBatchCode() {
  return `BATCH-${Date.now().toString().slice(-6)}`;
}

export default function ProcurementPage() {
  const [workspaceId] = useState(() =>
    typeof window === "undefined" ? "" : localStorage.getItem("ria-ledger-active-workspace") ?? ""
  );

  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState("");

  // Run form
  const [batchCode, setBatchCode] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [supplier, setSupplier] = useState("");
  const [receipt, setReceipt] = useState("");
  const [logistics, setLogistics] = useState("0");
  const [mode, setMode] = useState<AllocationMode>("EQUAL_UNIT");
  const [lines, setLines] = useState<ProcLine[]>([{ itemId: "", quantity: "1", rawUnitCost: "0" }]);

  const loadCatalog = useCallback(async () => {
    if (!workspaceId) return;
    const client = getSupabaseBrowserClient();
    if (!client) return;
    const { data } = await client
      .from("catalog_items")
      .select("id, sku, name, category, stock_on_hand, weighted_avg_cost")
      .eq("workspace_id", workspaceId)
      .eq("is_active", true)
      .order("name");
    if (data) {
      setCatalog(data as CatalogItem[]);
      if ((data as CatalogItem[]).length > 0) {
        setLines([{ itemId: (data as CatalogItem[])[0].id, quantity: "1", rawUnitCost: "0" }]);
      }
    }
    setLoading(false);
  }, [workspaceId]);

  useEffect(() => {
    setBatchCode(`BATCH-${Date.now().toString().slice(-6)}`);
    setPurchaseDate(new Date().toISOString().slice(0, 10));
    void loadCatalog();
  }, [loadCatalog]);

  // Computed allocation
  const allocation = useMemo(() => {
    const fee = new Decimal(logistics || 0);
    const totalUnits = lines.reduce((s, l) => s.plus(new Decimal(l.quantity || 0)), new Decimal(0));
    const totalValue = lines.reduce(
      (s, l) => s.plus(new Decimal(l.quantity || 0).times(new Decimal(l.rawUnitCost || 0))),
      new Decimal(0)
    );
    return lines.map((line) => {
      const qty = new Decimal(line.quantity || 0);
      const raw = new Decimal(line.rawUnitCost || 0);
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
  }, [lines, logistics, mode]);

  const totalPurchase = allocation.reduce((s, l) => s.plus(l.lineTotal), new Decimal(0));

  function addLine() {
    setLines((prev) => [...prev, { itemId: catalog[0]?.id ?? "", quantity: "1", rawUnitCost: "0" }]);
  }

  function removeLine(idx: number) {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  }

  function updateLine(idx: number, patch: Partial<ProcLine>) {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  }

  async function handleSave() {
    if (!workspaceId) { setError("No active workspace."); return; }
    if (lines.length === 0 || !lines[0].itemId) { setError("Add at least one product."); return; }
    setError("");
    setIsSaving(true);
    const client = getSupabaseBrowserClient();
    if (!client) { setError("Supabase not configured."); setIsSaving(false); return; }

    // 1. Create procurement batch
    const { data: batch, error: batchError } = await client
      .from("procurement_batches")
      .insert({
        workspace_id: workspaceId,
        batch_code: batchCode,
        purchase_date: purchaseDate,
        supplier_or_market: supplier.trim() || null,
        logistics_cost: Number(logistics || 0),
        allocation_mode: mode,
        receipt_url: receipt.trim() || null,
      })
      .select("id")
      .single();

    if (batchError || !batch) {
      setError(batchError?.message ?? "Failed to create batch.");
      setIsSaving(false);
      return;
    }

    // 2. Insert procurement items
    const procItems = allocation.map((l) => ({
      batch_id: batch.id,
      item_id: l.itemId,
      quantity: l.qty.toNumber(),
      raw_unit_cost: l.raw.toDecimalPlaces(0).toNumber(),
      allocated_logistics_unit: l.allocated.toDecimalPlaces(0).toNumber(),
      final_landed_unit_cost: l.landed.toDecimalPlaces(0).toNumber(),
    }));

    const { error: itemsError } = await client.from("procurement_items").insert(procItems);
    if (itemsError) { setError(itemsError.message); setIsSaving(false); return; }

    // 3. Update WAC and stock_on_hand for each catalog item
    for (const l of allocation) {
      const catalogItem = catalog.find((c) => c.id === l.itemId);
      if (!catalogItem) continue;

      const existingQty = new Decimal(catalogItem.stock_on_hand);
      const existingWac = new Decimal(catalogItem.weighted_avg_cost);
      const newQty = l.qty;
      const newLanded = l.landed;
      const totalQty = existingQty.plus(newQty);

      const newWac = totalQty.isZero()
        ? new Decimal(0)
        : existingQty.times(existingWac).plus(newQty.times(newLanded)).div(totalQty);

      await client
        .from("catalog_items")
        .update({
          stock_on_hand: totalQty.toNumber(),
          weighted_avg_cost: newWac.toDecimalPlaces(0).toNumber(),
        })
        .eq("id", l.itemId);
    }

    setSaved(batchCode);
    setIsSaving(false);
  }

  if (saved) {
    return (
      <main className="workspace-created-page">
        <section className="workspace-created-card">
          <CheckCircle2 size={32} />
          <span className="section-kicker">Sourcing run saved</span>
          <h1>Batch {saved} posted</h1>
          <p>Stock levels and weighted average costs have been updated in your inventory.</p>
          <div className="workspace-created-actions">
            <Link className="primary-button" href="/procurement" onClick={() => setSaved(null)}>
              Record another batch
            </Link>
            <Link className="outline-button" href="/inventory">
              View inventory
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="procurement-page">
      <header className="procurement-header">
        <Link className="back-link" href={workspaceId ? `/dashboard/${workspaceId}/overview` : "/"}>
          <ArrowLeft size={16} /> Back to overview
        </Link>
        <button className="primary-button" type="button" disabled={isSaving} onClick={handleSave}>
          {isSaving ? <LoaderCircle className="spin" size={16} /> : <Save size={16} />}
          {isSaving ? "Saving…" : "Save sourcing run"}
        </button>
      </header>

      <section className="procurement-content">
        <div className="procurement-title">
          <div>
            <span className="section-kicker">Stock in</span>
            <h1>New sourcing run</h1>
            <p>Capture the full landed cost before stock enters your inventory valuation.</p>
          </div>
          <div className="batch-badge">
            <Truck size={18} />
            <span>Batch code<strong>{batchCode}</strong></span>
          </div>
        </div>

        <section className="procurement-form">
          <div className="form-heading"><h2>Run details</h2><span>Step 1 of 2</span></div>
          <div className="form-grid">
            <label>
              Purchase date
              <input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} required />
            </label>
            <label>
              Supplier or market
              <input value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="e.g. Lagos Island Market" />
            </label>
            <label>
              Receipt or reference
              <input value={receipt} onChange={(e) => setReceipt(e.target.value)} placeholder="Optional receipt number or URL" />
            </label>
          </div>
        </section>

        <section className="procurement-form">
          <div className="form-heading">
            <div>
              <h2>Logistics allocation</h2>
              <p>Transport, shipping, clearing, and other sourcing costs are spread across the batch.</p>
            </div>
            <CircleHelp size={17} />
          </div>
          <div className="allocation-grid">
            <label>
              Total logistics cost (Kobo)
              <input
                value={logistics}
                onChange={(e) => setLogistics(e.target.value.replace(/[^0-9]/g, ""))}
                inputMode="numeric"
              />
              <small>{ngn(logistics || 0)}</small>
            </label>
            <div>
              <span className="field-label">Allocation method</span>
              <div className="allocation-options">
                <button
                  className={mode === "EQUAL_UNIT" ? "allocation-option selected" : "allocation-option"}
                  onClick={() => setMode("EQUAL_UNIT")}
                  type="button"
                >
                  <strong>Equal per unit</strong>
                  <span>Best when products share similar value</span>
                </button>
                <button
                  className={mode === "VALUE_WEIGHTED" ? "allocation-option selected" : "allocation-option"}
                  onClick={() => setMode("VALUE_WEIGHTED")}
                  type="button"
                >
                  <strong>Value-weighted</strong>
                  <span>Best when item values vary significantly</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="procurement-form">
          <div className="form-heading">
            <div>
              <h2>Products in this run</h2>
              <p>Preview each item&apos;s new landed unit cost before posting stock.</p>
            </div>
            <button className="text-button" type="button" onClick={addLine}>
              <Plus size={15} /> Add product
            </button>
          </div>

          {loading ? (
            <div className="empty-panel compact">
              <LoaderCircle size={20} className="spin" />
              <strong>Loading catalog…</strong>
            </div>
          ) : catalog.length === 0 ? (
            <div className="empty-panel compact">
              <Truck size={20} />
              <strong>No catalog items yet</strong>
              <span>Add products to your inventory catalog first.</span>
            </div>
          ) : (
            <>
              {lines.map((line, idx) => {
                const alloc = allocation[idx];
                return (
                  <div className="proc-line-row" key={idx} style={{ display: "flex", gap: 12, alignItems: "end", marginBottom: 16, flexWrap: "wrap" }}>
                    <label style={{ flex: "2 1 180px" }}>
                      Product
                      <select value={line.itemId} onChange={(e) => updateLine(idx, { itemId: e.target.value })}>
                        {catalog.map((c) => (
                          <option key={c.id} value={c.id}>{c.name} ({c.sku})</option>
                        ))}
                      </select>
                    </label>
                    <label style={{ flex: "1 1 80px" }}>
                      Quantity
                      <input
                        value={line.quantity}
                        onChange={(e) => updateLine(idx, { quantity: e.target.value.replace(/[^0-9.]/g, "") })}
                        inputMode="decimal"
                        min="0"
                      />
                    </label>
                    <label style={{ flex: "1 1 120px" }}>
                      Raw unit cost (kobo)
                      <input
                        value={line.rawUnitCost}
                        onChange={(e) => updateLine(idx, { rawUnitCost: e.target.value.replace(/[^0-9]/g, "") })}
                        inputMode="numeric"
                      />
                    </label>
                    {alloc && (
                      <div style={{ flex: "1 1 140px", fontSize: 11, color: "var(--muted)" }}>
                        <div>+ logistics: <strong>{ngn(alloc.allocated)}</strong></div>
                        <div>Landed: <strong style={{ color: "var(--ink)" }}>{ngn(alloc.landed)}</strong></div>
                      </div>
                    )}
                    {lines.length > 1 && (
                      <button className="icon-button" type="button" aria-label="Remove" onClick={() => removeLine(idx)}>
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                );
              })}
            </>
          )}

          <div className="procurement-total">
            <span>Total stock investment<strong>{ngn(totalPurchase)}</strong></span>
            <span>Logistics allocated<strong>{ngn(logistics || 0)}</strong></span>
          </div>
        </section>

        {error && <p className="login-error" role="alert" style={{ maxWidth: 700 }}>{error}</p>}
      </section>
    </main>
  );
}
