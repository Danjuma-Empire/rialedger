import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const backendUrl = process.env.RIA_LEDGER_BACKEND_URL
    ?? process.env.NEXT_PUBLIC_BACKEND_URL
    ?? "http://localhost:4000";
  const authorization = request.headers.get("authorization");

  try {
    const response = await fetch(new URL("/api/admin/overview", backendUrl), {
      headers: authorization ? { authorization } : {},
      cache: "no-store",
    });

    return new Response(response.body, {
      status: response.status,
      headers: { "content-type": response.headers.get("content-type") ?? "application/json" },
    });
  } catch {
    return NextResponse.json({ error: "Platform administration service is unavailable." }, { status: 502 });
  }
}
