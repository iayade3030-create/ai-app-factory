import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GRAPH_VERSION = "v27.0";
const FIELDS = ["messages", "messaging_postbacks"];

function authorized(request: NextRequest) {
  const supplied = request.headers.get("x-nexora-setup-secret");
  const expected = process.env.NEXORA_SETUP_SECRET;
  return Boolean(expected && supplied && supplied === expected);
}

export async function POST(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized. Check the setup secret." }, { status: 401 });
  }

  const pageId = process.env.META_PAGE_ID;
  const pageToken = process.env.PAGE_ACCESS_TOKEN;
  if (!pageId || !pageToken) {
    return NextResponse.json(
      { error: "Missing META_PAGE_ID or PAGE_ACCESS_TOKEN environment variable." },
      { status: 503 }
    );
  }

  try {
    const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/subscribed_apps`);
    url.searchParams.set("subscribed_fields", FIELDS.join(","));
    url.searchParams.set("access_token", pageToken);

    const response = await fetch(url, { method: "POST", cache: "no-store" });
    const result = await response.json();

    if (!response.ok || result?.error || result?.success !== true) {
      return NextResponse.json(
        {
          error: "Meta did not confirm the Page webhook subscription.",
          metaCode: result?.error?.code ?? null,
          metaSubcode: result?.error?.error_subcode ?? null,
          metaMessage: result?.error?.message ?? "Unexpected response from Meta.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ success: true, subscribedFields: FIELDS });
  } catch {
    return NextResponse.json({ error: "Could not reach Meta Graph API." }, { status: 502 });
  }
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized. Check the setup secret." }, { status: 401 });
  }

  const pageId = process.env.META_PAGE_ID;
  const pageToken = process.env.PAGE_ACCESS_TOKEN;
  if (!pageId || !pageToken) {
    return NextResponse.json({ error: "Missing META_PAGE_ID or PAGE_ACCESS_TOKEN." }, { status: 503 });
  }

  try {
    const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/subscribed_apps`);
    url.searchParams.set("access_token", pageToken);
    const response = await fetch(url, { cache: "no-store" });
    const result = await response.json();

    if (!response.ok || result?.error) {
      return NextResponse.json(
        {
          error: "Could not read the Page webhook subscriptions.",
          metaCode: result?.error?.code ?? null,
          metaMessage: result?.error?.message ?? "Unexpected response from Meta.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ success: true, subscriptions: result?.data ?? [] });
  } catch {
    return NextResponse.json({ error: "Could not reach Meta Graph API." }, { status: 502 });
  }
}
