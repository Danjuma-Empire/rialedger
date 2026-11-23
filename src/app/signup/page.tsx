"use client";

import { ArrowRight, KeyRound, LoaderCircle, Mail, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";

export default function SignupPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsSubmitting(true);
    const client = getSupabaseBrowserClient();
    if (!client) {
      setMessage("Supabase Auth is not configured in the frontend environment.");
      setIsSubmitting(false);
      return;
    }
    const { data, error } = await client.auth.signUp({ email, password, options: { data: { full_name: fullName } } });
    if (error) {
      setMessage(error.message);
      setIsSubmitting(false);
      return;
    }
    if (!data.session) {
      setMessage("Check your email to confirm your account, then return to sign in.");
      setIsSubmitting(false);
      return;
    }
    router.push("/onboarding");
  }

  return <main className="login-page"><div className="login-ambient" /><section className="login-shell"><div className="login-brand" style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24, justifyContent: "center" }}><div className="brand-mark">R</div><div style={{ display: "flex", flexDirection: "column" }}><strong style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", lineHeight: 1.2 }}>RIA Ledger</strong><span style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>Business intelligence</span></div></div><div className="login-card"><div className="login-heading"><span className="section-kicker">Create your account</span><h1>Start your ledger</h1><p>Create a secure account, then set up your first business workspace.</p></div><form className="login-form" onSubmit={handleSubmit}><label>Full name<div className="login-input"><UserRound size={16} /><input value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="Your name" required /></div></label><label>Email address<div className="login-input"><Mail size={16} /><input value={email} onChange={(event) => setEmail(event.target.value)} type="email" placeholder="you@business.com" required /></div></label><label>Password<div className="login-input"><KeyRound size={16} /><input value={password} onChange={(event) => setPassword(event.target.value)} type="password" minLength={8} placeholder="At least 8 characters" required /></div></label>{message && <p className="login-error" role="alert">{message}</p>}<button className="primary-button login-submit" disabled={isSubmitting} type="submit">{isSubmitting ? <LoaderCircle className="spin" size={16} /> : <ArrowRight size={16} />} {isSubmitting ? "Creating account" : "Create account"}</button></form></div><p className="login-foot">Already have an account? <Link href="/login">Sign in</Link></p></section></main>;
}
