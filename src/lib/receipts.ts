import { jsPDF } from "jspdf";

export interface ReceiptLineItem {
  name: string;
  sku?: string;
  quantity: number;
  unitPriceNaira: number;
  discountNaira?: number;
}

export interface ReceiptPayload {
  businessName: string;
  orderCode: string;
  saleDate: string; // YYYY-MM-DD
  currency: string;
  customerName?: string | null;
  customerPhone?: string | null;
  channel?: string;
  paymentStatus: "PAID" | "PARTIAL" | "UNPAID" | string;
  paymentMethod?: string;
  grossTotalNaira: number;
  discountTotalNaira: number;
  netTotalNaira: number;
  amountPaidNaira: number;
  items: ReceiptLineItem[];
  notes?: string | null;
}

export function formatPhoneForWhatsApp(phone?: string | null): string {
  if (!phone) return "";
  const digits = phone.replace(/[^0-9]/g, "");
  if (!digits) return "";
  // Common Nigerian local number pattern: 080..., 081..., 090..., 070... (11 digits) -> 234...
  if (digits.length === 11 && digits.startsWith("0")) {
    return `234${digits.slice(1)}`;
  }
  return digits;
}

export function openWhatsAppWithText(text: string, phone?: string | null): void {
  const formatted = formatPhoneForWhatsApp(phone);
  const encoded = encodeURIComponent(text);
  const url = formatted ? `https://wa.me/${formatted}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
  window.open(url, "_blank", "noopener,noreferrer");
}

function formatMoney(naira: number, currency = "NGN") {
  return `${currency} ${naira.toLocaleString("en-NG", { minimumFractionDigits: 0 })}`;
}

export function buildWhatsAppReceiptText(payload: ReceiptPayload): string {
  const balanceDue = Math.max(0, payload.netTotalNaira - payload.amountPaidNaira);
  const statusLabel =
    payload.paymentStatus === "PAID"
      ? "✅ PAID IN FULL"
      : payload.paymentStatus === "PARTIAL"
        ? "⏳ PARTIAL PAYMENT"
        : "🧾 UNPAID INVOICE";

  const itemLines = payload.items.map((item, idx) => {
    const lineNet = Math.max(0, item.quantity * item.unitPriceNaira - (item.discountNaira || 0));
    return `${idx + 1}. *${item.name}*${item.sku ? ` (${item.sku})` : ""}\n   ${item.quantity} × ${formatMoney(item.unitPriceNaira, payload.currency)} = *${formatMoney(lineNet, payload.currency)}*`;
  });

  const parts: string[] = [
    `✨ *${payload.businessName.toUpperCase()}* — Official Receipt`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `🧾 Order: *#${payload.orderCode}*`,
    `📅 Date: ${payload.saleDate.slice(0, 10)}`,
    payload.customerName ? `👤 Customer: *${payload.customerName}*` : `👤 Customer: Walk-in Buyer`,
    `💳 Status: ${statusLabel}`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `*ITEMS PURCHASED:*`,
    ...itemLines,
    `━━━━━━━━━━━━━━━━━━━━`,
  ];

  if (payload.discountTotalNaira > 0) {
    parts.push(`Subtotal: ${formatMoney(payload.grossTotalNaira, payload.currency)}`);
    parts.push(`Discount: -${formatMoney(payload.discountTotalNaira, payload.currency)}`);
  }

  parts.push(`*Total Amount: ${formatMoney(payload.netTotalNaira, payload.currency)}*`);
  parts.push(`Amount Paid: ${formatMoney(payload.amountPaidNaira, payload.currency)}`);

  if (balanceDue > 0) {
    parts.push(`*Balance Due: ${formatMoney(balanceDue, payload.currency)}*`);
  }

  if (payload.notes) {
    parts.push(`📝 Note: ${payload.notes}`);
  }

  parts.push(`━━━━━━━━━━━━━━━━━━━━`);
  parts.push(`Thank you for shopping with *${payload.businessName}*! 🙏`);

  return parts.join("\n");
}

