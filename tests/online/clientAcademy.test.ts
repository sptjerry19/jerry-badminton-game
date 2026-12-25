import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Scene, Vector3 } from 'three';
import { serviceBox } from '../../src/court/CourtGeometry';
import { GameEvents } from '../../src/game/GameEvents';
import type { GameClient } from '../../src/online/gameApi';
import { GuestProfileSession } from '../../src/profile/GuestProfileSession';
import { GuestProfileStore } from '../../src/profile/GuestProfileStore';
import type { RankingPage } from '../../src/ranking/RankingApi';
import { ShuttleController } from '../../src/shuttle/ShuttleController';
import { JbamError } from '../../src/social/JbamClient';
import { AcademySessions } from '../../src/training/AcademyApi';
import { LessonDirector } from '../../src/training/LessonDirector';
import { rankedServer, type RankedServer } from './rankedServer';

const lost = () => new JbamError('network', 'mất mạng');
const refused = (status: number, error: string) => new JbamError(status === 404 ? 'not-found' : 'server', error, status, { error });
const settle = () => new Promise(done => setTimeout(done));
const run = (correct: number) => ({ snapshot: () => ({ stars: 2, correct }) });

/** A server that answers from a list; an `Error` is thrown, anything else returned. */
function fake({ post = [] as unknown[], put = [] as unknown[], account = 1 as number | null } = {}) {
  const calls: [string, string, unknown][] = [], waits: number[] = [], who = { id: account };
  const answer = (method: string, list: unknown[]) => async <T>(path: string, body?: object): Promise<T> => {
    calls.push([method, path, body]);
    const next = list.shift() ?? { id: 'phien-' + calls.length };
    if (next instanceof Error) throw next;
    return await next as T;
  };
  const api = { post: answer('POST', post), put: answer('PUT', put) };
  return { calls, waits, who, sessions: new AcademySessions(api, () => who.id, async ms => { waits.push(ms); }) };
}
const methods = (t: ReturnType<typeof fake>) => t.calls.map(call => call[0]);

describe('F03-04 phiên ở máy khách', () => {
  it('F03-04 mở một phiên, gửi số lượt đúng một lần', async () => {
    const t = fake();
    t.sessions.begin(6); t.sessions.finish(6, 8); t.sessions.finish(6, 8); await settle();
    expect(t.calls).toEqual([['POST', '/academy/sessions', { lesson: 6 }], ['PUT', '/academy/sessions/phien-1', { correct: 8 }]]);
  });
  it('F03-04 mất câu trả lời thì gửi lại cùng mã phiên, hết lần thử thì thôi', async () => {
    const t = fake({ put: [lost(), refused(500, 'server'), {}] });
    t.sessions.begin(6); t.sessions.finish(6, 8); await settle();
    expect(t.calls.slice(1)).toEqual(Array(3).fill(['PUT', '/academy/sessions/phien-1', { correct: 8 }]));
    expect(t.waits).toEqual([2000, 10000]);
    const never = fake({ put: Array.from({ length: 9 }, lost) });
    never.sessions.begin(6); never.sessions.finish(6, 8); await settle();
    expect([never.calls.length, never.waits.length]).toEqual([6, 4]);
  });
  it('F03-04 máy chủ từ chối hẳn thì không gửi lại', async () => {
    for (const error of [refused(404, 'not-found'), refused(409, 'too-fast'), refused(409, 'session-expired')]) {
      const t = fake({ put: [error] });
      t.sessions.begin(6); t.sessions.finish(6, 8); await settle();
      expect([methods(t), t.waits]).toEqual([['POST', 'PUT'], []]);
    }
  });
  it('F03-04 khách, đã đăng xuất: không gọi máy chủ, đăng nhập giữa chừng cũng không gửi', async () => {
    const t = fake({ account: null });
    t.sessions.begin(6); t.who.id = 1; t.sessions.finish(6, 8); await settle();
    expect(t.calls).toEqual([]);
  });
  it('F03-04 thiếu máy chủ hoặc bảng đang tắt: chỉ hỏi một lần lúc bắt đầu, không gửi kết quả', async () => {
    for (const error of [lost(), refused(404, 'not-found')]) {
      const t = fake({ post: [error] });
      t.sessions.begin(6); t.sessions.finish(6, 8); await settle();
      expect(methods(t)).toEqual(['POST']);
    }
  });
  it('F03-04 đổi tài khoản giữa lượt hoặc giữa hai lần gửi: không gửi nữa', async () => {
    const t = fake();
    t.sessions.begin(6); t.who.id = 2; t.sessions.finish(6, 8); await settle();
    expect(methods(t)).toEqual(['POST']);
    const later = fake({ put: [lost()] });
    later.sessions.begin(6); later.who.id = 1; later.sessions.finish(6, 8); later.who.id = null; await settle();
    expect(methods(later)).not.toContain('PUT');
  });
  it('F03-04 không chờ máy chủ: phiên đến muộn vẫn được gửi; bài khác không dùng nhầm phiên', async () => {
    let arrive!: (answer: object) => void;
    const t = fake({ post: [new Promise(done => { arrive = done; })] });
    t.sessions.begin(6); t.sessions.finish(6, 8); await settle();
    expect(methods(t)).toEqual(['POST']);
    arrive({ id: 'muon' }); await settle();
    expect(t.calls.at(-1)).toEqual(['PUT', '/academy/sessions/muon', { correct: 8 }]);
    const other = fake();
    other.sessions.begin(2); other.sessions.begin(3); other.sessions.finish(2, 9); await settle();
    expect(methods(other)).toEqual(['POST', 'POST']);
  });
});

