import { COURT_VISUALS, type CourtVisualId } from '../court/CourtRegistry';

const IDs = Object.keys(COURT_VISUALS) as CourtVisualId[];
const PREVIEW_WIDTH = 480;
const PREVIEW_HEIGHT = 300;
let nextPicker = 0;

/** A menu-only choice. Reading it never changes the active match or court. */
export class CourtPicker {
  readonly el = document.createElement('fieldset');
  private readonly choices = new Map<CourtVisualId, HTMLInputElement>();

  constructor(initial: CourtVisualId = 'jerry-outdoor') {
    const legend = document.createElement('legend');
    legend.textContent = 'Chọn sân';
    this.el.className = 'jb-court-picker';
    this.el.append(legend);
    const group = `jb-court-choice-${++nextPicker}`;
    for (const id of IDs) {
      const option = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = group;
      input.value = id;
      const name = document.createElement('span');
      name.textContent = COURT_VISUALS[id].name;
      const img = document.createElement('img');
      img.src = `${import.meta.env.BASE_URL}courts/${id}.webp`;
      img.alt = '';
      img.width = PREVIEW_WIDTH;
      img.height = PREVIEW_HEIGHT;
      img.decoding = 'async';
      img.loading = 'lazy';
      option.append(input, name, img);
      this.choices.set(id, input);
      this.el.append(option);
    }
    this.value = initial;
    this.el.addEventListener('keydown', e => this.move(e));
  }

  /** Arrows only move the focus; picking a court closes the menu, so the browser's own arrow keys would never get past the next one. */
  private move(e: KeyboardEvent): void {
    const inputs = [...this.choices.values()], at = inputs.indexOf(e.target as HTMLInputElement);
    if (at < 0) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      // The key that opened the dialog may still be held.
      if (e.repeat) return;
      inputs[at].checked = true;
      inputs[at].dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    const top = (i: number) => inputs[i].parentElement!.offsetTop;
    const columns = inputs.filter((_, i) => top(i) === top(0)).length;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    inputs[at + step]?.focus();
  }

  /** Replace the remembered menu default without switching the live scene. */
  set value(id: CourtVisualId) {
    const choice = this.choices.get(id);
    if (!choice) return;
    choice.checked = true;
    // The dialog opens with the focus on the current court.
    for (const input of this.choices.values()) input.toggleAttribute('autofocus', input === choice);
  }

  get value(): CourtVisualId {
    return IDs.find(id => this.choices.get(id)?.checked) ?? 'jerry-outdoor';
  }
}