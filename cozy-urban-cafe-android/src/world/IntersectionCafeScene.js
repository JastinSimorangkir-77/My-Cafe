import * as THREE from 'three';

/**
 * Membangun kafe sudut kota + perempatan lampu merah 4 arah yang ringan
 * untuk Android kelas menengah (shared geometries/materials, tanpa post-processing berat).
 */
export function buildIntersectionCafeScene(scene, trafficCycle) {
  const root = new THREE.Group();
  const interactables = [];
  const vehicles = [];
  const disposables = [];

  const trackGeo = (g) => {
    disposables.push(g);
    return g;
  };
  const trackMat = (m) => {
    disposables.push(m);
    return m;
  };

  // Suasana senja hangat kota
  scene.background = new THREE.Color('#2E2934');
  scene.fog = new THREE.FogExp2('#352D33', 0.022);

  // Pencahayaan hemat & kontras (warm interior vs cool dusk exterior)
  const hemi = new THREE.HemisphereLight('#FFD8AE', '#3A3A48', 0.72);
  const sun = new THREE.DirectionalLight('#FFB980', 1.35);
  sun.position.set(8, 12, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 36;
  sun.shadow.camera.left = -10;
  sun.shadow.camera.right = 10;
  sun.shadow.camera.top = 10;
  sun.shadow.camera.bottom = -10;
  sun.shadow.bias = -0.0006;

  const warmCafeLight = new THREE.PointLight('#FFCD8C', 6.5, 11, 1.7);
  warmCafeLight.position.set(0, 2.5, -0.5);
  root.add(hemi, sun, warmCafeLight);

  // Shared materials
  const matFloor = trackMat(new THREE.MeshStandardMaterial({ color: '#8C623F', roughness: 0.78 }));
  const matWall = trackMat(new THREE.MeshStandardMaterial({ color: '#F3E9DC', roughness: 0.9 }));
  const matDark = trackMat(new THREE.MeshStandardMaterial({ color: '#2B1D16', roughness: 0.6 }));
  const matTerracotta = trackMat(new THREE.MeshStandardMaterial({ color: '#C4663F', roughness: 0.72 }));
  const matSage = trackMat(new THREE.MeshStandardMaterial({ color: '#7A8B6F', roughness: 0.8 }));
  const matGlass = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#D8E3DF',
      transparent: true,
      opacity: 0.2,
      roughness: 0.1,
      depthWrite: false,
    })
  );
  const matRoad = trackMat(new THREE.MeshStandardMaterial({ color: '#2A2625', roughness: 0.95 }));
  const matSidewalk = trackMat(new THREE.MeshStandardMaterial({ color: '#8C857B', roughness: 0.92 }));
  const matStripe = trackMat(new THREE.MeshBasicMaterial({ color: '#F3E9DC' }));

  // ==================== INTERIOR KAFE ====================
  const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(8.8, 7.6)), matFloor);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  const ceiling = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(8.8, 7.6)), matWall);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 3.4;
  root.add(ceiling);

  const backWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.0, 3.4, 0.2)), matWall);
  backWall.position.set(0, 1.7, -3.9);
  backWall.receiveShadow = true;
  root.add(backWall);

  const leftWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 3.4, 7.8)), matWall);
  leftWall.position.set(-4.5, 1.7, 0);
  root.add(leftWall);

  // Jendela kaca sudut besar menghadap perempatan (+Z dan +X)
  const frontGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(8.8, 2.5)), matGlass);
  frontGlass.position.set(0, 1.85, 3.8);
  root.add(frontGlass);

  const rightGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(7.6, 2.5)), matGlass);
  rightGlass.rotation.y = -Math.PI / 2;
  rightGlass.position.set(4.4, 1.85, 0);
  root.add(rightGlass);

  const frontLow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.8, 0.65, 0.18)), matTerracotta);
  frontLow.position.set(0, 0.325, 3.8);
  root.add(frontLow);

  const rightLow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.65, 7.6)), matTerracotta);
  rightLow.position.set(4.4, 0.325, 0);
  root.add(rightLow);

  // Counter barista
  const counter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 0.94, 0.8)), matDark);
  counter.position.set(-1.1, 0.47, -1.6);
  counter.castShadow = true;
  counter.receiveShadow = true;
  root.add(counter);

  // Mesin Espresso
  const espresso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 0.44, 0.42)), matTerracotta);
  espresso.position.set(-2.0, 1.16, -1.6);
  espresso.castShadow = true;
  espresso.userData = { interactId: 'espresso', label: 'Mesin Espresso' };
  root.add(espresso);
  interactables.push(espresso);

  // Rak Gelas
  const cupRack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 0.14, 0.42)), matWall);
  cupRack.position.set(-0.7, 1.01, -1.55);
  cupRack.userData = { interactId: 'cups', label: 'Rak Gelas' };
  root.add(cupRack);
  interactables.push(cupRack);

  // Meja window-seat menghadap perempatan
  const createWindowTable = (id, label, x, z) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const ped = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 0.72, 8)), matDark);
    ped.position.y = 0.36;
    const top = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.07, 0.9)), matWall);
    top.position.y = 0.74;
    top.castShadow = true;
    top.receiveShadow = true;
    top.userData = { interactId: id, label };
    g.add(ped, top);
    root.add(g);
    interactables.push(top);
  };
  createWindowTable('table-1', 'Meja Jendela 1', -1.8, 2.75);
  createWindowTable('table-2', 'Meja Jendela 2', 1.8, 2.75);

  // ==================== PEREMPATAN KOTA ====================
  const roadCenterX = 11.2;
  const roadCenterZ = 10.2;

  const ewRoad = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(70, 9.0)), matRoad);
  ewRoad.rotation.x = -Math.PI / 2;
  ewRoad.position.set(4, -0.05, roadCenterZ);
  root.add(ewRoad);

  const nsRoad = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(9.0, 70)), matRoad);
  nsRoad.rotation.x = -Math.PI / 2;
  nsRoad.position.set(roadCenterX, -0.049, roadCenterZ);
  root.add(nsRoad);

  const sidewalk = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(70, 70)), matSidewalk);
  sidewalk.rotation.x = -Math.PI / 2;
  sidewalk.position.set(4, -0.08, 12);
  root.add(sidewalk);

  // Zebra cross di depan jendela kafe
  const zebraGeo = trackGeo(new THREE.PlaneGeometry(0.55, 2.2));
  for (let i = -3; i <= 3; i++) {
    const s1 = new THREE.Mesh(zebraGeo, matStripe);
    s1.rotation.x = -Math.PI / 2;
    s1.position.set(roadCenterX - 5.6, -0.04, roadCenterZ + i * 1.15);
    root.add(s1);

    const s2 = s1.clone();
    s2.rotation.z = Math.PI / 2;
    s2.position.set(roadCenterX + i * 1.15, -0.04, roadCenterZ - 5.6);
    root.add(s2);
  }

  // Siluet gedung sekitar perempatan
  const bldgGeo = trackGeo(new THREE.BoxGeometry(8.5, 11, 8.5));
  const bldgMat = trackMat(new THREE.MeshStandardMaterial({ color: '#453B42', roughness: 0.9 }));
  [
    [-11, 20],
    [2, 23],
    [23, 21],
    [23, -1],
  ].forEach(([bx, bz]) => {
    const b = new THREE.Mesh(bldgGeo, bldgMat);
    b.position.set(bx, 5.4, bz);
    root.add(b);
  });

  // Tiang lampu lalu lintas
  const makeLightMat = (c) => trackMat(new THREE.MeshBasicMaterial({ color: c }));
  const ewRedMat = makeLightMat(0xff4b3e);
  const ewYelMat = makeLightMat(0x423819);
  const ewGrnMat = makeLightMat(0x3be07a);
  const nsRedMat = makeLightMat(0xff4b3e);
  const nsYelMat = makeLightMat(0x423819);
  const nsGrnMat = makeLightMat(0x183f28);

  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.14, 8, 8));
  const buildTrafficPole = (x, z, rMat, yMat, gMat) => {
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.11, 3.8, 6)), matDark);
    pole.position.set(x, 1.9, z);
    root.add(pole);
    const box = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 1.15, 0.36)), matDark);
    box.position.set(x, 3.55, z);
    root.add(box);
    [
      [3.88, rMat],
      [3.55, yMat],
      [3.22, gMat],
    ].forEach(([ly, m]) => {
      const bulb = new THREE.Mesh(bulbGeo, m);
      bulb.position.set(x, ly, z - 0.19);
      root.add(bulb);
    });
  };
  buildTrafficPole(roadCenterX - 5.2, roadCenterZ - 5.2, ewRedMat, ewYelMat, ewGrnMat);
  buildTrafficPole(roadCenterX + 5.2, roadCenterZ + 5.2, nsRedMat, nsYelMat, nsGrnMat);

  // Kendaraan ringan terjadwal (tanpa muka)
  const carBodyGeo = trackGeo(new THREE.BoxGeometry(2.6, 0.72, 1.38));
  const carCabGeo = trackGeo(new THREE.BoxGeometry(1.4, 0.52, 1.2));
  const carCabMat = trackMat(new THREE.MeshStandardMaterial({ color: '#2B3A42', roughness: 0.2 }));
  const spawnCar = (color, axis, dir, startCoord) => {
    const g = new THREE.Group();
    const b = new THREE.Mesh(carBodyGeo, trackMat(new THREE.MeshStandardMaterial({ color, roughness: 0.4 })));
    b.position.y = 0.52;
    const c = new THREE.Mesh(carCabGeo, carCabMat);
    c.position.set(-0.1, 1.1, 0);
    g.add(b, c);

    if (axis === 'ew') {
      g.position.set(startCoord, 0, roadCenterZ + (dir === 1 ? 2.1 : -2.1));
      g.rotation.y = dir === 1 ? 0 : Math.PI;
    } else {
      g.position.set(roadCenterX + (dir === 1 ? -2.1 : 2.1), 0, startCoord);
      g.rotation.y = dir === 1 ? -Math.PI / 2 : Math.PI / 2;
    }
    root.add(g);
    vehicles.push({ mesh: g, axis, dir, speed: 6.2 });
  };
  spawnCar('#C4663F', 'ew', 1, -18);
  spawnCar('#7A8B6F', 'ew', -1, 28);
  spawnCar('#E5DDD0', 'ns', 1, -12);

  scene.add(root);

  const update = (dt) => {
    // Sinkron warna lampu lalu lintas
    const cols = trafficCycle.getLightColors();
    ewRedMat.color.setHex(cols.ewRed);
    ewYelMat.color.setHex(cols.ewYellow);
    ewGrnMat.color.setHex(cols.ewGreen);
    nsRedMat.color.setHex(cols.nsRed);
    nsYelMat.color.setHex(cols.nsYellow);
    nsGrnMat.color.setHex(cols.nsGreen);

    // Gerak kendaraan mematuhi lampu merah
    for (const v of vehicles) {
      let stop = false;
      if (v.axis === 'ew') {
        const lineX = v.dir === 1 ? roadCenterX - 7.4 : roadCenterX + 7.4;
        const d = (lineX - v.mesh.position.x) * v.dir;
        if (!trafficCycle.canEastWestGo() && d > 0 && d < 3.5) stop = true;
      } else {
        const lineZ = v.dir === 1 ? roadCenterZ - 7.4 : roadCenterZ + 7.4;
        const d = (lineZ - v.mesh.position.z) * v.dir;
        if (!trafficCycle.canNorthSouthGo() && d > 0 && d < 3.5) stop = true;
      }
      const target = stop ? 0 : 6.2;
      v.speed = THREE.MathUtils.lerp(v.speed, target, Math.min(1, dt * 6));

      if (v.axis === 'ew') {
        v.mesh.position.x += v.dir * v.speed * dt;
        if (v.dir === 1 && v.mesh.position.x > 34) v.mesh.position.x = -26;
        if (v.dir === -1 && v.mesh.position.x < -26) v.mesh.position.x = 34;
      } else {
        v.mesh.position.z += v.dir * v.speed * dt;
        if (v.dir === 1 && v.mesh.position.z > 34) v.mesh.position.z = -16;
        if (v.dir === -1 && v.mesh.position.z < -16) v.mesh.position.z = 34;
      }
    }
  };

  const dispose = () => {
    scene.remove(root);
    disposables.forEach((d) => d.dispose());
  };

  return { interactables, update, dispose };
}
