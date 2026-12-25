import { readFile } from 'node:fs/promises';
import { parseSimulationTemplate } from '../src/simulation/SimulationFigure';
import { Academy } from './game/Academy';
import { Channels } from './game/Channels';
import { Clubs } from './game/Clubs';
import type { EventRooms } from './game/EventRooms';
import { Events } from './game/Events';
import { Friendlies } from './game/Friendlies';
import { GameApi } from './game/GameApi';
import { GameStore, gameStoreConfig } from './game/GameStore';
import { Leaderboard } from './game/Leaderboard';
import { Mail } from './game/Mail';
import { Profiles } from './game/Profiles';
import { Quests } from './game/Quests';
import { Ranked } from './game/Ranked';
import { Tournaments } from './game/Tournaments';
import { Wallet } from './game/Wallet';
import { jbamAuth } from './JbamAuth';
import { jbamFriends } from './JbamFriends';
import { lobbyConfig } from './LobbyConfig';
import { MatchHistory } from './MatchHistory';
import { MatchRoom } from './MatchRoom';
import { startMatchServer } from './MatchServer';
import { ReplayStore } from './ReplayStore';
import { tournamentConfig } from '../src/tournaments/TournamentApi';

/** One JSON line per event. */
const log = (event: string, detail: Record<string, unknown> = {}) => console.log(JSON.stringify({ time: new Date().toISOString(), event, ...detail }));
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
const history = new MatchHistory(historyFile, log);
const jbamUrl = process.env.JBAM_API_URL || 'http://localhost:8080/api';
const gameFile = process.env.GAME_DB_FILE || null, operators = ids('OPERATOR_IDS');
const store = new GameStore(gameFile, { log }), api = new GameApi({ store, log, operators });
// Features: tables, match hooks and routes. All of them before `catchUp`, so that no hook misses a match.
/** Coins, XP, items and outfits; for features that pay or charge. */
const wallet = new Wallet(store, api);
// After the wallet, whose reward tells which matches count.
new Quests(store, api, wallet);
new Events(store, api, wallet);
/** Mail from the system; `mail.send` is safe to repeat, for features that give rewards later. */
const mail = new Mail(store, api, wallet);
/** Seasons and ratings; `ranked.rating()` is for pairing and must not be shown before placement is finished. */
const ranked = new Ranked(store, { log }), rankedOpen = on('RANKED', 'off');
const friends = jbamFriends(jbamUrl);
const profiles = new Profiles(store, api, { ranked, wallet, history, titles: id => tournaments.titles(id) });
new Leaderboard(store, api, { ranked, friends, server: (process.env.SERVER_NAME ?? '').trim().slice(0, 40) || 'Jerry', open: () => rankedOpen,
  lessons: on('ACADEMY_BOARD', 'off') ? new Academy(store, api) : undefined });
/** Clubs and who is in them; `clubs.onDissolve` is where a feature may forbid the end of a club. */
const clubs = new Clubs(store, api), commonChat = process.env.COMMON_CHAT || 'off';
const channels = new Channels(store, api, { clubs, operators, log, common: commonChat === 'off' || commonChat === 'on' ? commonChat : ids('COMMON_CHAT') });
channels.sweep();
setInterval(() => channels.sweep(), 3600_000).unref();
/** Rooms for named accounts. Until the lobby has them, nobody gets a code and the panels say that the room is not ready. */
const rooms: EventRooms = { reserve: () => { throw new Error('the lobby has no reserved rooms yet'); }, release: () => {} };
const tournaments = new Tournaments(store, api, { clubs, wallet, mail, rooms, friends, log });
new Friendlies(store, api, { clubs, ranked, mail, rooms, log });
setInterval(() => tournaments.tick(), tournamentConfig.tickMs).unref();

store.catchUp(history.finished());
setInterval(() => store.retry(), gameStoreConfig.retryMs).unref();
const replayDir = process.env.MATCH_REPLAY_DIR || null, replays = replayDir ? new ReplayStore(replayDir, { log }) : undefined;
// Also without new matches, what is past its time has to go.
setInterval(() => replays?.sweep(), 3600_000).unref();
const glb = await readFile(new URL('./athlete.glb', import.meta.url));
const template = await parseSimulationTemplate(new Uint8Array(glb).buffer);
const server = await startMatchServer({
  port: count('PORT', 5195),
  host: process.env.HOST || '0.0.0.0',
  origins,
  authenticate: jbamAuth(jbamUrl),
  createMatch: setup => MatchRoom.create(template, setup),
  record: (result, players, replay) => { log('result', { ...result }); history.add(result, players); store.finish(result, players); if (replay) replays?.add(result.match, replay); players.forEach(p => profiles.remember(p)); },
  skill: id => history.skill(id),
  history,
  replays,
  api,
  limits: { roomCap: count('ROOM_CAP', lobbyConfig.roomCap), online: on('ONLINE_PLAY'), matchmaking: on('MATCHMAKING'), chat: on('QUICK_CHAT') },
  log,
});
log('listening', { port: server.port, off: server.lobby.off, origins: origins.length ? origins : 'any', history: historyFile ?? 'in memory only, lost on restart', matches: history.size, game: gameFile ?? 'in memory only, lost on restart', operators: operators.length, replays: replayDir ?? 'off' });

const stop = async () => { log('stopping'); await server.close(); history.flush(); store.retry(); store.close(); await replays?.flush(); process.exit(0); };
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
