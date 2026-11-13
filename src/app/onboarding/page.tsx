"use client";

import { ArrowRight, Building2, Check, CircleDollarSign, Store } from "lucide-react";
import { useState } from "react";

const industries = ["Fashion and luxury", "Automotive", "Oil and gas", "Retail", "Other"];

export default function OnboardingPage() {
  const [industry, setIndustry] = useState(industries[0]);
  const [capital, setCapital] = useState("");
  return (
    <main className="onboarding-page">
      <div className="onboarding-brand"><div className="brand-mark">R</div><strong>RIA Ledger</strong></div>
      <section className="onboarding-card"><div className="onboarding-intro"><span className="section-kicker">Workspace setup</span><h1>Build your business workspace</h1><p>One workspace keeps each business, its team, stock, and financial records safely separated.</p></div><div className="onboarding-progress"><span className="active"><b>1</b> Business profile</span><i /><span><b>2</b> Opening position</span></div><div className="onboarding-fields"><label>Business name<div className="input-with-icon"><Building2 size={16} /><input placeholder="e.g. RIA Luxe" /></div></label><label>Industry<div className="industry-grid">{industries.map((item) => <button className={industry === item ? "industry-option selected" : "industry-option"} key={item} onClick={() => setIndustry(item)} type="button">{industry === item && <Check size={14} />}{item}</button>)}</div></label><label>Base currency<div className="input-with-icon"><CircleDollarSign size={16} /><select defaultValue="NGN"><option value="NGN">NGN - Nigerian Naira</option><option value="USD">USD - US Dollar</option><option value="GBP">GBP - British Pound</option></select></div></label><label>Opening capital <span className="optional">Optional</span><div className="input-with-icon"><Store size={16} /><input value={capital} onChange={(event) => setCapital(event.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" placeholder="0" /></div><small>This is recorded as owner equity, never sales revenue.</small></label></div><button className="primary-button onboarding-submit" type="button">Create workspace <ArrowRight size={16} /></button></section><p className="onboarding-foot">You can create additional workspaces later from the workspace switcher.</p>
  </main>
  );
}
