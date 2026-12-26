import * as THREE from 'three';
import { PALETTE } from '../config/balance';

/**
 * Factory mesh low-poly prosedural yang dipakai bersama oleh:
 * 1) Preview 3D berputar di menu Store
 * 2) Ghost preview hijau/merah pada Placement Mode
 * 3) Barang yang sudah dipasang di dalam ruangan cafe
 */
export function buildStoreItemMesh(itemId: string): THREE.Group {
  const g = new THREE.Group();
  const matWoodDark = new THREE.MeshStandardMaterial({ color: PALETTE.woodDark, roughness: 0.72 });
  const matWoodWarm = new THREE.MeshStandardMaterial({ color: PALETTE.woodWarm, roughness: 0.65 });
  const matWoodLight = new THREE.MeshStandardMaterial({ color: PALETTE.woodLight, roughness: 0.6 });
  const matTerracotta = new THREE.MeshStandardMaterial({ color: PALETTE.terracotta, roughness: 0.72 });
  const matSage = new THREE.MeshStandardMaterial({ color: PALETTE.sage, roughness: 0.78 });
  const matCoffeeDark = new THREE.MeshStandardMaterial({ color: PALETTE.coffeeDark, roughness: 0.6 });
  const matCream = new THREE.MeshStandardMaterial({ color: PALETTE.cream, roughness: 0.72 });

  switch (itemId) {
    case 'furn-table': {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.72, 8), matCoffeeDark);
      ped.position.y = 0.36;
      ped.castShadow = true;
      g.add(ped);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.05, 8), matCoffeeDark);
      foot.position.y = 0.025;
      g.add(foot);
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.07, 1.05), matWoodLight);
      top.position.y = 0.74;
      top.castShadow = true;
      top.receiveShadow = true;
      g.add(top);

      [-0.78, 0.78].forEach((cz, idx) => {
        const chair = new THREE.Group();
        chair.position.set(0, 0, cz);
        chair.rotation.y = idx === 0 ? 0 : Math.PI;
        g.add(chair);
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.44), matTerracotta);
        seat.position.y = 0.44;
        seat.castShadow = true;
        chair.add(seat);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.05), matWoodDark);
        back.position.set(0, 0.66, -0.2);
        chair.add(back);
        [
          [-0.18, -0.17],
          [0.18, -0.17],
          [-0.18, 0.17],
          [0.18, 0.17],
        ].forEach(([lx, lz]) => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.05), matWoodDark);
          leg.position.set(lx, 0.22, lz);
          chair.add(leg);
        });
      });
      break;
    }
    case 'furn-sofa': {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.38, 0.72), matTerracotta);
      base.position.y = 0.24;
      base.castShadow = true;
      g.add(base);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.48, 0.18), matTerracotta);
      back.position.set(0, 0.54, -0.27);
      back.castShadow = true;
      g.add(back);
      [-0.36, 0.36].forEach((lx) => {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.32, 0.68), matWoodDark);
        arm.position.set(lx, 0.46, 0);
        g.add(arm);
      });
      break;
    }
    case 'acc-plant': {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.42, 8), matTerracotta);
      pot.position.y = 0.21;
      pot.castShadow = true;
      g.add(pot);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.48, 5), matSage);
        leaf.position.set(Math.cos(ang) * 0.12, 0.56 + (i % 2) * 0.08, Math.sin(ang) * 0.12);
        leaf.rotation.z = -Math.cos(ang) * 0.48;
        leaf.rotation.x = Math.sin(ang) * 0.48;
        leaf.castShadow = true;
        g.add(leaf);
      }
      break;
    }
    case 'acc-lamp': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.06, 10), matCoffeeDark);
      base.position.y = 0.03;
      g.add(base);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.55, 8), matWoodDark);
      pole.position.y = 0.8;
      pole.castShadow = true;
      g.add(pole);
      const shade = new THREE.Mesh(
        new THREE.ConeGeometry(0.26, 0.28, 10, 1, true),
        new THREE.MeshStandardMaterial({
          color: PALETTE.warmBulb,
          emissive: '#FFBE70',
          emissiveIntensity: 1.0,
          side: THREE.DoubleSide,
        })
      );
      shade.position.y = 1.62;
      g.add(shade);
      break;
    }
    case 'eq-shelf': {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.28, 0.36), matWoodWarm);
      frame.position.y = 0.64;
      frame.castShadow = true;
      g.add(frame);
      [0.45, 0.92].forEach((sy) => {
        const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 8), matTerracotta);
        jar.position.set(-0.24, sy + 0.14, 0.06);
        g.add(jar);
        const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.16, 8), matCream);
        mug.position.set(0.22, sy + 0.11, 0.06);
        g.add(mug);
      });
      break;
    }
    case 'eq-sign': {
      const boardA = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.82, 0.06), matCoffeeDark);
      boardA.position.set(0, 0.42, 0.12);
      boardA.rotation.x = -0.22;
      boardA.castShadow = true;
      g.add(boardA);
      const boardB = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.82, 0.06), matWoodDark);
      boardB.position.set(0, 0.42, -0.12);
      boardB.rotation.x = 0.22;
      g.add(boardB);
      break;
    }
    case 'mat-beans': {
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.22), matWoodDark);
      bag.position.y = 0.23;
      g.add(bag);
      break;
    }
    case 'mat-water': {
      const jug = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.46, 10),
        new THREE.MeshStandardMaterial({ color: '#8FB5C9', roughness: 0.25, transparent: true, opacity: 0.85 })
      );
      jug.position.y = 0.23;
      g.add(jug);
      break;
    }
    case 'mat-cup-ta':
    case 'mat-cup-ce': {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.36, 12), matCream);
      cup.position.y = 0.18;
      g.add(cup);
      break;
    }
    case 'mat-croissant': {
      const cr = new THREE.Mesh(
        new THREE.TorusGeometry(0.18, 0.09, 8, 12, Math.PI * 1.25),
        new THREE.MeshStandardMaterial({ color: '#D99B52', roughness: 0.7 })
      );
      cr.rotation.x = Math.PI / 2;
      cr.position.y = 0.16;
      g.add(cr);
      break;
    }
    default: {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), matTerracotta);
      box.position.y = 0.2;
      g.add(box);
    }
  }

  return g;
}
