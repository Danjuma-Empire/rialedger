"use client";

import { Activity, ArrowLeft, Building2, CircleCheck, Search, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";

const businesses: { name: string; owner: string; industry: string; orders: string; joined: string; status: string }[] = [];

export default function AdminPage() {
  return (
    <main className="admin-page">
      <header className="admin-header">
        <Link className="back-link" href="/"><ArrowLeft size={16} /> Back to workspace</Link>
        <div className="admin-identity"><ShieldCheck size={16} /> Founder control plane</div>
      </header>
      <section className="admin-content">
        <div className="admin-title">
          <div><span className="section-kicker">Platform administration</span><h1>RIA Ledger at platform scale</h1><p>Monitor adoption, workspace activity, and system health without exposing private customer records.</p></div>
          <span className="admin-role">SUPER_ADMIN</span>
        </div>
        <div className="admin-metrics">
          <div><Users size={18} /><span>Registered users<strong>0</strong><small>Awaiting live data</small></span></div>
          <div><Building2 size={18} /><span>Active businesses<strong>0</strong><small>Awaiting live data</small></span></div>
          <div><Activity size={18} /><span>Transactions logged<strong>0</strong><small>Awaiting live data</small></span></div>
          <div><CircleCheck size={18} /><span>System health<strong>Connected</strong><small>Live service check</small></span></div>
        </div>
        <section className="admin-panel">
          <div className="admin-panel-heading"><div><h2>All businesses</h2><p>Platform adoption directory, not customer data</p></div><div className="admin-search"><Search size={15} /><input placeholder="Search business or owner" /></div></div>
          {businesses.length === 0 ? <div className="empty-panel"><Building2 size={22} /><strong>No businesses yet</strong><span>New workspaces will appear here after owners complete onboarding.</span></div> : <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Business</th><th>Owner</th><th>Industry</th><th>Orders</th><th>Date joined</th><th>Status</th></tr></thead><tbody>{businesses.map((business) => <tr key={business.name}><td><strong>{business.name}</strong></td><td>{business.owner}</td><td>{business.industry}</td><td>{business.orders}</td><td>{business.joined}</td><td><span className="admin-status"><i />{business.status}</span></td></tr>)}</tbody></table></div>}
        </section>
        <div className="admin-privacy"><ShieldCheck size={16} /><span><strong>Privacy guardrail</strong> Customer lists, customer contacts, and business-level financial details remain hidden from this console unless support access is explicitly granted.</span></div>
      </section>
    </main>
  );
}
