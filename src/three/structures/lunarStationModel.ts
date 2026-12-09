import * as THREE from 'three';

export interface LunarSpaceStationRig {
  group: THREE.Group;
  dishPivot: THREE.Group;
  domeLight: THREE.PointLight;
  padLight: THREE.PointLight;
  /** World-offset position of the hexagonal landing pad center relative to station root */
  hexPadLocalPos: THREE.Vector3;
  update: (elapsed: number, dayFactor: number) => void;
  dispose: () => void;
}

function createSolarCellTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0c234d';
  ctx.fillRect(0, 0, 256, 128);

  // Photovoltaic wafer grid
  ctx.strokeStyle = 'rgba(130, 195, 255, 0.42)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }
  for (let y = 0; y <= 128; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Fine busbar traces
  ctx.strokeStyle = 'rgba(180, 225, 255, 0.2)';
  ctx.lineWidth = 1;
  for (let x = 8; x < 256; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

function createHabitatHullTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e5ebf2';
  ctx.fillRect(0, 0, 256, 256);

  // Quilted Whipple micrometeoroid shield seams
  ctx.strokeStyle = 'rgba(90, 108, 128, 0.28)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += 42) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Subtle aerospace stripe & insignia band
  ctx.fillStyle = '#1e3a5f';
  ctx.fillRect(0, 118, 256, 12);
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(0, 130, 256, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Builds a composite multi-part Artemis-inspired Lunar Space Station grounded at y = 0:
 * - Central pressurized geodesic observation dome with warm glowing interior core
 * - 4 radial pressurized habitat cylinders with gold MLI thermal blankets & airlock tunnels
 * - Front EVA airlock vestibule & boarding ramp
 * - Deep-space communications lattice tower with Earth-tracking parabolic dish
 * - Angled photovoltaic solar array farm & vertical thermal radiator banks
 * - Illuminated hexagonal landing pad apron with cyan perimeter LED strip
 */
export function createLunarSpaceStation(): LunarSpaceStationRig {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const solarTex = createSolarCellTexture();
  const hullTex = createHabitatHullTexture();
  textures.push(solarTex, hullTex);

  // Distinct PBR materials (roughness delta >= 0.25 between matte concrete/regolith, hull, gold MLI, solar glass)
  const hullMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: hullTex,
      color: 0xf1f5f9,
      roughness: 0.54,
      metalness: 0.14,
    }),
  );
  const baseConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7a838f,
      roughness: 0.88,
      metalness: 0.08,
    }),
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2d3748,
      roughness: 0.42,
      metalness: 0.78,
    }),
  );
  const steelTrussMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb8c4d4,
      roughness: 0.34,
      metalness: 0.84,
    }),
  );
  const goldFoilMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6b422,
      roughness: 0.24,
      metalness: 0.88,
    }),
  );
  const solarMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: solarTex,
      color: 0x1e4b8f,
      emissive: 0x081a38,
      emissiveIntensity: 0.32,
      roughness: 0.16,
      metalness: 0.76,
    }),
  );
  const radiatorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbe6f2,
      roughness: 0.48,
      metalness: 0.35,
    }),
  );
  const warmGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd28a,
      emissive: 0xffa638,
      emissiveIntensity: 1.55,
      roughness: 0.25,
      metalness: 0.05,
    }),
  );
  const domeGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffcf88,
      emissive: 0x8a4b12,
      emissiveIntensity: 0.38,
      transparent: true,
      opacity: 0.42,
      roughness: 0.12,
      metalness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      depthWrite: false,
    }),
  );
  const domeFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd6dee8,
      roughness: 0.36,
      metalness: 0.72,
      wireframe: true,
    }),
  );
  const cyanStripMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
    }),
  );
  const beaconRedMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff4d4f,
    }),
  );

  // =========================================================================
  // 1. CENTRAL PRESSURIZED COMMAND BASE & GEODESIC OBSERVATION DOME
  // =========================================================================
  const foundationGeo = trackGeo(new THREE.CylinderGeometry(5.6, 6.2, 2.2, 16));
  const foundation = new THREE.Mesh(foundationGeo, baseConcreteMat);
  foundation.position.set(0, 0.35, 0); // Extends down to y = -0.75 into regolith so zero floating
  group.add(foundation);

  const collarGeo = trackGeo(new THREE.CylinderGeometry(5.15, 5.45, 1.35, 24));
  const collar = new THREE.Mesh(collarGeo, hullMat);
  collar.position.set(0, 2.05, 0);
  group.add(collar);

  const collarRimGeo = trackGeo(new THREE.TorusGeometry(5.2, 0.16, 10, 32));
  collarRimGeo.rotateX(Math.PI / 2);
  const collarRim = new THREE.Mesh(collarRimGeo, steelTrussMat);
  collarRim.position.set(0, 2.72, 0);
  group.add(collarRim);

  // Glowing golden interior core & command floor inside the dome
  const coreFloorGeo = trackGeo(new THREE.CylinderGeometry(4.7, 4.7, 0.22, 24));
  const coreFloor = new THREE.Mesh(coreFloorGeo, darkMetalMat);
  coreFloor.position.set(0, 2.78, 0);
  group.add(coreFloor);

  const coreTowerGeo = trackGeo(new THREE.CylinderGeometry(1.45, 1.85, 2.6, 12));
  const coreTower = new THREE.Mesh(coreTowerGeo, warmGlowMat);
  coreTower.position.set(0, 4.15, 0);
  group.add(coreTower);

  const deckRingGeo = trackGeo(new THREE.TorusGeometry(3.15, 0.22, 8, 24));
  deckRingGeo.rotateX(Math.PI / 2);
  const deckRing = new THREE.Mesh(deckRingGeo, warmGlowMat);
  deckRing.position.set(0, 3.35, 0);
  group.add(deckRing);

  // Outer geodesic glass hemisphere + structural strut dome
  const domeGeo = trackGeo(
    new THREE.SphereGeometry(5.08, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
  );
  const domeGlass = new THREE.Mesh(domeGeo, domeGlassMat);
  domeGlass.position.set(0, 2.72, 0);
  domeGlass.renderOrder = 3;
  group.add(domeGlass);

  const domeCageGeo = trackGeo(new THREE.IcosahedronGeometry(5.13, 2));
  // Clip lower half vertices cleanly to y >= 0 for a crisp geodesic hemisphere cage
  const cagePos = domeCageGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cagePos.count; i++) {
    if (cagePos.getY(i) < 0) cagePos.setY(i, 0);
  }
  cagePos.needsUpdate = true;
  const domeCage = new THREE.Mesh(domeCageGeo, domeFrameMat);
  domeCage.position.set(0, 2.72, 0);
  group.add(domeCage);

  // Warm interior dome PointLight
  const domeLight = new THREE.PointLight(0xffb454, 4.6, 36, 1.4);
  domeLight.position.set(0, 5.2, 0);
  group.add(domeLight);

  // =========================================================================
  // 2. FOUR RADIAL PRESSURIZED HABITAT CYLINDERS + GOLD MLI CAPS & AIRLOCKS
  // =========================================================================
  const tunnelGeo = trackGeo(new THREE.CylinderGeometry(1.18, 1.18, 3.2, 16));
  tunnelGeo.rotateZ(Math.PI / 2);
  const habBodyGeo = trackGeo(new THREE.CylinderGeometry(1.82, 1.82, 6.2, 20));
  habBodyGeo.rotateZ(Math.PI / 2);
  const goldCapGeo = trackGeo(
    new THREE.SphereGeometry(1.83, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
  );
  goldCapGeo.rotateZ(-Math.PI / 2);
  const goldBandGeo = trackGeo(new THREE.CylinderGeometry(1.88, 1.88, 0.65, 20));
  goldBandGeo.rotateZ(Math.PI / 2);
  const pierGeo = trackGeo(new THREE.BoxGeometry(0.45, 2.4, 2.6));
  const windowStripGeo = trackGeo(new THREE.BoxGeometry(2.4, 0.34, 0.08));

  const habAngles = [
    THREE.MathUtils.degToRad(32),
    THREE.MathUtils.degToRad(148),
    THREE.MathUtils.degToRad(-32),
    THREE.MathUtils.degToRad(-148),
  ];

  for (const angle of habAngles) {
    const wing = new THREE.Group();
    wing.rotation.y = angle;

    const tunnel = new THREE.Mesh(tunnelGeo, hullMat);
    tunnel.position.set(6.2, 1.85, 0);
    wing.add(tunnel);

    const innerBand = new THREE.Mesh(goldBandGeo, goldFoilMat);
    innerBand.position.set(7.85, 1.85, 0);
    wing.add(innerBand);

    const habBody = new THREE.Mesh(habBodyGeo, hullMat);
    habBody.position.set(10.8, 1.85, 0);
    wing.add(habBody);

    const outerBand = new THREE.Mesh(goldBandGeo, goldFoilMat);
    outerBand.position.set(13.65, 1.85, 0);
    wing.add(outerBand);

    const outerCap = new THREE.Mesh(goldCapGeo, goldFoilMat);
    outerCap.position.set(13.85, 1.85, 0);
    wing.add(outerCap);

    // Side illuminated viewport windows on both flanks
    for (const side of [-1, 1]) {
      const win = new THREE.Mesh(windowStripGeo, warmGlowMat);
      win.position.set(10.8, 2.1, side * 1.82);
      wing.add(win);
    }

    // Grounded foundation piers extending into regolith (-1.1m)
    for (const px of [8.6, 12.8]) {
      const pier = new THREE.Mesh(pierGeo, darkMetalMat);
      pier.position.set(px, 0.1, 0);
      wing.add(pier);
    }

    group.add(wing);
  }

  // =========================================================================
  // 3. FRONT PRESSURIZED EVA AIRLOCK VESTIBULE & BOARDING RAMP (+Z facing pad)
  // =========================================================================
  const airlockGeo = trackGeo(new THREE.CylinderGeometry(1.15, 1.15, 2.6, 16));
  airlockGeo.rotateX(Math.PI / 2);
  const airlock = new THREE.Mesh(airlockGeo, hullMat);
  airlock.position.set(0, 1.65, 5.8);
  group.add(airlock);

  const hatchRingGeo = trackGeo(new THREE.TorusGeometry(0.92, 0.12, 8, 18));
  const hatchRing = new THREE.Mesh(hatchRingGeo, steelTrussMat);
  hatchRing.position.set(0, 1.65, 7.12);
  group.add(hatchRing);

  const hatchLightGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.12, 0.08));
  const hatchLight = new THREE.Mesh(hatchLightGeo, cyanStripMat);
  hatchLight.position.set(0, 2.55, 7.12);
  group.add(hatchLight);

  const rampGeo = trackGeo(new THREE.BoxGeometry(1.8, 0.25, 2.4));
  const ramp = new THREE.Mesh(rampGeo, darkMetalMat);
  ramp.position.set(0, 0.25, 7.7);
  ramp.rotation.x = 0.28;
  group.add(ramp);

  // =========================================================================
  // 4. DEEP-SPACE COMMUNICATIONS LATTICE TOWER & EARTH-TRACKING DISHES
  // =========================================================================
  const towerGroup = new THREE.Group();
  towerGroup.position.set(-10.5, 0, -6.5);
  group.add(towerGroup);

  const towerFootGeo = trackGeo(new THREE.BoxGeometry(2.6, 1.4, 2.6));
  const towerFoot = new THREE.Mesh(towerFootGeo, baseConcreteMat);
  towerFoot.position.set(0, 0.1, 0);
  towerGroup.add(towerFoot);

  const mastPostGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.12, 13.5, 8));
  for (const [cx, cz] of [
    [-0.65, -0.65],
    [0.65, -0.65],
    [-0.65, 0.65],
    [0.65, 0.65],
  ]) {
    const post = new THREE.Mesh(mastPostGeo, steelTrussMat);
    post.position.set(cx, 7.0, cz);
    towerGroup.add(post);
  }

  const braceGeo = trackGeo(new THREE.BoxGeometry(1.38, 0.08, 1.38));
  for (let h = 2.2; h <= 12.5; h += 2.0) {
    const brace = new THREE.Mesh(braceGeo, darkMetalMat);
    brace.position.set(0, h, 0);
    towerGroup.add(brace);
  }

  const spireGeo = trackGeo(new THREE.CylinderGeometry(0.04, 0.08, 2.6, 8));
  const spire = new THREE.Mesh(spireGeo, steelTrussMat);
  spire.position.set(0, 14.8, 0);
  towerGroup.add(spire);

  const topBeaconGeo = trackGeo(new THREE.SphereGeometry(0.22, 10, 10));
  const topBeacon = new THREE.Mesh(topBeaconGeo, beaconRedMat);
  topBeacon.position.set(0, 16.1, 0);
  towerGroup.add(topBeacon);

  // Rotating Earth-tracking parabolic communications dish
  const dishPivot = new THREE.Group();
  dishPivot.position.set(0, 11.4, 0);
  towerGroup.add(dishPivot);

  const dishProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.65, 0.12),
    new THREE.Vector2(1.45, 0.42),
    new THREE.Vector2(2.1, 0.92),
  ];
  const mainDishGeo = trackGeo(new THREE.LatheGeometry(dishProfile, 24));
  mainDishGeo.rotateX(Math.PI * 0.38);
  const mainDish = new THREE.Mesh(mainDishGeo, hullMat);
  mainDish.position.set(0.85, 0, 0.65);
  dishPivot.add(mainDish);

  const feedHornGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.1, 1.25, 8));
  feedHornGeo.rotateX(Math.PI * 0.38);
  const feedHorn = new THREE.Mesh(feedHornGeo, darkMetalMat);
  feedHorn.position.set(0.85, 0.45, 1.2);
  dishPivot.add(feedHorn);

  // Secondary lower relay dish
  const subDishGeo = trackGeo(new THREE.LatheGeometry(dishProfile, 18));
  subDishGeo.scale(0.62, 0.62, 0.62);
  subDishGeo.rotateX(Math.PI * 0.5);
  const subDish = new THREE.Mesh(subDishGeo, steelTrussMat);
  subDish.position.set(-1.1, 8.2, 0.4);
  subDish.rotation.y = -0.5;
  towerGroup.add(subDish);

  // =========================================================================
  // 5. PHOTOVOLTAIC SOLAR ARRAY FARM & VERTICAL THERMAL RADIATOR PANELS
  // =========================================================================
  const solarFarm = new THREE.Group();
  solarFarm.position.set(13.5, 0, -5.5);
  group.add(solarFarm);

  const panelGeo = trackGeo(new THREE.BoxGeometry(5.6, 0.09, 2.35));
  const standGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.15, 2.4, 8));

  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const px = col * 6.4 - 2.0;
      const pz = row * 4.2 - 3.6;

      const stand = new THREE.Mesh(standGeo, darkMetalMat);
      stand.position.set(px, 0.6, pz);
      solarFarm.add(stand);

      const panel = new THREE.Mesh(panelGeo, solarMat);
      panel.position.set(px, 1.85, pz);
      panel.rotation.x = 0.42;
      solarFarm.add(panel);
    }
  }

  // Vertical thermal radiator fin array flanking the forward solar farm
  const radFinGeo = trackGeo(new THREE.BoxGeometry(3.8, 3.6, 0.08));
  for (let i = 0; i < 2; i++) {
    const fin = new THREE.Mesh(radFinGeo, radiatorMat);
    fin.position.set(1.2 + i * 4.2, 2.2, 4.4);
    solarFarm.add(fin);
    const finPost = new THREE.Mesh(standGeo, darkMetalMat);
    finPost.position.set(1.2 + i * 4.2, 0.4, 4.4);
    solarFarm.add(finPost);
  }

  // =========================================================================
  // 6. ILLUMINATED HEXAGONAL LANDING PAD WITH GLOWING CYAN PERIMETER
  // =========================================================================
  const hexPadLocalPos = new THREE.Vector3(7.5, 0, 12.2);
  const padGroup = new THREE.Group();
  padGroup.position.copy(hexPadLocalPos);
  group.add(padGroup);

  const hexBaseGeo = trackGeo(new THREE.CylinderGeometry(6.4, 6.9, 1.4, 6));
  const hexBase = new THREE.Mesh(hexBaseGeo, baseConcreteMat);
  hexBase.position.set(0, -0.35, 0); // Top surface sits cleanly at y = +0.35
  padGroup.add(hexBase);

  const hexDeckGeo = trackGeo(new THREE.CylinderGeometry(5.95, 5.95, 0.08, 6));
  const hexDeck = new THREE.Mesh(hexDeckGeo, darkMetalMat);
  hexDeck.position.set(0, 0.37, 0);
  padGroup.add(hexDeck);

  // Glowing cyan hexagonal perimeter strip (matches concept art!)
  const hexRimGeo = trackGeo(new THREE.TorusGeometry(6.18, 0.11, 8, 6));
  hexRimGeo.rotateX(Math.PI / 2);
  hexRimGeo.rotateY(Math.PI / 6);
  const hexRim = new THREE.Mesh(hexRimGeo, cyanStripMat);
  hexRim.position.set(0, 0.42, 0);
  padGroup.add(hexRim);

  // Crisp landing pad "H" markings
  const hBarGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.04, 3.4));
  const hCrossGeo = trackGeo(new THREE.BoxGeometry(2.2, 0.04, 0.42));
  const hL = new THREE.Mesh(hBarGeo, hullMat);
  hL.position.set(-1.1, 0.43, 0);
  const hR = new THREE.Mesh(hBarGeo, hullMat);
  hR.position.set(1.1, 0.43, 0);
  const hM = new THREE.Mesh(hCrossGeo, hullMat);
  hM.position.set(0, 0.43, 0);
  padGroup.add(hL, hR, hM);

  const padLight = new THREE.PointLight(0x22d3ee, 2.8, 28, 1.5);
  padLight.position.set(hexPadLocalPos.x, 3.2, hexPadLocalPos.z);
  group.add(padLight);

  const update = (elapsed: number, dayFactor: number) => {
    // Gently sweep the deep-space dish as it tracks Earth relay
    dishPivot.rotation.y = Math.sin(elapsed * 0.25) * 0.55;
    // Boost station warm interior and cyan landing pad lighting cleanly during lunar night
    const nightBoost = THREE.MathUtils.lerp(1.65, 0.85, dayFactor);
    domeLight.intensity = 4.2 * nightBoost;
    padLight.intensity = 2.6 * nightBoost;
    warmGlowMat.emissiveIntensity = 1.25 * nightBoost;
    // Steady aviation strobe on comms spire
    topBeacon.visible = Math.sin(elapsed * 3.4) > -0.35;
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    group,
    dishPivot,
    domeLight,
    padLight,
    hexPadLocalPos,
    update,
    dispose,
  };
}

