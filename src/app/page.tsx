"use client";

import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  ChevronDown,
  CircleDollarSign,
  FileDown,
  LayoutDashboard,
  Package,
  Plus,
  ReceiptText,
  Settings2,
  ShoppingBag,
  Users,
  WalletCards,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const monthlyPerformance = [
  { month: "Jun", revenue: 3.2, profit: 1.1 },
  { month: "Jul", revenue: 4.1, profit: 1.5 },
  { month: "Aug", revenue: 3.7, profit: 1.3 },
  { month: "Sep", revenue: 5.2, profit: 2.0 },
  { month: "Oct", revenue: 6.4, profit: 2.7 },
  { month: "Nov", revenue: 7.1, profit: 3.1 },
];

const activity = [
  { code: "ORD-1048", label: "Luxury watch sale", amount: "+NGN 450,000", state: "Paid", tone: "green" },
  { code: "BATCH-009", label: "Lagos Island sourcing run", amount: "NGN 1,250,000", state: "Stock in", tone: "amber" },
  { code: "EXP-082", label: "Packaging and dispatch", amount: "NGN 45,000", state: "OPEX", tone: "slate" },
];

const navItems = [
  { label: "Overview", icon: LayoutDashboard, active: true },
  { label: "Inventory", icon: Package },
  { label: "Procurement", icon: ShoppingBag },
  { label: "Sales & orders", icon: ReceiptText },
  { label: "Customers", icon: Users },
  { label: "Cashbook", icon: WalletCards },
  { label: "Reports", icon: BarChart3 },
];

const money = (value: number) => `NGN ${value.toLocaleString("en-NG")}`;

