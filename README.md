# NEXORA AI

An early, runnable NEXORA AI prototype. It currently generates **web-only HTML prototypes** through an OpenAI-compatible provider. Generated output is previewed in a sandboxed iframe and can be downloaded as an `.html` file. Projects are stored in the current browser's local storage.

## Run locally

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and set `AI_API_KEY`. Optionally set `AI_BASE_URL` and `AI_MODEL` for another OpenAI-compatible provider.
4. Run `npm run dev` and open [http://localhost:3000](http://localhost:3000).

The API key is read only by the server route and must never be exposed in a `NEXT_PUBLIC_*` variable. Without a configured key, generation returns an explicit configuration error.

## Current scope

- Arabic RTL interface with an English toggle.
- Prompt-based generation through a configurable OpenAI-compatible chat-completions API.
- Sandboxed web preview, HTML download, and browser-local project history.
- Prompt validation and explicit error responses.

User accounts, PostgreSQL persistence, cloud build queues, Android APK/AAB signing, and game/desktop exports are **not implemented**. The app does not execute generated code on the application server or claim that a native build has completed.

Do not expose this generation endpoint publicly with a provider key until authentication and durable rate limiting are implemented. The current prototype has no user identity or usage quotas.

## Checks

- `npm run typecheck`
- `npm run lint`
- `npm run build`
