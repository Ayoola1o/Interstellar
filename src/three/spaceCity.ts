import * as THREE from 'three';
import { SOL_SCALE_ANCHORS } from '../data/solarSystem';

export interface SpaceCityTunnelStatus {
  distanceToCity: number;
  distanceToEntrance: number;
  /** Distance in scene units from ship to interior docking clamp center (z = 2) */
  distanceToInterior: number;
  /** True when ship is within 210 scene units of the megastructure */
  inProximity: boolean;
  /** True when ship is lined up in the illuminated approach corridor ahead of the hangar bay */
  inApproachCorridor: boolean;
  /** True when ship has physically flown inside the glowing central hangar bay tunnel */
  insideDockingBay: boolean;
  /** 0..1 alignment with the runway centerline */
  alignmentScore: number;
  /** Lateral horizontal offset (+right / -left) from tunnel centerline in local scene units */
  lateralOffsetX: number;
  /** Vertical offset (+up / -down) from tunnel centerline in local scene units */
  lateralOffsetY: number;
  /** Real-time lateral horizontal drift speed (+right / -left) in local scene units/sec */
  driftVelX: number;
  /** Real-time vertical drift speed (+up / -down) in local scene units/sec */
  driftVelY: number;
  /** Closing speed along tunnel axis (+inward toward interior bay) in scene units/sec */
  closingSpeed: number;
  /** True when alignment, range, and approach speed satisfy magnetic docking-clamp capture */
  clampReady: boolean;
}

export interface SpaceCityRig {
  group: THREE.Group;
  orbitLine: THREE.LineLoop;
  worldPosition: THREE.Vector3;
  approachEntryPos: THREE.Vector3;
  tunnelCenterPos: THREE.Vector3;
  tunnelEntryDir: THREE.Vector3;
  outerRadius: number;
  orbitRadius: number;
  getShipTunnelStatus: (
    shipWorldPos: THREE.Vector3,
    shipWorldVel?: THREE.Vector3,
  ) => SpaceCityTunnelStatus;
  getUndockTransform: (outPos: THREE.Vector3, outQuat: THREE.Quaternion) => void;
  setOrbitLineVisible: (visible: boolean) => void;
  update: (
    elapsed: number,
    dt: number,
    orbitTimeScale: number,
    shipWorldPos?: THREE.Vector3,
  ) => void;
  dispose: () => void;
}

/** Procedural illuminated metropolitan hull texture for the rotating Stanford Torus ring */
function createCityRingTexture(): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const width = 1024;
  const height = 256;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const aCtx = albedoCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = width;
  emCanvas.height = height;
  const eCtx = emCanvas.getContext('2d')!;

  // Armored brushed titanium hull base
  const grad = aCtx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#46546a');
  grad.addColorStop(0.25, '#8fa1b8');
  grad.addColorStop(0.5, '#cbd5e1');
  grad.addColorStop(0.75, '#7c8ea6');
  grad.addColorStop(1, '#3b485e');
  aCtx.fillStyle = grad;
  aCtx.fillRect(0, 0, width, height);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, width, height);

  // Structural hull panel seams
  aCtx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  aCtx.lineWidth = 2;
  for (let x = 0; x < width; x += 32) {
    aCtx.beginPath();
    aCtx.moveTo(x, 0);
    aCtx.lineTo(x, height);
    aCtx.stroke();
  }
  for (let y = 0; y < height; y += 32) {
    aCtx.beginPath();
    aCtx.moveTo(0, y);
    aCtx.lineTo(width, y);
    aCtx.stroke();
  }

  // Glowing metropolitan window strips & terraced city districts
  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let row = 0; row < 12; row++) {
    const y = 34 + row * 16;
    const isTransitBand = row === 5 || row === 6;
    for (let x = 4; x < width - 8; x += 10) {
      if (rand() < 0.24) continue;
      const w = 4 + Math.floor(rand() * 5);
      const h = isTransitBand ? 5 : 4;
      const pick = rand();
      const col = isTransitBand
        ? '#38bdf8'
        : pick < 0.52
          ? '#fde68a'
          : pick < 0.8
            ? '#fef3c7'
            : '#7dd3fc';
      eCtx.fillStyle = col;
      eCtx.fillRect(x, y, w, h);
      aCtx.fillStyle = '#0f172a';
      aCtx.fillRect(x, y, w, h);
    }
  }

  // Green biodome agricultural park ribbons along inner equator
  aCtx.fillStyle = 'rgba(16, 185, 129, 0.45)';
  aCtx.fillRect(0, height * 0.42, width, height * 0.16);
  eCtx.fillStyle = 'rgba(52, 211, 153, 0.35)';
  eCtx.fillRect(0, height * 0.45, width, height * 0.1);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(8, 2);

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.repeat.set(8, 2);

  return { map, emissiveMap };
}

