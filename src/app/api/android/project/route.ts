import { NextResponse } from "next/server";
import { Buffer } from "node:buffer";
import { deflateRawSync } from "node:zlib";

export const runtime = "nodejs";
export const maxDuration = 20;

const MAX_BODY_BYTES = 64_000;
const COMPONENT_TYPES = new Set(["text", "button", "input", "card", "list", "toggle"]);

type Spec = {
  appName: string;
  packageId: string;
  language: "ar" | "en";
  primaryColor: string;
  screens: Array<{
    id: string;
    title: string;
    components: Array<{ type: string; label: string }>;
  }>;
};

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

function validateSpec(value: unknown): Spec | null {
  if (!isRecord(value)) return null;
  const { appName, packageId, language, primaryColor, screens } = value;
  if (typeof appName !== "string" || appName.trim().length < 2 || appName.length > 40) return null;
  if (typeof packageId !== "string" || !/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*){1,4}$/.test(packageId)) return null;
  if (language !== "ar" && language !== "en") return null;
  if (typeof primaryColor !== "string" || !/^#[0-9A-Fa-f]{6}$/.test(primaryColor)) return null;
  if (!Array.isArray(screens) || screens.length < 1 || screens.length > 5) return null;

  const ids = new Set<string>();
  const safeScreens: Spec["screens"] = [];
  for (const screen of screens) {
    if (!isRecord(screen) || typeof screen.id !== "string" || !/^[a-z][a-z0-9_]{0,23}$/.test(screen.id)) return null;
    if (ids.has(screen.id) || typeof screen.title !== "string" || screen.title.trim().length < 1 || screen.title.length > 48) return null;
    ids.add(screen.id);
    if (!Array.isArray(screen.components) || screen.components.length > 12) return null;
    const components: Spec["screens"][number]["components"] = [];
    for (const component of screen.components) {
      if (!isRecord(component) || typeof component.type !== "string" || !COMPONENT_TYPES.has(component.type)) return null;
      if (typeof component.label !== "string" || component.label.trim().length < 1 || component.label.length > 120) return null;
      components.push({ type: component.type, label: component.label.trim() });
    }
    safeScreens.push({ id: screen.id, title: screen.title.trim(), components });
  }

  return {
    appName: appName.trim(),
    packageId,
    language,
    primaryColor,
    screens: safeScreens,
  };
}

function kotlinString(value: string): string {
  return JSON.stringify(value).replace(/\$/g, "\\$");
}

function xmlEscape(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeZip(files: Array<{ name: string; content: string }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const name = Buffer.from(file.name, "utf8");
    const raw = Buffer.from(file.content, "utf8");
    const compressed = deflateRawSync(raw);
    const checksum = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x21, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, name, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x21, 14);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, name);
    offset += local.length + name.length + compressed.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, centralDirectory, end]);
}

