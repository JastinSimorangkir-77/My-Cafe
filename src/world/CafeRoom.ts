import * as THREE from 'three';
import { PALETTE, ROOM_CONFIG } from '../config/balance';
import type { HeldItemType, Interactable } from '../interaction/Interactable';
import {
  createCafeSignTexture,
  createContactShadowTexture,
  createMenuBoardTexture,
  createPlasterWallTexture,
  createTerrazzoTexture,
  createWoodFloorTexture,
} from './ProceduralTextures';

export interface Collider2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Opsional: bila true, collider bisa diabaikan saat pintu terbuka */
  isDoor?: boolean;
}

export interface CafeRoomBuildResult {
  group: THREE.Group;
  colliders: Collider2D[];
  interactables: Interactable[];
  update: (dt: number, gameHour: number) => void;
  setDoorColliderActive: (active: boolean) => void;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function createTableCupMesh(state: HeldItemType): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.032, 0.095, 10),
    new THREE.MeshStandardMaterial({
      color: PALETTE.ceramic,
      roughness: 0.45,
    })
  );
  body.position.y = 0.048;
  body.castShadow = true;
  g.add(body);

  const sleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.039, 0.035, 0.036, 10),
    new THREE.MeshStandardMaterial({ color: PALETTE.terracotta, roughness: 0.78 })
  );
  sleeve.position.y = 0.045;
  g.add(sleeve);

  if (state === 'cup_coffee') {
    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.039, 0.039, 0.008, 10),
      new THREE.MeshStandardMaterial({ color: PALETTE.espresso, roughness: 0.2 })
    );
    lid.position.y = 0.092;
    g.add(lid);
  }
  return g;
}

interface CupDropAnim {
  mesh: THREE.Group;
  targetY: number;
  progress: number;
}

