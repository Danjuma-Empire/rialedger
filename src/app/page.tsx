"use client";

import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  CreditCard,
  FileText,
  Layers,
  MessageCircle,
  Package,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import React from "react";
import "./landing.css";

const FEATURES = [
  {
    icon: Package,
    title: "Smart Inventory & WAC",
    desc: "Track stock on hand, custom categories, low-stock reorder sheets, dead-stock alerts, and Weighted Average Cost.",
    accent: "#0f766e",
    bg: "#edf7f4",
  },
  {
    icon: FileText,
    title: "Sales Ledger & Backdating",
    desc: "Record today's or past-date sales, apply item discounts, and edit or delete orders with instant stock sync.",
    accent: "#0369a1",
    bg: "#eff6ff",
  },
  {
    icon: MessageCircle,
    title: "Standard PDF & WhatsApp Receipts",
    desc: "Generate crisp A4 PDF receipts, print slips, or share itemized receipts straight to WhatsApp in one tap.",
    accent: "#15803d",
    bg: "#f0fdf4",
  },
  {
    icon: CreditCard,
    title: "Debts & Receivables",
    desc: "Monitor partial and unpaid balances, collect installments into your cashbook, and send polite WhatsApp reminders.",
    accent: "#b45309",
    bg: "#fffbeb",
  },
  {
    icon: Truck,
    title: "Sourcing & Liquid Cash Control",
    desc: "Allocate market logistics across units and deduct restocks from Liquid Cash or keep external capital separate.",
    accent: "#7c3aed",
    bg: "#f5f3ff",
  },
  {
    icon: BarChart3,
    title: "Complete Business Intelligence",
    desc: "Health score, product profitability matrix, expense breakdown, monthly targets, and investor-ready P&L exports.",
    accent: "#be123c",
    bg: "#fff1f2",
  },
];

const STEPS = [
  {
    num: "01",
    title: "Create your business workspace",
    desc: "Sign up in seconds, set your currency and store name, and customize your workspace profile.",
  },
  {
    num: "02",
    title: "Add inventory or log a sourcing run",
    desc: "Enter your products, selling prices, and cost prices — or record a market batch with logistics allocation.",
  },
  {
    num: "03",
    title: "Sell, send receipts & track real profit",
    desc: "Issue official receipts, manage customer debts, and monitor true net profit across every channel.",
  },
];

