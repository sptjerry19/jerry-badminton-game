import { readFile } from 'node:fs/promises';
import { parseSimulationTemplate } from '../src/simulation/SimulationFigure';
import { jbamAuth } from './JbamAuth';
import { lobbyConfig } from './LobbyConfig';
import { MatchHistory } from './MatchHistory';
import { MatchRoom } from './MatchRoom';
import { startMatchServer } from './MatchServer';
import { RewardReporter } from './RewardReporter';
import { RunningMatches } from './RunningMatches';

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
const history = new MatchHistory(historyFile, log), running = new RunningMatches(historyFile, log);
// The last process was killed during these. A match that had its record already keeps it.
for (const { result, players } of running.left()) { log('result', { ...result }); history.add(result, players); }
const apiUrl = process.env.JBAM_API_URL || 'http://localhost:8080/api', key = process.env.BADMINTON_SERVER_KEY;
// Without the key Jbam would refuse every report, so matches are played without XP and coins.
const rewards = key ? new RewardReporter({ apiUrl, key, file: historyFile && `${historyFile}.unpaid`, log }) : null;
const glb = await readFile(new URL('./athlete.glb', import.meta.url));
const template = await parseSimulationTemplate(new Uint8Array(glb).buffer);
const server = await startMatchServer({
  port: count('PORT', 5195),
  host: process.env.HOST || '0.0.0.0',
  origins,
  authenticate: jbamAuth(apiUrl),
  createMatch: setup => MatchRoom.create(template, setup),
  record: (result, players) => { log('result', { ...result }); history.add(result, players); rewards?.add(result); },
  skill: id => history.skill(id),
  history,
  limits: { roomCap: count('ROOM_CAP', lobbyConfig.roomCap), online: on('ONLINE_PLAY'), matchmaking: on('MATCHMAKING'), chat: on('QUICK_CHAT'), text: on('ROOM_CHAT') },
  log,
});
log('listening', { port: server.port, off: server.lobby.off, origins: origins.length ? origins : 'any', history: historyFile ?? 'in memory only, lost on restart', matches: history.size, rewards: rewards ? 'on' : 'off, BADMINTON_SERVER_KEY is not set' });

setInterval(() => running.save(server.lobby.running), 1000);
const stop = async () => { log('stopping'); await server.close(); history.flush(); rewards?.close(); running.save(server.lobby.running); process.exit(0); };
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
