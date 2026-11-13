"use client";

import { ArrowLeft, Download, FileSpreadsheet, FileText, Package, TrendingUp } from "lucide-react";
import Link from "next/link";
import { jsPDF } from "jspdf";
import * as XLSX from "xlsx";

const reportRows = [
  ["Gross sales", "NGN 7,100,000"],
  ["Discounts given", "NGN 125,000"],
  ["Net revenue", "NGN 6,975,000"],
  ["Landed COGS", "NGN 3,105,000"],
  ["Gross profit", "NGN 3,870,000"],
  ["Operating expenses", "NGN 980,000"],
  ["True net profit", "NGN 2,890,000"],
];

const inventoryRows = [
  ["Watches", "42", "NGN 7,140,000", "52.8%"],
  ["Perfumes", "18", "NGN 1,980,000", "47.2%"],
  ["Sunglasses", "11", "NGN 1,430,000", "41.9%"],
  ["Accessories", "7", "NGN 1,900,000", "38.4%"],
];

function downloadWorkbook() {
  const workbook = XLSX.utils.book_new();
  const pnl = XLSX.utils.aoa_to_sheet([["RIA Luxe Investor Report", "October 2026"], ...reportRows]);
  const inventory = XLSX.utils.aoa_to_sheet([["Category", "Units in stock", "Inventory value", "Gross margin"], ...inventoryRows]);
  XLSX.utils.book_append_sheet(workbook, pnl, "P&L Summary");
  XLSX.utils.book_append_sheet(workbook, inventory, "Inventory Valuation");
  XLSX.writeFile(workbook, "ria-luxe-investor-pack.xlsx");
}

function downloadPdf() {
  const pdf = new jsPDF();
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(18);
  pdf.text("RIA Luxe Investor Pack", 20, 24);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.text("Reporting period: October 2026 | Currency: NGN", 20, 32);
  let y = 48;
  reportRows.forEach(([label, amount]) => {
    pdf.text(label, 20, y);
    pdf.text(amount, 125, y);
    y += 9;
  });
  y += 9;
  pdf.setFont("helvetica", "bold");
  pdf.text("Inventory valuation by category", 20, y);
  y += 10;
  pdf.setFont("helvetica", "normal");
  inventoryRows.forEach(([category, units, value, margin]) => {
    pdf.text(`${category}: ${units} units | ${value} | ${margin} margin`, 20, y);
    y += 8;
  });
  pdf.save("ria-luxe-investor-pack.pdf");
}

export default function ReportsPage() {
  return (
    <main className="reports-page">
      <header className="reports-header">
        <Link className="back-link" href="/"><ArrowLeft size={16} /> Back to overview</Link>
        <div className="report-actions"><button className="outline-button" type="button" onClick={downloadPdf}><FileText size={16} /> Download PDF</button><button className="primary-button" type="button" onClick={downloadWorkbook}><FileSpreadsheet size={16} /> Export Excel</button></div>
      </header>
      <section className="report-content">
        <div className="report-title"><div><span className="section-kicker">Investor Export Pack</span><h1>RIA Luxe financial report</h1><p>October 1 - October 31, 2026 &middot; NGN &middot; Prepared for investor review</p></div><div className="report-status"><span>WORKSPACE</span><strong>RIA Luxe</strong></div></div>
        <div className="report-highlights"><div><TrendingUp size={18} /><span>True net profit<strong>NGN 2,890,000</strong></span></div><div><Package size={18} /><span>Units sold<strong>186 units</strong></span></div><div><Download size={18} /><span>Gross margin<strong>44.6%</strong></span></div></div>
        <div className="report-grid"><article className="report-panel"><div className="report-panel-heading"><div><h2>Profit & loss</h2><p>Revenue separated from equity and operating costs</p></div><span>NGN</span></div><div className="report-table">{reportRows.map(([label, amount], index) => <div className={index === reportRows.length - 1 ? "total-row" : ""} key={label}><span>{label}</span><strong>{amount}</strong></div>)}</div></article><article className="report-panel"><div className="report-panel-heading"><div><h2>Inventory valuation</h2><p>Current stock at weighted average landed cost</p></div><span>WAC</span></div><div className="report-table inventory-table"><div className="table-head"><span>Category</span><span>Units</span><span>Value</span><span>Margin</span></div>{inventoryRows.map(([category, units, value, margin]) => <div key={category}><span>{category}</span><span>{units}</span><strong>{value}</strong><span>{margin}</span></div>)}</div><div className="report-note"><strong>NGN 12,450,000</strong><span>Total inventory value across 78 units</span></div></article></div>
        <section className="report-footer"><div><h2>Included in this pack</h2><p>Cash flow summary, unit economics, discount leakage, accounts receivable, category performance, procurement detail, and inventory risk are included in the live report contract.</p></div><span>Generated from workspace-scoped records</span></section>
      </section>
    </main>
  );
}
