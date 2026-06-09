# @tableflow/api

The TableFlow backend: a [Fastify](https://fastify.dev/) server exposing a REST API and a
WebSocket endpoint for real-time order events. Talks to PostgreSQL through `@tableflow/db`
and shares types/constants via `@tableflow/shared`.

## Run

```bash
pnpm --filter @tableflow/api dev     # tsx watch, hot reload
pnpm --filter @tableflow/api build   # compile to dist/
pnpm --filter @tableflow/api start   # run compiled output
```

Listens on `API_PORT` (default **4000**), host `API_HOST` (default `0.0.0.0`).

## Layout

```
src/
  index.ts          Entry point — builds the server and listens (with graceful shutdown)
  server.ts         buildServer() factory — registers plugins, routes, websocket
  config.ts         Env-driven runtime config
  routes/
    index.ts        Route registration hub
    health.ts       GET /health probe
  websocket/
    index.ts        GET /ws — real-time order event channel (scaffold)
```

## Endpoints (current)

- `GET /health` — service liveness
- `GET /ws` — WebSocket channel (echo placeholder)

Feature routes (restaurants, menu, sessions, orders, OTP verification, payments) will be added
under `src/routes/` as work progresses.

## Environment

Reads `API_PORT`, `API_HOST`, `CLIENT_ORIGINS`, `DATABASE_URL`, `REDIS_URL` (see root `.env.example`).
