import * as THREE from 'three';
import type { ShipClassId } from '../data/ships';
import { createSpaceShuttle, ShuttleShaderLodParams, SpaceShuttleRig } from './shuttle';

interface CustomShipBuildHelpers {
  group: THREE.Group;
  landingGearGroup: THREE.Group;
  plumes: THREE.Mesh[];
  corePlumes: THREE.Mesh[];
  navLights: THREE.Mesh[];
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  addThruster: (x: number, y: number, z: number, scale?: number) => void;
  outerPlumeMat: THREE.MeshBasicMaterial;
  corePlumeMat: THREE.MeshBasicMaterial;
  engineLight: THREE.PointLight;
  onAnimateExtra?: (time: number, thrust: number, warp: number) => void;
}

function buildCustomShipRig(
  plumeHex: number,
  coreHex: number,
  buildFn: (h: CustomShipBuildHelpers) => void,
): SpaceShuttleRig {
  const group = new THREE.Group();
  const landingGearGroup = new THREE.Group();
  landingGearGroup.visible = false;
  group.add(landingGearGroup);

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

  const engineMetal = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7b8798,
      roughness: 0.22,
      metalness: 0.92,
    }),
  );

  const bellProfile = [
    new THREE.Vector2(0.09, 0.0),
    new THREE.Vector2(0.14, 0.16),
    new THREE.Vector2(0.22, 0.36),
    new THREE.Vector2(0.26, 0.48),
  ];
  const bellGeo = trackGeo(new THREE.LatheGeometry(bellProfile, 16));
  bellGeo.rotateX(Math.PI / 2);

  const plumeGeo = trackGeo(new THREE.ConeGeometry(0.24, 1.9, 14, 1, true));
  plumeGeo.translate(0, -0.95, 0);
  plumeGeo.rotateX(-Math.PI / 2);

  const corePlumeGeo = trackGeo(new THREE.ConeGeometry(0.12, 1.05, 12, 1, true));
  corePlumeGeo.translate(0, -0.525, 0);
  corePlumeGeo.rotateX(-Math.PI / 2);

  const outerPlumeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: plumeHex,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const corePlumeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: coreHex,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const plumes: THREE.Mesh[] = [];
  const corePlumes: THREE.Mesh[] = [];
  const navLights: THREE.Mesh[] = [];

  const addThruster = (x: number, y: number, z: number, scale = 1.0) => {
    const bell = new THREE.Mesh(bellGeo, engineMetal);
    bell.position.set(x, y, z);
    bell.scale.setScalar(scale);
    group.add(bell);

    const plume = new THREE.Mesh(plumeGeo, outerPlumeMat);
    plume.position.set(x, y, z + 0.44 * scale);
    plume.scale.setScalar(scale);
    group.add(plume);
    plumes.push(plume);

    const core = new THREE.Mesh(corePlumeGeo, corePlumeMat);
    core.position.set(x, y, z + 0.42 * scale);
    core.scale.setScalar(scale);
    group.add(core);
    corePlumes.push(core);
  };

  const engineLight = new THREE.PointLight(plumeHex, 2.0, 16, 1.8);
  engineLight.position.set(0, 0, 3.0);
  group.add(engineLight);

  // Shared deployable tricycle landing skids (y = -1.16 when extended)
  const strutGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.036, 0.72, 8));
  const padGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.06, 0.48));
  const gearPositions: Array<[number, number]> = [
    [0, -1.55],
    [-1.25, 0.85],
    [1.25, 0.85],
  ];
  for (const [gx, gz] of gearPositions) {
    const strut = new THREE.Mesh(strutGeo, engineMetal);
    strut.position.set(gx, -0.78, gz);
    const pad = new THREE.Mesh(padGeo, engineMetal);
    pad.position.set(gx, -1.14, gz);
    landingGearGroup.add(strut, pad);
  }

  const helpers: CustomShipBuildHelpers = {
    group,
    landingGearGroup,
    plumes,
    corePlumes,
    navLights,
    trackGeo,
    trackMat,
    addThruster,
    outerPlumeMat,
    corePlumeMat,
    engineLight,
  };

  buildFn(helpers);

  let currentWorldScale = 1.0;

  const updateEffects = (time: number, thrust: number, warp: number) => {
    const power = Math.max(0.1, Math.min(2.7, 0.2 + thrust * 1.2 + warp * 1.5));
    const flicker = 0.92 + 0.12 * Math.sin(time * 44) + 0.06 * Math.cos(time * 69);
    const zScale = power * flicker;
    const xyScale = 0.75 + Math.min(0.68, power * 0.28);

    outerPlumeMat.opacity = Math.min(0.94, 0.28 + power * 0.36);
    corePlumeMat.opacity = Math.min(0.98, 0.42 + power * 0.34);

    for (let i = 0; i < plumes.length; i++) {
      const phase = 0.94 + 0.08 * Math.sin(time * 55 + i * 2.1);
      plumes[i].scale.set(xyScale, xyScale, zScale * phase);
      corePlumes[i].scale.set(xyScale * 0.9, xyScale * 0.9, zScale * 0.85 * phase);
    }

    const scaleFactor = Math.max(0.24, Math.min(2.4, currentWorldScale));
    engineLight.distance = 16 * scaleFactor;
    engineLight.intensity = (0.8 + power * 2.5) * flicker * Math.min(1.4, 0.48 + scaleFactor * 0.68);
    helpers.onAnimateExtra?.(time, thrust, warp);
  };

  const updateProximityLod = (params: ShuttleShaderLodParams) => {
    if (params.worldScale !== undefined) {
      currentWorldScale = Math.max(0.03, params.worldScale);
    }
    const gear = THREE.MathUtils.clamp(params.landingGearDeploy ?? 0, 0, 1);
    landingGearGroup.visible = gear > 0.02;
    if (landingGearGroup.visible) {
      landingGearGroup.scale.set(1, Math.max(0.05, gear), 1);
      landingGearGroup.position.y = (1 - gear) * 0.52;
    }
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return {
    group,
    plumes,
    corePlumes,
    engineLight,
    navLights,
    deployedGearBottomY: 1.16,
    updateEffects,
    updateProximityLod,
    dispose,
  };
}

