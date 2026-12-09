import * as THREE from 'three';

export type LunarBaseModuleType =
  | 'habitat-dome'
  | 'habitat-wing'
  | 'solar-array'
  | 'landing-pad'
  | 'comms-tower';

export interface LunarBaseMarker {
  id: string;
  label: string;
  type: LunarBaseModuleType;
  x: number;
  z: number;
  rotationY?: number;
  scale?: number;
  isPrimaryPad?: boolean;
}

export interface CircleCollider {
  kind: 'circle';
  id: string;
  x: number;
  z: number;
  radius: number;
}

export interface ObbCollider {
  kind: 'obb';
  id: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  rotationY: number;
}

export type LunarBaseCollider = CircleCollider | ObbCollider;

export interface WalkablePadZone {
  id: string;
  label: string;
  x: number;
  z: number;
  radius: number;
  surfaceY: number;
  isPrimaryPad: boolean;
}

export interface ModularLunarBaseRig {
  group: THREE.Group;
  markers: LunarBaseMarker[];
  colliders: LunarBaseCollider[];
  walkablePads: WalkablePadZone[];
  /** Exact world position of the primary designated hexagonal landing pad deck center */
  primaryPadWorldPos: THREE.Vector3;
  primaryPadId: string;
  baseCenterPos: THREE.Vector3;
  airlockWorldPos: THREE.Vector3;
  /** Smooth tangential horizontal collision resolver for EVA astronaut & 6-wheel rover */
  resolveHorizontalCollision: (
    x: number,
    z: number,
    actorRadius: number,
  ) => { x: number; z: number; collided: boolean };
  /** Returns elevated landing pad deck height when standing/driving on a pad apron */
  getSurfaceElevationAt: (x: number, z: number, terrainY: number) => number;
  update: (elapsed: number, dayFactor: number, sunDir: THREE.Vector3) => void;
  dispose: () => void;
}

/**
 * Predefined lunar surface coordinate markers for Artemis Lunar Base Alpha.
 * Arranged around a leveled highland plateau with open walkable/drivable avenues
 * between the illuminated primary hexagonal landing pad, habitat domes, and solar arrays.
 */
export const ARTEMIS_LUNAR_BASE_MARKERS: LunarBaseMarker[] = [
  {
    id: 'pad-alpha',
    label: 'Primary Hex Landing Pad Alpha',
    type: 'landing-pad',
    x: 0,
    z: -16,
    rotationY: 0,
    scale: 1.18,
    isPrimaryPad: true,
  },
  {
    id: 'pad-beta',
    label: 'Cargo Landing Pad Beta',
    type: 'landing-pad',
    x: 24,
    z: -14,
    rotationY: Math.PI / 6,
    scale: 0.94,
    isPrimaryPad: false,
  },
  {
    id: 'dome-command',
    label: 'Command Geodesic Habitat Dome',
    type: 'habitat-dome',
    x: 12,
    z: -36,
    rotationY: -0.22,
    scale: 1.05,
  },
  {
    id: 'dome-bio',
    label: 'Hydroponics Pressurized Dome',
    type: 'habitat-dome',
    x: 30,
    z: -38,
    rotationY: -0.58,
    scale: 0.86,
  },
  {
    id: 'wing-lab',
    label: 'Pressurized Science Lab Wing',
    type: 'habitat-wing',
    x: -4,
    z: -38,
    rotationY: 0.25,
    scale: 1.0,
  },
  {
    id: 'wing-isru',
    label: 'ISRU Regolith Processing Wing',
    type: 'habitat-wing',
    x: 21,
    z: -48,
    rotationY: Math.PI * 0.5,
    scale: 0.96,
  },
  {
    id: 'solar-east',
    label: 'Photovoltaic Solar Array Bank East',
    type: 'solar-array',
    x: 42,
    z: -28,
    rotationY: -0.25,
    scale: 1.0,
  },
  {
    id: 'solar-north',
    label: 'Photovoltaic Solar Array Bank North',
    type: 'solar-array',
    x: 8,
    z: -54,
    rotationY: 0.12,
    scale: 1.0,
  },
  {
    id: 'comms-deep-space',
    label: 'Earth-Relay Deep Space Comms Tower',
    type: 'comms-tower',
    x: -14,
    z: -30,
    rotationY: 0.4,
    scale: 1.0,
  },
];

