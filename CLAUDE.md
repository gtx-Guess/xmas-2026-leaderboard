# CLAUDE.md

Christmas party leaderboard: guests join from their phones (`/join`), a TV shows the live board (`/tv`), the host runs games from `/admin`. See `README.md` for features and `PRD.md` for the original brief. `progress.md` is the build log: add a line for every feature or fix.

## Commands

- `npm run dev`: API on :3000 (tsx watch) + Vite on :5173. Vite proxies `/api`, `/photos` and `/socket.io` to `API_PORT` (default 3000).
- `npm run typecheck`, `npm test` (Vitest, `server/*.test.ts`), `npm run e2e` (Playwright, `e2e/`; builds, then runs the production server on :3210 with a fresh temp `DATA_DIR`).
- `node scripts/seed.mjs <baseUrl> <count> [--games]`: fake guests and games for screenshots.
- Before calling anything done: typecheck, `npm test` and `npm run e2e` all green. CI (`.github/workflows/ci.yml`) runs the same on every push; check it with `gh run list`.

## Architecture

- `server/party.ts` is the domain module (`createParty(db, dataDir, now)`): joining, photo edits, games, placings, points, titles, undo. Routes in `server/app.ts` stay thin: call party, then `broadcast()` (emits `state`) and any event (`winner`, `winnerUndone`, `sleigh`).
- Points are computed, never stored: from each finished game's 1st/2nd/3rd (`pointsFor`: lone winner 100, else 150/100/50) plus `players.points_adjustment` (steps of 50), clamped at 0. `pointsFor` is mirrored in `client/src/admin/PlayerPicker.tsx`; change both.
- Finale (`state.finale`, in memory in party.ts): `POST /api/admin/finale {show}`; starting a game turns it off. TV renders `tv/Finale.tsx`, grouping tied ranks on one step. Game replays: `POST /api/admin/games/:id/replay` re-emits real results.
- Party name: `PARTY_NAME` env -> `/api/config` -> `usePartyName()` (TV heading, tab title, QR sign). Empty means the generic "Christmas Leaderboard".
- Titles: `server/titles.ts`. Stored per player (`players.title`), unique among active players, reshuffled every 10 min by a server timer; top 3 with points show special titles computed in `leaderboard()`.
- Migrations: `server/db.ts`, an append-only array keyed by `PRAGMA user_version`. Never edit an existing entry; add a new one.
- Client: `client/src/{join,tv,admin}`, shared `components/Ornament.tsx`, `useParty.ts` (socket state), `api.ts` (all HTTP calls).
- Shared types live in `server/types.ts` and are imported by the client.

## Conventions

- Test celebrations use a negative `gameId` so they can never be undone or confused with a real game.
- TV testing hooks: `/tv?celebrate=N` (celebration seconds; e2e uses 3) and `/tv?sleigh=now`.
- The TV must fit both a tall half-screen window and a landscape laptop/TV: check new TV UI at 700x1080 and 1280x650.
- Admin confirm steps use the in-page `Sheet`/`Confirm`, never `window.confirm`.
- Playwright: before triggering a socket event (results, finale), wait for `.tv-row` on the TV so it is connected; otherwise the test is flaky on slow CI.
- README screenshots live in `docs/screenshots/` (demo data, generic heading, JPEG). Retake them when the UI changes visibly; a fresh look at them has caught real layout bugs.
- Playwright: use `exact: true` for short button names (e.g. "Rename" also matches player names containing it).

## Working here

- Stop dev servers by port (`lsof -ti tcp:PORT -sTCP:LISTEN | xargs -r kill`), never a broad `pkill`.
- Never `git stash` (it has wiped in-progress work here before).
- Deploy: `railway up --detach` uploads the local folder (not GitHub). Poll `railway deployment list --json` until `SUCCESS`.
- `PUBLIC_URL` on Railway drives the QR code; update it whenever the domain changes.
- Party-specific settings (`PARTY_NAME`, a real `ADMIN_PIN`) live in the untracked `.env` locally and in Railway variables. Never put a family name, real PIN or live URL in tracked files: the repo is public.
