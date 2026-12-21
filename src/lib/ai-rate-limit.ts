import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { readCookie, supabaseConfig } from "@/lib/supabase-server";

const WINDOW_SECONDS = 60;
const MAX_REQUESTS_PER_WINDOW = 20;
const MAX_AUTH_REQUESTS_PER_WINDOW = 10;

const incrementScript = [
  "local count = redis.call('INCR', KEYS[1])",
  "if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end",
  "local ttl = redis.call('TTL', KEYS[1])",
  "return {count, ttl}",
].join("\n");

/**
 * Applies a shared, atomic per-IP limit to sensitive API routes.
 * Production fails closed unless a shared Upstash Redis REST store is configured.
 */
export async function enforceAiRateLimit(
  request: Request,
  bucket: string,
): Promise<NextResponse | null> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.replace(/\/+$/, "");
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!redisUrl || !redisToken) {
    if (process.env.NODE_ENV !== "production") return null;
    return NextResponse.json(
      { error: "AI generation is temporarily unavailable until rate limiting is configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  // Hosting proxies should overwrite these headers with the actual client address.
  const forwardedFor = request.headers.get("x-forwarded-for");
  const clientIp =
    request.headers.get("x-real-ip")?.trim() ||
    forwardedFor?.split(",")[0]?.trim() ||
    "unknown";

  if (clientIp === "unknown") {
    return NextResponse.json(
      { error: "Could not identify the request source. Please try again." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const ipDigest = createHash("sha256").update(clientIp).digest("hex");
  const key = `nexora:rate:${bucket}:${ipDigest}`;
  const maxRequests = bucket === "auth" ? MAX_AUTH_REQUESTS_PER_WINDOW : MAX_REQUESTS_PER_WINDOW;

  try {
    const response = await fetch(`${redisUrl}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${redisToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["EVAL", incrementScript, "1", key, String(WINDOW_SECONDS)],
      ]),
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });

    if (!response.ok) throw new Error("Rate-limit store rejected the request");

    const result = (await response.json()) as Array<{
      result?: [number, number] | null;
      error?: string;
    }>;
    const entry = result[0];
    if (!entry || entry.error || !Array.isArray(entry.result)) {
      throw new Error("Rate-limit store returned an invalid response");
    }

    const [count, ttl] = entry.result;
    if (count > maxRequests) {
      return NextResponse.json(
        { error: "Too many requests. Please wait before trying again." },
        {
          status: 429,
          headers: {
            "Cache-Control": "no-store",
            "Retry-After": String(Math.max(1, ttl)),
          },
        },
      );
    }

    return null;
  } catch {
    // Do not spend provider credits when the production limiter is unavailable.
    console.error("NEXORA AI rate-limit store is unavailable");
    return NextResponse.json(
      { error: "AI generation is temporarily unavailable. Please try again shortly." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}


export export const FREE_MONTHLY_AI_REQUESTS = 100;
export const ANONYMOUS_MONTHLY_AI_REQUESTS = 20;

const reserveMonthlyQuotaScript = [
  "local current = tonumber(redis.call('GET', KEYS[1]) or '0')",
  "local limit = tonumber(ARGV[1])",
  "if current >= limit then return {0, current, redis.call('TTL', KEYS[1])} end",
  "local count = redis.call('INCR', KEYS[1])",
  "if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[2]) end",
  "return {1, count, redis.call('TTL', KEYS[1])}",
].join("\n");

/**
 * Enforces one shared monthly AI allowance per authenticated account or source IP.
 * Signed-in accounts receive 100 requests; anonymous IPs receive 20 requests.
 */
export async function enforceAccountAiQuota(request: Request): Promise<NextResponse | null> {
  const accessToken = readCookie(request, "nexora_access");
  let quotaIdentity: string;
  let monthlyLimit: number;

  if (accessToken) {
    const supabase = supabaseConfig();
    if (!supabase) {
      return NextResponse.json(
        { error: "Account verification is temporarily unavailable." },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }

    try {
      const userResponse = await fetch(`${supabase.url}/auth/v1/user`, {
        headers: { apikey: supabase.key, Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(5_000),
      });
      if (!userResponse.ok) {
        return NextResponse.json(
          { error: "Your account session is no longer valid. Please sign in again." },
          { status: 401, headers: { "Cache-Control": "no-store" } },
        );
      }
      const user = await userResponse.json() as { id?: unknown };
      if (typeof user.id !== "string" || !user.id) {
        return NextResponse.json(
          { error: "Could not verify the signed-in account." },
          { status: 401, headers: { "Cache-Control": "no-store" } },
        );
      }
      quotaIdentity = `account:${user.id}`;
      monthlyLimit = FREE_MONTHLY_AI_REQUESTS;
    } catch {
      return NextResponse.json(
        { error: "Could not verify the account for AI usage. Please try again." },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
  } else {
    // The hosting proxy must overwrite these headers with the real client address.
    const forwardedFor = request.headers.get("x-forwarded-for");
    const clientIp =
      request.headers.get("x-real-ip")?.trim() ||
      forwardedFor?.split(",")[0]?.trim() ||
      "";
    if (!clientIp) {
      return NextResponse.json(
        { error: "Could not identify the request source. Please try again." },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
    quotaIdentity = `ip:${clientIp}`;
    monthlyLimit = ANONYMOUS_MONTHLY_AI_REQUESTS;
  }

  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.replace(/\/+$/, "");
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!redisUrl || !redisToken) {
    if (process.env.NODE_ENV !== "production") return null;
    return NextResponse.json(
      { error: "AI usage limits are temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const now = new Date();
  const resetAt = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
  const ttlSeconds = Math.max(60, Math.ceil((resetAt - now.getTime()) / 1000));
  const identityDigest = createHash("sha256").update(quotaIdentity).digest("hex");
  const key = `nexora:ai-monthly:${identityDigest}:${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;

  try {
    const response = await fetch(`${redisUrl}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${redisToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["EVAL", reserveMonthlyQuotaScript, "1", key, String(monthlyLimit), String(ttlSeconds)],
      ]),
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) throw new Error("Quota store rejected the request");
    const result = await response.json() as Array<{
      result?: [number, number, number] | null;
      error?: string;
    }>;
    const entry = result[0];
    if (!entry || entry.error || !Array.isArray(entry.result)) {
      throw new Error("Quota store returned an invalid response");
    }

    const [allowed, used, ttl] = entry.result;
    if (allowed !== 1) {
      const resetTimestamp = Math.floor((Date.now() + Math.max(1, ttl) * 1000) / 1000);
      return NextResponse.json(
        {
          error: "You have reached the monthly AI request limit.",
          quota: {
            limit: monthlyLimit,
            used,
            remaining: 0,
            resetAt: new Date(resetTimestamp * 1000).toISOString(),
          },
        },
        {
          status: 429,
          headers: {
            "Cache-Control": "no-store",
            "Retry-After": String(Math.max(1, ttl)),
            "X-Nexora-Quota-Limit": String(monthlyLimit),
            "X-Nexora-Quota-Remaining": "0",
          },
        },
      );
    }
    return null;
  } catch {
    console.error("NEXORA monthly AI quota store is unavailable");
    return NextResponse.json(
      { error: "AI usage limits are temporarily unavailable. Please try again shortly." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
