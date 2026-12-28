"use client";

import {
  AlertTriangle,
  ArrowDownToLine,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Edit3,
  FileSpreadsheet,
  Flame,
  LoaderCircle,
  MessageCircle,
  Package,
  Plus,
  Printer,
  ReceiptText,
  Search,
  Sparkles,
  Tag,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { AppShell } from "../../components/AppShell";
import { DeleteOrderModal, EditOrderModal } from "../../components/OrderModals";
import StandardReceipt from "../../components/StandardReceipt";
import {
  ALL_DEFAULT_SUBCATEGORIES,
  INDUSTRY_CATEGORIES,
  Subcategory,
  generateSmartSku,
  getCategoryPrefix,
  getWorkspaceCustomCategories,
  saveWorkspaceCustomCategory,
} from "../../lib/categories";
import {
  ReceiptPayload,
  buildWhatsAppDebtReminderText,
  buildWhatsAppReceiptText,
  downloadReceiptPdf,
  openWhatsAppWithText,
  printReceipt,
} from "../../lib/receipts";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";
import { useWorkspace } from "../../lib/workspace-context";

interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  stock_on_hand: number;
  weighted_avg_cost: number; // in Kobo
  selling_price: number; // in Kobo
  reorder_level: number;
}

interface Customer {
  id: string;
  full_name: string;
  phone: string | null;
  handle_or_email?: string | null;
}

interface OrderLineRecord {
  id: string;
  item_id: string;
  quantity: number;
  unit_list_price: number; // Kobo
  unit_discount: number; // Kobo (total discount on line or per-unit: note how saved)
  unit_sold_price: number; // Kobo
  unit_cogs_snapshot: number; // Kobo
  catalog_items:
    | { id: string; name: string; sku: string; category: string }
    | { id: string; name: string; sku: string; category: string }[]
    | null;
}

interface SalesOrderRecord {
  id: string;
  order_code: string;
  customer_id: string | null;
  sale_date: string;
  sales_channel: string;
  gross_total: number; // Kobo
  discount_total: number; // Kobo
  net_total: number; // Kobo
  payment_status: PaymentStatus;
  amount_paid: number; // Kobo
  notes: string | null;
  created_at: string;
  customers: Customer | Customer[] | null;
  sales_order_items: OrderLineRecord[];
}

interface SaleLineItem {
  productId: string;
  quantity: number;
  unitPriceNaira: number;
  unitCostNaira: number;
  discountNaira: number; // Total discount on this line in Naira
}

type PaymentStatus = "PAID" | "PARTIAL" | "UNPAID";
type SalesChannel = "WHATSAPP" | "INSTAGRAM" | "IN_STORE" | "REFERRAL" | "WEBSITE" | "OTHER";
type SalesTab = "record" | "ledger" | "debts" | "velocity";

function unwrap<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

function formatMoneyKobo(kobo: number, currency = "NGN") {
  return `${currency} ${(kobo / 100).toLocaleString("en-NG", { minimumFractionDigits: 0 })}`;
}

function getTodayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getDaysAgoIsoDate(days: number) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function SalesPage() {
  const { workspace, workspaceId, currency } = useWorkspace();

  const [activeTab, setActiveTab] = useState<SalesTab>("record");
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<SalesOrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [savedReceipt, setSavedReceipt] = useState<(ReceiptPayload & { netProfitNaira: number; marginPercent: string }) | null>(null);
  const [quotePayload, setQuotePayload] = useState<ReceiptPayload | null>(null);
  const [copiedReceipt, setCopiedReceipt] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Order Details Form State
  const [todayIso, setTodayIso] = useState("");
  const [nowMs, setNowMs] = useState(0);
  const [orderCode, setOrderCode] = useState("");
  const [saleDate, setSaleDate] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [channel, setChannel] = useState<SalesChannel>("IN_STORE");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>("PAID");
  const [paymentMethod, setPaymentMethod] = useState("BANK_TRANSFER");
  const [amountPaidNaira, setAmountPaidNaira] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [lines, setLines] = useState<SaleLineItem[]>([]);

  // Custom Categories State
  const [customCategories, setCustomCategories] = useState<Subcategory[]>([]);
  const [showCustomCatInput, setShowCustomCatInput] = useState(false);
  const [customCatName, setCustomCatName] = useState("");
  const [customCatPrefix, setCustomCatPrefix] = useState("");

  // On-the-fly "Add New Product" Modal
  const [showQuickAddProduct, setShowQuickAddProduct] = useState(false);
  const [newProdName, setNewProdName] = useState("");
  const [newProdCategory, setNewProdCategory] = useState("Wristwatches");
  const [newProdCostNaira, setNewProdCostNaira] = useState("");
  const [newProdSellNaira, setNewProdSellNaira] = useState("");
  const [newProdQty, setNewProdQty] = useState("1");
  const [isQuickAdding, setIsQuickAdding] = useState(false);

  // On-the-fly "Add New Customer" Modal
  const [showQuickAddCustomer, setShowQuickAddCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState("");
  const [newCustPhone, setNewCustPhone] = useState("");
  const [newCustHandle, setNewCustHandle] = useState("");
  const [isAddingCust, setIsAddingCust] = useState(false);

  // Receipt Modal, Edit Modal & Delete Modal for Historical Orders
  const [receiptOrder, setReceiptOrder] = useState<SalesOrderRecord | null>(null);
  const [orderToEdit, setOrderToEdit] = useState<SalesOrderRecord | null>(null);
  const [orderToDelete, setOrderToDelete] = useState<SalesOrderRecord | null>(null);

  // Collect Balance Payment Modal (Feature 2)
  const [collectTarget, setCollectTarget] = useState<SalesOrderRecord | null>(null);
  const [collectAmountNaira, setCollectAmountNaira] = useState("");
  const [collectDate, setCollectDate] = useState("");
  const [collectMethod, setCollectMethod] = useState("BANK_TRANSFER");
  const [isCollecting, setIsCollecting] = useState(false);

  // Ledger Filter & Sort State
  const [ledgerSearch, setLedgerSearch] = useState("");
  const [ledgerFrom, setLedgerFrom] = useState("");
  const [ledgerTo, setLedgerTo] = useState("");
  const [ledgerCustomer, setLedgerCustomer] = useState("ALL");
  const [ledgerProduct, setLedgerProduct] = useState("ALL");
  const [ledgerCategory, setLedgerCategory] = useState("ALL");
  const [ledgerStatus, setLedgerStatus] = useState("ALL");
  const [ledgerChannel, setLedgerChannel] = useState("ALL");
  const [ledgerSort, setLedgerSort] = useState<"DATE_DESC" | "DATE_ASC" | "REV_DESC" | "PROFIT_DESC" | "UNITS_DESC">("DATE_DESC");

  // Velocity (Fast-Moving Products) State
  const [velSearch, setVelSearch] = useState("");
  const [velCategory, setVelCategory] = useState("ALL");
  const [velWindow, setVelWindow] = useState<"7D" | "30D" | "90D" | "ALL" | "CUSTOM">("ALL");
  const [velFrom, setVelFrom] = useState("");
  const [velTo, setVelTo] = useState("");
  const [velIncludeUnsold, setVelIncludeUnsold] = useState(true);
  const [velSort, setVelSort] = useState<"UNITS_DESC" | "PROFIT_DESC" | "REV_DESC" | "ORDERS_DESC" | "UNITS_ASC" | "STOCK_ASC">("UNITS_DESC");

  // Read URL params and initialize client dates on mount
  useEffect(() => {
    const today = getTodayIsoDate();
    setTodayIso(today);
    setNowMs(Date.now());
    setSaleDate(today);
    setCollectDate(today);
    setVelFrom(getDaysAgoIsoDate(30));
    setVelTo(today);
    setOrderCode(`ORD-${Date.now().toString().slice(-5)}`);
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const t = params.get("tab");
      if (t === "record" || t === "ledger" || t === "debts" || t === "velocity") {
        setActiveTab(t);
      }
      const cid = params.get("customerId");
      if (cid) {
        setCustomerId(cid);
      }
    }
  }, []);

  useEffect(() => {
    if (workspaceId) {
      setCustomCategories(getWorkspaceCustomCategories(workspaceId));
    }
  }, [workspaceId]);

  const loadData = useCallback(async () => {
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

    const [{ data: inv }, { data: cust }, { data: ordData, error: ordErr }] = await Promise.all([
      client
        .from("catalog_items")
        .select("id, sku, name, category, stock_on_hand, weighted_avg_cost, selling_price, reorder_level")
        .eq("workspace_id", workspaceId)
        .eq("is_active", true)
        .order("name"),
      client
        .from("customers")
        .select("id, full_name, phone, handle_or_email")
        .eq("workspace_id", workspaceId)
        .order("full_name"),
      client
        .from("sales_orders")
        .select(`
          id, order_code, customer_id, sale_date, sales_channel,
          gross_total, discount_total, net_total, payment_status, amount_paid, notes, created_at,
          customers ( id, full_name, phone, handle_or_email ),
          sales_order_items (
            id, item_id, quantity, unit_list_price, unit_discount, unit_sold_price, unit_cogs_snapshot,
            catalog_items ( id, name, sku, category )
          )
        `)
        .eq("workspace_id", workspaceId)
        .eq("is_voided", false)
        .order("sale_date", { ascending: false })
        .order("created_at", { ascending: false }),
    ]);

    if (ordErr) {
      setError(ordErr.message);
    }

    const prods = (inv ?? []) as Product[];
    setProducts(prods);
    if (cust) setCustomers(cust as Customer[]);
    if (ordData) setOrders(ordData as unknown as SalesOrderRecord[]);

    setLines((prev) => {
      if (prev.length === 0 && prods.length > 0) {
        const first = prods[0];
        return [
          {
            productId: first.id,
            quantity: 1,
            unitPriceNaira: first.selling_price / 100,
            unitCostNaira: first.weighted_avg_cost / 100,
            discountNaira: 0,
          },
        ];
      }
      return prev;
    });

    setLoading(false);
  }, [workspaceId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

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
    setNewProdCategory(saved.name);
    setCustomCatName("");
    setCustomCatPrefix("");
    setShowCustomCatInput(false);
  }

  // ── POS Line Helpers ──────────────────────────────────────────────────────
  function addLine() {
    if (products.length === 0) return;
    const prod = products[0];
    setLines((prev) => [
      ...prev,
      {
        productId: prod.id,
        quantity: 1,
        unitPriceNaira: prod.selling_price / 100,
        unitCostNaira: prod.weighted_avg_cost / 100,
        discountNaira: 0,
      },
    ]);
  }

  function removeLine(index: number) {
    setLines((prev) => prev.filter((_, i) => i !== index));
  }

  function handleProductChange(index: number, newProductId: string) {
    const prod = products.find((p) => p.id === newProductId);
    if (!prod) return;
    setLines((prev) =>
      prev.map((line, i) =>
        i === index
          ? {
              ...line,
              productId: newProductId,
              unitPriceNaira: prod.selling_price / 100,
              unitCostNaira: prod.weighted_avg_cost / 100,
            }
          : line
      )
    );
  }

  function updateLine(index: number, patch: Partial<SaleLineItem>) {
    setLines((prev) => prev.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  }

  // ── Live Profit & Totals Calculation ──────────────────────────────────────
  const totals = useMemo(() => {
    let grossTotal = 0;
    let discountTotal = 0;
    let cogsTotal = 0;

    for (const line of lines) {
      const lineGross = line.quantity * line.unitPriceNaira;
      const lineCogs = line.quantity * line.unitCostNaira;
      grossTotal += lineGross;
      discountTotal += line.discountNaira || 0;
      cogsTotal += lineCogs;
    }

    const netRevenue = Math.max(0, grossTotal - discountTotal);
    const netProfit = netRevenue - cogsTotal;
    const marginPercent = netRevenue > 0 ? ((netProfit / netRevenue) * 100).toFixed(1) : "0";

    return {
      grossTotal,
      discountTotal,
      netRevenue,
      cogsTotal,
      netProfit,
      marginPercent,
    };
  }, [lines]);

  // ── On-the-fly Customer Creation ──────────────────────────────────────────
  async function handleQuickAddCustomer(e: React.FormEvent) {
    e.preventDefault();
    if (!workspaceId || !newCustName.trim()) return;

    setIsAddingCust(true);
    setError("");
    const client = getSupabaseBrowserClient();
    if (!client) {
      setIsAddingCust(false);
      return;
    }

    const { data, error: custErr } = await client
      .from("customers")
      .insert({
        workspace_id: workspaceId,
        full_name: newCustName.trim(),
        phone: newCustPhone.trim() || null,
        handle_or_email: newCustHandle.trim() || null,
      })
      .select("id, full_name, phone, handle_or_email")
      .single();

    if (custErr || !data) {
      setError(custErr?.message || "Failed to create customer.");
      setIsAddingCust(false);
      return;
    }

    const created = data as Customer;
    setCustomers((prev) => [created, ...prev]);
    setCustomerId(created.id);
    setNewCustName("");
    setNewCustPhone("");
    setNewCustHandle("");
    setShowQuickAddCustomer(false);
    setIsAddingCust(false);
  }

  // ── On-the-fly Product Creation ──────────────────────────────────────────
  async function handleQuickAddProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!workspaceId || !newProdName.trim()) return;

    setIsQuickAdding(true);
    setError("");

    const client = getSupabaseBrowserClient();
    if (!client) {
      setIsQuickAdding(false);
      return;
    }

    const costKobo = Math.round(Number(newProdCostNaira || 0) * 100);
    const sellKobo = Math.round(Number(newProdSellNaira || 0) * 100);
    const initialQty = Math.max(1, Number(newProdQty || 1));
    const generatedSku = generateSmartSku(newProdCategory, products.map((p) => p.sku), newProdName);

    const { data: item, error: itemErr } = await client
      .from("catalog_items")
      .insert({
        workspace_id: workspaceId,
        sku: generatedSku,
        name: newProdName.trim(),
        category: newProdCategory.trim() || "General Merchandise",
        stock_on_hand: initialQty,
        weighted_avg_cost: costKobo,
        selling_price: sellKobo,
        reorder_level: 2,
      })
      .select("id, sku, name, category, stock_on_hand, weighted_avg_cost, selling_price, reorder_level")
      .single();

    if (itemErr || !item) {
      setError(itemErr?.message || "Failed to add product.");
      setIsQuickAdding(false);
      return;
    }

    const newProd = item as Product;
    setProducts((prev) => [newProd, ...prev]);
    setLines((prev) => [
      ...prev,
      {
        productId: newProd.id,
        quantity: 1,
        unitPriceNaira: newProd.selling_price / 100,
        unitCostNaira: newProd.weighted_avg_cost / 100,
        discountNaira: 0,
      },
    ]);

    setNewProdName("");
    setNewProdCostNaira("");
    setNewProdSellNaira("");
    setNewProdQty("1");
    setShowQuickAddProduct(false);
    setIsQuickAdding(false);
  }

  // ── Complete Sale Execution ──────────────────────────────────────────────
  async function handleCompleteSale() {
    if (!workspaceId) {
      setError("No active workspace found.");
      return;
    }
    if (lines.length === 0 || !lines[0].productId) {
      setError("Please add at least one product to the sale.");
      return;
    }

    const chosenDate = saleDate || getTodayIsoDate();
    setError("");
    setIsSaving(true);
    const client = getSupabaseBrowserClient();
    if (!client) {
      setError("Supabase is not configured.");
      setIsSaving(false);
      return;
    }

    const grossKobo = Math.max(0, Math.round(totals.grossTotal * 100));
    const discountKobo = Math.min(grossKobo, Math.max(0, Math.round(totals.discountTotal * 100)));
    const netKobo = Math.max(0, grossKobo - discountKobo);
    const paidKobo =
      paymentStatus === "PAID"
        ? netKobo
        : paymentStatus === "UNPAID"
          ? 0
          : Math.min(netKobo, Math.max(0, Math.round(Number(amountPaidNaira || 0) * 100)));

    // 1. Insert Sales Order with chosen sale_date
    const { data: order, error: orderError } = await client
      .from("sales_orders")
      .insert({
        workspace_id: workspaceId,
        order_code: orderCode,
        customer_id: customerId || null,
        sale_date: `${chosenDate}T12:00:00.000Z`,
        sales_channel: channel,
        gross_total: grossKobo,
        discount_total: discountKobo,
        net_total: netKobo,
        payment_status: paymentStatus,
        amount_paid: paidKobo,
        notes: orderNotes.trim() || null,
      })
      .select("id")
      .single();

    if (orderError || !order) {
      setError(orderError?.message || "Failed to create order.");
      setIsSaving(false);
      return;
    }

    // 2. Insert Sales Order Items
    const orderItems = lines.map((line) => {
      const listPriceKobo = Math.round(line.unitPriceNaira * 100);
      const lineDiscountKobo = Math.round((line.discountNaira || 0) * 100);
      const perUnitDiscountKobo = line.quantity > 0 ? Math.round(lineDiscountKobo / line.quantity) : 0;
      const soldPriceKobo = Math.max(0, listPriceKobo - perUnitDiscountKobo);
      const cogsKobo = Math.round(line.unitCostNaira * 100);

      return {
        order_id: order.id,
        item_id: line.productId,
        quantity: line.quantity,
        unit_list_price: listPriceKobo,
        unit_discount: lineDiscountKobo,
        unit_sold_price: soldPriceKobo,
        unit_cogs_snapshot: cogsKobo,
      };
    });

    const { error: itemsError } = await client.from("sales_order_items").insert(orderItems);
    if (itemsError) {
      setError(itemsError.message);
      setIsSaving(false);
      return;
    }

    // 3. Decrement stock for each product in catalog
    for (const line of lines) {
      const product = products.find((p) => p.id === line.productId);
      if (product) {
        const remaining = Math.max(0, Number(product.stock_on_hand) - line.quantity);
        await client
          .from("catalog_items")
          .update({ stock_on_hand: remaining })
          .eq("id", line.productId);
      }
    }

    // 4. Record cash inflow on the actual sale date if money collected
    if (paidKobo > 0) {
      await client.from("cashbook_entries").insert({
        workspace_id: workspaceId,
        entry_date: chosenDate,
        entry_type: "OTHER_INCOME",
        category: `Sale Collection (${orderCode})`,
        amount: paidKobo,
        payment_method: paymentMethod,
        notes: `Auto-recorded from Order ${orderCode}`,
      });
    }

    const selectedCustomer = customers.find((c) => c.id === customerId) || null;
    const receiptItems = lines.map((l) => {
      const p = products.find((prod) => prod.id === l.productId);
      return {
        name: p?.name || "Item",
        sku: p?.sku,
        quantity: l.quantity,
        unitPriceNaira: l.unitPriceNaira,
        discountNaira: l.discountNaira || 0,
      };
    });

    setSavedReceipt({
      businessName: workspace?.business_name || "RIA Ledger",
      orderCode,
      saleDate: chosenDate,
      currency,
      customerName: selectedCustomer?.full_name || null,
      customerPhone: selectedCustomer?.phone || null,
      channel,
      paymentStatus,
      paymentMethod,
      grossTotalNaira: totals.grossTotal,
      discountTotalNaira: totals.discountTotal,
      netTotalNaira: totals.netRevenue,
      amountPaidNaira: paidKobo / 100,
      items: receiptItems,
      notes: orderNotes.trim() || null,
      netProfitNaira: totals.netProfit,
      marginPercent: totals.marginPercent,
    });

    setOrderNotes("");
    setAmountPaidNaira("");
    setIsSaving(false);
    await loadData();
  }

  // ── Helper: Build ReceiptPayload from any SalesOrderRecord ──────────────
  function toReceiptPayload(order: SalesOrderRecord): ReceiptPayload {
    const cust = unwrap(order.customers);
    return {
      businessName: workspace?.business_name || "RIA Ledger",
      orderCode: order.order_code,
      saleDate: order.sale_date.slice(0, 10),
      currency,
      customerName: cust?.full_name || null,
      customerPhone: cust?.phone || null,
      channel: order.sales_channel,
      paymentStatus: order.payment_status,
      grossTotalNaira: order.gross_total / 100,
      discountTotalNaira: order.discount_total / 100,
      netTotalNaira: order.net_total / 100,
      amountPaidNaira: order.amount_paid / 100,
      notes: order.notes,
      items: (order.sales_order_items || []).map((line) => {
        const catItem = unwrap(line.catalog_items);
        return {
          name: catItem?.name || "Product",
          sku: catItem?.sku,
          quantity: Number(line.quantity),
          unitPriceNaira: line.unit_list_price / 100,
          discountNaira: line.unit_discount / 100,
        };
      }),
    };
  }

  // ── Collect Balance Payment (Feature 2) ─────────────────────────────────
  function openCollectModal(order: SalesOrderRecord) {
    const balanceNaira = Math.max(0, (order.net_total - order.amount_paid) / 100);
    setCollectTarget(order);
    setCollectAmountNaira(balanceNaira.toString());
    setCollectDate(getTodayIsoDate());
    setCollectMethod("BANK_TRANSFER");
  }

  async function handleConfirmCollect(e: React.FormEvent) {
    e.preventDefault();
    if (!collectTarget || !workspaceId) return;

    const addNaira = Math.max(0, Number(collectAmountNaira || 0));
    if (addNaira <= 0) return;

    const addKobo = Math.round(addNaira * 100);
    const newPaidKobo = Math.min(collectTarget.net_total, collectTarget.amount_paid + addKobo);
    const newStatus: PaymentStatus = newPaidKobo >= collectTarget.net_total ? "PAID" : "PARTIAL";

    setIsCollecting(true);
    setError("");
    const client = getSupabaseBrowserClient();
    if (!client) {
      setIsCollecting(false);
      return;
    }

    const { error: updErr } = await client
      .from("sales_orders")
      .update({
        amount_paid: newPaidKobo,
        payment_status: newStatus,
      })
      .eq("id", collectTarget.id);

    if (updErr) {
      setError(updErr.message);
      setIsCollecting(false);
      return;
    }

    await client.from("cashbook_entries").insert({
      workspace_id: workspaceId,
      entry_date: collectDate || getTodayIsoDate(),
      entry_type: "OTHER_INCOME",
      category: `Debt Collection (${collectTarget.order_code})`,
      amount: addKobo,
      payment_method: collectMethod,
      notes: `Balance collected for ${collectTarget.order_code}`,
    });

    setNotice(`Collected ${currency} ${addNaira.toLocaleString("en-NG")} for ${collectTarget.order_code}. Status is now ${newStatus}.`);
    setCollectTarget(null);
    setIsCollecting(false);
    await loadData();
  }

  // ── Compute Order Metrics Helper ────────────────────────────────────────
  const orderWithStats = useMemo(() => {
    return orders.map((order) => {
      const linesList = order.sales_order_items || [];
      const totalCogs = linesList.reduce(
        (acc, l) => acc + Number(l.quantity) * Number(l.unit_cogs_snapshot || 0),
        0
      );
      const totalUnits = linesList.reduce((acc, l) => acc + Number(l.quantity), 0);
      const grossProfit = Number(order.net_total) - totalCogs;
      const marginPct = order.net_total > 0 ? (grossProfit / order.net_total) * 100 : 0;
      const balanceDue = Math.max(0, Number(order.net_total) - Number(order.amount_paid));
      return {
        order,
        totalCogs,
        totalUnits,
        grossProfit,
        marginPct,
        balanceDue,
      };
    });
  }, [orders]);

  // ── Ledger Filtered & Sorted Orders ─────────────────────────────────────
  const filteredLedger = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    const list = orderWithStats.filter(({ order }) => {
      const cust = unwrap(order.customers);
      const dateStr = order.sale_date.slice(0, 10);

      if (ledgerFrom && dateStr < ledgerFrom) return false;
      if (ledgerTo && dateStr > ledgerTo) return false;
      if (ledgerStatus !== "ALL" && order.payment_status !== ledgerStatus) return false;
      if (ledgerChannel !== "ALL" && order.sales_channel !== ledgerChannel) return false;
      if (ledgerCustomer !== "ALL" && order.customer_id !== ledgerCustomer) return false;

      if (ledgerProduct !== "ALL") {
        const hasProd = (order.sales_order_items || []).some((l) => l.item_id === ledgerProduct);
        if (!hasProd) return false;
      }

      if (ledgerCategory !== "ALL") {
        const hasCat = (order.sales_order_items || []).some((l) => {
          const item = unwrap(l.catalog_items);
          return item?.category === ledgerCategory;
        });
        if (!hasCat) return false;
      }

      if (q) {
        const matchOrder = order.order_code.toLowerCase().includes(q) || (order.notes || "").toLowerCase().includes(q);
        const matchCust =
          (cust?.full_name || "walk-in").toLowerCase().includes(q) ||
          (cust?.phone || "").toLowerCase().includes(q);
        const matchItems = (order.sales_order_items || []).some((l) => {
          const item = unwrap(l.catalog_items);
          return (
            (item?.name || "").toLowerCase().includes(q) ||
            (item?.sku || "").toLowerCase().includes(q) ||
            (item?.category || "").toLowerCase().includes(q)
          );
        });
        if (!matchOrder && !matchCust && !matchItems) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      if (ledgerSort === "DATE_ASC") {
        return a.order.sale_date.localeCompare(b.order.sale_date);
      }
      if (ledgerSort === "REV_DESC") {
        return b.order.net_total - a.order.net_total;
      }
      if (ledgerSort === "PROFIT_DESC") {
        return b.grossProfit - a.grossProfit;
      }
      if (ledgerSort === "UNITS_DESC") {
        return b.totalUnits - a.totalUnits;
      }
      return b.order.sale_date.localeCompare(a.order.sale_date);
    });
  }, [
    orderWithStats,
    ledgerSearch,
    ledgerFrom,
    ledgerTo,
    ledgerStatus,
    ledgerChannel,
    ledgerCustomer,
    ledgerProduct,
    ledgerCategory,
    ledgerSort,
  ]);

  const ledgerTotals = useMemo(() => {
    const revenue = filteredLedger.reduce((s, x) => s + Number(x.order.net_total), 0);
    const cogs = filteredLedger.reduce((s, x) => s + x.totalCogs, 0);
    const profit = revenue - cogs;
    const units = filteredLedger.reduce((s, x) => s + x.totalUnits, 0);
    const balance = filteredLedger.reduce((s, x) => s + x.balanceDue, 0);
    const margin = revenue > 0 ? ((profit / revenue) * 100).toFixed(1) : "0";
    return { revenue, cogs, profit, units, balance, margin };
  }, [filteredLedger]);

  function exportLedgerExcel() {
    const wb = XLSX.utils.book_new();
    const rows = [
      ["RIA Ledger — Sales & Orders Export"],
      [`Business: ${workspace?.business_name || workspaceId}`],
      [`Generated: ${getTodayIsoDate()}`],
      [],
      ["Order Code", "Sale Date", "Customer", "Phone", "Channel", "Items Sold", "Units", "Revenue (NGN)", "COGS (NGN)", "Gross Profit (NGN)", "Payment Status", "Paid (NGN)", "Balance Due (NGN)"],
      ...filteredLedger.map(({ order, totalCogs, totalUnits, grossProfit, balanceDue }) => {
        const cust = unwrap(order.customers);
        const itemsText = (order.sales_order_items || [])
          .map((l) => `${l.quantity}x ${unwrap(l.catalog_items)?.name || "Item"}`)
          .join("; ");
        return [
          order.order_code,
          order.sale_date.slice(0, 10),
          cust?.full_name || "Walk-in",
          cust?.phone || "",
          order.sales_channel,
          itemsText,
          totalUnits,
          order.net_total / 100,
          totalCogs / 100,
          grossProfit / 100,
          order.payment_status,
          order.amount_paid / 100,
          balanceDue / 100,
        ];
      }),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Sales Ledger");
    XLSX.writeFile(wb, `ria-sales-ledger-${getTodayIsoDate()}.xlsx`);
  }

  // ── Debts & Receivables List (Feature 2) ────────────────────────────────
  const openDebts = useMemo(() => {
    return orderWithStats
      .filter(({ order, balanceDue }) => order.payment_status !== "PAID" && balanceDue > 0)
      .sort((a, b) => b.balanceDue - a.balanceDue);
  }, [orderWithStats]);

  const debtSummary = useMemo(() => {
    const totalOwed = openDebts.reduce((s, d) => s + d.balanceDue, 0);
    const uniqueCustomers = new Set(
      openDebts.map((d) => d.order.customer_id || `anon-${d.order.id}`)
    ).size;
    return { totalOwed, count: openDebts.length, uniqueCustomers };
  }, [openDebts]);

  // ── Product Velocity / Fast-Moving Analytics ────────────────────────────
  const velocityWindowRange = useMemo(() => {
    if (!todayIso) return { from: "", to: "" };
    const shiftDate = (days: number) => {
      const [y, m, d] = todayIso.split("-").map(Number);
      const dt = new Date(y, (m || 1) - 1, (d || 1) - days);
      const yy = dt.getFullYear();
      const mm = String(dt.getMonth() + 1).padStart(2, "0");
      const dd = String(dt.getDate()).padStart(2, "0");
      return `${yy}-${mm}-${dd}`;
    };
    if (velWindow === "7D") return { from: shiftDate(7), to: todayIso };
    if (velWindow === "30D") return { from: shiftDate(30), to: todayIso };
    if (velWindow === "90D") return { from: shiftDate(90), to: todayIso };
    if (velWindow === "CUSTOM") return { from: velFrom, to: velTo };
    return { from: "", to: "" };
  }, [velWindow, velFrom, velTo, todayIso]);

  const productVelocityList = useMemo(() => {
    interface AggStat {
      productId: string;
      name: string;
      sku: string;
      category: string;
      stockOnHand: number;
      reorderLevel: number;
      unitsSold: number;
      orderIds: Set<string>;
      revenueKobo: number;
      cogsKobo: number;
      lastSoldDate: string;
    }

    const map = new Map<string, AggStat>();

    // Seed with active catalog items
    for (const p of products) {
      map.set(p.id, {
        productId: p.id,
        name: p.name,
        sku: p.sku,
        category: p.category,
        stockOnHand: Number(p.stock_on_hand),
        reorderLevel: Number(p.reorder_level),
        unitsSold: 0,
        orderIds: new Set(),
        revenueKobo: 0,
        cogsKobo: 0,
        lastSoldDate: "",
      });
    }

    // Aggregate order items within date window
    for (const order of orders) {
      const dateStr = order.sale_date.slice(0, 10);
      if (velocityWindowRange.from && dateStr < velocityWindowRange.from) continue;
      if (velocityWindowRange.to && dateStr > velocityWindowRange.to) continue;

      for (const line of order.sales_order_items || []) {
        const catItem = unwrap(line.catalog_items);
        let entry = map.get(line.item_id);
        if (!entry) {
          entry = {
            productId: line.item_id,
            name: catItem?.name || "Archived Product",
            sku: catItem?.sku || "—",
            category: catItem?.category || "Other",
            stockOnHand: 0,
            reorderLevel: 2,
            unitsSold: 0,
            orderIds: new Set(),
            revenueKobo: 0,
            cogsKobo: 0,
            lastSoldDate: "",
          };
          map.set(line.item_id, entry);
        }

        const qty = Number(line.quantity);
        const lineRevenue = Math.max(
          0,
          qty * Number(line.unit_list_price || 0) - Number(line.unit_discount || 0)
        );
        const lineCogs = qty * Number(line.unit_cogs_snapshot || 0);

        entry.unitsSold += qty;
        entry.orderIds.add(order.id);
        entry.revenueKobo += lineRevenue;
        entry.cogsKobo += lineCogs;
        if (!entry.lastSoldDate || dateStr > entry.lastSoldDate) {
          entry.lastSoldDate = dateStr;
        }
      }
    }

    const rows = Array.from(map.values()).map((s) => {
      const profitKobo = s.revenueKobo - s.cogsKobo;
      const marginPct = s.revenueKobo > 0 ? (profitKobo / s.revenueKobo) * 100 : 0;
      return {
        ...s,
        ordersCount: s.orderIds.size,
        profitKobo,
        marginPct,
      };
    });

    const maxUnits = Math.max(1, ...rows.map((r) => r.unitsSold));
    const q = velSearch.trim().toLowerCase();

    const filtered = rows.filter((r) => {
      if (!velIncludeUnsold && r.unitsSold === 0) return false;
      if (velCategory !== "ALL" && r.category !== velCategory) return false;
      if (q) {
        const m =
          r.name.toLowerCase().includes(q) ||
          r.sku.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q);
        if (!m) return false;
      }
      return true;
    });

    return filtered
      .map((r) => {
        let tier: "FAST" | "STEADY" | "SLOW" | "NONE" = "NONE";
        if (r.unitsSold === 0) tier = "NONE";
        else if (r.unitsSold >= Math.max(3, maxUnits * 0.6)) tier = "FAST";
        else if (r.unitsSold >= 2) tier = "STEADY";
        else tier = "SLOW";
        return { ...r, tier };
      })
      .sort((a, b) => {
        if (velSort === "PROFIT_DESC") return b.profitKobo - a.profitKobo;
        if (velSort === "REV_DESC") return b.revenueKobo - a.revenueKobo;
        if (velSort === "ORDERS_DESC") return b.ordersCount - a.ordersCount;
        if (velSort === "UNITS_ASC") return a.unitsSold - b.unitsSold;
        if (velSort === "STOCK_ASC") return a.stockOnHand - b.stockOnHand;
        return b.unitsSold - a.unitsSold || b.revenueKobo - a.revenueKobo;
      });
  }, [products, orders, velocityWindowRange, velSearch, velCategory, velIncludeUnsold, velSort]);

  const velocityHighlights = useMemo(() => {
    const sold = productVelocityList.filter((p) => p.unitsSold > 0);
    const topUnits = [...sold].sort((a, b) => b.unitsSold - a.unitsSold)[0] || null;
    const topProfit = [...sold].sort((a, b) => b.profitKobo - a.profitKobo)[0] || null;
    const fastLowStock = sold.filter((p) => p.unitsSold >= 2 && p.stockOnHand <= p.reorderLevel);
    const unsoldCount = productVelocityList.filter((p) => p.unitsSold === 0).length;
    return { topUnits, topProfit, fastLowStockCount: fastLowStock.length, unsoldCount };
  }, [productVelocityList]);

  const allLedgerCategories = useMemo(() => {
    const s = new Set<string>([
      ...products.map((p) => p.category),
      ...customCategories.map((c) => c.name),
      ...ALL_DEFAULT_SUBCATEGORIES.map((c) => c.name),
    ]);
    return Array.from(s).filter(Boolean);
  }, [products, customCategories]);

  // ── Success Confirmation Screen (Feature 1 Receipt Generator) ───────────
  if (savedReceipt) {
    const balanceDue = Math.max(0, savedReceipt.netTotalNaira - savedReceipt.amountPaidNaira);
    const receiptText = buildWhatsAppReceiptText(savedReceipt);

    return (
      <AppShell pageTitle="Sale Completed" pageKicker="Receipt & Confirmation">
        <div style={{ maxWidth: 600, margin: "24px auto", background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 12, padding: 32, boxShadow: "0 14px 36px rgba(0,0,0,0.05)" }}>
          <div style={{ textAlign: "center", marginBottom: 24 }}>
            <CheckCircle2 size={44} style={{ color: "var(--teal)", margin: "0 auto 12px" }} />
            <h2 style={{ fontFamily: "Georgia, serif", fontSize: 26, marginBottom: 6 }}>
              Order #{savedReceipt.orderCode} Recorded
            </h2>
            <p style={{ color: "var(--muted)", fontSize: 13 }}>
              Sale date: <strong>{savedReceipt.saleDate}</strong> · Stock decremented &amp; ledger updated.
            </p>
          </div>

          {/* Standard Receipt Preview */}
          <StandardReceipt payload={savedReceipt} />

          {/* Internal Profit Note */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#edf7f4", padding: "12px 16px", borderRadius: 8, marginBottom: 18, color: "var(--teal-dark)", fontSize: 13.5 }}>
            <span>Internal Gross Profit Made:</span>
            <strong>+{currency} {savedReceipt.netProfitNaira.toLocaleString("en-NG")} ({savedReceipt.marginPercent}%)</strong>
          </div>

          {/* Customer Receipt Share Actions (Feature 1) */}
          <div style={{ background: "#f7f5ef", border: "1px solid var(--line)", borderRadius: 8, padding: 16, marginBottom: 22 }}>
            <span className="eyebrow" style={{ display: "block", marginBottom: 10 }}>
              Send Customer Receipt
            </span>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                className="primary-button"
                style={{ background: "#16a34a", flex: "1 1 180px", justifyContent: "center" }}
                onClick={() => openWhatsAppWithText(receiptText, savedReceipt.customerPhone)}
              >
                <MessageCircle size={16} /> Share on WhatsApp
              </button>
              <button
                type="button"
                className="outline-button"
                style={{ background: "#fff" }}
                onClick={() => {
                  navigator.clipboard.writeText(receiptText);
                  setCopiedReceipt(true);
                  setTimeout(() => setCopiedReceipt(false), 2500);
                }}
              >
                {copiedReceipt ? <Check size={15} style={{ color: "var(--teal)" }} /> : <Copy size={15} />}
                {copiedReceipt ? "Copied!" : "Copy text"}
              </button>
              <button
                type="button"
                className="outline-button"
                style={{ background: "#fff" }}
                onClick={() => downloadReceiptPdf(savedReceipt)}
              >
                <ArrowDownToLine size={15} /> Download PDF
              </button>
              <button
                type="button"
                className="outline-button"
                style={{ background: "#fff" }}
                onClick={() => printReceipt(savedReceipt)}
              >
                <Printer size={15} /> Print
              </button>
            </div>
          </div>

          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <button
              className="primary-button"
              type="button"
              onClick={() => {
                setSavedReceipt(null);
                setOrderCode(`ORD-${Date.now().toString().slice(-5)}`);
                setLines([]);
                void loadData();
              }}
            >
              <Plus size={16} /> Record another sale
            </button>
            <button
              className="outline-button"
              type="button"
              onClick={() => {
                setSavedReceipt(null);
                setOrderCode(`ORD-${Date.now().toString().slice(-5)}`);
                setActiveTab("ledger");
              }}
            >
              View Sales Ledger
            </button>
            <Link className="outline-button" href="/">
              Overview
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      pageTitle="Sales, Orders & Velocity"
      pageKicker="Revenue, Receipts & Product Movement"
      actions={
        activeTab === "record" ? (
          <button
            className="primary-button"
            type="button"
            disabled={isSaving || lines.length === 0}
            onClick={handleCompleteSale}
          >
            {isSaving ? <LoaderCircle className="spin" size={16} /> : <ReceiptText size={16} />}
            {isSaving ? "Completing sale…" : "Complete sale"}
          </button>
        ) : activeTab === "ledger" ? (
          <div style={{ display: "flex", gap: 10 }}>
            <button className="outline-button" type="button" onClick={exportLedgerExcel} disabled={filteredLedger.length === 0}>
              <FileSpreadsheet size={15} /> Export Excel
            </button>
            <button className="primary-button" type="button" onClick={() => setActiveTab("record")}>
              <Plus size={16} /> Record new sale
            </button>
          </div>
        ) : (
          <button className="primary-button" type="button" onClick={() => setActiveTab("record")}>
            <Plus size={16} /> Record new sale
          </button>
        )
      }
    >
      {/* Top Tab Bar */}
      <div
        style={{
          display: "flex",
          gap: 8,
          marginBottom: 22,
          padding: 6,
          background: "var(--surface)",
          border: "1px solid var(--line)",
          borderRadius: 10,
          flexWrap: "wrap",
        }}
      >
        {[
          { id: "record", label: "Record a Sale", icon: Plus },
          { id: "ledger", label: `Sales Ledger (${orders.length})`, icon: ReceiptText },
          {
            id: "debts",
            label: `Debts & Receivables (${debtSummary.count})`,
            icon: CreditCard,
            badgeDanger: debtSummary.count > 0,
          },
          { id: "velocity", label: "Fast-Moving & Velocity", icon: Flame },
        ].map(({ id, label, icon: Icon, badgeDanger }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id as SalesTab)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "9px 15px",
                borderRadius: 7,
                border: 0,
                background: active ? "#17211f" : "transparent",
                color: active ? "#ffffff" : badgeDanger ? "var(--danger)" : "var(--ink)",
                fontWeight: active ? 600 : 500,
                fontSize: 13,
                transition: "background 0.15s, color 0.15s",
              }}
            >
              <Icon size={15} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {notice && (
        <div style={{ background: "#edf7f4", border: "1px solid #b7eee5", padding: "12px 18px", borderRadius: 8, marginBottom: 18, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--teal-dark)" }}>
            <CheckCircle2 size={18} />
            <strong>{notice}</strong>
          </div>
          <button type="button" onClick={() => setNotice("")} style={{ background: "none", border: 0, color: "var(--muted)" }}>
            <X size={15} />
          </button>
        </div>
      )}

      {error && (
        <p className="login-error" role="alert" style={{ marginBottom: 16 }}>
          {error}
        </p>
      )}

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: RECORD A SALE (POS WITH BACKDATED SALE DATE)                  */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeTab === "record" && (
        <div style={{ display: "grid", gridTemplateColumns: "1.6fr 1fr", gap: 24, alignItems: "start" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <section className="panel" style={{ marginBottom: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, borderBottom: "1px solid var(--line)", paddingBottom: 12 }}>
                <div>
                  <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Order Details</h3>
                  <p style={{ color: "var(--muted)", fontSize: 12 }}>Sale date, customer contact, channel &amp; payment status</p>
                </div>
                <span style={{ fontSize: 12, color: "var(--teal)", fontWeight: 600 }}>{orderCode}</span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                {/* Actual Date of Sale (supports backdating!) */}
                <div className="form-group">
                  <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <CalendarDays size={14} style={{ color: "var(--teal)" }} />
                    Actual Sale Date *
                  </label>
                  <input
                    type="date"
                    value={saleDate}
                    max={todayIso || undefined}
                    onChange={(e) => setSaleDate(e.target.value)}
                    required
                  />
                  <small style={{ color: "var(--muted)", fontSize: 11 }}>
                    Pick the day the product left stock (defaults to today).
                  </small>
                </div>

                <div className="form-group">
                  <label>Sales channel</label>
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value as SalesChannel)}
                  >
                    <option value="IN_STORE">In Store / Walk-in</option>
                    <option value="WHATSAPP">WhatsApp</option>
                    <option value="INSTAGRAM">Instagram</option>
                    <option value="WEBSITE">Website</option>
                    <option value="REFERRAL">Referral / Word of Mouth</option>
                    <option value="OTHER">Other Channel</option>
                  </select>
                </div>

                {/* Customer selector + Quick Add */}
                <div className="form-group" style={{ gridColumn: "span 2" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                    <label style={{ margin: 0 }}>Customer (for purchase history &amp; receipts)</label>
                    <button
                      type="button"
                      onClick={() => setShowQuickAddCustomer(true)}
                      style={{ background: "none", border: 0, color: "var(--teal)", fontSize: 11.5, cursor: "pointer", textDecoration: "underline", padding: 0, display: "inline-flex", alignItems: "center", gap: 4 }}
                    >
                      <UserPlus size={12} /> + Quick add new customer
                    </button>
                  </div>
                  <select
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                  >
                    <option value="">— Walk-in / Anonymous customer —</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.full_name} {c.phone ? `(${c.phone})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Payment status</label>
                  <select
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                  >
                    <option value="PAID">Paid in full</option>
                    <option value="PARTIAL">Partial payment (Deposit)</option>
                    <option value="UNPAID">Unpaid (Credit / Invoice)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Payment method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                  >
                    <option value="BANK_TRANSFER">Bank transfer</option>
                    <option value="POS">POS Terminal</option>
                    <option value="CASH">Cash</option>
                  </select>
                </div>

                {paymentStatus === "PARTIAL" && (
                  <div className="form-group" style={{ gridColumn: "span 2" }}>
                    <label>Amount paid now ({currency})</label>
                    <input
                      type="number"
                      placeholder="0"
                      value={amountPaidNaira}
                      onChange={(e) => setAmountPaidNaira(e.target.value)}
                    />
                    <small style={{ color: "var(--muted)", fontSize: 11 }}>
                      Remaining balance will be automatically tracked under Debts &amp; Receivables.
                    </small>
                  </div>
                )}

                <div className="form-group" style={{ gridColumn: "span 2" }}>
                  <label>Order notes <small>(optional)</small></label>
                  <input
                    placeholder="e.g. Dispatched via Gokada to Lekki Phase 1, gift wrapped"
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                  />
                </div>
              </div>
            </section>

            {/* Items Sold */}
            <section className="panel" style={{ marginBottom: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, borderBottom: "1px solid var(--line)", paddingBottom: 12 }}>
                <div>
                  <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Items Sold</h3>
                  <p style={{ color: "var(--muted)", fontSize: 12 }}>Pick from catalog or add a new product directly</p>
                </div>

                <button
                  type="button"
                  className="outline-button"
                  style={{ padding: "6px 12px", fontSize: 12, color: "var(--teal)", borderColor: "var(--teal)" }}
                  onClick={() => setShowQuickAddProduct(true)}
                >
                  <Plus size={14} /> Add new product on the fly
                </button>
              </div>

              {loading ? (
                <div className="empty-panel compact">
                  <LoaderCircle size={20} className="spin" />
                  <span>Loading available inventory…</span>
                </div>
              ) : products.length === 0 ? (
                <div className="empty-panel compact">
                  <Package size={24} style={{ color: "var(--teal)" }} />
                  <strong>No products in inventory yet</strong>
                  <span>Click &quot;Add new product on the fly&quot; above to add what you sold right now!</span>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  {lines.map((line, idx) => {
                    const product = products.find((p) => p.id === line.productId);
                    const lineProfit = (line.unitPriceNaira - line.unitCostNaira) * line.quantity - (line.discountNaira || 0);
                    const lineTotal = Math.max(0, line.quantity * line.unitPriceNaira - (line.discountNaira || 0));

                    return (
                      <div
                        key={idx}
                        style={{
                          background: "#fff",
                          border: "1px solid var(--line)",
                          borderRadius: 8,
                          padding: 16,
                          display: "flex",
                          flexDirection: "column",
                          gap: 12,
                        }}
                      >
                        <div style={{ display: "grid", gridTemplateColumns: "2fr 0.7fr 1fr 0.9fr auto", gap: 10, alignItems: "end" }}>
                          <div>
                            <label style={{ display: "block", fontSize: 12, fontWeight: 500, marginBottom: 4 }}>
                              Product
                            </label>
                            <select
                              value={line.productId}
                              onChange={(e) => handleProductChange(idx, e.target.value)}
                              style={{ width: "100%", fontSize: 13 }}
                            >
                              {products.map((p) => (
                                <option key={p.id} value={p.id}>
                                  [{p.sku}] {p.name} — {currency} {(p.selling_price / 100).toLocaleString("en-NG")} ({p.stock_on_hand} left)
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label style={{ display: "block", fontSize: 12, fontWeight: 500, marginBottom: 4 }}>
                              Qty
                            </label>
                            <input
                              type="number"
                              min="1"
                              max={Math.max(1, product?.stock_on_hand || 9999)}
                              value={line.quantity}
                              onChange={(e) => updateLine(idx, { quantity: Math.max(1, Number(e.target.value)) })}
                            />
                          </div>

                          <div>
                            <label style={{ display: "block", fontSize: 12, fontWeight: 500, marginBottom: 4 }}>
                              Unit Price ({currency})
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={line.unitPriceNaira}
                              onChange={(e) => updateLine(idx, { unitPriceNaira: Math.max(0, Number(e.target.value)) })}
                            />
                          </div>

                          <div>
                            <label style={{ display: "block", fontSize: 12, fontWeight: 500, marginBottom: 4 }}>
                              Discount ({currency})
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={line.discountNaira}
                              onChange={(e) => updateLine(idx, { discountNaira: Math.max(0, Number(e.target.value)) })}
                            />
                          </div>

                          {lines.length > 1 ? (
                            <button
                              type="button"
                              onClick={() => removeLine(idx)}
                              style={{ background: "none", border: 0, color: "var(--danger)", padding: "8px 4px", cursor: "pointer" }}
                              title="Remove item"
                            >
                              <Trash2 size={16} />
                            </button>
                          ) : <span />}
                        </div>

                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8faf9", padding: "8px 12px", borderRadius: 6, fontSize: 12.5 }}>
                          <div>
                            <span style={{ color: "var(--muted)" }}>Cost (WAC): </span>
                            <strong>{currency} {(line.unitCostNaira * line.quantity).toLocaleString("en-NG")}</strong>
                          </div>

                          <div>
                            <span style={{ color: "var(--muted)" }}>Line total: </span>
                            <strong style={{ fontSize: 14 }}>{currency} {lineTotal.toLocaleString("en-NG")}</strong>
                          </div>

                          <div style={{ color: lineProfit >= 0 ? "var(--teal-dark)" : "var(--danger)", fontWeight: 600 }}>
                            Profit: {lineProfit >= 0 ? "+" : ""}{currency} {lineProfit.toLocaleString("en-NG")}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    className="outline-button"
                    style={{ alignSelf: "flex-start", marginTop: 4 }}
                    onClick={addLine}
                  >
                    <Plus size={15} /> Add another line item
                  </button>
                </div>
              )}
            </section>
          </div>

          {/* Right Column Summary */}
          <aside style={{ position: "sticky", top: 90 }}>
            <div className="panel" style={{ background: "#fff", borderColor: "#cce9e2" }}>
              <div style={{ borderBottom: "1px solid var(--line)", paddingBottom: 12, marginBottom: 16 }}>
                <span className="eyebrow">Real-time Economics</span>
                <h3 style={{ fontFamily: "Georgia, serif", fontSize: 20 }}>Order Summary</h3>
                <span style={{ fontSize: 12, color: "var(--muted)" }}>Sale Date: {saleDate}</span>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 12, fontSize: 13.5 }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "var(--muted)" }}>Gross sales:</span>
                  <strong>{currency} {totals.grossTotal.toLocaleString("en-NG")}</strong>
                </div>

                {totals.discountTotal > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", color: "var(--danger)" }}>
                    <span>Discount given:</span>
                    <strong>− {currency} {totals.discountTotal.toLocaleString("en-NG")}</strong>
                  </div>
                )}

                <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid var(--line)", paddingTop: 10, fontSize: 15 }}>
                  <span>Net revenue:</span>
                  <strong style={{ fontSize: 17, color: "var(--ink)" }}>
                    {currency} {totals.netRevenue.toLocaleString("en-NG")}
                  </strong>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", color: "var(--muted)" }}>
                  <span>Landed cost (COGS):</span>
                  <span>{currency} {totals.cogsTotal.toLocaleString("en-NG")}</span>
                </div>

                <div
                  style={{
                    background: totals.netProfit >= 0 ? "#edf7f4" : "#fef2f2",
                    border: `1px solid ${totals.netProfit >= 0 ? "#b7eee5" : "#fecaca"}`,
                    borderRadius: 8,
                    padding: "14px 16px",
                    marginTop: 8,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <span style={{ display: "block", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: totals.netProfit >= 0 ? "var(--teal)" : "var(--danger)", fontWeight: 700 }}>
                        True Gross Profit
                      </span>
                      <strong style={{ fontSize: 20, color: totals.netProfit >= 0 ? "var(--teal-dark)" : "var(--danger)" }}>
                        {totals.netProfit >= 0 ? "+" : ""}{currency} {totals.netProfit.toLocaleString("en-NG")}
                      </strong>
                    </div>
                    <span style={{ fontSize: 14, fontWeight: 700, color: totals.netProfit >= 0 ? "var(--teal-dark)" : "var(--danger)" }}>
                      {totals.marginPercent}% margin
                    </span>
                  </div>
                  <small style={{ display: "block", color: "var(--muted)", fontSize: 11, marginTop: 4 }}>
                    Calculated from exact purchase cost snapshot.
                  </small>
                </div>

                <button
                  className="primary-button"
                  type="button"
                  style={{ width: "100%", justifyContent: "center", padding: 13, fontSize: 15, marginTop: 12 }}
                  disabled={isSaving || lines.length === 0}
                  onClick={handleCompleteSale}
                >
                  {isSaving ? <LoaderCircle className="spin" size={17} /> : <ReceiptText size={17} />}
                  {isSaving ? "Saving order…" : "Complete sale"}
                </button>
                <button
                  className="outline-button"
                  type="button"
                  style={{ width: "100%", justifyContent: "center", padding: 10, fontSize: 13, marginTop: 8 }}
                  disabled={lines.length === 0}
                  onClick={() => {
                    const selectedCustomer = customers.find((c) => c.id === customerId);
                    const itemsPayload = lines
                      .map((l) => {
                        const prod = products.find((p) => p.id === l.productId);
                        if (!prod) return null;
                        return {
                          name: prod.name,
                          sku: prod.sku,
                          quantity: Number(l.quantity || 1),
                          unitPriceNaira: Number(l.unitPriceNaira || 0),
                          discountNaira: Number(l.discountNaira || 0),
                        };
                      })
                      .filter((x): x is NonNullable<typeof x> => x !== null);
                    if (itemsPayload.length === 0) return;
                    const quoteGross = itemsPayload.reduce((s, it) => s + it.quantity * it.unitPriceNaira, 0);
                    const quoteDisc = itemsPayload.reduce((s, it) => s + (it.discountNaira || 0), 0);
                    const quoteNet = Math.max(0, quoteGross - quoteDisc);
                    setQuotePayload({
                      documentType: "PROFORMA",
                      businessName: workspace?.business_name || "RIA Ledger",
                      orderCode: `QTE-${orderCode.replace(/^ORD-/, "")}`,
                      saleDate: saleDate || getTodayIsoDate(),
                      currency,
                      customerName: selectedCustomer?.full_name || "Prospective Buyer",
                      customerPhone: selectedCustomer?.phone || null,
                      channel,
                      paymentStatus: "UNPAID",
                      paymentMethod,
                      grossTotalNaira: quoteGross,
                      discountTotalNaira: quoteDisc,
                      netTotalNaira: quoteNet,
                      amountPaidNaira: 0,
                      items: itemsPayload,
                      notes: orderNotes.trim() || "Proforma quote — stock is not deducted until payment is confirmed.",
                    });
                  }}
                >
                  <Copy size={15} /> Send Quote / Proforma Invoice
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* TAB 2: COMPLETE SALES LEDGER & ORDER HISTORY                         */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeTab === "ledger" && (
        <div>
          {/* Summary KPI Grid for Filtered Sales */}
          <section className="metric-grid">
            <article className="metric-card">
              <div className="metric-heading">
                <span>Orders matched</span>
                <span className="metric-icon teal"><ReceiptText size={17} /></span>
              </div>
              <strong>{filteredLedger.length}</strong>
              <div className="metric-note">
                <span>{ledgerTotals.units} total units sold</span>
              </div>
            </article>

            <article className="metric-card">
              <div className="metric-heading">
                <span>Total revenue</span>
                <span className="metric-icon blue"><TrendingUp size={17} /></span>
              </div>
              <strong>{formatMoneyKobo(ledgerTotals.revenue, currency)}</strong>
              <div className="metric-note">
                <span>Landed COGS: {formatMoneyKobo(ledgerTotals.cogs, currency)}</span>
              </div>
            </article>

            <article className="metric-card">
              <div className="metric-heading">
                <span>Gross profit</span>
                <span className="metric-icon teal"><Sparkles size={17} /></span>
              </div>
              <strong style={{ color: ledgerTotals.profit >= 0 ? "var(--teal-dark)" : "var(--danger)" }}>
                {formatMoneyKobo(ledgerTotals.profit, currency)}
              </strong>
              <div className="metric-note">
                <span>{ledgerTotals.margin}% avg profit margin</span>
              </div>
            </article>

            <article className="metric-card">
              <div className="metric-heading">
                <span>Uncollected balance</span>
                <span className="metric-icon rose"><Clock size={17} /></span>
              </div>
              <strong style={{ color: ledgerTotals.balance > 0 ? "var(--danger)" : "inherit" }}>
                {formatMoneyKobo(ledgerTotals.balance, currency)}
              </strong>
              <div className="metric-note">
                <span>{ledgerTotals.balance > 0 ? "Pending customer payments" : "All matched orders paid"}</span>
              </div>
            </article>
          </section>

          {/* Filter, Search & Sort Toolbar */}
          <section className="panel" style={{ padding: 0 }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--line)", display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid var(--line)", borderRadius: 6, padding: "0 12px", background: "#fff", flex: "1 1 280px" }}>
                  <Search size={16} style={{ color: "var(--muted)" }} />
                  <input
                    style={{ border: 0, padding: "9px 0", outline: 0, width: "100%", fontSize: 13 }}
                    placeholder="Search by order code, customer name, product, or SKU…"
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                  />
                  {ledgerSearch && (
                    <button type="button" onClick={() => setLedgerSearch("")} style={{ background: "none", border: 0, color: "var(--muted)" }}>
                      <X size={14} />
                    </button>
                  )}
                </div>

                {/* Quick date presets */}
                <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                  {[
                    { label: "All time", fn: () => { setLedgerFrom(""); setLedgerTo(""); } },
                    { label: "Today", fn: () => { const t = getTodayIsoDate(); setLedgerFrom(t); setLedgerTo(t); } },
                    { label: "7D", fn: () => { setLedgerFrom(getDaysAgoIsoDate(7)); setLedgerTo(getTodayIsoDate()); } },
                    { label: "30D", fn: () => { setLedgerFrom(getDaysAgoIsoDate(30)); setLedgerTo(getTodayIsoDate()); } },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      className="outline-button"
                      style={{ padding: "6px 10px", fontSize: 12 }}
                      onClick={p.fn}
                    >
                      {p.label}
                    </button>
                  ))}
                  <input
                    type="date"
                    value={ledgerFrom}
                    onChange={(e) => setLedgerFrom(e.target.value)}
                    style={{ width: 138, padding: "6px 8px", fontSize: 12 }}
                    aria-label="Filter from date"
                  />
                  <span style={{ color: "var(--muted)", fontSize: 12 }}>to</span>
                  <input
                    type="date"
                    value={ledgerTo}
                    onChange={(e) => setLedgerTo(e.target.value)}
                    style={{ width: 138, padding: "6px 8px", fontSize: 12 }}
                    aria-label="Filter to date"
                  />
                </div>
              </div>

              {/* Secondary filters row */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
                <select value={ledgerCustomer} onChange={(e) => setLedgerCustomer(e.target.value)} style={{ padding: "7px 10px", fontSize: 12.5 }}>
                  <option value="ALL">All customers</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.full_name}</option>
                  ))}
                </select>

                <select value={ledgerProduct} onChange={(e) => setLedgerProduct(e.target.value)} style={{ padding: "7px 10px", fontSize: 12.5 }}>
                  <option value="ALL">All products</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>[{p.sku}] {p.name}</option>
                  ))}
                </select>

                <select value={ledgerCategory} onChange={(e) => setLedgerCategory(e.target.value)} style={{ padding: "7px 10px", fontSize: 12.5 }}>
                  <option value="ALL">All categories</option>
                  {allLedgerCategories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>

                <select value={ledgerStatus} onChange={(e) => setLedgerStatus(e.target.value)} style={{ padding: "7px 10px", fontSize: 12.5 }}>
                  <option value="ALL">All payment status</option>
                  <option value="PAID">Paid in full</option>
                  <option value="PARTIAL">Partial</option>
                  <option value="UNPAID">Unpaid</option>
                </select>

                <select value={ledgerChannel} onChange={(e) => setLedgerChannel(e.target.value)} style={{ padding: "7px 10px", fontSize: 12.5 }}>
                  <option value="ALL">All channels</option>
                  <option value="IN_STORE">In Store</option>
                  <option value="WHATSAPP">WhatsApp</option>
                  <option value="INSTAGRAM">Instagram</option>
                  <option value="WEBSITE">Website</option>
                  <option value="REFERRAL">Referral</option>
                  <option value="OTHER">Other</option>
                </select>

                <select value={ledgerSort} onChange={(e) => setLedgerSort(e.target.value as typeof ledgerSort)} style={{ padding: "7px 10px", fontSize: 12.5 }}>
                  <option value="DATE_DESC">Sort: Newest date</option>
                  <option value="DATE_ASC">Sort: Oldest date</option>
                  <option value="REV_DESC">Sort: Highest revenue</option>
                  <option value="PROFIT_DESC">Sort: Highest profit</option>
                  <option value="UNITS_DESC">Sort: Most units</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="empty-panel compact">
                <LoaderCircle size={22} className="spin" />
                <span>Loading sales history…</span>
              </div>
            ) : filteredLedger.length === 0 ? (
              <div className="empty-panel">
                <ReceiptText size={32} style={{ color: "var(--teal)" }} />
                <strong>No sales orders match your filters</strong>
                <span>Try clearing date or product filters, or record a new sale.</span>
              </div>
            ) : (
              <div className="table-wrapper">
                <table className="app-table">
                  <thead>
                    <tr>
                      <th>Order &amp; Date</th>
                      <th>Customer</th>
                      <th>Items Sold</th>
                      <th>Revenue</th>
                      <th>Cost &amp; Profit</th>
                      <th>Payment</th>
                      <th style={{ textAlign: "right" }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLedger.map(({ order, totalCogs, grossProfit, marginPct, balanceDue }) => {
                      const cust = unwrap(order.customers);
                      return (
                        <tr key={order.id}>
                          <td>
                            <strong style={{ display: "block", fontSize: 13.5 }}>{order.order_code}</strong>
                            <span style={{ fontSize: 12, color: "var(--muted)" }}>
                              {order.sale_date.slice(0, 10)} · {order.sales_channel.replace("_", " ")}
                            </span>
                          </td>
                          <td>
                            {cust ? (
                              <div>
                                <Link
                                  href={`/customers?customerId=${cust.id}`}
                                  style={{ color: "var(--teal-dark)", fontWeight: 600, textDecoration: "none" }}
                                >
                                  {cust.full_name}
                                </Link>
                                {cust.phone && (
                                  <span style={{ display: "block", fontSize: 11.5, color: "var(--muted)" }}>
                                    {cust.phone}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span style={{ color: "var(--muted)" }}>Walk-in customer</span>
                            )}
                          </td>
                          <td>
                            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                              {(order.sales_order_items || []).map((line) => {
                                const item = unwrap(line.catalog_items);
                                return (
                                  <div key={line.id} style={{ fontSize: 12.5 }}>
                                    <strong>{Number(line.quantity)}×</strong>{" "}
                                    <span>{item?.name || "Item"}</span>{" "}
                                    <span style={{ color: "var(--muted)", fontSize: 11 }}>
                                      ({formatMoneyKobo(line.unit_sold_price, currency)}/ea)
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                          <td>
                            <strong>{formatMoneyKobo(order.net_total, currency)}</strong>
                            {order.discount_total > 0 && (
                              <span style={{ display: "block", fontSize: 11, color: "var(--danger)" }}>
                                −{formatMoneyKobo(order.discount_total, currency)} disc.
                              </span>
                            )}
                          </td>
                          <td>
                            <strong style={{ color: grossProfit >= 0 ? "var(--teal-dark)" : "var(--danger)", display: "block" }}>
                              +{formatMoneyKobo(grossProfit, currency)} ({marginPct.toFixed(1)}%)
                            </strong>
                            <span style={{ fontSize: 11.5, color: "var(--muted)" }}>
                              COGS: {formatMoneyKobo(totalCogs, currency)}
                            </span>
                          </td>
                          <td>
                            <span
                              className={`stock-badge ${
                                order.payment_status === "PAID"
                                  ? "healthy"
                                  : order.payment_status === "PARTIAL"
                                    ? "warning"
                                    : "danger"
                              }`}
                            >
                              {order.payment_status}
                            </span>
                            {balanceDue > 0 && (
                              <span style={{ display: "block", fontSize: 11.5, color: "var(--danger)", marginTop: 3, fontWeight: 600 }}>
                                Owes {formatMoneyKobo(balanceDue, currency)}
                              </span>
                            )}
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                              <button
                                type="button"
                                className="outline-button"
                                style={{ padding: "5px 10px", fontSize: 12 }}
                                onClick={() => setReceiptOrder(order)}
                                title="View Receipt & Share on WhatsApp"
                              >
                                <ReceiptText size={13} /> Receipt
                              </button>
                              <button
                                type="button"
                                className="outline-button"
                                style={{ padding: "5px 9px", fontSize: 12, color: "var(--teal)" }}
                                onClick={() => setOrderToEdit(order)}
                                title="Edit order, customer, date, or items"
                              >
                                <Edit3 size={13} /> Edit
                              </button>
                              <button
                                type="button"
                                className="outline-button"
                                style={{ padding: "5px 9px", fontSize: 12, color: "var(--danger)", borderColor: "#fecaca" }}
                                onClick={() => setOrderToDelete(order)}
                                title="Delete recorded sale"
                              >
                                <Trash2 size={13} /> Delete
                              </button>
                              {balanceDue > 0 && (
                                <button
                                  type="button"
                                  className="primary-button"
                                  style={{ padding: "5px 10px", fontSize: 12 }}
                                  onClick={() => openCollectModal(order)}
                                >
                                  Collect
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* TAB 3: CUSTOMER DEBTS & RECEIVABLES (FEATURE 2)                      */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeTab === "debts" && (
        <div>
          <section className="metric-grid">
            <article className="metric-card">
              <div className="metric-heading">
                <span>Total receivables owed</span>
                <span className="metric-icon rose"><CreditCard size={17} /></span>
              </div>
              <strong style={{ color: debtSummary.totalOwed > 0 ? "var(--danger)" : "var(--teal-dark)" }}>
                {formatMoneyKobo(debtSummary.totalOwed, currency)}
              </strong>
              <div className="metric-note">
                <span>Pending cash to collect from buyers</span>
              </div>
            </article>

            <article className="metric-card">
              <div className="metric-heading">
                <span>Unpaid / partial orders</span>
                <span className="metric-icon ochre"><Clock size={17} /></span>
              </div>
              <strong>{debtSummary.count}</strong>
              <div className="metric-note">
                <span>Open customer invoices</span>
              </div>
            </article>

            <article className="metric-card">
              <div className="metric-heading">
                <span>Customers owing</span>
                <span className="metric-icon blue"><Users size={17} /></span>
              </div>
              <strong>{debtSummary.uniqueCustomers}</strong>
              <div className="metric-note">
                <span>Accounts with active balances</span>
              </div>
            </article>
          </section>

          <section className="panel" style={{ padding: 0 }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--line)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <h3 style={{ fontFamily: "Georgia, serif", fontSize: 18 }}>Accounts Receivable Ledger</h3>
                <p style={{ fontSize: 12, color: "var(--muted)" }}>Track deposits, collect remaining payments, and send polite WhatsApp reminders</p>
              </div>
            </div>

            {openDebts.length === 0 ? (
              <div className="empty-panel">
                <CheckCircle2 size={36} style={{ color: "var(--teal)" }} />
                <strong>Zero outstanding customer debts!</strong>
                <span>Every recorded sale has been paid in full.</span>
              </div>
            ) : (
              <div className="table-wrapper">
                <table className="app-table">
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Order &amp; Date</th>
                      <th>Items</th>
                      <th>Total Billed</th>
                      <th>Paid So Far</th>
                      <th>Balance Due</th>
                      <th style={{ textAlign: "right" }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {openDebts.map(({ order, balanceDue }) => {
                      const cust = unwrap(order.customers);
                      const daysAgo = nowMs
                        ? Math.max(0, Math.floor((nowMs - new Date(order.sale_date).getTime()) / (1000 * 60 * 60 * 24)))
                        : 0;
                      const payload = toReceiptPayload(order);

                      return (
                        <tr key={order.id}>
                          <td>
                            <strong style={{ display: "block" }}>{cust?.full_name || "Walk-in / Unnamed"}</strong>
                            <span style={{ fontSize: 12, color: "var(--muted)" }}>{cust?.phone || "No phone saved"}</span>
                          </td>
                          <td>
                            <strong style={{ display: "block" }}>{order.order_code}</strong>
                            <span style={{ fontSize: 12, color: "var(--muted)" }}>
                              {order.sale_date.slice(0, 10)} ({daysAgo}d ago)
                            </span>
                          </td>
                          <td>
                            <span style={{ fontSize: 12.5 }}>
                              {(order.sales_order_items || [])
                                .map((l) => `${l.quantity}× ${unwrap(l.catalog_items)?.name || "Item"}`)
                                .join(", ")}
                            </span>
                          </td>
                          <td>{formatMoneyKobo(order.net_total, currency)}</td>
                          <td style={{ color: "var(--teal)" }}>{formatMoneyKobo(order.amount_paid, currency)}</td>
                          <td>
                            <strong style={{ color: "var(--danger)", fontSize: 14.5 }}>
                              {formatMoneyKobo(balanceDue, currency)}
                            </strong>
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                              <button
                                type="button"
                                className="outline-button"
                                style={{ padding: "6px 10px", fontSize: 12, color: "#15803d", borderColor: "#bbf7d0" }}
                                onClick={() =>
                                  openWhatsAppWithText(
                                    buildWhatsAppDebtReminderText(payload),
                                    cust?.phone
                                  )
                                }
                              >
                                <MessageCircle size={14} /> Remind
                              </button>
                              <button
                                type="button"
                                className="primary-button"
                                style={{ padding: "6px 12px", fontSize: 12 }}
                                onClick={() => openCollectModal(order)}
                              >
                                <Check size={14} /> Collect balance
                              </button>
                              <button
                                type="button"
                                className="outline-button"
                                style={{ padding: "6px 9px", fontSize: 12, color: "var(--danger)", borderColor: "#fecaca" }}
                                onClick={() => setOrderToDelete(order)}
                                title="Delete recorded sale"
                              >
                                <Trash2 size={13} /> Delete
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
          </section>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* TAB 4: FAST-MOVING PRODUCTS & VELOCITY ANALYTICS                     */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeTab === "velocity" && (
        <div>
          {/* Top Velocity Highlights */}
          <section className="metric-grid">
            <article className="metric-card">
              <div className="metric-heading">
                <span>Fastest-moving item</span>
                <span className="metric-icon teal"><Flame size={17} /></span>
              </div>
              <strong style={{ fontSize: 20 }}>
                {velocityHighlights.topUnits ? velocityHighlights.topUnits.name : "—"}
              </strong>
              <div className="metric-note">
                <span>
                  {velocityHighlights.topUnits
                    ? `${velocityHighlights.topUnits.unitsSold} units sold across ${velocityHighlights.topUnits.ordersCount} orders`
                    : "No sales in selected window"}
                </span>
              </div>
            </article>

            <article className="metric-card">
              <div className="metric-heading">
                <span>Highest profit earner</span>
                <span className="metric-icon blue"><TrendingUp size={17} /></span>
              </div>
              <strong style={{ fontSize: 20 }}>
                {velocityHighlights.topProfit ? velocityHighlights.topProfit.name : "—"}
              </strong>
              <div className="metric-note">
                <span>
                  {velocityHighlights.topProfit
                    ? `+${formatMoneyKobo(velocityHighlights.topProfit.profitKobo, currency)} (${velocityHighlights.topProfit.marginPct.toFixed(1)}% margin)`
                    : "No profit data yet"}
                </span>
              </div>
            </article>

            <article className="metric-card">
              <div className="metric-heading">
                <span>Fast-movers low on stock</span>
                <span className="metric-icon rose"><AlertTriangle size={17} /></span>
              </div>
              <strong style={{ color: velocityHighlights.fastLowStockCount > 0 ? "var(--danger)" : "inherit" }}>
                {velocityHighlights.fastLowStockCount}
              </strong>
              <div className="metric-note">
                <span>Popular products needing urgent restock</span>
              </div>
            </article>

            <article className="metric-card">
              <div className="metric-heading">
                <span>Zero-movement products</span>
                <span className="metric-icon ochre"><Package size={17} /></span>
              </div>
              <strong>{velocityHighlights.unsoldCount}</strong>
              <div className="metric-note">
                <span>
                  Catalog items with 0 sales ({velWindow === "ALL" ? "All time" : velWindow === "CUSTOM" ? "Custom range" : `Last ${velWindow}`})
                </span>
              </div>
            </article>
          </section>

          <section className="panel" style={{ padding: 0 }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--line)", display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid var(--line)", borderRadius: 6, padding: "0 12px", background: "#fff", flex: "1 1 260px" }}>
                  <Search size={16} style={{ color: "var(--muted)" }} />
                  <input
                    style={{ border: 0, padding: "9px 0", outline: 0, width: "100%", fontSize: 13 }}
                    placeholder="Search product velocity by name, SKU, or category…"
                    value={velSearch}
                    onChange={(e) => setVelSearch(e.target.value)}
                  />
                </div>

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  {(["7D", "30D", "90D", "ALL", "CUSTOM"] as const).map((w) => (
                    <button
                      key={w}
                      type="button"
                      className={velWindow === w ? "primary-button" : "outline-button"}
                      style={{ padding: "6px 12px", fontSize: 12 }}
                      onClick={() => setVelWindow(w)}
                    >
                      {w === "ALL" ? "All time" : w === "CUSTOM" ? "Custom" : `Last ${w}`}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                {velWindow === "CUSTOM" && (
                  <>
                    <input type="date" value={velFrom} onChange={(e) => setVelFrom(e.target.value)} style={{ width: 140, padding: "7px 9px", fontSize: 12.5 }} />
                    <span style={{ color: "var(--muted)", fontSize: 12 }}>to</span>
                    <input type="date" value={velTo} onChange={(e) => setVelTo(e.target.value)} style={{ width: 140, padding: "7px 9px", fontSize: 12.5 }} />
                  </>
                )}

                <select value={velCategory} onChange={(e) => setVelCategory(e.target.value)} style={{ width: 200, padding: "7px 10px", fontSize: 12.5 }}>
                  <option value="ALL">All categories</option>
                  {allLedgerCategories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>

                <select value={velSort} onChange={(e) => setVelSort(e.target.value as typeof velSort)} style={{ width: 240, padding: "7px 10px", fontSize: 12.5 }}>
                  <option value="UNITS_DESC">Sort: Fastest Moving (Most Units)</option>
                  <option value="PROFIT_DESC">Sort: Highest Profit Made</option>
                  <option value="REV_DESC">Sort: Highest Revenue</option>
                  <option value="ORDERS_DESC">Sort: Most Orders</option>
                  <option value="UNITS_ASC">Sort: Slowest / Zero Sales First</option>
                  <option value="STOCK_ASC">Sort: Lowest Stock Left</option>
                </select>

                <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, cursor: "pointer", marginLeft: "auto" }}>
                  <input
                    type="checkbox"
                    checked={velIncludeUnsold}
                    onChange={(e) => setVelIncludeUnsold(e.target.checked)}
                    style={{ width: "auto" }}
                  />
                  Include unsold catalog items
                </label>
              </div>
            </div>

            {productVelocityList.length === 0 ? (
              <div className="empty-panel">
                <Package size={32} style={{ color: "var(--teal)" }} />
                <strong>No product velocity records found</strong>
                <span>Record sales or adjust your date window to inspect product movement.</span>
              </div>
            ) : (
              <div className="table-wrapper">
                <table className="app-table">
                  <thead>
                    <tr>
                      <th>Rank &amp; Velocity</th>
                      <th>Product</th>
                      <th>Category</th>
                      <th>Units Sold</th>
                      <th>Orders</th>
                      <th>Stock Left</th>
                      <th>Revenue</th>
                      <th>Profit Generated</th>
                      <th>Last Sold</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productVelocityList.map((row, idx) => (
                      <tr key={row.productId}>
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ color: "var(--muted)", fontWeight: 700, width: 22 }}>#{idx + 1}</span>
                            {row.tier === "FAST" && <span className="stock-badge healthy">🔥 Fast Mover</span>}
                            {row.tier === "STEADY" && <span className="stock-badge warning">⚡ Steady</span>}
                            {row.tier === "SLOW" && <span className="stock-badge" style={{ background: "#f3f4f6", color: "#4b5563" }}>🐢 Slow</span>}
                            {row.tier === "NONE" && <span className="stock-badge danger">❄️ No Sales</span>}
                          </div>
                        </td>
                        <td>
                          <strong style={{ display: "block", fontSize: 13.5 }}>{row.name}</strong>
                          <span style={{ fontSize: 11.5, color: "var(--muted)" }}>{row.sku}</span>
                        </td>
                        <td>
                          <span style={{ background: "#f2f0ea", padding: "3px 8px", borderRadius: 4, fontSize: 12 }}>
                            {row.category}
                          </span>
                        </td>
                        <td>
                          <strong style={{ fontSize: 15, color: row.unitsSold > 0 ? "var(--teal-dark)" : "var(--muted)" }}>
                            {row.unitsSold}
                          </strong>
                        </td>
                        <td>{row.ordersCount}</td>
                        <td>
                          <span className={`stock-badge ${row.stockOnHand === 0 ? "danger" : row.stockOnHand <= row.reorderLevel ? "warning" : "healthy"}`}>
                            {row.stockOnHand} left
                          </span>
                        </td>
                        <td><strong>{formatMoneyKobo(row.revenueKobo, currency)}</strong></td>
                        <td>
                          <strong style={{ color: row.profitKobo >= 0 ? "var(--teal)" : "var(--danger)", display: "block" }}>
                            {row.profitKobo >= 0 ? "+" : ""}{formatMoneyKobo(row.profitKobo, currency)}
                          </strong>
                          <span style={{ fontSize: 11, color: "var(--muted)" }}>
                            {row.marginPct.toFixed(1)}% margin
                          </span>
                        </td>
                        <td style={{ fontSize: 12.5, color: "var(--muted)" }}>
                          {row.lastSoldDate || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ── MODAL: PROFORMA QUOTE PREVIEW ── */}
      {quotePayload && (() => {
        const text = buildWhatsAppReceiptText(quotePayload);
        return (
          <div className="modal-overlay" onClick={() => setQuotePayload(null)}>
            <div className="modal-dialog" onClick={(e) => e.stopPropagation()} style={{ maxHeight: "90vh", overflowY: "auto" }}>
              <div className="modal-header">
                <div>
                  <span className="eyebrow">Proforma Invoice / Quotation</span>
                  <h3>Quote #{quotePayload.orderCode}</h3>
                  <p>No stock deducted yet · Share with buyer before payment</p>
                </div>
                <button type="button" className="modal-close-btn" onClick={() => setQuotePayload(null)}>
                  <X size={18} />
                </button>
              </div>
              <StandardReceipt payload={quotePayload} />
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="primary-button"
                  style={{ background: "#16a34a", flex: 1, justifyContent: "center" }}
                  onClick={() => openWhatsAppWithText(text, quotePayload.customerPhone)}
                >
                  <MessageCircle size={16} /> Send Quote on WhatsApp
                </button>
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => {
                    navigator.clipboard.writeText(text);
                    setCopiedReceipt(true);
                    setTimeout(() => setCopiedReceipt(false), 2500);
                  }}
                >
                  {copiedReceipt ? <Check size={15} /> : <Copy size={15} />}
                  {copiedReceipt ? "Copied!" : "Copy"}
                </button>
                <button type="button" className="outline-button" onClick={() => downloadReceiptPdf(quotePayload)}>
                  <ArrowDownToLine size={15} /> PDF Quote
                </button>
                <button type="button" className="outline-button" onClick={() => printReceipt(quotePayload)}>
                  <Printer size={15} /> Print
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── MODAL: RECEIPT PREVIEW & WHATSAPP SHARE FOR ANY ORDER ── */}
      {receiptOrder && (() => {
        const payload = toReceiptPayload(receiptOrder);
        const text = buildWhatsAppReceiptText(payload);
        const balance = Math.max(0, payload.netTotalNaira - payload.amountPaidNaira);

        return (
          <div className="modal-overlay" onClick={() => setReceiptOrder(null)}>
            <div className="modal-dialog" onClick={(e) => e.stopPropagation()} style={{ maxHeight: "90vh", overflowY: "auto" }}>
              <div className="modal-header">
                <div>
                  <span className="eyebrow">Customer Receipt</span>
                  <h3>Order #{payload.orderCode}</h3>
                  <p>Date: {payload.saleDate} · {payload.customerName || "Walk-in Buyer"}</p>
                </div>
                <button type="button" className="modal-close-btn" onClick={() => setReceiptOrder(null)}>
                  <X size={18} />
                </button>
              </div>

              <StandardReceipt payload={payload} />

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="primary-button"
                  style={{ background: "#16a34a", flex: 1, justifyContent: "center" }}
                  onClick={() => openWhatsAppWithText(text, payload.customerPhone)}
                >
                  <MessageCircle size={16} /> Share on WhatsApp
                </button>
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => {
                    navigator.clipboard.writeText(text);
                    setCopiedReceipt(true);
                    setTimeout(() => setCopiedReceipt(false), 2500);
                  }}
                >
                  {copiedReceipt ? <Check size={15} /> : <Copy size={15} />}
                  {copiedReceipt ? "Copied!" : "Copy"}
                </button>
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => downloadReceiptPdf(payload)}
                >
                  <ArrowDownToLine size={15} /> PDF Slip
                </button>
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => printReceipt(payload)}
                >
                  <Printer size={15} /> Print
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── MODAL: COLLECT BALANCE PAYMENT ── */}
      {collectTarget && (
        <div className="modal-overlay" onClick={() => setCollectTarget(null)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <div>
                <span className="eyebrow">Accounts Receivable</span>
                <h3>Collect Payment — {collectTarget.order_code}</h3>
                <p>
                  Remaining balance:{" "}
                  <strong>{formatMoneyKobo(collectTarget.net_total - collectTarget.amount_paid, currency)}</strong>
                </p>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setCollectTarget(null)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmCollect}>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div className="form-group">
                  <label>Amount Collected ({currency}) *</label>
                  <input
                    type="number"
                    min="1"
                    max={(collectTarget.net_total - collectTarget.amount_paid) / 100}
                    step="any"
                    value={collectAmountNaira}
                    onChange={(e) => setCollectAmountNaira(e.target.value)}
                    required
                    autoFocus
                  />
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div className="form-group">
                    <label>Collection Date *</label>
                    <input
                      type="date"
                      value={collectDate}
                      onChange={(e) => setCollectDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Payment Method</label>
                    <select value={collectMethod} onChange={(e) => setCollectMethod(e.target.value)}>
                      <option value="BANK_TRANSFER">Bank transfer</option>
                      <option value="POS">POS Terminal</option>
                      <option value="CASH">Cash</option>
                    </select>
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
                <button type="button" className="outline-button" onClick={() => setCollectTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="primary-button" disabled={isCollecting}>
                  {isCollecting ? <LoaderCircle size={15} className="spin" /> : <Check size={15} />}
                  {isCollecting ? "Recording…" : "Record collection"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: QUICK ADD CUSTOMER ── */}
      {showQuickAddCustomer && (
        <div className="modal-overlay" onClick={() => setShowQuickAddCustomer(false)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <div>
                <h3>Quick Add Customer</h3>
                <p>Save buyer contact to track repeat orders and send WhatsApp receipts.</p>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setShowQuickAddCustomer(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleQuickAddCustomer}>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div className="form-group">
                  <label>Full name *</label>
                  <input
                    placeholder="e.g. Chidi Okonkwo"
                    value={newCustName}
                    onChange={(e) => setNewCustName(e.target.value)}
                    required
                    autoFocus
                  />
                </div>
                <div className="form-group">
                  <label>WhatsApp / Phone number</label>
                  <input
                    placeholder="e.g. 08031234567"
                    value={newCustPhone}
                    onChange={(e) => setNewCustPhone(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>Instagram handle / Email <small>(optional)</small></label>
                  <input
                    placeholder="e.g. @chidi_luxury"
                    value={newCustHandle}
                    onChange={(e) => setNewCustHandle(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
                <button type="button" className="outline-button" onClick={() => setShowQuickAddCustomer(false)}>
                  Cancel
                </button>
                <button type="submit" className="primary-button" disabled={isAddingCust}>
                  {isAddingCust ? <LoaderCircle size={15} className="spin" /> : <UserPlus size={15} />}
                  {isAddingCust ? "Saving…" : "Save & select customer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: QUICK ADD PRODUCT (ON-THE-FLY WITH INDUSTRY CATEGORIES) ── */}
      {showQuickAddProduct && (
        <div className="modal-overlay" onClick={() => setShowQuickAddProduct(false)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()} style={{ maxHeight: "90vh", overflowY: "auto" }}>
            <div className="modal-header">
              <div>
                <h3>Add Product On The Fly</h3>
                <p>Not in the catalog yet? Add it here with cost and selling price to sell it right now.</p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setShowQuickAddProduct(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleQuickAddProduct}>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div className="form-group">
                  <label>Product name *</label>
                  <input
                    placeholder="e.g. Cartier Santos Watch, Sauvage Elixir"
                    value={newProdName}
                    onChange={(e) => setNewProdName(e.target.value)}
                    required
                    autoFocus
                  />
                </div>

                <div className="form-group">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                    <label style={{ margin: 0 }}>Category *</label>
                    <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                      <span style={{ fontSize: 11, color: "var(--teal)" }}>
                        SKU Prefix: <strong>{getCategoryPrefix(newProdCategory, newProdName)}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowCustomCatInput((v) => !v)}
                        style={{ background: "none", border: 0, color: "var(--teal)", fontSize: 11, cursor: "pointer", textDecoration: "underline", padding: 0 }}
                      >
                        {showCustomCatInput ? "Cancel new" : "+ Custom category"}
                      </button>
                    </div>
                  </div>
                  <select
                    value={newProdCategory}
                    onChange={(e) => setNewProdCategory(e.target.value)}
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
                  </select>
                </div>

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
                        placeholder="e.g. Luxury Caps"
                        value={customCatName}
                        onChange={(e) => setCustomCatName(e.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label style={{ fontSize: 11.5 }}>Prefix</label>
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

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                  <div className="form-group">
                    <label>
                      Cost price ({currency}) *
                      <small style={{ display: "block" }}>What you bought it</small>
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="e.g. 15000"
                      value={newProdCostNaira}
                      onChange={(e) => setNewProdCostNaira(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>
                      Selling price ({currency}) *
                      <small style={{ display: "block" }}>What you sell it</small>
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="e.g. 28000"
                      value={newProdSellNaira}
                      onChange={(e) => setNewProdSellNaira(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>
                      Count received *
                      <small style={{ display: "block" }}>Stock on hand</small>
                    </label>
                    <input
                      type="number"
                      min="1"
                      placeholder="1"
                      value={newProdQty}
                      onChange={(e) => setNewProdQty(e.target.value)}
                      required
                    />
                  </div>
                </div>

                {Number(newProdSellNaira) > 0 && (
                  <div style={{ background: "#edf7f4", padding: "10px 14px", borderRadius: 6, fontSize: 12, color: "var(--teal-dark)" }}>
                    Profit on this item will be <strong>+{currency} {(Number(newProdSellNaira) - Number(newProdCostNaira || 0)).toLocaleString("en-NG")}</strong> per unit!
                  </div>
                )}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => setShowQuickAddProduct(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={isQuickAdding}
                >
                  {isQuickAdding ? <LoaderCircle className="spin" size={16} /> : <Plus size={16} />}
                  {isQuickAdding ? "Saving…" : "Save & select for this sale"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: EDIT ORDER & SYNC STOCK / CASHBOOK ── */}
      {orderToEdit && workspaceId && (
        <EditOrderModal
          order={orderToEdit}
          products={products}
          customers={customers}
          workspaceId={workspaceId}
          currency={currency}
          onClose={() => setOrderToEdit(null)}
          onSaved={(msg) => {
            setOrderToEdit(null);
            setNotice(msg);
            void loadData();
          }}
        />
      )}

      {/* ── MODAL: DROP / DELETE ORDER ── */}
      {orderToDelete && workspaceId && (
        <DeleteOrderModal
          order={orderToDelete}
          workspaceId={workspaceId}
          currency={currency}
          onClose={() => setOrderToDelete(null)}
          onDeleted={(msg) => {
            setOrderToDelete(null);
            setNotice(msg);
            void loadData();
          }}
        />
      )}
    </AppShell>
  );
}
