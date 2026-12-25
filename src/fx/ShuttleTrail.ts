import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DataTexture, DynamicDrawUsage, Line, LinearFilter, LineBasicMaterial, Points, PointsMaterial, type Object3D, type Vector3 } from 'three';

/** Samples between the shuttle and the first bead, so that no bead covers it. */
const GAP = 3;
/** A soft disc, shared by all trails and never freed. */
const disc = new DataTexture(Uint8Array.from({ length: 16 * 16 * 4 }, (_, i) => i % 4 < 3 ? 255
  : 255 * Math.min(1, Math.max(0, 8 - Math.hypot((i >> 2) % 16 - 7.5, (i >> 6) - 7.5)))), 16, 16);
disc.magFilter = disc.minFilter = LinearFilter; disc.needsUpdate = true;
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
  /** Beads on the same samples, only for a trail with two colours. */
  private readonly beadGeo = new BufferGeometry();
  private readonly beadMaterial = new PointsMaterial({ vertexColors: true, size: 0.12, map: disc, transparent: true, opacity: 0.9, depthWrite: false });
  /** Unlike the line these keep their colour on a bright court: they fade by opacity. */
  private readonly beadShades: BufferAttribute;
  private readonly beads = new Points(this.beadGeo, this.beadMaterial);
  private beaded = false;
  private used = 0;
  private readonly head = new Color(0xffffff);
  private readonly tail = new Color();
  /** Off: nothing is drawn. */
  shown = true;
  constructor(scene: Pick<Object3D, 'add'>, capacity = 20) {
    this.count = Math.max(2, Math.floor(capacity));
    this.positions = new Float32Array(this.count * 3); this.colors = new Float32Array(this.count * 3);
    this.points = new BufferAttribute(this.positions, 3).setUsage(DynamicDrawUsage);
    this.shades = new BufferAttribute(this.colors, 3).setUsage(DynamicDrawUsage);
    this.geo.setAttribute('position', this.points); this.geo.setAttribute('color', this.shades);
    this.beadShades = new BufferAttribute(new Float32Array(this.count * 4), 4);
    this.beadGeo.setAttribute('position', this.points); this.beadGeo.setAttribute('color', this.beadShades);
    for (const drawn of [this.beads, this.line]) { drawn.frustumCulled = false; drawn.visible = false; scene.add(drawn); }
    this.tint(0xffffff);
  }
  /** Change the trail tint for the current shot. With `to` it runs into that colour and has beads. */
  tint(color: number, to?: number): void {
    this.beaded = to !== undefined; this.beads.visible &&= this.beaded;
    for (let i = 0; i < this.count; i++) {
      const fade = 1 - i / this.count;
      this.head.setHex(color).lerp(this.tail.setHex(to ?? color), 1 - fade);
      this.shades.setXYZ(i, this.head.r * fade, this.head.g * fade, this.head.b * fade);
      if (this.beaded) this.beadShades.setXYZW(i, this.head.r, this.head.g, this.head.b, Math.sqrt(fade));
    }
    this.shades.needsUpdate = true; this.beadShades.needsUpdate = this.beaded;
  }
  /** Sample a visible stroke, or reset on a teleport or inactive shuttle. */
  update(pos: Vector3, active: boolean): void {
    if (!active || !this.shown) { this.clear(); return; }
    this.positions.copyWithin(3, 0, (this.count - 1) * 3);
    this.points.setXYZ(0, pos.x, pos.y, pos.z);
    this.points.needsUpdate = true;
    this.used = Math.min(this.count, this.used + 1);
    this.line.visible = this.used >= 2; this.geo.setDrawRange(0, this.used);
    this.beads.visible = this.beaded && this.used > GAP; this.beadGeo.setDrawRange(GAP, this.used - GAP);
  }
  /** Clear prior positions without changing tint. */
  clear(): void { this.used = 0; this.line.visible = false; this.beads.visible = false; }
  /** Remove the trail and release GPU resources. */
  dispose(): void {
    this.line.removeFromParent(); this.geo.dispose(); this.material.dispose();
    this.beads.removeFromParent(); this.beadGeo.dispose(); this.beadMaterial.dispose();
  }
}
