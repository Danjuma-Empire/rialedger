"use client";

import {
  Building2,
  Camera,
  Check,
  CheckCircle2,
  LoaderCircle,
  Plus,
  Save,
  Trash2,
  User,
} from "lucide-react";
import Link from "next/link";
import React, { useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";
import { useWorkspace } from "../../lib/workspace-context";

const INDUSTRY_OPTIONS = [
  { value: "FASHION_LUXURY", label: "Fashion & Luxury" },
  { value: "GROCERY", label: "Supermarket & Grocery" },
  { value: "ELECTRONICS", label: "Electronics & Gadgets" },
  { value: "BEAUTY", label: "Beauty & Cosmetics" },
  { value: "PHARMACY", label: "Pharmacy & Healthcare" },
  { value: "GENERAL", label: "General Retail & Trading" },
  { value: "WHOLESALE", label: "Wholesale & Distribution" },
  { value: "SERVICES", label: "Services & Consulting" },
];

function formatIndustryLabel(code: string): string {
  return INDUSTRY_OPTIONS.find((o) => o.value === code)?.label || code;
}

const CURRENCY_OPTIONS = [
  { code: "NGN", label: "NGN — Nigerian Naira (₦)" },
  { code: "USD", label: "USD — US Dollar ($)" },
  { code: "GBP", label: "GBP — British Pound (£)" },
  { code: "EUR", label: "EUR — Euro (€)" },
  { code: "GHS", label: "GHS — Ghanaian Cedi (₵)" },
  { code: "KES", label: "KES — Kenyan Shilling (KSh)" },
];

function compressImageToDataUrl(file: File, maxSize = 200): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Could not initialize image canvas"));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = () => reject(new Error("Invalid image file"));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

export default function WorkspaceSettingsPage() {
  const { workspace, workspaces, workspaceId, user, profile, refreshWorkspaces, switchWorkspace } = useWorkspace();

  // Business form state
  const [businessName, setBusinessName] = useState("");
  const [industryCategory, setIndustryCategory] = useState("FASHION_LUXURY");
  const [currencyCode, setCurrencyCode] = useState("NGN");
  const [savingWorkspace, setSavingWorkspace] = useState(false);
  const [workspaceMsg, setWorkspaceMsg] = useState<string | null>(null);
  const [workspaceErr, setWorkspaceErr] = useState<string | null>(null);

  // Profile form state
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  useEffect(() => {
    if (workspace) {
      setBusinessName(workspace.business_name || "");
      setIndustryCategory(workspace.industry_category || "FASHION_LUXURY");
      setCurrencyCode(workspace.currency_code || "NGN");
    }
  }, [workspace]);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || "");
      setPhone(profile.phone || "");
    }
    const metaAvatar = typeof user?.user_metadata?.avatar_url === "string" ? user.user_metadata.avatar_url : "";
    setAvatarUrl(metaAvatar);
  }, [profile, user]);

  async function handleSaveWorkspace(e: React.FormEvent) {
    e.preventDefault();
    if (!workspaceId) return;
    if (!businessName.trim()) {
      setWorkspaceErr("Business name cannot be empty.");
      return;
    }

    setSavingWorkspace(true);
    setWorkspaceErr(null);
    setWorkspaceMsg(null);

    const client = getSupabaseBrowserClient();
    if (!client) {
      setWorkspaceErr("Supabase client not configured.");
      setSavingWorkspace(false);
      return;
    }

    const { error } = await client
      .from("workspaces")
      .update({
        business_name: businessName.trim(),
        industry_category: industryCategory,
        currency_code: currencyCode,
      })
      .eq("id", workspaceId);

    if (error) {
      setWorkspaceErr(error.message);
    } else {
      await refreshWorkspaces();
      setWorkspaceMsg("Workspace settings saved.");
    }
    setSavingWorkspace(false);
  }

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfileErr(null);
    try {
      const dataUrl = await compressImageToDataUrl(file, 200);
      setAvatarUrl(dataUrl);
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : "Could not process image.");
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!fullName.trim()) {
      setProfileErr("Full name cannot be empty.");
      return;
    }

    setSavingProfile(true);
    setProfileErr(null);
    setProfileMsg(null);

    const client = getSupabaseBrowserClient();
    if (!client) {
      setProfileErr("Supabase client not configured.");
      setSavingProfile(false);
      return;
    }

    const { error: profError } = await client
      .from("profiles")
      .update({
        full_name: fullName.trim(),
        phone: phone.trim() || null,
      })
      .eq("id", user.id);

    if (profError) {
      setProfileErr(profError.message);
      setSavingProfile(false);
      return;
    }

    const { error: authError } = await client.auth.updateUser({
      data: {
        full_name: fullName.trim(),
        avatar_url: avatarUrl || null,
      },
    });

    if (authError) {
      setProfileErr(authError.message);
    } else {
      if (typeof window !== "undefined") {
        if (avatarUrl) {
          localStorage.setItem(`ria-avatar-${user.id}`, avatarUrl);
        } else {
          localStorage.removeItem(`ria-avatar-${user.id}`);
        }
        window.dispatchEvent(new Event("ria-avatar-updated"));
      }
      await refreshWorkspaces();
      setProfileMsg("Profile & photo updated.");
    }
    setSavingProfile(false);
  }

  const initials = (fullName || workspace?.business_name || "R")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <AppShell
      pageTitle="Workspace Settings"
      pageKicker={workspace?.business_name || "Business Configuration"}
      actions={
        <Link href="/onboarding" className="primary-button">
          <Plus size={16} /> Add new workspace
        </Link>
      }
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 20, marginBottom: 24 }}>
        {/* 1. Business / Workspace Configuration */}
        <section className="panel" style={{ padding: 24 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
            <div style={{ width: 38, height: 38, borderRadius: 9, background: "#edf7f4", color: "var(--teal)", display: "grid", placeItems: "center" }}>
              <Building2 size={20} />
            </div>
            <div>
              <h2 style={{ fontSize: 17, margin: 0 }}>Business Details</h2>
              <p style={{ fontSize: 12.5, color: "var(--muted)", margin: 0 }}>
                Update your active store name, industry, and currency.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveWorkspace} style={{ display: "grid", gap: 14 }}>
            <div>
              <label style={{ display: "block", fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
                Business / Workspace Name
              </label>
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. RIA Luxe"
                required
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
                Industry Category
              </label>
              <select value={industryCategory} onChange={(e) => setIndustryCategory(e.target.value)}>
                {INDUSTRY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
                {!INDUSTRY_OPTIONS.some((o) => o.value === industryCategory) && industryCategory && (
                  <option value={industryCategory}>{industryCategory}</option>
                )}
              </select>
            </div>

            <div>
              <label style={{ display: "block", fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
                Default Currency
              </label>
              <select value={currencyCode} onChange={(e) => setCurrencyCode(e.target.value)}>
                {CURRENCY_OPTIONS.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            {workspaceErr && (
              <div style={{ fontSize: 12.5, color: "var(--danger)", background: "#fef2f2", padding: "8px 12px", borderRadius: 6 }}>
                {workspaceErr}
              </div>
            )}
            {workspaceMsg && (
              <div style={{ fontSize: 12.5, color: "#065f46", background: "#d1fae5", padding: "8px 12px", borderRadius: 6, display: "flex", alignItems: "center", gap: 6 }}>
                <CheckCircle2 size={15} /> {workspaceMsg}
              </div>
            )}

            <button type="submit" className="primary-button" disabled={savingWorkspace} style={{ justifyContent: "center" }}>
              {savingWorkspace ? <LoaderCircle size={16} className="spin" /> : <Save size={16} />}
              {savingWorkspace ? "Saving..." : "Save Workspace Settings"}
            </button>
          </form>
        </section>

        {/* 2. Owner Profile & Picture */}
        <section className="panel" style={{ padding: 24 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
            <div style={{ width: 38, height: 38, borderRadius: 9, background: "#fef3c7", color: "#b45309", display: "grid", placeItems: "center" }}>
              <User size={20} />
            </div>
            <div>
              <h2 style={{ fontSize: 17, margin: 0 }}>Your Profile &amp; Photo</h2>
              <p style={{ fontSize: 12.5, color: "var(--muted)", margin: 0 }}>
                Personalize your avatar and contact info across workspaces.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} style={{ display: "grid", gap: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
              <div
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: "50%",
                  background: "#d5a142",
                  color: "#17211f",
                  display: "grid",
                  placeItems: "center",
                  fontWeight: 700,
                  fontSize: 20,
                  overflow: "hidden",
                  border: "2px solid var(--line)",
                  flexShrink: 0,
                }}
              >
                {avatarUrl ? (
                  <img src={avatarUrl} alt="Profile" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                ) : (
                  initials
                )}
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <label className="outline-button" style={{ cursor: "pointer" }}>
                  <Camera size={15} /> Upload Photo
                  <input type="file" accept="image/*" onChange={handleAvatarUpload} style={{ display: "none" }} />
                </label>
                {avatarUrl && (
                  <button
                    type="button"
                    className="outline-button"
                    style={{ color: "var(--danger)" }}
                    onClick={() => setAvatarUrl("")}
                  >
                    <Trash2 size={14} /> Remove
                  </button>
                )}
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
                Full Name
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your name"
                required
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
                Phone Number (Optional)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 08012345678"
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
                Account Email
              </label>
              <input type="email" value={profile?.email || user?.email || ""} disabled style={{ opacity: 0.7 }} />
            </div>

            {profileErr && (
              <div style={{ fontSize: 12.5, color: "var(--danger)", background: "#fef2f2", padding: "8px 12px", borderRadius: 6 }}>
                {profileErr}
              </div>
            )}
            {profileMsg && (
              <div style={{ fontSize: 12.5, color: "#065f46", background: "#d1fae5", padding: "8px 12px", borderRadius: 6, display: "flex", alignItems: "center", gap: 6 }}>
                <CheckCircle2 size={15} /> {profileMsg}
              </div>
            )}

            <button type="submit" className="primary-button" disabled={savingProfile} style={{ justifyContent: "center" }}>
              {savingProfile ? <LoaderCircle size={16} className="spin" /> : <Save size={16} />}
              {savingProfile ? "Saving..." : "Save Profile"}
            </button>
          </form>
        </section>
      </div>

      {/* 3. Workspaces Directory */}
      <section className="panel" style={{ padding: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
          <div>
            <h2 style={{ fontSize: 17, margin: 0 }}>Your Workspaces ({workspaces.length})</h2>
            <p style={{ fontSize: 12.5, color: "var(--muted)", margin: 0 }}>
              Switch between businesses or launch a brand new workspace.
            </p>
          </div>
          <Link href="/onboarding" className="outline-button">
            <Plus size={15} /> Create another workspace
          </Link>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
          {workspaces.map((w) => {
            const isActive = w.id === workspaceId;
            return (
              <div
                key={w.id}
                style={{
                  border: isActive ? "2px solid var(--teal)" : "1px solid var(--line)",
                  background: isActive ? "#edf7f4" : "#faf9f6",
                  borderRadius: 10,
                  padding: 16,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {w.business_name}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>
                    {formatIndustryLabel(w.industry_category)} · {w.currency_code}
                  </div>
                </div>
                {isActive ? (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11.5, fontWeight: 700, color: "var(--teal-dark)" }}>
                    <Check size={14} /> Active
                  </span>
                ) : (
                  <button type="button" className="outline-button" onClick={() => switchWorkspace(w.id)}>
                    Switch
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </AppShell>
  );
}
