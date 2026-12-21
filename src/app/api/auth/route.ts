import { NextResponse } from "next/server";
import { enforceAiRateLimit } from "@/lib/ai-rate-limit";
import {
  clearSessionCookies,
  readCookie,
  readJsonLimited,
  setSessionCookies,
  supabaseConfig,
  type SupabaseTokens,
  type SupabaseUser,
} from "@/lib/supabase-server";

export const runtime = "nodejs";

function safeUser(user: SupabaseUser) {
  const displayName = user.user_metadata?.display_name;
  return { id: user.id, email: user.email ?? "", displayName: typeof displayName === "string" ? displayName.slice(0, 60) : "" };
}

function unavailable() {
  return NextResponse.json({ error: "Cloud accounts are not configured yet." }, { status: 503 });
}

export async function GET(request: Request) {
  const limited = await enforceAiRateLimit(request, "auth-session");
  if (limited) return limited;

  const config = supabaseConfig();
  if (!config) return unavailable();
  const accessToken = readCookie(request, "nexora_access");
  const refreshToken = readCookie(request, "nexora_refresh");
  if (!accessToken && !refreshToken) {
    return NextResponse.json({ user: null }, { status: 200, headers: { "Cache-Control": "no-store" } });
  }

  let tokens: SupabaseTokens | null = null;
  let user: SupabaseUser | null = null;
  if (accessToken) {
    try {
      const result = await fetch(`${config.url}/auth/v1/user`, {
        headers: { apikey: config.key, Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (result.ok) user = await result.json() as SupabaseUser;
    } catch { /* Refresh below. */ }
  }
  if (!user && refreshToken) {
    try {
      const result = await fetch(`${config.url}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: { apikey: config.key, "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (result.ok) {
        const data = await result.json() as SupabaseTokens & { user?: SupabaseUser };
        if (data.access_token && data.refresh_token) {
          tokens = data;
          user = data.user ?? null;
          if (!user) {
            const userResult = await fetch(`${config.url}/auth/v1/user`, {
              headers: { apikey: config.key, Authorization: `Bearer ${data.access_token}` },
              cache: "no-store",
            });
            if (userResult.ok) user = await userResult.json() as SupabaseUser;
          }
        }
      }
    } catch { /* Return signed-out state. */ }
  }

  const response = NextResponse.json({ user: user ? safeUser(user) : null }, {
    status: 200, headers: { "Cache-Control": "no-store" },
  });
  if (tokens) setSessionCookies(response, tokens);
  if (!user) clearSessionCookies(response);
  return response;
}

export async function POST(request: Request) {
  const limited = await enforceAiRateLimit(request, "auth");
  if (limited) return limited;

  const config = supabaseConfig();
  if (!config) return unavailable();
  let body: unknown;
  try { body = await readJsonLimited(request, 8192); } catch (error) {
    const tooLarge = error instanceof Error && error.message === "BODY_TOO_LARGE";
    return NextResponse.json({ error: tooLarge ? "Request too large." : "Invalid JSON body." }, { status: tooLarge ? 413 : 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const data = body as Record<string, unknown>;
  const action = data.action;
  if (action === "logout") {
    const accessToken = readCookie(request, "nexora_access");
    if (accessToken) {
      try {
        await fetch(`${config.url}/auth/v1/logout`, {
          method: "POST",
          headers: { apikey: config.key, Authorization: `Bearer ${accessToken}` },
          cache: "no-store",
          signal: AbortSignal.timeout(5000),
        });
      } catch { /* Local cookies are cleared regardless. */ }
    }
    const response = NextResponse.json({ ok: true });
    clearSessionCookies(response);
    return response;
  }

  const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
  const password = typeof data.password === "string" ? data.password : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8 || password.length > 128) {
    return NextResponse.json({ error: "Enter a valid email and a password of 8–128 characters." }, { status: 400 });
  }

  const isSignup = action === "register";
  if (!isSignup && action !== "login") {
    return NextResponse.json({ error: "Unsupported authentication action." }, { status: 400 });
  }
  const endpoint = isSignup
    ? `${config.url}/auth/v1/signup`
    : `${config.url}/auth/v1/token?grant_type=password`;
  const payload: Record<string, unknown> = { email, password };
  if (isSignup) {
    const displayName = typeof data.displayName === "string" ? data.displayName.trim().slice(0, 60) : "";
    if (displayName) payload.data = { display_name: displayName };
  }

  try {
    const result = await fetch(endpoint, {
      method: "POST",
      headers: { apikey: config.key, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    const resultData = await result.json() as SupabaseTokens & { user?: SupabaseUser; msg?: string; message?: string; error_description?: string };
    if (!result.ok) {
      return NextResponse.json({ error: resultData.msg ?? resultData.message ?? resultData.error_description ?? "Authentication failed." }, {
        status: result.status === 400 || result.status === 422 ? 400 : 401,
        headers: { "Cache-Control": "no-store" },
      });
    }
    if (!resultData.access_token || !resultData.refresh_token || !resultData.user) {
      return NextResponse.json({ ok: true, requiresEmailConfirmation: true });
    }
    const response = NextResponse.json({ ok: true, user: safeUser(resultData.user) }, {
      headers: { "Cache-Control": "no-store" },
    });
    setSessionCookies(response, resultData);
    return response;
  } catch {
    return NextResponse.json({ error: "Authentication service is temporarily unavailable." }, { status: 503 });
  }
}
