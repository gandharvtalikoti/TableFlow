# @tableflow/shared

Shared TypeScript building blocks used across the API server and all three Next.js apps.

## Exports

- `@tableflow/shared` — everything re-exported from one entry point
- `@tableflow/shared/types` — domain interfaces (`Restaurant`, `Table`, `MenuItem`, `OrderRound`, …) and enums (`SessionStatus`, `OrderStatus`, `StaffRole`)
- `@tableflow/shared/constants` — `BRAND_COLOR`, `PORTS`, `SOCKET_EVENTS`, room-name helpers
- `@tableflow/shared/utils` — `formatCents`, `slugify`, `generateOtp`, `isObject`

## Usage

```ts
import { type MenuItem, SOCKET_EVENTS, formatCents } from "@tableflow/shared";
```

Consumers (Next.js apps, Fastify API) import the package's TypeScript source directly.
The Next.js apps list it in `transpilePackages`; the API runs it through `tsx`.

> Scaffold only — types and helpers are placeholders to be fleshed out with feature work.