export function buildWhatsAppDebtReminderText(payload: ReceiptPayload): string {
  const balanceDue = Math.max(0, payload.netTotalNaira - payload.amountPaidNaira);
  const firstName = payload.customerName ? payload.customerName.split(" ")[0] : "there";
  const itemsPreview = payload.items.map((i) => `${i.quantity}× ${i.name}`).join(", ");

  return [
    `Hello ${firstName}, warm greetings from *${payload.businessName}*! 👋`,
    ``,
    `This is a gentle reminder regarding your order *#${payload.orderCode}* (${payload.saleDate.slice(0, 10)}).`,
    itemsPreview ? `Items: ${itemsPreview}` : "",
    ``,
    `• Order Total: ${formatMoney(payload.netTotalNaira, payload.currency)}`,
    `• Amount Paid: ${formatMoney(payload.amountPaidNaira, payload.currency)}`,
    `• *Outstanding Balance: ${formatMoney(balanceDue, payload.currency)}*`,
    ``,
    `Please let us know once transfer is made so we can update your receipt. Thank you for your patronage! 🙏`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function downloadReceiptPdf(payload: ReceiptPayload): void {
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const balanceDue = Math.max(0, payload.netTotalNaira - payload.amountPaidNaira);

  // Header band
  pdf.setFillColor(23, 33, 31); // #17211f
  pdf.rect(0, 0, 210, 38, "F");

  pdf.setTextColor(255, 255, 255);
  pdf.setFont("times", "bold");
  pdf.setFontSize(22);
  pdf.text(payload.businessName || "RIA Ledger", 18, 18);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(183, 238, 229);
  pdf.text("OFFICIAL SALES RECEIPT & INVOICE", 18, 26);

  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.text(`#${payload.orderCode}`, 192, 18, { align: "right" });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9.5);
  pdf.text(`Date: ${payload.saleDate.slice(0, 10)}`, 192, 26, { align: "right" });

  let y = 52;
  pdf.setTextColor(23, 33, 31);

  // Customer & Payment Info columns
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.setTextColor(103, 117, 111);
  pdf.text("BILLED TO", 18, y);
  pdf.text("PAYMENT STATUS", 125, y);

  y += 6;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.setTextColor(23, 33, 31);
  pdf.text(payload.customerName || "Walk-in Customer", 18, y);

  pdf.setFontSize(11);
  if (payload.paymentStatus === "PAID") {
    pdf.setTextColor(15, 118, 110);
    pdf.text("PAID IN FULL", 125, y);
  } else if (payload.paymentStatus === "PARTIAL") {
    pdf.setTextColor(180, 83, 9);
    pdf.text("PARTIAL PAYMENT", 125, y);
  } else {
    pdf.setTextColor(185, 28, 28);
    pdf.text("UNPAID INVOICE", 125, y);
  }

  y += 5;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9.5);
  pdf.setTextColor(103, 117, 111);
  if (payload.customerPhone) {
    pdf.text(`Phone: ${payload.customerPhone}`, 18, y);
  }
  if (payload.channel) {
    pdf.text(`Channel: ${payload.channel.replace(/_/g, " ")}`, 125, y);
  }

  y += 12;

  // Table header
  pdf.setFillColor(247, 245, 239);
  pdf.rect(18, y, 174, 9, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.setTextColor(103, 117, 111);
  pdf.text("ITEM", 22, y + 6);
  pdf.text("QTY", 118, y + 6, { align: "right" });
  pdf.text("UNIT PRICE", 150, y + 6, { align: "right" });
  pdf.text("TOTAL", 188, y + 6, { align: "right" });

  y += 14;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(23, 33, 31);

  for (const item of payload.items) {
    if (y > 255) {
      pdf.addPage();
      y = 20;
    }
    const lineTotal = Math.max(0, item.quantity * item.unitPriceNaira - (item.discountNaira || 0));
    const title = item.sku ? `${item.name} (${item.sku})` : item.name;
    pdf.text(title.slice(0, 48), 22, y);
    pdf.text(String(item.quantity), 118, y, { align: "right" });
    pdf.text(formatMoney(item.unitPriceNaira, payload.currency), 150, y, { align: "right" });
    pdf.setFont("helvetica", "bold");
    pdf.text(formatMoney(lineTotal, payload.currency), 188, y, { align: "right" });
    pdf.setFont("helvetica", "normal");

    y += 4;
    pdf.setDrawColor(240, 238, 232);
    pdf.line(18, y, 192, y);
    y += 7;
  }

  y += 4;
  pdf.setDrawColor(222, 218, 208);
  pdf.line(115, y, 192, y);
  y += 8;

  const summaryRow = (label: string, val: string, bold = false, accent = false) => {
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(bold ? 11.5 : 10);
    pdf.setTextColor(accent ? 15 : 23, accent ? 118 : 33, accent ? 110 : 31);
    pdf.text(label, 120, y);
    pdf.text(val, 188, y, { align: "right" });
    y += 7;
  };

  if (payload.discountTotalNaira > 0) {
    summaryRow("Subtotal", formatMoney(payload.grossTotalNaira, payload.currency));
    summaryRow("Discount", `-${formatMoney(payload.discountTotalNaira, payload.currency)}`);
  }

  summaryRow("Total Amount", formatMoney(payload.netTotalNaira, payload.currency), true);
  summaryRow("Amount Paid", formatMoney(payload.amountPaidNaira, payload.currency), false, true);

  if (balanceDue > 0) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.setTextColor(185, 28, 28);
    pdf.text("Balance Due", 120, y);
    pdf.text(formatMoney(balanceDue, payload.currency), 188, y, { align: "right" });
    y += 8;
  }

  if (payload.notes) {
    y += 6;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9.5);
    pdf.setTextColor(103, 117, 111);
    pdf.text(`Notes: ${payload.notes}`, 18, y);
  }

  // Footer
  pdf.setFont("helvetica", "italic");
  pdf.setFontSize(9.5);
  pdf.setTextColor(103, 117, 111);
  pdf.text(`Thank you for your business with ${payload.businessName}.`, 105, 280, { align: "center" });

  pdf.save(`Receipt-${payload.orderCode}.pdf`);
}
