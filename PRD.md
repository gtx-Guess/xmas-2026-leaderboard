# Christmas Party Leaderboard: PRD and Build Plan

Party: family Christmas party, Dec 24, 2026. About 25 guests.
Host/admin: the host (only person who can change scores).
Hosting: Railway, one service.

This file is the single source of truth for Claude Code. Work through the Build Plan at the bottom one task at a time (Ralph loop style). Keep it simple: this is a one-night party app, not a product.

---

## 1. What the app is

A Kahoot-style party leaderboard. The games themselves happen offline (in the room). The app only:

1. Lets guests join by scanning a printed QR code, taking a selfie, decorating it with festive stickers, and entering their name.
2. Shows a live leaderboard on a big TV.
3. Lets the admin (the host) start a game, end it, and pick the one winner, from their phone.

Scoring: every game has exactly ONE winner. The winner gets 1 win. The leaderboard ranks players by number of wins. At the end of the night the top 3 get prizes. Ties are settled by an offline tiebreaker game, which the admin records as one more normal game. No special tie feature is needed.

## 2. Users and views

### 2.1 Guest join view (phone) - route `/join`
Reached from the QR code.
1. Take a selfie with the phone's front camera (in the browser).
2. Decorate the photo with stickers: drag to move, pinch or slider to resize, rotate if easy, tap to remove. Several stickers allowed.
3. Enter display name.
4. Tap Join. They appear on the leaderboard right away.
After joining, the guest sees a simple "You're in!" screen with their decorated photo and their current rank/wins (read-only, live updated). Guests can never change scores or other players.
If a guest reloads or rescans, they should land on their "You're in" screen (remember them via localStorage id), not create a duplicate.

Sticker set (festive, varied, at least ~12): Santa hat, Santa beard, elf hat, elf ears, reindeer antlers, red nose, mustaches (2-3 styles), Christmas sweater collar or scarf, snowflakes, holly, star/tree topper, candy cane, gift bow, sunglasses. Use simple SVG or PNG assets that ship with the app (draw them as SVG if no free assets are handy; no external network calls at runtime).

### 2.2 TV view - route `/tv`
Shown in a browser on a ~97 inch TV, but the app is only a TALL, NARROW panel on the LEFT side of the screen (a second panel on the right runs YouTube music separately, not part of this app). Design for roughly a portrait column, e.g. 600-900px wide by full height. Large, readable text from across a room.

The panel always shows:
- The join QR code (pointing to the public `/join` URL) with a short "Scan to join" label.
- The leaderboard: all players (about 25) with their decorated photo, name and win count, sorted by wins (then by name or join time). Compact rows; auto-scroll slowly if it doesn't fit. Highlight top 3 (gold/silver/bronze).

Two states:
- **Between games:** full leaderboard is the main focus.
- **Game in progress:** a big banner with the current game name ("Now playing: <game name>"), plus the current overall top 3. Full list can shrink below.
- When the admin picks a winner: briefly celebrate the winner (photo + name, a few seconds, confetti/snow animation), then return to the full leaderboard.

Updates live via websockets, no manual refresh. Reconnect automatically if the connection drops.

Festive look: dark green/red/gold theme, subtle snowfall, Christmas fonts for headings but plain readable fonts for names.

### 2.3 Admin view (phone) - route `/admin`
Protected by a static PIN, read from env var `ADMIN_PIN` (the host sets it in Railway). Enter it once; remember it on that device (cookie or localStorage token). Nothing confidential is in the app, so simple is fine.