/**
 * Computes a smooth [0..1] terrain flattening multiplier across all lunar base coordinate
 * markers so every habitat dome, solar array bank, and landing pad sits cleanly on a
 * graded sintered-regolith plateau without floating or clipping into crater rims.
 */
export function getLunarBasePlateauFactor(
  x: number,
  z: number,
  markers: LunarBaseMarker[] = ARTEMIS_LUNAR_BASE_MARKERS,
): number {
  let factor = 1.0;
  for (const m of markers) {
    const s = m.scale ?? 1.0;
    const innerR =
      m.type === 'landing-pad'
        ? 9.5 * s
        : m.type === 'habitat-dome'
          ? 8.5 * s
          : m.type === 'solar-array'
            ? 8.2 * s
            : 6.5 * s;
    const outerR = innerR + 12.5;
    const d = Math.hypot(x - m.x, z - m.z);
    if (d < outerR) {
      const f = THREE.MathUtils.smoothstep(d, innerR, outerR);
      if (f < factor) factor = f;
    }
  }
  return factor;
}

interface SharedBasePalette {
  hullMat: THREE.MeshStandardMaterial;
  concreteMat: THREE.MeshStandardMaterial;
  darkMetalMat: THREE.MeshStandardMaterial;
  trussMat: THREE.MeshStandardMaterial;
  goldFoilMat: THREE.MeshStandardMaterial;
  solarMat: THREE.MeshStandardMaterial;
  radiatorMat: THREE.MeshStandardMaterial;
  warmGlowMat: THREE.MeshStandardMaterial;
  domeGlassMat: THREE.MeshPhysicalMaterial;
  domeFrameMat: THREE.MeshStandardMaterial;
  cyanBeaconMat: THREE.MeshBasicMaterial;
  amberBeaconMat: THREE.MeshBasicMaterial;
  redBeaconMat: THREE.MeshBasicMaterial;
  dispose: () => void;
}

function createSolarWaferTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0b224a';
  ctx.fillRect(0, 0, 256, 128);

  ctx.strokeStyle = 'rgba(132, 198, 255, 0.44)';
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

  ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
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

function createHabitatPanelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e7edf4';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(84, 102, 124, 0.28)';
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

  ctx.fillStyle = '#1b3559';
  ctx.fillRect(0, 118, 256, 12);
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(0, 130, 256, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createSharedBasePalette(): SharedBasePalette {
  const solarTex = createSolarWaferTexture();
  const hullTex = createHabitatPanelTexture();

  const hullMat = new THREE.MeshStandardMaterial({
    map: hullTex,
    color: 0xf1f5f9,
    roughness: 0.54,
    metalness: 0.14,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x767f8c,
    roughness: 0.9,
    metalness: 0.06,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x2b3545,
    roughness: 0.42,
    metalness: 0.78,
  });
  const trussMat = new THREE.MeshStandardMaterial({
    color: 0xbcc8d8,
    roughness: 0.34,
    metalness: 0.84,
  });
  const goldFoilMat = new THREE.MeshStandardMaterial({
    color: 0xe6b422,
    roughness: 0.24,
    metalness: 0.88,
  });
  const solarMat = new THREE.MeshStandardMaterial({
    map: solarTex,
    color: 0x1e4b8f,
    emissive: 0x081a38,
    emissiveIntensity: 0.3,
    roughness: 0.16,
    metalness: 0.76,
  });
  const radiatorMat = new THREE.MeshStandardMaterial({
    color: 0xdce7f2,
    roughness: 0.48,
    metalness: 0.34,
  });
  const warmGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffd28a,
    emissive: 0xffa638,
    emissiveIntensity: 1.45,
    roughness: 0.25,
    metalness: 0.05,
  });
  const domeGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffd596,
    emissive: 0x8a4b12,
    emissiveIntensity: 0.36,
    transparent: true,
    opacity: 0.42,
    roughness: 0.12,
    metalness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    depthWrite: false,
  });
  const domeFrameMat = new THREE.MeshStandardMaterial({
    color: 0xd6dee8,
    roughness: 0.36,
    metalness: 0.72,
    wireframe: true,
  });
  const cyanBeaconMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const amberBeaconMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const redBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff4d4f });

  const allMats: THREE.Material[] = [
    hullMat,
    concreteMat,
    darkMetalMat,
    trussMat,
    goldFoilMat,
    solarMat,
    radiatorMat,
    warmGlowMat,
    domeGlassMat,
    domeFrameMat,
    cyanBeaconMat,
    amberBeaconMat,
    redBeaconMat,
  ];

  return {
    hullMat,
    concreteMat,
    darkMetalMat,
    trussMat,
    goldFoilMat,
    solarMat,
    radiatorMat,
    warmGlowMat,
    domeGlassMat,
    domeFrameMat,
    cyanBeaconMat,
    amberBeaconMat,
    redBeaconMat,
    dispose() {
      allMats.forEach((m) => m.dispose());
      solarTex.dispose();
      hullTex.dispose();
    },
  };
}

