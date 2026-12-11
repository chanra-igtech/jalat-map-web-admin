# Jalat Map Web Admin

The admin web UI of the Jalat map platform: plain TypeScript and Vite, no framework, like jalat-map-web. It is built into a small nginx image, `map-web-admin`.

It covers four screens:

- **Overview:** health of the gateway and every engine, the active map data, the common places sync.
- **API keys:** list, create (the key is shown once), edit scopes, limit, origins and expiry, and revoke.
- **Common places:** sync status and history, the rows left out and why, "Sync now" (and force), and a map preview.
- **Datasets & pipeline:** published map data versions with their manifest and validation report, and the pipeline history.

## How it reaches the admin service

On the server, the platform's edge (jalat-map-config) serves this app and the admin API on the same address:

| Path | Goes to | Who can reach it |
|---|---|---|
| `/admin/` | this image | `OPS_ALLOW` (office/VPN) |
| `/admin/v1/` | the admin service (jalat-map-api, `main-admin.js`) | `OPS_ALLOW`, plus the admin token on every call |
| `/admin/v1/health/gateway` | the gateway's `/health` | `OPS_ALLOW` |
| `/styles`, `/tiles`, `/fonts` | the map (for the preview) | public |

The browser talks only to that one origin, so the admin service needs no CORS, and this image has no settings or secrets: it is the same in every environment.

## Sign-in and security

There are no admin users yet. You sign in with the environment's **admin token** (`ADMIN_TOKEN`, the secret `admin_token` on the server). Anyone with the token is an admin, so share it only with the people who run the platform.

- **Storage:** the token is kept in `sessionStorage` only. It is gone when the tab closes, and it is never put in localStorage, cookies, URLs or logs.
- **Rejected token:** a 401 from the API clears it and shows the sign-in screen again.
- **Network:** set `OPS_ALLOW` in the server's `stack.env` to the office/VPN network. With the default `all`, the token is the only protection.
- **Browser headers:** the image's nginx sends a strict Content-Security-Policy (scripts from this origin only, no framing). All text from the API is inserted as text, never as HTML (`h()` in `src/ui.ts`).
- **Rate limit:** the edge limits `/admin/v1/` per address (`admin_per_ip`, 10 requests/s).

Changing the token: see "Admin service" in jalat-map-config's `docs/operations/api.md`.

## Start here (new developers)

Run the platform locally first (the "Start here" section of the jalat-map-config README), with this repository cloned next to the others:

```
Jalat-Map-Service/
  jalat-map-config/
  jalat-map-api/
  jalat-map-web/
  jalat-map-web-admin/   ← this one
```

Then the local stack builds this image too and serves it at http://localhost:8080/admin/. Sign in with `ADMIN_TOKEN` from `jalat-map-config/deploy/.env`.

You need Node 20.19+ or 22.12+ (`.nvmrc` pins 20.19.1) and **npm 11**: `npm i -g npm@11`, or prefix commands with `npx -y npm@11`.

```bash
npm ci
npm run dev        # http://localhost:5174/admin/ : /admin/v1 → admin service (127.0.0.1:3101), the rest → edge (:8080)
npm test           # unit tests (also run in the image build)
npm run build      # type check + production build into dist/
ADMIN_TOKEN=... npm run test:e2e   # Playwright against the local stack (E2E_BASE_URL, default http://localhost:8080)
```

The e2e tests create an API key and revoke it, and run a common places sync.

### Code map

```
src/
  main.ts            sign-in screen, layout, hash router (#/overview, #/api-keys, #/common-places, #/datasets)
  api.ts             AdminApi: Bearer token, envelope unwrapping, ApiError; types mirror jalat-map-api's admin DTOs
  auth.ts            token in sessionStorage; basic token checks before calling the API
  key-form.ts        API key form → request body, with the API's validation rules
  format.ts          dates, sizes, skipped-row reasons, readable error messages
  router.ts          hash → page
  styles.ts          picks the preview map style from /styles/index.json
  places-map.ts      MapLibre preview of the common places layer (loaded only on that page)
  ui.ts              h() element builder, table, modal, confirm, toast
  pages/             one module per screen
nginx/default.conf   serves dist/ under /admin/ with the security headers
e2e/                 Playwright tests
```

### Adding a screen for a new admin endpoint

1. Add the endpoint to jalat-map-api's admin app first. That repository owns the API and its validation.
2. Add its types and a method to `AdminApi` in `src/api.ts`.
3. Add `src/pages/<name>.ts`: a `Page` that renders into `root`, and returns a cleanup function if it starts anything (timers, maps).
4. Add it to `ROUTES` in `src/router.ts` and to `PAGES` in `src/main.ts`.
5. Put pure logic in a module with a `.test.ts`. Add a Playwright check if the screen changes data.

## Deploy

Releases are git tags. Merge first, then tag the merged commit and push the tag:

| Tag | Deploys to | The commit must be on |
|---|---|---|
| `v1.4.0-dev.1`, `-dev.2`, ... | dev server | `development` |
| `v1.4.0-rc.1`, `-rc.2`, ... | UAT server | `uat` |
| `v1.4.0` | production | `master` |

```bash
git switch development && git pull
git tag -a v1.4.0-dev.1 -m "v1.4.0-dev.1" && git push origin v1.4.0-dev.1
```

- Pushing to a branch no longer deploys. Changes still flow `development` → `uat` → `master`; CI refuses a tag in the wrong format or on a commit that isn't on its environment's branch.
- CI runs the unit tests and build, pushes `map-web-admin:<tag>` (plus `:<sha>` and `:latest`) to SWR, then runs `deploy.sh --set web-admin=<tag>` on the node.
- Release notes: after the deploy, CI publishes the tag as a GitHub Release (Releases page) with notes grouped from the commit messages (`feat:`, `fix:`, `refactor:` ...) since the previous release of the same kind. `-dev`/`-rc` are pre-releases. Preview before tagging: `scripts/release-notes.sh HEAD <previous tag>`.
- Redeploy a release: run the environment's workflow from the Actions tab and pick the tag under "Use workflow from".
- Rollback, on the node: `sudo /opt/jalat-map/deploy/scripts/deploy.sh --set web-admin=<earlier tag>` (`--show` lists the history).

The repository secrets are the same as jalat-map-web's (`DEV_*`, `UAT_*`, `PROD_*`).

The service, its edge routes and `OPS_ALLOW` belong to jalat-map-config. Until this image's first deploy, the platform runs the `web-admin` service with 0 replicas and `/admin/` returns 502.
