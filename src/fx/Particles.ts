import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Points, PointsMaterial, type Object3D, Vector3 } from 'three';

interface Particle { p: Vector3; v: Vector3; life: number; max: number; fall: number; color: Color; fades: boolean }
/** `up` and `rise`: upward speed, and what each next particle gets more. `item`: becomes transparent instead of dark. */
const BURSTS = {
  dust: { count: 10, speed: .55, up: .32, rise: 0, life: .35, fall: .65, item: false },
  spark: { count: 10, speed: 2.5, up: .75, rise: .16, life: .24, fall: 4, item: false },
  smash: { count: 18, speed: 3.2, up: .3, rise: .12, life: .34, fall: 3, item: true },
  celebration: { count: 36, speed: .75, up: .9, rise: .035, life: 1.3, fall: 2.4, item: true },
};
/** Linear colours of the two bursts everybody has. */
const PLAIN = { dust: [new Color(1, .79, .54)], spark: [new Color(1, .48, .12)] };
/** Pooled visual-only dust and contact sparks. */
export class Particles {
  private readonly particles: Particle[];
  private readonly geo = new BufferGeometry();
  private readonly pos: BufferAttribute;
  private readonly color: BufferAttribute;
  private readonly mat = new PointsMaterial({ vertexColors: true, size: 0.065, depthWrite: false, transparent: true, opacity: 0.92 });
  private readonly points = new Points(this.geo, this.mat);
  private cursor = 0;
  constructor(scene: Pick<Object3D, 'add'>, capacity = 100) {
    const n = Math.max(1, Math.floor(capacity));
    this.particles = Array.from({ length: n }, () => ({ p: new Vector3(), v: new Vector3(), life: 0, max: 1, fall: 0, color: new Color(), fades: false }));
    this.pos = new BufferAttribute(new Float32Array(n * 3), 3).setUsage(DynamicDrawUsage);
    this.color = new BufferAttribute(new Float32Array(n * 4), 4).setUsage(DynamicDrawUsage);
    this.geo.setAttribute('position', this.pos); this.geo.setAttribute('color', this.color);
    this.geo.setDrawRange(0, 0); this.points.frustumCulled = false; scene.add(this.points);
  }
  /** Emit a radial dust puff or warm contact sparks. */
  burst(pos: Vector3, kind: 'dust' | 'spark'): void { this.emit(pos, kind, PLAIN[kind]); }
  /** Emit the burst of a wardrobe item in its colours. `reach`: how far it flies, 1 on court. */
  itemBurst(pos: Vector3, kind: 'smash' | 'celebration', colors: readonly number[], reach = 1): void { this.emit(pos, kind, colors.map(c => new Color(c)), reach); }
  private emit(pos: Vector3, kind: keyof typeof BURSTS, colors: readonly Color[], reach = 1): void {
    const { count, speed: base, up, rise, life, fall, item } = BURSTS[kind];
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.cursor++ % this.particles.length]!;
      const angle = i * 2 * Math.PI / count, speed = base * (1 + (i % 3) * 0.17);
      p.p.copy(pos); p.v.set(Math.cos(angle) * speed, up + i * rise, Math.sin(angle) * speed).multiplyScalar(reach);
      p.life = p.max = life; p.fall = fall * reach; p.color.copy(colors[i % colors.length]!); p.fades = item;
    }
  }
  /** Advance frame-space particles and update the compact point buffer. */
  update(dt: number): void {
    let visible = 0;
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.v.y -= p.fall * dt; p.p.addScaledVector(p.v, dt);
      const fade = p.life / p.max, dim = p.fades ? 1 : fade;
      this.pos.setXYZ(visible, p.p.x, p.p.y, p.p.z);
      this.color.setXYZW(visible++, p.color.r * dim, p.color.g * dim, p.color.b * dim, p.fades ? fade : 1);
    }
    this.pos.needsUpdate = true; this.color.needsUpdate = true;
    this.geo.setDrawRange(0, visible);
  }
  /** Release particle GPU resources. */
  dispose(): void { this.points.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
}
