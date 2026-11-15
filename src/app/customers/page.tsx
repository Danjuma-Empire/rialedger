"use client";

import { ArrowLeft, Plus, Search, Users } from "lucide-react";
import Link from "next/link";

export default function CustomersPage() {
  return <main className="customers-page"><header className="customers-header"><Link className="back-link" href="/"><ArrowLeft size={16} /> Back to overview</Link><button className="primary-button" type="button"><Plus size={16} /> Add customer</button></header><section className="customers-content"><div className="customers-title"><div><span className="section-kicker">Customer directory</span><h1>Customers</h1><p>Keep buyer history and outstanding balances connected to the right workspace.</p></div><div className="customer-count"><Users size={18} /><span>Active buyers<strong>0</strong></span></div></div><div className="customer-metrics"><div><span>Total customers<strong>0</strong></span></div><div><span>Repeat buyers<strong>0%</strong></span></div><div><span>Receivables<strong>NGN 0</strong></span></div></div><section className="customers-panel"><div className="customers-toolbar"><div className="search-box"><Search size={16} /><input placeholder="Search by name, phone, or handle" /></div><button className="filter-button" type="button">All customers</button></div><div className="empty-panel"><Users size={22} /><strong>No customers yet</strong><span>Add a customer when recording the first real order.</span></div></section></section></main>;
}
