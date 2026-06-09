# Shared dev image for every TableFlow workspace (api + apps).
# Each compose service reuses this image and selects its workspace via the
# WORKSPACE build arg / env (a pnpm filter, e.g. @tableflow/api).
FROM node:20-slim

# pnpm via corepack
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

WORKDIR /app

# Install dependencies first (better layer caching).
COPY pnpm-workspace.yaml package.json .npmrc ./
COPY apps ./apps
COPY packages ./packages
RUN pnpm install

# Copy the rest of the repo.
COPY . .

ARG WORKSPACE=@tableflow/api
ENV WORKSPACE=$WORKSPACE

CMD ["sh", "-c", "pnpm --filter \"$WORKSPACE\" dev"]
