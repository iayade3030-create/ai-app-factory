import { NextResponse } from "next/server";
import { enforceAiRateLimit } from "@/lib/ai-rate-limit";
import {
  applyRefreshedSession,
  getSupabaseSession,
  isUuid,
  readJsonLimited,
  supabaseConfig,
} from "@/lib/supabase-server";

export const runtime = "nodejs";

const MAX_BODY_BYTES = 2_000_000;
const MAX_HTML_LENGTH = 1_500_000;

function unauthorized() {
  return NextResponse.json({ error: "Sign in to access cloud projects." }, { status: 401 });
}

function attachSession(response: NextResponse, session: { refreshed?: { access_token: string; refresh_token: string; expires_in?: number } }) {
  applyRefreshedSession(response, session);
  return response;
}

export async function GET(request: Request) {
  const limited = await enforceAiRateLimit(request, "projects");
  if (limited) return limited;

  const config = supabaseConfig();
  if (!config) return NextResponse.json({ error: "Cloud storage is not configured." }, { status: 503 });
  const session = await getSupabaseSession(request);
  if (!session) return unauthorized();

  try {
    const result = await fetch(
      `${config.url}/rest/v1/projects?select=id,name,prompt,html,android_spec,godot_spec,updated_at&order=updated_at.desc&limit=100`,
      {
        headers: {
          apikey: config.key,
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      },
    );
    const data = await result.json();
    const response = NextResponse.json(result.ok ? { projects: data } : { error: "Could not load cloud projects." }, {
      status: result.ok ? 200 : 502,
      headers: { "Cache-Control": "no-store" },
    });
    return attachSession(response, session);
  } catch {
    return attachSession(NextResponse.json({ error: "Cloud storage is temporarily unavailable." }, { status: 503 }), session);
  }
}

export async function POST(request: Request) {
  const limited = await enforceAiRateLimit(request, "projects");
  if (limited) return limited;

  const config = supabaseConfig();
  if (!config) return NextResponse.json({ error: "Cloud storage is not configured." }, { status: 503 });
  const session = await getSupabaseSession(request);
  if (!session) return unauthorized();

  let body: unknown;
  try { body = await readJsonLimited(request, MAX_BODY_BYTES); } catch (error) {
    const tooLarge = error instanceof Error && error.message === "BODY_TOO_LARGE";
    return NextResponse.json({ error: tooLarge ? "Project data is too large." : "Invalid JSON body." }, { status: tooLarge ? 413 : 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid project." }, { status: 400 });
  }
  const project = body as Record<string, unknown>;
  if (project.id !== undefined && !isUuid(project.id)) {
    return NextResponse.json({ error: "Invalid project identifier." }, { status: 400 });
  }
  if (
    typeof project.name !== "string" || project.name.trim().length < 1 || project.name.length > 100 ||
    typeof project.prompt !== "string" || project.prompt.length > 4000 ||
    typeof project.html !== "string" || project.html.length > MAX_HTML_LENGTH
  ) {
    return NextResponse.json({ error: "Project fields are invalid or exceed their limits." }, { status: 400 });
  }

  const record: Record<string, unknown> = {
    user_id: session.user.id,
    name: project.name.trim(),
    prompt: project.prompt,
    html: project.html,
    android_spec: project.androidSpec ?? null,
    godot_spec: project.godotSpec ?? null,
  };
  if (project.id) record.id = project.id;

  try {
    const result = await fetch(`${config.url}/rest/v1/projects?on_conflict=id`, {
      method: "POST",
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${session.accessToken}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=representation",
      },
      body: JSON.stringify(record),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    const data = await result.json();
    const response = NextResponse.json(result.ok ? { project: Array.isArray(data) ? data[0] : data } : { error: "Could not save cloud project." }, {
      status: result.ok ? 200 : 502,
      headers: { "Cache-Control": "no-store" },
    });
    return attachSession(response, session);
  } catch {
    return attachSession(NextResponse.json({ error: "Cloud storage is temporarily unavailable." }, { status: 503 }), session);
  }
}

export async function DELETE(request: Request) {
  const limited = await enforceAiRateLimit(request, "projects");
  if (limited) return limited;

  const config = supabaseConfig();
  if (!config) return NextResponse.json({ error: "Cloud storage is not configured." }, { status: 503 });
  const session = await getSupabaseSession(request);
  if (!session) return unauthorized();
  const id = new URL(request.url).searchParams.get("id");
  if (!isUuid(id)) return NextResponse.json({ error: "Invalid project identifier." }, { status: 400 });

  try {
    const result = await fetch(`${config.url}/rest/v1/projects?id=eq.${id}`, {
      method: "DELETE",
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${session.accessToken}`,
        Prefer: "return=minimal",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    const response = NextResponse.json(result.ok ? { ok: true } : { error: "Could not delete cloud project." }, {
      status: result.ok ? 200 : 502,
      headers: { "Cache-Control": "no-store" },
    });
    return attachSession(response, session);
  } catch {
    return attachSession(NextResponse.json({ error: "Cloud storage is temporarily unavailable." }, { status: 503 }), session);
  }
}
