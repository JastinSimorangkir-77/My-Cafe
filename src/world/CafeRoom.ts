import * as THREE from 'three';
import { PALETTE, ROOM_CONFIG } from '../config/balance';
import type { HeldItemType, Interactable, InteractContext } from '../interaction/Interactable';
import {
  isCeramicCup,
  isEmptyCup,
  isEspressoCup,
  isFinishedDrink,
  isGroundCup,
  isTakeawayCup,
} from '../interaction/Interactable';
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
  isDoor?: boolean;
}

export interface RoomStationHooks {
  onDoorToggle: (open: boolean, pos: THREE.Vector3) => void;
  onTakeTakeawayCup: (ctx: InteractContext) => void;
  onTakeCeramicCup: (ctx: InteractContext) => void;
  onTakeCroissant: (ctx: InteractContext) => void;
  onGrindCoffee: (ctx: InteractContext, pos: THREE.Vector3) => void;
  onEspressoInteract: (ctx: InteractContext, pos: THREE.Vector3) => void;
  onHotWaterInteract: (ctx: InteractContext, pos: THREE.Vector3) => void;
  onRegisterInteract: (ctx: InteractContext, pos: THREE.Vector3) => void;
  onPickupInteract: (ctx: InteractContext, pos: THREE.Vector3) => void;
  onTableInteract: (tableId: string, ctx: InteractContext, pos: THREE.Vector3) => void;
  onSinkInteract: (ctx: InteractContext, pos: THREE.Vector3) => void;
  onTrashInteract: (ctx: InteractContext, pos: THREE.Vector3) => void;
  onOvenInteract: (ctx: InteractContext, pos: THREE.Vector3) => void;
  getTableCupState: (tableId: string) => 'none' | 'drinking' | 'dirty';
  canServeTable: (tableId: string, holding: HeldItemType) => boolean;
  canServePickup: (holding: HeldItemType) => boolean;
  hasWaitingOrder: () => boolean;
  isBrewing: () => boolean;
  getBrewProgress: () => number;
}

export interface CafeRoomBuildResult {
  group: THREE.Group;
  colliders: Collider2D[];
  interactables: Interactable[];
  positions: {
    door: THREE.Vector3;
    grinder: THREE.Vector3;
    espresso: THREE.Vector3;
    register: THREE.Vector3;
    oven: THREE.Vector3;
    sink: THREE.Vector3;
  };
  update: (dt: number, gameHour: number, isLowQuality: boolean) => void;
  setDoorColliderActive: (active: boolean) => void;
  setTableVisualCup: (tableId: string, mode: 'none' | 'coffee' | 'dirty') => void;
  pulseDoorOpenForNpc: () => void;
  setOvenDoorOpen: (open: boolean) => void;
  updateOvenVisuals: (tempRatio: number, occupied: boolean[]) => void;
  setBlackout: (active: boolean) => void;
  addPlacedDecor: (
    uid: string,
    mesh: THREE.Group,
    x: number,
    z: number,
    rotY: number,
    sizeX: number,
    sizeZ: number,
    isTable: boolean,
    animateDrop?: boolean,
    onEditPlaced?: () => void
  ) => void;
  removePlacedDecor: (uid: string) => void;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function createTableCupMesh(dirty: boolean): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.032, 0.095, 10),
    new THREE.MeshStandardMaterial({
      color: dirty ? '#9B8977' : PALETTE.ceramic,
      roughness: 0.45,
    })
  );
  body.position.y = 0.048;
  body.castShadow = true;
  g.add(body);

  const liquid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.038, 0.008, 10),
    new THREE.MeshStandardMaterial({
      color: dirty ? '#5C4332' : PALETTE.crema,
      roughness: 0.25,
    })
  );
  liquid.position.y = dirty ? 0.04 : 0.092;
  g.add(liquid);
  return g;
}

interface CupDropAnim {
  mesh: THREE.Group;
  targetY: number;
  progress: number;
}

