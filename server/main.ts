import { readFile } from 'node:fs/promises';
import { parseSimulationTemplate } from '../src/simulation/SimulationFigure';
import { jbamAuth } from './JbamAuth';
import { lobbyConfig } from './LobbyConfig';
import { MatchRoom } from './MatchRoom';
import { startMatchServer } from './MatchServer';

/** One JSON line per event. */
const log = (event: string, detail: Record<string, unknown> = {}) => console.log(JSON.stringify({ time: new Date().toISOString(), event, ...detail }));
const count = (name: string, fallback: number): number => {
  const text = process.env[name], value = Number(text || fallback);
  if (!Number.isInteger(value) || value < 0) throw new Error(`${name} must be a whole number`);
  return value;
};

const origins = (process.env.ALLOWED_ORIGINS ?? '').split(',').map(o => o.trim()).filter(Boolean);
const glb = await readFile(new URL('./athlete.glb', import.meta.url));
const template = await parseSimulationTemplate(new Uint8Array(glb).buffer);
const server = await startMatchServer({
  port: count('PORT', 5195),
  host: process.env.HOST || '0.0.0.0',
  origins,
  authenticate: jbamAuth(process.env.JBAM_API_URL || 'http://localhost:8080/api'),
  createMatch: setup => MatchRoom.create(template, setup),
  // The only place results go for now; production/qa/evidence/D06/2026-12-24/README.md has what storing them would take.
  record: result => log('result', { ...result }),
  limits: { roomCap: count('ROOM_CAP', lobbyConfig.roomCap) },
  log,
});
log('listening', { port: server.port, origins: origins.length ? origins : 'any' });

const stop = async () => { log('stopping'); await server.close(); process.exit(0); };
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
