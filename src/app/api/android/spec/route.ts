import { NextResponse } from "next/server";
import { enforceAccountAiQuota, enforceAiRateLimit } from "@/lib/ai-rate-limit";

export const runtime = "nodejs";
export const maxDuration = 90;

const MAX_BODY_BYTES = 16_384;
const MAX_PROMPT_LENGTH = 4_000;
const MAX_SPEC_BYTES = 32_000;

type ComponentType = "text" | "button" | "input" | "card" | "list" | "toggle";
type UiComponent = { type: ComponentType; label: string };
type AppScreen = { id: string; title: string; components: UiComponent[] };
type AndroidSpec = {
  appName: string;
  packageId: string;
  language: "ar" | "en";
  primaryColor: string;
  screens: AppScreen[];
};

type ProviderResponse = {
  choices?: Array<{ message?: { content?: string } }>;
};

const componentTypes = new Set<ComponentType>([
  "text", "button", "input", "card", "list", "toggle",
]);

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validText(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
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

function validateSpec(value: unknown): AndroidSpec | null {
  if (!isRecord(value)) return null;
  const { appName, packageId, language, primaryColor, screens } = value;

  if (!validText(appName, 40) || !/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*){1,4}$/.test(String(packageId))) return null;
  if (language !== "ar" && language !== "en") return null;
  if (typeof primaryColor !== "string" || !/^#[0-9A-Fa-f]{6}$/.test(primaryColor)) return null;
  if (!Array.isArray(screens) || screens.length < 1 || screens.length > 5) return null;

  const seenIds = new Set<string>();
  const safeScreens: AppScreen[] = [];
  for (const screen of screens) {
    if (!isRecord(screen) || !validText(screen.id, 24) || !/^[a-z][a-z0-9_]*$/.test(screen.id)) return null;
    if (seenIds.has(screen.id) || !validText(screen.title, 48)) return null;
    seenIds.add(screen.id);
    if (!Array.isArray(screen.components) || screen.components.length > 12) return null;

    const components: UiComponent[] = [];
    for (const component of screen.components) {
      if (!isRecord(component) || typeof component.type !== "string" || !componentTypes.has(component.type as ComponentType)) return null;
      if (!validText(component.label, 120)) return null;
      components.push({ type: component.type as ComponentType, label: component.label.trim() });
    }
    safeScreens.push({ id: screen.id, title: screen.title.trim(), components });
  }

  return {
    appName: appName.trim(),
    packageId: String(packageId),
    language,
    primaryColor,
    screens: safeScreens,
  };
}

export async function POST(request: Request) {
  const rateLimitResponse = await enforceAiRateLimit(request, "android");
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
    return error("Describe your Android app in at least 8 characters.", 400);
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
              "Convert the user's idea into a concise native Android UI specification.",
              "Return only valid JSON with keys appName, packageId, language, primaryColor, screens.",
              "Use packageId like ai.nexora.myapp; language must be ar or en; primaryColor must be #RRGGBB.",
              "Create 1 to 5 screens. Each screen has id (lowercase snake_case), title, components.",
              "Each component has only type and label. Allowed types: text, button, input, card, list, toggle.",
              "Use at most 12 components per screen. Never include code, scripts, URLs, credentials, file paths, or backend claims.",
              "For Arabic requests use language ar and concise Arabic labels.",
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
      console.error("Android spec provider failed with status", upstream.status);
      return error("The AI provider could not create the Android specification.", 502);
    }

    const raw = result?.choices?.[0]?.message?.content?.trim();
    if (!raw || raw.length > MAX_SPEC_BYTES) return error("The AI returned an invalid Android specification.", 502);

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw.replace(/^\`\`\`(?:json)?\s*/i, "").replace(/\s*\`\`\`$/, ""));
    } catch {
      return error("The AI returned invalid specification data. Please try again.", 502);
    }

    const spec = validateSpec(parsed);
    if (!spec) return error("The AI specification did not pass validation. Please simplify your app idea.", 422);

    return NextResponse.json(
      { spec },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    console.error("Android spec generation failed before a response was received");
    return error("Could not reach the AI provider. Check the server connection and try again.", 502);
  }
}
