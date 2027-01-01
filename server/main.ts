import { dirname, join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { parseSimulationTemplate } from '../src/simulation/SimulationFigure';
import { Bots, startOfBots } from './Bots';
import { loadBotAccounts } from './BotBootstrap';
import { Academy } from './game/Academy';
import { tool } from './game/Backup';
import { Channels } from './game/Channels';
import { Clubs } from './game/Clubs';
import type { EventRooms } from './game/EventRooms';
import { Friendlies } from './game/Friendlies';
import { GameApi } from './game/GameApi';
import { GameStore, gameStoreConfig } from './game/GameStore';
import { Gifts } from './game/Gifts';
import { Leaderboard } from './game/Leaderboard';
import { Metrics, watched } from './game/Metrics';
import { Profiles } from './game/Profiles';
import { Ranked } from './game/Ranked';
import { Seasons } from './game/Seasons';
import { Switches } from './game/Switches';
import { Tournaments } from './game/Tournaments';
import { GiftReporter } from './GiftReporter';
import { jbamAuth } from './JbamAuth';
import { jbamFriends } from './JbamFriends';
import { lobbyConfig } from './LobbyConfig';
import { MatchHistory } from './MatchHistory';
import { MatchRoom } from './MatchRoom';
import { startMatchServer, type MatchServer } from './MatchServer';
import { ReplayStore } from './ReplayStore';
import { RewardReporter } from './RewardReporter';
import { RunningMatches } from './RunningMatches';

// `backup [file]` and `check <file>` work on the database alone; no server is started.
if (process.argv.length > 2) process.exit(tool(process.argv.slice(2), process.env, line => console.log(line)));

let metrics: Metrics | undefined;
/** One JSON line per event. Errors are counted for the operator as well. */
const log = watched((event, detail = {}) => console.log(JSON.stringify({ time: new Date().toISOString(), event, ...detail })), () => metrics);
const count = (name: string, fallback: number): number => {
  const text = process.env[name], value = Number(text || fallback);
  if (!Number.isInteger(value) || value < 0) throw new Error(`${name} must be a whole number`);
  return value;
};

const on = (name: string, fallback: 'on' | 'off' = 'on'): boolean => {
  const text = process.env[name] || fallback;
  if (text !== 'on' && text !== 'off') throw new Error(`${name} must be on or off`);
  return text === 'on';
};

/** Account ids, separated by commas. */
const ids = (name: string): number[] => (process.env[name] ?? '').split(',').map(id => id.trim()).filter(Boolean).map(id => {
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) throw new Error(`${name} must be whole numbers separated by commas`);
  return Number(id);
});

const origins = (process.env.ALLOWED_ORIGINS ?? '').split(',').map(o => o.trim()).filter(Boolean);
const historyFile = process.env.MATCH_HISTORY_FILE || null;
const apiUrl = process.env.JBAM_API_URL || 'http://localhost:8080/api', key = process.env.BADMINTON_SERVER_KEY;
// Default on; an explicit off still keeps historical bot ids from the cached roster.
const botsRequested = on('ONLINE_BOTS');
const accounts = await loadBotAccounts({ enabled: botsRequested, file: process.env.BOT_ACCOUNTS_FILE || null,
  cache: historyFile ? join(dirname(historyFile), 'bots.json') : null, apiUrl, key, log });