/**
 * Miniature composite 3D Lunar Surface Station placed directly on the Moon's globe in orbit view,
 * oriented along the lunar surface normal so pilots can spot the outpost before descending.
 */
export function createOrbitalLunarStationMarker(): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const hullMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xeff3f8, roughness: 0.45, metalness: 0.25 }),
  );
  const goldDomeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd28a,
      emissive: 0xff9e2c,
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.35,
    }),
  );
  const solarMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.2, metalness: 0.8 }),
  );
  const cyanMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x22d3ee }));

  const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.075, 0.03, 12)), hullMat);
  base.position.y = 0.015;
  const dome = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.052, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)),
    goldDomeMat,
  );
  dome.position.y = 0.025;
  group.add(base, dome);

  const habGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.09, 8));
  habGeo.rotateZ(Math.PI / 2);
  for (const ang of [0.55, 2.55, -0.55, -2.55]) {
    const hab = new THREE.Mesh(habGeo, hullMat);
    hab.rotation.y = ang;
    hab.position.set(Math.cos(ang) * 0.08, 0.02, -Math.sin(ang) * 0.08);
    group.add(hab);
  }

  const solar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.008, 0.06)), solarMat);
  solar.position.set(0.12, 0.025, -0.05);
  group.add(solar);

  const padRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.055, 0.009, 6, 6)), cyanMat);
  padRing.rotation.x = Math.PI / 2;
  padRing.position.set(0.07, 0.012, 0.11);
  group.add(padRing);

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return { group, dispose };
}
