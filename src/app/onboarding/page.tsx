"use client";

import { ArrowRight, Building2, Check, CircleDollarSign, LoaderCircle, Store } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";

const industries = [
  { label: "Fashion & Luxury", value: "FASHION_LUXURY", icon: "💎" },
  { label: "Supermarket & Grocery", value: "GROCERY", icon: "🛒" },
  { label: "Electronics & Gadgets", value: "ELECTRONICS", icon: "📱" },
  { label: "Beauty & Cosmetics", value: "BEAUTY", icon: "💄" },
  { label: "Pharmacy & Healthcare", value: "PHARMACY", icon: "💊" },
  { label: "General Retail & Trading", value: "GENERAL", icon: "📦" },
];

export default function OnboardingPage() {
  const router = useRouter();
  const [businessName, setBusinessName] = useState("");
  const [industry, setIndustry] = useState(industries[0].value);
  const [currency, setCurrency] = useState("NGN");
  const [capital, setCapital] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    const client = getSupabaseBrowserClient();
    if (!client) {
      setError("Supabase is not configured in the frontend environment.");
      setIsSubmitting(false);
      return;
    }
    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError || !userData.user) {
      setError("Please sign in before creating a workspace.");
      setIsSubmitting(false);
      return;
    }
    const { data: workspace, error: workspaceError } = await client.from("workspaces").insert({ owner_id: userData.user.id, business_name: businessName, industry_category: industry, currency_code: currency }).select("id").single();
    if (workspaceError || !workspace) {
      setError(workspaceError?.message ?? "Could not create workspace.");
      setIsSubmitting(false);
      return;
    }
    const { error: memberError } = await client.from("workspace_members").insert({ workspace_id: workspace.id, user_id: userData.user.id, role: "OWNER" });
    if (memberError) {
      setError(memberError.message);
      setIsSubmitting(false);
      return;
    }
    const amountKobo = Number(capital || 0);
    if (amountKobo > 0) {
      const { error: capitalError } = await client.from("cashbook_entries").insert({ workspace_id: workspace.id, entry_date: new Date().toISOString().slice(0, 10), entry_type: "CAPITAL_IN", category: "SEED_CAPITAL", amount: amountKobo, payment_method: "BANK_TRANSFER" });
      if (capitalError) {
        setError(capitalError.message);
        setIsSubmitting(false);
        return;
      }
    }
    localStorage.setItem("ria-ledger-active-workspace", workspace.id);
    document.cookie = `ria-active-workspace=${workspace.id}; path=/; max-age=31536000; SameSite=Lax`;
    router.push(`/dashboard/${workspace.id}/overview`);
  }

  return <main className="onboarding-page"><div className="onboarding-brand"><div className="brand-mark">R</div><strong>RIA Ledger</strong></div><form className="onboarding-card" onSubmit={handleSubmit}><div className="onboarding-intro"><span className="section-kicker">Workspace setup</span><h1>Build your business workspace</h1><p>Create a real workspace for your business, team, stock, and financial records.</p></div><div className="onboarding-progress"><span className="active"><b>1</b> Business profile</span><i /><span><b>2</b> Opening position</span></div><div className="onboarding-fields"><label>Business name<div className="input-with-icon"><Building2 size={16} /><input value={businessName} onChange={(event) => setBusinessName(event.target.value)} placeholder="e.g. RIA Luxe" required /></div></label><label>Industry<div className="industry-grid">{industries.map((item) => <button className={industry === item.value ? "industry-option selected" : "industry-option"} key={item.value} onClick={() => setIndustry(item.value)} type="button">{industry === item.value && <Check size={14} />}{item.label}</button>)}</div></label><label>Base currency<div className="input-with-icon"><CircleDollarSign size={16} /><select value={currency} onChange={(event) => setCurrency(event.target.value)}><option value="NGN">NGN - Nigerian Naira</option><option value="USD">USD - US Dollar</option><option value="GBP">GBP - British Pound</option></select></div></label><label>Opening capital <span className="optional">Optional, in Kobo</span><div className="input-with-icon"><Store size={16} /><input value={capital} onChange={(event) => setCapital(event.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" placeholder="0" /></div><small>This is recorded as owner equity, never sales revenue.</small></label></div>{error && <p className="login-error" role="alert">{error}</p>}<button className="primary-button onboarding-submit" disabled={isSubmitting} type="submit">{isSubmitting ? <LoaderCircle className="spin" size={16} /> : <ArrowRight size={16} />} {isSubmitting ? "Creating workspace" : "Create workspace"}</button></form><p className="onboarding-foot">Your workspace records are isolated from every other business.</p></main>;
}
