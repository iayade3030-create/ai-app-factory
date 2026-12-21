# NEXORA AI — AI APP FACTORY

NEXORA AI is an evolving AI app-building platform. The current prototype supports AI-generated web HTML prototypes, validated Android app specifications and Kotlin project exports, and an AI-assisted 2D Godot platformer workflow. Web prototypes preview in a sandboxed iframe; Godot projects can be downloaded as ZIP files and exported to debug APKs through GitHub Actions. Projects and game plans are stored locally in the browser that created them.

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
- A downloadable Godot 4 2D platformer starter ZIP with physics-based movement, collidable platforms, collectible coins, hazards, lives, score HUD, restart, and touchscreen controls on compatible devices. This is a starter template, not AI-generated full games.
- Safe Godot game customization with three visual themes and three difficulty levels; selected difficulty persists after respawn.
- An AI game-design mode that turns a natural-language idea into a validated 2D platformer plan (theme, difficulty, level length, platform/coin/hazard counts), previews the plan, and downloads a tailored Godot project ZIP and JSON spec. This uses the configured server-side AI provider.
- Game plans are saved in browser storage and included in version 3 project backups; older version 1 and 2 backups remain importable.
- A Godot 4.3 Android export workflow that builds and verifies an installable, debug-signed APK from the generated game project. It is manually triggered from GitHub Actions and uploads a 7-day artifact.
- Native Kotlin project ZIP export from the validated specification, ready to open in Android Studio.
- An Android GitHub Actions workflow that compiles a representative project generated through the real `/api/android/project` endpoint.
- Optional manual APK builds from a supplied validated Android specification using the workflow's `android_spec` input. The custom APK is uploaded as a short-lived debug artifact.

## Not implemented yet

Real user accounts, session/JWT authentication, PostgreSQL persistence, durable per-user quotas, cloud build queues, automatic on-demand builds for each end user, production APK/AAB signing, full AI-driven art/asset creation and unrestricted game generation, advanced 3D games, and desktop exports are **not implemented**. The current Godot feature is a customizable 2D starter platformer, not a full AI game generator. The manual Android APK workflow requires repository Actions access and produces a debug build for testing, not a Play Store release.

The generation endpoints still have no end-user authentication or durable distributed rate limiter. Do not expose them publicly with a paid provider key until both are added. The in-browser project history is not a backup and does not sync between devices.

To export a prompt-generated Android source project, select **Android app** in the workspace, describe the app, then choose **Download Android project**. Open the ZIP contents as a project in Android Studio and build it locally. This downloads source code, not an APK.

To build an APK from an AI-generated game plan, use **2D game**, describe the idea, then download **Game spec**. In the [Godot Android workflow](https://github.com/iayade3030-create/ai-app-factory/actions/workflows/godot-android-apk.yml), choose **Run workflow** and paste the JSON object into `game_spec`. Download `nexora-godot-android-debug` after the run succeeds. This is a debug test build, not a Play Store release.

To build a basic Godot Android test APK, open [the Godot Android workflow](https://github.com/iayade3030-create/ai-app-factory/actions/workflows/godot-android-apk.yml), choose **Run workflow**, enter the game title, theme, and difficulty, then download `nexora-godot-android-debug` from the completed run. The artifact expires after 7 days. The workflow uses a temporary debug keystore and is not suitable for publishing to Google Play.

To prepare a custom Android app debug APK, generate an Android specification and choose **Download APK spec**. Open the linked Android APK workflow, choose **Run workflow**, and paste the JSON file contents into `android_spec`. When the run succeeds, download `nexora-android-custom-debug` from its artifacts. This manual path requires repository Actions access and produces an unsigned debug APK; it is not an automatic public build service.

For an authorized repository collaborator to build a custom debug APK: open [the Android APK workflow](https://github.com/iayade3030-create/ai-app-factory/actions/workflows/android-apk.yml), choose **Run workflow**, and paste the raw JSON Android specification object (the `spec` value returned by `/api/android/spec`) into the optional `android_spec` field. The specification must fit the API's 16 KB request limit and pass server validation. Download `nexora-android-custom-debug` from the completed run. It is an unsigned debug APK for testing, not a production release. Leaving the field empty runs only the starter and representative smoke-test builds.

See [the Arabic roadmap](docs/ROADMAP_AR.md) for the staged product plan and security requirements.

## Checks

- `npm run lint`
- `npm run typecheck`
- `npm run build`
- GitHub Actions starts the built app, downloads a generated Godot ZIP, verifies its archive and key files, and checks invalid input rejection.

These checks also run in GitHub Actions on pushes and pull requests.
