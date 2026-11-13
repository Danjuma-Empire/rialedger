"use client";

import { ArrowRight, KeyRound, Mail, ShieldCheck } from "lucide-react";
import Link from "next/link";

export default function LoginPage() {
  return (
    <main className="login-page">
      <div className="login-ambient" />
      <section className="login-shell"><div className="login-brand"><div className="brand-mark">R</div><div><strong>RIA Ledger</strong><span>Business intelligence</span></div></div><div className="login-card"><div className="login-heading"><span className="section-kicker">Secure workspace access</span><h1>Welcome back</h1><p>Sign in to your business workspace and pick up where you left off.</p></div><form className="login-form"><label>Email address<div className="login-input"><Mail size={16} /><input type="email" placeholder="you@business.com" autoComplete="email" required /></div></label><label>Password<div className="login-input"><KeyRound size={16} /><input type="password" placeholder="Your password" autoComplete="current-password" required /></div></label><div className="login-options"><label className="remember"><input type="checkbox" /> Remember me</label><button className="link-button" type="button">Forgot password?</button></div><button className="primary-button login-submit" type="submit">Sign in <ArrowRight size={16} /></button></form><div className="login-divider"><span>or continue with</span></div><button className="oauth-button" type="button"><span className="google-mark">G</span> Continue with Google</button><div className="login-security"><ShieldCheck size={15} /><span>Your workspace data is isolated by tenant-level access policies.</span></div></div><p className="login-foot">New to RIA Ledger? <Link href="/onboarding">Create a workspace</Link></p></section>
  </main>
  );
}
