"use client";

import React from "react";
import { ReceiptPayload } from "../lib/receipts";

interface StandardReceiptProps {
  payload: ReceiptPayload;
}

export default function StandardReceipt({ payload }: StandardReceiptProps) {
  const balanceDue = Math.max(0, payload.netTotalNaira - payload.amountPaidNaira);
  const currency = payload.currency || "NGN";

  const isProforma = payload.documentType === "PROFORMA";
  const statusBadge = isProforma
    ? { label: "PROFORMA QUOTE", bg: "#dbeafe", color: "#1e40af", border: "#bfdbfe" }
    : payload.paymentStatus === "PAID"
      ? { label: "PAID IN FULL", bg: "#d1fae5", color: "#065f46", border: "#a7f3d0" }
      : payload.paymentStatus === "PARTIAL"
        ? { label: "PARTIAL PAYMENT", bg: "#fef3c7", color: "#92400e", border: "#fde68a" }
        : { label: "UNPAID INVOICE", bg: "#fee2e2", color: "#991b1b", border: "#fecaca" };

  return (
    <div
      style={{
        background: "#ffffff",
        border: "1px solid #dedad0",
        borderRadius: 10,
        overflow: "hidden",
        boxShadow: "0 4px 18px rgba(23, 33, 31, 0.06)",
        marginBottom: 16,
      }}
    >
      {/* Top Dark Header */}
      <div
        style={{
          background: "#17211f",
          color: "#ffffff",
          padding: "18px 20px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 20, fontWeight: 700, lineHeight: 1.2 }}>
            {payload.businessName || "RIA Ledger"}
          </div>
          <div
            style={{
              color: "#b7eee5",
              fontSize: 10.5,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              marginTop: 4,
            }}
          >
            {isProforma ? "Proforma Invoice / Quote" : "Official Sales Receipt"}
          </div>
        </div>
        <div style={{ textAlign: "right", fontSize: 12.5 }}>
          <div style={{ fontWeight: 700, fontSize: 14 }}>#{payload.orderCode}</div>
          <div style={{ color: "#dce6e3", marginTop: 2 }}>Date: {payload.saleDate.slice(0, 10)}</div>
          {payload.channel && (
            <div style={{ color: "#b7eee5", fontSize: 11.5, marginTop: 1 }}>
              {payload.channel.replace(/_/g, " ")}
            </div>
          )}
        </div>
      </div>

      {/* Billed To & Payment Status Metadata */}
      <div
        style={{
          background: "#faf9f6",
          borderBottom: "1px solid #dedad0",
          padding: "14px 20px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div>
          <div
            style={{
              fontSize: 10,
              textTransform: "uppercase",
              letterSpacing: "0.07em",
              color: "#67756f",
              fontWeight: 700,
              marginBottom: 3,
            }}
          >
            Billed To
          </div>
          <div style={{ fontWeight: 700, fontSize: 14.5, color: "#17211f" }}>
            {payload.customerName || "Walk-in Customer"}
          </div>
          <div style={{ fontSize: 12, color: "#52605a", marginTop: 2 }}>
            {payload.customerPhone ? `Tel: ${payload.customerPhone}` : "No phone on file"}
          </div>
        </div>

        <div style={{ textAlign: "right" }}>
          <div
            style={{
              fontSize: 10,
              textTransform: "uppercase",
              letterSpacing: "0.07em",
              color: "#67756f",
              fontWeight: 700,
              marginBottom: 4,
            }}
          >
            Payment Status
          </div>
          <span
            style={{
              display: "inline-block",
              padding: "3px 10px",
              borderRadius: 999,
              fontSize: 11,
              fontWeight: 700,
              background: statusBadge.bg,
              color: statusBadge.color,
              border: `1px solid ${statusBadge.border}`,
            }}
          >
            {statusBadge.label}
          </span>
          {payload.paymentMethod && (
            <div style={{ fontSize: 11.5, color: "#52605a", marginTop: 4 }}>
              Method: {payload.paymentMethod.replace(/_/g, " ")}
            </div>
          )}
        </div>
      </div>

      {/* Itemized Table */}
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
          <thead>
            <tr style={{ background: "#f3f1ea", borderBottom: "1px solid #dedad0" }}>
              <th
                style={{
                  textAlign: "left",
                  padding: "9px 14px",
                  fontSize: 10.5,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "#67756f",
                }}
              >
                Item
              </th>
              <th
                style={{
                  textAlign: "right",
                  padding: "9px 10px",
                  fontSize: 10.5,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "#67756f",
                }}
              >
                Qty
              </th>
              <th
                style={{
                  textAlign: "right",
                  padding: "9px 10px",
                  fontSize: 10.5,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "#67756f",
                }}
              >
                Rate
              </th>
              <th
                style={{
                  textAlign: "right",
                  padding: "9px 10px",
                  fontSize: 10.5,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "#67756f",
                }}
              >
                Disc.
              </th>
              <th
                style={{
                  textAlign: "right",
                  padding: "9px 14px",
                  fontSize: 10.5,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "#67756f",
                }}
              >
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {payload.items.map((item, idx) => {
              const disc = item.discountNaira || 0;
              const lineNet = Math.max(0, item.quantity * item.unitPriceNaira - disc);
              return (
                <tr key={idx} style={{ borderBottom: "1px solid #eeeae0" }}>
                  <td style={{ padding: "10px 14px", color: "#17211f" }}>
                    <div style={{ fontWeight: 600 }}>{item.name}</div>
                    {item.sku && <div style={{ fontSize: 11, color: "#67756f" }}>SKU: {item.sku}</div>}
                  </td>
                  <td style={{ padding: "10px 10px", textAlign: "right", color: "#17211f" }}>{item.quantity}</td>
                  <td style={{ padding: "10px 10px", textAlign: "right", color: "#52605a" }}>
                    {currency} {item.unitPriceNaira.toLocaleString("en-NG")}
                  </td>
                  <td style={{ padding: "10px 10px", textAlign: "right", color: disc > 0 ? "#b45309" : "#9aa4a0" }}>
                    {disc > 0 ? `-${currency} ${disc.toLocaleString("en-NG")}` : "—"}
                  </td>
                  <td style={{ padding: "10px 14px", textAlign: "right", fontWeight: 700, color: "#17211f" }}>
                    {currency} {lineNet.toLocaleString("en-NG")}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Totals Breakdown */}
      <div style={{ padding: "14px 20px", display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 180px", fontSize: 12, color: "#52605a" }}>
          {payload.notes ? (
            <div>
              <strong style={{ color: "#17211f" }}>Notes:</strong> {payload.notes}
            </div>
          ) : null}
        </div>
        <div style={{ width: "100%", maxWidth: 250, marginLeft: "auto" }}>
          {payload.discountTotalNaira > 0 && (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, padding: "3px 0", color: "#52605a" }}>
                <span>Subtotal</span>
                <span>{currency} {payload.grossTotalNaira.toLocaleString("en-NG")}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, padding: "3px 0", color: "#b45309" }}>
                <span>Discount</span>
                <span>-{currency} {payload.discountTotalNaira.toLocaleString("en-NG")}</span>
              </div>
            </>
          )}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 14.5,
              fontWeight: 700,
              color: "#17211f",
              borderTop: "1px solid #dedad0",
              marginTop: 5,
              paddingTop: 7,
            }}
          >
            <span>Total Amount</span>
            <span>{currency} {payload.netTotalNaira.toLocaleString("en-NG")}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, padding: "4px 0", color: "#0f766e", fontWeight: 600 }}>
            <span>Amount Paid</span>
            <span>{currency} {payload.amountPaidNaira.toLocaleString("en-NG")}</span>
          </div>
          {balanceDue > 0 && (
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "4px 0", color: "#b91c1c", fontWeight: 700 }}>
              <span>Balance Due</span>
              <span>{currency} {balanceDue.toLocaleString("en-NG")}</span>
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <div
        style={{
          background: "#faf9f6",
          borderTop: "1px solid #dedad0",
          padding: "12px 20px",
          textAlign: "center",
          fontSize: 11.5,
          color: "#67756f",
        }}
      >
        <div style={{ fontWeight: 600, color: "#17211f", marginBottom: 2 }}>
          Thank you for shopping with {payload.businessName || "us"}!
        </div>
        <div>Official receipt for Order #{payload.orderCode} · Powered by RIA Ledger</div>
      </div>
    </div>
  );
}
