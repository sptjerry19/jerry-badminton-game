import { readFile } from 'node:fs/promises';
import { parseSimulationTemplate } from '../src/simulation/SimulationFigure';
import { jbamAuth } from './JbamAuth';
import { lobbyConfig } from './LobbyConfig';
import { MatchHistory } from './MatchHistory';
import { MatchRoom } from './MatchRoom';
import { startMatchServer } from './MatchServer';
import { ReplayStore } from './ReplayStore';

/** One JSON line per event. */
const log = (event: string, detail: Record<string, unknown> = {}) => console.log(JSON.stringify({ time: new Date().toISOString(), event, ...detail }));
const count = (name: string, fallback: number): number => {
  const text = process.env[name], value = Number(text || fallback);
  if (!Number.isInteger(value) || value < 0) throw new Error(`${name} must be a whole number`);
  return value;
};

const on = (name: string): boolean => {
  const text = process.env[name] || 'on';
  if (text !== 'on' && text !== 'off') throw new Error(`${name} must be on or off`);
  return text === 'on';
};

const origins = (process.env.ALLOWED_ORIGINS ?? '').split(',').map(o => o.trim()).filter(Boolean);
const historyFile = process.env.MATCH_HISTORY_FILE || null;
const history = new MatchHistory(historyFile, log);
const replayDir = process.env.MATCH_REPLAY_DIR || null, replays = replayDir ? new ReplayStore(replayDir, { log }) : undefined;
// Also without new matches, what is past its time has to go.
setInterval(() => replays?.sweep(), 3600_000).unref();
const glb = await readFile(new URL('./athlete.glb', import.meta.url));
const template = await parseSimulationTemplate(new Uint8Array(glb).buffer);
const server = await startMatchServer({
  port: count('PORT', 5195),
  host: process.env.HOST || '0.0.0.0',
  origins,
  authenticate: jbamAuth(process.env.JBAM_API_URL || 'http://localhost:8080/api'),
  createMatch: setup => MatchRoom.create(template, setup),
  record: (result, players, replay) => { log('result', { ...result }); history.add(result, players); if (replay) replays?.add(result.match, replay); },
  skill: id => history.skill(id),
  history,
  replays,
  limits: { roomCap: count('ROOM_CAP', lobbyConfig.roomCap), online: on('ONLINE_PLAY'), matchmaking: on('MATCHMAKING'), chat: on('QUICK_CHAT') },
  log,
});
log('listening', { port: server.port, off: server.lobby.off, origins: origins.length ? origins : 'any', history: historyFile ?? 'in memory only, lost on restart', matches: history.size, replays: replayDir ?? 'off' });

const stop = async () => { log('stopping'); await server.close(); history.flush(); await replays?.flush(); process.exit(0); };
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
