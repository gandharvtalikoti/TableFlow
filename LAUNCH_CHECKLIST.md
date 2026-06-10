# TableFlow v1 — Launch Checklist

Work top to bottom. Most items assume the local stack is up:

```bash
make up          # Postgres 15 + Redis 7
make db-migrate  # apply migrations
make db-seed     # demo data (Spice Garden, table tokens t1x2k…t6x7s, login manager@spicegarden.test / tableflow123)
make dev         # all apps + API
```

## Pre-flight

- [ ] **All env variables documented in `.env.example`** — root `.env.example` + per-app/API examples (`packages/api/.env.example`, `apps/*/.env.example`).
- [ ] **Database migrations run clean on a fresh DB** — `make db-reset` (drops schema, re-migrates, re-seeds) completes without errors.
- [ ] **Seed data loads without errors** — `make db-seed` finishes; `psql … -c "select count(*) from menu_items"` returns 8.
- [ ] **Automated API tests pass** — with the stack up: `pnpm --filter @tableflow/api test` (ordering flow, availability, QR).

## End-to-end flows

- [ ] **QR scan → place order works on a real mobile phone** — open `http://<lan-ip>:3000/spice-garden/t1x2k`, check in, order, see it in tracking.
- [ ] **KDS screen receives orders in real time** — place an order; it appears on `apps/manager-app` KDS within ~1s. *(KDS screen not yet built — see Outstanding below.)*
- [ ] **Item toggle on KDS greys out the item on the customer menu within 1 second** — toggle availability → customer menu updates via `AVAILABILITY_CHANGE` (manager KDS toggle UI pending; the API + customer side are wired).
- [ ] **Bill request notifies the manager dashboard** — customer taps "Request Bill" → `BILL_REQUESTED` on the outlet channel. *(Manager dashboard UI pending.)*
- [ ] **Email receipt received in inbox (not spam)** — set `RESEND_API_KEY` + `RECEIPT_FROM_EMAIL`; mark a session paid; receipt worker sends via Resend and sets `receipts.email_sent = true`.

## Performance & compatibility

- [ ] **App loads in under 3 seconds on 4G** — Chrome DevTools → Network → "Fast 4G" throttle; check the `[tti]` console log (target <2s for QR → menu).
- [ ] **Works on Chrome Android and Safari iOS** — check-in, menu, cart, tracking; verify sticky headers and 360px layout.
- [ ] **Error states tested:**
  - [ ] Invalid QR → "This QR code is not valid"
  - [ ] Offline at submit → order queued + "You're offline" banner, auto-places on reconnect
  - [ ] Out-of-stock at submit → item flagged red, removed, "just sold out" toast

## Production hardening

- [ ] **No console errors in the production build** — `pnpm --filter @tableflow/customer-app build` then run and check the console.
- [ ] **All secrets in env, none hardcoded** — grep for keys/secrets; `JWT_SECRET`, `ADMIN_SECRET`, `RESEND_API_KEY`, DB creds all come from env (the API throws on missing required vars in production).
- [ ] TLS/HTTPS in front of the API and apps (WSS for WebSockets).
- [ ] CORS `CLIENT_ORIGINS` set to the real customer/manager origins.

---

## Outstanding before a real v1 (not yet built)

- Manager **floor map** dashboard and **KDS** screen (the WebSocket/orders backend they consume is ready).
- Admin **onboarding wizard** + **QR/PDF** export (needs S3 bucket/creds; `qrcode`/`pdfkit`; `table_token_history` migration).

> The integration tests under `packages/api/src/__tests__/` were written but **not executed in CI yet** — run them against a live Postgres + Redis before sign-off.
