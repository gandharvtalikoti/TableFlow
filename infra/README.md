# infra

Local development infrastructure for TableFlow.

## docker-compose.yml

Brings up the full local stack:

| Service       | Image / build         | Port |
| ------------- | --------------------- | ---- |
| postgres      | postgres:16-alpine    | 5432 |
| redis         | redis:7-alpine        | 6379 |
| api           | repo `Dockerfile`     | 4000 |
| customer-app  | repo `Dockerfile`     | 3000 |
| manager-app   | repo `Dockerfile`     | 3001 |
| admin-panel   | repo `Dockerfile`     | 3002 |

The `api` and app services share the repo-root `Dockerfile`, selecting their workspace through the
`WORKSPACE` build arg (a pnpm filter). Postgres and Redis have healthchecks; the app/api services
wait on them.

## Usage

```bash
# from the repo root
pnpm docker:up      # docker compose -f infra/docker-compose.yml up -d
pnpm docker:down

# or directly
docker compose -f infra/docker-compose.yml up -d --build
```

> For day-to-day work you may prefer running just the datastores in Docker
> (`docker compose -f infra/docker-compose.yml up -d postgres redis`) and the
> apps/api on the host with `pnpm dev`.
