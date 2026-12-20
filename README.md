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
- An Android mode that converts prompts into validated app specifications (1–5 screens and a fixed set of safe UI components).
- Native Kotlin project ZIP export from the validated specification, ready to open in Android Studio.
- An Android GitHub Actions workflow that builds both the fixed starter and a representative project generated through the real `/api/android/project` endpoint. The generated project is compiled with Gradle and Android SDK; both debug APKs are uploaded as short-lived artifacts.

## Not implemented yet

Real user accounts, session/JWT authentication, PostgreSQL persistence, durable per-user quotas, cloud build queues, automatic on-demand builds for each end user, APK/AAB signing, Godot game generation, and desktop exports are **not implemented**. The CI workflow proves that a representative generated Android project can compile; it is not a user-facing build service and does not build arbitrary user projects on demand.

The generation endpoints still have no end-user authentication or durable distributed rate limiter. Do not expose them publicly with a paid provider key until both are added. The in-browser project history is not a backup and does not sync between devices.

To export a prompt-generated Android source project, select **Android app** in the workspace, describe the app, then choose **Download Android project**. Open the ZIP contents as a project in Android Studio and build it locally. This downloads source code, not an APK.

To inspect the automated Android build, open [the Android APK workflow](https://github.com/iayade3030-create/ai-app-factory/actions/workflows/android-apk.yml). A successful run uploads `nexora-android-starter-debug` and `nexora-android-generated-smoke-test` artifacts for seven days. These are unsigned debug builds for testing, not production releases.

See [the Arabic roadmap](docs/ROADMAP_AR.md) for the staged product plan and security requirements.

## Checks

- `npm run lint`
- `npm run typecheck`
- `npm run build`

These checks also run in GitHub Actions on pushes and pull requests.
