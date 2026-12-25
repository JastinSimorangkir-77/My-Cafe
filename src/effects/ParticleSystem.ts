import * as THREE from 'three';

interface Particle {
  active: boolean;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  age: number;
  maxAge: number;
  baseScale: number;
}

/**
 * Sistem partikel instanced dengan object pooling agar draw call tetap sangat rendah (1 draw call).
 * Dipakai untuk uap mesin espresso, aroma grinder, dan percikan air wastafel.
 */
export class ParticleSystem {
  public readonly mesh: THREE.InstancedMesh;
  private readonly particles: Particle[] = [];
  private readonly dummy = new THREE.Object3D();
  private cursor = 0;

  constructor(maxCount = 96) {
    const geo = new THREE.IcosahedronGeometry(0.055, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xf8f0e4,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });

    this.mesh = new THREE.InstancedMesh(geo, mat, maxCount);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    for (let i = 0; i < maxCount; i++) {
      this.particles.push({
        active: false,
        position: new THREE.Vector3(0, -100, 0),
        velocity: new THREE.Vector3(),
        age: 0,
        maxAge: 1,
        baseScale: 1,
      });
      this.dummy.position.set(0, -100, 0);
      this.dummy.scale.setScalar(0.0001);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public emitBurst(
    origin: THREE.Vector3,
    count: number,
    options: {
      speed?: number;
      upBias?: number;
      spread?: number;
      scale?: number;
      life?: number;
    } = {}
  ): void {
    const speed = options.speed ?? 0.45;
    const upBias = options.upBias ?? 0.55;
    const spread = options.spread ?? 0.08;
    const scale = options.scale ?? 1.0;
    const life = options.life ?? 1.2;

    for (let i = 0; i < count; i++) {
      const p = this.particles[this.cursor];
      this.cursor = (this.cursor + 1) % this.particles.length;

      p.active = true;
      p.age = 0;
      p.maxAge = life * (0.7 + Math.random() * 0.6);
      p.baseScale = scale * (0.7 + Math.random() * 0.7);
      p.position.set(
        origin.x + (Math.random() - 0.5) * spread,
        origin.y + (Math.random() - 0.5) * spread * 0.4,
        origin.z + (Math.random() - 0.5) * spread
      );
      p.velocity.set(
        (Math.random() - 0.5) * speed * 0.5,
        upBias + Math.random() * speed * 0.6,
        (Math.random() - 0.5) * speed * 0.5
      );
    }
  }

  public update(dt: number): void {
    let dirty = false;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;

      dirty = true;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.setScalar(0.0001);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      const t = p.age / p.maxAge;
      p.position.addScaledVector(p.velocity, dt);
      p.velocity.multiplyScalar(1 - Math.min(1, dt * 1.4));

      // Mengembang lalu mengecil halus (ease-out puff)
      const s = p.baseScale * Math.sin(t * Math.PI) * (0.7 + t * 0.9);
      this.dummy.position.copy(p.position);
      this.dummy.rotation.set(t * 2, t * 3, 0);
      this.dummy.scale.setScalar(Math.max(0.001, s));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }

    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