/** Tier 2: Deep-Range Interceptor — Razor-sleek swept-wing twin-nacelle vessel */
function createDeepInterceptor(): SpaceShuttleRig {
  return buildCustomShipRig(0xf59e0b, 0xfef3c7, (h) => {
    const hullMat = h.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.32,
        metalness: 0.58,
      }),
    );
    const carbonMat = h.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x111827,
        roughness: 0.78,
        metalness: 0.25,
      }),
    );
    const amberGlowMat = h.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.6,
      }),
    );
    const canopyMat = h.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x1e1b4b,
        roughness: 0.06,
        metalness: 0.82,
        clearcoat: 1.0,
      }),
    );

    // 1. Needle-nose sculpted main body
    const profile = [
      new THREE.Vector2(0.0, 2.95),
      new THREE.Vector2(0.16, 2.5),
      new THREE.Vector2(0.36, 1.7),
      new THREE.Vector2(0.52, 0.5),
      new THREE.Vector2(0.58, -1.45),
      new THREE.Vector2(0.42, -2.05),
      new THREE.Vector2(0.0, -2.05),
    ];
    const bodyGeo = h.trackGeo(new THREE.LatheGeometry(profile, 20));
    bodyGeo.rotateX(-Math.PI / 2);
    bodyGeo.scale(1.1, 0.64, 1.0);
    h.group.add(new THREE.Mesh(bodyGeo, hullMat));

    // 2. Dark obsidian nose spine & recessed cockpit canopy
    const canopyGeo = h.trackGeo(new THREE.CapsuleGeometry(0.28, 0.95, 8, 14));
    canopyGeo.rotateX(Math.PI / 2);
    canopyGeo.scale(0.95, 0.56, 1.0);
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.set(0, 0.34, -0.95);
    h.group.add(canopy);

    // 3. Aggressive swept interceptor wings
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0.7);
    wingShape.lineTo(0.85, 0.1);
    wingShape.lineTo(2.95, -0.95);
    wingShape.lineTo(2.78, -1.68);
    wingShape.lineTo(0.75, -1.48);
    wingShape.lineTo(-0.75, -1.48);
    wingShape.lineTo(-2.78, -1.68);
    wingShape.lineTo(-2.95, -0.95);
    wingShape.lineTo(-0.85, 0.1);
    wingShape.closePath();

    const wingGeo = h.trackGeo(
      new THREE.ExtrudeGeometry(wingShape, {
        depth: 0.09,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 2,
      }),
    );
    wingGeo.rotateX(-Math.PI / 2);
    const wings = new THREE.Mesh(wingGeo, carbonMat);
    wings.position.set(0, -0.1, 0);
    h.group.add(wings);

    // 4. Twin wing-mounted warp nacelles + glowing amber intake collars
    const nacGeo = h.trackGeo(new THREE.CapsuleGeometry(0.26, 1.75, 8, 16));
    nacGeo.rotateX(Math.PI / 2);
    const intakeRingGeo = h.trackGeo(new THREE.TorusGeometry(0.26, 0.055, 8, 20));
    const finGeo = h.trackGeo(new THREE.BoxGeometry(0.08, 0.92, 0.85));

    for (const side of [-1, 1]) {
      const nac = new THREE.Mesh(nacGeo, hullMat);
      nac.position.set(side * 1.55, 0.02, 0.82);
      h.group.add(nac);

      const intake = new THREE.Mesh(intakeRingGeo, amberGlowMat);
      intake.position.set(side * 1.55, 0.02, -0.08);
      h.group.add(intake);

      const fin = new THREE.Mesh(finGeo, hullMat);
      fin.position.set(side * 1.55, 0.56, 1.38);
      fin.rotation.z = side * -0.26;
      h.group.add(fin);

      h.addThruster(side * 1.55, 0.02, 1.85, 1.08);
    }
    // Center boost thruster
    h.addThruster(0, -0.02, 2.02, 0.92);

    // Dorsal amber racing accent strip
    const stripGeo = h.trackGeo(new THREE.BoxGeometry(0.12, 0.04, 1.9));
    const strip = new THREE.Mesh(stripGeo, amberGlowMat);
    strip.position.set(0, 0.39, 0.72);
    h.group.add(strip);

    // Nav lights
    const navGeo = h.trackGeo(new THREE.SphereGeometry(0.07, 8, 8));
    const port = new THREE.Mesh(navGeo, h.trackMat(new THREE.MeshBasicMaterial({ color: 0xff4d4f })));
    port.position.set(-2.9, -0.06, 1.3);
    const stbd = new THREE.Mesh(navGeo, h.trackMat(new THREE.MeshBasicMaterial({ color: 0x34d399 })));
    stbd.position.set(2.9, -0.06, 1.3);
    h.group.add(port, stbd);
    h.navLights.push(port, stbd);
  });
}

