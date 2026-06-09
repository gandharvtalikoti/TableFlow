# TableFlow — local development tasks.
# Run from the repo root in a bash-compatible shell (Linux/macOS, or Git Bash / WSL on Windows).

# pnpm isn't installed globally here; default to corepack. Override with `make PNPM=pnpm ...`.
PNPM        ?= corepack pnpm@9.15.0
COMPOSE     ?= docker compose -f infra/docker-compose.yml
DATABASE_URL ?= postgres://tableflow:localdev@localhost:5432/tableflow_dev
export DATABASE_URL

# Run psql inside the postgres container (no host psql required).
PSQL = $(COMPOSE) exec -T postgres psql -U tableflow -d tableflow_dev -v ON_ERROR_STOP=1

.DEFAULT_GOAL := help
.PHONY: help setup dev up down db-migrate db-seed db-reset

help: ## Show available commands
	@echo "TableFlow — make targets:"
	@echo "  make setup       Install deps, create .env files, start datastores, migrate + seed"
	@echo "  make dev         Run all apps + API in parallel (on the host)"
	@echo "  make up          Start Postgres + Redis (docker compose)"
	@echo "  make down        Stop Postgres + Redis"
	@echo "  make db-migrate  Apply pending SQL migrations"
	@echo "  make db-seed     Load demo data (packages/db/seed.sql)"
	@echo "  make db-reset    Drop schema, re-migrate, and re-seed"

setup: ## One-shot bootstrap of the local environment
	$(PNPM) install
	@[ -f .env ]                          || cp .env.example .env
	@[ -f packages/api/.env ]             || cp packages/api/.env.example packages/api/.env
	@[ -f apps/customer-app/.env.local ]  || cp apps/customer-app/.env.example apps/customer-app/.env.local
	@[ -f apps/manager-app/.env.local ]   || cp apps/manager-app/.env.example apps/manager-app/.env.local
	@[ -f apps/admin-panel/.env.local ]   || cp apps/admin-panel/.env.example apps/admin-panel/.env.local
	$(COMPOSE) up -d --wait
	$(MAKE) db-migrate
	$(MAKE) db-seed
	@echo "✓ Setup complete. Run 'make dev' to start the apps."

dev: ## Run all apps + API in parallel
	$(PNPM) dev

up: ## Start the local datastores
	$(COMPOSE) up -d --wait

down: ## Stop the local datastores
	$(COMPOSE) down

db-migrate: ## Apply pending migrations
	$(PNPM) --filter @tableflow/db migrate

db-seed: ## Load demo data
	$(PSQL) < packages/db/seed.sql
	@echo "✓ Seed data loaded."

db-reset: ## Drop schema, re-migrate, re-seed (DESTROYS local data)
	$(PSQL) -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
	$(MAKE) db-migrate
	$(MAKE) db-seed
	@echo "✓ Database reset."
