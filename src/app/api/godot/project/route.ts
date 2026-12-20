import { NextResponse } from "next/server";
import { Buffer } from "node:buffer";
import { deflateRawSync } from "node:zlib";

export const runtime = "nodejs";
export const maxDuration = 10;

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeZip(files: Array<{ name: string; content: string }>): Buffer {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, "utf8");
    const raw = Buffer.from(file.content, "utf8");
    const compressed = deflateRawSync(raw);
    const crc = crc32(raw);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x0800, 6);
    header.writeUInt16LE(8, 8);
    header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(compressed.length, 18);
    header.writeUInt32LE(raw.length, 22);
    header.writeUInt16LE(name.length, 26);
    local.push(header, name, compressed);
    const directory = Buffer.alloc(46);
    directory.writeUInt32LE(0x02014b50, 0);
    directory.writeUInt16LE(20, 4);
    directory.writeUInt16LE(20, 6);
    directory.writeUInt16LE(0x0800, 8);
    directory.writeUInt16LE(8, 10);
    directory.writeUInt32LE(crc, 16);
    directory.writeUInt32LE(compressed.length, 20);
    directory.writeUInt32LE(raw.length, 24);
    directory.writeUInt16LE(name.length, 28);
    directory.writeUInt32LE(offset, 42);
    central.push(directory, name);
    offset += header.length + name.length + compressed.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}

async function readLimitedJson(request: Request): Promise<unknown> {
  if (!request.body) throw new Error("EMPTY_BODY");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 2048) {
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

function safeGameName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").slice(0, 40);
  return cleaned.length >= 2 ? cleaned : null;
}

export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > 2048) return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  let body: unknown;
  try {
    body = await readLimitedJson(request);
  } catch (cause) {
    if (cause instanceof Error && cause.message === "BODY_TOO_LARGE") {
      return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
    }
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const gameName = safeGameName(typeof body === "object" && body !== null ? (body as Record<string, unknown>).gameName : null);
  if (!gameName) return NextResponse.json({ error: "Enter a game name between 2 and 40 characters." }, { status: 422 });

  const project = [
    "config_version=5", "", "[application]",
    'config/name="' + gameName.replace(/"/g, '\\"') + '"',
    'run/main_scene="res://Main.tscn"', "",
    "[display]", "window/size/viewport_width=1280", "window/size/viewport_height=720",
    "window/size/window_width_override=1280", "window/size/window_height_override=720", "",
    "[rendering]", 'renderer/rendering_method="gl_compatibility"',
    'renderer/rendering_method.mobile="gl_compatibility"',
    'environment/defaults/default_clear_color=Color(0.055, 0.07, 0.12, 1)', ""
  ].join("\n");

  const scene = [
    "[gd_scene load_steps=2 format=3]", "",
    '[ext_resource type="Script" path="res://main.gd" id="1"]', "",
    '[node name="Nexora2D" type="Node2D"]', 'script = ExtResource("1")', ""
  ].join("\n");

  const script = [
    "extends Node2D", "",
    "const FLOOR_Y := 610.0", "const GRAVITY := 1500.0",
    "const MOVE_SPEED := 360.0", "const JUMP_FORCE := -620.0", "",
    "var player := Vector2(130, FLOOR_Y)", "var velocity := Vector2.ZERO",
    "var coins := [Vector2(420, 500), Vector2(690, 420), Vector2(960, 500)]",
    "var score := 0", "var grounded := true", "",
    "func _physics_process(delta: float) -> void:",
    '    var direction := Input.get_axis("ui_left", "ui_right")',
    "    velocity.x = direction * MOVE_SPEED",
    '    if grounded and Input.is_action_just_pressed("ui_accept"):',
    "        velocity.y = JUMP_FORCE", "        grounded = false",
    "    velocity.y += GRAVITY * delta", "    player += velocity * delta",
    "    if player.y >= FLOOR_Y:", "        player.y = FLOOR_Y",
    "        velocity.y = 0.0", "        grounded = true",
    "    for index in range(coins.size() - 1, -1, -1):",
    "        if player.distance_to(coins[index]) < 42.0:",
    "            coins.remove_at(index)", "            score += 1",
    "    player.x = clampf(player.x, 24.0, 1256.0)", "    queue_redraw()", "",
    "func _draw() -> void:",
    '    draw_rect(Rect2(0, 0, 1280, 720), Color("#10182b"))',
    '    draw_circle(Vector2(1080, 130), 74, Color("#263b62"))',
    '    draw_rect(Rect2(0, FLOOR_Y + 24, 1280, 96), Color("#263c36"))',
    '    draw_rect(Rect2(0, FLOOR_Y + 24, 1280, 8), Color("#6ed6a1"))',
    '    draw_rect(Rect2(320, 540, 190, 18), Color("#6677a8"))',
    '    draw_rect(Rect2(610, 465, 190, 18), Color("#6677a8"))',
    '    draw_rect(Rect2(900, 540, 190, 18), Color("#6677a8"))',
    "    for coin in coins:", '        draw_circle(coin, 13, Color("#ffd166"))',
    '        draw_circle(coin, 7, Color("#fff0a8"))',
    '    draw_circle(player + Vector2(0, -22), 22, Color("#8d79ff"))',
    '    draw_circle(player + Vector2(7, -28), 5, Color.WHITE)',
    '    draw_string(ThemeDB.fallback_font, Vector2(28, 48), "COINS: " + str(score), HORIZONTAL_ALIGNMENT_LEFT, -1, 28, Color.WHITE)',
    '    draw_string(ThemeDB.fallback_font, Vector2(28, 84), "Move: arrows    Jump: Space / Enter", HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color("#c5cee4"))', ""
  ].join("\n");

  const readme = [
    "# " + gameName, "",
    "A playable Godot 4 2D starter generated by NEXORA AI.", "",
    "## Run it",
    "1. Install Godot 4.3 or newer.",
    "2. Extract this ZIP.",
    "3. Import the folder containing project.godot in Godot.",
    "4. Press F5 to run.", "",
    "## Controls",
    "- Move: Left/Right arrows.",
    "- Jump: Space/Enter (ui_accept).",
    "- Collect the three coins to increase the score.", "",
    "This is a starter prototype with simple drawn shapes and a flat floor. Advanced physics, art assets, levels, sound, and mobile controls are not included yet.", ""
  ].join("\n");

  const archive = makeZip([
    { name: "project.godot", content: project },
    { name: "Main.tscn", content: scene },
    { name: "main.gd", content: script },
    { name: "README.md", content: readme }
  ]);
  return new NextResponse(new Uint8Array(archive), {
    headers: {
      "Content-Type": "application/zip",
      'Content-Disposition': 'attachment; filename="nexora-godot-2d-starter.zip"',
      "Cache-Control": "no-store"
    }
  });
}
