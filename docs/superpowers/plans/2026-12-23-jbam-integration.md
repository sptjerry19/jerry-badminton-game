# Jbam integration and online play — implementation plan

**Goal:** the game runs at `/badminton/` on Jbam's origin, shares Jbam's session, friends and messages, saves progress to the account, and lets two Jbam members play 1v1 online.

**Spec:** `docs/superpowers/specs/2026-12-23-jbam-integration-design.md`, as amended below.

## Amendments to the spec (user request, 2026-12-23)
- Media messages are shown in the game (image/video) and images can be sent.
- Stars, purchases/outfit and match history sync to the account. Values come from the client, so they must never feed a ranking.
- An expired session can be renewed for the refresh window (backend done: `POST /api/refresh` accepts an expired token; 401 when it cannot). `POST /api/forgot-password` mails the code and returns `data: null` (done).
- Online 1v1: private room by code, invite a friend through a Jbam message, quick match, reconnect, rematch. No ranking, no doubles, no spectators.

## Global Constraints
- **Never commit, stage, stash, reset, checkout or push**, in any repo. The Jbam repos hold the user's unrelated uncommitted work: touch only the files your task owns.
- Never read or edit any `.env*` file. Never stop, restart or rebuild the user's running containers (`backend-*`, `frontend-*`), never write to their database, and never contact `jbam.id.vn`.
- Stop only processes you started. For servers you start use the ports your task names.
- Do not edit existing test cases to make them pass. Existing suites stay green.
- Player-facing text is Vietnamese. Server-supplied text goes in through `textContent` only, never `innerHTML`.
- Never log or put a token in a URL.
- Public functions have short doc comments. Follow the style of neighbouring files. No new dependencies beyond `ws`, `@types/ws` and `pusher-js` (already installed).
- Vitest for units (`tests/social/`, `tests/online/`, …). Run `npx tsc --noEmit` and only affected tests while working, the whole suite once at the end.
- Commands should finish in about a minute; run independent checks in parallel.
- Subagents do not dispatch subagents.

## Shared contracts
- Session keys: `localStorage` `bm_token`, `bm_user` (JSON). API envelope `{success,message,data,meta,errors}`; base `/api`.
- Progress: `GET /api/me/game-progress` → `{version:number,data:object|null}` (version 0 when none). `PUT` body `{version,data}`: 200 `{version}` when `version` equals the stored one, else 409 with `data:{version,data}` of the stored copy. `data` is an object of at most 64 KiB.
- Match socket: `/badminton/ws`, JSON messages from `src/net/LobbyProtocol.ts`.
- Invite: an ordinary Jbam message whose body contains `<origin>/badminton/?room=CODE`. The game shows a "Vào phòng" button for it.

## Task 1 — Game under `/badminton/`
Owns: `vite.config.ts`, `index.html`, `public/manifest.webmanifest`, `src/pwa/*`, asset-path lines in `src/player/CharacterCatalog.ts`, `src/ui/{arena.css,HUD.ts,MainMenu.ts,TouchPad.ts,Visuals.ts,WardrobeMenu.ts}` and other root-path assets, `docker/` (new), `Dockerfile` (new), `.dockerignore` (new), `docker-compose.yml` (new).
- `base:'/badminton/'`; all asset URLs respect `BASE_URL`; CSS urls too. Manifest `id`, `start_url`, `scope`, icons under `/badminton/`.
- Service worker at `/badminton/sw.js` with scope `/badminton/`, asset keys carrying the prefix. `/badminton/index.html` maps to `/badminton/`. `?room=CODE` navigation works offline-cached. `/api` and `/badminton/ws` are never intercepted. `tests/acceptance/OfflineApp.test.ts` passes unmodified.
- Dev server: port 5181, proxies `/api` → `http://localhost:8080` and `/badminton/ws` → `ws://127.0.0.1:5195`; targets overridable by `JBAM_API_TARGET` and `MATCH_SERVER_TARGET`. `vite preview` gets the same proxies.
- Docker: stage building the client, an nginx image serving it at `/badminton/` (`no-cache` for the page and `sw.js`, proxy with upgrade for `/badminton/ws` to `badminton-match:5195`, correct types for glb/webmanifest), and a node image running `dist-server/main.js`. Compose services `badminton-web` and `badminton-match` on external network `jb_net`, no public ports. Match service env `JBAM_API_URL=http://api:80/api`. Build args for `VITE_REVERB_*`.
- Verify: build, preview, load in a real browser with no 404s, play starts, second load offline works. Port 5281.

## Task 2 — Jbam web
Repo `D:\jerry\jerryBadminton\frontend`. Owns: `docker/nginx.conf`, `docker/nginx.http.conf`, `src/api/client.js`, `src/composables/useAuth.js`, `src/composables/useSocialRealtime.js`, `vite.config.js`, the games lobby view (link).
- nginx: `location = /badminton` → 301 `/badminton/`; `location ^~ /badminton/` proxied through `resolver`+variable to `badminton-web:80`, upgrade headers, 120 s timeouts, no hard dependency on the game being up.
- 401 clears the session only when the rejected token is still the stored one. Expired token: renew once through `/refresh` (single flight, `navigator.locks` when available) and repeat the request; keep the session on network failure.
- `bootstrap` renews an expired session. `storage` events for `bm_token`/`bm_user` update `token` and `user`. The realtime code must not sign out on expiry before trying to renew.
- Dev proxy `/badminton` (with ws) → `http://localhost:5181`.
- A visible entry to the game on `/games` in the page's own style.
- Verify: build, plus a browser run against mocked `/api` responses. Port 5282.

