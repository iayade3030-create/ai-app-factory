import { NextResponse } from "next/server";

const ACCESS_COOKIE = "nexora_access";
const REFRESH_COOKIE = "nexora_refresh";

export type SupabaseUser = {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
};

export type SupabaseTokens = {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
};

export function supabaseConfig() {
  const url = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const key = process.env.SUPABASE_ANON_KEY;
  return url && key ? { url, key } : null;
}

export function readCookie(request: Request, name: string): string | null {
  const cookie = request.headers.get("cookie") || "";
  for (const part of cookie.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) {
      try { return decodeURIComponent(part.slice(index + 1).trim()); } catch { return null; }
    }
  }
  return null;
}

export function setSessionCookies(response: NextResponse, tokens: SupabaseTokens) {
  const secure = process.env.NODE_ENV === "production";
  response.cookies.set(ACCESS_COOKIE, tokens.access_token, {
    httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: Math.max(60, tokens.expires_in ?? 3600),
  });
  response.cookies.set(REFRESH_COOKIE, tokens.refresh_token, {
    httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30,
  });
}

export function clearSessionCookies(response: NextResponse) {
  const secure = process.env.NODE_ENV === "production";
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE]) {
    response.cookies.set(name, "", { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 0 });
  }
}


export async function readJsonLimited(request: Request, maxBytes: number): Promise<unknown> {
  if (!request.body) throw new Error("EMPTY_BODY");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error("BODY_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
}

export async function getSupabaseSession(request: Request): Promise<{
  user: SupabaseUser;
  accessToken: string;
  refreshed?: SupabaseTokens;
} | null> {
  const config = supabaseConfig();
  if (!config) return null;

  const accessToken = readCookie(request, ACCESS_COOKIE);
  const refreshToken = readCookie(request, REFRESH_COOKIE);
  if (accessToken) {
    try {
      const userResponse = await fetch(`${config.url}/auth/v1/user`, {
        headers: { apikey: config.key, Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (userResponse.ok) {
        return { user: await userResponse.json() as SupabaseUser, accessToken };
      }
    } catch { /* Try refresh below. */ }
  }

  if (!refreshToken) return null;
  try {
    const refreshResponse = await fetch(`${config.url}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { apikey: config.key, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!refreshResponse.ok) return null;
    const tokens = await refreshResponse.json() as SupabaseTokens & { user?: SupabaseUser };
    if (!tokens.access_token || !tokens.refresh_token) return null;
    let user = tokens.user;
    if (!user) {
      const userResponse = await fetch(`${config.url}/auth/v1/user`, {
        headers: { apikey: config.key, Authorization: `Bearer ${tokens.access_token}` },
        cache: "no-store",
      });
      if (!userResponse.ok) return null;
      user = await userResponse.json() as SupabaseUser;
    }
    return { user, accessToken: tokens.access_token, refreshed: tokens };
  } catch {
    return null;
  }
}

export function applyRefreshedSession(
  response: NextResponse,
  session: { refreshed?: SupabaseTokens },
) {
  if (session.refreshed) setSessionCookies(response, session.refreshed);
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