function enableShadows(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
    }
  });
}

function buildHabitatDomeModule(
  palette: SharedBasePalette,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): { group: THREE.Group; light: THREE.PointLight } {
  const group = new THREE.Group();

  // Deep grounded sintered-regolith plinth (extends down to y = -1.4m so zero floating on slopes)
  const plinth = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(5.5, 6.2, 2.7, 16)),
    palette.concreteMat,
  );
  plinth.position.y = -0.05;
  group.add(plinth);

  const collar = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(5.1, 5.4, 1.35, 24)),
    palette.hullMat,
  );
  collar.position.y = 1.95;
  group.add(collar);

  const rimGeo = trackGeo(new THREE.TorusGeometry(5.16, 0.16, 10, 32));
  rimGeo.rotateX(Math.PI / 2);
  const collarRim = new THREE.Mesh(rimGeo, palette.trussMat);
  collarRim.position.y = 2.62;
  group.add(collarRim);

  // Illuminated interior command deck
  const deck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(4.65, 4.65, 0.22, 24)),
    palette.darkMetalMat,
  );
  deck.position.y = 2.68;
  group.add(deck);

  const coreTower = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.4, 1.8, 2.55, 12)),
    palette.warmGlowMat,
  );
  coreTower.position.y = 4.05;
  group.add(coreTower);

  const ringGeo = trackGeo(new THREE.TorusGeometry(3.1, 0.2, 8, 24));
  ringGeo.rotateX(Math.PI / 2);
  const deckRing = new THREE.Mesh(ringGeo, palette.warmGlowMat);
  deckRing.position.y = 3.25;
  group.add(deckRing);

  // Structural geodesic rib cage (casts shadows!) + translucent glass dome
  const cageGeo = trackGeo(new THREE.IcosahedronGeometry(5.08, 2));
  const cagePos = cageGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cagePos.count; i++) {
    if (cagePos.getY(i) < 0) cagePos.setY(i, 0);
  }
  cagePos.needsUpdate = true;
  const domeCage = new THREE.Mesh(cageGeo, palette.domeFrameMat);
  domeCage.position.y = 2.62;
  group.add(domeCage);

  const domeGlass = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(5.02, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5)),
    palette.domeGlassMat,
  );
  domeGlass.position.y = 2.62;
  domeGlass.renderOrder = 3;
  group.add(domeGlass);

  // Pressurized EVA Airlock Vestibule & boarding ramp on +Z side
  const airlockGeo = trackGeo(new THREE.CylinderGeometry(1.15, 1.15, 2.5, 16));
  airlockGeo.rotateX(Math.PI / 2);
  const airlock = new THREE.Mesh(airlockGeo, palette.hullMat);
  airlock.position.set(0, 1.55, 5.7);
  group.add(airlock);

  const hatchRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.92, 0.12, 8, 18)),
    palette.trussMat,
  );
  hatchRing.position.set(0, 1.55, 6.98);
  group.add(hatchRing);

  const hatchStrip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.66, 0.12, 0.08)),
    palette.cyanBeaconMat,
  );
  hatchStrip.position.set(0, 2.45, 6.98);
  group.add(hatchStrip);

  const ramp = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.85, 0.24, 2.3)),
    palette.darkMetalMat,
  );
  ramp.position.set(0, 0.22, 7.6);
  ramp.rotation.x = 0.26;
  group.add(ramp);

  enableShadows(group, true, true);
  domeGlass.castShadow = false;
  hatchStrip.castShadow = false;

  const light = new THREE.PointLight(0xffb454, 4.2, 34, 1.4);
  light.position.set(0, 5.1, 0);
  group.add(light);

  return { group, light };
}

