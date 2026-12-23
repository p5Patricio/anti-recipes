# @anti-recipes/server

Local HTTP backend for **anti-recipes**. Runs on your PC on demand, receives sync pushes from the phone, writes to MongoDB Atlas, exports full Backup v3 snapshots, and proxies Gemini requests.

## Setup

1. Copy `.env.example` to `.env` inside `apps/server/` (never commit `.env`):

   ```bash
   cp apps/server/.env.example apps/server/.env
   ```

2. Fill in the values in `apps/server/.env`:
   - `MONGODB_URI` — MongoDB Atlas connection string including the database name (for example `mongodb+srv://user:pass@cluster.mongodb.net/anti_recipes`).
     If startup fails with `querySrv ECONNREFUSED`, Node's DNS resolver cannot answer SRV lookups on this machine; use Atlas's "Legacy URI String" (`mongodb://host1:27017,host2:27017,host3:27017/anti-recipes?ssl=true&replicaSet=...&authSource=admin`) instead.
   - `API_TOKEN` — shared secret used as `Authorization: Bearer <API_TOKEN>` between the phone and the server.
   - `GEMINI_API_KEY` — Gemini API key (optional; AI endpoints return `503` if empty).
   - `PORT` — HTTP port to listen on (optional; defaults to `8787`).

The server loads `apps/server/.env` automatically using Node 22+'s built-in `process.loadEnvFile` (or you can pass `--env-file=.env` directly to Node).

## Running locally

From the repository root:

```bash
npm run dev -w apps/server
```

The server binds to `0.0.0.0` (all network interfaces) on `PORT` (default `8787`) so your phone on the same Wi-Fi network can reach it.

## Reaching the server from your phone on LAN (Windows)

### 1. Find your PC's LAN IP

In PowerShell or Command Prompt:

```powershell
ipconfig
```

Look for the **IPv4 Address** under your active Wi-Fi or Ethernet adapter (for example `192.168.1.20`). Configure the mobile app's Cloud URL as `http://192.168.1.20:8787`.

### 2. Allow the port in Windows Firewall

Run PowerShell **as Administrator** once to allow inbound TCP connections on port `8787` on your Private (home) network profile:

```powershell
New-NetFirewallRule -DisplayName "anti-recipes server (8787)" -Direction Inbound -Protocol TCP -LocalPort 8787 -Action Allow -Profile Private
```

To remove the rule later:

```powershell
Remove-NetFirewallRule -DisplayName "anti-recipes server (8787)"
```

## Reaching the server outside home (Tailscale)

If you want to sync or use Gemini while away from your home Wi-Fi without opening router ports, install [Tailscale](https://tailscale.com/) on both your PC and your Android phone:

1. Start Tailscale on both devices under the same tailnet.
2. Start the server on your PC (`npm run dev -w apps/server`).
3. Use your PC's Tailscale IP (`100.x.y.z`) or MagicDNS hostname in the app's Cloud URL, for example `http://100.x.y.z:8787`.

All traffic between phone and PC travels encrypted over WireGuard while the server still requires `Authorization: Bearer <API_TOKEN>`.

## Endpoints

Every endpoint requires `Authorization: Bearer <API_TOKEN>`:

- `GET /health` — returns `{ "ok": true, "version": "0.1.0" }`.
- `POST /sync/push` — accepts `{ "entity": "<EntityName>", "rows": [...] }` (up to 500 rows), validates every row before writing, and performs last-write-wins upserts by `updatedAt`.
- `GET /export` — returns the entire database (including tombstones) as a Backup v3 JSON download.
- `POST /ai/recipe-from-ingredients` — accepts `{ "locale": "en"|"es", "ingredients": [{ "id", "name" }], "toolNames"?: ["..."] }` and returns a validated `RecipeDraft` from Gemini (`502` on invalid model output, `503` if `GEMINI_API_KEY` is unset).
- `POST /ai/ingredient-macros` — accepts `{ "locale": "en"|"es", "name": "..." }` and returns validated per-100 g `IngredientMacros` plus a suggested `category` from Gemini (`502` on invalid model output, `503` if `GEMINI_API_KEY` is unset).
