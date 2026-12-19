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

export default function ProcurementPage() {
  const { workspaceId, currency } = useWorkspace();

  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [savedBatchCode, setSavedBatchCode] = useState<string | null>(null);
  const [error, setError] = useState("");

  // Run form
  const [batchCode, setBatchCode] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [supplier, setSupplier] = useState("");
  const [receipt, setReceipt] = useState("");
  const [logisticsNaira, setLogisticsNaira] = useState("0");
  const [mode, setMode] = useState<AllocationMode>("EQUAL_UNIT");
  const [deductFromCashAtHand, setDeductFromCashAtHand] = useState(true);
  const [cashPaymentMethod, setCashPaymentMethod] = useState<"CASH" | "TRANSFER" | "POS">("CASH");
  const [lines, setLines] = useState<ProcLine[]>([{ itemId: "", quantity: "1", rawUnitCostNaira: "0" }]);

  useEffect(() => {
    setBatchCode(`BATCH-${Date.now().toString().slice(-6)}`);
    setPurchaseDate(new Date().toISOString().slice(0, 10));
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
    const { data } = await client
      .from("catalog_items")
      .select("id, sku, name, category, stock_on_hand, weighted_avg_cost")
      .eq("workspace_id", workspaceId)
      .eq("is_active", true)
      .order("name");

    const prods = (data ?? []) as CatalogItem[];
    setCatalog(prods);
    if (prods.length > 0) {
      setLines((prev) => (prev[0]?.itemId ? prev : [{ itemId: prods[0].id, quantity: "1", rawUnitCostNaira: "0" }]));
    }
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

    // 4. Optional Cash-at-Hand deduction (when reinvesting business cash)
    const totalBatchKobo = Math.round(totalPurchase.toNumber() * 100);
    if (deductFromCashAtHand && totalBatchKobo > 0) {
      const { error: cashError } = await client.from("cashbook_entries").insert({
        workspace_id: workspaceId,
        entry_date: purchaseDate || new Date().toISOString().slice(0, 10),
        entry_type: "OWNER_DRAWING",
        category: `Stock Purchase (${batchCode})`,
        amount: totalBatchKobo,
        payment_method: cashPaymentMethod,
        notes: supplier.trim()
          ? `Sourcing run from ${supplier.trim()} (deducted from cash at hand)`
          : `Sourcing run ${batchCode} (deducted from cash at hand)`,
      });
      if (cashError) {
        setError(`Stock updated, but failed to record cashbook deduction: ${cashError.message}`);
        setIsSaving(false);
        return;
      }
    }

    setSavedBatchCode(batchCode);
    setIsSaving(false);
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

          <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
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
      pageKicker="Landed Cost Allocation"
      actions={
        <button
          className="primary-button"
          type="button"
          disabled={isSaving || loading || catalog.length === 0}
          onClick={handleSave}
        >
          {isSaving ? <LoaderCircle className="spin" size={16} /> : <Save size={16} />}
          {isSaving ? "Saving run…" : "Post sourcing run"}
        </button>
      }
    >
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

              {/* Cash-at-Hand Funding Source Toggle */}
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
                      Deduct this purchase from Cash at Hand
                    </strong>
                    <span style={{ display: "block", fontSize: 12, color: "var(--muted)", marginTop: 2 }}>
                      {deductFromCashAtHand
                        ? "Reinvesting store cash: this batch total will be deducted from your Cash at Hand in the Cashbook (without inflating OPEX)."
                        : "External / fresh money: inventory & WAC will update, and your Cash at Hand balance will stay untouched."}
                    </span>
                  </div>
                </label>

                {deductFromCashAtHand && (
                  <div style={{ minWidth: 150 }}>
                    <label style={{ display: "block", fontSize: 11, color: "var(--muted)", marginBottom: 4 }}>
                      Paid via
                    </label>
                    <select
                      value={cashPaymentMethod}
                      onChange={(e) => setCashPaymentMethod(e.target.value as "CASH" | "TRANSFER" | "POS")}
                      style={{ padding: "6px 10px", fontSize: 13 }}
                    >
                      <option value="CASH">Cash at Hand</option>
                      <option value="TRANSFER">Bank Transfer</option>
                      <option value="POS">POS / Card</option>
                    </select>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
