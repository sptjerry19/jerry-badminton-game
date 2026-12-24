import { describe, expect, it } from 'vitest';
import { RoomLink } from '../../src/online/RoomLink';

function page(href: string) {
  const location = { href }, events = new EventTarget(), written: unknown[] = [];
  const history = { state: { drawer: 1 } as unknown, replaceState(state: unknown, _title: string, url?: string | URL | null) { written.push(state); location.href = String(url); } };
  return { location, events, history, written };
}

describe('room link', () => {
  it('stays in the address until it is used, then goes without touching the rest', () => {
    const p = page('https://jbam.test/badminton/?a=1&room=ABC234#x'), link = new RoomLink(() => false, p);
    expect(link.text).toBe('ABC234');
    expect(p.written).toHaveLength(0);
    link.clear();
    expect(p.location.href).toBe('https://jbam.test/badminton/?a=1#x');
    expect(p.written).toEqual([{ drawer: 1 }]);
    expect(link.text).toBeNull();
  });
  it('waits for the open drawer, whose history entry lies on top', () => {
    let open = true;
    const p = page('https://jbam.test/badminton/?room=ABC234'), link = new RoomLink(() => open, p);
    p.events.dispatchEvent(new Event('popstate'));
    link.clear();
    expect(p.location.href).toContain('room=');
    open = false;
    p.events.dispatchEvent(new Event('popstate'));
    expect(p.location.href).toBe('https://jbam.test/badminton/');
  });
  it('leaves an address without a room, or a disposed link, alone', () => {
    const p = page('https://jbam.test/badminton/'), link = new RoomLink(() => false, p);
    expect(link.text).toBeNull();
    link.clear();
    expect(p.written).toHaveLength(0);
    link.dispose(); p.location.href += '?room=ABC234';
    p.events.dispatchEvent(new Event('popstate'));
    expect(p.written).toHaveLength(0);
  });
});
