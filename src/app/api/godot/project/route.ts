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
      if (total > 16_384) {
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
  if (length > 16_384) return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  let body: unknown;
  try {
    body = await readLimitedJson(request);
  } catch (cause) {
    if (cause instanceof Error && cause.message === "BODY_TOO_LARGE") {
      return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
    }
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const input = typeof body === "object" && body !== null ? body as Record<string, unknown> : {};
  const spec = input.spec === undefined
    ? input
    : typeof input.spec === "object" && input.spec !== null && !Array.isArray(input.spec)
      ? input.spec as Record<string, unknown>
      : null;
  if (!spec) return NextResponse.json({ error: "A valid game specification is required." }, { status: 422 });
  const gameName = safeGameName(spec.gameName ?? input.gameName);
  if (!gameName) return NextResponse.json({ error: "Enter a game name between 2 and 40 characters." }, { status: 422 });
  const theme = spec.theme === undefined ? "neon" : spec.theme;
  const difficulty = spec.difficulty === undefined ? "normal" : spec.difficulty;
  const platformCount = spec.platformCount === undefined ? 4 : spec.platformCount;
  const coinCount = spec.coinCount === undefined ? 4 : spec.coinCount;
  const hazardCount = spec.hazardCount === undefined ? 2 : spec.hazardCount;
  const levelLength = spec.levelLength === undefined ? 1800 : spec.levelLength;
  if (!["neon", "forest", "sunset"].includes(String(theme))) {
    return NextResponse.json({ error: "Choose a supported game theme." }, { status: 422 });
  }
  if (!["easy", "normal", "hard"].includes(String(difficulty))) {
    return NextResponse.json({ error: "Choose a supported difficulty." }, { status: 422 });
  }
  if (!Number.isInteger(platformCount) || Number(platformCount) < 3 || Number(platformCount) > 8 ||
      !Number.isInteger(coinCount) || Number(coinCount) < 4 || Number(coinCount) > 12 ||
      !Number.isInteger(hazardCount) || Number(hazardCount) < 0 || Number(hazardCount) > 5 ||
      !Number.isInteger(levelLength) || Number(levelLength) < 1400 || Number(levelLength) > 2600) {
    return NextResponse.json({ error: "The game specification contains unsupported level values." }, { status: 422 });
  }
  const platformColor = theme === "forest" ? "Color(0.20, 0.48, 0.34)" : theme === "sunset" ? "Color(0.72, 0.32, 0.28)" : "Color(0.32, 0.40, 0.62)";
  const backgroundColor = theme === "forest" ? "Color(0.035, 0.10, 0.07, 1)" : theme === "sunset" ? "Color(0.14, 0.055, 0.08, 1)" : "Color(0.055, 0.07, 0.12, 1)";
  const startingLives = difficulty === "easy" ? 5 : difficulty === "hard" ? 2 : 3;
  const moveSpeed = difficulty === "hard" ? "390.0" : "340.0";

  const project = [
    "config_version=5", "", "[application]",
    'config/name="' + gameName.replace(/"/g, '\\"') + '"',
    'run/main_scene="res://Main.tscn"', "",
    "[display]", "window/size/viewport_width=1280", "window/size/viewport_height=720",
    "window/size/window_width_override=1280", "window/size/window_height_override=720", "",
    "[rendering]", 'renderer/rendering_method="gl_compatibility"',
    'renderer/rendering_method.mobile="gl_compatibility"',
    "textures/vram_compression/import_etc2_astc=true",
    'environment/defaults/default_clear_color=' + backgroundColor, ""
  ].join("\n");

  const scene = [
    "[gd_scene load_steps=2 format=3]", "",
    '[ext_resource type="Script" path="res://main.gd" id="1"]', "",
    '[node name="Nexora2D" type="Node2D"]', 'script = ExtResource("1")', ""
  ].join("\n");

  const script = [
    "extends Node2D", "",
    "const LEVEL_WIDTH := " + Number(levelLength) + ".0",
    "const FLOOR_Y := 650.0",
    "const PLAYER_START := Vector2(100, 560)",
    "const PLATFORM_COUNT := " + Number(platformCount),
    "const COIN_COUNT := " + Number(coinCount),
    "const HAZARD_COUNT := " + Number(hazardCount),
    "const PLATFORM_COLOR := " + platformColor,
    "const STARTING_LIVES := " + startingLives,
    "const MOVE_SPEED := " + moveSpeed,
    "const JUMP_VELOCITY := -620.0",
    "",
    "var player: CharacterBody2D",
    "var score := 0",
    "var lives := STARTING_LIVES",
    "var score_label: Label",
    "var message_label: Label",
    "var coin_nodes: Array[Area2D] = []",
    "var hazard_nodes: Array[Area2D] = []",
    "var finished := false",
    "",
    "func _ready() -> void:",
    "    _build_level()",
    "    _build_hud()",
    "    _spawn_player()",
    "    _update_hud()",
    "",
    "func _build_level() -> void:",
    "    _make_platform(Vector2(LEVEL_WIDTH / 2.0, FLOOR_Y + 40), Vector2(LEVEL_WIDTH, 80), Color(0.16, 0.25, 0.23))",
    "    for i in range(PLATFORM_COUNT):",
    "        var platform_x := 300.0 + float(i) * ((LEVEL_WIDTH - 600.0) / float(max(1, PLATFORM_COUNT - 1)))",
    "        var platform_y := 520.0 - float(i % 2) * 80.0",
    "        _make_platform(Vector2(platform_x, platform_y), Vector2(210, 24), PLATFORM_COLOR)",
    "    _build_collectibles()",
    "    for i in range(HAZARD_COUNT):",
    "        var hazard_x := 520.0 + float(i) * ((LEVEL_WIDTH - 1040.0) / float(max(1, HAZARD_COUNT - 1)))",
    "        _make_hazard(Vector2(hazard_x, FLOOR_Y - 60.0))",
    "",
    "func _build_collectibles() -> void:",
    "    for i in range(COIN_COUNT):",
    "        var coin_x := 260.0 + float(i) * ((LEVEL_WIDTH - 520.0) / float(max(1, COIN_COUNT - 1)))",
    "        var coin_y := 465.0 - float(i % 2) * 80.0",
    "        _make_coin(Vector2(coin_x, coin_y))",
    "",
    "func _make_platform(position: Vector2, size: Vector2, tint: Color) -> void:",
    "    var platform := StaticBody2D.new()",
    "    platform.position = position",
    "    var shape_node := CollisionShape2D.new()",
    "    var shape := RectangleShape2D.new()",
    "    shape.size = size",
    "    shape_node.shape = shape",
    "    platform.add_child(shape_node)",
    "    var visual := Polygon2D.new()",
    "    visual.polygon = PackedVector2Array([Vector2(-size.x / 2, -size.y / 2), Vector2(size.x / 2, -size.y / 2), Vector2(size.x / 2, size.y / 2), Vector2(-size.x / 2, size.y / 2)])",
    "    visual.color = tint",
    "    platform.add_child(visual)",
    "    add_child(platform)",
    "",
    "func _make_coin(position: Vector2) -> void:",
    "    var coin := Area2D.new()",
    "    coin.position = position",
    "    var hitbox := CollisionShape2D.new()",
    "    var circle := CircleShape2D.new()",
    "    circle.radius = 18.0",
    "    hitbox.shape = circle",
    "    coin.add_child(hitbox)",
    "    var visual := Polygon2D.new()",
    "    var points := PackedVector2Array()",
    "    for i in range(12):",
    "        var angle := TAU * float(i) / 12.0",
    "        points.append(Vector2(cos(angle), sin(angle)) * 13.0)",
    "    visual.polygon = points",
    "    visual.color = Color(1.0, 0.78, 0.25)",
    "    coin.add_child(visual)",
    "    coin.body_entered.connect(_on_coin_body_entered.bind(coin))",
    "    add_child(coin)",
    "    coin_nodes.append(coin)",
    "",
    "func _make_hazard(position: Vector2) -> void:",
    "    var hazard := Area2D.new()",
    "    hazard.position = position",
    "    var hitbox := CollisionShape2D.new()",
    "    var shape := CircleShape2D.new()",
    "    shape.radius = 22.0",
    "    hitbox.shape = shape",
    "    hazard.add_child(hitbox)",
    "    var visual := Polygon2D.new()",
    "    visual.polygon = PackedVector2Array([Vector2(-22, 18), Vector2(0, -22), Vector2(22, 18)])",
    "    visual.color = Color(0.95, 0.25, 0.32)",
    "    hazard.add_child(visual)",
    "    hazard.body_entered.connect(_on_hazard_body_entered)",
    "    add_child(hazard)",
    "    hazard_nodes.append(hazard)",
    "",
    "func _on_hazard_body_entered(body: Node2D) -> void:",
    "    if body != player or finished:",
    "        return",
    "    lives -= 1",
    "    if lives <= 0:",
    "        finished = true",
    "        message_label.text = \"Game over! Press R to retry.\"",
    "    else:",
    "        player.position = PLAYER_START",
    "        player.velocity = Vector2.ZERO",
    "    _update_hud()",
    "",
    "func _spawn_player() -> void:",
    "    player = CharacterBody2D.new()",
    "    player.position = PLAYER_START",
    "    player.name = \"Player\"",
    "    var hitbox := CollisionShape2D.new()",
    "    var shape := CapsuleShape2D.new()",
    "    shape.radius = 15.0",
    "    shape.height = 42.0",
    "    hitbox.shape = shape",
    "    player.add_child(hitbox)",
    "    var visual := Polygon2D.new()",
    "    visual.polygon = PackedVector2Array([Vector2(-13, -20), Vector2(13, -20), Vector2(15, 14), Vector2(0, 21), Vector2(-15, 14)])",
    "    visual.color = Color(0.56, 0.47, 1.0)",
    "    player.add_child(visual)",
    "    add_child(player)",
    "    var camera := Camera2D.new()",
    "    camera.position_smoothing_enabled = true",
    "    camera.position_smoothing_speed = 6.0",
    "    camera.limit_left = 0",
    "    camera.limit_right = int(LEVEL_WIDTH)",
    "    camera.limit_top = 0",
    "    camera.limit_bottom = 720",
    "    player.add_child(camera)",
    "",
    "func _build_hud() -> void:",
    "    var layer := CanvasLayer.new()",
    "    add_child(layer)",
    "    score_label = Label.new()",
    "    score_label.position = Vector2(24, 20)",
    "    score_label.add_theme_font_size_override(\"font_size\", 26)",
    "    layer.add_child(score_label)",
    "    message_label = Label.new()",
    "    message_label.position = Vector2(24, 58)",
    "    message_label.add_theme_font_size_override(\"font_size\", 16)",
    "    layer.add_child(message_label)",
    "    if DisplayServer.is_touchscreen_available():",
    "        _make_touch_button(layer, \"◀\", \"ui_left\", Vector2(28, 600))",
    "        _make_touch_button(layer, \"▶\", \"ui_right\", Vector2(132, 600))",
    "        _make_touch_button(layer, \"JUMP\", \"ui_accept\", Vector2(1080, 590))",
    "        _make_touch_button(layer, \"↻\", \"ui_cancel\", Vector2(1190, 590))",
    "",
    "func _make_touch_button(layer: CanvasLayer, caption: String, action: StringName, button_position: Vector2) -> void:",
    "    var control := Button.new()",
    "    control.text = caption",
    "    control.position = button_position",
    "    control.custom_minimum_size = Vector2(92, 82)",
    "    control.focus_mode = Control.FOCUS_NONE",
    "    control.add_theme_font_size_override(\"font_size\", 22)",
    "    control.button_down.connect(_press_action.bind(action))",
    "    control.button_up.connect(_release_action.bind(action))",
    "    layer.add_child(control)",
    "",
    "func _press_action(action: StringName) -> void:",
    "    Input.action_press(action)",
    "",
    "func _release_action(action: StringName) -> void:",
    "    Input.action_release(action)",
    "",
    "func _physics_process(delta: float) -> void:",
    "    if finished:",
    "        if Input.is_action_just_pressed(\"ui_cancel\"):",
    "            _reset_level()",
    "        return",
    "    var direction := Input.get_axis(\"ui_left\", \"ui_right\")",
    "    player.velocity.x = direction * MOVE_SPEED",
    "    if player.is_on_floor() and Input.is_action_just_pressed(\"ui_accept\"):",
    "        player.velocity.y = JUMP_VELOCITY",
    "    player.velocity.y += player.get_gravity().y * delta",
    "    player.move_and_slide()",
    "    if player.position.y > FLOOR_Y + 300:",
    "        _reset_level()",
    "",
    "func _on_coin_body_entered(body: Node2D, coin: Area2D) -> void:",
    "    if body != player or not is_instance_valid(coin):",
    "        return",
    "    coin_nodes.erase(coin)",
    "    coin.queue_free()",
    "    score += 1",
    "    _update_hud()",
    "    if score == COIN_COUNT:",
    "        finished = true",
    "        message_label.text = \"Level complete! Press R to play again.\"",
    "",
    "func _update_hud() -> void:",
    "    score_label.text = \"COINS: %d / %d   LIVES: %d\" % [score, COIN_COUNT, lives]",
    "    if not finished:",
    "        message_label.text = \"Move: arrows   Jump: Space / Enter   Restart: R\"",
    "",
    "func _reset_level() -> void:",
    "    score = 0",
    "    lives = STARTING_LIVES",
    "    finished = false",
    "    for coin in coin_nodes:",
    "        if is_instance_valid(coin):",
    "            coin.queue_free()",
    "    coin_nodes.clear()",
    "    _build_collectibles()",
    "    player.position = PLAYER_START",
    "    player.velocity = Vector2.ZERO",
    "    _update_hud()",
    "",
    "func _input(event: InputEvent) -> void:",
    "    if event is InputEventKey and event.pressed and not event.echo and event.keycode == KEY_R:",
    "        _reset_level()",
    ""
  ].join("\n");

  const readme = [
    "# " + gameName, "",
    "A playable Godot 4 2D platformer starter generated by NEXORA AI.", "",
    "## Run it",
    "1. Install Godot 4.3 or newer.",
    "2. Extract this ZIP.",
    "3. Import the folder containing project.godot in Godot.",
    "4. Press F5 to run.", "",
    "## Controls",
    "- Move: Left/Right arrows.",
    "- Jump: Space/Enter (ui_accept).",
    "- Restart: R.",
    "- Touch devices: on-screen left, right, and jump buttons appear automatically.",
    "- Avoid red hazards; you have " + startingLives + " lives.",
    "- Touch devices also get a restart button.",
    "- Collect all " + coinCount + " coins to complete the level.", "",
    "This starter uses CharacterBody2D player movement, StaticBody2D platforms and boundaries, Area2D coin pickups and hazards, collision shapes, a bounded following camera, score and lives HUD, fall recovery, restart, and optional touchscreen controls. It remains a template with simple generated shapes; custom art, audio, and multiple levels are not included yet.", ""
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