function buildKotlin(spec: Spec): string {
  const titles = spec.screens.map((screen) => kotlinString(screen.title)).join(", ");
  const screenLists = spec.screens.map((screen) => {
    if (screen.components.length === 0) return "emptyList<Pair<String, String>>()";
    return "listOf(" + screen.components.map((component) =>
      kotlinString(component.type) + " to " + kotlinString(component.label)
    ).join(", ") + ")";
  }).join(",\n        ");

  return [
    "package " + spec.packageId,
    "",
    "import android.app.Activity",
    "import android.content.res.ColorStateList",
    "import android.graphics.Color",
    "import android.graphics.drawable.GradientDrawable",
    "import android.os.Bundle",
    "import android.view.View",
    "import android.widget.Button",
    "import android.widget.EditText",
    "import android.widget.LinearLayout",
    "import android.widget.ScrollView",
    "import android.widget.Switch",
    "import android.widget.TextView",
    "import android.widget.Toast",
    "",
    "class MainActivity : Activity() {",
    "    private lateinit var contentContainer: LinearLayout",
    "    private val accentColor = Color.parseColor(" + kotlinString(spec.primaryColor) + ")",
    "    private val screenTitles = listOf(" + titles + ")",
    "    private val screenComponents = listOf(",
    "        " + screenLists,
    "    )",
    "",
    "    override fun onCreate(savedInstanceState: Bundle?) {",
    "        super.onCreate(savedInstanceState)",
    "        val root = LinearLayout(this).apply {",
    "            orientation = LinearLayout.VERTICAL",
    "            setPadding(20, 20, 20, 20)",
    "            setBackgroundColor(Color.rgb(16, 18, 27))",
    "            layoutDirection = if (" + (spec.language === "ar" ? "true" : "false") + ") View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR",
    "        }",
    "        val appTitle = TextView(this).apply {",
    "            text = " + kotlinString(spec.appName),
    "            textSize = 26f",
    "            setTextColor(accentColor)",
    "            setPadding(0, 12, 0, 20)",
    "        }",
    "        root.addView(appTitle)",
    "        val navigation = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }",
    "        screenTitles.forEachIndexed { index, title ->",
    "            val button = Button(this).apply {",
    "                text = title",
    "                setTextColor(Color.WHITE)",
    "                backgroundTintList = ColorStateList.valueOf(accentColor)",
    "                setOnClickListener { showScreen(index) }",
    "            }",
    "            navigation.addView(button, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))",
    "        }",
    "        root.addView(navigation)",
    "        val scroll = ScrollView(this)",
    "        contentContainer = LinearLayout(this).apply {",
    "            orientation = LinearLayout.VERTICAL",
    "            setPadding(0, 20, 0, 20)",
    "        }",
    "        scroll.addView(contentContainer)",
    "        root.addView(scroll, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))",
    "        setContentView(root)",
    "        showScreen(0)",
    "    }",
    "",
    "    private fun showScreen(index: Int) {",
    "        contentContainer.removeAllViews()",
    "        val heading = TextView(this).apply {",
    "            text = screenTitles[index]",
    "            textSize = 22f",
    "            setTextColor(Color.WHITE)",
    "            setPadding(0, 0, 0, 20)",
    "        }",
    "        contentContainer.addView(heading)",
    "        screenComponents[index].forEach { component ->",
    "            val view: View = when (component.first) {",
    "                \"text\" -> TextView(this).apply { text = component.second; textSize = 16f; setTextColor(Color.WHITE) }",
    "                \"button\" -> Button(this).apply { text = component.second; setOnClickListener { Toast.makeText(this@MainActivity, component.second, Toast.LENGTH_SHORT).show() } }",
    "                \"input\" -> EditText(this).apply { hint = component.second; setSingleLine(true) }",
    "                \"card\" -> TextView(this).apply { text = component.second; textSize = 16f; setTextColor(Color.WHITE); setPadding(20, 20, 20, 20); background = GradientDrawable().apply { setColor(Color.rgb(35, 38, 52)); cornerRadius = 20f } }",
    "                \"list\" -> TextView(this).apply { text = \"• \" + component.second; textSize = 16f; setTextColor(Color.WHITE) }",
    "                \"toggle\" -> Switch(this).apply { text = component.second; setTextColor(Color.WHITE) }",
    "                else -> TextView(this).apply { text = component.second; setTextColor(Color.WHITE) }",
    "            }",
    "            contentContainer.addView(view, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { bottomMargin = 14 })",
    "        }",
    "    }",
    "}",
    "",
  ].join("\n");
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_BODY_BYTES) return jsonError("Request body is too large.", 413);

  let body: unknown;
  try {
    body = await readLimitedJson(request);
  } catch (cause) {
    if (cause instanceof Error && cause.message === "BODY_TOO_LARGE") return jsonError("Request body is too large.", 413);
    return jsonError("Request body must be valid JSON.", 400);
  }

  const spec = validateSpec(isRecord(body) ? body.spec : undefined);
  if (!spec) return jsonError("The Android specification is invalid. Generate it again and retry.", 422);

  const packagePath = spec.packageId.replace(/\./g, "/");
  const appGradle = [
    'plugins {',
    '    id("com.android.application")',
    '    id("org.jetbrains.kotlin.android")',
    '}',
    '',
    'android {',
    '    namespace = "' + spec.packageId + '"',
    '    compileSdk = 35',
    '    defaultConfig {',
    '        applicationId = "' + spec.packageId + '"',
    '        minSdk = 23',
    '        targetSdk = 35',
    '        versionCode = 1',
    '        versionName = "1.0.0"',
    '    }',
    '    buildTypes { release { isMinifyEnabled = false } }',
    '    compileOptions {',
    '        sourceCompatibility = JavaVersion.VERSION_17',
    '        targetCompatibility = JavaVersion.VERSION_17',
    '    }',
    '    kotlinOptions { jvmTarget = "17" }',
    '}',
    '',
  ].join("\n");

  const manifest = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<manifest xmlns:android="http://schemas.android.com/apk/res/android">',
    '    <application android:allowBackup="false" android:label="@string/app_name" android:supportsRtl="true" android:theme="@android:style/Theme.Material.Light.NoActionBar">',
    '        <activity android:name=".MainActivity" android:exported="true">',
    '            <intent-filter>',
    '                <action android:name="android.intent.action.MAIN" />',
    '                <category android:name="android.intent.category.LAUNCHER" />',
    '            </intent-filter>',
    '        </activity>',
    '    </application>',
    '</manifest>',
    '',
  ].join("\n");

  const files = [
    { name: "settings.gradle.kts", content: 'pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }\ndependencyResolutionManagement { repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS); repositories { google(); mavenCentral() } }\nrootProject.name = "NexoraGenerated"\ninclude(":app")\n' },
    { name: "build.gradle.kts", content: 'plugins {\n    id("com.android.application") version "8.7.3" apply false\n    id("org.jetbrains.kotlin.android") version "2.0.21" apply false\n}\n' },
    { name: "gradle.properties", content: "org.gradle.jvmargs=-Xmx2g -Dfile.encoding=UTF-8\nandroid.useAndroidX=true\nkotlin.code.style=official\n" },
    { name: "app/build.gradle.kts", content: appGradle },
    { name: "app/src/main/AndroidManifest.xml", content: manifest },
    { name: "app/src/main/res/values/strings.xml", content: '<?xml version="1.0" encoding="utf-8"?>\n<resources><string name="app_name">' + xmlEscape(spec.appName) + '</string></resources>\n' },
    { name: "app/src/main/java/" + packagePath + "/MainActivity.kt", content: buildKotlin(spec) },
    { name: "README.md", content: "# " + spec.appName + "\n\nNative Android starter generated from a validated NEXORA specification.\n\n## Build\nOpen this folder in Android Studio with JDK 17 and Android SDK Platform 35, or use Gradle 8.9 and run gradle assembleDebug.\n\nDebug APK output: app/build/outputs/apk/debug/app-debug.apk.\n\nThis project is a functional UI prototype. Buttons show demo feedback; inputs and toggles are local UI only. No backend, payments, accounts, or production signing are included.\n" },
  ];

  const archive = makeZip(files);
  return new NextResponse(new Uint8Array(archive), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="nexora-android-project.zip"',
      "Cache-Control": "no-store",
    },
  });
}