export function buildCafeRoom(): CafeRoomBuildResult {
  const group = new THREE.Group();
  const colliders: Collider2D[] = [];
  const interactables: Interactable[] = [];

  const W = ROOM_CONFIG.width;   // 10
  const D = ROOM_CONFIG.depth;   // 8.4
  const H = ROOM_CONFIG.height;  // 3.6
  const halfW = W / 2;
  const halfD = D / 2;

  // Textures & Shared Materials
  const woodFloorTex = createWoodFloorTexture();
  const plasterTex = createPlasterWallTexture();
  const terrazzoTex = createTerrazzoTexture();
  const menuTex = createMenuBoardTexture();
  const signTex = createCafeSignTexture();
  const aoTex = createContactShadowTexture();

  const matWall = new THREE.MeshStandardMaterial({
    map: plasterTex,
    roughness: 0.92,
    metalness: 0.0,
  });
  const matWainscot = new THREE.MeshStandardMaterial({
    color: PALETTE.sage,
    roughness: 0.85,
  });
  const matWoodDark = new THREE.MeshStandardMaterial({
    color: PALETTE.woodDark,
    roughness: 0.72,
  });
  const matWoodWarm = new THREE.MeshStandardMaterial({
    color: PALETTE.woodWarm,
    roughness: 0.65,
  });
  const matWoodLight = new THREE.MeshStandardMaterial({
    color: PALETTE.woodLight,
    roughness: 0.62,
  });
  const matTerracotta = new THREE.MeshStandardMaterial({
    color: PALETTE.terracotta,
    roughness: 0.72,
  });
  const matTerrazzo = new THREE.MeshStandardMaterial({
    map: terrazzoTex,
    roughness: 0.42,
    metalness: 0.05,
  });
  const matCoffeeDark = new THREE.MeshStandardMaterial({
    color: PALETTE.coffeeDark,
    roughness: 0.6,
  });
  const matBrass = new THREE.MeshStandardMaterial({
    color: PALETTE.brass,
    roughness: 0.28,
    metalness: 0.78,
  });
  const matSteel = new THREE.MeshStandardMaterial({
    color: '#CFCAC3',
    roughness: 0.25,
    metalness: 0.82,
  });
  const matGlass = new THREE.MeshStandardMaterial({
    color: PALETTE.glassTint,
    transparent: true,
    opacity: 0.22,
    roughness: 0.08,
    metalness: 0.1,
    depthWrite: false,
  });
  const matAo = new THREE.MeshBasicMaterial({
    map: aoTex,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  });

  const cupDropAnims: CupDropAnim[] = [];

  const registerDropAnim = (mesh: THREE.Group, targetY: number) => {
    mesh.position.y = targetY + 0.14;
    mesh.scale.set(0.88, 1.12, 0.88);
    cupDropAnims.push({ mesh, targetY, progress: 0 });
  };

  /** Membuat tatakan gelas (coaster) sebagai permukaan taruh yang jelas dan valid */
  const createPlacementPad = (id: string, label: string, x: number, y: number, z: number) => {
    const padGroup = new THREE.Group();
    padGroup.position.set(x, y, z);
    group.add(padGroup);

    const coaster = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.115, 0.012, 12),
      new THREE.MeshStandardMaterial({ color: PALETTE.sage, roughness: 0.85 })
    );
    coaster.position.y = 0.006;
    coaster.receiveShadow = true;
    padGroup.add(coaster);

    let cupState: HeldItemType = 'none';
    let cupMesh: THREE.Group | null = null;

    const refresh = (animate = false) => {
      if (cupMesh) {
        padGroup.remove(cupMesh);
        cupMesh = null;
      }
      if (cupState !== 'none') {
        cupMesh = createTableCupMesh(cupState);
        cupMesh.position.set(0, 0.012, 0);
        padGroup.add(cupMesh);
        if (animate) registerDropAnim(cupMesh, 0.012);
      }
    };

    interactables.push({
      id,
      label,
      object: padGroup,
      getVerb: (holding) => {
        if (cupState === 'none' && holding !== 'none') return 'Taruh';
        if (cupState !== 'none' && holding === 'none') return 'Ambil';
        return null;
      },
      interact: (ctx) => {
        ctx.playHandAction();
        ctx.triggerHaptic(16);
        if (cupState === 'none' && ctx.holding !== 'none') {
          cupState = ctx.holding;
          ctx.setHolding('none');
          refresh(true);
          ctx.showToast(
            cupState === 'cup_coffee'
              ? `Kopi ditaruh di ${label}.`
              : `Gelas kosong ditaruh di ${label}.`
          );
        } else if (cupState !== 'none' && ctx.holding === 'none') {
          const picked = cupState;
          cupState = 'none';
          refresh(false);
          ctx.setHolding(picked);
          ctx.showToast(`Gelas diambil dari ${label}.`);
        }
      },
    });
  };

  const addContactShadow = (x: number, z: number, sx: number, sz: number) => {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), matAo);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(x, 0.005, z);
    group.add(plane);
  };

  // ==================== LIGHTING (DINAMIS SESUAI JAM) ====================
  const hemiLight = new THREE.HemisphereLight('#FFF3E0', '#6E503C', 0.85);
  group.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#FFE4BC', 1.65);
  sunLight.position.set(4.5, 6.2, 8.0);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 26;
  sunLight.shadow.camera.left = -8;
  sunLight.shadow.camera.right = 8;
  sunLight.shadow.camera.top = 7;
  sunLight.shadow.camera.bottom = -7;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.025;
  group.add(sunLight);

  // Subtle warm rim light from back-left to separate silhouettes
  const rimLight = new THREE.DirectionalLight('#E8B98D', 0.42);
  rimLight.position.set(-5.5, 3.2, -5.0);
  group.add(rimLight);

  // Hanging warm interior point lights (2 key bulbs for mobile perf)
  const warmBarLight = new THREE.PointLight('#FFCF91', 4.6, 8.5, 1.8);
  warmBarLight.position.set(0, 2.35, -1.6);
  group.add(warmBarLight);

  const warmSeatingLight = new THREE.PointLight('#FFD59E', 3.4, 8.0, 1.8);
  warmSeatingLight.position.set(0.2, 2.35, 1.6);
  group.add(warmSeatingLight);

  // ==================== FLOOR & CEILING ====================
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D),
    new THREE.MeshStandardMaterial({ map: woodFloorTex, roughness: 0.78, metalness: 0.04 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D),
    new THREE.MeshStandardMaterial({ color: '#EADCC9', roughness: 0.95 })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = H;
  group.add(ceiling);

  // Ceiling wooden beams
  for (let i = -1; i <= 1; i++) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(W, 0.16, 0.22), matWoodDark);
    beam.position.set(0, H - 0.08, i * 2.4);
    beam.castShadow = true;
    group.add(beam);
  }

  // ==================== WALLS ====================
  const t = ROOM_CONFIG.wallThickness;

  // Back wall (-Z)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(W + t * 2, H, t), matWall);
  backWall.position.set(0, H / 2, -halfD - t / 2);
  backWall.receiveShadow = true;
  group.add(backWall);

  // Left wall (-X)
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(t, H, D + t), matWall);
  leftWall.position.set(-halfW - t / 2, H / 2, 0);
  leftWall.receiveShadow = true;
  group.add(leftWall);

  // Right wall (+X)
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(t, H, D + t), matWall);
  rightWall.position.set(halfW + t / 2, H / 2, 0);
  rightWall.receiveShadow = true;
  group.add(rightWall);

  // Wainscot sage trim on back, left, right walls
  const backTrim = new THREE.Mesh(new THREE.BoxGeometry(W, 1.05, 0.05), matWainscot);
  backTrim.position.set(0, 0.525, -halfD + 0.025);
  group.add(backTrim);

  const leftTrim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.05, D), matWainscot);
  leftTrim.position.set(-halfW + 0.025, 0.525, 0);
  group.add(leftTrim);

  const rightTrim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.05, D), matWainscot);
  rightTrim.position.set(halfW - 0.025, 0.525, 0);
  group.add(rightTrim);

  // Baseboards
  const baseBack = new THREE.Mesh(new THREE.BoxGeometry(W, 0.12, 0.07), matWoodDark);
  baseBack.position.set(0, 0.06, -halfD + 0.035);
  group.add(baseBack);

  const baseLeft = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, D), matWoodDark);
  baseLeft.position.set(-halfW + 0.035, 0.06, 0);
  group.add(baseLeft);

  const baseRight = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, D), matWoodDark);
  baseRight.position.set(halfW - 0.035, 0.06, 0);
  group.add(baseRight);

  // Front glass facade (+Z) with centered doorway (x in [-0.62, +0.62])
  const doorHalfW = 0.62;
  const sideWinW = halfW - doorHalfW;

  const frontLeftLower = new THREE.Mesh(new THREE.BoxGeometry(sideWinW, 0.85, t), matTerracotta);
  frontLeftLower.position.set(-doorHalfW - sideWinW / 2, 0.425, halfD + t / 2);
  frontLeftLower.receiveShadow = true;
  group.add(frontLeftLower);

  const frontRightLower = new THREE.Mesh(new THREE.BoxGeometry(sideWinW, 0.85, t), matTerracotta);
  frontRightLower.position.set(doorHalfW + sideWinW / 2, 0.425, halfD + t / 2);
  frontRightLower.receiveShadow = true;
  group.add(frontRightLower);

  const frontLeftGlass = new THREE.Mesh(new THREE.BoxGeometry(sideWinW - 0.16, 2.2, 0.04), matGlass);
  frontLeftGlass.position.set(-doorHalfW - sideWinW / 2, 1.95, halfD + t / 2);
  group.add(frontLeftGlass);

  const frontRightGlass = new THREE.Mesh(new THREE.BoxGeometry(sideWinW - 0.16, 2.2, 0.04), matGlass);
  frontRightGlass.position.set(doorHalfW + sideWinW / 2, 1.95, halfD + t / 2);
  group.add(frontRightGlass);

  const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(W + t * 2, 0.65, t), matWoodDark);
  frontHeader.position.set(0, H - 0.325, halfD + t / 2);
  group.add(frontHeader);

  // Vertical mullions around doorway
  [-halfW, -doorHalfW, doorHalfW, halfW].forEach((x) => {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, H, 0.24), matWoodDark);
    mullion.position.set(x, H / 2, halfD + t / 2);
    mullion.castShadow = true;
    group.add(mullion);
  });

  // Animated Entrance Door
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-doorHalfW + 0.07, 0, halfD + t / 2);
  group.add(doorPivot);

  const doorPanelW = doorHalfW * 2 - 0.14;
  const doorGroup = new THREE.Group();
  doorGroup.position.x = doorPanelW / 2;
  doorPivot.add(doorGroup);

  const doorFrameBottom = new THREE.Mesh(new THREE.BoxGeometry(doorPanelW, 0.78, 0.08), matWoodWarm);
  doorFrameBottom.position.y = 0.39;
  doorFrameBottom.castShadow = true;
  doorGroup.add(doorFrameBottom);

  const doorTopBar = new THREE.Mesh(new THREE.BoxGeometry(doorPanelW, 0.18, 0.08), matWoodWarm);
  doorTopBar.position.y = 2.25;
  doorGroup.add(doorTopBar);

  [-doorPanelW / 2 + 0.07, doorPanelW / 2 - 0.07].forEach((lx) => {
    const stile = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.56, 0.08), matWoodWarm);
    stile.position.set(lx, 1.56, 0);
    doorGroup.add(stile);
  });

  const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(doorPanelW - 0.28, 1.4, 0.03), matGlass);
  doorGlass.position.y = 1.48;
  doorGroup.add(doorGlass);

  const doorHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.32, 8), matBrass);
  doorHandle.position.set(doorPanelW / 2 - 0.14, 1.08, -0.07);
  doorGroup.add(doorHandle);

  const doorHandleOut = doorHandle.clone();
  doorHandleOut.position.z = 0.07;
  doorGroup.add(doorHandleOut);

  let doorOpen = false;
  let doorAnim = 0; // 0 closed, 1 open
  let doorStart = 0;
  let doorTarget = 0;
  let doorProgress = 1;

  const doorCollider: Collider2D = {
    minX: -doorHalfW,
    maxX: doorHalfW,
    minZ: halfD - 0.1,
    maxZ: halfD + t + 0.1,
    isDoor: true,
  };
  colliders.push(doorCollider);

  let setDoorColliderActiveFn: (active: boolean) => void = () => {};

  interactables.push({
    id: 'entrance-door',
    label: 'Pintu Utama',
    object: doorGroup,
    getVerb: () => 'Sentuh',
    interact: (ctx) => {
      doorOpen = !doorOpen;
      doorStart = doorAnim;
      doorTarget = doorOpen ? 1 : 0;
      doorProgress = 0;
      setDoorColliderActiveFn(!doorOpen);
      ctx.playHandAction();
      ctx.triggerHaptic(18);
      ctx.showToast(doorOpen ? 'Pintu cafe dibuka.' : 'Pintu cafe ditutup.');
    },
  });

  // Outdoor sidewalk & sign
  const sidewalk = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 9),
    new THREE.MeshStandardMaterial({ color: PALETTE.sidewalk, roughness: 0.95 })
  );
  sidewalk.rotation.x = -Math.PI / 2;
  sidewalk.position.set(0, -0.02, halfD + 4.5);
  sidewalk.receiveShadow = true;
  group.add(sidewalk);

  const street = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 10),
    new THREE.MeshStandardMaterial({ color: PALETTE.streetDark, roughness: 0.98 })
  );
  street.rotation.x = -Math.PI / 2;
  street.position.set(0, -0.05, halfD + 13.5);
  group.add(street);

  // Exterior "My Cafe" glowing sign
  const signFrame = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.88, 0.12), matCoffeeDark);
  signFrame.position.set(0, H + 0.36, halfD + t + 0.12);
  group.add(signFrame);

  const signFace = new THREE.Mesh(
    new THREE.PlaneGeometry(2.64, 0.78),
    new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: new THREE.Color('#FFD7A3'),
      emissiveMap: signTex,
      emissiveIntensity: 0.7,
      roughness: 0.4,
    })
  );
  signFace.position.set(0, H + 0.36, halfD + t + 0.19);
  group.add(signFace);

  // ==================== SERVICE COUNTER (BAR) ====================
  const counterW = 5.4;
  const counterD = 0.86;
  const counterH = 0.96;
  const counterZ = -1.65;

  addContactShadow(0, counterZ, counterW + 0.5, counterD + 0.5);

  const counterBody = new THREE.Mesh(
    new THREE.BoxGeometry(counterW, counterH - 0.08, counterD),
    matWoodWarm
  );
  counterBody.position.set(0, (counterH - 0.08) / 2, counterZ);
  counterBody.castShadow = true;
  counterBody.receiveShadow = true;
  group.add(counterBody);

  // Terracotta vertical slats on customer side of counter
  for (let i = -9; i <= 9; i++) {
    const slat = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, counterH - 0.2, 0.04),
      i % 2 === 0 ? matTerracotta : matWoodDark
    );
    slat.position.set(i * 0.27, (counterH - 0.12) / 2, counterZ + counterD / 2 + 0.02);
    group.add(slat);
  }

  const counterTop = new THREE.Mesh(
    new THREE.BoxGeometry(counterW + 0.12, 0.08, counterD + 0.16),
    matTerrazzo
  );
  counterTop.position.set(0, counterH - 0.04, counterZ);
  counterTop.castShadow = true;
  counterTop.receiveShadow = true;
  group.add(counterTop);

  colliders.push({
    minX: -counterW / 2 - 0.05,
    maxX: counterW / 2 + 0.05,
    minZ: counterZ - counterD / 2 - 0.05,
    maxZ: counterZ + counterD / 2 + 0.05,
  });

  // ==================== BACK BAR CABINET & SHELVES ====================
  const backBarZ = -halfD + 0.42;
  const backBarW = 6.6;
  const backBarH = 0.92;
  addContactShadow(0, backBarZ, backBarW + 0.4, 0.9);

  const backBar = new THREE.Mesh(new THREE.BoxGeometry(backBarW, backBarH, 0.68), matCoffeeDark);
  backBar.position.set(0, backBarH / 2, backBarZ);
  backBar.castShadow = true;
  backBar.receiveShadow = true;
  group.add(backBar);

  const backBarTop = new THREE.Mesh(new THREE.BoxGeometry(backBarW + 0.08, 0.06, 0.74), matWoodLight);
  backBarTop.position.set(0, backBarH + 0.03, backBarZ);
  group.add(backBarTop);

  colliders.push({
    minX: -backBarW / 2,
    maxX: backBarW / 2,
    minZ: -halfD,
    maxZ: backBarZ + 0.36,
  });

  // Wall shelves & jars on back wall
  [1.72, 2.38].forEach((sy, sIdx) => {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.07, 0.28), matWoodWarm);
    shelf.position.set(-1.5, sy, -halfD + 0.16);
    shelf.castShadow = true;
    group.add(shelf);

    for (let j = 0; j < 5; j++) {
      const jar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.07, 0.18 + (j % 2) * 0.06, 8),
        j % 2 === 0 ? matTerracotta : sIdx === 0 ? matWainscot : matWoodLight
      );
      jar.position.set(-2.9 + j * 0.62, sy + 0.12 + (j % 2) * 0.03, -halfD + 0.17);
      group.add(jar);
    }
  });

  // Chalkboard Menu on Back Wall
  const menuFrame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 0.08), matWoodDark);
  menuFrame.position.set(1.9, 2.15, -halfD + 0.05);
  group.add(menuFrame);

  const menuBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(2.04, 1.24),
    new THREE.MeshStandardMaterial({ map: menuTex, roughness: 0.85 })
  );
  menuBoard.position.set(1.9, 2.15, -halfD + 0.095);
  group.add(menuBoard);

  // ==================== INTERACTIVE COUNTER EQUIPMENT ====================
  // 1) Espresso Machine
  const espressoGroup = new THREE.Group();
  espressoGroup.position.set(-1.45, counterH, counterZ);
  group.add(espressoGroup);

  const emBody = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.44), matTerracotta);
  emBody.position.y = 0.22;
  emBody.castShadow = true;
  espressoGroup.add(emBody);

  const emBase = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.06, 0.52), matSteel);
  emBase.position.set(0, 0.03, 0.04);
  espressoGroup.add(emBase);

  const emHead = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.16), matSteel);
  emHead.position.set(0, 0.28, 0.24);
  espressoGroup.add(emHead);

  const emLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.024, 8, 8),
    new THREE.MeshStandardMaterial({
      color: '#FFD7A3',
      emissive: '#FFAE52',
      emissiveIntensity: 1.5,
    })
  );
  emLed.position.set(0.22, 0.36, 0.22);
  espressoGroup.add(emLed);

  const portafilter = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.18, 6), matCoffeeDark);
  portafilter.rotation.x = Math.PI / 2;
  portafilter.position.set(-0.08, 0.2, 0.34);
  espressoGroup.add(portafilter);

  let espressoBounce = 0;

  interactables.push({
    id: 'espresso-machine',
    label: 'Mesin Espresso',
    object: espressoGroup,
    getVerb: () => 'Sentuh',
    interact: (ctx) => {
      const worldPos = new THREE.Vector3();
      espressoGroup.getWorldPosition(worldPos);
      worldPos.y += 0.36;
      worldPos.z += 0.22;

      espressoBounce = 1;
      ctx.playHandAction();
      ctx.triggerHaptic(28);
      ctx.emitSteam(worldPos, 14, 1.1);

      if (ctx.holding === 'cup_empty') {
        ctx.setHolding('cup_coffee');
        ctx.showToast('Kopi hangat siap! Taruh di meja atau counter.');
      } else {
        ctx.showToast('Ambil gelas kosong dulu di Rak Gelas.');
      }
    },
  });

  // 2) Coffee Grinder
  const grinderGroup = new THREE.Group();
  grinderGroup.position.set(-0.62, counterH, counterZ);
  group.add(grinderGroup);

  const grBase = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.28), matCoffeeDark);
  grBase.position.y = 0.16;
  grBase.castShadow = true;
  grinderGroup.add(grBase);

  const grHopper = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.26, 8),
    new THREE.MeshStandardMaterial({ color: '#4A3123', transparent: true, opacity: 0.78, roughness: 0.2 })
  );
  grHopper.position.y = 0.44;
  grHopper.rotation.x = Math.PI;
  grinderGroup.add(grHopper);

  let grinderSpin = 0;

  interactables.push({
    id: 'coffee-grinder',
    label: 'Grinder Kopi',
    object: grinderGroup,
    getVerb: () => 'Sentuh',
    interact: (ctx) => {
      grinderSpin = 1.6;
      const wp = new THREE.Vector3();
      grinderGroup.getWorldPosition(wp);
      wp.y += 0.46;
      ctx.emitSteam(wp, 8, 0.65);
      ctx.playHandAction();
      ctx.triggerHaptic(20);
      ctx.showToast('Biji kopi segar sedang digiling.');
    },
  });

  // 3) Cup Stack
  const cupStackGroup = new THREE.Group();
  cupStackGroup.position.set(0.15, counterH, counterZ + 0.08);
  group.add(cupStackGroup);

  for (let i = 0; i < 4; i++) {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.036, 0.09, 10),
      new THREE.MeshStandardMaterial({ color: PALETTE.ceramic, roughness: 0.4 })
    );
    cup.position.y = 0.045 + i * 0.055;
    cup.castShadow = true;
    cupStackGroup.add(cup);
  }

  interactables.push({
    id: 'cup-stack',
    label: 'Rak Gelas',
    object: cupStackGroup,
    getVerb: (holding) => (holding === 'none' ? 'Ambil' : 'Taruh'),
    interact: (ctx) => {
      ctx.playHandAction();
      ctx.triggerHaptic(14);
      if (ctx.holding === 'none') {
        ctx.setHolding('cup_empty');
        ctx.showToast('Mengambil gelas kosong dari rak.');
      } else {
        ctx.setHolding('none');
        ctx.showToast('Gelas dikembalikan ke rak.');
      }
    },
  });

  // 4) Cash Register / POS
  const registerGroup = new THREE.Group();
  registerGroup.position.set(1.05, counterH, counterZ + 0.06);
  group.add(registerGroup);

  const regBase = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.34), matCoffeeDark);
  regBase.position.y = 0.07;
  regBase.castShadow = true;
  registerGroup.add(regBase);

  const regScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.22, 0.04),
    new THREE.MeshStandardMaterial({ color: '#1F2B26', emissive: '#7A8B6F', emissiveIntensity: 0.35 })
  );
  regScreen.position.set(0, 0.24, -0.06);
  regScreen.rotation.x = -0.22;
  registerGroup.add(regScreen);

  interactables.push({
    id: 'cash-register',
    label: 'Kasir',
    object: registerGroup,
    getVerb: () => 'Sentuh',
    interact: (ctx) => {
      ctx.playHandAction();
      ctx.triggerHaptic(18);
      if (ctx.holding === 'cup_coffee') {
        ctx.showToast('Kopi di tangan. Taruh di tatakan counter atau meja pelanggan.');
      } else {
        ctx.showToast('Kasir aktif. Modal awal $500 siap digunakan.');
      }
    },
  });

  // Tatakan gelas valid di counter & meja belakang
  createPlacementPad('counter-pad-1', 'Tatakan Counter', 0.62, counterH, counterZ + 0.14);
  createPlacementPad('backbar-pad-1', 'Meja Belakang', 0.2, backBarH + 0.06, backBarZ + 0.1);

  // 5) Pastry Display Case
  const displayGroup = new THREE.Group();
  displayGroup.position.set(2.02, counterH, counterZ);
  group.add(displayGroup);

  const displayBase = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.56), matWoodDark);
  displayBase.position.y = 0.05;
  displayGroup.add(displayBase);

  const displayGlass = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.44, 0.52), matGlass);
  displayGlass.position.y = 0.32;
  displayGroup.add(displayGlass);

  // Cute low-poly croissants inside display
  [-0.22, 0.02, 0.24].forEach((cx, i) => {
    const pastry = new THREE.Mesh(
      new THREE.TorusGeometry(0.06, 0.032, 6, 8, Math.PI * 1.25),
      new THREE.MeshStandardMaterial({ color: i === 2 ? '#8B5636' : '#D99B52', roughness: 0.72 })
    );
    pastry.position.set(cx, 0.16, 0);
    pastry.rotation.x = Math.PI / 2;
    pastry.rotation.z = i * 0.4;
    displayGroup.add(pastry);
  });

  // 6) Sink on Back Bar
  const sinkGroup = new THREE.Group();
  sinkGroup.position.set(-2.15, backBarH + 0.06, backBarZ);
  group.add(sinkGroup);

  const sinkBasin = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.48), matSteel);
  sinkBasin.position.y = 0.02;
  sinkGroup.add(sinkBasin);

  const faucetPost = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.28, 8), matSteel);
  faucetPost.position.set(0, 0.18, -0.18);
  sinkGroup.add(faucetPost);

  const faucetSpout = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.18), matSteel);
  faucetSpout.position.set(0, 0.31, -0.1);
  sinkGroup.add(faucetSpout);

  interactables.push({
    id: 'sink',
    label: 'Wastafel',
    object: sinkGroup,
    getVerb: () => 'Sentuh',
    interact: (ctx) => {
      const wp = new THREE.Vector3();
      sinkGroup.getWorldPosition(wp);
      wp.y += 0.25;
      ctx.emitSteam(wp, 10, 0.7);
      ctx.playHandAction();
      ctx.triggerHaptic(22);
      ctx.showToast('Keran wastafel dinyalakan sebentar.');
    },
  });

  // ==================== DINE-IN TABLES (LV 1: 2 MEJA) ====================
  const createDineTable = (id: string, x: number, z: number) => {
    const tableGroup = new THREE.Group();
    tableGroup.position.set(x, 0, z);
    group.add(tableGroup);

    addContactShadow(x, z, 1.85, 1.85);

    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.72, 8), matCoffeeDark);
    ped.position.y = 0.36;
    ped.castShadow = true;
    tableGroup.add(ped);

    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.05, 8), matCoffeeDark);
    foot.position.y = 0.025;
    tableGroup.add(foot);

    const top = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.07, 1.05), matWoodLight);
    top.position.y = 0.74;
    top.castShadow = true;
    top.receiveShadow = true;
    tableGroup.add(top);

    // 2 chairs facing each other
    [-0.78, 0.78].forEach((cz, idx) => {
      const chair = new THREE.Group();
      chair.position.set(0, 0, cz);
      chair.rotation.y = idx === 0 ? 0 : Math.PI;
      tableGroup.add(chair);

      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.44), matTerracotta);
      seat.position.y = 0.44;
      seat.castShadow = true;
      chair.add(seat);

      const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.05), matWoodDark);
      back.position.set(0, 0.66, -0.2);
      back.castShadow = true;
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

    // Small vase center
    const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.14, 8), matWainscot);
    vase.position.set(0.28, 0.84, -0.24);
    tableGroup.add(vase);

    let cupState: HeldItemType = 'none';
    let cupMesh: THREE.Group | null = null;

    const refreshCup = (animate = false) => {
      if (cupMesh) {
        tableGroup.remove(cupMesh);
        cupMesh = null;
      }
      if (cupState !== 'none') {
        cupMesh = createTableCupMesh(cupState);
        cupMesh.position.set(-0.08, 0.775, 0.08);
        tableGroup.add(cupMesh);
        if (animate) registerDropAnim(cupMesh, 0.775);
      }
    };

    colliders.push({
      minX: x - 0.6,
      maxX: x + 0.6,
      minZ: z - 0.96,
      maxZ: z + 0.96,
    });

    interactables.push({
      id,
      label: id === 'table-1' ? 'Meja 1' : 'Meja 2',
      object: tableGroup,
      getVerb: (holding) => {
        if (cupState === 'none' && holding !== 'none') return 'Taruh';
        if (cupState !== 'none' && holding === 'none') return 'Ambil';
        return 'Sentuh';
      },
      interact: (ctx) => {
        ctx.playHandAction();
        ctx.triggerHaptic(16);
        if (cupState === 'none' && ctx.holding !== 'none') {
          cupState = ctx.holding;
          ctx.setHolding('none');
          refreshCup(true);
          ctx.showToast(
            cupState === 'cup_coffee'
              ? `Kopi ditaruh di ${id === 'table-1' ? 'Meja 1' : 'Meja 2'}.`
              : `Gelas kosong ditaruh di ${id === 'table-1' ? 'Meja 1' : 'Meja 2'}.`
          );
        } else if (cupState !== 'none' && ctx.holding === 'none') {
          const picked = cupState;
          cupState = 'none';
          refreshCup(false);
          ctx.setHolding(picked);
          ctx.showToast(`Gelas diambil dari ${id === 'table-1' ? 'Meja 1' : 'Meja 2'}.`);
        } else {
          ctx.showToast(`${id === 'table-1' ? 'Meja 1' : 'Meja 2'} rapi dan siap digunakan.`);
        }
      },
    });
  };

  createDineTable('table-1', -2.75, 1.55);
  createDineTable('table-2', 2.75, 1.55);

  // ==================== COZY DECOR (PLANTS, PENDANTS, ART) ====================
  const createPlant = (x: number, z: number, scale = 1) => {
    const plant = new THREE.Group();
    plant.position.set(x, 0, z);
    plant.scale.setScalar(scale);
    group.add(plant);

    addContactShadow(x, z, 0.72 * scale, 0.72 * scale);

    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.42, 8), matTerracotta);
    pot.position.y = 0.21;
    pot.castShadow = true;
    plant.add(pot);

    const leafMat = new THREE.MeshStandardMaterial({ color: PALETTE.sage, roughness: 0.78 });
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.46, 5), leafMat);
      leaf.position.set(Math.cos(ang) * 0.12, 0.56 + (i % 2) * 0.08, Math.sin(ang) * 0.12);
      leaf.rotation.z = -Math.cos(ang) * 0.48;
      leaf.rotation.x = Math.sin(ang) * 0.48;
      leaf.castShadow = true;
      plant.add(leaf);
    }

    colliders.push({
      minX: x - 0.28 * scale,
      maxX: x + 0.28 * scale,
      minZ: z - 0.28 * scale,
      maxZ: z + 0.28 * scale,
    });
  };

  createPlant(-4.35, -3.55, 1.1);
  createPlant(4.35, -3.55, 1.1);
  createPlant(-4.35, 3.45, 0.95);
  createPlant(4.35, 3.45, 0.95);

  // Hanging Pendant Lamps
  const pendantBulbs: THREE.MeshStandardMaterial[] = [];
  const pendantPositions: Array<[number, number]> = [
    [-1.6, counterZ],
    [0, counterZ],
    [1.6, counterZ],
    [-2.75, 1.55],
    [2.75, 1.55],
  ];
  pendantPositions.forEach(([px, pz]) => {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.05, 5), matCoffeeDark);
    cord.position.set(px, H - 0.525, pz);
    group.add(cord);

    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.22, 10, 1, true),
      new THREE.MeshStandardMaterial({ color: PALETTE.coffeeDark, side: THREE.DoubleSide, roughness: 0.6 })
    );
    shade.position.set(px, H - 1.1, pz);
    group.add(shade);

    const bulbMat = new THREE.MeshStandardMaterial({
      color: PALETTE.warmBulb,
      emissive: new THREE.Color('#FFBE70'),
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    pendantBulbs.push(bulbMat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), bulbMat);
    bulb.position.set(px, H - 1.16, pz);
    group.add(bulb);
  });

  // Framed Cozy Wall Art on Left Wall
  const createPainting = (z: number, accentHex: string) => {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.95, 0.72), matWoodDark);
    frame.position.set(-halfW + 0.04, 1.98, z);
    group.add(frame);

    const canvas = new THREE.Mesh(
      new THREE.PlaneGeometry(0.58, 0.8),
      new THREE.MeshStandardMaterial({ color: PALETTE.cream, roughness: 0.85 })
    );
    canvas.rotation.y = Math.PI / 2;
    canvas.position.set(-halfW + 0.075, 1.98, z);
    group.add(canvas);

    const artShape = new THREE.Mesh(
      new THREE.CircleGeometry(0.18, 12),
      new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.75 })
    );
    artShape.rotation.y = Math.PI / 2;
    artShape.position.set(-halfW + 0.078, 2.04, z);
    group.add(artShape);
  };
  createPainting(-0.6, PALETTE.terracotta);
  createPainting(1.6, PALETTE.sage);

  const setDoorColliderActive = (active: boolean) => {
    if (active) {
      if (!colliders.includes(doorCollider)) colliders.push(doorCollider);
    } else {
      const idx = colliders.indexOf(doorCollider);
      if (idx !== -1) colliders.splice(idx, 1);
    }
  };
  setDoorColliderActiveFn = setDoorColliderActive;

  // Dynamic Lighting & Prop Animation Update
  const update = (dt: number, gameHour: number) => {
    // Door smooth ease-out-back animation
    if (doorProgress < 1) {
      doorProgress = Math.min(1, doorProgress + dt * 2.1);
      const eased = easeOutBack(doorProgress);
      doorAnim = doorStart + (doorTarget - doorStart) * eased;
      doorPivot.rotation.y = -doorAnim * (Math.PI * 0.56);
    }

    // Espresso subtle bounce feedback
    if (espressoBounce > 0) {
      espressoBounce = Math.max(0, espressoBounce - dt * 3.8);
      const s = 1 + Math.sin(espressoBounce * Math.PI) * 0.06;
      espressoGroup.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
    }

    // Grinder hopper wobble feedback
    if (grinderSpin > 0) {
      grinderSpin = Math.max(0, grinderSpin - dt);
      grinderGroup.rotation.y = Math.sin(grinderSpin * 28) * 0.04;
    } else {
      grinderGroup.rotation.y = 0;
    }

    // Animasi easing saat gelas ditaruh di permukaan
    for (let i = cupDropAnims.length - 1; i >= 0; i--) {
      const anim = cupDropAnims[i];
      anim.progress = Math.min(1, anim.progress + dt * 4.2);
      const e = easeOutBack(anim.progress);
      anim.mesh.position.y = THREE.MathUtils.lerp(anim.targetY + 0.14, anim.targetY, e);
      const sxz = THREE.MathUtils.lerp(0.88, 1.0, e);
      const sy = THREE.MathUtils.lerp(1.12, 1.0, e);
      anim.mesh.scale.set(sxz, sy, sxz);
      if (anim.progress >= 1) {
        anim.mesh.position.y = anim.targetY;
        anim.mesh.scale.set(1, 1, 1);
        cupDropAnims.splice(i, 1);
      }
    }

    // Dynamic lighting curve: pagi keemasan (8-10), siang netral (11-16), sore-malam hangat (17-22)
    const dayT = Math.max(0, Math.min(1, (gameHour - 6) / 16));
    const sunElev = Math.sin(dayT * Math.PI);
    const isEvening = gameHour >= 17.5;

    if (isEvening) {
      const nightT = Math.min(1, (gameHour - 17.5) / 4.0);
      sunLight.color.lerp(new THREE.Color('#FF9F68'), nightT * 0.08);
      sunLight.intensity = THREE.MathUtils.lerp(1.4, 0.35, nightT);
      hemiLight.intensity = THREE.MathUtils.lerp(0.8, 0.38, nightT);
      warmBarLight.intensity = THREE.MathUtils.lerp(4.6, 8.2, nightT);
      warmSeatingLight.intensity = THREE.MathUtils.lerp(3.4, 6.8, nightT);
      pendantBulbs.forEach((b) => (b.emissiveIntensity = THREE.MathUtils.lerp(1.8, 2.8, nightT)));
    } else {
      sunLight.intensity = 0.9 + sunElev * 0.9;
      hemiLight.intensity = 0.72 + sunElev * 0.2;
      warmBarLight.intensity = 4.2;
      warmSeatingLight.intensity = 3.2;
      pendantBulbs.forEach((b) => (b.emissiveIntensity = 1.6));
    }
  };

  return {
    group,
    colliders,
    interactables,
    update,
    setDoorColliderActive,
  };
}
