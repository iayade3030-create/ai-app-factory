import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import {
  enforceAiRateLimit,
  FREE_MONTHLY_AI_REQUESTS,
} from "@/lib/ai-rate-limit";
import { readCookie, supabaseConfig } from "@/lib/supabase-server";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const limited = await enforceAiRateLimit(request, "usage");
  if (limited) return limited;

  const accessToken = readCookie(request, "nexora_access");
  if (!accessToken) {
    return NextResponse.json({ quota: null }, {
      headers: { "Cache-Control": "no-store" },
    });
  }

  const supabase = supabaseConfig();
  if (!supabase) {
    return NextResponse.json({ error: "Account verification is temporarily unavailable." }, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }

  let userId: string;
  try {
    const userResponse = await fetch(`${supabase.url}/auth/v1/user`, {
      headers: { apikey: supabase.key, Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!userResponse.ok) {
      return NextResponse.json({ error: "Your account session is no longer valid." }, {
        status: 401,
        headers: { "Cache-Control": "no-store" },
      });
    }
    const user = await userResponse.json() as { id?: unknown };
    if (typeof user.id !== "string" || !user.id) {
      return NextResponse.json({ error: "Could not verify the signed-in account." }, {
        status: 401,
        headers: { "Cache-Control": "no-store" },
      });
    }
    userId = user.id;
  } catch {
    return NextResponse.json({ error: "Could not verify account usage right now." }, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.replace(/\\/+$/, "");
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!redisUrl || !redisToken) {
    return NextResponse.json({ error: "AI usage storage is not configured." }, {
      status: process.env.NODE_ENV === "production" ? 503 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const now = new Date();
  const resetAt = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
  const resetAtIso = new Date(resetAt).toISOString();
  const key = `nexora:ai-monthly:${createHash("sha256").update(userId).digest("hex")}:${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;

  try {
    const response = await fetch(`${redisUrl}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${redisToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([["GET", key]]),
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) throw new Error("Usage store rejected the request");
    const result = await response.json() as Array<{ result?: string | number | null; error?: string }>;
    const entry = result[0];
    if (!entry || entry.error) throw new Error("Usage store returned an invalid response");
    const used = Math.max(0, Number(entry.result ?? 0));
    if (!Number.isFinite(used)) throw new Error("Usage count is invalid");

    return NextResponse.json({
      quota: {
        limit: FREE_MONTHLY_AI_REQUESTS,
        used,
        remaining: Math.max(0, FREE_MONTHLY_AI_REQUESTS - used),
        resetAt: resetAtIso,
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("NEXORA monthly AI usage lookup failed");
    return NextResponse.json({ error: "Could not load AI usage right now." }, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
