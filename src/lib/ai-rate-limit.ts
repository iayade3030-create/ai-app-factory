import { createHash } from "node:crypto";
import { NextResponse } from "next/server";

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
