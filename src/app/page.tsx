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

const FEATURES = [
  {
    icon: Package,
    title: "Smart Inventory & WAC",
    desc: "Track stock on hand, custom categories, low-stock reorder sheets, and automatic Weighted Average Cost.",
    accent: "#0f766e",
    bg: "#edf7f4",
  },
  {
    icon: FileText,
    title: "Sales Ledger & Backdating",
    desc: "Record walk-in or past-date sales, apply item discounts, and edit or delete orders with instant stock sync.",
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
    title: "Sourcing & Cash-at-Hand Control",
    desc: "Allocate market logistics across units and choose whether each restock deducts from Cash at Hand or fresh capital.",
    accent: "#7c3aed",
    bg: "#f5f3ff",
  },
  {
    icon: BarChart3,
    title: "Multi-Chart Profit Analytics",
    desc: "Switch between Monthly, Weekly, Daily, Top Products, and Channel views to spot fast-moving items immediately.",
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
        <div className="landing-container nav-inner">
          <Link href="/" className="brand-link">
            <span className="brand-mark">R</span>
            <div>
              <span className="brand-title">RIA Ledger</span>
              <span className="brand-sub">Commerce &amp; Profit OS</span>
            </div>
          </Link>

          <nav className="nav-links">
            <a href="#features">Features</a>
            <a href="#how-it-works">How it works</a>
          </nav>

          <div className="nav-actions">
            <Link href="/login" className="btn-ghost">
              Sign in
            </Link>
            <Link href="/signup" className="btn-primary">
              Create account <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="hero-section">
        <div className="landing-container hero-grid">
          <div className="hero-copy">
            <div className="hero-pill">
              <Sparkles size={14} /> Built for modern merchants &amp; growing stores
            </div>
            <h1 className="hero-title">
              Run your inventory, sales, and cashbook with absolute clarity.
            </h1>
            <p className="hero-subtitle">
              Track every item sold, issue standard WhatsApp &amp; PDF receipts, collect customer
              debts, and know your true net profit — without spreadsheets or guesswork.
            </p>

            <div className="hero-ctas">
              <Link href="/signup" className="btn-primary btn-lg">
                Get started free <ArrowRight size={17} />
              </Link>
              <Link href="/login" className="btn-secondary btn-lg">
                Sign in to workspace
              </Link>
            </div>

            <div className="hero-trust">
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
          <div className="hero-preview-wrap">
            <div className="preview-card">
              <div className="preview-top">
                <div>
                  <div className="preview-kicker">LIVE WORKSPACE SNAPSHOT</div>
                  <div className="preview-store">RIA Luxe Store</div>
                </div>
                <span className="preview-badge">
                  <TrendingUp size={13} /> +28.4% margin
                </span>
              </div>

              <div className="preview-kpis">
                <div className="kpi-box">
                  <div className="kpi-label">Net Revenue</div>
                  <div className="kpi-val">₦1,485,000</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">True Net Profit</div>
                  <div className="kpi-val teal">₦492,300</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">Cash at Hand</div>
                  <div className="kpi-val">₦840,500</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">Receivables</div>
                  <div className="kpi-val amber">₦115,000</div>
                </div>
              </div>

              {/* Mini Official Receipt Preview */}
              <div className="mini-receipt">
                <div className="mini-receipt-head">
                  <span>OFFICIAL RECEIPT · #ORD-97678</span>
                  <span className="mini-paid">PAID IN FULL</span>
                </div>
                <div className="mini-receipt-row">
                  <span>Chronograph Watch × 1</span>
                  <strong>₦45,000</strong>
                </div>
                <div className="mini-receipt-row muted">
                  <span>Customer: Amaka O. · WhatsApp PDF Sent</span>
                  <span><Wallet size={12} style={{ display: "inline", verticalAlign: "-2px" }} /> Transfer</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="features-section">
        <div className="landing-container">
          <div className="section-head">
            <span className="section-kicker">EVERYTHING IN ONE LEDGER</span>
            <h2 className="section-title">Designed for real-world daily operations</h2>
            <p className="section-sub">
              From market sourcing runs to customer follow-ups, every number stays synced across your catalog, sales, and cashbook.
            </p>
          </div>

          <div className="features-grid">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="feature-card">
                  <div className="feature-icon" style={{ background: f.bg, color: f.accent }}>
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
      <section id="how-it-works" className="steps-section">
        <div className="landing-container">
          <div className="section-head">
            <span className="section-kicker">SIMPLE WORKFLOW</span>
            <h2 className="section-title">Up and running in minutes</h2>
          </div>

          <div className="steps-grid">
            {STEPS.map((s) => (
              <div key={s.num} className="step-card">
                <div className="step-num">{s.num}</div>
                <h3>{s.title}</h3>
                <p>{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="cta-section">
        <div className="landing-container">
          <div className="cta-box">
            <div>
              <div className="cta-kicker">
                <Layers size={14} /> READY FOR LAUNCH
              </div>
              <h2>Take full control of your business numbers today.</h2>
              <p>Create your free account or sign in to access your workspace.</p>
            </div>
            <div className="cta-actions">
              <Link href="/signup" className="btn-primary btn-lg">
                Create account <ArrowRight size={17} />
              </Link>
              <Link href="/login" className="btn-light btn-lg">
                Sign in
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="landing-footer">
        <div className="landing-container footer-inner">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="brand-mark sm">R</span>
            <strong>RIA Ledger</strong>
          </div>
          <span className="footer-note">Inventory, Sales, Receipts &amp; Profit Accounting</span>
          <div className="footer-links">
            <Link href="/login">Sign in</Link>
            <Link href="/signup">Sign up</Link>
          </div>
        </div>
      </footer>

      <style jsx>{`
        .landing-root {
          min-height: 100vh;
          background: #f7f5ef;
          color: #17211f;
          font-family: var(--font-geist-sans), -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          overflow-x: hidden;
        }
        .landing-container {
          width: 100%;
          max-width: 1180px;
          margin: 0 auto;
          padding: 0 20px;
          box-sizing: border-box;
        }
        .landing-nav {
          position: sticky;
          top: 0;
          z-index: 40;
          background: rgba(247, 245, 239, 0.92);
          backdrop-filter: blur(10px);
          border-bottom: 1px solid #e4e0d5;
        }
        .nav-inner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          min-height: 68px;
          gap: 12px;
        }
        .brand-link {
          display: flex;
          align-items: center;
          gap: 10px;
          text-decoration: none;
          color: inherit;
        }
        .brand-mark {
          width: 36px;
          height: 36px;
          border-radius: 9px;
          background: #17211f;
          color: #b7eee5;
          font-family: Georgia, serif;
          font-weight: 700;
          font-size: 18px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .brand-mark.sm {
          width: 26px;
          height: 26px;
          font-size: 13px;
          border-radius: 6px;
        }
        .brand-title {
          display: block;
          font-family: Georgia, serif;
          font-weight: 700;
          font-size: 17px;
          line-height: 1.1;
        }
        .brand-sub {
          display: block;
          font-size: 10.5px;
          color: #67756f;
          letter-spacing: 0.04em;
        }
        .nav-links {
          display: flex;
          gap: 24px;
          font-size: 14px;
          font-weight: 500;
          color: #495751;
        }
        .nav-links a {
          text-decoration: none;
          color: inherit;
        }
        .nav-links a:hover {
          color: #0f766e;
        }
        .nav-actions {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .btn-primary,
        .btn-secondary,
        .btn-ghost,
        .btn-light {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          border-radius: 8px;
          font-weight: 600;
          font-size: 13.5px;
          padding: 9px 16px;
          text-decoration: none;
          transition: transform 0.15s ease, background 0.15s ease;
          white-space: nowrap;
        }
        .btn-primary {
          background: #0f766e;
          color: #ffffff;
        }
        .btn-primary:hover {
          background: #0d625b;
        }
        .btn-secondary {
          background: #ffffff;
          color: #17211f;
          border: 1px solid #d5d0c3;
        }
        .btn-secondary:hover {
          background: #f0ede4;
        }
        .btn-ghost {
          color: #17211f;
          background: transparent;
          padding: 9px 12px;
        }
        .btn-ghost:hover {
          background: #ebe7dc;
        }
        .btn-light {
          background: rgba(255, 255, 255, 0.12);
          color: #ffffff;
          border: 1px solid rgba(255, 255, 255, 0.25);
        }
        .btn-lg {
          padding: 12px 22px;
          font-size: 14.5px;
        }
        .hero-section {
          padding: 56px 0 64px;
        }
        .hero-grid {
          display: grid;
          grid-template-columns: 1.1fr 0.9fr;
          gap: 40px;
          align-items: center;
        }
        .hero-pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 12px;
          border-radius: 999px;
          background: #e3f4f0;
          color: #0f766e;
          font-size: 12px;
          font-weight: 700;
          margin-bottom: 18px;
        }
        .hero-title {
          font-family: Georgia, serif;
          font-size: clamp(2rem, 4.2vw, 3.25rem);
          line-height: 1.12;
          margin: 0 0 16px;
          color: #17211f;
          letter-spacing: -0.02em;
        }
        .hero-subtitle {
          font-size: clamp(1rem, 1.5vw, 1.125rem);
          line-height: 1.6;
          color: #52605a;
          margin: 0 0 26px;
          max-width: 560px;
        }
        .hero-ctas {
          display: flex;
          flex-wrap: wrap;
          gap: 12px;
          margin-bottom: 24px;
        }
        .hero-trust {
          display: flex;
          flex-wrap: wrap;
          gap: 16px;
          font-size: 12.5px;
          color: #52605a;
          font-weight: 500;
        }
        .hero-trust span {
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
        .preview-card {
          background: #ffffff;
          border: 1px solid #dedad0;
          border-radius: 14px;
          padding: 22px;
          box-shadow: 0 20px 44px rgba(23, 33, 31, 0.08);
        }
        .preview-top {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 12px;
          margin-bottom: 18px;
        }
        .preview-kicker {
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 0.08em;
          color: #67756f;
        }
        .preview-store {
          font-family: Georgia, serif;
          font-size: 20px;
          font-weight: 700;
          margin-top: 2px;
        }
        .preview-badge {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          background: #d1fae5;
          color: #065f46;
          font-size: 11.5px;
          font-weight: 700;
          padding: 4px 10px;
          border-radius: 999px;
        }
        .preview-kpis {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 10px;
          margin-bottom: 16px;
        }
        .kpi-box {
          background: #faf9f6;
          border: 1px solid #ece8de;
          border-radius: 9px;
          padding: 12px;
        }
        .kpi-label {
          font-size: 11px;
          color: #67756f;
          margin-bottom: 4px;
        }
        .kpi-val {
          font-size: 17px;
          font-weight: 700;
          color: #17211f;
        }
        .kpi-val.teal {
          color: #0f766e;
        }
        .kpi-val.amber {
          color: #b45309;
        }
        .mini-receipt {
          background: #17211f;
          color: #ffffff;
          border-radius: 10px;
          padding: 14px;
          font-size: 12.5px;
        }
        .mini-receipt-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 10.5px;
          color: #b7eee5;
          letter-spacing: 0.05em;
          margin-bottom: 10px;
        }
        .mini-paid {
          background: rgba(16, 185, 129, 0.2);
          color: #6ee7b7;
          padding: 2px 8px;
          border-radius: 999px;
          font-weight: 700;
        }
        .mini-receipt-row {
          display: flex;
          justify-content: space-between;
          gap: 8px;
          margin-bottom: 4px;
        }
        .mini-receipt-row.muted {
          font-size: 11px;
          color: #b8c6c1;
          margin-bottom: 0;
        }
        .features-section {
          padding: 64px 0;
          background: #ffffff;
          border-top: 1px solid #e7e3d8;
          border-bottom: 1px solid #e7e3d8;
        }
        .section-head {
          text-align: center;
          max-width: 640px;
          margin: 0 auto 40px;
        }
        .section-kicker {
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.1em;
          color: #0f766e;
          display: block;
          margin-bottom: 8px;
        }
        .section-title {
          font-family: Georgia, serif;
          font-size: clamp(1.6rem, 3vw, 2.25rem);
          margin: 0 0 10px;
        }
        .section-sub {
          color: #52605a;
          font-size: 15px;
          line-height: 1.6;
          margin: 0;
        }
        .features-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
          gap: 20px;
        }
        .feature-card {
          background: #faf9f6;
          border: 1px solid #e6e2d7;
          border-radius: 12px;
          padding: 22px;
        }
        .feature-icon {
          width: 42px;
          height: 42px;
          border-radius: 10px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 14px;
        }
        .feature-card h3 {
          font-size: 16.5px;
          margin: 0 0 8px;
          color: #17211f;
        }
        .feature-card p {
          font-size: 13.5px;
          line-height: 1.55;
          color: #52605a;
          margin: 0;
        }
        .steps-section {
          padding: 64px 0;
        }
        .steps-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
          gap: 20px;
        }
        .step-card {
          background: #ffffff;
          border: 1px solid #e6e2d7;
          border-radius: 12px;
          padding: 24px;
        }
        .step-num {
          font-family: Georgia, serif;
          font-size: 28px;
          font-weight: 700;
          color: #0f766e;
          margin-bottom: 10px;
        }
        .step-card h3 {
          font-size: 16px;
          margin: 0 0 8px;
        }
        .step-card p {
          font-size: 13.5px;
          line-height: 1.55;
          color: #52605a;
          margin: 0;
        }
        .cta-section {
          padding: 16px 0 64px;
        }
        .cta-box {
          background: #17211f;
          color: #ffffff;
          border-radius: 16px;
          padding: 36px 32px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 24px;
          flex-wrap: wrap;
        }
        .cta-kicker {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          color: #b7eee5;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.08em;
          margin-bottom: 8px;
        }
        .cta-box h2 {
          font-family: Georgia, serif;
          font-size: clamp(1.4rem, 2.5vw, 1.95rem);
          margin: 0 0 6px;
        }
        .cta-box p {
          color: #cbd5d1;
          margin: 0;
          font-size: 14px;
        }
        .cta-actions {
          display: flex;
          gap: 12px;
          flex-wrap: wrap;
        }
        .landing-footer {
          border-top: 1px solid #e4e0d5;
          padding: 24px 0;
          font-size: 13px;
          color: #67756f;
        }
        .footer-inner {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 14px;
          flex-wrap: wrap;
        }
        .footer-links {
          display: flex;
          gap: 16px;
        }
        .footer-links a {
          color: #17211f;
          font-weight: 600;
          text-decoration: none;
        }
        @media (max-width: 900px) {
          .hero-grid {
            grid-template-columns: 1fr;
            gap: 28px;
          }
          .hero-section {
            padding: 36px 0 44px;
          }
        }
        @media (max-width: 640px) {
          .nav-links {
            display: none;
          }
          .brand-sub {
            display: none;
          }
          .btn-ghost {
            padding: 8px 10px;
          }
          .btn-primary {
            padding: 8px 12px;
          }
          .cta-box {
            padding: 28px 20px;
          }
        }
      `}</style>
    </div>
  );
}