/** Tier 3: Science Cruiser — Twin-hulled deep-space laboratory & sensor vessel */
function createScienceCruiser(): SpaceShuttleRig {
  return buildCustomShipRig(0x34d399, 0xd1fae5, (h) => {
    const hullWhite = h.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        roughness: 0.38,
        metalness: 0.42,
      }),
    );
    const slateArmor = h.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.72,
        metalness: 0.36,
      }),
    );
    const emeraldGlow = h.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x10b981,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.45,
      }),
    );
    const goldDishMat = h.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        roughness: 0.22,
        metalness: 0.9,
      }),
    );
    const glassMat = h.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x064e3b,
        roughness: 0.08,
        metalness: 0.75,
        clearcoat: 1.0,
      }),
    );

    // 1. Primary elongated expedition command spine
    const spineGeo = h.trackGeo(new THREE.BoxGeometry(1.1, 0.76, 3.85));
    const spine = new THREE.Mesh(spineGeo, hullWhite);
    h.group.add(spine);

    // Forward command dome & observation deck
    const bowGeo = h.trackGeo(new THREE.SphereGeometry(0.58, 18, 14));
    bowGeo.scale(1.05, 0.72, 1.45);
    const bow = new THREE.Mesh(bowGeo, hullWhite);
    bow.position.set(0, 0.04, -2.02);
    h.group.add(bow);

    const visorGeo = h.trackGeo(new THREE.SphereGeometry(0.48, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55));
    visorGeo.rotateX(-Math.PI * 0.36);
    visorGeo.scale(1.08, 0.52, 1.0);
    const visor = new THREE.Mesh(visorGeo, glassMat);
    visor.position.set(0, 0.36, -1.96);
    h.group.add(visor);

    // 2. Twin outboard cylindrical pressurized science laboratory pods
    const podGeo = h.trackGeo(new THREE.CapsuleGeometry(0.42, 2.25, 10, 18));
    podGeo.rotateX(Math.PI / 2);
    const bridgeStrutGeo = h.trackGeo(new THREE.BoxGeometry(3.2, 0.24, 0.85));
    const midStrut = new THREE.Mesh(bridgeStrutGeo, slateArmor);
    midStrut.position.set(0, 0.0, 0.15);
    h.group.add(midStrut);

    const aftStrut = new THREE.Mesh(bridgeStrutGeo, slateArmor);
    aftStrut.position.set(0, 0.0, 1.35);
    h.group.add(aftStrut);

    const labStripeGeo = h.trackGeo(new THREE.BoxGeometry(0.08, 0.12, 2.0));
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(podGeo, hullWhite);
      pod.position.set(side * 1.65, 0.02, 0.45);
      h.group.add(pod);

      const stripe = new THREE.Mesh(labStripeGeo, emeraldGlow);
      stripe.position.set(side * 2.07, 0.04, 0.45);
      h.group.add(stripe);

      // Heavy outer cruise engines
      h.addThruster(side * 1.65, 0.02, 2.02, 1.18);
    }

    // 3. Dorsal Deep-Spectrum Parabolic Sensor Dish (rotates slowly!)
    const dishMount = new THREE.Group();
    dishMount.position.set(0, 0.65, -0.35);
    const dishGeo = h.trackGeo(new THREE.SphereGeometry(0.55, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.42));
    dishGeo.rotateX(Math.PI * 0.72);
    const dish = new THREE.Mesh(dishGeo, goldDishMat);
    const mastGeo = h.trackGeo(new THREE.CylinderGeometry(0.07, 0.11, 0.42, 10));
    const mast = new THREE.Mesh(mastGeo, slateArmor);
    mast.position.y = -0.18;
    dishMount.add(mast, dish);
    h.group.add(dishMount);

    // 4. Aft dual warp coil arc
    const arcGeo = h.trackGeo(new THREE.TorusGeometry(1.15, 0.11, 10, 28, Math.PI));
    const arc = new THREE.Mesh(arcGeo, emeraldGlow);
    arc.position.set(0, 0.2, 1.35);
    h.group.add(arc);

    h.addThruster(0, 0.02, 2.0, 1.0);

    // Nav lights
    const navGeo = h.trackGeo(new THREE.SphereGeometry(0.075, 8, 8));
    const port = new THREE.Mesh(navGeo, h.trackMat(new THREE.MeshBasicMaterial({ color: 0xff4d4f })));
    port.position.set(-2.12, 0.02, -0.75);
    const stbd = new THREE.Mesh(navGeo, h.trackMat(new THREE.MeshBasicMaterial({ color: 0x34d399 })));
    stbd.position.set(2.12, 0.02, -0.75);
    h.group.add(port, stbd);
    h.navLights.push(port, stbd);

    h.onAnimateExtra = (time) => {
      dishMount.rotation.y = Math.sin(time * 0.85) * 0.65;
    };
  });
}