export default function LandingPage() {
  return (
    <div className="landing-root">
      {/* Top Navigation */}
      <header className="landing-nav">
        <div className="landing-container landing-nav-inner">
          <Link href="/" className="landing-brand-link">
            <span className="landing-brand-mark">R</span>
            <div>
              <span className="landing-brand-title">RIA Ledger</span>
              <span className="landing-brand-sub">Commerce &amp; Profit OS</span>
            </div>
          </Link>

          <nav className="landing-nav-links">
            <a href="#features">Features</a>
            <a href="#how-it-works">How it works</a>
          </nav>

          <div className="landing-nav-actions">
            <Link href="/login" className="landing-btn landing-btn-ghost">
              Sign in
            </Link>
            <Link href="/signup" className="landing-btn landing-btn-primary">
              Create account <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="landing-hero">
        <div className="landing-container landing-hero-grid">
          <div>
            <div className="landing-hero-pill">
              <Sparkles size={14} /> Built for modern merchants &amp; growing stores
            </div>
            <h1 className="landing-hero-title">
              Run your inventory, sales, and cashbook with absolute clarity.
            </h1>
            <p className="landing-hero-subtitle">
              Track every item sold, issue standard WhatsApp &amp; PDF receipts, collect customer
              debts, and know your true net profit — without spreadsheets or guesswork.
            </p>

            <div className="landing-hero-ctas">
              <Link href="/signup" className="landing-btn landing-btn-primary landing-btn-lg">
                Get started free <ArrowRight size={17} />
              </Link>
              <Link href="/login" className="landing-btn landing-btn-secondary landing-btn-lg">
                Sign in to workspace
              </Link>
            </div>

            <div className="landing-hero-trust">
              <span>
                <CheckCircle2 size={15} color="#0f766e" /> Multi-workspace ready
              </span>
              <span>
                <ShieldCheck size={15} color="#0f766e" /> Accurate COGS &amp; Cashbook
              </span>
              <span>
                <Users size={15} color="#0f766e" /> Customer CRM &amp; Debts
              </span>
            </div>
          </div>

          {/* Right Preview Mockup Card */}
          <div className="landing-preview-card">
            <div className="landing-preview-top">
              <div>
                <div className="landing-preview-kicker">LIVE WORKSPACE SNAPSHOT</div>
                <div className="landing-preview-store">RIA Luxe Store</div>
              </div>
              <span className="landing-preview-badge">
                <TrendingUp size={13} /> +28.4% margin
              </span>
            </div>

            <div className="landing-preview-kpis">
              <div className="landing-kpi-box">
                <div className="landing-kpi-label">Net Revenue</div>
                <div className="landing-kpi-val">₦1,485,000</div>
              </div>
              <div className="landing-kpi-box">
                <div className="landing-kpi-label">True Net Profit</div>
                <div className="landing-kpi-val teal">₦492,300</div>
              </div>
              <div className="landing-kpi-box">
                <div className="landing-kpi-label">Liquid Cash</div>
                <div className="landing-kpi-val">₦840,500</div>
              </div>
              <div className="landing-kpi-box">
                <div className="landing-kpi-label">Receivables</div>
                <div className="landing-kpi-val amber">₦115,000</div>
              </div>
            </div>

            <div className="landing-mini-receipt">
              <div className="landing-mini-receipt-head">
                <span>OFFICIAL RECEIPT · #ORD-97678</span>
                <span className="landing-mini-paid">PAID IN FULL</span>
              </div>
              <div className="landing-mini-row">
                <span>Chronograph Watch × 1</span>
                <strong>₦45,000</strong>
              </div>
              <div className="landing-mini-row muted">
                <span>Customer: Amaka O. · WhatsApp PDF Sent</span>
                <span>
                  <Wallet size={12} style={{ display: "inline", verticalAlign: "-2px" }} /> Transfer
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="landing-features">
        <div className="landing-container">
          <div className="landing-section-head">
            <span className="landing-section-kicker">EVERYTHING IN ONE LEDGER</span>
            <h2 className="landing-section-title">Designed for real-world daily operations</h2>
            <p className="landing-section-sub">
              From market sourcing runs to customer follow-ups, every number stays synced across
              your catalog, sales, and cashbook.
            </p>
          </div>

          <div className="landing-features-grid">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="landing-feature-card">
                  <div className="landing-feature-icon" style={{ background: f.bg, color: f.accent }}>
                    <Icon size={21} />
                  </div>
                  <h3>{f.title}</h3>
                  <p>{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="landing-steps">
        <div className="landing-container">
          <div className="landing-section-head">
            <span className="landing-section-kicker">SIMPLE WORKFLOW</span>
            <h2 className="landing-section-title">Up and running in minutes</h2>
          </div>

          <div className="landing-steps-grid">
            {STEPS.map((s) => (
              <div key={s.num} className="landing-step-card">
                <div className="landing-step-num">{s.num}</div>
                <h3>{s.title}</h3>
                <p>{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="landing-cta-section">
        <div className="landing-container">
          <div className="landing-cta-box">
            <div>
              <div className="landing-cta-kicker">
                <Layers size={14} /> READY FOR LAUNCH
              </div>
              <h2>Take full control of your business numbers today.</h2>
              <p>Create your free account or sign in to access your workspace.</p>
            </div>
            <div className="landing-cta-actions">
              <Link href="/signup" className="landing-btn landing-btn-primary landing-btn-lg">
                Create account <ArrowRight size={17} />
              </Link>
              <Link href="/login" className="landing-btn landing-btn-light landing-btn-lg">
                Sign in
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="landing-footer">
        <div className="landing-container landing-footer-inner">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="landing-brand-mark sm">R</span>
            <strong>RIA Ledger</strong>
          </div>
          <span>Inventory, Sales, Receipts &amp; Profit Accounting</span>
          <div className="landing-footer-links">
            <Link href="/login">Sign in</Link>
            <Link href="/signup">Sign up</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