## Task 3 — Progress API
Repo `D:\jerry\jerryBadminton\backend`. Owns: a new migration `2026_12_23_000000_create_game_progress_table`, `app/Http/Controllers/GameProgressController.php`, a form request, `tests/Feature/GameProgressTest.php`, and the two route lines in the `auth:api` group of `routes/api.php`.
- Contract above; one row per user, atomic version check, no cross-user access. Preserve `{}` versus `[]` in nested JSON.
- PHPUnit on in-memory SQLite like `tests/Feature/Social/ProfileSocialTest.php`. Do not run the migration on the user's database.

## Task 4 — Match server
Owns: `server/` (new), `src/net/LobbyProtocol.ts` (additive changes only), `prototypes/match-server/MatchRoom.ts` (becomes a re-export), `tests/online/server*`, `vite.server.config.ts` (new), `package.json` scripts `build:server`, `server`, `dev:server`.
- `server/MatchRoom.ts` from the prototype, with both characters and points as options. `server/Lobby.ts`: transport-free rooms, queue, seats, reconnect, rematch (sides swap), forfeits; injected clock and authenticator; fully unit-tested. `server/main.ts`: `ws` + `http`, `GET /healthz`, port 5195 (`PORT`), `JBAM_API_URL`, `ALLOWED_ORIGINS`, `ROOM_CAP` (default 20), clean SIGTERM.
- Auth: server calls `GET {JBAM_API_URL}/me` with the token, 5 s timeout; 401 → `auth`, other failure → `auth-unavailable`. Identity comes only from that answer. Unauthenticated sockets close after 10 s.
- One seat per account: a newer connection replaces the older (`replaced`) and takes over its seat. A dropped player has 30 s to return, during which play is paused; then forfeits. Waiting room expires after 10 min, a finished room after 2 min without rematch.
- Limits: 16 KiB messages, per-socket rate, backpressure (drop snapshots), ping/pong 15 s, caps on rooms, sockets and queue. A failing room never stops the others. The seat comes from the connection.
- Server bundle needs no Vite at run time and finds `athlete.glb` next to it.
- Verify with real sockets, a fake `/me` and two AutoPlayers finishing a match, including one reconnect. Ports 5295–5297.

## Task 5 — Social core and panels
Owns: `src/social/*` (new), `src/ui/CommunityPanel.ts`, `src/ui/community.css`, `src/ui/AccountPanel.ts` (all new), `tests/social/*`.
- `JbamClient`, `JbamSession`, `JbamRealtime`, `ProgressSync` as in the spec; dependencies injected. `CommunityPanel` and `AccountPanel` take these plus callbacks, so they mount without `MainMenu` or `Game`.
- Expired token on start → renew. Refresh ahead of Jbam's web tab, under `navigator.locks`.
- Friends: list, requests, search, request/accept/reject/unfriend (confirm), message, "Mời đấu". Messages: list, thread, older pages, text and images, retry with the same UUID, read marks, accept request, invite button. States: signed out, loading, empty, error+retry, offline.
- `ProgressSync`: pull on sign-in, debounced push, 409 → merge → retry. Merge: best of each lesson, union of purchases and of recent matches (20 newest), newest outfit. Signing in on a shared computer must not mix one member's progress into another's: account data lives under its own local id `jbam-<userId>`, and the default guest's progress is offered for import once, on the user's yes.
- Verify in a browser with a mock API page under a scratch folder, desktop and 844×390. Port 5283.

## Task 6 — Wire social into the game (after 1, 5)
Owns: `src/ui/MainMenu.ts`, `src/ui/GuestProfileMenu.ts`, `src/ui/PauseMenu.ts`, `src/game/Game.ts`, `src/profile/*`, `src/wardrobe/WardrobeStore.ts`, `src/main.ts`.
- Lobby header shows the account; drawers use `CommunityPanel`; unread badge in lobby and pause menu; typing never reaches game keys; Jbam being down never blocks play; account progress loads and saves through `ProgressSync`.

## Task 7 — Online play in the 3D game (after 4, 6)
Owns: `src/online/*` (new), `src/ui/OnlineMenu.ts` (new), `src/net/NetClient.ts`, `src/game/Game.ts`, `src/ui/{MainMenu,HUD,PauseMenu,ResultScreen}.ts`, `tests/online/client*`.
- Lobby "Phòng bạn bè" and "Đấu thường": create, code, copy link, invite a friend, join by code or `?room=`, quick match with cancel.
- The match renders in the real 3D court with both chosen characters, animations and sounds driven by the server; own side is always near the camera; keyboard, mouse and touch work; pausing does not stop the server; leaving warns. Disconnect overlay with countdown and automatic reconnect; result with rematch.
- Offline modes behave exactly as before.

## Task 8 — Review and end-to-end (controller)
Whole-diff reviews (security, correctness), then an isolated stack with SQLite and two browser contexts: sign in once, befriend, chat both ways, invite, play, reconnect, rematch, API down, offline. Screenshots in `production/qa/evidence/jbam/`.
