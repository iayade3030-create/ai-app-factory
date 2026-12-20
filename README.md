# NEXORA AI — AI APP FACTORY

NEXORA AI is an evolving AI app-building platform. The current runnable milestone generates **web-only HTML prototypes** through an OpenAI-compatible provider. It previews the result in a sandboxed iframe and lets the user download an `.html` file. Projects are currently stored in the browser that created them.

## Run locally

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and set `AI_API_KEY`.
4. Optionally set `AI_BASE_URL` and `AI_MODEL` for another OpenAI-compatible provider.
5. Run `npm run dev` and open [http://localhost:3000](http://localhost:3000).

The API key is read only by the server route. Never expose it in a `NEXT_PUBLIC_*` variable or commit `.env.local`.

## Current implementation

- Arabic RTL interface with an English toggle.
- Prompt-based HTML prototype generation.
- Sandboxed preview and HTML download.
- Browser-local project history.
- Request validation, request-size limits, output-size limits, provider timeouts, and generic provider error responses.
- GitHub Actions checks for linting, TypeScript, and production builds.
- A minimal native Kotlin Android starter project under `templates/android`.
- A manual GitHub Actions workflow that builds a **starter debug APK** and uploads it as a short-lived artifact.
- An Android mode that converts prompts into validated app specifications (1–5 screens and a fixed set of safe UI components).
- Native Kotlin project ZIP export from the validated specification, ready to open in Android Studio.

## Not implemented yet

Real user accounts, session/JWT authentication, PostgreSQL persistence, durable per-user quotas, cloud build queues, automatic server-side builds of generated Android projects, APK/AAB signing, Godot game generation, and desktop exports are **not implemented**. The Android source ZIP is generated from a constrained UI specification, but the generated project is not yet compiled or tested automatically by the platform. The existing Android workflow still builds only the fixed starter template.

The generation endpoint still has no end-user authentication or durable distributed rate limiter. Do not expose it publicly with a paid provider key until both are added. The in-memory browser project history is not a backup and does not sync between devices.

To export a prompt-generated Android source project, select **Android app** in the workspace, describe the app, then choose **Download Android project**. Open the ZIP contents as a project in Android Studio and build it locally. This downloads source code, not an APK.

To test the starter APK pipeline, open **Actions → Android APK (starter) → Run workflow** on the `feat/android-starter-clean` branch. Download the `nexora-android-starter-debug` artifact from the completed run. This is a debug build for testing, not a signed production release.

See [the Arabic roadmap](docs/ROADMAP_AR.md) for the staged product plan and security requirements.

## Checks

- `npm run lint`
- `npm run typecheck`
- `npm run build`

These checks also run in GitHub Actions on pushes and pull requests.
