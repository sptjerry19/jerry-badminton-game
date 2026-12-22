/** Debug-only view model; no game state is mutated by rendering it. */
export interface DebugSnapshot {
  fps: number; loco: string; swing: string; stamina: number;
  lastTiming: number | null; botPlan: string | null;
}
/** Format a snapshot uniformly for the HUD and its tests. */
export function formatDebug(d: DebugSnapshot): string {
  return ['FPS: ' + Math.round(d.fps), 'loco: ' + d.loco, 'swing: ' + d.swing,
    'stamina: ' + Math.round(d.stamina), 'lastTiming: ' +
    (d.lastTiming === null ? '-' : Math.round(d.lastTiming) + ' ms'), 'botPlan: ' + (d.botPlan ?? '-')].join('\n');
}
/** Own the F3 text overlay. */
export class DebugPanel {
  readonly element: HTMLPreElement;
  /** Add an initially hidden overlay to the given game mount. */
  constructor(parent: HTMLElement) {
    this.element = parent.ownerDocument.createElement('pre');
    this.element.className = 'game-debug-panel';
    Object.assign(this.element.style, { position: 'absolute', top: '1rem', left: '1rem',
      color: 'white', background: '#101928dd', padding: '0.65rem', zIndex: '5', pointerEvents: 'none' });
    this.element.hidden = true;
    parent.append(this.element);
  }
  /** Render the latest values. */
  update(d: DebugSnapshot): void { if (!this.element.hidden) this.element.textContent = formatDebug(d); }
  /** Flip visibility and return the new state. */
  toggle(): boolean { return this.setVisible(Boolean(this.element.hidden)); }
  /** Set visibility and return it. */
  setVisible(on: boolean): boolean { this.element.hidden = !on; return on; }
  /** Remove the DOM node. */
  dispose(): void { this.element.remove(); }
}