function buildHabitatWingModule(
  palette: SharedBasePalette,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): THREE.Group {
  const group = new THREE.Group();

  const bodyGeo = trackGeo(new THREE.CylinderGeometry(1.85, 1.85, 8.8, 20));
  bodyGeo.rotateZ(Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, palette.hullMat);
  body.position.y = 2.05;
  group.add(body);

  const capGeo = trackGeo(
    new THREE.SphereGeometry(1.86, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
  );
  const capEast = new THREE.Mesh(capGeo, palette.goldFoilMat);
  capEast.rotation.z = -Math.PI / 2;
  capEast.position.set(4.4, 2.05, 0);
  const capWest = new THREE.Mesh(capGeo, palette.goldFoilMat);
  capWest.rotation.z = Math.PI / 2;
  capWest.position.set(-4.4, 2.05, 0);
  group.add(capEast, capWest);

  const bandGeo = trackGeo(new THREE.CylinderGeometry(1.92, 1.92, 0.62, 20));
  bandGeo.rotateZ(Math.PI / 2);
  for (const bx of [-3.6, 0, 3.6]) {
    const band = new THREE.Mesh(bandGeo, palette.goldFoilMat);
    band.position.set(bx, 2.05, 0);
    group.add(band);
  }

  // Warm illuminated side viewport strips
  const winGeo = trackGeo(new THREE.BoxGeometry(2.6, 0.34, 0.08));
  for (const side of [-1, 1]) {
    for (const wx of [-1.9, 1.9]) {
      const win = new THREE.Mesh(winGeo, palette.warmGlowMat);
      win.position.set(wx, 2.25, side * 1.85);
      group.add(win);
    }
  }

  // Deep foundation piers anchored into regolith (-1.35m)
  const pierGeo = trackGeo(new THREE.BoxGeometry(0.62, 2.8, 2.75));
  for (const px of [-3.2, 0, 3.2]) {
    const pier = new THREE.Mesh(pierGeo, palette.concreteMat);
    pier.position.set(px, 0.05, 0);
    group.add(pier);
  }

  enableShadows(group, true, true);
  return group;
}

function buildSolarArrayModule(
  palette: SharedBasePalette,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): { group: THREE.Group; panelPivots: THREE.Object3D[] } {
  const group = new THREE.Group();
  const panelPivots: THREE.Object3D[] = [];

  const plinthGeo = trackGeo(new THREE.BoxGeometry(1.1, 1.4, 1.1));
  const mastGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.16, 2.6, 8));
  const panelGeo = trackGeo(new THREE.BoxGeometry(5.6, 0.1, 2.45));
  const frameGeo = trackGeo(new THREE.BoxGeometry(5.76, 0.08, 2.6));

  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 2; col++) {
      const px = (col - 0.5) * 6.5;
      const pz = (row - 0.5) * 4.6;

      const plinth = new THREE.Mesh(plinthGeo, palette.concreteMat);
      plinth.position.set(px, -0.3, pz);
      group.add(plinth);

      const mast = new THREE.Mesh(mastGeo, palette.darkMetalMat);
      mast.position.set(px, 1.1, pz);
      group.add(mast);

      const pivot = new THREE.Group();
      pivot.position.set(px, 2.4, pz);
      const frame = new THREE.Mesh(frameGeo, palette.trussMat);
      const panel = new THREE.Mesh(panelGeo, palette.solarMat);
      panel.position.y = 0.04;
      pivot.add(frame, panel);
      pivot.rotation.x = 0.36;
      group.add(pivot);
      panelPivots.push(pivot);
    }
  }

  // Vertical thermal radiator bank at the edge of the array
  const radGeo = trackGeo(new THREE.BoxGeometry(3.4, 3.3, 0.09));
  const rad = new THREE.Mesh(radGeo, palette.radiatorMat);
  rad.position.set(0, 2.1, 4.4);
  const radPost = new THREE.Mesh(mastGeo, palette.darkMetalMat);
  radPost.position.set(0, 0.5, 4.4);
  group.add(rad, radPost);

  enableShadows(group, true, true);
  return { group, panelPivots };
}

