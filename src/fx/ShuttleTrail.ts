import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Line, LineBasicMaterial, type Scene, type Vector3 } from 'three';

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
  constructor(scene: Pick<Scene, 'add'>, capacity = 20) {
    this.count = Math.max(2, Math.floor(capacity));
    this.positions = new Float32Array(this.count * 3); this.colors = new Float32Array(this.count * 3);
    this.points = new BufferAttribute(this.positions, 3).setUsage(DynamicDrawUsage);
    this.shades = new BufferAttribute(this.colors, 3).setUsage(DynamicDrawUsage);
    this.geo.setAttribute('position', this.points); this.geo.setAttribute('color', this.shades);
    this.line.frustumCulled = false; this.line.visible = false; scene.add(this.line);
    this.tint(0xffffff);
  }
  /** Change the trail tint for the current shot. */
  tint(color: number): void {
    this.lastColor.setHex(color);
    for (let i = 0; i < this.count; i++) {
      const fade = 1 - i / this.count;
      this.shades.setXYZ(i, this.lastColor.r * fade, this.lastColor.g * fade, this.lastColor.b * fade);
    }
    this.shades.needsUpdate = true;
  }
  /** Sample a visible stroke, or reset on a teleport or inactive shuttle. */
  update(pos: Vector3, active: boolean): void {
    if (!active) { this.clear(); return; }
    this.positions.copyWithin(3, 0, (this.count - 1) * 3);
    this.points.setXYZ(0, pos.x, pos.y, pos.z);
    this.points.needsUpdate = true;
    this.used = Math.min(this.count, this.used + 1);
    this.line.visible = this.used >= 2; this.geo.setDrawRange(0, this.used);
  }
  /** Clear prior positions without changing tint. */
  clear(): void { this.used = 0; this.line.visible = false; }
  /** Remove the trail and release GPU resources. */
  dispose(): void { this.line.removeFromParent(); this.geo.dispose(); this.material.dispose(); }
}
