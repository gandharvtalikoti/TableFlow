# admin-panel

Next.js 14 (app router) — the **super-admin** panel for the TableFlow implementation team.
Used internally to onboard and manage restaurant tenants, staff, plans, and platform-wide settings.

- **Port:** 3002
- **Package:** `@tableflow/admin-panel`

## Run

```bash
pnpm --filter @tableflow/admin-panel dev
```

## Structure

```
app/         App-router routes, layouts, and global styles
components/   Reusable UI components
hooks/        Client React hooks
lib/          API client and helpers (lib/api.ts wraps NEXT_PUBLIC_API_URL)
```

Shared types/constants come from `@tableflow/shared` (listed in `transpilePackages`).
Tailwind is configured with the TableFlow brand color (orange-500).

> Scaffold only — no feature code yet.