function buildCommsTowerModule(
  palette: SharedBasePalette,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): { group: THREE.Group; dishPivot: THREE.Group; topBeacon: THREE.Mesh } {
  const group = new THREE.Group();

  const foot = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.8, 2.2, 2.8)),
    palette.concreteMat,
  );
  foot.position.y = -0.35;
  group.add(foot);

  const postGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.13, 13.8, 8));
  for (const [cx, cz] of [
    [-0.68, -0.68],
    [0.68, -0.68],
    [-0.68, 0.68],
    [0.68, 0.68],
  ]) {
    const post = new THREE.Mesh(postGeo, palette.trussMat);
    post.position.set(cx, 7.1, cz);
    group.add(post);
  }

  const braceGeo = trackGeo(new THREE.BoxGeometry(1.44, 0.09, 1.44));
  for (let h = 2.0; h <= 12.6; h += 2.1) {
    const brace = new THREE.Mesh(braceGeo, palette.darkMetalMat);
    brace.position.y = h;
    group.add(brace);
  }

  const spire = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.04, 0.08, 2.8, 8)),
    palette.trussMat,
  );
  spire.position.y = 15.1;
  group.add(spire);

  const topBeacon = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.24, 10, 10)),
    palette.redBeaconMat,
  );
  topBeacon.position.y = 16.5;
  group.add(topBeacon);

  const dishPivot = new THREE.Group();
  dishPivot.position.set(0, 11.6, 0);
  group.add(dishPivot);

  const dishProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.7, 0.13),
    new THREE.Vector2(1.5, 0.44),
    new THREE.Vector2(2.2, 0.96),
  ];
  const dishGeo = trackGeo(new THREE.LatheGeometry(dishProfile, 24));
  dishGeo.rotateX(Math.PI * 0.38);
  const mainDish = new THREE.Mesh(dishGeo, palette.hullMat);
  mainDish.position.set(0.85, 0, 0.65);
  dishPivot.add(mainDish);

  const feedGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.1, 1.25, 8));
  feedGeo.rotateX(Math.PI * 0.38);
  const feedHorn = new THREE.Mesh(feedGeo, palette.darkMetalMat);
  feedHorn.position.set(0.85, 0.45, 1.2);
  dishPivot.add(feedHorn);

  enableShadows(group, true, true);
  topBeacon.castShadow = false;
  return { group, dishPivot, topBeacon };
}

function buildLandingPadModule(
  palette: SharedBasePalette,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  isPrimaryPad: boolean,
): { group: THREE.Group; light: THREE.PointLight; deckLocalY: number } {
  const group = new THREE.Group();
  const deckLocalY = 0.42;

  // Sintered regolith hex foundation extending deep (-1.2m) into ground
  const base = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(6.8, 7.6, 1.6, 6)),
    palette.concreteMat,
  );
  base.position.y = -0.42;
  group.add(base);

  const deck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(6.35, 6.45, 0.1, 6)),
    palette.darkMetalMat,
  );
  deck.position.y = deckLocalY - 0.05;
  group.add(deck);

  // Perimeter illuminated hexagonal beacon ring
  const rimGeo = trackGeo(new THREE.TorusGeometry(6.52, 0.11, 8, 6));
  rimGeo.rotateX(Math.PI / 2);
  rimGeo.rotateY(Math.PI / 6);
  const rim = new THREE.Mesh(
    rimGeo,
    isPrimaryPad ? palette.cyanBeaconMat : palette.amberBeaconMat,
  );
  rim.position.y = deckLocalY + 0.03;
  group.add(rim);

  // Corner approach light bollards around the hex apron
  const bollardGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 0.52, 8));
  const lampGeo = trackGeo(new THREE.SphereGeometry(0.16, 8, 8));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const bx = Math.cos(a) * 6.55;
    const bz = Math.sin(a) * 6.55;
    const bollard = new THREE.Mesh(bollardGeo, palette.trussMat);
    bollard.position.set(bx, deckLocalY + 0.24, bz);
    const lamp = new THREE.Mesh(
      lampGeo,
      isPrimaryPad ? palette.cyanBeaconMat : palette.amberBeaconMat,
    );
    lamp.position.set(bx, deckLocalY + 0.56, bz);
    group.add(bollard, lamp);
  }

  // Landing pad center "H" and target ring markings
  const hBarGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.04, 3.6));
  const hCrossGeo = trackGeo(new THREE.BoxGeometry(2.35, 0.04, 0.42));
  const hL = new THREE.Mesh(hBarGeo, palette.hullMat);
  hL.position.set(-1.18, deckLocalY + 0.02, 0);
  const hR = new THREE.Mesh(hBarGeo, palette.hullMat);
  hR.position.set(1.18, deckLocalY + 0.02, 0);
  const hM = new THREE.Mesh(hCrossGeo, palette.hullMat);
  hM.position.set(0, deckLocalY + 0.02, 0);
  group.add(hL, hR, hM);

  const bullseyeGeo = trackGeo(new THREE.RingGeometry(2.85, 3.12, 32));
  bullseyeGeo.rotateX(-Math.PI / 2);
  const bullseye = new THREE.Mesh(bullseyeGeo, palette.hullMat);
  bullseye.position.y = deckLocalY + 0.025;
  group.add(bullseye);

  // Sloped rover/astronaut access ramp on +Z side of the pad
  const ramp = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.2, 0.26, 2.4)),
    palette.concreteMat,
  );
  ramp.position.set(0, 0.14, 7.1);
  ramp.rotation.x = 0.16;
  group.add(ramp);

  enableShadows(group, true, true);
  rim.castShadow = false;
  bullseye.castShadow = false;

  const light = new THREE.PointLight(
    isPrimaryPad ? 0x22d3ee : 0xf59e0b,
    isPrimaryPad ? 3.2 : 1.9,
    30,
    1.5,
  );
  light.position.set(0, 3.4, 0);
  group.add(light);

  return { group, light, deckLocalY };
}