/** Tier 4: Heavy Starliner — Tri-Ring Interstellar Flagship */
function createHeavyStarliner(): SpaceShuttleRig {
  return buildCustomShipRig(0xa855f7, 0xf3e8ff, (h) => {
    const pearlHull = h.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.28,
        metalness: 0.56,
      }),
    );
    const obsidianTrim = h.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x181826,
        roughness: 0.68,
        metalness: 0.42,
      }),
    );
    const violetCoil = h.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc084fc,
        emissive: 0x9333ea,
        emissiveIntensity: 1.05,
        roughness: 0.2,
        metalness: 0.72,
      }),
    );
    const cyanBridge = h.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x0f172a,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.32,
        roughness: 0.06,
        metalness: 0.85,
        clearcoat: 1.0,
      }),
    );

    // 1. Majestic sculpted Starliner fuselage
    const profile = [
      new THREE.Vector2(0.0, 3.25),
      new THREE.Vector2(0.32, 2.9),
      new THREE.Vector2(0.62, 2.2),
      new THREE.Vector2(0.8, 1.15),
      new THREE.Vector2(0.84, -1.6),
      new THREE.Vector2(0.68, -2.35),
      new THREE.Vector2(0.0, -2.35),
    ];
    const hullGeo = h.trackGeo(new THREE.LatheGeometry(profile, 26));
    hullGeo.rotateX(-Math.PI / 2);
    hullGeo.scale(1.12, 0.76, 1.0);
    h.group.add(new THREE.Mesh(hullGeo, pearlHull));

    // Panoramic starliner bridge crown
    const bridgeGeo = h.trackGeo(new THREE.SphereGeometry(0.6, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5));
    bridgeGeo.rotateX(-Math.PI * 0.34);
    bridgeGeo.scale(1.15, 0.54, 1.2);
    const bridge = new THREE.Mesh(bridgeGeo, cyanBridge);
    bridge.position.set(0, 0.46, -1.55);
    h.group.add(bridge);

    // 2. Three Iconic Concentric Counter-Rotating Alcubierre Warp Rings!
    const warpRings: THREE.Mesh[] = [];
    const ringSpecs: Array<{ r: number; tube: number; z: number }> = [
      { r: 1.72, tube: 0.13, z: 0.15 },
      { r: 1.98, tube: 0.14, z: 0.92 },
      { r: 1.62, tube: 0.12, z: 1.68 },
    ];
    for (let i = 0; i < ringSpecs.length; i++) {
      const rs = ringSpecs[i];
      const outerRGeo = h.trackGeo(new THREE.TorusGeometry(rs.r, rs.tube, 12, 42));
      const ring = new THREE.Mesh(outerRGeo, i === 1 ? pearlHull : obsidianTrim);
      ring.position.z = rs.z;

      const innerCoilGeo = h.trackGeo(new THREE.TorusGeometry(rs.r - 0.11, 0.055, 8, 42));
      const coil = new THREE.Mesh(innerCoilGeo, violetCoil);
      ring.add(coil);

      h.group.add(ring);
      warpRings.push(ring);
    }

    // 3. Structural Wing Pylons holding the Warp Rings & Twin Cryo-Propellant Pods
    const pylonGeo = h.trackGeo(new THREE.BoxGeometry(3.8, 0.18, 1.65));
    const pylon = new THREE.Mesh(pylonGeo, obsidianTrim);
    pylon.position.set(0, 0, 0.9);
    h.group.add(pylon);

    const cryoPodGeo = h.trackGeo(new THREE.CapsuleGeometry(0.32, 1.6, 8, 14));
    cryoPodGeo.rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(cryoPodGeo, pearlHull);
      pod.position.set(side * 2.1, 0, 0.85);
      h.group.add(pod);

      // Quad outer + inner Star-Drive thruster bells
      h.addThruster(side * 2.1, 0, 1.98, 1.15);
      h.addThruster(side * 0.42, 0.02, 2.38, 1.12);
    }

    // Nav lights
    const navGeo = h.trackGeo(new THREE.SphereGeometry(0.08, 8, 8));
    const port = new THREE.Mesh(navGeo, h.trackMat(new THREE.MeshBasicMaterial({ color: 0xff4d4f })));
    port.position.set(-2.45, 0, 0.4);
    const stbd = new THREE.Mesh(navGeo, h.trackMat(new THREE.MeshBasicMaterial({ color: 0x34d399 })));
    stbd.position.set(2.45, 0, 0.4);
    h.group.add(port, stbd);
    h.navLights.push(port, stbd);

    h.onAnimateExtra = (time, thrust, warp) => {
      const spin = 0.45 + thrust * 1.4 + warp * 4.5;
      warpRings[0].rotation.z = time * spin;
      warpRings[1].rotation.z = -time * spin * 0.78;
      warpRings[2].rotation.z = time * spin * 1.15;
    };
  });
}

/**
 * Factory building the live 3D spacecraft model for any of the 4 shipyard tiers.
 */
export function createShipRig(shipClassId: ShipClassId): SpaceShuttleRig {
  switch (shipClassId) {
    case 'deep-interceptor':
      return createDeepInterceptor();
    case 'science-cruiser':
      return createScienceCruiser();
    case 'heavy-starliner':
      return createHeavyStarliner();
    case 'explorer-shuttle':
    default:
      return createSpaceShuttle();
  }
}
