import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, Vector3, type Scene } from 'three';
import { config } from '../game/GameConfig';
import { wardrobeItem } from '../wardrobe/WardrobeCatalog';

const ahead = new Vector3(), across = new Vector3(), shade = new Color(), tip = new Color(), end = new Color();
/** Fixed-capacity fading streak; no object or buffer allocation during updates. */
export class ShuttleTrail {
  private readonly count: number;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly points: BufferAttribute;
  private readonly shades: BufferAttribute;
  private readonly geo = new BufferGeometry();
  private readonly material = new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.72, blending: AdditiveBlending, depthWrite: false });
  private readonly line = new Line(this.geo, this.material);
  private used = 0;
  private lastColor = new Color(0xffffff);
  private ribbon: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;
  private worn: string | undefined;
  constructor(scene: Pick<Scene, 'add'>, capacity = 20) {
    this.count = Math.max(2, Math.floor(capacity));
    this.positions = new Float32Array(this.count * 3); this.colors = new Float32Array(this.count * 3);
    this.points = new BufferAttribute(this.positions, 3).setUsage(DynamicDrawUsage);
    this.shades = new BufferAttribute(this.colors, 3).setUsage(DynamicDrawUsage);
    this.geo.setAttribute('position', this.points); this.geo.setAttribute('color', this.shades);
    this.line.frustumCulled = false; this.line.visible = false; scene.add(this.line);
    this.tint(0xffffff);
  }
  /** Choose the wardrobe's trail; `undefined` keeps the plain line. */
  wear(id: string | undefined): void {
    this.worn = id;
    if (!wardrobeItem('trail', id)) { this.ribbon?.removeFromParent(); this.ribbon?.geometry.dispose(); this.ribbon?.material.dispose(); this.ribbon = null; return; }
    if (!this.ribbon) {
      const geo = new BufferGeometry(), n = this.count;
      geo.setAttribute('position', new BufferAttribute(new Float32Array(n * 6), 3).setUsage(DynamicDrawUsage));
      geo.setAttribute('color', new BufferAttribute(new Float32Array(n * 8), 4).setUsage(DynamicDrawUsage));
      geo.setIndex(Array.from({ length: n - 1 }, (_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]).flat());
      this.ribbon = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide }));
      this.ribbon.frustumCulled = false; this.ribbon.visible = false; this.line.parent?.add(this.ribbon);
    }
    this.tint(this.lastColor.getHex());
  }
  /** Change the trail tint for the current shot. */
  tint(color: number): void {
    this.lastColor.setHex(color);
    for (let i = 0; i < this.count; i++) {
      const fade = 1 - i / this.count;
      this.shades.setXYZ(i, this.lastColor.r * fade, this.lastColor.g * fade, this.lastColor.b * fade);
    }
    this.shades.needsUpdate = true;
    const item = wardrobeItem('trail', this.worn);
    if (!item || !this.ribbon) return;
    // The shot's own colour stays at the shuttle, because it tells the stroke apart.
    const colors = this.ribbon.geometry.getAttribute('color'); tip.setHex(item.dye!); end.setHex(item.trim!);
    for (let i = 0; i < this.count; i++) {
      const t = i / (this.count - 1);
      if (t < .12) shade.lerpColors(this.lastColor, tip, t / .12); else shade.lerpColors(tip, end, (t - .12) / .88);
      const alpha = config.fx.ribbon.opacity * (1 - t * t);
      colors.setXYZW(2 * i, shade.r, shade.g, shade.b, alpha); colors.setXYZW(2 * i + 1, shade.r, shade.g, shade.b, alpha);
    }
    colors.needsUpdate = true;
  }
  /**
   * Sample a visible stroke, or reset on a teleport or inactive shuttle. A worn trail turns its flat side to `eye`;
   * without `eye` the plain line is drawn, as for strokes of the other players.
   */
  update(pos: Vector3, active: boolean, eye?: Vector3): void {
    if (!active) { this.clear(); return; }
    this.positions.copyWithin(3, 0, (this.count - 1) * 3);
    this.points.setXYZ(0, pos.x, pos.y, pos.z);
    this.points.needsUpdate = true;
    this.used = Math.min(this.count, this.used + 1);
    this.line.visible = this.used >= 2; this.geo.setDrawRange(0, this.used);
    if (!this.ribbon) return;
    this.ribbon.visible = this.line.visible && Boolean(eye);
    if (!eye || !this.ribbon.visible) return;
    this.line.visible = false;
    const edge = this.ribbon.geometry.getAttribute('position');
    for (let i = 0; i < this.used; i++) {
      const a = Math.max(0, i - 1), b = Math.min(this.used - 1, i + 1);
      ahead.fromBufferAttribute(this.points, a); across.fromBufferAttribute(this.points, b); ahead.sub(across);
      across.fromBufferAttribute(this.points, i).sub(eye).cross(ahead);
      // Still or seen end-on: keep a hair's width rather than an undefined direction.
      if (across.lengthSq() < 1e-12) across.set(1e-4, 0, 0);
      across.setLength(config.fx.ribbon.width / 2 * (1 - i / this.count));
      const x = this.points.getX(i), y = this.points.getY(i), z = this.points.getZ(i);
      edge.setXYZ(2 * i, x + across.x, y + across.y, z + across.z); edge.setXYZ(2 * i + 1, x - across.x, y - across.y, z - across.z);
    }
    edge.needsUpdate = true; this.ribbon.geometry.setDrawRange(0, (this.used - 1) * 6);
  }
  /** Clear prior positions without changing tint. */
  clear(): void { this.used = 0; this.line.visible = false; if (this.ribbon) this.ribbon.visible = false; }
  /** Remove the trail and release GPU resources. */
  dispose(): void { this.wear(undefined); this.line.removeFromParent(); this.geo.dispose(); this.material.dispose(); }
}