/**
 * Resolves a circular actor (astronaut or planetary rover) against a single oriented box collider
 * in the XZ plane using minimum translation push-out for smooth tangential sliding.
 */
function resolveCircleVsObb(
  x: number,
  z: number,
  actorRadius: number,
  obb: ObbCollider,
): { x: number; z: number; collided: boolean } {
  const dx = x - obb.x;
  const dz = z - obb.z;
  const cos = Math.cos(-obb.rotationY);
  const sin = Math.sin(-obb.rotationY);

  // Transform point into OBB local space
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;

  const clampedX = THREE.MathUtils.clamp(lx, -obb.halfW, obb.halfW);
  const clampedZ = THREE.MathUtils.clamp(lz, -obb.halfD, obb.halfD);

  const relX = lx - clampedX;
  const relZ = lz - clampedZ;
  const distSq = relX * relX + relZ * relZ;

  if (distSq >= actorRadius * actorRadius) {
    return { x, z, collided: false };
  }

  let pushLocalX = 0;
  let pushLocalZ = 0;

  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    const overlap = actorRadius - dist;
    pushLocalX = (relX / dist) * overlap;
    pushLocalZ = (relZ / dist) * overlap;
  } else {
    // Center is inside the box: push out along nearest edge
    const penX = obb.halfW - Math.abs(lx) + actorRadius;
    const penZ = obb.halfD - Math.abs(lz) + actorRadius;
    if (penX < penZ) {
      pushLocalX = lx >= 0 ? penX : -penX;
    } else {
      pushLocalZ = lz >= 0 ? penZ : -penZ;
    }
  }

  // Rotate push vector back to world XZ
  const cosW = Math.cos(obb.rotationY);
  const sinW = Math.sin(obb.rotationY);
  return {
    x: x + (pushLocalX * cosW - pushLocalZ * sinW),
    z: z + (pushLocalX * sinW + pushLocalZ * cosW),
    collided: true,
  };
}

/**
 * Procedurally constructs and places a modular lunar base onto the lunar terrain using
 * predefined coordinate markers, enabling real shadows and analytical collision detection.
 */