const HANGAR_SHIELD_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HANGAR_SHIELD_FRAGMENT = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float edgeGlow = smoothstep(0.62, 0.99, r);
    float hexScan = 0.5 + 0.5 * sin(vUv.y * 42.0 - uTime * 3.8);
    float ripple = 0.5 + 0.5 * sin(r * 18.0 - uTime * 2.4);
    float alpha = (0.12 + edgeGlow * 0.48 + hexScan * 0.08 + ripple * 0.06) * (1.0 - smoothstep(0.95, 1.0, r));
    vec3 col = mix(vec3(0.08, 0.72, 0.96), vec3(0.75, 0.96, 1.0), edgeGlow + hexScan * 0.25);
    gl_FragColor = vec4(col, alpha);
  }
`;

/** Procedural radial optical bloom sprite for hangar runway guide strobes */
function createBeaconGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.18, 'rgba(224, 247, 255, 0.92)');
  grad.addColorStop(0.42, 'rgba(56, 189, 248, 0.45)');
  grad.addColorStop(0.72, 'rgba(14, 165, 233, 0.14)');
  grad.addColorStop(1.0, 'rgba(14, 165, 233, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds Aethelgard Orbital Metropolis — a colossal rotating Stanford Torus Space City
 * positioned midway between Earth's orbit (760) and Mars's orbit (1120) at radius 940.
 * Sized so the player's spacecraft looks tiny beside it and can fly straight into the
 * glowing central hangar bay tunnel for repairs, refueling, upgrades, and new ships.
 */
export function createSpaceCity(): SpaceCityRig {
  const orbitRadius = (SOL_SCALE_ANCHORS.EARTH_RADIUS + SOL_SCALE_ANCHORS.MARS_RADIUS) * 0.5; // 940 units
  const outerRingRadius = 52;
  const outerRadius = 64;
  let orbitAngle = 0.52; // Positioned gracefully near Earth-Mars transfer arc on startup

  const group = new THREE.Group();
  const disposables: Array<() => void> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(() => g.dispose());
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(() => m.dispose());
    return m;
  };

  const { map: cityMap, emissiveMap: cityEmissive } = createCityRingTexture();
  disposables.push(() => {
    cityMap.dispose();
    cityEmissive.dispose();
  });

  // Materials (varied roughness & metalness for sharp PBR contrast)
  const hullLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbe5f0,
      roughness: 0.34,
      metalness: 0.68,
    }),
  );
  const hullDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.74,
      metalness: 0.38,
    }),
  );
  const cityHabitatMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: cityMap,
      emissiveMap: cityEmissive,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 1.35,
      roughness: 0.42,
      metalness: 0.52,
    }),
  );
  const solarPanelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x172b4d,
      emissive: 0x0b2545,
      emissiveIntensity: 0.4,
      roughness: 0.16,
      metalness: 0.88,
    }),
  );
  const goldFoilMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.22,
      metalness: 0.92,
    }),
  );
  const skylightGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.22,
      roughness: 0.08,
      metalness: 0.25,
      transparent: true,
      opacity: 0.46,
      clearcoat: 1.0,
      depthWrite: false,
    }),
  );
  const bayInteriorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.65,
      roughness: 0.55,
      metalness: 0.45,
      side: THREE.BackSide,
    }),
  );
  const cyanBeaconMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const warmLightMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfde68a,
    }),
  );

  // ===================== 1. ROTATING OUTER HABITAT METROPOLIS RING =====================
  const outerRingGroup = new THREE.Group();
  group.add(outerRingGroup);

  // Main colossal Stanford Torus (lies in XY plane so central Z-axis is the open fly-in hangar tunnel!)
  const mainTorusGeo = trackGeo(new THREE.TorusGeometry(outerRingRadius, 6.2, 24, 96));
  const mainTorus = new THREE.Mesh(mainTorusGeo, cityHabitatMat);
  outerRingGroup.add(mainTorus);

  // Armored outer structural keel bands flanking the habitat torus
  const keelTorusGeo = trackGeo(new THREE.TorusGeometry(outerRingRadius + 4.8, 1.35, 12, 96));
  for (const zOff of [-3.4, 3.4]) {
    const keel = new THREE.Mesh(keelTorusGeo, hullLightMat);
    keel.position.z = zOff;
    outerRingGroup.add(keel);
  }

  // Transparent inner skylight canopy ring revealing glowing agricultural parks & skyline
  const skylightGeo = trackGeo(new THREE.TorusGeometry(outerRingRadius - 5.1, 2.6, 14, 72));
  const skylight = new THREE.Mesh(skylightGeo, skylightGlassMat);
  outerRingGroup.add(skylight);

  // InstancedMesh miniature skyscraper districts lining the inner gravity deck of the ring!
  const towerCount = 180;
  const towerGeo = trackGeo(new THREE.BoxGeometry(1.1, 1.0, 1.1));
  const towerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.72,
      roughness: 0.35,
      metalness: 0.6,
    }),
  );
  const towers = new THREE.InstancedMesh(towerGeo, towerMat, towerCount);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  let tSeed = 91827;
  const tRand = () => {
    tSeed = (tSeed * 1664525 + 1013904223) >>> 0;
    return tSeed / 4294967296;
  };
  for (let i = 0; i < towerCount; i++) {
    const angle = (i / towerCount) * Math.PI * 2 + (tRand() - 0.5) * 0.02;
    const zBand = (tRand() - 0.5) * 5.2;
    const rDeck = outerRingRadius - 4.7;
    const h = 0.8 + tRand() * 2.6;
    dummy.position.set(Math.cos(angle) * rDeck, Math.sin(angle) * rDeck, zBand);
    // Point tower "up" radially inward toward center of ring (artificial gravity!)
    dummy.rotation.set(0, 0, angle + Math.PI / 2);
    dummy.scale.set(0.75 + tRand() * 0.7, h, 0.75 + tRand() * 0.85);
    dummy.updateMatrix();
    towers.setMatrixAt(i, dummy.matrix);
    col.setHex(tRand() > 0.45 ? 0xfef3c7 : tRand() > 0.5 ? 0x7dd3fc : 0x6ee7b7);
    towers.setColorAt(i, col);
  }
  towers.instanceMatrix.needsUpdate = true;
  if (towers.instanceColor) towers.instanceColor.needsUpdate = true;
  towers.computeBoundingSphere();
  outerRingGroup.add(towers);

  // 6 Colossal Radial Elevator Spokes linking outer habitat ring to central hub
  const spokeGeo = trackGeo(new THREE.BoxGeometry(2.8, outerRingRadius - 15, 2.4));
  const spokeTrimGeo = trackGeo(new THREE.BoxGeometry(0.45, outerRingRadius - 16, 2.65));
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const spokeGroup = new THREE.Group();
    spokeGroup.rotation.z = ang;
    const spoke = new THREE.Mesh(spokeGeo, hullLightMat);
    spoke.position.y = (outerRingRadius + 15) * 0.5;
    const trim = new THREE.Mesh(spokeTrimGeo, cyanBeaconMat);
    trim.position.y = (outerRingRadius + 15) * 0.5;
    spokeGroup.add(spoke, trim);
    outerRingGroup.add(spokeGroup);
  }

  // ===================== 2. COUNTER-ROTATING SHIPYARD & CRYO-FUEL RING =====================
  const shipyardRingGroup = new THREE.Group();
  shipyardRingGroup.position.z = -12;
  group.add(shipyardRingGroup);

  const innerRingGeo = trackGeo(new THREE.TorusGeometry(31, 2.6, 16, 72));
  const innerRing = new THREE.Mesh(innerRingGeo, hullDarkMat);
  shipyardRingGroup.add(innerRing);

  // Cryo-propellant storage spheres mounted along the shipyard ring
  const tankGeo = trackGeo(new THREE.SphereGeometry(2.6, 14, 12));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const tank = new THREE.Mesh(tankGeo, i % 2 === 0 ? goldFoilMat : hullLightMat);
    tank.position.set(Math.cos(a) * 31, Math.sin(a) * 31, -3.2);
    shipyardRingGroup.add(tank);
  }

  // 4 Truss struts tying the shipyard ring to the central core
  const innerSpokeGeo = trackGeo(new THREE.BoxGeometry(1.7, 17, 1.7));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const s = new THREE.Mesh(innerSpokeGeo, hullLightMat);
    s.position.set(Math.cos(a) * 22, Math.sin(a) * 22, 0);
    s.rotation.z = a + Math.PI / 2;
    shipyardRingGroup.add(s);
  }

  // ===================== 3. STATIONARY CENTRAL CITADEL & FLY-IN HANGAR BAY TUNNEL =====================
  const centralHub = new THREE.Group();
  group.add(centralHub);

  // Outer armored docking cylinder (open-ended hollow tube along Z from -18 to +18!)
  const hubOuterGeo = trackGeo(new THREE.CylinderGeometry(14.5, 14.5, 36, 32, 1, true));
  hubOuterGeo.rotateX(Math.PI / 2);
  const hubOuter = new THREE.Mesh(hubOuterGeo, hullLightMat);
  centralHub.add(hubOuter);

  // Inner hangar bay tunnel walls (radius 8.8, brightly lit cyan-steel interior corridor)
  const hubInnerGeo = trackGeo(new THREE.CylinderGeometry(8.8, 8.8, 36, 28, 1, true));
  hubInnerGeo.rotateX(Math.PI / 2);
  const hubInner = new THREE.Mesh(hubInnerGeo, bayInteriorMat);
  centralHub.add(hubInner);

  // Front & back collar bulkheads capping the space between outer hull (14.5) and tunnel mouth (8.8)
  const collarGeo = trackGeo(new THREE.RingGeometry(8.7, 14.6, 32));
  const frontCollar = new THREE.Mesh(collarGeo, hullDarkMat);
  frontCollar.position.z = 18;
  const backCollar = new THREE.Mesh(collarGeo, hullDarkMat);
  backCollar.position.z = -18;
  backCollar.rotation.y = Math.PI;
  centralHub.add(frontCollar, backCollar);

  // Rear reactor bulkhead sealing the back end of the docking bay
  const rearWallGeo = trackGeo(new THREE.CircleGeometry(9.0, 28));
  const rearWall = new THREE.Mesh(rearWallGeo, hullDarkMat);
  rearWall.position.z = -17.4;
  centralHub.add(rearWall);

  // Glowing golden-cyan shipyard interior docking core at back of bay
  const bayCoreGeo = trackGeo(new THREE.TorusGeometry(5.2, 0.45, 12, 32));
  const bayCore = new THREE.Mesh(bayCoreGeo, cyanBeaconMat);
  bayCore.position.z = -16.5;
  centralHub.add(bayCore);

  const beaconGlowTex = createBeaconGlowTexture();
  disposables.push(() => beaconGlowTex.dispose());

  // Interior glowing runway guide ribs lining the hangar tunnel (individually animated for depth pulse)
  const ribRingGeo = trackGeo(new THREE.TorusGeometry(8.45, 0.24, 8, 32));
  const interiorRibs: Array<{ mat: THREE.MeshBasicMaterial; stationIndex: number }> = [];
  const ribZStops = [15, 9, 3, -3, -9, -14.5];
  for (let i = 0; i < ribZStops.length; i++) {
    const ribMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const rib = new THREE.Mesh(ribRingGeo, ribMat);
    rib.position.z = ribZStops[i];
    centralHub.add(rib);
    interiorRibs.push({ mat: ribMat, stationIndex: i });
  }

  // Atmospheric containment energy shield gate at the hangar entrance (z = +17.8)
  const shieldUniforms = { uTime: { value: 0 } };
  const shieldMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: shieldUniforms,
      vertexShader: HANGAR_SHIELD_VERTEX,
      fragmentShader: HANGAR_SHIELD_FRAGMENT,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const shieldGateGeo = trackGeo(new THREE.CircleGeometry(8.75, 36));
  const shieldGate = new THREE.Mesh(shieldGateGeo, shieldMat);
  shieldGate.position.z = 17.8;
  centralHub.add(shieldGate);

  // Illuminated Approach Corridor Rings leading outward in +Z (from z = 24 to z = 59)
  const approachRings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }> = [];
  for (let i = 0; i < 6; i++) {
    const radius = 9.4 + i * 0.75;
    const g = trackGeo(new THREE.TorusGeometry(radius, 0.22, 8, 32));
    const m = trackMat(
      new THREE.MeshBasicMaterial({
        color: i === 0 ? 0x34d399 : 0x38bdf8,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const ringMesh = new THREE.Mesh(g, m);
    ringMesh.position.z = 24 + i * 7.2;
    centralHub.add(ringMesh);
    approachRings.push({ mesh: ringMesh, mat: m, phase: i });
  }

  // ===================== 3B. DYNAMIC BLINKING RUNWAY GUIDE LIGHTS (APPROACH + TUNNEL DEPTH) =====================
  interface RunwayBeaconStation {
    depthNorm: number; // 0 = outermost approach (z=65) -> 1 = deep hangar core (z=-14)
    isInterior: boolean;
    bulbMat: THREE.MeshBasicMaterial;
    haloMat: THREE.SpriteMaterial;
    bulbs: THREE.Mesh[];
    halos: THREE.Sprite[];
    baseHaloScale: number;
  }

  const runwayStations: RunwayBeaconStation[] = [];
  const pylonHousingGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.52, 1.35));
  const runwayBulbGeo = trackGeo(new THREE.SphereGeometry(0.36, 10, 8));
  const railBeamGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.32, 47));

  // Four longitudinal armored docking-gantry rails framing the approach runway corridor
  const railCoords: Array<[number, number]> = [
    [-9.6, -4.4],
    [9.6, -4.4],
    [-9.6, 4.4],
    [9.6, 4.4],
  ];
  for (const [rx, ry] of railCoords) {
    const rail = new THREE.Mesh(railBeamGeo, hullDarkMat);
    rail.position.set(rx, ry, 42);
    centralHub.add(rail);
  }

  // Outer Approach Runway Stations (9 depth pairs from z = 65 down to z = 21)
  const outerStationCount = 9;
  for (let i = 0; i < outerStationCount; i++) {
    const t = i / (outerStationCount - 1); // 0 = far entrance (z=65), 1 = threshold (z=21)
    const zPos = 65 - t * 44;
    const xSpread = THREE.MathUtils.lerp(11.8, 9.2, t);
    const ySpread = THREE.MathUtils.lerp(5.2, 4.1, t);

    const bulbMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.9,
      }),
    );
    const haloMat = trackMat(
      new THREE.SpriteMaterial({
        map: beaconGlowTex,
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );

    const bulbs: THREE.Mesh[] = [];
    const halos: THREE.Sprite[] = [];
    const corners: Array<[number, number]> = [
      [-xSpread, -ySpread],
      [xSpread, -ySpread],
      [-xSpread, ySpread],
      [xSpread, ySpread],
    ];
    for (const [cx, cy] of corners) {
      const housing = new THREE.Mesh(pylonHousingGeo, hullDarkMat);
      housing.position.set(cx, cy, zPos);
      centralHub.add(housing);

      const bulb = new THREE.Mesh(runwayBulbGeo, bulbMat);
      bulb.position.set(cx * 0.96, cy * 0.96, zPos + 0.35);
      centralHub.add(bulb);
      bulbs.push(bulb);

      const halo = new THREE.Sprite(haloMat);
      halo.position.copy(bulb.position);
      halo.scale.setScalar(3.4);
      centralHub.add(halo);
      halos.push(halo);
    }

    runwayStations.push({
      depthNorm: t * 0.62,
      isInterior: false,
      bulbMat,
      haloMat,
      bulbs,
      halos,
      baseHaloScale: 3.4,
    });
  }

  // Interior Hangar Bay Tunnel Depth Runway Lights (7 pairs from z = +15 down to z = -14)
  const innerStationCount = 7;
  const innerBulbGeo = trackGeo(new THREE.BoxGeometry(0.45, 0.28, 1.8));
  for (let i = 0; i < innerStationCount; i++) {
    const t = i / (innerStationCount - 1);
    const zPos = 15 - t * 29;
    const bulbMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.85,
      }),
    );
    const haloMat = trackMat(
      new THREE.SpriteMaterial({
        map: beaconGlowTex,
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );

    const bulbs: THREE.Mesh[] = [];
    const halos: THREE.Sprite[] = [];
    const deckCoords: Array<[number, number]> = [
      [-6.8, -4.6],
      [6.8, -4.6],
      [-6.8, 4.6],
      [6.8, 4.6],
    ];
    for (const [dx, dy] of deckCoords) {
      const strip = new THREE.Mesh(innerBulbGeo, bulbMat);
      strip.position.set(dx, dy, zPos);
      centralHub.add(strip);
      bulbs.push(strip);

      const halo = new THREE.Sprite(haloMat);
      halo.position.set(dx, dy, zPos);
      halo.scale.setScalar(2.6);
      centralHub.add(halo);
      halos.push(halo);
    }

    runwayStations.push({
      depthNorm: 0.66 + t * 0.34,
      isInterior: true,
      bulbMat,
      haloMat,
      bulbs,
      halos,
      baseHaloScale: 2.6,
    });
  }

  // Hangar Portal Threshold Perimeter Strobe Ring (8 radial strobes at z = 18.4, radius 9.2)
  const thresholdStrobes: Array<{
    bulb: THREE.Mesh;
    halo: THREE.Sprite;
    bulbMat: THREE.MeshBasicMaterial;
    haloMat: THREE.SpriteMaterial;
    pairIdx: number;
  }> = [];
  const thresholdBulbGeo = trackGeo(new THREE.SphereGeometry(0.48, 10, 8));
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const bulbMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.95,
      }),
    );
    const haloMat = trackMat(
      new THREE.SpriteMaterial({
        map: beaconGlowTex,
        color: 0x34d399,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const bulb = new THREE.Mesh(thresholdBulbGeo, bulbMat);
    bulb.position.set(Math.cos(ang) * 9.25, Math.sin(ang) * 9.25, 18.4);
    const halo = new THREE.Sprite(haloMat);
    halo.position.copy(bulb.position);
    halo.scale.setScalar(4.2);
    centralHub.add(bulb, halo);
    thresholdStrobes.push({ bulb, halo, bulbMat, haloMat, pairIdx: i % 2 });
  }

  // Colossal Twin Solar Collector Arrays & Communications Spires (+Y / -Y on central spindle)
  const spireGeo = trackGeo(new THREE.CylinderGeometry(1.1, 3.6, 26, 12));
  const solarWingGeo = trackGeo(new THREE.BoxGeometry(12, 34, 0.55));
  for (const side of [-1, 1]) {
    const spire = new THREE.Mesh(spireGeo, hullLightMat);
    spire.position.set(0, side * 26, -6);
    if (side < 0) spire.rotation.z = Math.PI;
    centralHub.add(spire);

    const wing = new THREE.Mesh(solarWingGeo, solarPanelMat);
    wing.position.set(0, side * 34, -22);
    centralHub.add(wing);

    const beaconGeo = trackGeo(new THREE.SphereGeometry(0.95, 10, 10));
    const beacon = new THREE.Mesh(beaconGeo, warmLightMat);
    beacon.position.set(0, side * 40, -6);
    centralHub.add(beacon);
  }

  // Hangar bay interior glow light, dynamic entrance runway strobe light & outer city navigation glow
  const hangarLight = new THREE.PointLight(0x38bdf8, 4.5, 130, 1.5);
  hangarLight.position.set(0, 0, 14);
  centralHub.add(hangarLight);

  const runwayStrobeLight = new THREE.PointLight(0x67e8f9, 3.2, 115, 1.4);
  runwayStrobeLight.position.set(0, 0, 26);
  centralHub.add(runwayStrobeLight);

  const cityGlowLight = new THREE.PointLight(0xfde68a, 2.2, 220, 1.6);
  cityGlowLight.position.set(0, 0, -2);
  centralHub.add(cityGlowLight);

  // Orbiting miniature civilian shuttle traffic lights circling the city ring
  const trafficCount = 36;
  const trafficGeo = trackGeo(new THREE.SphereGeometry(0.26, 6, 6));
  const trafficMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const trafficMesh = new THREE.InstancedMesh(trafficGeo, trafficMat, trafficCount);
  trafficMesh.frustumCulled = false;
  const trafficData = Array.from({ length: trafficCount }, (_, i) => ({
    angle: (i / trafficCount) * Math.PI * 2,
    radius: 36 + (i % 5) * 6.5,
    zOff: ((i % 7) - 3) * 5.2,
    speed: (i % 2 === 0 ? 1 : -1) * (0.09 + (i % 4) * 0.03),
  }));
  group.add(trafficMesh);

  // ===================== 4. ORBITAL GUIDE LINE (EARTH-MARS MIDWAY ORBIT) =====================
  const orbitPts: THREE.Vector3[] = [];
  const segs = 160;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    orbitPts.push(new THREE.Vector3(Math.cos(a) * orbitRadius, 0, Math.sin(a) * orbitRadius));
  }
  const orbitLineGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(orbitPts));
  const orbitLineMat = trackMat(
    new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    }),
  );
  const orbitLine = new THREE.LineLoop(orbitLineGeo, orbitLineMat);

  // Reusable world vectors (zero GC in loop)
  const worldPosition = new THREE.Vector3();
  const approachEntryPos = new THREE.Vector3();
  const tunnelCenterPos = new THREE.Vector3();
  const tunnelEntryDir = new THREE.Vector3();
  const _localShip = new THREE.Vector3();
  const _localVel = new THREE.Vector3();
  const _invMat = new THREE.Matrix4();
  const _invQuat = new THREE.Quaternion();
  const _up = new THREE.Vector3(0, 1, 0);
  const _lookTarget = new THREE.Vector3();
  const _rotMat = new THREE.Matrix4();

  const syncWorldPosition = () => {
    worldPosition.set(
      Math.cos(orbitAngle) * orbitRadius,
      0,
      Math.sin(orbitAngle) * orbitRadius,
    );
    group.position.copy(worldPosition);
    // Orient the Space City so its glowing +Z hangar tunnel faces slightly inward toward Earth/Sol transfer lanes
    group.rotation.set(0, -orbitAngle + Math.PI * 0.62, 0);
    group.updateMatrixWorld(true);

    // Precompute world positions for approach autopilot & tunnel entry detection
    tunnelCenterPos.set(0, 0, 2).applyMatrix4(group.matrixWorld);
    approachEntryPos.set(0, 0, 74).applyMatrix4(group.matrixWorld);
    tunnelEntryDir.copy(tunnelCenterPos).sub(approachEntryPos).normalize();
  };

  syncWorldPosition();

  const getShipTunnelStatus = (
    shipWorldPos: THREE.Vector3,
    shipWorldVel?: THREE.Vector3,
  ): SpaceCityTunnelStatus => {
    const distanceToCity = shipWorldPos.distanceTo(worldPosition);
    if (distanceToCity > 280) {
      return {
        distanceToCity,
        distanceToEntrance: distanceToCity,
        distanceToInterior: distanceToCity,
        inProximity: false,
        inApproachCorridor: false,
        insideDockingBay: false,
        alignmentScore: 0,
        lateralOffsetX: 0,
        lateralOffsetY: 0,
        driftVelX: 0,
        driftVelY: 0,
        closingSpeed: 0,
        clampReady: false,
      };
    }

    _invMat.copy(group.matrixWorld).invert();
    _localShip.copy(shipWorldPos).applyMatrix4(_invMat);

    if (shipWorldVel) {
      _invQuat.copy(group.quaternion).invert();
      _localVel.copy(shipWorldVel).applyQuaternion(_invQuat);
    } else {
      _localVel.set(0, 0, 0);
    }

    const radialDist = Math.hypot(_localShip.x, _localShip.y);
    // Entrance energy gate is at local z = +17.8, interior clamp is at z = +2.0, tunnel extends down to z = -16.5
    const distanceToEntrance = Math.hypot(_localShip.x, _localShip.y, _localShip.z - 17.8);
    const distanceToInterior = Math.hypot(_localShip.x, _localShip.y, Math.max(0, _localShip.z - 2.0));
    const inApproachCorridor = _localShip.z > 12 && _localShip.z < 96 && radialDist < 19;
    const insideDockingBay = _localShip.z <= 16.2 && _localShip.z >= -16.5 && radialDist < 8.4;
    const alignmentScore = THREE.MathUtils.clamp(1 - radialDist / 16, 0, 1);

    const lateralOffsetX = _localShip.x;
    const lateralOffsetY = _localShip.y;
    const driftVelX = _localVel.x;
    const driftVelY = _localVel.y;
    const closingSpeed = -_localVel.z;
    const clampReady =
      insideDockingBay ||
      (inApproachCorridor &&
        alignmentScore >= 0.72 &&
        distanceToInterior <= 54 &&
        closingSpeed >= -3 &&
        closingSpeed <= 68);

    return {
      distanceToCity,
      distanceToEntrance,
      distanceToInterior,
      inProximity: distanceToCity < 210,
      inApproachCorridor,
      insideDockingBay,
      alignmentScore,
      lateralOffsetX,
      lateralOffsetY,
      driftVelX,
      driftVelY,
      closingSpeed,
      clampReady,
    };
  };

  const getUndockTransform = (outPos: THREE.Vector3, outQuat: THREE.Quaternion) => {
    // Launch cleanly outside the approach rings facing outward away from the hangar tunnel
    outPos.set(0, 0, 44).applyMatrix4(group.matrixWorld);
    _lookTarget.set(0, 0, 110).applyMatrix4(group.matrixWorld);
    _rotMat.lookAt(outPos, _lookTarget, _up);
    outQuat.setFromRotationMatrix(_rotMat);
  };

  const setOrbitLineVisible = (visible: boolean) => {
    orbitLine.visible = visible;
  };

  // Reusable color & proximity state for zero-GC runway strobe animation
  const _colCyan = new THREE.Color(0x38bdf8);
  const _colPeakWhite = new THREE.Color(0xe0f7ff);
  const _colEmerald = new THREE.Color(0x34d399);
  const _colAmber = new THREE.Color(0xf59e0b);
  const _colTemp = new THREE.Color();
  let smoothedApproachProx = 0;
  let runwayPhaseClock = 0;

  const update = (
    elapsed: number,
    dt: number,
    orbitTimeScale: number,
    shipWorldPos?: THREE.Vector3,
  ) => {
    // Slow steady orbital progression between Earth and Mars
    orbitAngle += dt * 0.011 * orbitTimeScale;
    syncWorldPosition();

    // Majestic counter-rotation for artificial gravity rings
    outerRingGroup.rotation.z = elapsed * 0.085;
    shipyardRingGroup.rotation.z = -elapsed * 0.14;

    // Animate hangar force-field shimmer
    shieldUniforms.uTime.value = elapsed;

    // Compute live player approach proximity & corridor alignment for responsive runway lighting
    let targetProx = 0;
    let inCorridor = false;
    let offAxisClose = false;
    if (shipWorldPos) {
      const status = getShipTunnelStatus(shipWorldPos);
      targetProx = THREE.MathUtils.clamp(1 - (status.distanceToEntrance - 12) / 215, 0, 1);
      inCorridor = status.inApproachCorridor || status.insideDockingBay;
      offAxisClose = status.distanceToEntrance < 82 && status.alignmentScore < 0.42 && !status.insideDockingBay;
    }
    smoothedApproachProx = THREE.MathUtils.damp(smoothedApproachProx, targetProx, 4.0, dt);

    // Accelerate runway rabbit-light chase smoothly as player approaches the hangar bay
    const chaseSpeed = 1.15 + smoothedApproachProx * 1.45;
    runwayPhaseClock += dt * chaseSpeed;

    // Sequential approach runway ring pulse traveling inward from outer ring (phase 5) to mouth (phase 0)
    for (let i = 0; i < approachRings.length; i++) {
      const r = approachRings[i];
      const depthNorm = 1 - r.phase / Math.max(1, approachRings.length - 1);
      const wave = 0.5 + 0.5 * Math.sin((runwayPhaseClock - depthNorm * 1.15) * Math.PI * 2);
      const sharpPulse = Math.pow(wave, 2.2);
      r.mat.opacity = 0.18 + smoothedApproachProx * 0.22 + sharpPulse * (0.48 + smoothedApproachProx * 0.34);
    }

    // Dynamic blinking outer approach & interior tunnel runway guide beacons
    for (let i = 0; i < runwayStations.length; i++) {
      const st = runwayStations[i];
      // Travelling inward "rabbit light" wave: peaks race from outer entrance (depthNorm 0) deep into bay (1)
      const waveRaw = 0.5 + 0.5 * Math.sin((runwayPhaseClock - st.depthNorm * 1.65) * Math.PI * 2);
      const sharpFlash = Math.pow(waveRaw, 3.2);
      // Secondary rhythmic double-blink shimmer intensifies as the player gets close
      const approachBlink =
        smoothedApproachProx > 0.05
          ? 0.5 + 0.5 * Math.sin(elapsed * (7.5 + smoothedApproachProx * 5.5) - st.depthNorm * 8.0)
          : 0.4;
      const intensity = THREE.MathUtils.clamp(
        0.16 + smoothedApproachProx * 0.22 + sharpFlash * (0.62 + smoothedApproachProx * 0.32) + approachBlink * 0.16 * smoothedApproachProx,
        0.14,
        1.0,
      );

      // Blend beacon color from crisp cyan (or emerald when aligned inside corridor) up to bright strobe-white on peak
      const baseCol = st.isInterior ? _colCyan : inCorridor ? _colEmerald : _colCyan;
      _colTemp.copy(baseCol).lerp(_colPeakWhite, sharpFlash * (0.65 + smoothedApproachProx * 0.3));
      st.bulbMat.color.copy(_colTemp);
      st.bulbMat.opacity = 0.35 + intensity * 0.65;
      st.haloMat.color.copy(_colTemp);
      st.haloMat.opacity = 0.18 + intensity * (0.58 + smoothedApproachProx * 0.24);

      const bulbScale = 0.82 + sharpFlash * (0.42 + smoothedApproachProx * 0.36);
      const haloScale = st.baseHaloScale * (0.65 + intensity * (0.65 + smoothedApproachProx * 0.65));
      for (let b = 0; b < st.bulbs.length; b++) {
        st.bulbs[b].scale.setScalar(bulbScale);
        st.halos[b].scale.setScalar(haloScale);
      }
    }

    // Interior tunnel depth ribs pulse in sync with the approaching wave
    for (let i = 0; i < interiorRibs.length; i++) {
      const rib = interiorRibs[i];
      const depthNorm = 0.66 + (rib.stationIndex / Math.max(1, interiorRibs.length - 1)) * 0.34;
      const ribWave = Math.pow(
        0.5 + 0.5 * Math.sin((runwayPhaseClock - depthNorm * 1.65) * Math.PI * 2),
        2.0,
      );
      rib.mat.opacity = 0.28 + smoothedApproachProx * 0.2 + ribWave * (0.42 + smoothedApproachProx * 0.26);
    }

    // Hangar Mouth Threshold Perimeter Strobes (alternating high-visibility docking gate beacons)
    const strobeFreq = 5.2 + smoothedApproachProx * 5.8;
    const pairAFlash = Math.pow(0.5 + 0.5 * Math.sin(elapsed * strobeFreq), 4.0);
    const pairBFlash = Math.pow(0.5 + 0.5 * Math.sin(elapsed * strobeFreq + Math.PI), 4.0);
    const gateBaseCol = offAxisClose ? _colAmber : inCorridor ? _colEmerald : _colCyan;
    for (let i = 0; i < thresholdStrobes.length; i++) {
      const ts = thresholdStrobes[i];
      const flash = ts.pairIdx === 0 ? pairAFlash : pairBFlash;
      _colTemp.copy(gateBaseCol).lerp(_colPeakWhite, flash * 0.72);
      ts.bulbMat.color.copy(_colTemp);
      ts.bulbMat.opacity = 0.4 + flash * 0.6;
      ts.haloMat.color.copy(_colTemp);
      ts.haloMat.opacity = 0.24 + flash * (0.65 + smoothedApproachProx * 0.15);
      ts.bulb.scale.setScalar(0.88 + flash * (0.42 + smoothedApproachProx * 0.25));
      ts.halo.scale.setScalar(3.2 + flash * (2.6 + smoothedApproachProx * 2.2));
    }

    // Dynamic entrance point light breathes with the landing strobe wave as player closes in
    const masterPulse = Math.max(pairAFlash, pairBFlash);
    runwayStrobeLight.color.copy(gateBaseCol);
    runwayStrobeLight.intensity = 1.8 + smoothedApproachProx * 2.4 + masterPulse * (2.2 + smoothedApproachProx * 2.8);
    hangarLight.intensity = 4.2 + smoothedApproachProx * 2.2 + masterPulse * 1.4;

    // Update circling civilian shuttle lights
    for (let i = 0; i < trafficCount; i++) {
      const td = trafficData[i];
      const a = td.angle + elapsed * td.speed;
      dummy.position.set(Math.cos(a) * td.radius, Math.sin(a) * td.radius, td.zOff);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.85 + 0.35 * Math.sin(elapsed * 5 + i));
      dummy.updateMatrix();
      trafficMesh.setMatrixAt(i, dummy.matrix);
    }
    trafficMesh.instanceMatrix.needsUpdate = true;
  };

  const dispose = () => {
    disposables.forEach((fn) => fn());
  };

  return {
    group,
    orbitLine,
    worldPosition,
    approachEntryPos,
    tunnelCenterPos,
    tunnelEntryDir,
    outerRadius,
    orbitRadius,
    getShipTunnelStatus,
    getUndockTransform,
    setOrbitLineVisible,
    update,
    dispose,
  };
}
