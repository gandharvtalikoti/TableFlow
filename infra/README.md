# infra

Local development infrastructure for TableFlow.

## docker-compose.yml

Runs the local **datastores** only. The apps and API run on the host (`make dev` / `pnpm dev`)
and connect to these containers.

| Service  | Image            | Port | Credentials                          |
| -------- | ---------------- | ---- | ------------------------------------ |
| postgres | postgres:15-alpine | 5432 | user `tableflow` / pass `localdev`, db `tableflow_dev` |
| redis    | redis:7-alpine     | 6379 | —                                    |

Both services have healthchecks. Data persists in the `pgdata` / `redisdata` named volumes.

## Usage

```bash
# from the repo root
make up                                          # or:
docker compose -f infra/docker-compose.yml up -d --wait

make down                                         # or:
docker compose -f infra/docker-compose.yml down

# wipe data volumes too
docker compose -f infra/docker-compose.yml down -v
```

Apps/API point at these services via:

```
DATABASE_URL=postgres://tableflow:localdev@localhost:5432/tableflow_dev
REDIS_URL=redis://localhost:6379
```

> A repo-root `Dockerfile` exists for containerizing a workspace (e.g. for production builds);
> it is intentionally **not** wired into this compose file, which is datastores-only for local dev.
