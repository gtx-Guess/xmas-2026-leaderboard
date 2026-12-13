# Christmas Party Leaderboard

[![Tests](https://github.com/gtx-Guess/xmas-2026-leaderboard/actions/workflows/ci.yml/badge.svg)](https://github.com/gtx-Guess/xmas-2026-leaderboard/actions/workflows/ci.yml)

A live leaderboard for a family Christmas party, run from a TV and a phone.

<p align="center">
  <img src="docs/screenshots/tv-board.jpg" alt="The TV during a game: the Now playing banner, the current top 3 as photo ornaments, and the leaderboard with titles and points" width="420">
</p>

- **Guests** scan a QR code, take a selfie, decorate it with stickers, add their name and get a festive title ("Eggnog Enthusiast", "Naughty List Auditor"…).
- **The TV** shows everyone as a photo ornament on a live, auto-scrolling leaderboard, with snowfall, a game-in-progress podium, a confetti celebration for each game's winners, and Santa's sleigh flying past now and then (with real sleigh bells).
- **The host** runs the night from their phone: start a game, pick 1st, 2nd and 3rd place, undo mistakes, fix names and points.

No accounts, no app to install: it's one small Node server with a SQLite file, deployed to Railway (a few dollars a month).

Built for one party on Dec 24, 2026 (see `PRD.md` for the original brief and `progress.md` for the build log). It's easy to make it yours: see [Make it yours](#make-it-yours).

## How a night goes

1. Print the QR sign from `/qr` and put it near the TV (the TV also shows the QR code).
2. Open `/tv` on the TV. Click the page once so the browser allows the sleigh-bell sound.
3. Guests scan, take a selfie, add stickers and their name, and appear on the board. They can edit their photo later from their phone.
4. On your phone, open `/admin` and enter the PIN. Start a game ("Ugly sweater contest"). The TV shows a "Now playing" banner with the current top 3.
5. When it's over, press **End game & pick results**, tap who came 1st (and optionally 2nd and 3rd), then **Show results on TV**. The TV plays a 10-second podium celebration.
6. At the end of the night, press **Show final standings on TV**: a "Tonight's champions" podium of the overall top 3 that stays up until you close it.

## Screenshots

| Winner celebration on the TV | End-of-night finale |
| --- | --- |
| <img src="docs/screenshots/tv-celebration.jpg" alt="Confetti celebration: the winner's ornament, name and points, with 2nd place underneath"> | <img src="docs/screenshots/tv-finale.jpg" alt="Tonight's champions: the overall top 3 on gold, silver and bronze plinths, with a tie sharing 3rd place"> |

| Guest: stickers | Guest: you're in | Host: pick results | Host: players |
| --- | --- | --- | --- |
| <img src="docs/screenshots/phone-stickers.jpg" alt="Sticker editor: a selfie with a Santa hat, sunglasses and holly" width="200"> | <img src="docs/screenshots/phone-youre-in.jpg" alt="You're in screen with the guest's ornament, title, place and points" width="200"> | <img src="docs/screenshots/admin-results.jpg" alt="Admin results picker with 1st and 2nd place filled in" width="200"> | <img src="docs/screenshots/admin-players.jpg" alt="Admin players list with titles, rename and remove, and plus or minus 50 points" width="200"> |

(Demo data: the faces are drawn placeholders, not real guests.)

## Features

- **Points:** a lone winner gets 100. With 2nd and 3rd place it's 150 / 100 / 50. The host can also add or take away points in steps of 50.
- **Titles:** every guest gets a unique random title when they join, reshuffled every 10 minutes. The top 3 get special ones ("Head Elf", "Reindeer Royalty", "Bronze Bauble Baron").
- **Mistakes are fixable:** undo the last results, set results later from History, rename or remove players, cancel a game.
- **End-of-night finale:** a "Tonight's champions" podium of the overall top 3 (ties share a step) that stays on the TV until the host closes it.
- **Test tools** in admin: fly Santa now, preview a celebration, shuffle titles, replay a game's real results.
- **Live everywhere:** the TV, the admin phone and every guest's "You're in!" screen update instantly over WebSockets, and reconnect on their own.
- **Fits any screen:** the TV view is designed for a tall window (half of a TV) but also works full screen and on a laptop.

## Pages

| Page | Who | What |
| --- | --- | --- |
| `/join` (and `/`) | Guests, via the QR code | Selfie, stickers, name, then a live "You're in!" screen with their place, points and title |
| `/tv` | The TV | QR code, live leaderboard, game banner and podium, celebrations, Santa |
| `/admin` | The host's phone | PIN, games and results, players and points, history, test tools |
| `/qr` | Printing | A big QR code sign. Print it from a desktop browser. |

Add `?celebrate=3` to `/tv` to shorten celebrations to 3 seconds, and `?sleigh=now` to make Santa fly right away (both are handy for testing).

## Run it locally

Needs Node 20 or later (the Docker image uses 22).

```bash
npm install
npm run dev          # API on :3000 + Vite on :5173
```

Open http://localhost:5173/tv, `/join` and `/admin` (PIN `2204` unless you set `ADMIN_PIN`). For local settings, copy `.env.example` to `.env` (it's git-ignored). The camera needs `localhost` or HTTPS, so to try `/join` on a real phone, deploy it or use a tunnel.

Add some fake guests and games:

```bash
node scripts/seed.mjs http://localhost:3000 25 --games
```

Production-style:

```bash
npm run build
ADMIN_PIN=1234 PUBLIC_URL=http://localhost:3000 DATA_DIR=./data npm start
```

## Tests

```bash
npm run typecheck
npm test             # server unit and API tests (Vitest + supertest)
npm run e2e          # Playwright: builds the app, runs it on a temp database, drives the TV, phone and admin
```

GitHub Actions runs all three on every push (`.github/workflows/ci.yml`).

## Make it yours

| To change | Edit |
| --- | --- |
| The TV heading | Set `PARTY_NAME` (see below). For other wording, `client/src/tv/TvPage.tsx` and `client/src/QrPage.tsx` |
| The titles | `server/titles.ts` (regular titles and the top-3 specials) |
| Stickers | Add an SVG to `client/public/stickers/` and an entry (id, label, aspect ratio, size) to `client/src/join/stickers.ts` |
| Points per place | `pointsFor` in `server/party.ts` (and its mirror in `client/src/admin/PlayerPicker.tsx`) |
| Colors and fonts | `client/src/theme.css` |
| Celebration length | `CELEBRATE_MS` in `client/src/tv/TvPage.tsx` |
| How often Santa flies | `client/src/tv/Sleigh.tsx` |

## Environment variables

| Variable | Required | Meaning |
| --- | --- | --- |
| `PARTY_NAME` | no | Your family or host name. `PARTY_NAME=Smith` makes the TV say "A Smith Christmas" (and the tab title and QR sign follow). Without it: "Christmas Leaderboard". |
| `ADMIN_PIN` | **yes, for a public deploy** | PIN for `/admin`. Defaults to `2204`, so set your own. Changing it logs out every admin device. |
| `DATA_DIR` | yes on Railway | Where `party.db` and `photos/` live. Must be the volume mount path (`/data`). Defaults to `./data` locally. |
| `PUBLIC_URL` | no | Public base URL the QR code points to, e.g. `https://my-party.up.railway.app`. Defaults to `https://$RAILWAY_PUBLIC_DOMAIN` on Railway. Set it if you rename the domain. |
| `PORT` | no | Railway sets it. Defaults to 3000. |

## Deploy to Railway

1. `railway login`, then from this folder `railway init` (new project) and `railway up`. That builds the `Dockerfile`; `railway.json` sets the `/api/health` health check.
2. Add a volume to the service, mounted at **`/data`** (`railway volume add --mount-path /data`, or in the dashboard: service → Settings → Volumes). Without it, players and photos vanish on every redeploy.
3. Set the variables: `railway variable set DATA_DIR=/data ADMIN_PIN=<your pin>`.
4. Generate a public domain: service → Settings → Networking → Generate Domain (or `railway domain`). If you later rename it, set `PUBLIC_URL` to the new address so the QR code follows.
5. Redeploy (`railway up`) so the variables and volume take effect. `https://<domain>/api/health` should return `{"ok":true}`.
6. Open `https://<domain>/qr` on a computer and print it. Scan it with your phone to check it opens `/join`.
7. On your phone, open `/admin`, enter the PIN and do a test game: start, pick a winner, undo. Then remove the test player.
8. Keep one replica only (SQLite on a volume). Data is kept after the party; there is no reset button. To start fresh, delete the volume's contents.

## How it's built

- **Server** (`server/`): Node + TypeScript, Express 5, Socket.IO, better-sqlite3. `party.ts` holds all the rules (joining, games, scoring, titles, undo), `app.ts` the HTTP routes and live events, `db.ts` the schema migrations.
- **Client** (`client/`): React + Vite, three views: `join/`, `tv/` and `admin/`. `components/Ornament.tsx` is the photo-in-an-ornament used everywhere.
- **Photos** are composed in the browser (selfie + stickers into a 480px JPEG) and stored on the volume.
- **Admin auth** is a PIN exchanged for an HMAC token kept on the device.

## License

MIT, see `LICENSE`. Fork away.

## Credits

- Sleigh bells: "Sleigh bells.wav" by The Midnite Wolf, [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Sleigh_bells.wav), CC0.
- Fonts: [Mountains of Christmas](https://fonts.google.com/specimen/Mountains+of+Christmas) and [Nunito](https://fonts.google.com/specimen/Nunito), SIL Open Font License, via Fontsource.
- Stickers, Santa's sleigh and the rest of the art were drawn for this project as SVG.
