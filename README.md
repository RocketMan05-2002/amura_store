# Amura Store

Back-office for Amura's storefront — manage offerings (DRP, Alpha, HIC, HEC, …),
their pricing (per 3-month window, e.g. ₹36,000 / 3 months for IND), and the
catalog of physical/digital products and services that compose them.

Two parts:

| Folder    | Stack                       | Role                                                            |
| --------- | --------------------------- | --------------------------------------------------------------- |
| `client/` | React + TypeScript (Vite)   | The back-office UI.                                             |
| `server/` | Node + TypeScript (Express) | Dev gateway: CORS proxy to the upstream storeV1 host + mock mode |

The real storeV1 business logic lives in `server/storeV1/` (provided by the
backend team). It's a module of a larger `amura-events-service` app and isn't
run directly here; the gateway either serves mock data or forwards to a running
upstream instance.

## Quick start (offline mock mode)

```bash
# 1. Gateway (serves /storeV1/* from mock data)
cd server && npm install && cp .env.example .env && npm run dev   # → http://localhost:8001

# 2. Frontend
cd client && npm install && npm run dev                            # → http://localhost:5173
```

Open http://localhost:5173. The dashboard loads its header + tenant card from
`POST /storeV1/user/me`.

## Pointing at the real backend

Edit `server/.env`:

```
STORE_MODE=live
STORE_V1_BASE=https://<your-upstream-host>      # e.g. an ngrok tunnel
```

The gateway then forwards every `/storeV1/*` request upstream verbatim (adding
the `ngrok-skip-browser-warning` header when configured). The frontend is
unchanged — it always calls `/storeV1/*` on its own origin and Vite proxies to
the gateway.

For production builds, set `VITE_API_BASE` to the gateway/host origin and
`VITE_DEV_TOKEN` is unnecessary (the app uses the signed-in Bearer token).

## API contract (storeV1)

- All endpoints are `POST` and accept `{ payLoad: { ... } }` (capital L).
- Success: `{ message, body }`. Validation error (400): `{ message, errors }`.
- `/storeV1/user/me` is an envelope exception — returns the raw user object.
- The typed client lives in [`client/src/api`](client/src/api); `api.<module>.<action>()`.