describe('F03-04 lượt chính thức trong trò chơi', () => {
  beforeAll(() => { vi.stubGlobal('document', { createElement: () => ({ style: {}, hidden: false, textContent: '', setAttribute() {} }) }); });
  afterAll(() => { vi.unstubAllGlobals(); });
  function academy() {
    const beginOfficial = vi.fn(), recordLesson = vi.fn(() => false), events = new GameEvents();
    const director = new LessonDirector({ scene: new Scene(), shuttle: new ShuttleController(events), events, learner: new Vector3(0, 0, 3), aim: new Vector3(0, 0, -3), rival: new Vector3(0, 0, -3),
      usesTouch: () => false, saving: () => false, prepareRival: vi.fn(), profileId: () => 'default', receiverBox: () => serviceBox('far', 'right'), setTrainingMode: vi.fn(), resetPracticeServe: vi.fn(),
      prepareServe: vi.fn(), stars: () => ({}), beginOfficial, recordLesson, showAcademy: vi.fn() });
    /** Play one attempt until it is graded, by doing nothing. */
    const play = (kind: 'sample' | 'practice' | 'official') => { director.startAcademy(kind); for (let n = 0; n < 10_000 && director.academyActive; n++) director.stepAcademy(); };
    return { director, beginOfficial, recordLesson, play };
  }
  it('F03-04 xem mẫu, tập thử, làm lại lỗi và lượt bỏ dở không mở thêm phiên; mười lượt chính thức mở một', () => {
    const { director, beginOfficial, recordLesson, play } = academy();
    director.select(6); play('sample'); play('practice');
    expect(beginOfficial).not.toHaveBeenCalled();
    for (let attempt = 0; attempt < 9; attempt++) play('official');
    expect([beginOfficial.mock.calls, recordLesson.mock.calls.length]).toEqual([[[6]], 0]);
    play('official');
    expect(recordLesson).toHaveBeenCalledTimes(1);
    director.startAcademy('fix'); director.leaveAcademy();
    expect([beginOfficial.mock.calls.length, recordLesson.mock.calls.length]).toEqual([1, 1]);
  });
  it('F03-04 bài 1: làm thử không mở phiên, lượt chính thức mở', () => {
    const { director, beginOfficial } = academy();
    director.select(1); director.startAcademy('practice'); director.reset();
    expect(beginOfficial).not.toHaveBeenCalled();
    director.startAcademy('official');
    expect(beginOfficial.mock.calls).toEqual([[1]]);
  });
});

describe('F03-04 với máy chủ thật', () => {
  let t: RankedServer;
  afterEach(() => t.close());
  it('F03-04 cục bộ 10/10 không lên bảng; phiên 8/10 gửi hai lần cho một dòng, kỷ lục riêng vẫn còn', async () => {
    t = await rankedServer({ lessons: true });
    const disk = new Map<string, string>();
    const profiles = new GuestProfileSession(new GuestProfileStore(() => ({ length: disk.size, key: i => [...disk.keys()][i] ?? null,
      getItem: key => disk.get(key) ?? null, setItem: (key, value) => { disk.set(key, value); } })));
    const own = () => profiles.current().profile.academyBest?.[6]?.correct;
    const board = async (): Promise<RankingPage> => (await t.game.call('1', 'GET', '/ranking?by=lesson&lesson=6')).body;
    profiles.recordLesson(profiles.current().profile.id, 6, run(10));
    expect([own(), (await board()).rows]).toEqual([10, []]);

    const sent: number[] = [];
    let drop = true;
    const call = (method: 'POST' | 'PUT') => async <T>(path: string, body?: object): Promise<T> => {
      const { status, body: answer } = await t.game.call('1', method, path, body);
      if (status !== 200) throw refused(status, answer.error);
      // The first answer is lost on the way back, so the client sends the result again.
      if (method === 'PUT') { sent.push(status); if (drop) { drop = false; throw lost(); } }
      return answer as T;
    };
    const api: Pick<GameClient, 'post' | 'put'> = { post: call('POST'), put: call('PUT') };
    const sessions = new AcademySessions(api, () => 1, async () => {});
    sessions.begin(6); await vi.waitFor(() => expect(t.store.sql('SELECT count(*) AS n FROM lesson_sessions').get()).toEqual({ n: 1 }));
    t.game.now += 5 * 60_000;
    profiles.recordLesson(profiles.current().profile.id, 6, run(8)); sessions.finish(6, 8);
    await vi.waitFor(() => expect(sent).toEqual([200, 200]));
    expect([(await board()).rows.map(row => [row.id, row.value]), own()]).toEqual([[[1, 8]], 10]);
  });
});
