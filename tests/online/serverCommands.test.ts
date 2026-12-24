import { describe, expect, it } from 'vitest';
import { BUTTON, PROTOCOL_VERSION } from '../../src/net/Protocol';
import { OnlineTable, privateMatch, type Seat } from './onlineTable';

const logged = (table: OnlineTable) => table.logged.filter(([event]) => event === 'rejected');
/** A stroke written by hand, as a test kit would send it on this player's own connection. */
const forge = (seat: Seat, match: string, extra: object = {}) => seat.wire.send(JSON.stringify({ type: 'input',
  packet: { v: PROTOCOL_VERSION, match, id: 1, event: 0, commands: [[1, 0, 0, 0, 0, 0, 0, 0, BUTTON.powerPressed]], ...extra } }));

describe('D08-02 bước 2 · lệnh sai ghế và sai lượt', () => {
  it('đang lượt A giao: lệnh giao của B, từ B hay do A gửi hộ, đều bị bỏ và có lý do', async () => {
    const table = new OnlineTable(), { a, b, match } = await privateMatch(table);
    a.auto = b.auto = false; await table.run(.5);
    expect(a.session.client!.latest).toMatchObject({ phase: 'serving', server: 'near' }); expect(a.state.side).toBe('near');

    b.session.client!.press('powerPressed'); await table.run(1);
    expect(match.rejected.turn).toBe(1);
    // B's own match id and a side in the packet do not turn A's connection into B's.
    forge(a, b.of('start').at(-1)!.match, { side: 'far' }); await table.run(1);
    expect(match.rejected.match).toBe(1);
    expect(match.log).toEqual([]); expect(match.score).toEqual({ near: 0, far: 0 });
    expect(match.match.figures.near.serve.state).toBe('holding'); expect(match.match.figures.far.swing.state).toBe('ready');

    // The rightful serve still works.
    a.session.client!.press('powerPressed'); await table.until(() => match.log.length > 0, 5);
    expect(match.log[0]).toMatchObject({ type: 'hit', owner: 'near' });
  });

  it('pha đã kết thúc: lệnh muộn của pha cũ và lệnh khi chưa vào pha mới không tạo cú đánh, lượt giao hay điểm', async () => {
    const table = new OnlineTable(), { a, b, match } = await privateMatch(table);
    a.auto = b.auto = false; await table.run(.5);
    a.session.client!.press('powerPressed');
    // This screen has not heard of the end of the rally yet.
    await table.until(() => match.log.some(e => e.type === 'hit'), 5); a.held = [];
    await table.until(() => match.log.some(e => e.type === 'rally'), 10);
    const events = match.log.length, score = match.score;
    a.session.client!.press('powerPressed'); await table.run(.1);
    expect(match.rejected).toMatchObject({ rally: 1 }); expect(match.rejected.turn).toBeUndefined();
    a.release(); await table.run(.1);
    expect(match.match.flow.state).toBe('pointEnd');
    a.session.client!.press('powerPressed'); b.session.client!.press('smashPressed'); await table.run(.1);
    expect(match.rejected).toMatchObject({ rally: 1, turn: 2 });
    await table.until(() => match.match.flow.state === 'serving', 10); await table.run(1);
    expect(match.log).toHaveLength(events); expect(match.score).toEqual(score);
    expect(match.match.figures[match.match.flow.rules.server].serve.state).toBe('holding');
  });

  it('ghi một dòng cho cả trận với số lần từng lý do, không có mã phiên hay tên', async () => {
    const table = new OnlineTable(), { a, b, match } = await privateMatch(table);
    a.auto = b.auto = false; await table.run(.5);
    for (let n = 0; n < 5; n++) { b.session.client!.press('powerPressed'); forge(a, 'x'); await table.run(.1); }
    expect(logged(table)).toEqual([]);
    a.session.leave(); await table.run(.2);
    expect(logged(table)).toEqual([['rejected', { match: match.id, reasons: { turn: 5, match: 5 } }]]);
    expect(JSON.stringify(table.logged)).not.toMatch(/Tên|user-/);
  });

  it('gói gửi khi trận đang tạm dừng chờ người kia không thành lệnh', async () => {
    const table = new OnlineTable(), { a, b, match } = await privateMatch(table);
    a.auto = b.auto = false; await table.run(.5); b.lose(); await table.run(.2);
    forge(a, 'x'); forge(a, a.of('start').at(-1)!.match); await table.run(.2);
    expect(match.commandState('near').waiting).toBe(0); expect(match.rejected.match).toBeUndefined();
  });

  it('trận chơi bình thường đến hết không ghi dòng nào', async () => {
    const table = new OnlineTable(), { a } = await privateMatch(table);
    await table.until(() => a.room?.state === 'over', 400);
    expect(logged(table)).toEqual([]);
  }, 30_000);
});
