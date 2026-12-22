export interface InputFrame {
  moveX: number; moveY: number;
  sprint: boolean; jumpPressed: boolean; lungePressed: boolean; smashPressed: boolean;
  powerHeld: boolean; powerPressed: boolean; powerReleased: boolean;
  softPressed: boolean; softHeld: boolean; softReleased: boolean;
  backHeld: boolean;
  camYaw: number; camPitch: number;
  cancelActions: boolean;
}

/** Pure keyboard/mouse state; edges are latched until the next sampleFrame(). */
export class InputState {
  private keys = new Set<string>();
  private buttons = new Set<number>();
  private pressed = new Set<string>();
  private released = new Set<string>();
  private cancel = false;

  keyDown(code: string, repeat: boolean): void {
    if (repeat || this.keys.has(code)) return;
    this.keys.add(code);
    this.pressed.add(code);
  }
  keyUp(code: string): void {
    if (!this.keys.delete(code)) return;
    this.released.add(code);
  }
  mouseDown(button: number): void {
    if (this.buttons.has(button)) return;
    this.buttons.add(button);
    this.pressed.add('M' + button);
  }
  mouseUp(button: number): void {
    if (!this.buttons.delete(button)) return;
    this.released.add('M' + button);
  }
  /** Drop everything (blur / pointer-lock loss). No release edges; raises cancelActions once. */
  clear(): void {
    this.keys.clear(); this.buttons.clear();
    this.pressed.clear(); this.released.clear();
    this.cancel = true;
  }

  private k(code: string): boolean { return this.keys.has(code); }

  sampleFrame(camYaw: number, camPitch: number): InputFrame {
    const f: InputFrame = {
      moveX: (this.k('KeyD') ? 1 : 0) - (this.k('KeyA') ? 1 : 0),
      moveY: (this.k('KeyW') ? 1 : 0) - (this.k('KeyS') ? 1 : 0),
      sprint: this.k('ShiftLeft') || this.k('ShiftRight'),
      jumpPressed: this.pressed.has('Space'),
      lungePressed: this.pressed.has('KeyQ'),
      smashPressed: this.pressed.has('KeyE'),
      powerHeld: this.buttons.has(0),
      powerPressed: this.pressed.has('M0'),
      powerReleased: this.released.has('M0'),
      softHeld: this.buttons.has(2),
      softPressed: this.pressed.has('M2'),
      softReleased: this.released.has('M2'),
      backHeld: this.k('KeyS'),
      camYaw, camPitch,
      cancelActions: this.cancel,
    };
    this.pressed.clear(); this.released.clear(); this.cancel = false;
    return f;
  }
}
