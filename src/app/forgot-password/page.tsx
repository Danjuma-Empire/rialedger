"use client";

import { ArrowRight, CheckCircle2, LoaderCircle, Mail, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    const client = getSupabaseBrowserClient();
    if (!client) {
      setError("Supabase Auth is not configured in the frontend environment.");
      setIsSubmitting(false);
      return;
    }

    const { error: resetError } = await client.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/update-password`,
    });

    if (resetError) {
      setError(resetError.message);
    } else {
      setSuccess(true);
    }
    setIsSubmitting(false);
  }

  return (
    <main className="login-page">
      <div className="login-ambient" />
      <section className="login-shell">
        <div
          className="login-brand"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            marginBottom: 24,
            justifyContent: "center",
          }}
        >
          <div className="brand-mark">R</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <strong style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", lineHeight: 1.2 }}>
              RIA Ledger
            </strong>
            <span style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>
              Business intelligence
            </span>
          </div>
        </div>

        <div className="login-card">
          <div className="login-heading">
            <span className="section-kicker">Account recovery</span>
            <h1>Reset password</h1>
            <p>Enter your account email to receive a secure password reset link.</p>
          </div>

          {success ? (
            <div style={{ textAlign: "center", padding: "20px 0" }}>
              <CheckCircle2 size={36} style={{ color: "var(--teal)", margin: "0 auto 14px" }} />
              <strong style={{ display: "block", fontSize: 16, marginBottom: 8 }}>Check your inbox</strong>
              <p style={{ color: "var(--muted)", fontSize: 12, lineHeight: 1.6 }}>
                We sent a password recovery link to <strong>{email}</strong>. Follow the link in the email to set a new password.
              </p>
              <div style={{ marginTop: 24 }}>
                <Link href="/login" className="primary-button" style={{ display: "inline-flex", textDecoration: "none" }}>
                  Back to sign in
                </Link>
              </div>
            </div>
          ) : (
            <form className="login-form" onSubmit={handleSubmit}>
              <label>
                Email address
                <div className="login-input">
                  <Mail size={16} />
                  <input
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    type="email"
                    placeholder="you@business.com"
                    autoComplete="email"
                    required
                  />
                </div>
              </label>

              {error && <p className="login-error" role="alert">{error}</p>}

              <button className="primary-button login-submit" disabled={isSubmitting} type="submit">
                {isSubmitting ? <LoaderCircle className="spin" size={16} /> : <ArrowRight size={16} />}
                {isSubmitting ? "Sending link…" : "Send reset link"}
              </button>
            </form>
          )}

          <div className="login-security" style={{ marginTop: 24 }}>
            <ShieldCheck size={15} />
            <span>RIA Ledger protects access to all workspace financial records.</span>
          </div>
        </div>

        <p className="login-foot">
          Remember your password? <Link href="/login">Sign in</Link>
        </p>
      </section>
    </main>
  );
}
