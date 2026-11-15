"use client";

import { ArrowLeft, Download, FileSpreadsheet, FileText, Package, TrendingUp } from "lucide-react";
import Link from "next/link";
import { jsPDF } from "jspdf";
import * as XLSX from "xlsx";

const reportRows: [string, string][] = [];
const inventoryRows: [string, string, string, string][] = [];

function downloadWorkbook() {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["RIA Ledger Investor Report"], ["No workspace records available yet"]]), "P&L Summary");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["Category", "Units", "Value", "Margin"]]), "Inventory Valuation");
  XLSX.writeFile(workbook, "ria-ledger-investor-pack.xlsx");
}

function downloadPdf() {
  const pdf = new jsPDF();
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(18);
  pdf.text("RIA Ledger Investor Pack", 20, 24);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.text("No workspace records available yet.", 20, 34);
  pdf.text("Record sales, procurement, inventory, and cashbook activity to populate this report.", 20, 43);
  pdf.save("ria-ledger-investor-pack.pdf");
}

export default function ReportsPage() {
  return <main className="reports-page"><header className="reports-header"><Link className="back-link" href="/"><ArrowLeft size={16} /> Back to overview</Link><div className="report-actions"><button className="outline-button" type="button" onClick={downloadPdf}><FileText size={16} /> Download PDF</button><button className="primary-button" type="button" onClick={downloadWorkbook}><FileSpreadsheet size={16} /> Export Excel</button></div></header><section className="report-content"><div className="report-title"><div><span className="section-kicker">Investor Export Pack</span><h1>Workspace financial report</h1><p>Choose a workspace and reporting period to generate a real investor report.</p></div><div className="report-status"><span>WORKSPACE</span><strong>Not selected</strong></div></div><div className="report-highlights"><div><TrendingUp size={18} /><span>True net profit<strong>NGN 0</strong></span></div><div><Package size={18} /><span>Units sold<strong>0 units</strong></span></div><div><Download size={18} /><span>Gross margin<strong>0%</strong></span></div></div><div className="report-grid"><article className="report-panel"><div className="report-panel-heading"><div><h2>Profit & loss</h2><p>Revenue separated from equity and operating costs</p></div><span>NGN</span></div>{reportRows.length === 0 ? <div className="empty-panel compact"><FileText size={20} /><strong>No P&amp;L records yet</strong><span>Complete sales and cashbook entries to populate this statement.</span></div> : <div className="report-table">{reportRows.map(([label, amount]) => <div key={label}><span>{label}</span><strong>{amount}</strong></div>)}</div>}</article><article className="report-panel"><div className="report-panel-heading"><div><h2>Inventory valuation</h2><p>Current stock at weighted average landed cost</p></div><span>WAC</span></div>{inventoryRows.length === 0 ? <div className="empty-panel compact"><Package size={20} /><strong>No inventory records yet</strong><span>Record a procurement run to calculate stock value.</span></div> : <div className="report-table inventory-table">{inventoryRows.map(([category, units, value, margin]) => <div key={category}><span>{category}</span><span>{units}</span><strong>{value}</strong><span>{margin}</span></div>)}</div>}<div className="report-note"><strong>NGN 0</strong><span>Total inventory value currently recorded</span></div></article></div><section className="report-footer"><div><h2>Investor-ready when your ledger is ready</h2><p>Cash flow, unit economics, discount leakage, accounts receivable, category performance, procurement detail, and inventory risk will populate from workspace-scoped records.</p></div><span>Generated from real workspace data</span></section></section></main>;
}