function MetricCard({ label, value, note, icon: Icon, trend, accent }: {
  label: string;
  value: string;
  note: string;
  icon: typeof CircleDollarSign;
  trend: "up" | "down";
  accent: string;
}) {
  return (
    <article className="metric-card">
      <div className="metric-heading">
        <span>{label}</span>
        <span className={`metric-icon ${accent}`}><Icon size={17} strokeWidth={2} /></span>
      </div>
      <strong>{value}</strong>
      <div className="metric-note">
        {trend === "up" ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
        <span>{note}</span>
      </div>
    </article>
  );
}

export default function Home() {
  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-mark">R</div>
          <div><strong>RIA Ledger</strong><span>Business intelligence</span></div>
        </div>

        <div className="workspace-switcher">
          <span className="eyebrow">Active workspace</span>
          <button type="button"><span><b>RL</b> RIA Luxe</span><ChevronDown size={16} /></button>
        </div>

        <nav className="primary-nav" aria-label="Primary navigation">
          <span className="eyebrow">Workspace</span>
          {navItems.map(({ label, icon: Icon, active }) => (
            <a className={active ? "active" : ""} href={label === "Reports" ? "/reports" : label === "Inventory" ? "/inventory" : label === "Procurement" ? "/procurement" : label === "Sales & orders" ? "/sales" : label === "Cashbook" ? "/cashbook" : label === "Customers" ? "/customers" : "#"} key={label}>
              <Icon size={17} strokeWidth={active ? 2.3 : 1.8} />{label}
            </a>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <a href="#"><Settings2 size={17} /> Workspace settings</a>
          <div className="user-chip"><div className="avatar">DA</div><div><strong>Danjuma A.</strong><span>Owner</span></div><ChevronDown size={15} /></div>
        </div>
      </aside>

      <section className="content-area">
        <header className="topbar">
          <div><span className="eyebrow">Thursday, 12 November 2026</span><h1>Good morning, Danjuma</h1></div>
          <div className="top-actions"><a className="outline-button" href="/reports"><FileDown size={16} /> Investor pack</a><button className="primary-button" type="button"><Plus size={17} /> Record sale</button></div>
        </header>

        <div className="content-scroll">
          <div className="page-intro"><div><p className="section-kicker">Executive overview</p><h2>RIA Luxe at a glance</h2><p className="muted-copy">A clear read on your cash, stock, sales performance, and profitability.</p></div><div className="period-control"><span>Reporting period</span><button type="button">Last 30 days <ChevronDown size={15} /></button></div></div>

          <section className="metric-grid" aria-label="Business KPIs">
            <MetricCard label="Liquid cash" value={money(4820500)} note="12.8% vs last month" icon={CircleDollarSign} trend="up" accent="teal" />
            <MetricCard label="Unsold inventory" value={money(12450000)} note="78 units across 6 categories" icon={Package} trend="up" accent="ochre" />
            <MetricCard label="True net profit" value={money(2890000)} note="31.4% net margin" icon={BarChart3} trend="up" accent="blue" />
            <MetricCard label="Discount leakage" value={money(125000)} note="2.1% of gross sales" icon={ReceiptText} trend="down" accent="rose" />
          </section>

          <section className="insight-grid">
            <article className="panel chart-panel"><div className="panel-header"><div><h3>Revenue and profit</h3><p>Monthly performance, NGN millions</p></div><div className="legend"><span><i className="legend-revenue" />Revenue</span><span><i className="legend-profit" />Net profit</span></div></div><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={monthlyPerformance} barGap={5} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}><CartesianGrid vertical={false} stroke="#e8e4da" /><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#87908a", fontSize: 12 }} /><YAxis axisLine={false} tickLine={false} tick={{ fill: "#87908a", fontSize: 11 }} tickFormatter={(value) => `${value}m`} /><Tooltip cursor={{ fill: "#f6f3eb" }} formatter={(value) => [`NGN ${Number(value).toFixed(1)}m`, ""]} contentStyle={{ border: "1px solid #ded9cc", borderRadius: 8, boxShadow: "0 6px 20px #17211f12" }} /><Bar dataKey="revenue" fill="#0f766e" radius={[4, 4, 0, 0]} /><Bar dataKey="profit" fill="#d5a142" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></article>
            <article className="panel investor-panel"><div className="panel-header"><div><h3>Investor snapshot</h3><p>Ready to share for October</p></div><span className="status-dot">Live</span></div><div className="snapshot-hero"><span>Business value created</span><strong>NGN 4.72m</strong><small>Gross profit after landed COGS</small></div><div className="snapshot-lines"><div><span>Units sold</span><strong>186</strong></div><div><span>Average order value</span><strong>NGN 74,500</strong></div><div><span>Gross margin</span><strong>44.6%</strong></div></div><a className="text-button" href="/reports">Open full investor report <ArrowUpRight size={15} /></a></article>
          </section>

          <section className="lower-grid"><article className="panel activity-panel"><div className="panel-header"><div><h3>Recent activity</h3><p>Sales, stock movements, and operating costs</p></div><button className="text-button" type="button">View ledger <ArrowUpRight size={15} /></button></div><div className="activity-list">{activity.map((item) => <div className="activity-row" key={item.code}><div className="activity-symbol"><ReceiptText size={16} /></div><div className="activity-description"><strong>{item.label}</strong><span>{item.code} &middot; Today</span></div><strong className="activity-amount">{item.amount}</strong><span className={`state-pill ${item.tone}`}>{item.state}</span></div>)}</div></article><article className="panel category-panel"><div className="panel-header"><div><h3>Category margin</h3><p>Profitability by product group</p></div><button className="icon-button" type="button" aria-label="Category options"><ChevronDown size={16} /></button></div><div className="category-list"><div><span><i className="category-dot teal-dot" />Watches</span><strong>52.8%</strong></div><div><span><i className="category-dot gold-dot" />Perfumes</span><strong>47.2%</strong></div><div><span><i className="category-dot blue-dot" />Sunglasses</span><strong>41.9%</strong></div><div><span><i className="category-dot rose-dot" />Accessories</span><strong>38.4%</strong></div></div><div className="category-foot"><span>Best performer</span><strong>Watches</strong></div></article></section>
        </div>
      </section>
    </main>
  );
}
