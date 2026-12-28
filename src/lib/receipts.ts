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
  documentType?: "RECEIPT" | "PROFORMA";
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
  const isProforma = payload.documentType === "PROFORMA";
  const balanceDue = Math.max(0, payload.netTotalNaira - payload.amountPaidNaira);
  const statusLabel = isProforma
    ? "📄 PROFORMA QUOTE (UNPAID)"
    : payload.paymentStatus === "PAID"
      ? "✅ PAID IN FULL"
      : payload.paymentStatus === "PARTIAL"
        ? "⏳ PARTIAL PAYMENT"
        : "🧾 UNPAID INVOICE";

  const itemLines = payload.items.map((item, idx) => {
    const lineNet = Math.max(0, item.quantity * item.unitPriceNaira - (item.discountNaira || 0));
    return `${idx + 1}. *${item.name}*${item.sku ? ` (${item.sku})` : ""}\n   ${item.quantity} × ${formatMoney(item.unitPriceNaira, payload.currency)} = *${formatMoney(lineNet, payload.currency)}*`;
  });

  const parts: string[] = [
    `✨ *${payload.businessName.toUpperCase()}* — ${isProforma ? "Proforma Invoice / Quote" : "Official Receipt"}`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `🧾 ${isProforma ? "Quote" : "Order"}: *#${payload.orderCode}*`,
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
  const businessName = (payload.businessName || "RIA Ledger").trim();
  const marginX = 16;
  const pageWidth = 210;
  const contentWidth = pageWidth - marginX * 2; // 178mm

  const isProforma = payload.documentType === "PROFORMA";
  const statusMeta = isProforma
    ? { label: "PROFORMA QUOTE", fill: [219, 234, 254] as const, text: [30, 64, 175] as const }
    : payload.paymentStatus === "PAID"
      ? { label: "PAID IN FULL", fill: [209, 250, 229] as const, text: [6, 95, 70] as const }
      : payload.paymentStatus === "PARTIAL"
        ? { label: "PARTIAL PAYMENT", fill: [254, 243, 199] as const, text: [146, 64, 14] as const }
        : { label: "UNPAID INVOICE", fill: [254, 226, 226] as const, text: [153, 27, 27] as const };

  // 1. Top Header Band
  pdf.setFillColor(23, 33, 31); // #17211f
  pdf.rect(0, 0, pageWidth, 40, "F");

  pdf.setTextColor(255, 255, 255);
  pdf.setFont("times", "bold");
  pdf.setFontSize(22);
  pdf.text(businessName, marginX, 18);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9.5);
  pdf.setTextColor(183, 238, 229);
  pdf.text(isProforma ? "PROFORMA INVOICE / QUOTATION" : "OFFICIAL SALES RECEIPT", marginX, 26);

  // Right side header metadata
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.text(`Receipt #${payload.orderCode}`, pageWidth - marginX, 17, { align: "right" });

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9.5);
  pdf.setTextColor(220, 230, 227);
  pdf.text(`Issue Date: ${payload.saleDate.slice(0, 10)}`, pageWidth - marginX, 24, { align: "right" });
  if (payload.channel) {
    pdf.text(`Channel: ${payload.channel.replace(/_/g, " ")}`, pageWidth - marginX, 30, { align: "right" });
  }

  let y = 50;

  // 2. Framed Customer & Payment Summary Box
  pdf.setFillColor(250, 249, 246);
  pdf.setDrawColor(229, 225, 216);
  pdf.roundedRect(marginX, y, contentWidth, 28, 2, 2, "FD");

  // Left: Billed To
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(103, 117, 111);
  pdf.text("BILLED TO", marginX + 5, y + 7);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11.5);
  pdf.setTextColor(23, 33, 31);
  pdf.text(payload.customerName || "Walk-in Customer", marginX + 5, y + 14);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(82, 96, 90);
  pdf.text(payload.customerPhone ? `Tel: ${payload.customerPhone}` : "No phone on file", marginX + 5, y + 21);

  // Right: Payment Status Pill & Method
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(103, 117, 111);
  pdf.text("PAYMENT STATUS", pageWidth - marginX - 5, y + 7, { align: "right" });

  const pillWidth = 42;
  const pillX = pageWidth - marginX - 5 - pillWidth;
  pdf.setFillColor(statusMeta.fill[0], statusMeta.fill[1], statusMeta.fill[2]);
  pdf.roundedRect(pillX, y + 9.5, pillWidth, 7, 1.5, 1.5, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(statusMeta.text[0], statusMeta.text[1], statusMeta.text[2]);
  pdf.text(statusMeta.label, pillX + pillWidth / 2, y + 14.3, { align: "center" });

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(82, 96, 90);
  const methodLabel = payload.paymentMethod ? payload.paymentMethod.replace(/_/g, " ") : "Recorded";
  pdf.text(`Method: ${methodLabel}`, pageWidth - marginX - 5, y + 22, { align: "right" });

  y += 37;

  // 3. Itemized Table Header
  const colItemX = marginX + 3;
  const colQtyX = 114;
  const colPriceX = 142;
  const colDiscX = 166;
  const colTotalX = pageWidth - marginX - 3;

  const drawTableHeader = (topY: number) => {
    pdf.setFillColor(23, 33, 31);
    pdf.rect(marginX, topY, contentWidth, 9, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(255, 255, 255);
    pdf.text("ITEM / DESCRIPTION", colItemX, topY + 6);
    pdf.text("QTY", colQtyX, topY + 6, { align: "right" });
    pdf.text("RATE", colPriceX, topY + 6, { align: "right" });
    pdf.text("DISC.", colDiscX, topY + 6, { align: "right" });
    pdf.text("AMOUNT", colTotalX, topY + 6, { align: "right" });
  };

  drawTableHeader(y);
  y += 13;

  // 4. Item Rows
  payload.items.forEach((item, idx) => {
    const title = item.sku ? `${item.name} (${item.sku})` : item.name;
    const wrappedTitle = pdf.splitTextToSize(title, 84) as string[];
    const rowHeight = Math.max(8, wrappedTitle.length * 4.8 + 3);

    if (y + rowHeight > 245) {
      pdf.addPage();
      y = 20;
      drawTableHeader(y);
      y += 13;
    }

    if (idx % 2 === 1) {
      pdf.setFillColor(249, 248, 245);
      pdf.rect(marginX, y - 4.5, contentWidth, rowHeight, "F");
    }

    const lineDisc = item.discountNaira || 0;
    const lineTotal = Math.max(0, item.quantity * item.unitPriceNaira - lineDisc);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9.5);
    pdf.setTextColor(23, 33, 31);
    pdf.text(wrappedTitle, colItemX, y);

    pdf.text(String(item.quantity), colQtyX, y, { align: "right" });
    pdf.text(formatMoney(item.unitPriceNaira, payload.currency), colPriceX, y, { align: "right" });
    pdf.setTextColor(lineDisc > 0 ? 180 : 140, lineDisc > 0 ? 83 : 145, lineDisc > 0 ? 9 : 142);
    pdf.text(lineDisc > 0 ? `-${formatMoney(lineDisc, payload.currency)}` : "—", colDiscX, y, { align: "right" });

    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(23, 33, 31);
    pdf.text(formatMoney(lineTotal, payload.currency), colTotalX, y, { align: "right" });

    pdf.setDrawColor(234, 231, 224);
    pdf.line(marginX, y + rowHeight - 4.5, marginX + contentWidth, y + rowHeight - 4.5);
    y += rowHeight;
  });

  if (y > 235) {
    pdf.addPage();
    y = 24;
  }

  y += 6;

  // 5. Right-aligned Financial Summary Card
  const boxWidth = 84;
  const boxX = marginX + contentWidth - boxWidth;
  const summaryRows: Array<{ label: string; value: string; bold?: boolean; color?: [number, number, number] }> = [];

  if (payload.discountTotalNaira > 0) {
    summaryRows.push({ label: "Subtotal", value: formatMoney(payload.grossTotalNaira, payload.currency) });
    summaryRows.push({
      label: "Total Discount",
      value: `-${formatMoney(payload.discountTotalNaira, payload.currency)}`,
      color: [180, 83, 9],
    });
  }

  summaryRows.push({
    label: "Total Amount",
    value: formatMoney(payload.netTotalNaira, payload.currency),
    bold: true,
    color: [23, 33, 31],
  });
  summaryRows.push({
    label: "Amount Paid",
    value: formatMoney(payload.amountPaidNaira, payload.currency),
    color: [15, 118, 110],
  });
  summaryRows.push({
    label: "Balance Due",
    value: formatMoney(balanceDue, payload.currency),
    bold: true,
    color: balanceDue > 0 ? [185, 28, 28] : [103, 117, 111],
  });

  const boxHeight = summaryRows.length * 7.5 + 8;
  pdf.setFillColor(250, 249, 246);
  pdf.setDrawColor(222, 218, 208);
  pdf.roundedRect(boxX, y, boxWidth, boxHeight, 2, 2, "FD");

  let sy = y + 7.5;
  for (const row of summaryRows) {
    pdf.setFont("helvetica", row.bold ? "bold" : "normal");
    pdf.setFontSize(row.bold ? 10.5 : 9.5);
    const [r, g, b] = row.color || [82, 96, 90];
    pdf.setTextColor(r, g, b);
    pdf.text(row.label, boxX + 5, sy);
    pdf.text(row.value, boxX + boxWidth - 5, sy, { align: "right" });
    sy += 7.5;
  }

  // Optional Notes on the left beside totals
  if (payload.notes) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(103, 117, 111);
    pdf.text("NOTES", marginX, y + 5);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(60, 72, 68);
    const wrappedNotes = pdf.splitTextToSize(payload.notes, contentWidth - boxWidth - 8) as string[];
    pdf.text(wrappedNotes, marginX, y + 11);
  }

  // 6. Standard Footer
  pdf.setDrawColor(222, 218, 208);
  pdf.line(marginX, 270, marginX + contentWidth, 270);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9.5);
  pdf.setTextColor(23, 33, 31);
  pdf.text(`Thank you for shopping with ${businessName}!`, pageWidth / 2, 277, { align: "center" });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(120, 130, 126);
  pdf.text(`Official receipt for Order #${payload.orderCode} · Powered by RIA Ledger`, pageWidth / 2, 283, {
    align: "center",
  });

  pdf.save(`${isProforma ? "Quote" : "Receipt"}-${payload.orderCode}.pdf`);
}

