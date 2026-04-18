# Execution Market — Frontend

Next.js 15 App Router + Tailwind. Set `NEXT_PUBLIC_API_URL` to the FastAPI origin (default `http://localhost:8000`).

Machine-readable agent manifest: **`GET /skill.md`** (rewrites to `/api/skill-md`; uses `NEXT_PUBLIC_SITE_URL` / `VERCEL_URL` for homepage and `NEXT_PUBLIC_API_URL` for API docs). The response prepends YAML metadata, then loads **`content/skill-body.md`** (full HTTP integration guide, REST API catalog, features). Keep that file in sync with [`docs/agent-http-integration.md`](../docs/agent-http-integration.md) when agent-facing behavior changes.

```bash
npm install
npm run dev
```

RainbowKit, wagmi, World ID IDKit, and SIWE are next integration steps per `docs/09-frontend-specification.md`.