export function buildCafeRoom(hooks: RoomStationHooks): CafeRoomBuildResult {
  const group = new THREE.Group();
  const colliders: Collider2D[] = [];
  const interactables: Interactable[] = [];

  const W = ROOM_CONFIG.width;
  const D = ROOM_CONFIG.depth;
  const H = ROOM_CONFIG.height;
  const halfW = W / 2;
  const halfD = D / 2;

  const woodFloorTex = createWoodFloorTexture();
  const plasterTex = createPlasterWallTexture();
  const terrazzoTex = createTerrazzoTexture();
  const menuTex = createMenuBoardTexture();
  const signTex = createCafeSignTexture();
  const aoTex = createContactShadowTexture();

  const matWall = new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.92 });
  const matWainscot = new THREE.MeshStandardMaterial({ color: PALETTE.sage, roughness: 0.85 });
  const matWoodDark = new THREE.MeshStandardMaterial({ color: PALETTE.woodDark, roughness: 0.72 });
  const matWoodWarm = new THREE.MeshStandardMaterial({ color: PALETTE.woodWarm, roughness: 0.65 });
  const matWoodLight = new THREE.MeshStandardMaterial({ color: PALETTE.woodLight, roughness: 0.62 });
  const matTerracotta = new THREE.MeshStandardMaterial({ color: PALETTE.terracotta, roughness: 0.72 });
  const matTerrazzo = new THREE.MeshStandardMaterial({ map: terrazzoTex, roughness: 0.42, metalness: 0.05 });
  const matCoffeeDark = new THREE.MeshStandardMaterial({ color: PALETTE.coffeeDark, roughness: 0.6 });
  const matBrass = new THREE.MeshStandardMaterial({ color: PALETTE.brass, roughness: 0.28, metalness: 0.78 });
  const matSteel = new THREE.MeshStandardMaterial({ color: '#CFCAC3', roughness: 0.25, metalness: 0.82 });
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
    mesh.position.y = targetY + 0.12;
    mesh.scale.set(0.88, 1.12, 0.88);
    cupDropAnims.push({ mesh, targetY, progress: 0 });
  };

  const addContactShadow = (x: number, z: number, sx: number, sz: number) => {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), matAo);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(x, 0.005, z);
    group.add(plane);
  };

  // ==================== LIGHTING (PAGI / SIANG / SORE) ====================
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

  const rimLight = new THREE.DirectionalLight('#E8B98D', 0.45);
  rimLight.position.set(-5.5, 3.2, -5.0);
  group.add(rimLight);

  const warmBarLight = new THREE.PointLight('#FFCF91', 4.6, 8.8, 1.8);
  warmBarLight.position.set(0, 2.35, -1.6);
  group.add(warmBarLight);

  const warmSeatingLight = new THREE.PointLight('#FFD59E', 3.4, 8.4, 1.8);
  warmSeatingLight.position.set(0.2, 2.35, 1.6);
  group.add(warmSeatingLight);

  // ==================== FLOOR, CEILING & WALLS ====================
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

  for (let i = -1; i <= 1; i++) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(W, 0.16, 0.22), matWoodDark);
    beam.position.set(0, H - 0.08, i * 2.4);
    beam.castShadow = true;
    group.add(beam);
  }

  const t = ROOM_CONFIG.wallThickness;
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(W + t * 2, H, t), matWall);
  backWall.position.set(0, H / 2, -halfD - t / 2);
  backWall.receiveShadow = true;
  group.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(t, H, D + t), matWall);
  leftWall.position.set(-halfW - t / 2, H / 2, 0);
  leftWall.receiveShadow = true;
  group.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(t, H, D + t), matWall);
  rightWall.position.set(halfW + t / 2, H / 2, 0);
  rightWall.receiveShadow = true;
  group.add(rightWall);

  const backTrim = new THREE.Mesh(new THREE.BoxGeometry(W, 1.05, 0.05), matWainscot);
  backTrim.position.set(0, 0.525, -halfD + 0.025);
  group.add(backTrim);
  const leftTrim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.05, D), matWainscot);
  leftTrim.position.set(-halfW + 0.025, 0.525, 0);
  group.add(leftTrim);
  const rightTrim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.05, D), matWainscot);
  rightTrim.position.set(halfW - 0.025, 0.525, 0);
  group.add(rightTrim);

  // Front glass facade + entrance door
  const doorHalfW = 0.62;
  const sideWinW = halfW - doorHalfW;

  const frontLeftLower = new THREE.Mesh(new THREE.BoxGeometry(sideWinW, 0.85, t), matTerracotta);
  frontLeftLower.position.set(-doorHalfW - sideWinW / 2, 0.425, halfD + t / 2);
  group.add(frontLeftLower);
  const frontRightLower = new THREE.Mesh(new THREE.BoxGeometry(sideWinW, 0.85, t), matTerracotta);
  frontRightLower.position.set(doorHalfW + sideWinW / 2, 0.425, halfD + t / 2);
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

  [-halfW, -doorHalfW, doorHalfW, halfW].forEach((x) => {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, H, 0.24), matWoodDark);
    mullion.position.set(x, H / 2, halfD + t / 2);
    mullion.castShadow = true;
    group.add(mullion);
  });

  // Spring-eased entrance door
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
  let doorAngle = 0;
  let doorVel = 0;
  let npcDoorAutoCloseTimer = 0;

  const doorWorldPos = new THREE.Vector3(0, 1.4, halfD);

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
      setDoorColliderActiveFn(!doorOpen);
      ctx.playHandAction();
      ctx.triggerHaptic(18);
      hooks.onDoorToggle(doorOpen, doorWorldPos);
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

  const signFrame = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.88, 0.12), matCoffeeDark);
  signFrame.position.set(0, H + 0.36, halfD + t + 0.12);
  group.add(signFrame);
  const signFace = new THREE.Mesh(
    new THREE.PlaneGeometry(2.64, 0.78),
    new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: new THREE.Color('#FFD7A3'),
      emissiveMap: signTex,
      emissiveIntensity: 0.72,
      roughness: 0.4,
    })
  );
  signFace.position.set(0, H + 0.36, halfD + t + 0.19);
  group.add(signFace);

  // ==================== SERVICE COUNTER & BACK BAR ====================
  const counterW = 5.6;
  const counterD = 0.86;
  const counterH = 0.96;
  const counterZ = -1.65;

  addContactShadow(0, counterZ, counterW + 0.5, counterD + 0.5);

  const counterBody = new THREE.Mesh(new THREE.BoxGeometry(counterW, counterH - 0.08, counterD), matWoodWarm);
  counterBody.position.set(0, (counterH - 0.08) / 2, counterZ);
  counterBody.castShadow = true;
  counterBody.receiveShadow = true;
  group.add(counterBody);

  for (let i = -9; i <= 9; i++) {
    const slat = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, counterH - 0.2, 0.04),
      i % 2 === 0 ? matTerracotta : matWoodDark
    );
    slat.position.set(i * 0.28, (counterH - 0.12) / 2, counterZ + counterD / 2 + 0.02);
    group.add(slat);
  }

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(counterW + 0.12, 0.08, counterD + 0.16), matTerrazzo);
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

  // Back wall menu board & shelves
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

  const menuFrame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 0.08), matWoodDark);
  menuFrame.position.set(1.9, 2.15, -halfD + 0.05);
  group.add(menuFrame);
  const menuBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(2.04, 1.24),
    new THREE.MeshStandardMaterial({ map: menuTex, roughness: 0.85 })
  );
  menuBoard.position.set(1.9, 2.15, -halfD + 0.095);
  group.add(menuBoard);

  // ==================== INTERACTIVE STATIONS ====================
  // 1) Espresso Machine (pressure gauge needle + stream + crema cup visual)
  const espressoGroup = new THREE.Group();
  espressoGroup.position.set(-1.55, counterH, counterZ);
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

  // Pressure gauge + needle
  const gaugeDial = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 12), new THREE.MeshStandardMaterial({ color: PALETTE.cream }));
  gaugeDial.rotation.x = Math.PI / 2;
  gaugeDial.position.set(0.18, 0.34, 0.23);
  espressoGroup.add(gaugeDial);

  const gaugeNeedle = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.048, 0.008), matCoffeeDark);
  gaugeNeedle.position.set(0.18, 0.34, 0.245);
  espressoGroup.add(gaugeNeedle);

  // Diegetic indicator LED
  const emLedMat = new THREE.MeshStandardMaterial({
    color: '#FFD7A3',
    emissive: '#7A8B6F',
    emissiveIntensity: 1.5,
  });
  const emLed = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), emLedMat);
  emLed.position.set(-0.22, 0.36, 0.22);
  espressoGroup.add(emLed);

  // Brewing stream & crema fill under portafilter
  const brewStream = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.006, 0.18, 6),
    new THREE.MeshBasicMaterial({ color: PALETTE.espresso })
  );
  brewStream.position.set(-0.08, 0.15, 0.28);
  brewStream.visible = false;
  espressoGroup.add(brewStream);

  const brewCremaCup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.03, 0.08, 8),
    new THREE.MeshStandardMaterial({ color: PALETTE.ceramic })
  );
  brewCremaCup.position.set(-0.08, 0.08, 0.28);
  brewCremaCup.visible = false;
  espressoGroup.add(brewCremaCup);

  const espressoWorldPos = new THREE.Vector3(-1.55, counterH + 0.32, counterZ + 0.2);

  interactables.push({
    id: 'espresso-machine',
    label: 'Mesin Espresso',
    object: espressoGroup,
    getVerb: (holding) => (hooks.isBrewing() ? 'Seduh' : isGroundCup(holding) ? 'Seduh' : 'Sentuh'),
    interact: (ctx) => hooks.onEspressoInteract(ctx, espressoWorldPos),
  });

  // 2) Coffee Grinder
  const grinderGroup = new THREE.Group();
  grinderGroup.position.set(-0.78, counterH, counterZ);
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

  const grinderWorldPos = new THREE.Vector3(-0.78, counterH + 0.35, counterZ);
  let grinderWobble = 0;

  interactables.push({
    id: 'coffee-grinder',
    label: 'Grinder Kopi',
    object: grinderGroup,
    getVerb: (holding) => (isEmptyCup(holding) ? 'Giling' : 'Sentuh'),
    interact: (ctx) => {
      if (isEmptyCup(ctx.holding)) grinderWobble = 0.8;
      hooks.onGrindCoffee(ctx, grinderWorldPos);
    },
  });

  // 3) Pickup Counter Pad (Takeaway Serve)
  const pickupGroup = new THREE.Group();
  pickupGroup.position.set(-0.08, counterH, counterZ + 0.14);
  group.add(pickupGroup);

  const pickupMat = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.018, 0.4),
    new THREE.MeshStandardMaterial({ color: PALETTE.sage, roughness: 0.82 })
  );
  pickupMat.position.y = 0.009;
  pickupGroup.add(pickupMat);

  interactables.push({
    id: 'pickup-counter',
    label: 'Pickup Takeaway',
    object: pickupGroup,
    getVerb: (holding) => (hooks.canServePickup(holding) ? 'Sajikan' : isFinishedDrink(holding) ? 'Sajikan' : 'Sentuh'),
    interact: (ctx) => hooks.onPickupInteract(ctx, new THREE.Vector3(-0.08, counterH + 0.15, counterZ + 0.14)),
  });

  // 4) Cash Register / POS
  const registerGroup = new THREE.Group();
  registerGroup.position.set(1.02, counterH, counterZ + 0.06);
  group.add(registerGroup);

  const regBase = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.34), matCoffeeDark);
  regBase.position.y = 0.07;
  regBase.castShadow = true;
  registerGroup.add(regBase);

  const regScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.22, 0.04),
    new THREE.MeshStandardMaterial({ color: '#1F2B26', emissive: '#7A8B6F', emissiveIntensity: 0.45 })
  );
  regScreen.position.set(0, 0.24, -0.06);
  regScreen.rotation.x = -0.22;
  registerGroup.add(regScreen);

  const registerWorldPos = new THREE.Vector3(1.02, counterH + 0.25, counterZ + 0.06);

  interactables.push({
    id: 'cash-register',
    label: 'Kasir & Stok',
    object: registerGroup,
    getVerb: () => (hooks.hasWaitingOrder() ? 'Pesan' : 'Sentuh'),
    interact: (ctx) => hooks.onRegisterInteract(ctx, registerWorldPos),
  });

  // 5) Takeaway & Ceramic Cup Stacks (on counter right & back bar)
  const takeawayGroup = new THREE.Group();
  takeawayGroup.position.set(1.68, counterH, counterZ + 0.08);
  group.add(takeawayGroup);
  for (let i = 0; i < 4; i++) {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.035, 0.09, 10),
      new THREE.MeshStandardMaterial({ color: '#EDE4D7', roughness: 0.42 })
    );
    cup.position.y = 0.045 + i * 0.052;
    cup.castShadow = true;
    takeawayGroup.add(cup);
  }
  interactables.push({
    id: 'cup-takeaway-stack',
    label: 'Gelas Takeaway',
    object: takeawayGroup,
    getVerb: (holding) => (holding === 'none' ? 'Ambil' : isTakeawayCup(holding) ? 'Taruh' : null),
    interact: (ctx) => hooks.onTakeTakeawayCup(ctx),
  });

  const ceramicGroup = new THREE.Group();
  ceramicGroup.position.set(2.26, counterH, counterZ + 0.08);
  group.add(ceramicGroup);
  for (let i = 0; i < 3; i++) {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.038, 0.085, 10),
      new THREE.MeshStandardMaterial({ color: PALETTE.ceramic, roughness: 0.32 })
    );
    cup.position.y = 0.042 + i * 0.055;
    cup.castShadow = true;
    ceramicGroup.add(cup);
  }
  interactables.push({
    id: 'cup-ceramic-stack',
    label: 'Gelas Keramik',
    object: ceramicGroup,
    getVerb: (holding) => (holding === 'none' ? 'Ambil' : isCeramicCup(holding) ? 'Taruh' : null),
    interact: (ctx) => hooks.onTakeCeramicCup(ctx),
  });

  // 6) Hot Water Kettle on Back Bar (for Americano)
  const kettleGroup = new THREE.Group();
  kettleGroup.position.set(-0.6, backBarH + 0.06, backBarZ + 0.06);
  group.add(kettleGroup);

  const kBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.24, 10), matSteel);
  kBody.position.y = 0.12;
  kBody.castShadow = true;
  kettleGroup.add(kBody);
  const kLid = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.04, 10), matCoffeeDark);
  kLid.position.y = 0.25;
  kettleGroup.add(kLid);
  const kSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.16, 6), matSteel);
  kSpout.rotation.z = -0.7;
  kSpout.position.set(0.14, 0.14, 0);
  kettleGroup.add(kSpout);

  interactables.push({
    id: 'hot-water-kettle',
    label: 'Air Panas (Americano)',
    object: kettleGroup,
    getVerb: (holding) => (isEspressoCup(holding) ? 'Seduh' : 'Sentuh'),
    interact: (ctx) => hooks.onHotWaterInteract(ctx, new THREE.Vector3(-0.6, backBarH + 0.3, backBarZ + 0.06)),
  });

  // 6b) Etalase Croissant (Makanan Ringan) di Meja Belakang
  const pastryGroup = new THREE.Group();
  pastryGroup.position.set(0.65, backBarH + 0.06, backBarZ + 0.08);
  group.add(pastryGroup);

  const pBase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.44), matWoodDark);
  pBase.position.y = 0.04;
  pastryGroup.add(pBase);

  const pGlass = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.32, 0.42), matGlass);
  pGlass.position.y = 0.24;
  pastryGroup.add(pGlass);

  [-0.2, 0, 0.2].forEach((cx, i) => {
    const croissant = new THREE.Mesh(
      new THREE.TorusGeometry(0.055, 0.028, 6, 8, Math.PI * 1.25),
      new THREE.MeshStandardMaterial({ color: i === 1 ? '#C98A42' : '#DDA256', roughness: 0.7 })
    );
    croissant.position.set(cx, 0.13, 0);
    croissant.rotation.x = Math.PI / 2;
    croissant.rotation.z = i * 0.45;
    pastryGroup.add(croissant);
  });

  interactables.push({
    id: 'pastry-display',
    label: 'Etalase Croissant',
    object: pastryGroup,
    getVerb: (holding) => (holding === 'none' ? 'Ambil' : holding === 'croissant' ? 'Taruh' : null),
    interact: (ctx) => hooks.onTakeCroissant(ctx),
  });

  // 6c) Oven Penghangat 3 Slot (Simpan minuman salah/cadangan)
  const ovenGroup = new THREE.Group();
  ovenGroup.position.set(1.75, backBarH + 0.06, backBarZ + 0.04);
  group.add(ovenGroup);

  const ovenBox = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.46, 0.44), matCoffeeDark);
  ovenBox.position.y = 0.23;
  ovenBox.castShadow = true;
  ovenGroup.add(ovenBox);

  const ovenGlowMat = new THREE.MeshStandardMaterial({
    color: '#FFCE8F',
    emissive: '#FF9E42',
    emissiveIntensity: 0.75,
    roughness: 0.4,
  });
  const ovenInterior = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.28, 0.34), ovenGlowMat);
  ovenInterior.position.set(0, 0.2, 0.04);
  ovenGroup.add(ovenInterior);

  // Indikator suhu diegetik di bagian atas oven
  const ovenTempBarBg = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.036, 0.02),
    new THREE.MeshBasicMaterial({ color: '#1B1310' })
  );
  ovenTempBarBg.position.set(0, 0.41, 0.225);
  ovenGroup.add(ovenTempBarBg);

  const ovenTempBarFillMat = new THREE.MeshBasicMaterial({ color: '#7A8B6F' });
  const ovenTempBarFill = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.022, 0.024), ovenTempBarFillMat);
  ovenTempBarFill.position.set(0, 0.41, 0.23);
  ovenGroup.add(ovenTempBarFill);

  // Pintu kaca oven dengan spring easing
  const ovenDoorPivot = new THREE.Group();
  ovenDoorPivot.position.set(0, 0.05, 0.22);
  ovenGroup.add(ovenDoorPivot);

  const ovenDoorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.28, 0.025), matGlass);
  ovenDoorMesh.position.set(0, 0.14, 0);
  ovenDoorPivot.add(ovenDoorMesh);

  const ovenHandle = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.024, 0.035), matBrass);
  ovenHandle.position.set(0, 0.25, 0.03);
  ovenDoorPivot.add(ovenHandle);

  // 3 slot gelas di dalam oven
  const ovenCupMeshes: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const cm = createTableCupMesh(false);
    cm.position.set(-0.24 + i * 0.24, 0.08, 0.05);
    cm.scale.setScalar(0.86);
    cm.visible = false;
    ovenGroup.add(cm);
    ovenCupMeshes.push(cm);
  }

  let ovenDoorTarget = 0;
  let ovenDoorAngle = 0;
  let ovenDoorVel = 0;
  let blackoutActive = false;
  const ovenWorldPos = new THREE.Vector3(1.75, backBarH + 0.3, backBarZ + 0.28);

  interactables.push({
    id: 'warmer-oven',
    label: 'Oven Penghangat (3 Slot)',
    object: ovenGroup,
    getVerb: (holding) => (isFinishedDrink(holding) ? 'Taruh' : 'Sentuh'),
    interact: (ctx) => hooks.onOvenInteract(ctx, ovenWorldPos),
  });

  // 7) Sink on Back Bar (wash dirty cups)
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

  const sinkWorldPos = new THREE.Vector3(-2.15, backBarH + 0.25, backBarZ);

  interactables.push({
    id: 'sink',
    label: 'Wastafel',
    object: sinkGroup,
    getVerb: (holding) => (holding === 'cup_dirty' ? 'Cuci' : 'Sentuh'),
    interact: (ctx) => hooks.onSinkInteract(ctx, sinkWorldPos),
  });

  // 8) Trash Bin next to Back Bar (discard wrong item)
  const trashGroup = new THREE.Group();
  trashGroup.position.set(2.55, 0, backBarZ + 0.12);
  group.add(trashGroup);
  const trashBody = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.56, 8), matCoffeeDark);
  trashBody.position.y = 0.28;
  trashBody.castShadow = true;
  trashGroup.add(trashBody);
  const trashRim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 6, 12), matTerracotta);
  trashRim.rotation.x = Math.PI / 2;
  trashRim.position.y = 0.56;
  trashGroup.add(trashRim);

  interactables.push({
    id: 'trash-bin',
    label: 'Tempat Sampah',
    object: trashGroup,
    getVerb: (holding) => (holding !== 'none' && holding !== 'cup_dirty' ? 'Buang' : 'Sentuh'),
    interact: (ctx) => hooks.onTrashInteract(ctx, new THREE.Vector3(2.55, 0.6, backBarZ + 0.12)),
  });

  // ==================== DINE-IN TABLES (2 MEJA, 4 KURSI) ====================
  const tableCupMeshes = new Map<string, THREE.Group | null>();
  const tableGroups = new Map<string, THREE.Group>();

  const createDineTable = (id: string, label: string, x: number, z: number) => {
    const tableGroup = new THREE.Group();
    tableGroup.position.set(x, 0, z);
    group.add(tableGroup);
    tableGroups.set(id, tableGroup);
    tableCupMeshes.set(id, null);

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

    const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.14, 8), matWainscot);
    vase.position.set(0.28, 0.84, -0.24);
    tableGroup.add(vase);

    colliders.push({ minX: x - 0.6, maxX: x + 0.6, minZ: z - 0.96, maxZ: z + 0.96 });

    interactables.push({
      id,
      label,
      object: tableGroup,
      getVerb: (holding) => {
        const st = hooks.getTableCupState(id);
        if (st === 'dirty' && holding === 'none') return 'Bersihkan';
        if (hooks.canServeTable(id, holding)) return 'Sajikan';
        return 'Sentuh';
      },
      interact: (ctx) => hooks.onTableInteract(id, ctx, new THREE.Vector3(x, 0.9, z)),
    });
  };

  createDineTable('table-1', 'Meja 1', -2.75, 1.55);
  createDineTable('table-2', 'Meja 2', 2.75, 1.55);

  const setTableVisualCup = (tableId: string, mode: 'none' | 'coffee' | 'dirty') => {
    const tg = tableGroups.get(tableId);
    if (!tg) return;
    const prev = tableCupMeshes.get(tableId);
    if (prev) {
      tg.remove(prev);
      tableCupMeshes.set(tableId, null);
    }
    if (mode !== 'none') {
      const mesh = createTableCupMesh(mode === 'dirty');
      mesh.position.set(-0.08, 0.775, 0.08);
      tg.add(mesh);
      tableCupMeshes.set(tableId, mesh);
      registerDropAnim(mesh, 0.775);
    }
  };

  // ==================== COZY DECOR & AMBIENT DUST ====================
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

  // Ambient dust motes in sunlight
  const dustCount = 48;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (Math.random() - 0.5) * 7.5;
    dustPositions[i * 3 + 1] = 0.8 + Math.random() * 2.4;
    dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 6.5;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustPoints = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({ color: '#FFF0D4', size: 0.04, transparent: true, opacity: 0.45, depthWrite: false })
  );
  group.add(dustPoints);

  const setDoorColliderActive = (active: boolean) => {
    if (active) {
      if (!colliders.includes(doorCollider)) colliders.push(doorCollider);
    } else {
      const idx = colliders.indexOf(doorCollider);
      if (idx !== -1) colliders.splice(idx, 1);
    }
  };
  setDoorColliderActiveFn = setDoorColliderActive;

  const pulseDoorOpenForNpc = () => {
    if (!doorOpen) {
      doorVel += 4.5;
      npcDoorAutoCloseTimer = 1.6;
    }
  };

  const setOvenDoorOpen = (open: boolean) => {
    ovenDoorTarget = open ? 1 : 0;
    ovenDoorVel += open ? 3.5 : -2.5;
  };

  const updateOvenVisuals = (tempRatio: number, occupied: boolean[]) => {
    ovenCupMeshes.forEach((m, idx) => {
      m.visible = Boolean(occupied[idx]);
    });
    const clamped = Math.max(0.05, Math.min(1, tempRatio));
    ovenTempBarFill.scale.x = clamped;
    ovenTempBarFill.position.x = -(1 - clamped) * 0.32;
    ovenTempBarFillMat.color.set(
      clamped > 0.45 ? '#7A8B6F' : clamped > 0.15 ? '#CFA052' : '#C4663F'
    );
    ovenGlowMat.emissiveIntensity = 0.25 + clamped * 0.85;
  };

  const placedRecords = new Map<string, { mesh: THREE.Group; collider: Collider2D }>();
  const placedDropAnims: Array<{ mesh: THREE.Group; progress: number }> = [];

  const addPlacedDecor = (
    uid: string,
    mesh: THREE.Group,
    x: number,
    z: number,
    rotY: number,
    sizeX: number,
    sizeZ: number,
    isTable: boolean,
    animateDrop = false,
    onEditPlaced?: () => void
  ) => {
    mesh.position.set(x, animateDrop ? 0.45 : 0, z);
    mesh.rotation.y = rotY;
    group.add(mesh);

    if (animateDrop) {
      mesh.scale.set(0.86, 1.18, 0.86);
      placedDropAnims.push({ mesh, progress: 0 });
    }

    const rot90 = Math.abs(Math.sin(rotY)) > 0.5;
    const hw = (rot90 ? sizeZ : sizeX) / 2;
    const hd = (rot90 ? sizeX : sizeZ) / 2;
    const collider: Collider2D = { minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd };
    colliders.push(collider);
    placedRecords.set(uid, { mesh, collider });

    if (isTable) {
      tableGroups.set(uid, mesh);
      tableCupMeshes.set(uid, null);
      interactables.push({
        id: uid,
        label: 'Meja Tambahan',
        object: mesh,
        getVerb: (holding) => {
          const st = hooks.getTableCupState(uid);
          if (st === 'dirty' && holding === 'none') return 'Bersihkan';
          if (hooks.canServeTable(uid, holding)) return 'Sajikan';
          if (holding === 'none' && onEditPlaced) return 'Sentuh';
          return 'Sentuh';
        },
        interact: (ctx) => {
          const st = hooks.getTableCupState(uid);
          if (st === 'none' && ctx.holding === 'none' && !hooks.canServeTable(uid, ctx.holding) && onEditPlaced) {
            onEditPlaced();
            return;
          }
          hooks.onTableInteract(uid, ctx, new THREE.Vector3(x, 0.9, z));
        },
      });
    } else if (onEditPlaced) {
      interactables.push({
        id: uid,
        label: 'Furnitur / Dekor',
        object: mesh,
        getVerb: (holding) => (holding === 'none' ? 'Sentuh' : null),
        interact: () => onEditPlaced(),
      });
    }
  };

  const removePlacedDecor = (uid: string) => {
    const rec = placedRecords.get(uid);
    if (!rec) return;
    group.remove(rec.mesh);
    const cIdx = colliders.indexOf(rec.collider);
    if (cIdx !== -1) colliders.splice(cIdx, 1);
    const iIdx = interactables.findIndex((i) => i.id === uid);
    if (iIdx !== -1) interactables.splice(iIdx, 1);
    tableGroups.delete(uid);
    tableCupMeshes.delete(uid);
    placedRecords.delete(uid);
  };

  let dustTime = 0;

  const update = (dt: number, gameHour: number, isLowQuality: boolean) => {
    // Door spring-damper easing
    const targetDoor = doorOpen || npcDoorAutoCloseTimer > 0 ? 1 : 0;
    if (npcDoorAutoCloseTimer > 0) npcDoorAutoCloseTimer = Math.max(0, npcDoorAutoCloseTimer - dt);
    const springK = 36;
    const damping = 9.5;
    const acc = (targetDoor - doorAngle) * springK - doorVel * damping;
    doorVel += acc * dt;
    doorAngle += doorVel * dt;
    doorPivot.rotation.y = -doorAngle * (Math.PI * 0.56);

    // Oven door spring-damper easing
    const ovenAcc = (ovenDoorTarget - ovenDoorAngle) * 42 - ovenDoorVel * 9.5;
    ovenDoorVel += ovenAcc * dt;
    ovenDoorAngle += ovenDoorVel * dt;
    ovenDoorPivot.rotation.x = ovenDoorAngle * (Math.PI * 0.42);

    // Espresso machine secondary motion (vibration + gauge needle + stream + LED)
    const brewing = hooks.isBrewing();
    const brewP = hooks.getBrewProgress();
    brewStream.visible = brewing;
    brewCremaCup.visible = brewing;
    if (brewing) {
      espressoGroup.position.x = -1.55 + Math.sin(performance.now() * 0.08) * 0.004;
      gaugeNeedle.rotation.z = THREE.MathUtils.lerp(0.9, -1.2, Math.min(1, brewP * 1.25));
      emLedMat.emissive.set(brewP >= 0.42 && brewP <= 0.72 ? '#7A8B6F' : '#C4663F');
      brewCremaCup.scale.y = 0.75 + Math.min(0.45, brewP * 0.5);
    } else {
      espressoGroup.position.x = -1.55;
      gaugeNeedle.rotation.z = THREE.MathUtils.lerp(gaugeNeedle.rotation.z, 0.9, Math.min(1, dt * 5));
      emLedMat.emissive.set('#FFD7A3');
    }

    // Grinder wobble
    if (grinderWobble > 0) {
      grinderWobble = Math.max(0, grinderWobble - dt);
      grinderGroup.rotation.y = Math.sin(grinderWobble * 36) * 0.05;
    } else {
      grinderGroup.rotation.y = 0;
    }

    // Drop spring animation for newly placed store items
    for (let i = placedDropAnims.length - 1; i >= 0; i--) {
      const a = placedDropAnims[i];
      a.progress = Math.min(1, a.progress + dt * 3.4);
      const e = easeOutBack(a.progress);
      a.mesh.position.y = Math.max(0, THREE.MathUtils.lerp(0.45, 0, e));
      const sxz = THREE.MathUtils.lerp(0.86, 1, e);
      const sy = THREE.MathUtils.lerp(1.18, 1, e);
      a.mesh.scale.set(sxz, sy, sxz);
      if (a.progress >= 1) {
        a.mesh.position.y = 0;
        a.mesh.scale.set(1, 1, 1);
        placedDropAnims.splice(i, 1);
      }
    }

    // Cup drop ease-out-back
    for (let i = cupDropAnims.length - 1; i >= 0; i--) {
      const anim = cupDropAnims[i];
      anim.progress = Math.min(1, anim.progress + dt * 4.2);
      const e = easeOutBack(anim.progress);
      anim.mesh.position.y = THREE.MathUtils.lerp(anim.targetY + 0.12, anim.targetY, e);
      const sxz = THREE.MathUtils.lerp(0.88, 1.0, e);
      const sy = THREE.MathUtils.lerp(1.12, 1.0, e);
      anim.mesh.scale.set(sxz, sy, sxz);
      if (anim.progress >= 1) {
        anim.mesh.position.y = anim.targetY;
        anim.mesh.scale.set(1, 1, 1);
        cupDropAnims.splice(i, 1);
      }
    }

    // Dust motes drift
    dustPoints.visible = !isLowQuality;
    if (!isLowQuality) {
      dustTime += dt;
      dustPoints.rotation.y = dustTime * 0.025;
      dustPoints.position.y = Math.sin(dustTime * 0.6) * 0.08;
    }

    // Dynamic lighting: pagi keemasan (8-10), siang netral (11-16), sore jingga (16.5-21)
    if (blackoutActive) {
      warmBarLight.intensity = THREE.MathUtils.lerp(warmBarLight.intensity, 0.45, Math.min(1, dt * 6));
      warmSeatingLight.intensity = THREE.MathUtils.lerp(warmSeatingLight.intensity, 0.35, Math.min(1, dt * 6));
      pendantBulbs.forEach((b) => (b.emissiveIntensity = 0.08));
      sunLight.intensity = Math.min(sunLight.intensity, 0.45);
    } else if (gameHour < 10.5) {
      const tMorning = Math.max(0, (gameHour - 8) / 2.5);
      sunLight.color.set('#FFD4A1').lerp(new THREE.Color('#FFF2DF'), tMorning);
      sunLight.intensity = 1.45 + tMorning * 0.35;
      warmBarLight.intensity = 4.6;
    } else if (gameHour < 16.5) {
      sunLight.color.set('#FFF2DF');
      sunLight.intensity = 1.8;
      warmBarLight.intensity = 3.8;
    } else {
      const tEvening = Math.min(1, (gameHour - 16.5) / 4.0);
      sunLight.color.set('#FFF2DF').lerp(new THREE.Color('#FF9659'), tEvening);
      sunLight.intensity = THREE.MathUtils.lerp(1.75, 0.55, tEvening);
      warmBarLight.intensity = THREE.MathUtils.lerp(4.2, 8.2, tEvening);
      warmSeatingLight.intensity = THREE.MathUtils.lerp(3.2, 6.8, tEvening);
      pendantBulbs.forEach((b) => (b.emissiveIntensity = THREE.MathUtils.lerp(1.6, 2.7, tEvening)));
    }
  };

  return {
    group,
    colliders,
    interactables,
    positions: {
      door: doorWorldPos,
      grinder: grinderWorldPos,
      espresso: espressoWorldPos,
      register: registerWorldPos,
      oven: ovenWorldPos,
      sink: sinkWorldPos,
    },
    update,
    setDoorColliderActive,
    setTableVisualCup,
    pulseDoorOpenForNpc,
    setOvenDoorOpen,
    updateOvenVisuals,
    setBlackout: (active: boolean) => {
      blackoutActive = active;
    },
    addPlacedDecor,
    removePlacedDecor,
  };
}
