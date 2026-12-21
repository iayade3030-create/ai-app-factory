import { NextResponse } from "next/server";
import { enforceAccountAiQuota, enforceAiRateLimit } from "@/lib/ai-rate-limit";

export const runtime = "nodejs";
export const maxDuration = 90;

const MAX_PROMPT_LENGTH = 4_000;
const MAX_BODY_BYTES = 16_384;
const MAX_HTML_LENGTH = 1_500_000;

type ChatCompletionResponse = {
  choices?: Array<{ message?: { content?: string } }>;
  error?: { message?: string };
};

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

async function readJsonLimited(request: Request): Promise<unknown> {
  if (!request.body) {
    throw new Error("EMPTY_BODY");
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;

      if (totalBytes > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new Error("BODY_TOO_LARGE");
      }

      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
}

export async function POST(request: Request) {
  const rateLimitResponse = await enforceAiRateLimit(request, "web");
  if (rateLimitResponse) return rateLimitResponse;

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_BODY_BYTES) {
    return jsonError("Request body is too large.", 413);
  }

  let body: unknown;
  try {
    body = await readJsonLimited(request);
  } catch (error) {
    if (error instanceof Error && error.message === "BODY_TOO_LARGE") {
      return jsonError("Request body is too large.", 413);
    }
    return jsonError("Request body must be valid JSON.", 400);
  }

  const prompt =
    typeof body === "object" && body !== null && "prompt" in body
      ? body.prompt
      : undefined;

  if (typeof prompt !== "string" || prompt.trim().length < 8) {
    return jsonError("Describe your idea in at least 8 characters.", 400);
  }
  if (prompt.length > MAX_PROMPT_LENGTH) {
    return jsonError("The idea must be 4,000 characters or fewer.", 400);
  }

  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) {
    return jsonError(
      "AI is not configured. Add AI_API_KEY to the server environment.",
      503,
    );
  }

  const quotaResponse = await enforceAccountAiQuota(request);
  if (quotaResponse) return quotaResponse;

  let baseUrl = process.env.AI_BASE_URL || "https://api.openai.com/v1";
  while (baseUrl.endsWith("/")) baseUrl = baseUrl.slice(0, -1);
  const model = process.env.AI_MODEL || "gpt-4o-mini";

  try {
    const upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        messages: [
          {
            role: "system",
            content:
              "Create one complete, polished, self-contained HTML document for the user's app idea. Include its CSS and small interactions inline. Make it responsive and use Arabic RTL if the request is in Arabic. Return only the HTML document, without markdown fences or commentary. Do not claim to implement real backend, authentication, payment, or external integrations; show clear demo-only UI for such features.",
          },
          { role: "user", content: prompt.trim() },
        ],
      }),
      signal: AbortSignal.timeout(90_000),
      cache: "no-store",
    });

    const result = (await upstream.json().catch(() => null)) as ChatCompletionResponse | null;
    if (!upstream.ok) {
      // Never return provider details or credentials to the browser.
      console.error("AI provider request failed with status", upstream.status);
      return jsonError(
        "The AI provider could not generate this project. Check provider settings and try again.",
        502,
      );
    }

    const html = result?.choices?.[0]?.message?.content?.trim();
    if (!html || !html.toLowerCase().includes("<html")) {
      return jsonError(
        "The AI provider returned an invalid project document. Please try again.",
        502,
      );
    }
    if (html.length > MAX_HTML_LENGTH) {
      return jsonError(
        "The generated project is too large. Please simplify your idea and try again.",
        502,
      );
    }

    return NextResponse.json(
      { html },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    console.error("AI generation request failed before a response was received");
    return jsonError(
      "Could not reach the AI provider. Check the server connection and try again.",
      502,
    );
  }
}
