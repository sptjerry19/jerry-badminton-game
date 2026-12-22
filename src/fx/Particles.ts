import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Points, PointsMaterial, type Scene, Vector3 } from 'three';

interface Particle { p: Vector3; v: Vector3; life: number; max: number; dust: boolean }
/** Pooled visual-only dust and contact sparks. */
export class Particles {
  private readonly particles: Particle[];
  private readonly geo = new BufferGeometry();
  private readonly pos: BufferAttribute;
  private readonly color: BufferAttribute;
  private readonly mat = new PointsMaterial({ vertexColors: true, size: 0.065, depthWrite: false, transparent: true, opacity: 0.92 });
  private readonly points = new Points(this.geo, this.mat);
  private cursor = 0;
  constructor(scene: Pick<Scene, 'add'>, capacity = 100) {
    const n = Math.max(1, Math.floor(capacity));
    this.particles = Array.from({ length: n }, () => ({ p: new Vector3(), v: new Vector3(), life: 0, max: 1, dust: false }));
    this.pos = new BufferAttribute(new Float32Array(n * 3), 3).setUsage(DynamicDrawUsage);
    this.color = new BufferAttribute(new Float32Array(n * 3), 3).setUsage(DynamicDrawUsage);
    this.geo.setAttribute('position', this.pos); this.geo.setAttribute('color', this.color);
    this.geo.setDrawRange(0, 0); this.points.frustumCulled = false; scene.add(this.points);
  }
  /** Emit a radial dust puff or warm contact sparks. */
  burst(pos: Vector3, kind: 'dust' | 'spark'): void {
    const dust = kind === 'dust';
    for (let i = 0; i < 10; i++) {
      const p = this.particles[this.cursor++ % this.particles.length]!;
      const angle = i * Math.PI * 0.2, speed = (dust ? 0.55 : 2.5) * (1 + (i % 3) * 0.17);
      p.p.copy(pos); p.v.set(Math.cos(angle) * speed, dust ? 0.32 : 0.75 + i * 0.16, Math.sin(angle) * speed);
      p.life = p.max = dust ? 0.35 : 0.24;
      p.dust = dust;
    }
  }
  /** Advance frame-space particles and update the compact point buffer. */
  update(dt: number): void {
    let visible = 0;
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.v.y -= (p.dust ? 0.65 : 4) * dt; p.p.addScaledVector(p.v, dt);
      const fade = p.life / p.max;
      this.pos.setXYZ(visible, p.p.x, p.p.y, p.p.z);
      this.color.setXYZ(visible++, fade, (p.dust ? 0.79 : 0.48) * fade, (p.dust ? 0.54 : 0.12) * fade);
    }
    this.pos.needsUpdate = true; this.color.needsUpdate = true;
    this.geo.setDrawRange(0, visible);
  }
  /** Release particle GPU resources. */
  dispose(): void { this.points.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
}
