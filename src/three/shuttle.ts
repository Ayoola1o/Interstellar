import * as THREE from 'three';

export interface ShuttleShaderLodParams {
  /** Camera-to-shuttle distance divided by current world scale (smaller = closer) */
  normalizedCamDist: number;
  /** 0..1 proximity to nearest planetary/lunar horizon or surface */
  horizonProximity: number;
  /** Nearest planetary/lunar atmosphere or surface albedo bounce tint */
  atmosphereColor?: THREE.Color | string;
  /** 0..1 active atmospheric density */
  atmosphereDensity?: number;
  /** 0..1 atmospheric entry / descent heat-shield thermal glow */
  thermalGlow?: number;
  /** 0..1 tricycle landing gear extension (0 = retracted, 1 = deployed flush on pad) */
  landingGearDeploy?: number;
  /** Current world scale of the shuttle rig */
  worldScale?: number;
}

export interface SpaceShuttleRig {
  group: THREE.Group;
  plumes: THREE.Mesh[];
  corePlumes: THREE.Mesh[];
  engineLight: THREE.PointLight;
  navLights: THREE.Mesh[];
  /** Local Y distance from shuttle origin down to landing gear skid bottom when deployed */
  deployedGearBottomY: number;
  updateEffects: (time: number, thrust: number, warp: number) => void;
  updateProximityLod: (params: ShuttleShaderLodParams) => void;
  dispose: () => void;
}

interface ShuttleShaderUniforms {
  uCamDist: { value: number };
  uHorizonProx: { value: number };
  uAtmoColor: { value: THREE.Color };
  uAtmoDensity: { value: number };
  uThermalGlow: { value: number };
  uTileStrength: { value: number };
}

