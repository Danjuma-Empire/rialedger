import { SupabaseClient } from "@supabase/supabase-js";

export interface BasicOrderItem {
  id?: string;
  item_id: string;
  quantity: number;
  unit_list_price?: number;
  unit_discount?: number;
  unit_sold_price?: number;
  unit_cogs_snapshot?: number;
}

export interface DeletableOrder {
  id: string;
  order_code: string;
  sales_order_items?: BasicOrderItem[];
}

export interface EditableOrderLineInput {
  productId: string;
  quantity: number;
  unitPriceNaira: number;
  unitCostNaira: number;
  discountNaira: number;
}

export interface UpdateOrderPayload {
  orderId: string;
  orderCode: string;
  originalItems: BasicOrderItem[];
  customerId: string | null;
  saleDate: string; // YYYY-MM-DD
  salesChannel: string;
  paymentStatus: "PAID" | "PARTIAL" | "UNPAID";
  amountPaidNaira: number;
  paymentMethod: string;
  notes: string;
  lines: EditableOrderLineInput[];
}

/**
 * Deletes a sales order, cleans up its linked cashbook collections,
 * and optionally restores sold quantities back to catalog inventory.
 */
export async function deleteSalesOrder(
  client: SupabaseClient,
  workspaceId: string,
  order: DeletableOrder,
  restoreStock = true
): Promise<void> {
  // 1. Restore stock_on_hand if requested
  if (restoreStock && order.sales_order_items && order.sales_order_items.length > 0) {
    const qtyByItem = new Map<string, number>();
    for (const line of order.sales_order_items) {
      qtyByItem.set(line.item_id, (qtyByItem.get(line.item_id) || 0) + Number(line.quantity || 0));
    }

    for (const [itemId, qtyToAdd] of qtyByItem.entries()) {
      if (qtyToAdd <= 0) continue;
      const { data: cat } = await client
        .from("catalog_items")
        .select("stock_on_hand")
        .eq("id", itemId)
        .single();

      if (cat) {
        const nextStock = Number(cat.stock_on_hand || 0) + qtyToAdd;
        await client
          .from("catalog_items")
          .update({ stock_on_hand: nextStock })
          .eq("id", itemId);
      }
    }
  }

  // 2. Remove linked cashbook collection entries for this order code
  if (order.order_code) {
    await client
      .from("cashbook_entries")
      .delete()
      .eq("workspace_id", workspaceId)
      .ilike("category", `%(${order.order_code})%`);
  }

  // 3. Explicitly remove sales_order_items first, then delete the sales order
  await client
    .from("sales_order_items")
    .delete()
    .eq("order_id", order.id);

  const { error } = await client
    .from("sales_orders")
    .delete()
    .eq("id", order.id);

  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Updates an existing sales order, replaces its line items,
 * adjusts inventory stock deltas accurately, and re-syncs cashbook collections.
 */
export async function updateSalesOrder(
  client: SupabaseClient,
  workspaceId: string,
  payload: UpdateOrderPayload
): Promise<void> {
  if (payload.lines.length === 0) {
    throw new Error("An order must have at least one product line.");
  }

  // 1. Calculate stock deltas (oldQty - newQty per item_id)
  const oldQtyMap = new Map<string, number>();
  const oldCogsMap = new Map<string, number>();
  for (const item of payload.originalItems) {
    oldQtyMap.set(item.item_id, (oldQtyMap.get(item.item_id) || 0) + Number(item.quantity || 0));
    if (item.unit_cogs_snapshot !== undefined) {
      oldCogsMap.set(item.item_id, Number(item.unit_cogs_snapshot));
    }
  }

  const newQtyMap = new Map<string, number>();
  for (const line of payload.lines) {
    newQtyMap.set(line.productId, (newQtyMap.get(line.productId) || 0) + Number(line.quantity || 0));
  }

  const allItemIds = new Set<string>([...oldQtyMap.keys(), ...newQtyMap.keys()]);
  for (const itemId of allItemIds) {
    const oldQ = oldQtyMap.get(itemId) || 0;
    const newQ = newQtyMap.get(itemId) || 0;
    const delta = oldQ - newQ; // positive => add back to stock; negative => deduct from stock
    if (delta !== 0) {
      const { data: cat } = await client
        .from("catalog_items")
        .select("stock_on_hand")
        .eq("id", itemId)
        .single();
      if (cat) {
        const nextStock = Math.max(0, Number(cat.stock_on_hand || 0) + delta);
        await client
          .from("catalog_items")
          .update({ stock_on_hand: nextStock })
          .eq("id", itemId);
      }
    }
  }

  // 2. Compute new Kobo totals respecting net_total = gross_total - discount_total
  let grossKobo = 0;
  let discountKobo = 0;

  const newOrderItems = payload.lines.map((line) => {
    const qty = Math.max(1, Number(line.quantity || 1));
    const listPriceKobo = Math.max(0, Math.round(Number(line.unitPriceNaira || 0) * 100));
    const lineGrossKobo = qty * listPriceKobo;
    const lineDiscKobo = Math.min(
      lineGrossKobo,
      Math.max(0, Math.round(Number(line.discountNaira || 0) * 100))
    );
    const perUnitDiscKobo = Math.round(lineDiscKobo / qty);
    const soldPriceKobo = Math.max(0, listPriceKobo - perUnitDiscKobo);
    const cogsSnapshot =
      oldCogsMap.get(line.productId) ?? Math.max(0, Math.round(Number(line.unitCostNaira || 0) * 100));

    grossKobo += lineGrossKobo;
    discountKobo += lineDiscKobo;

    return {
      order_id: payload.orderId,
      item_id: line.productId,
      quantity: qty,
      unit_list_price: listPriceKobo,
      unit_discount: lineDiscKobo,
      unit_sold_price: soldPriceKobo,
      unit_cogs_snapshot: cogsSnapshot,
    };
  });

  const netKobo = Math.max(0, grossKobo - discountKobo);
  let paidKobo =
    payload.paymentStatus === "PAID"
      ? netKobo
      : payload.paymentStatus === "UNPAID"
        ? 0
        : Math.min(netKobo, Math.max(0, Math.round(Number(payload.amountPaidNaira || 0) * 100)));

  let finalStatus: "PAID" | "PARTIAL" | "UNPAID" = payload.paymentStatus;
  if (paidKobo >= netKobo && netKobo > 0) {
    finalStatus = "PAID";
    paidKobo = netKobo;
  } else if (paidKobo === 0 && finalStatus === "PARTIAL") {
    finalStatus = "UNPAID";
  }

  // 3. Update sales_orders
  const { error: updErr } = await client
    .from("sales_orders")
    .update({
      customer_id: payload.customerId || null,
      sale_date: `${payload.saleDate}T12:00:00.000Z`,
      sales_channel: payload.salesChannel,
      gross_total: grossKobo,
      discount_total: discountKobo,
      net_total: netKobo,
      payment_status: finalStatus,
      amount_paid: paidKobo,
      notes: payload.notes.trim() || null,
    })
    .eq("id", payload.orderId);

  if (updErr) {
    throw new Error(updErr.message);
  }

  // 4. Replace sales_order_items
  const { error: delItemsErr } = await client
    .from("sales_order_items")
    .delete()
    .eq("order_id", payload.orderId);

  if (delItemsErr) {
    throw new Error(delItemsErr.message);
  }

  const { error: insItemsErr } = await client
    .from("sales_order_items")
    .insert(newOrderItems);

  if (insItemsErr) {
    throw new Error(insItemsErr.message);
  }

  // 5. Re-sync cashbook_entries for this order_code
  await client
    .from("cashbook_entries")
    .delete()
    .eq("workspace_id", workspaceId)
    .ilike("category", `%(${payload.orderCode})%`);

  if (paidKobo > 0) {
    await client.from("cashbook_entries").insert({
      workspace_id: workspaceId,
      entry_date: payload.saleDate,
      entry_type: "OTHER_INCOME",
      category: `Sale Collection (${payload.orderCode})`,
      amount: paidKobo,
      payment_method: payload.paymentMethod || "BANK_TRANSFER",
      notes: `Synced from Order ${payload.orderCode}`,
    });
  }
}

/**
 * Deletes a customer profile safely by either unlinking their past orders (Walk-in)
 * or deleting all their orders (restoring stock and cleaning cashbook).
 */
export async function deleteCustomerRecord(
  client: SupabaseClient,
  workspaceId: string,
  customerId: string,
  mode: "UNLINK_ORDERS" | "DELETE_ORDERS"
): Promise<void> {
  if (mode === "DELETE_ORDERS") {
    const { data: custOrders } = await client
      .from("sales_orders")
      .select("id, order_code, sales_order_items ( id, item_id, quantity )")
      .eq("workspace_id", workspaceId)
      .eq("customer_id", customerId);

    for (const ord of (custOrders ?? []) as unknown as DeletableOrder[]) {
      await deleteSalesOrder(client, workspaceId, ord, true);
    }
  } else {
    const { error: unlinkErr } = await client
      .from("sales_orders")
      .update({ customer_id: null })
      .eq("workspace_id", workspaceId)
      .eq("customer_id", customerId);

    if (unlinkErr) {
      throw new Error(unlinkErr.message);
    }
  }

  const { error: delErr } = await client
    .from("customers")
    .delete()
    .eq("id", customerId);

  if (delErr) {
    throw new Error(delErr.message);
  }
}
