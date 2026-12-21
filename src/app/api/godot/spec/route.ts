import { NextResponse } from "next/server";
import { enforceAccountAiQuota, enforceAiRateLimit } from "@/lib/ai-rate-limit";

export const runtime = "nodejs";
export const maxDuration = 90;

const MAX_BODY_BYTES = 16_384;
const MAX_PROMPT_LENGTH = 4_000;
const MAX_RESPONSE_LENGTH = 8_000;

type Theme = "neon" | "forest" | "sunset";
type Difficulty = "easy" | "normal" | "hard";
type GameSpec = {
  gameName: string;
  summary: string;
  theme: Theme;
  difficulty: Difficulty;
  platformCount: number;
  coinCount: number;
  hazardCount: number;
  levelLength: number;
};

type ProviderResponse = {
  choices?: Array<{ message?: { content?: string } }>;
};

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readJsonLimited(request: Request): Promise<unknown> {
  if (!request.body) throw new Error("EMPTY_BODY");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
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
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
}

function validateSpec(value: unknown): GameSpec | null {
  if (!isRecord(value)) return null;
  const { gameName, summary, theme, difficulty, platformCount, coinCount, hazardCount, levelLength } = value;
  if (typeof gameName !== "string" || gameName.trim().length < 2 || gameName.length > 40) return null;
  if (typeof summary !== "string" || summary.trim().length < 4 || summary.length > 180) return null;
  if (theme !== "neon" && theme !== "forest" && theme !== "sunset") return null;
  if (difficulty !== "easy" && difficulty !== "normal" && difficulty !== "hard") return null;
  if (!Number.isInteger(platformCount) || Number(platformCount) < 3 || Number(platformCount) > 8) return null;
  if (!Number.isInteger(coinCount) || Number(coinCount) < 4 || Number(coinCount) > 12) return null;
  if (!Number.isInteger(hazardCount) || Number(hazardCount) < 0 || Number(hazardCount) > 5) return null;
  if (!Number.isInteger(levelLength) || Number(levelLength) < 1400 || Number(levelLength) > 2600) return null;
  return {
    gameName: gameName.trim(),
    summary: summary.trim(),
    theme,
    difficulty,
    platformCount: Number(platformCount),
    coinCount: Number(coinCount),
    hazardCount: Number(hazardCount),
    levelLength: Number(levelLength),
  };
}

export async function POST(request: Request) {
  const rateLimitResponse = await enforceAiRateLimit(request, "godot");
  if (rateLimitResponse) return rateLimitResponse;

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_BODY_BYTES) return error("Request body is too large.", 413);

  let body: unknown;
  try {
    body = await readJsonLimited(request);
  } catch (cause) {
    if (cause instanceof Error && cause.message === "BODY_TOO_LARGE") return error("Request body is too large.", 413);
    return error("Request body must be valid JSON.", 400);
  }

  const prompt = isRecord(body) ? body.prompt : undefined;
  if (typeof prompt !== "string" || prompt.trim().length < 8) {
    return error("Describe your game in at least 8 characters.", 400);
  }
  if (prompt.length > MAX_PROMPT_LENGTH) return error("The idea must be 4,000 characters or fewer.", 400);

  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) return error("AI is not configured. Add AI_API_KEY to the server environment.", 503);

  const quotaResponse = await enforceAccountAiQuota(request);
  if (quotaResponse) return quotaResponse;

  let baseUrl = process.env.AI_BASE_URL || "https://api.openai.com/v1";
  while (baseUrl.endsWith("/")) baseUrl = baseUrl.slice(0, -1);

  try {
    const upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.AI_MODEL || "gpt-4o-mini",
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content: [
              "Turn the user's game idea into a safe, concise specification for a 2D side-scrolling platformer.",
              "Return only valid JSON with exactly these keys: gameName, summary, theme, difficulty, platformCount, coinCount, hazardCount, levelLength.",
              "gameName must be 2-40 characters. summary must be 4-180 characters and describe the level in the user's language.",
              "theme must be one of neon, forest, sunset. difficulty must be easy, normal, hard.",
              "platformCount must be an integer from 3 to 8. coinCount must be an integer from 4 to 12.",
              "hazardCount must be an integer from 0 to 5. levelLength must be an integer from 1400 to 2600.",
              "Do not return code, scripts, arbitrary settings, URLs, assets, credentials, or additional keys.",
              "Use only the supported platformer format. Interpret the prompt creatively through the safe numeric settings and theme.",
            ].join(" "),
          },
          { role: "user", content: prompt.trim() },
        ],
      }),
      signal: AbortSignal.timeout(90_000),
      cache: "no-store",
    });

    const result = (await upstream.json().catch(() => null)) as ProviderResponse | null;
    if (!upstream.ok) {
      console.error("Godot spec provider failed with status", upstream.status);
      return error("The AI provider could not create the game specification.", 502);
    }

    const raw = result?.choices?.[0]?.message?.content?.trim();
    if (!raw || raw.length > MAX_RESPONSE_LENGTH) return error("The AI returned an invalid game specification.", 502);

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
    } catch {
      return error("The AI returned invalid game data. Please try again.", 502);
    }

    const spec = validateSpec(parsed);
    if (!spec) return error("The game plan did not pass safety validation. Please try a simpler idea.", 422);

    return NextResponse.json({ spec }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("Godot spec generation failed before a response was received");
    return error("Could not reach the AI provider. Check the server connection and try again.", 502);
  }
}