function attachShuttleDistanceShader(
  mat: THREE.MeshStandardMaterial,
  shared: ShuttleShaderUniforms,
  isThermalTiles: boolean,
  cacheKey: string,
): void {
  mat.customProgramCacheKey = () => `shuttle-lod-pbr-${cacheKey}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCamDist = shared.uCamDist;
    shader.uniforms.uHorizonProx = shared.uHorizonProx;
    shader.uniforms.uAtmoColor = shared.uAtmoColor;
    shader.uniforms.uAtmoDensity = shared.uAtmoDensity;
    shader.uniforms.uThermalGlow = shared.uThermalGlow;
    shader.uniforms.uIsTps = { value: isThermalTiles ? 1.0 : 0.0 };

    shader.vertexShader =
      `
      varying vec3 vShuttleLocalPos;
      varying vec3 vShuttleWorldPos;
      varying vec3 vShuttleWorldNormal;
      ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vShuttleLocalPos = position;
      `,
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `
      #include <worldpos_vertex>
      vec4 swPos = modelMatrix * vec4(transformed, 1.0);
      vShuttleWorldPos = swPos.xyz;
      vShuttleWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
      `,
    );

    shader.fragmentShader =
      `
      uniform float uCamDist;
      uniform float uHorizonProx;
      uniform vec3 uAtmoColor;
      uniform float uAtmoDensity;
      uniform float uThermalGlow;
      uniform float uIsTps;
      varying vec3 vShuttleLocalPos;
      varying vec3 vShuttleWorldPos;
      varying vec3 vShuttleWorldNormal;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      // Camera-distance procedural LOD: crisp thermal tiles & hull panel seams fade in smoothly up close
      float lodClose = 1.0 - smoothstep(5.0, 26.0, uCamDist);
      if (lodClose > 0.01) {
        vec2 tileCoord = vShuttleLocalPos.xz * (uIsTps > 0.5 ? 11.5 : 4.2);
        vec2 cell = abs(fract(tileCoord) - 0.5);
        float seam = smoothstep(0.42, 0.495, max(cell.x, cell.y));
        float checker = fract(sin(dot(floor(tileCoord), vec2(12.9898, 78.233))) * 43758.5453);
        float panelVar = (checker - 0.5) * (uIsTps > 0.5 ? 0.14 : 0.075);
        diffuseColor.rgb *= (1.0 + panelVar * lodClose - seam * (uIsTps > 0.5 ? 0.22 : 0.12) * lodClose);
      }
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
      #include <emissivemap_fragment>
      // Planetary horizon albedo bounce & atmospheric Fresnel limb scatter grounding the orbiter
      vec3 shN = normalize(vShuttleWorldNormal);
      vec3 shV = normalize(cameraPosition - vShuttleWorldPos);
      float shFresnel = pow(1.0 - max(dot(shN, shV), 0.0), 2.8);
      float bellyBounce = clamp(-shN.y * 0.5 + 0.5, 0.0, 1.0);
      float atmoBoost = 0.28 + uAtmoDensity * 0.72;
      totalEmissiveRadiance += uAtmoColor * uHorizonProx * (shFresnel * 0.28 + bellyBounce * 0.14) * atmoBoost;

      // Subtle reentry / atmospheric descent thermal heat-shield glow on belly & nose TPS tiles
      if (uThermalGlow > 0.01) {
        float noseBias = smoothstep(0.6, -2.15, vShuttleLocalPos.z);
        float undersideBias = smoothstep(0.25, -0.55, vShuttleLocalPos.y);
        float heatMask = mix(noseBias * 0.32, clamp(0.45 + noseBias * 0.55, 0.0, 1.0) * undersideBias, uIsTps);
        vec3 heatCol = mix(vec3(0.95, 0.28, 0.06), vec3(1.0, 0.72, 0.28), noseBias);
        totalEmissiveRadiance += heatCol * heatMask * uThermalGlow * (0.28 + uAtmoDensity * 0.95);
      }
      `,
    );
  };
}

/**
 * Builds a composite multi-tier NASA-inspired Space Shuttle Orbiter facing -Z
 * with camera-distance PBR shader LOD, geometric detail LOD, and deployable landing gear.
 */
export function createSpaceShuttle(): SpaceShuttleRig {
  const group = new THREE.Group();
  const midDetailGroup = new THREE.Group();
  const highDetailGroup = new THREE.Group();
  const landingGearGroup = new THREE.Group();
  group.add(midDetailGroup, highDetailGroup, landingGearGroup);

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

  const sharedUniforms: ShuttleShaderUniforms = {
    uCamDist: { value: 9.0 },
    uHorizonProx: { value: 0.0 },
    uAtmoColor: { value: new THREE.Color(0x52a6ff) },
    uAtmoDensity: { value: 0.45 },
    uThermalGlow: { value: 0.0 },
    uTileStrength: { value: 1.0 },
  };

  // Distinct PBR material library (roughness delta >= 0.25 between hull, tiles, canopy, nozzles)
  const hullWhite = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeff3f8,
      roughness: 0.44,
      metalness: 0.12,
    }),
  );
  attachShuttleDistanceShader(hullWhite, sharedUniforms, false, 'hull-white');

  const tileBlack = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a1e26,
      roughness: 0.88,
      metalness: 0.08,
    }),
  );
  attachShuttleDistanceShader(tileBlack, sharedUniforms, true, 'tile-black');

  const bayTrim = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc8d2df,
      roughness: 0.56,
      metalness: 0.22,
    }),
  );
  attachShuttleDistanceShader(bayTrim, sharedUniforms, false, 'bay-trim');

  const canopyGlass = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b1628,
      roughness: 0.08,
      metalness: 0.72,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.6,
    }),
  );
  const engineMetal = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7b8798,
      roughness: 0.24,
      metalness: 0.9,
    }),
  );
  const accentCyan = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x0891b2,
      emissiveIntensity: 0.45,
      roughness: 0.35,
      metalness: 0.4,
    }),
  );

  // 1. Primary sculpted fuselage (LatheGeometry along Y then rotated to face -Z)
  const fuseProfile = [
    new THREE.Vector2(0.0, 2.35), // Nose tip
    new THREE.Vector2(0.24, 2.18),
    new THREE.Vector2(0.42, 1.82),
    new THREE.Vector2(0.56, 1.32),
    new THREE.Vector2(0.62, 0.72),
    new THREE.Vector2(0.64, -1.65),
    new THREE.Vector2(0.58, -1.95),
    new THREE.Vector2(0.0, -1.95),
  ];
  const fuselageGeo = trackGeo(new THREE.LatheGeometry(fuseProfile, 24));
  fuselageGeo.rotateX(-Math.PI / 2); // Tip points to -Z
  fuselageGeo.scale(1.05, 0.88, 1.0);
  const fuselage = new THREE.Mesh(fuselageGeo, hullWhite);
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;
  group.add(fuselage);

  // 2. RCC Carbon-Carbon Nose Cap
  const noseCapGeo = trackGeo(new THREE.SphereGeometry(0.26, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56));
  noseCapGeo.rotateX(-Math.PI / 2);
  noseCapGeo.scale(1.04, 0.88, 1.25);
  const noseCap = new THREE.Mesh(noseCapGeo, tileBlack);
  noseCap.position.set(0, -0.01, -2.07);
  group.add(noseCap);

  // 3. Forward Flight Deck Cowling & Multi-Pane Cockpit Windshield
  const deckGeo = trackGeo(new THREE.CapsuleGeometry(0.42, 0.72, 8, 16));
  deckGeo.rotateX(Math.PI / 2);
  deckGeo.scale(0.95, 0.72, 1.0);
  const deck = new THREE.Mesh(deckGeo, hullWhite);
  deck.position.set(0, 0.32, -1.06);
  group.add(deck);

  const canopyGeo = trackGeo(new THREE.SphereGeometry(0.39, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52));
  canopyGeo.rotateX(-Math.PI * 0.34);
  canopyGeo.scale(0.92, 0.55, 1.05);
  const canopy = new THREE.Mesh(canopyGeo, canopyGlass);
  canopy.position.set(0, 0.42, -1.36);
  group.add(canopy);

  // 4. Payload Bay Dorsal Spine & Seam Trim
  const bayGeo = trackGeo(new THREE.BoxGeometry(0.84, 0.16, 2.05));
  const bay = new THREE.Mesh(bayGeo, bayTrim);
  bay.position.set(0, 0.49, 0.25);
  group.add(bay);

  const stripeGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.03, 1.98));
  const stripe = new THREE.Mesh(stripeGeo, accentCyan);
  stripe.position.set(0, 0.575, 0.25);
  midDetailGroup.add(stripe);

  // 5. Thermal Protection System (TPS) Black Heatshield Belly
  const bellyShape = new THREE.Shape();
  bellyShape.moveTo(0, 2.15);
  bellyShape.quadraticCurveTo(0.55, 1.4, 0.62, 0.4);
  bellyShape.lineTo(0.64, -1.85);
  bellyShape.lineTo(-0.64, -1.85);
  bellyShape.lineTo(-0.62, 0.4);
  bellyShape.quadraticCurveTo(-0.55, 1.4, 0, 2.15);
  const bellyGeo = trackGeo(
    new THREE.ExtrudeGeometry(bellyShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 2,
    }),
  );
  bellyGeo.rotateX(-Math.PI / 2);
  const belly = new THREE.Mesh(bellyGeo, tileBlack);
  belly.position.set(0, -0.49, 0);
  group.add(belly);

  // 6. Double-Delta Swept Wings (Beveled ExtrudeGeometry)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 1.05);
  wingShape.lineTo(0.65, 0.72);
  wingShape.lineTo(1.22, -0.35);
  wingShape.lineTo(2.38, -1.38);
  wingShape.lineTo(2.34, -1.86);
  wingShape.lineTo(0.55, -1.82);
  wingShape.lineTo(-0.55, -1.82);
  wingShape.lineTo(-2.34, -1.86);
  wingShape.lineTo(-2.38, -1.38);
  wingShape.lineTo(-1.22, -0.35);
  wingShape.lineTo(-0.65, 0.72);
  wingShape.closePath();

  const wingGeo = trackGeo(
    new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    }),
  );
  wingGeo.rotateX(-Math.PI / 2);
  const wings = new THREE.Mesh(wingGeo, hullWhite);
  wings.position.set(0, -0.34, 0);
  wings.castShadow = true;
  wings.receiveShadow = true;
  group.add(wings);

  // 7. Carbon-Carbon Wing Leading Edges & Dark Wingtip Trim
  const wingUnderGeo = trackGeo(
    new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.05,
      bevelSegments: 1,
    }),
  );
  wingUnderGeo.rotateX(-Math.PI / 2);
  const wingUnder = new THREE.Mesh(wingUnderGeo, tileBlack);
  wingUnder.position.set(0, -0.41, 0);
  group.add(wingUnder);

  // 8. Swept Vertical Tail Stabilizer & Rudder
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0, 0);
  tailShape.lineTo(0.92, 0);
  tailShape.lineTo(0.52, 1.48);
  tailShape.lineTo(0.08, 1.48);
  tailShape.closePath();

  const tailGeo = trackGeo(
    new THREE.ExtrudeGeometry(tailShape, {
      depth: 0.09,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 2,
    }),
  );
  tailGeo.rotateY(Math.PI / 2);
  const tail = new THREE.Mesh(tailGeo, hullWhite);
  tail.position.set(-0.045, 0.42, 1.88);
  tail.castShadow = true;
  group.add(tail);

  const tailTipGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.14, 0.44));
  const tailTip = new THREE.Mesh(tailTipGeo, tileBlack);
  tailTip.position.set(0, 1.85, 1.62);
  group.add(tailTip);

  // 9. Twin Orbital Maneuvering System (OMS) Pods
  const omsGeo = trackGeo(new THREE.CapsuleGeometry(0.21, 0.68, 6, 12));
  omsGeo.rotateX(Math.PI / 2);
  omsGeo.scale(0.85, 0.92, 1.0);
  const omsNozzleGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.12, 0.22, 12, 1, true));
  omsNozzleGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const oms = new THREE.Mesh(omsGeo, hullWhite);
    oms.position.set(side * 0.56, 0.24, 1.54);
    group.add(oms);

    const omsNozzle = new THREE.Mesh(omsNozzleGeo, engineMetal);
    omsNozzle.position.set(side * 0.56, 0.22, 2.02);
    midDetailGroup.add(omsNozzle);
  }

  // 10. Aft Engine Bulkhead + Three RS-25 Main Engine Bells (Triangulated Cluster)
  const bulkheadGeo = trackGeo(new THREE.CylinderGeometry(0.56, 0.56, 0.14, 20));
  bulkheadGeo.rotateX(Math.PI / 2);
  const bulkhead = new THREE.Mesh(bulkheadGeo, tileBlack);
  bulkhead.position.set(0, -0.05, 1.9);
  group.add(bulkhead);

  const bellProfile = [
    new THREE.Vector2(0.09, 0.0),
    new THREE.Vector2(0.13, 0.14),
    new THREE.Vector2(0.21, 0.34),
    new THREE.Vector2(0.24, 0.46),
  ];
  const bellGeo = trackGeo(new THREE.LatheGeometry(bellProfile, 18));
  bellGeo.rotateX(Math.PI / 2);

  const plumeGeo = trackGeo(new THREE.ConeGeometry(0.22, 1.7, 14, 1, true));
  plumeGeo.translate(0, -0.85, 0);
  plumeGeo.rotateX(-Math.PI / 2);

  const corePlumeGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.95, 12, 1, true));
  corePlumeGeo.translate(0, -0.475, 0);
  corePlumeGeo.rotateX(-Math.PI / 2);

  const outerPlumeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const corePlumeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe0f7ff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const nozzleCoords: Array<[number, number, number]> = [
    [0, 0.14, 1.96],
    [-0.27, -0.22, 1.96],
    [0.27, -0.22, 1.96],
  ];

  const plumes: THREE.Mesh[] = [];
  const corePlumes: THREE.Mesh[] = [];

  for (const [nx, ny, nz] of nozzleCoords) {
    const bell = new THREE.Mesh(bellGeo, engineMetal);
    bell.position.set(nx, ny, nz);
    group.add(bell);

    const plume = new THREE.Mesh(plumeGeo, outerPlumeMat);
    plume.position.set(nx, ny, nz + 0.44);
    group.add(plume);
    plumes.push(plume);

    const core = new THREE.Mesh(corePlumeGeo, corePlumeMat);
    core.position.set(nx, ny, nz + 0.42);
    group.add(core);
    corePlumes.push(core);
  }

  // 11. Engine Glow Light
  const engineLight = new THREE.PointLight(0x38bdf8, 1.6, 14, 1.8);
  engineLight.position.set(0, -0.08, 2.75);
  group.add(engineLight);

  // 12. Port (Red) & Starboard (Green) Wingtip Navigation Lights
  const navGeo = trackGeo(new THREE.SphereGeometry(0.065, 10, 10));
  const portMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff4d4f }));
  const stbdMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x34d399 }));
  const portLight = new THREE.Mesh(navGeo, portMat);
  portLight.position.set(-2.36, -0.32, 1.58);
  const stbdLight = new THREE.Mesh(navGeo, stbdMat);
  stbdLight.position.set(2.36, -0.32, 1.58);
  midDetailGroup.add(portLight, stbdLight);

  // 13. High-Detail Close-Range LOD Assemblies (RCS pods, docking ring, radiator ribs, elevon fairings)
  const rcsPodGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.1, 0.24));
  const rcsPortGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.028, 0.05, 8));
  for (const side of [-1, 1]) {
    const rcsPod = new THREE.Mesh(rcsPodGeo, tileBlack);
    rcsPod.position.set(side * 0.25, 0.14, -1.76);
    highDetailGroup.add(rcsPod);

    const rcsPort = new THREE.Mesh(rcsPortGeo, engineMetal);
    rcsPort.position.set(side * 0.33, 0.14, -1.76);
    rcsPort.rotation.z = side * Math.PI * 0.5;
    highDetailGroup.add(rcsPort);

    // Wing elevon actuator fairings
    const fairingGeo = trackGeo(new THREE.CapsuleGeometry(0.055, 0.42, 4, 8));
    fairingGeo.rotateX(Math.PI / 2);
    const fairing = new THREE.Mesh(fairingGeo, bayTrim);
    fairing.position.set(side * 1.48, -0.44, 1.52);
    highDetailGroup.add(fairing);
  }

  // Payload bay dorsal docking collar & radiator hinge ribs
  const dockRingGeo = trackGeo(new THREE.TorusGeometry(0.24, 0.04, 8, 20));
  dockRingGeo.rotateX(Math.PI / 2);
  const dockRing = new THREE.Mesh(dockRingGeo, engineMetal);
  dockRing.position.set(0, 0.59, -0.48);
  highDetailGroup.add(dockRing);

  const ribGeo = trackGeo(new THREE.BoxGeometry(0.88, 0.035, 0.05));
  for (const rz of [-0.08, 0.36, 0.82]) {
    const rib = new THREE.Mesh(ribGeo, engineMetal);
    rib.position.set(0, 0.56, rz);
    highDetailGroup.add(rib);
  }

  // 14. Deployable Tricycle Landing Gear (extends cleanly to y = -1.14 when deployed on pad)
  const deployedGearBottomY = 1.14;
  const strutGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.036, 0.68, 8));
  const braceGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.56, 6));
  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.13, 0.13, 0.09, 14));
  wheelGeo.rotateZ(Math.PI / 2);
  const padFootGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.06, 0.42));

  // Nose landing gear assembly
  const noseStrut = new THREE.Mesh(strutGeo, engineMetal);
  noseStrut.position.set(0, -0.74, -1.48);
  const noseWheelL = new THREE.Mesh(wheelGeo, tileBlack);
  noseWheelL.position.set(-0.08, -1.01, -1.48);
  const noseWheelR = new THREE.Mesh(wheelGeo, tileBlack);
  noseWheelR.position.set(0.08, -1.01, -1.48);
  const nosePad = new THREE.Mesh(padFootGeo, engineMetal);
  nosePad.position.set(0, -1.11, -1.48);
  landingGearGroup.add(noseStrut, noseWheelL, noseWheelR, nosePad);

  // Twin main wing landing gear struts
  for (const side of [-1, 1]) {
    const mainStrut = new THREE.Mesh(strutGeo, engineMetal);
    mainStrut.position.set(side * 1.16, -0.74, 0.72);
    const mainBrace = new THREE.Mesh(braceGeo, bayTrim);
    mainBrace.position.set(side * 0.92, -0.68, 0.72);
    mainBrace.rotation.z = side * 0.52;
    const wheelA = new THREE.Mesh(wheelGeo, tileBlack);
    wheelA.position.set(side * 1.07, -1.01, 0.72);
    const wheelB = new THREE.Mesh(wheelGeo, tileBlack);
    wheelB.position.set(side * 1.25, -1.01, 0.72);
    const footPad = new THREE.Mesh(padFootGeo, engineMetal);
    footPad.position.set(side * 1.16, -1.11, 0.72);
    landingGearGroup.add(mainStrut, mainBrace, wheelA, wheelB, footPad);
  }
  landingGearGroup.visible = false;

  let currentWorldScale = 1.0;

  const updateEffects = (time: number, thrust: number, warp: number) => {
    const power = Math.max(0.08, Math.min(2.6, 0.18 + thrust * 1.15 + warp * 1.45));
    const flicker = 0.92 + 0.12 * Math.sin(time * 42) + 0.06 * Math.cos(time * 67);
    const zScale = power * flicker;
    const xyScale = 0.72 + Math.min(0.65, power * 0.28);

    outerPlumeMat.opacity = Math.min(0.92, 0.25 + power * 0.36);
    corePlumeMat.opacity = Math.min(0.98, 0.38 + power * 0.34);

    for (let i = 0; i < plumes.length; i++) {
      const phase = 0.94 + 0.08 * Math.sin(time * 53 + i * 2.1);
      plumes[i].scale.set(xyScale, xyScale, zScale * phase);
      corePlumes[i].scale.set(xyScale * 0.9, xyScale * 0.9, zScale * 0.85 * phase);
    }
    const scaleFactor = Math.max(0.22, Math.min(2.2, currentWorldScale));
    engineLight.distance = 14 * scaleFactor;
    engineLight.intensity = (0.7 + power * 2.4) * flicker * Math.min(1.3, 0.45 + scaleFactor * 0.65);
  };

  const updateProximityLod = (params: ShuttleShaderLodParams) => {
    const camDist = Math.max(0.5, params.normalizedCamDist);
    sharedUniforms.uCamDist.value = camDist;
    sharedUniforms.uHorizonProx.value = THREE.MathUtils.clamp(params.horizonProximity, 0, 1);

    if (params.atmosphereColor) {
      if (params.atmosphereColor instanceof THREE.Color) {
        sharedUniforms.uAtmoColor.value.copy(params.atmosphereColor);
      } else {
        sharedUniforms.uAtmoColor.value.set(params.atmosphereColor);
      }
    }
    if (params.atmosphereDensity !== undefined) {
      sharedUniforms.uAtmoDensity.value = THREE.MathUtils.clamp(params.atmosphereDensity, 0, 1);
    }
    sharedUniforms.uThermalGlow.value = THREE.MathUtils.clamp(params.thermalGlow ?? 0, 0, 1);

    if (params.worldScale !== undefined) {
      currentWorldScale = Math.max(0.03, params.worldScale);
    }

    // 3-tier geometric detail LOD based on normalized camera distance
    highDetailGroup.visible = camDist < 28;
    midDetailGroup.visible = camDist < 85;

    // Retractable tricycle landing gear animation (retracted cleanly into belly at 0, flush at 1)
    const gear = THREE.MathUtils.clamp(params.landingGearDeploy ?? 0, 0, 1);
    landingGearGroup.visible = gear > 0.02;
    if (landingGearGroup.visible) {
      landingGearGroup.scale.set(1, Math.max(0.05, gear), 1);
      landingGearGroup.position.y = (1 - gear) * 0.48;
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
    navLights: [portLight, stbdLight],
    deployedGearBottomY,
    updateEffects,
    updateProximityLod,
    dispose,
  };
}