export function placeModularLunarBase(
  markers: LunarBaseMarker[],
  terrainHeightFn: (x: number, z: number) => number,
  targetScene?: THREE.Scene,
): ModularLunarBaseRig {
  const group = new THREE.Group();
  group.name = 'ArtemisModularLunarBase';

  const palette = createSharedBasePalette();
  const geometries: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  const colliders: LunarBaseCollider[] = [];
  const walkablePads: WalkablePadZone[] = [];
  const domeLights: THREE.PointLight[] = [];
  const padLights: THREE.PointLight[] = [];
  const dishPivots: THREE.Group[] = [];
  const topBeacons: THREE.Mesh[] = [];
  const solarPivots: THREE.Object3D[] = [];

  let primaryPadWorldPos = new THREE.Vector3(0, terrainHeightFn(0, -16) + 0.42, -16);
  let primaryPadId = 'PAD-ALPHA';
  let airlockWorldPos = new THREE.Vector3(12, terrainHeightFn(12, -28), -28);
  let sumX = 0;
  let sumZ = 0;

  for (const marker of markers) {
    const scale = marker.scale ?? 1.0;
    const rotY = marker.rotationY ?? 0;

    // Sample terrain across foundation perimeter to ground structures without floating
    const sampleR = marker.type === 'landing-pad' ? 5.5 * scale : 4.2 * scale;
    const centerY = terrainHeightFn(marker.x, marker.z);
    const minEdgeY = Math.min(
      centerY,
      terrainHeightFn(marker.x + sampleR, marker.z),
      terrainHeightFn(marker.x - sampleR, marker.z),
      terrainHeightFn(marker.x, marker.z + sampleR),
      terrainHeightFn(marker.x, marker.z - sampleR),
    );
    const seatY = THREE.MathUtils.lerp(minEdgeY, centerY, 0.6);

    sumX += marker.x;
    sumZ += marker.z;

    if (marker.type === 'habitat-dome') {
      const dome = buildHabitatDomeModule(palette, trackGeo);
      dome.group.position.set(marker.x, seatY, marker.z);
      dome.group.rotation.y = rotY;
      dome.group.scale.setScalar(scale);
      group.add(dome.group);
      domeLights.push(dome.light);

      // Solid cylindrical collider for main geodesic dome body
      colliders.push({
        kind: 'circle',
        id: marker.id,
        x: marker.x,
        z: marker.z,
        radius: 5.95 * scale,
      });

      if (marker.id === 'dome-command') {
        const forwardX = Math.sin(rotY) * (8.4 * scale);
        const forwardZ = Math.cos(rotY) * (8.4 * scale);
        airlockWorldPos.set(marker.x + forwardX, seatY + 1.5, marker.z + forwardZ);
      }
    } else if (marker.type === 'habitat-wing') {
      const wing = buildHabitatWingModule(palette, trackGeo);
      wing.position.set(marker.x, seatY, marker.z);
      wing.rotation.y = rotY;
      wing.scale.setScalar(scale);
      group.add(wing);

      // Oriented box collider matching the pressurized cylindrical wing + end caps
      colliders.push({
        kind: 'obb',
        id: marker.id,
        x: marker.x,
        z: marker.z,
        halfW: 6.25 * scale,
        halfD: 2.1 * scale,
        rotationY: rotY,
      });
    } else if (marker.type === 'solar-array') {
      const solar = buildSolarArrayModule(palette, trackGeo);
      solar.group.position.set(marker.x, seatY, marker.z);
      solar.group.rotation.y = rotY;
      solar.group.scale.setScalar(scale);
      group.add(solar.group);
      solarPivots.push(...solar.panelPivots);

      // Oriented box collider covering the solar stanchion field & radiator bank
      colliders.push({
        kind: 'obb',
        id: marker.id,
        x: marker.x,
        z: marker.z,
        halfW: 6.35 * scale,
        halfD: 4.95 * scale,
        rotationY: rotY,
      });
    } else if (marker.type === 'comms-tower') {
      const tower = buildCommsTowerModule(palette, trackGeo);
      tower.group.position.set(marker.x, seatY, marker.z);
      tower.group.rotation.y = rotY;
      tower.group.scale.setScalar(scale);
      group.add(tower.group);
      dishPivots.push(tower.dishPivot);
      topBeacons.push(tower.topBeacon);

      colliders.push({
        kind: 'circle',
        id: marker.id,
        x: marker.x,
        z: marker.z,
        radius: 1.95 * scale,
      });
    } else if (marker.type === 'landing-pad') {
      const isPrimary = Boolean(marker.isPrimaryPad);
      const pad = buildLandingPadModule(palette, trackGeo, isPrimary);
      pad.group.position.set(marker.x, seatY, marker.z);
      pad.group.rotation.y = rotY;
      pad.group.scale.setScalar(scale);
      group.add(pad.group);
      padLights.push(pad.light);

      const deckSurfaceY = seatY + pad.deckLocalY * scale;
      walkablePads.push({
        id: marker.id,
        label: marker.label,
        x: marker.x,
        z: marker.z,
        radius: 6.6 * scale,
        surfaceY: deckSurfaceY,
        isPrimaryPad: isPrimary,
      });

      if (isPrimary) {
        primaryPadWorldPos = new THREE.Vector3(marker.x, deckSurfaceY, marker.z);
        primaryPadId = marker.id.toUpperCase();
      }
    }
  }

  const count = Math.max(1, markers.length);
  const centerX = sumX / count;
  const centerZ = sumZ / count;
  const baseCenterPos = new THREE.Vector3(centerX, terrainHeightFn(centerX, centerZ), centerZ);

  if (targetScene) {
    targetScene.add(group);
  }

  const resolveHorizontalCollision = (
    inX: number,
    inZ: number,
    actorRadius: number,
  ): { x: number; z: number; collided: boolean } => {
    let x = inX;
    let z = inZ;
    let collided = false;

    // Run 2 iterations so corner intersections between two neighboring structures resolve cleanly
    for (let pass = 0; pass < 2; pass++) {
      for (const col of colliders) {
        if (col.kind === 'circle') {
          const dx = x - col.x;
          const dz = z - col.z;
          const minDist = col.radius + actorRadius;
          const distSq = dx * dx + dz * dz;
          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(Math.max(distSq, 1e-6));
            x = col.x + (dx / dist) * minDist;
            z = col.z + (dz / dist) * minDist;
            collided = true;
          }
        } else {
          const res = resolveCircleVsObb(x, z, actorRadius, col);
          if (res.collided) {
            x = res.x;
            z = res.z;
            collided = true;
          }
        }
      }
    }

    return { x, z, collided };
  };

  const getSurfaceElevationAt = (x: number, z: number, terrainY: number): number => {
    let elevation = terrainY;
    for (const pad of walkablePads) {
      const dist = Math.hypot(x - pad.x, z - pad.z);
      if (dist <= pad.radius) {
        elevation = Math.max(elevation, pad.surfaceY);
      } else if (dist < pad.radius + 2.2) {
        // Smooth transition bevel along the hexagonal pad skirt & access ramp
        const t = 1 - THREE.MathUtils.smoothstep(dist, pad.radius, pad.radius + 2.2);
        const blended = THREE.MathUtils.lerp(terrainY, pad.surfaceY, t);
        elevation = Math.max(elevation, blended);
      }
    }
    return elevation;
  };

  const update = (elapsed: number, dayFactor: number, sunDir: THREE.Vector3) => {
    for (let i = 0; i < dishPivots.length; i++) {
      dishPivots[i].rotation.y = Math.sin(elapsed * 0.25 + i) * 0.55;
    }

    const nightBoost = THREE.MathUtils.lerp(1.72, 0.84, dayFactor);
    for (const dl of domeLights) {
      dl.intensity = 4.0 * nightBoost;
    }
    for (const pl of padLights) {
      pl.intensity = 2.8 * nightBoost;
    }
    palette.warmGlowMat.emissiveIntensity = 1.25 * nightBoost;

    // Gentle Sun-elevation tilt tracking for the solar array banks
    const targetTilt = THREE.MathUtils.clamp(0.58 - Math.max(0, sunDir.y) * 0.42, 0.14, 0.62);
    for (const pivot of solarPivots) {
      pivot.rotation.x = THREE.MathUtils.lerp(pivot.rotation.x, targetTilt, 0.04);
    }

    const strobeOn = Math.sin(elapsed * 3.4) > -0.35;
    for (const b of topBeacons) {
      b.visible = strobeOn;
    }
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    palette.dispose();
  };

  return {
    group,
    markers,
    colliders,
    walkablePads,
    primaryPadWorldPos,
    primaryPadId,
    baseCenterPos,
    airlockWorldPos,
    resolveHorizontalCollision,
    getSurfaceElevationAt,
    update,
    dispose,
  };
}