const withBots = botsRequested && accounts.length > 0;
const history = new MatchHistory(historyFile, log, startOfBots(accounts)), bots = new Bots(accounts, { history }), isBot = (id: number) => bots.has(id), running = new RunningMatches(historyFile, log);
// The last process was killed during these. A match that had its record already keeps it.
for (const { result, players } of running.left()) { log('result', { ...result }); history.add(result, players); }
// Without the key Jbam would refuse every report, so matches are played without XP and coins.
const rewards = key ? new RewardReporter({ apiUrl, key, v2: on('JBAM_REPORTS_V2', 'off'), file: historyFile && `${historyFile}.unpaid`, log }) : null;
const gameFile = process.env.GAME_DB_FILE || null, operators = ids('OPERATOR_IDS');
const store = new GameStore(gameFile, { log }), api = new GameApi({ store, log, operators });
// Features: tables, match hooks and routes. All of them before `catchUp`, so that no hook misses a match.
/** Seasons and ratings; `ranked.rating()` is for pairing and must not be shown before placement is finished. */
const ranked = new Ranked(store, { log, bot: (id, format, match) => bots.has(id) ? history.strength(id, format, match) : null }), switches = new Switches(store, api, { ranked: on('RANKED', 'off') });
const gifts = new Gifts(store), sending = on('JBAM_GIFTS', 'off') && Boolean(key);
if (on('JBAM_GIFTS', 'off') && !key) log('gifts-off', { reason: 'BADMINTON_SERVER_KEY is not set' });
const friends = jbamFriends(apiUrl), clubs = new Clubs(store, api);
// The lobby is made with the server, after the features. Nothing is reserved before that, so there is nothing to release either.
let server: MatchServer | undefined;
const rooms: EventRooms = {
  reserve: room => { if (!server) throw new Error('not ready'); return server.lobby.reserve(room); },
  release: key => server?.lobby.release(key),
};
const profiles = new Profiles(store, api, { ranked, history, titles: account => tournaments.titles(account), isBot });
const tournaments = new Tournaments(store, api, { clubs, gifts, rooms, friends, log });
new Friendlies(store, api, { clubs, ranked, gifts, rooms, log });
new Leaderboard(store, api, { ranked, friends, server: (process.env.SERVER_NAME ?? '').trim().slice(0, 40) || 'Jerry', open: () => switches.ranked,
  lessons: on('ACADEMY_BOARD', 'off') ? new Academy(store, api) : undefined });
const channels = new Channels(store, api, { clubs, operators, log });
new Seasons(store, api, { ranked, gifts, sending });
metrics = new Metrics(store, api, { history, log, ...(accounts.length && { isBot }) });
const sweep = () => { channels.sweep(); try { metrics!.sweep(); } catch (error) { log('metric-failed', { error: String(error) }); } };
sweep();
setInterval(sweep, 3600_000).unref();

store.catchUp(history.finished());
setInterval(() => store.retry(), gameStoreConfig.retryMs).unref();
// What is due by time also happens with nobody looking.
setInterval(() => tournaments.tick(), 30_000).unref();
const replayDir = process.env.MATCH_REPLAY_DIR || null, replays = replayDir ? new ReplayStore(replayDir, { log }) : undefined;
// Also without new matches, what is past its time has to go.
setInterval(() => replays?.sweep(), 3600_000).unref();
const glb = await readFile(new URL('./athlete.glb', import.meta.url));
const template = await parseSimulationTemplate(new Uint8Array(glb).buffer);
server = await startMatchServer({
  port: count('PORT', 5195),
  host: process.env.HOST || '0.0.0.0',
  origins,
  authenticate: jbamAuth(apiUrl),
  createMatch: setup => MatchRoom.create(template, setup),
  record: (result, players, replay) => {
    log('result', { ...result }); history.add(result, players); rewards?.add(result); store.finish(result, players);
    if (replay) replays?.add(result.match, replay);
    players.forEach(p => profiles.remember(p));
  },
  skill: id => history.skill(id),
  // Asked while anybody waits, so closing the switch reaches them within a moment.
  rankedOpen: () => switches.ranked && ranked.seasonAt(Date.now()) !== null,
  rating: (id, format) => ranked.rating(id, format).rating,
  bots: withBots ? bots : null,
  history,
  replays,
  api,
  limits: { roomCap: count('ROOM_CAP', lobbyConfig.roomCap), online: on('ONLINE_PLAY'), matchmaking: on('MATCHMAKING'), chat: on('QUICK_CHAT'), text: on('ROOM_CHAT') },
  log,
});
log('listening', { port: server.port, off: server.lobby.off, origins: origins.length ? origins : 'any', history: historyFile ?? 'in memory only, lost on restart', matches: history.size, game: gameFile ?? 'in memory only, lost on restart', operators: operators.length, replays: replayDir ?? 'off', bots: withBots ? accounts.length : 'off', rewards: rewards ? 'on' : 'off, BADMINTON_SERVER_KEY is not set', gifts: sending ? 'on' : 'off, gifts wait in the database' });
const giftSender = sending ? new GiftReporter({ apiUrl, key: key!, gifts, log }) : null;

setInterval(() => running.save(server!.lobby.running), 1000);
const stop = async () => {
  log('stopping'); await server!.close(); history.flush(); rewards?.close(); giftSender?.close(); running.save(server!.lobby.running); store.retry(); store.close();
  await replays?.flush(); process.exit(0);
};
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