export function printReceipt(payload: ReceiptPayload): void {
  const balanceDue = Math.max(0, payload.netTotalNaira - payload.amountPaidNaira);
  const statusLabel =
    payload.paymentStatus === "PAID"
      ? "PAID IN FULL"
      : payload.paymentStatus === "PARTIAL"
        ? "PARTIAL PAYMENT"
        : "UNPAID INVOICE";

  const rowsHtml = payload.items
    .map((item) => {
      const disc = item.discountNaira || 0;
      const lineNet = Math.max(0, item.quantity * item.unitPriceNaira - disc);
      return `
        <tr>
          <td>
            <div style="font-weight:600;">${escapeHtml(item.name)}</div>
            ${item.sku ? `<div style="font-size:11px;color:#66756f;">SKU: ${escapeHtml(item.sku)}</div>` : ""}
          </td>
          <td style="text-align:right;">${item.quantity}</td>
          <td style="text-align:right;">${formatMoney(item.unitPriceNaira, payload.currency)}</td>
          <td style="text-align:right;">${disc > 0 ? `-${formatMoney(disc, payload.currency)}` : "—"}</td>
          <td style="text-align:right;font-weight:600;">${formatMoney(lineNet, payload.currency)}</td>
        </tr>
      `;
    })
    .join("");

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Receipt #${escapeHtml(payload.orderCode)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #17211f; margin: 0; padding: 28px; }
    .receipt { max-width: 720px; margin: 0 auto; border: 1px solid #dedad0; border-radius: 10px; overflow: hidden; }
    .header { background: #17211f; color: #fff; padding: 22px 26px; display: flex; justify-content: space-between; align-items: flex-start; }
    .brand { font-family: Georgia, serif; font-size: 24px; font-weight: 700; margin: 0 0 4px; }
    .sub { color: #b7eee5; font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; }
    .meta-grid { display: flex; justify-content: space-between; gap: 16px; padding: 18px 26px; background: #faf9f6; border-bottom: 1px solid #dedad0; }
    .label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: #67756f; font-weight: 700; margin-bottom: 4px; }
    .badge { display: inline-block; padding: 3px 9px; border-radius: 999px; font-size: 11px; font-weight: 700; background: ${payload.paymentStatus === "PAID" ? "#d1fae5" : payload.paymentStatus === "PARTIAL" ? "#fef3c7" : "#fee2e2"}; color: ${payload.paymentStatus === "PAID" ? "#065f46" : payload.paymentStatus === "PARTIAL" ? "#92400e" : "#991b1b"}; }
    table { width: 100%; border-collapse: collapse; }
    th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #67756f; background: #f3f1ea; padding: 10px 14px; border-bottom: 1px solid #dedad0; }
    td { padding: 11px 14px; font-size: 13px; border-bottom: 1px solid #eeeae0; vertical-align: top; }
    .totals { width: 280px; margin-left: auto; padding: 18px 26px; }
    .trow { display: flex; justify-content: space-between; font-size: 13px; padding: 4px 0; }
    .trow.big { font-size: 15px; font-weight: 700; border-top: 1px solid #dedad0; margin-top: 6px; padding-top: 8px; }
    .footer { text-align: center; padding: 16px 26px; background: #faf9f6; border-top: 1px solid #dedad0; font-size: 12px; color: #67756f; }
    @media print { body { padding: 0; } .receipt { border: none; } }
  </style>
</head>
<body>
  <div class="receipt">
    <div class="header">
      <div>
        <div class="brand">${escapeHtml(payload.businessName || "RIA Ledger")}</div>
        <div class="sub">Official Sales Receipt</div>
      </div>
      <div style="text-align:right;font-size:13px;">
        <div style="font-weight:700;font-size:15px;">#${escapeHtml(payload.orderCode)}</div>
        <div style="color:#dce6e3;margin-top:3px;">Date: ${escapeHtml(payload.saleDate.slice(0, 10))}</div>
        ${payload.channel ? `<div style="color:#dce6e3;font-size:12px;">Channel: ${escapeHtml(payload.channel.replace(/_/g, " "))}</div>` : ""}
      </div>
    </div>
    <div class="meta-grid">
      <div>
        <div class="label">Billed To</div>
        <div style="font-weight:700;font-size:15px;">${escapeHtml(payload.customerName || "Walk-in Customer")}</div>
        <div style="font-size:12.5px;color:#52605a;">${payload.customerPhone ? `Tel: ${escapeHtml(payload.customerPhone)}` : "No phone on file"}</div>
      </div>
      <div style="text-align:right;">
        <div class="label">Payment Status</div>
        <div class="badge">${statusLabel}</div>
        ${payload.paymentMethod ? `<div style="font-size:12px;color:#52605a;margin-top:4px;">Method: ${escapeHtml(payload.paymentMethod.replace(/_/g, " "))}</div>` : ""}
      </div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Item</th>
          <th style="text-align:right;">Qty</th>
          <th style="text-align:right;">Rate</th>
          <th style="text-align:right;">Disc.</th>
          <th style="text-align:right;">Amount</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="totals">
      ${payload.discountTotalNaira > 0 ? `<div class="trow"><span>Subtotal</span><span>${formatMoney(payload.grossTotalNaira, payload.currency)}</span></div><div class="trow" style="color:#b45309;"><span>Discount</span><span>-${formatMoney(payload.discountTotalNaira, payload.currency)}</span></div>` : ""}
      <div class="trow big"><span>Total Amount</span><span>${formatMoney(payload.netTotalNaira, payload.currency)}</span></div>
      <div class="trow" style="color:#0f766e;"><span>Amount Paid</span><span>${formatMoney(payload.amountPaidNaira, payload.currency)}</span></div>
      ${balanceDue > 0 ? `<div class="trow" style="color:#b91c1c;font-weight:700;"><span>Balance Due</span><span>${formatMoney(balanceDue, payload.currency)}</span></div>` : ""}
    </div>
    ${payload.notes ? `<div style="padding:0 26px 16px;font-size:12.5px;color:#52605a;"><strong>Notes:</strong> ${escapeHtml(payload.notes)}</div>` : ""}
    <div class="footer">
      <div style="font-weight:600;color:#17211f;margin-bottom:3px;">Thank you for shopping with ${escapeHtml(payload.businessName || "us")}!</div>
      <div>Official receipt for Order #${escapeHtml(payload.orderCode)} · Powered by RIA Ledger</div>
    </div>
  </div>
</body>
</html>`;

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    iframe.contentWindow?.focus();
    setTimeout(() => {
      iframe.contentWindow?.print();
      setTimeout(() => iframe.remove(), 1000);
    }, 250);
  } else {
    iframe.remove();
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
