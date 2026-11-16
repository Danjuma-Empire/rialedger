"use client";

import { ArrowRight, KeyRound, LoaderCircle, Mail, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();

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

    const { data, error: signInError } = await client.auth.signInWithPassword({ email, password });
    if (signInError) {
      setError(signInError.message);
      setIsSubmitting(false);
      return;
    }

    // Look up the user's most recent workspace
    const user = data.user;
    if (!user) {
      setError("Sign-in succeeded but no user session was returned. Please try again.");
      setIsSubmitting(false);
      return;
    }

    const { data: memberRows } = await client
      .from("workspace_members")
      .select("workspace_id, workspaces(business_name)")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("workspace_id", { ascending: false })
      .limit(1);

    if (memberRows && memberRows.length > 0) {
      const workspaceId = memberRows[0].workspace_id as string;
      // Store in both localStorage and a cookie so the middleware can read it
      localStorage.setItem("ria-ledger-active-workspace", workspaceId);
      document.cookie = `ria-active-workspace=${workspaceId}; path=/; max-age=31536000; SameSite=Lax`;
      router.push(`/dashboard/${workspaceId}/overview`);
    } else {
      // No workspace yet — go to onboarding
      router.push("/onboarding");
    }
  }

  async function handleGoogleSignIn() {
    setError("");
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
  }

  return (
    <main className="login-page">
      <div className="login-ambient" />
      <section className="login-shell">
        <div className="login-brand">
          <div className="brand-mark">R</div>
          <div>
            <strong>RIA Ledger</strong>
            <span>Business intelligence</span>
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

            <label>
              Password
              <div className="login-input">
                <KeyRound size={16} />
                <input
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  type="password"
                  placeholder="Your password"
                  autoComplete="current-password"
                  required
                />
              </div>
            </label>

            <div className="login-options">
              <label className="remember">
                <input type="checkbox" /> Remember me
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
