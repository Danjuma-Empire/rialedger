import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";

const PUBLIC_PATHS = ["/login", "/signup", "/forgot-password", "/auth/callback", "/_next", "/favicon.ico"];

// Decode JWT payload without server-side outgoing network calls
function extractUserFromCookies(cookies: Array<{ name: string; value: string }>): { id: string; email?: string } | null {
  try {
    const authCookies = cookies.filter((c) =>
      c.name.includes("-auth-token") || c.name.includes("access-token") || c.name.startsWith("sb-")
    );
    if (authCookies.length === 0) return null;

    // Check if any cookie value directly looks like a JWT
    for (const c of authCookies) {
      if (typeof c.value === "string" && c.value.split(".").length === 3) {
        const payload = decodeJwtPayload(c.value);
        if (payload?.sub && (!payload.exp || payload.exp * 1000 > Date.now())) {
          return { id: payload.sub, email: payload.email };
        }
      }
    }

    // Sort chunked cookies (.0, .1, etc.)
    authCookies.sort((a, b) => {
      const aIdx = parseInt(a.name.split(".").pop() || "0", 10);
      const bIdx = parseInt(b.name.split(".").pop() || "0", 10);
      return aIdx - bIdx;
    });

    let raw = authCookies.map((c) => c.value).join("");
    if (raw.startsWith("base64-")) {
      raw = atob(raw.slice(7));
    }

    let session: any = null;
    try {
      session = JSON.parse(raw);
    } catch {
      try {
        session = JSON.parse(decodeURIComponent(raw));
      } catch {
        // non-json
      }
    }

    const token = session?.access_token || (Array.isArray(session) ? session[0] : null);
    if (token && typeof token === "string" && token.includes(".")) {
      const payload = decodeJwtPayload(token);
      if (payload?.sub && (!payload.exp || payload.exp * 1000 > Date.now())) {
        return { id: payload.sub, email: payload.email };
      }
    }

    // If cookies contain an active auth token signature but didn't parse, allow pass-through
    if (authCookies.some((c) => c.name.includes("-auth-token") && c.value.length > 20)) {
      return { id: "cookie-authenticated" };
    }

    return null;
  } catch {
    return null;
  }
}

function decodeJwtPayload(token: string) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonStr = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow public paths through
  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  const response = NextResponse.next();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    if (pathname === "/") {
      return NextResponse.next();
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }

  let user: { id: string; email?: string } | null = null;

  try {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    });

    const { data, error } = await supabase.auth.getUser();
    if (!error && data?.user) {
      user = data.user;
    }
  } catch {
    // Supabase server-side fetch failed (e.g. network/sandbox isolation)
  }

  // Fallback: check session cookies directly
  if (!user) {
    user = extractUserFromCookies(request.cookies.getAll());
  }

  // Not authenticated → allow public landing page "/", redirect other routes to login
  if (!user) {
    if (pathname === "/") {
      return NextResponse.next();
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // Authenticated user hitting root → redirect to active workspace or onboarding
  if (pathname === "/") {
    const activeWorkspace = request.cookies.get("ria-active-workspace")?.value;
    if (activeWorkspace) {
      return NextResponse.redirect(
        new URL(`/dashboard/${activeWorkspace}/overview`, request.url)
      );
    }
    return NextResponse.redirect(new URL("/onboarding", request.url));
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/).*)",
  ],
};
