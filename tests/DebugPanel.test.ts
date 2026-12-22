import { expect, it } from 'vitest';
import { formatDebug } from '../src/ui/DebugPanel';
it('renders the documented debug fields', () => {
  const output = formatDebug({ fps: 61.2, loco: 'sprint', swing: 'charging', stamina: 80, lastTiming: -40, botPlan: 'drive' });
  for (const s of ['FPS: 61', 'loco: sprint', 'swing: charging', 'stamina: 80', 'lastTiming: -40 ms', 'botPlan: drive']) {
    expect(output).toContain(s);
  }
});
