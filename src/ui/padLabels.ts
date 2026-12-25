import type { PadButton, PadFamily } from '../core/GamepadInput';

export type PadLabels = Readonly<Record<Exclude<PadButton, 'up' | 'down' | 'left' | 'right'>, string>>;
/** What is printed on each kind of controller. Places are Xbox places: `a` is always the lower button. */
export const padLabels: Readonly<Record<PadFamily, PadLabels>> = {
  xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', select: 'View', start: 'Menu', l3: 'LS', r3: 'RS' },
  playstation: { a: '✕', b: '○', x: '□', y: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', select: 'Create', start: 'Options', l3: 'L3', r3: 'R3' },
  nintendo: { a: 'B', b: 'A', x: 'Y', y: 'X', lb: 'L', rb: 'R', lt: 'ZL', rt: 'ZR', select: '−', start: '+', l3: 'LS', r3: 'RS' },
};
export const padNames: Readonly<Record<PadFamily, string>> = { xbox: 'Xbox', playstation: 'PlayStation', nintendo: 'Nintendo' };

/** Reword a hint written for keyboard and mouse for the controller in use. */
export function padText(hint: string, l: PadLabels): string {
  return hint
    .replace(/chuột phải hoặc trái/g, `${l.lt} hoặc ${l.rt}`)
    .replace(/giữ S khi/g, 'kéo cần trái xuống khi')
    .replace(/chuột trái/g, l.rt).replace(/chuột phải/g, l.lt)
    .replace(/([Dd])ùng W\/A\/S\/D/g, '$1ùng cần trái').replace(/giữ Shift/g, `giữ ${l.lb}`)
    .replace(/Rê chuột/g, 'Đẩy cần phải').replace(/rê chuột/g, 'đẩy cần phải')
    .replace(/([Bb])ấm E(?![\p{L}])/gu, `$1ấm ${l.x}`);
}