Controls:
- **Start game:** text field for the game name only (no descriptions), then Start. Only one game can be running at a time.
- **End game / pick winner:** while a game is running, show the player list (photo + name, searchable) and tap one player as the winner, with a confirm step. This ends the game and gives that player 1 win.
- **Cancel game:** end a running game with no winner.
- **Undo winner:** undo the most recent winner (or any past game's winner from a game history list).
- **Players:** list of players with Rename and Remove (with confirm). Remove handles duplicate joins.
- **Game history:** list of finished games with winner names.

No reset button is needed. The data is kept after the party as a keepsake.

## 3. Tech stack (keep it simple)

- One Node.js (TypeScript) server: Express (or Fastify) + Socket.IO for live updates.
- React front end built with Vite and served as static files by the same server. One Railway service.
- SQLite (better-sqlite3) stored on a Railway volume (e.g. `/data/party.db`, path from env `DATA_DIR`).
- Photos: capture with `getUserMedia` (front camera) and fall back to `<input type="file" accept="image/*" capture="user">` if the camera API fails (iOS Safari quirks). Compose the photo plus stickers on a `<canvas>` (or with an SVG layer flattened to canvas), export as JPEG about 480px square at quality ~0.8, and upload. Store the image files on the volume (e.g. `/data/photos/<id>.jpg`) and serve them, or store them as BLOBs in SQLite. Either is fine.
- QR code generated in the app (e.g. `qrcode` npm package) from env `PUBLIC_URL`.
- Must work on iPhone Safari and Android Chrome. HTTPS is provided by Railway, which the camera requires.

Env vars: `ADMIN_PIN`, `PUBLIC_URL`, `DATA_DIR`, `PORT`.

## 4. Data model (sketch)

- `players`: id, name, photo_path, created_at, removed (bool)
- `games`: id, name, status (running | finished | cancelled), winner_player_id (nullable), started_at, ended_at
- Wins per player = count of finished games where winner_player_id = player.id (computed, so undo is just clearing the winner).
- A single "current state" broadcast over the socket: { currentGame, leaderboard[], lastWinner }.

## 5. Out of scope

- In-app games or trivia, timers, questions.
- Points other than 1 win per game; 2nd/3rd place per game.
- Guest accounts or logins beyond the localStorage id.
- Live face-tracking filters.
- Music (it's handled outside the app).
- Reset/wipe feature.

## 6. Definition of done

- The host can deploy to Railway, print the QR, and on their phone: start a game, pick a winner, undo it, rename and remove a player.
- A guest on an iPhone and on an Android phone can join with a stickered selfie in under a minute.
- The TV view stays live and correct with ~25 players and survives a page reload or Wi-Fi blip.
- Data survives a server restart (it lives on the volume).

---

## 7. Build Plan (Ralph loop)

Rules for each iteration:
- Pick the FIRST unchecked task below. Do only that task.
- Write or update tests where it makes sense (server logic especially). Run the build and tests; they must pass.
- Check the box, append a one-line note to `progress.md` (what was done, anything learned), and commit.
- If a task is blocked, write why in `progress.md` and move to the next task.
- Don't add features that aren't in this file.

- [x] 1. Scaffold: Node + TypeScript server, Vite React client, single `npm run build` / `npm start`, health route. README with local run steps.
- [x] 2. SQLite setup with migrations for `players` and `games`; data dir from env.
- [x] 3. Server API + Socket.IO: join player (with photo upload), get state, broadcast state on any change.
- [x] 4. Admin auth: PIN check endpoint, token, middleware on admin routes.
- [x] 5. Admin API: start game, pick winner (ends game), cancel game, undo winner, rename player, remove player, list history. Unit tests for the scoring and undo rules.
- [x] 6. Guest join flow, part 1: camera capture with fallback, preview, retake.
- [x] 7. Guest join flow, part 2: sticker picker and editor (drag, resize, remove), export the composed image to JPEG.
- [x] 8. Create the festive sticker set (12+ SVG assets).
- [x] 9. Guest join flow, part 3: name entry, submit, "You're in" screen with live rank; localStorage id so a rescan doesn't duplicate.
- [x] 10. TV view: narrow portrait layout, QR code, leaderboard with photos, top-3 highlight, auto-scroll for overflow.
- [x] 11. TV view states: game-in-progress banner + top 3, winner celebration animation, back to leaderboard. Socket reconnect.
- [x] 12. Admin view UI: PIN screen, start game, pick winner with search + confirm, cancel, undo, player rename/remove, history. Mobile-first.
- [x] 13. Festive theme polish: colors, fonts, snowfall on TV, readable from a distance.
- [x] 14. Railway deploy: Dockerfile or Nixpacks config, volume mount for DATA_DIR, env vars documented, deploy checklist in README.
- [x] 15. End-to-end smoke test script (e.g. Playwright): seed ~25 players, run 3 games, undo one, check the leaderboard order. Test the TV view in a 700x2000 viewport.
- [x] 16. Printable QR page: route `/qr` with a big QR and "Scan to join the Christmas leaderboard" for printing.
