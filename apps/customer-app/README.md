# customer-app

Next.js 14 (app router) — the web app **customers** open after scanning a table QR code.
They browse the menu and place orders from their phone. No authentication.

- **Port:** 3000
- **Package:** `@tableflow/customer-app`

## Run

```bash
pnpm --filter @tableflow/customer-app dev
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
