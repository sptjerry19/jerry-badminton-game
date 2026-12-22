import GUI from 'lil-gui';
import { config } from '../game/GameConfig';

const groups = ['shuttle', 'movement', 'jump', 'camera', 'swing', 'shots', 'bot', 'stamina'] as const;
/** Expose the live config rather than keeping detached copies of values. */
export class TuningPanel {
  readonly gui: GUI;
  /** Build nested controls; the caller decides when they are shown. */
  constructor(parent?: HTMLElement) {
    this.gui = new GUI({ title: 'Tinh chinh', container: parent });
    for (const key of groups) this.populate(this.gui.addFolder(key), config[key]);
    this.gui.hide();
  }
  private populate(folder: GUI, object: object): void {
    for (const [key, value] of Object.entries(object)) {
      if (typeof value === 'number' || typeof value === 'boolean') folder.add(object as Record<string, unknown>, key);
      else if (value && typeof value === 'object') this.populate(folder.addFolder(key), value);
    }
    folder.close();
  }
  /** Set the panel visibility. */
  setVisible(on: boolean): void { this.gui.show(on); }
  /** Release the controls and global listeners. */
  dispose(): void { this.gui.destroy(); }
}
