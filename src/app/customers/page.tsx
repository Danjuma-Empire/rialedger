"use client";

import { ArrowLeft, MoreHorizontal, Plus, Search, Users } from "lucide-react";
import Link from "next/link";

const customers = [
  { name: "Amaka Okafor", contact: "@amaka.style", orders: "12", spent: "NGN 845,000", balance: "NGN 0", status: "Clear" },
  { name: "Kelechi Nwosu", contact: "+234 801 222 1000", orders: "7", spent: "NGN 420,000", balance: "NGN 85,000", status: "Outstanding" },
  { name: "Tomi Adeyemi", contact: "tomi@example.com", orders: "5", spent: "NGN 215,000", balance: "NGN 0", status: "Clear" },
  { name: "Zainab Bello", contact: "@zainab.b", orders: "3", spent: "NGN 180,000", balance: "NGN 42,000", status: "Outstanding" },
];

export default function CustomersPage() {
  return (
    <main className="customers-page"><header className="customers-header"><Link className="back-link" href="/"><ArrowLeft size={16} /> Back to overview</Link><button className="primary-button" type="button"><Plus size={16} /> Add customer</button></header><section className="customers-content"><div className="customers-title"><div><span className="section-kicker">Customer directory</span><h1>Customers</h1><p>Keep buyer history and outstanding balances connected to the right workspace.</p></div><div className="customer-count"><Users size={18} /><span>Active buyers<strong>128</strong></span></div></div><div className="customer-metrics"><div><span>Total customers<strong>128</strong></span></div><div><span>Repeat buyers<strong>64%</strong></span></div><div><span>Receivables<strong>NGN 127,000</strong></span></div></div><section className="customers-panel"><div className="customers-toolbar"><div className="search-box"><Search size={16} /><input placeholder="Search by name, phone, or handle" /></div><button className="filter-button" type="button">All customers</button></div><div className="customers-table-wrap"><table className="customers-table"><thead><tr><th>Customer</th><th>Orders</th><th>Total spent</th><th>Outstanding balance</th><th>Status</th><th /></tr></thead><tbody>{customers.map((customer) => <tr key={customer.name}><td><strong>{customer.name}</strong><span>{customer.contact}</span></td><td>{customer.orders}</td><td>{customer.spent}</td><td className={customer.status === "Outstanding" ? "outstanding-value" : "clear-value"}>{customer.balance}</td><td><span className={`customer-status ${customer.status === "Outstanding" ? "outstanding" : "clear"}`}>{customer.status}</span></td><td><button className="icon-button" type="button" aria-label={`More actions for ${customer.name}`}><MoreHorizontal size={16} /></button></td></tr>)}</tbody></table></div></section></section></main>
  );
}
