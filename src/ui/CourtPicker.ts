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
    this.el.style.cssText = 'display:flex;flex-wrap:wrap;gap:.5rem;padding:.5rem;min-inline-size:0';
    this.el.append(legend);
    const group = `jb-court-choice-${++nextPicker}`;
    for (const id of IDs) {
      const option = document.createElement('label');
      option.style.cssText = 'display:grid;grid-template-columns:auto 1fr;align-items:center;gap:.25rem;flex:1 1 90px;cursor:pointer';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = group;
      input.value = id;
      input.checked = id === initial;
      const name = document.createElement('span');
      name.textContent = COURT_VISUALS[id].name;
      const img = document.createElement('img');
      img.src = `${import.meta.env.BASE_URL}courts/${id}.webp`;
      img.alt = '';
      img.width = PREVIEW_WIDTH;
      img.height = PREVIEW_HEIGHT;
      img.decoding = 'async';
      img.style.cssText = 'grid-column:1/-1;width:100%;height:auto;display:block;border-radius:.3rem';
      option.append(input, name, img);
      this.choices.set(id, input);
      this.el.append(option);
    }
  }

  /** Replace the remembered menu default without switching the live scene. */
  set value(id: CourtVisualId) { const choice = this.choices.get(id); if (choice) choice.checked = true; }

  get value(): CourtVisualId {
    return IDs.find(id => this.choices.get(id)?.checked) ?? 'jerry-outdoor';
  }
}