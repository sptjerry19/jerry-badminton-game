# Online doubles, ranked season, economy, clubs and tournaments

Tasks E04, E05, F02–F06, G03, G04 and the open part of D07 of [the roadmap](../../jerry-roadmap.md).
**Spec:** the section of each task in `docs/jerry-roadmap.md` and its cases in `docs/jerry-testcases.md` (every "Cần đạt" line). The spec wins over this plan.

## Global constraints

1. **No git writes** (commit, add, stash, reset, checkout, merge, branch, push) and **no file deletions**: leave unwanted files and name them in the report. No `.env*`, no `sudo`. Nothing leaves this machine.
2. Node 22: `export PATH=$HOME/.nvm/versions/node/v22.22.1/bin:$PATH`. No new npm dependency.
3. Other agents edit this tree at the same time. Edit only the files your task owns. In a **shared file** (listed per task) add your own lines with small exact edits after a fresh read, never rewrite it. A type error or failing test in a file you do not own is somebody else's work in progress: say so, do not fix it.
4. Tests first, and seen failing for the right reason. Rules get unit tests in `tests/online/` or `tests/acceptance/` with the case ID (such as `F04-01`) in the test name. No test waits on real time: clocks are injected.
5. Smallest complete change; reuse what exists (`h`, `button`, `avatar` in `src/social/dom.ts`, `RateWindow`, `JbamClient`, the menus' CSS). Tunables in an exported config object. Doc comments on public APIs. Comments say only why. A known limit is a comment `shortcut: <limit>, <when to upgrade>`.
6. Everything a player reads is plain Vietnamese. Panels work at 1280×720 and 844×390, by keyboard and by touch, with visible focus, and hold focus sensibly on open and close.
7. **The server decides.** The account comes only from the Bearer token, never from a body, query or path. Validate every field at the boundary; bound every length, list and page. A member who may not see something gets the same answer as for something that does not exist. Hidden values (hidden Elo, rating during placement, private profile fields, other people's reports) never leave the server.
8. Every write a player or a match can repeat is safe to repeat: a unique key in the database, checked inside the same transaction, decides.
9. Cosmetics never change physics, and playing bots, training and the Academy keep working with no server and no account.
10. Heavy runs take turns: `flock $LOCK/browser.lock <command>` around anything that starts Chrome or measures time, `flock $LOCK/tests.lock npx vitest run --maxWorkers=4` around the whole suite. Run single test files without a lock. Every command ends within two minutes. Stop only processes you started, by their id.
11. UI work leaves evidence in `production/qa/evidence/<task>/2026-12-24/`: a rerunnable `.mjs`, screenshots as `.jpg` quality 82 (at most about 12), and a short `README.md` in Vietnamese in the style of `production/qa/evidence/G02/2026-12-24/README.md` (table of files, result per case, limits, how to run again). Look at your own screenshots. Never claim a real phone, real network or real Jbam was tested.

## Architecture

- **Store.** `server/game/GameStore.ts` opens one SQLite file with Node's own `node:sqlite` (`GAME_DB_FILE`, in Docker `/data/game.db`; without it `:memory:`). WAL, foreign keys, `synchronous=FULL`. Each feature hands in its numbered migrations; `transaction(fn)` rolls back on any throw.
- **Finished matches.** `store.finish(result, players)` writes the match under its unique id and calls every feature's match hook in one transaction: rating, XP and coins, quests, speed records, club table, tournament bracket. A known id changes nothing. On failure nothing is written and the match is tried again (timer, next match, start-up from `matches.jsonl`, but only matches that ended after the database was made, so old matches earn nothing).
- **HTTP.** `server/game/GameApi.ts`: routes under `/badminton/api/`, JSON in and out, Bearer sign-in with a short token cache, rate limit per account, body at most 16 KB. A feature registers `route(method, pattern, handler)`; a handler gets `{ user, params, query, body, now }` and returns data or throws `ApiError(status, code)`.
- **Operators** are the account ids in `OPERATOR_IDS`. Switches `RANKED` and `COMMON_CHAT` are off unless set to `on`; the owner still has to fix the rank thresholds (F01).
- **Client.** `src/online/gameApi.ts` calls these routes through `social.matches`. `src/ui/GameHub.ts` is one lobby screen with sections; each section is a lazily imported panel listed in `src/ui/hubSections.ts`.
- **Results.** `MatchResult` grows to 2 or 4 players, bots included, with `won: Side | null`; old lines of `matches.jsonl` stay readable.

## Tasks

### T0 · Foundation
Owns `server/game/GameStore.ts`, `server/game/GameApi.ts`, `src/online/gameApi.ts`, `src/ui/GameHub.ts`, `src/ui/hubSections.ts`, `src/ui/hub.css`, `src/net/MatchResult.ts`, `server/main.ts`, `server/MatchServer.ts`, `server/MatchHistory.ts`, `docker-compose.yml`, `docker/nginx.conf`, `vite.config.ts`, the lobby entry in `src/ui/MainMenu.ts` and `src/game/Game.ts`, their tests.
Everything under Architecture that is not a feature, plus one real first section so nothing is a stub: "Hồ sơ online" with name, avatar and the summary the match history already gives. `MatchResult`: `v: 1 | 2`, `kind: 'private' | 'quick' | 'ranked' | 'club' | 'tournament'`, `won`, `players` of 2 or 4 with `seat: SeatId` and optional `bot: true` (bots have `id: 0` and never reach a hook as an account); `winner` and `gone` stay account ids, `winner` only for singles. Singles behave as before.

### T1 · E04 and D07-01, D07-03
Owns `server/Lobby.ts`, `server/LobbyConfig.ts`, `server/MatchRoom.ts`, `src/net/{LobbyProtocol,Protocol,NetClient,NetConfig,FigureWire}.ts`, `src/online/{OnlineMatch,OnlineSession,OnlinePlay,seatView,texts}.ts`, `src/ui/{OnlineMenu,QuickChat}.ts`, `src/ui/online.css`, `src/replay/*`, `src/simulation/HeadlessDoubles.ts`, the online part of `src/game/Game.ts`. Shared: `server/MatchHistory.ts`, `src/net/MatchResult.ts`.
Private doubles rooms: four seats, teams, seat swap both players agree to, bots on empty seats only when the host asks and never in place of a person, 1+3, 2+2, 3+1 and 4+0, reconnect to the same seat, result and return to the room, history and recording for four. Free text in room, match and team channel beside the quick phrases (team phrases Để tôi, Tôi thủ, Lên lưới); a team message goes to the team as it is when sent, nobody gets earlier ones after a swap. Typing, also with a Vietnamese input method, never steers the player.

### T2 · F04
Owns `server/game/Wallet.ts`, `src/wardrobe/*`, `src/ui/WardrobeMenu.ts`, `src/social/{ProgressSync,mergeProgress,localProgress}.ts`, their tests. Shared: `server/main.ts`, `src/ui/hubSections.ts`, `src/game/Game.ts`.
Versioned catalogue shared by client and server, coins and XP as ledgers whose sum is the balance, ownership, purchase tickets, loadout and presets per account, rewards per valid match (hook), adoption of a guest outfit without granting items or coins. Guests keep their offline shop as it is. Look first at how a signed-in member's purchases sync through Jbam now, and leave one authority per account.

### T3 · F02 scoring and F03
Owns `server/game/{Ranked,Profiles}.ts`, `src/ranking/*`, `src/ui/RankingPanel.ts`, `src/ui/ProfilePanel.ts`, their CSS and tests. Shared: `server/main.ts`, `src/ui/hubSections.ts`.
Seasons table with one open season, rating per account, season and format, rating changes with before, after and reason in the match's transaction (F02-05, F02-06), leaderboards by season, format, friends and smash speed with stable paging and own place, public profile with privacy settings, verified Academy sessions kept apart from local ones. Friends come from Jbam with the caller's own token, server side. "Máy chủ" is a label of this server from `SERVER_NAME`.

### T4 · F02 queues and E05
Owns what T1 owned, `server/Matchmaking.ts`. Shared: `server/main.ts`.
Parties of two by invite, casual doubles queue alone or as a pair, ranked singles and doubles queues with the F01 rules (`rankingConfig`), all accept, no bots, version check, `RANKED` switch that can also be turned while running by an operator, with a notice to everybody waiting. Runs E05: ten bot-driven doubles matches with four clients, contact order, reconnects, load of singles against doubles, singles and the 12 lessons afterwards.

### T5 · F05
Owns `server/game/{Quests,Mail,Events}.ts`, `src/ui/{QuestPanel,ShopPanel}.ts`, accessory and effect rendering, their tests. Shared: `server/game/Wallet.ts`, `src/wardrobe/*`, `src/game/Game.ts`, `server/main.ts`, `src/ui/hubSections.ts`.

### T6 · G03 and D07-02, D07-06
Owns `server/game/{Clubs,Channels}.ts`, `src/ui/{ClubPanel,ChannelPanel}.ts`, their tests. Shared: `src/social/ChatThread.ts`, `src/ui/CommunityPanel.ts`, `server/main.ts`, `src/ui/hubSections.ts`.
Clubs, roles, requests, transfer, dissolution, club chat, friendly table fed by the match hook. Common channel for a test group first, reports with a review queue for operators. Every read checks membership, so a member who left gets nothing more. Private messages are Jbam's: check muting and blocking there and add only what the game lacks.

### T7 · F06
Owns `server/game/{Seasons,Metrics}.ts`, `src/ui/OperatorPanel.ts`, the backup tool, their tests. Shared: `server/game/Ranked.ts`, `server/main.ts`, `docker-compose.yml`, `src/ui/hubSections.ts`.

### T8 · G04 and G03-04
Owns `server/game/Tournaments.ts`, `src/ui/TournamentPanel.ts`, their tests, and `server/Lobby.ts` for rooms reserved for named accounts (`kind` `club` or `tournament`). Shared: `server/game/Clubs.ts`, `server/main.ts`, `src/ui/hubSections.ts`, `src/ui/OnlineMenu.ts`.

## Order

T0 → T1, T2, T3 → T4, T5, T6 → T7, T8 → review of the whole, full test run, report. At most three rounds of coding, review and test per task.
