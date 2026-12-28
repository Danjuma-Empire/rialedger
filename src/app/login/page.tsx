"use client";

import { ArrowRight, Eye, EyeOff, KeyRound, LoaderCircle, Mail, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();

  // If already authenticated in browser, navigate directly to dashboard
  useEffect(() => {
    const client = getSupabaseBrowserClient();
    if (!client) return;

    client.auth.getSession().then((res: { data: { session: any } }) => {
      const session = res?.data?.session;
      if (session?.user) {
        const stored = localStorage.getItem("ria-ledger-active-workspace");
        if (stored) {
          window.location.href = `/dashboard/${stored}/overview`;
        } else {
          window.location.href = "/";
        }
      }
    }).catch(() => {
      // Ignore session check errors on login mount
    });
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const client = getSupabaseBrowserClient();
      if (!client) {
        setError("Supabase Auth is not configured in the frontend environment.");
        setIsSubmitting(false);
        return;
      }

      const { data, error: signInError } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        setError(signInError.message);
        setIsSubmitting(false);
        return;
      }

      const user = data.user;
      if (!user) {
        setError("Sign-in succeeded but no user session was returned. Please try again.");
        setIsSubmitting(false);
        return;
      }

      // Query active workspace with safety timeout
      let targetUrl = "/onboarding";
      try {
        const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500));
        const queryPromise = client
          .from("workspace_members")
          .select("workspace_id, workspaces(business_name)")
          .eq("user_id", user.id)
          .eq("is_active", true)
          .order("workspace_id", { ascending: false })
          .limit(1);

        const raceResult = await Promise.race([queryPromise, timeoutPromise]);
        if (raceResult && "data" in raceResult && raceResult.data && raceResult.data.length > 0) {
          const workspaceId = raceResult.data[0].workspace_id as string;
          localStorage.setItem("ria-ledger-active-workspace", workspaceId);
          document.cookie = `ria-active-workspace=${workspaceId}; path=/; max-age=31536000; SameSite=Lax`;
          targetUrl = `/dashboard/${workspaceId}/overview`;
        } else {
          const cachedWs = localStorage.getItem("ria-ledger-active-workspace");
          if (cachedWs) {
            targetUrl = `/dashboard/${cachedWs}/overview`;
          }
        }
      } catch {
        targetUrl = "/";
      }

      // Hard redirect ensures cookies are fully sent with the HTTP request
      window.location.href = targetUrl;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "An unexpected error occurred during sign-in.");
      setIsSubmitting(false);
    }
  }

  async function handleGoogleSignIn() {
    setError("");
    try {
      const client = getSupabaseBrowserClient();
      if (!client) {
        setError("Supabase Auth is not configured in the frontend environment.");
        return;
      }
      const { error: oauthError } = await client.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (oauthError) {
        setError(oauthError.message);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to initiate Google sign-in.");
    }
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
            <span className="section-kicker">Secure workspace access</span>
            <h1>Welcome back</h1>
            <p>Sign in to your business workspace and continue with your real ledger.</p>
          </div>

          <form className="login-form" onSubmit={handleSubmit}>
            <label>
              Email address
              <div className="login-input" style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 12px" }}>
                <Mail size={16} style={{ flexShrink: 0, color: "var(--muted)" }} />
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  placeholder="you@business.com"
                  autoComplete="email"
                  style={{ border: 0, outline: "none", background: "transparent", width: "100%", padding: "11px 4px", fontSize: 14 }}
                  required
                />
              </div>
            </label>

            <label>
              Password
              <div className="login-input" style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 12px" }}>
                <KeyRound size={16} style={{ flexShrink: 0, color: "var(--muted)" }} />
                <input
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  type={showPassword ? "text" : "password"}
                  placeholder="Your password"
                  autoComplete="current-password"
                  style={{ border: 0, outline: "none", background: "transparent", width: "100%", padding: "11px 4px", fontSize: 14 }}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  title={showPassword ? "Hide password" : "Show password"}
                  style={{ background: "transparent", border: 0, padding: 4, cursor: "pointer", color: "var(--muted)", display: "inline-flex", alignItems: "center" }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>

            <div className="login-options" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <label className="remember" style={{ display: "inline-flex", flexDirection: "row", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 13, margin: 0 }}>
                <input
                  type="checkbox"
                  style={{ width: 16, height: 16, margin: 0, accentColor: "var(--teal)", flexShrink: 0 }}
                />
                <span>Remember me</span>
              </label>
              <Link href="/forgot-password" className="link-button">Forgot password?</Link>
            </div>

            {error && <p className="login-error" role="alert">{error}</p>}

            <button className="primary-button login-submit" disabled={isSubmitting} type="submit">
              {isSubmitting ? <LoaderCircle className="spin" size={16} /> : <ArrowRight size={16} />}
              {isSubmitting ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <div className="login-divider"><span>or continue with</span></div>

          <button className="oauth-button" type="button" onClick={handleGoogleSignIn}>
            <span className="google-mark">G</span> Continue with Google
          </button>

          <div className="login-security">
            <ShieldCheck size={15} />
            <span>Your workspace data is isolated by tenant-level access policies.</span>
          </div>
        </div>

        <p className="login-foot">
          New to RIA Ledger? <Link href="/signup">Create an account</Link>
        </p>
      </section>
    </main>
  );
}
