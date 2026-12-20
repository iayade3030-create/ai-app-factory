import { NextResponse } from "next/server";

const MAX_PROMPT_LENGTH = 4_000;

type ChatCompletionResponse = {
  choices?: Array<{ message?: { content?: string } }>;
  error?: { message?: string };
};

export async function POST(request: Request) {
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "AI is not configured. Add AI_API_KEY to the server environment." },
      { status: 503 },
    );
  }

  let prompt: unknown;
  try {
    const body: unknown = await request.json();
    prompt =
      typeof body === "object" && body !== null && "prompt" in body
        ? body.prompt
        : undefined;
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  if (typeof prompt !== "string" || prompt.trim().length < 8) {
    return NextResponse.json({ error: "Describe your idea in at least 8 characters." }, { status: 400 });
  }
  if (prompt.length > MAX_PROMPT_LENGTH) {
    return NextResponse.json({ error: "The idea must be 4,000 characters or fewer." }, { status: 400 });
  }

  const baseUrl = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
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
              "Create one complete, polished, self-contained HTML document for the user's app idea. Include its CSS and any small interactions inline. Make the interface responsive and use Arabic RTL if the request is in Arabic. Return only the HTML document, without markdown fences or commentary. Do not claim to implement real backend, authentication, payment, or external integrations; show clear demo-only UI for such features.",
          },
          { role: "user", content: prompt.trim() },
        ],
      }),
      signal: AbortSignal.timeout(90_000),
      cache: "no-store",
    });

    const result = (await upstream.json()) as ChatCompletionResponse;
    if (!upstream.ok) {
      console.error("AI provider request failed", upstream.status, result.error?.message);
      return NextResponse.json(
        { error: "The AI provider could not generate this project. Check provider settings and try again." },
        { status: 502 },
      );
    }

    const html = result.choices?.[0]?.message?.content?.trim();
    if (!html || !/<html[\s>]/i.test(html)) {
      return NextResponse.json(
        { error: "The AI provider returned an invalid project document. Please try again." },
        { status: 502 },
      );
    }
    return NextResponse.json({ html });
  } catch (error) {
    console.error("AI generation request failed", error);
    return NextResponse.json(
      { error: "Could not reach the AI provider. Check the server connection and try again." },
      { status: 502 },
    );
  }
}
