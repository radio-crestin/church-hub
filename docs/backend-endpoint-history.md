# Backend endpoint: history
Text from `docs/backend-endpoint.md` that stopped being true, moved here verbatim, newest first, each under the date and change that replaced it.
Open it to see how a released version was set up, or why an old host still answers; grep it by host name (`grep -n "church-hub-api" docs/backend-endpoint-history.md`).

## 2026-12-07: one host, hub.radiocrestin.ro (feat/unify-hub-host)
Replaced by "One host" and "Switching new versions to the hub" in `docs/backend-endpoint.md`.

From "One base URL", item 3:

3. The current backend, `https://church-hub-api.radiocrestin.ro` (`DEFAULT_BACKEND_URL`), when neither is set: development servers and review builds use it too. The legacy backend, `https://churchub-backend.radiocrestin.ro` (the Cloudflare Worker), is only what released versions up to the switch call.

The section "Switching new versions to the new backend":

## Switching new versions to the new backend
1. Check the new backend is live: its secrets are filled and `https://church-hub-api.radiocrestin.ro/health/ready` answers.
2. Give it the same configuration as the Worker, with its own host: `PUBLIC_BASE_URL=https://church-hub-api.radiocrestin.ro`, `YOUTUBE_REDIRECT_URI`, `DRIVE_REDIRECT_URI`, `OWNER_REDIRECT_URI` on that host, and the Worker's `ALLOWED_ORIGINS`.
3. On the Google OAuth client, add these authorized redirect URIs, keeping the Worker's:
   - `https://church-hub-api.radiocrestin.ro/auth/youtube/callback`
   - `https://church-hub-api.radiocrestin.ro/auth/drive/callback`
   - `https://church-hub-api.radiocrestin.ro/sync/owner/callback`
4. Set the variable: `gh variable set BACKEND_PUBLIC_URL --body https://church-hub-api.radiocrestin.ro`.
5. Cut a release. Its sidecar has the new backend baked in; in the installed app, YouTube sign-in opens on the new host.

To roll back, `gh variable set BACKEND_PUBLIC_URL --body https://churchub-backend.radiocrestin.ro` and release again: builds bake the legacy backend.
