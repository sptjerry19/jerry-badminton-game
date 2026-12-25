import { describe, expect, it } from 'vitest';
import { GuestProfileSession } from '../../src/profile/GuestProfileSession';
import { GuestProfileStore } from '../../src/profile/GuestProfileStore';
import { accountProfileId } from '../../src/social/ProgressSync';

const an = { id: accountProfileId(1), name: 'An' }, binh = { id: accountProfileId(2), name: 'Bình' };
function device(records = new Map<string, string>()) {
  const store = new GuestProfileStore(() => ({
    get length() { return records.size; }, key: i => [...records.keys()][i] ?? null,
    getItem: key => records.get(key) ?? null, setItem: (key, value) => { records.set(key, value); },
  }));
  return { records, store, session: new GuestProfileSession(store) };
}
const signIn = (session: GuestProfileSession, account: typeof an | null) => { session.setAccount(account); return session.settle(); };
const names = (session: GuestProfileSession) => session.guests().profiles.map(profile => profile.name);

describe('account profiles', () => {
  it('selects the account on sign-in and the guest that was active before on sign-out', () => {
    const { session } = device();
    const guest = session.create('Lan').profile.id;
    expect(signIn(session, an)).toBe(true);
    expect(session.current().profile).toMatchObject({ id: an.id, name: 'An' });
    expect([session.onAccount, session.guestId]).toEqual([true, guest]);
    expect(signIn(session, binh)).toBe(true);
    expect(session.current().profile.id).toBe(binh.id);
    expect(signIn(session, null)).toBe(true);
    expect(session.current().profile.id).toBe(guest);
    expect(session.onAccount).toBe(false);
  });
  it('saves the account profile before it is selected, with the guest\'s settings but not its progress', () => {
    const { session, records } = device(), settings = { ...session.current().profile.settings, leftHanded: true, volume: .2 };
    session.settings(settings);
    session.recordMatch('default', { id: 'g1', for: 11, against: 3 });
    session.setAccount(an);
    expect(JSON.parse(records.get('badminton.profile.' + an.id)!)).toMatchObject({ name: 'An', settings, recent: [], academy: {} });
    expect(session.current().profile.id).toBe('default');
  });
  it('keeps what the account profile already holds and follows a new name', () => {
    const { session, records } = device();
    signIn(session, an);
    session.settings({ ...session.current().profile.settings, volume: .3 });
    session.recordMatch(an.id, { id: 'm1', for: 11, against: 3 });
    const later = device(records).session;
    signIn(later, { ...an, name: 'An Nguyễn' });
    expect(later.current().profile).toMatchObject({ name: 'An Nguyễn', settings: { volume: .3 }, recent: [{ id: 'm1' }] });
  });
  it('D02-01 shows the picture chosen for the account and keeps the rest of the look', () => {
    const { session } = device();
    session.appearance({ avatar: 'jerry', character: 'jerry', outfit: 'default', court: 'default' });
    signIn(session, an);
    expect(session.current().profile.appearance).toMatchObject({ avatar: 'jerry', character: 'jerry' });
    session.setAccount({ ...an, avatar: 'mai' });
    expect(session.current().profile.appearance).toMatchObject({ avatar: 'mai', character: 'jerry' });
    session.setAccount(an);
    expect(session.current().profile.appearance.avatar).toBe('mai');
    signIn(session, null);
    expect(session.current().profile.appearance.avatar).toBe('jerry');
  });
  it('does not overwrite a damaged account record', () => {
    const { session, records } = device(new Map([['badminton.profile.' + an.id, '{broken']]));
    signIn(session, an);
    expect(session.current().profile.id).toBe(an.id);
    expect(records.get('badminton.profile.' + an.id)).toBe('{broken');
  });
  it('fits long names from Jbam', () => {
    const { session } = device();
    signIn(session, { ...an, name: ' ' + 'x'.repeat(255) });
    expect(session.current().profile.name).toBe('x'.repeat(48));
  });
  it('hides account profiles from guests, who cannot select one', () => {
    const { session, records } = device();
    signIn(session, an);
    signIn(session, null);
    expect(names(session)).toEqual(['Khách']);
    expect(() => session.select(an.id)).toThrow();
    expect(names(device(records).session)).toEqual(['Khách']);
    expect(() => device(records).session.select(an.id)).toThrow();
  });
  it('leaves guests alone while a member is signed in', () => {
    const { session } = device();
    signIn(session, an);
    expect(() => session.select('default')).toThrow();
    expect(() => session.create('Lan')).toThrow();
    expect(session.current().profile.id).toBe(an.id);
  });
  it('waits for settle, so a match in progress keeps its owner', () => {
    const { session, store } = device(), owner = session.current().profile.id;
    session.setAccount(an);
    expect(session.current().profile.id).toBe(owner);
    session.recordMatch(owner, { id: 'm1', for: 21, against: 9 });
    expect(session.settle()).toBe(true);
    expect(session.settle()).toBe(false);
    expect(session.current().profile.recent).toEqual([]);
    expect(store.open(owner).profile.recent).toHaveLength(1);
    // Signed out during the next match, then as someone else before it ended.
    session.setAccount(null); session.setAccount(binh);
    session.recordMatch(an.id, { id: 'm2', for: 5, against: 11 });
    session.settle();
    expect(store.open(an.id).profile.recent.map(match => match.id)).toEqual(['m2']);
    expect(session.current().profile).toMatchObject({ id: binh.id, recent: [] });
  });
});
