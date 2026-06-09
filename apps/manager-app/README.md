# manager-app

Next.js 14 (app router) — the **real-time dashboard for restaurant managers**. Managers watch
incoming orders flow in live, track table sessions, and manage their restaurant's day-to-day service.

- **Port:** 3001
- **Package:** `@tableflow/manager-app`

## Run

```bash
pnpm --filter @tableflow/manager-app dev
```

## Structure

```
app/         App-router routes, layouts, and global styles
components/   Reusable UI components
hooks/        Client React hooks
lib/          API client and helpers (lib/api.ts wraps NEXT_PUBLIC_API_URL)
```

Shared types/constants come from `@tableflow/shared` (listed in `transpilePackages`).
Real-time order updates arrive over the API server's WebSocket channel.
Tailwind is configured with the TableFlow brand color (orange-500).

> Scaffold only — no feature code yet.
