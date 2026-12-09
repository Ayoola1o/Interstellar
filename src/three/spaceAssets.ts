import * as THREE from 'three';
import {
  DEEP_SPACE_BOUNDARIES,
  DeepSpaceProbeData,
  EARTH_SATELLITE_SHELLS,
  HELIOPAUSE_MARKER,
} from '../data/spaceMissions';

export interface EarthSatelliteRig {
  group: THREE.Group;
  update: (dt: number) => void;
  setVisible: (visible: boolean) => void;
  highlightShell: (shellId: 'leo' | 'meo' | 'geo' | 'l2' | null) => void;
  dispose: () => void;
}

export interface DeepSpaceProbeRig {
  data: DeepSpaceProbeData;
  group: THREE.Group;
  worldPos: THREE.Vector3;
  trajectoryLine: THREE.Line;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

export interface HeliospherePulseRig {
  group: THREE.Group;
  heliopausePos: THREE.Vector3;
  update: (elapsed: number) => void;
  setVisible: (visible: boolean) => void;
  triggerBurst: (elapsed: number) => void;
  dispose: () => void;
}

function createOrbitLoop(radius: number, color: string, opacity: number, segs = 96): THREE.LineLoop {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  return new THREE.LineLoop(geo, mat);
}

/**
 * Builds Earth's 3D LEO, MEO, GEO, and L2 satellite orbital bands with animated
 * instanced constellations + a miniature International Space Station in LEO.
 */
export function createEarthSatelliteSystem(earthRadius: number): EarthSatelliteRig {
  const group = new THREE.Group();
  const disposables: Array<() => void> = [];

  const leoGroup = new THREE.Group();
  const meoGroup = new THREE.Group();
  const geoGroup = new THREE.Group();
  const l2Group = new THREE.Group();
  group.add(leoGroup, meoGroup, geoGroup, l2Group);

  const shellMats: Record<'leo' | 'meo' | 'geo' | 'l2', THREE.LineBasicMaterial[]> = {
    leo: [],
    meo: [],
    geo: [],
    l2: [],
  };

  const satGeo = new THREE.BoxGeometry(0.16, 0.05, 0.34);
  disposables.push(() => satGeo.dispose());

  // 1. LEO Shell (160 - 2,000 km) — fast multi-inclination rings + ISS + Starlink swarm
  const leoR = earthRadius * EARTH_SATELLITE_SHELLS[0].shellRadiusScale;
  const leoAngles = [0, 0.9, -0.9, 1.48];
  for (const tilt of leoAngles) {
    const loop = createOrbitLoop(leoR, '#38bdf8', 0.36, 84);
    loop.rotation.x = tilt;
    loop.rotation.y = tilt * 1.4;
    leoGroup.add(loop);
    shellMats.leo.push(loop.material as THREE.LineBasicMaterial);
    disposables.push(() => {
      loop.geometry.dispose();
      (loop.material as THREE.Material).dispose();
    });
  }

  // Miniature 3D ISS orbiting in LEO (51.6° inclination)
  const issOrbit = new THREE.Group();
  issOrbit.rotation.z = THREE.MathUtils.degToRad(51.6);
  const issRig = new THREE.Group();
  const issTrussGeo = new THREE.BoxGeometry(0.85, 0.05, 0.06);
  const issSolarGeo = new THREE.BoxGeometry(0.18, 0.02, 0.56);
  const issModGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.36, 8);
  const issWhiteMat = new THREE.MeshStandardMaterial({ color: 0xeaf2ff, metalness: 0.45, roughness: 0.35 });
  const issGoldMat = new THREE.MeshStandardMaterial({
    color: 0xd99b38,
    metalness: 0.65,
    roughness: 0.3,
    emissive: 0x3b2408,
    emissiveIntensity: 0.4,
  });
  const truss = new THREE.Mesh(issTrussGeo, issWhiteMat);
  const mod = new THREE.Mesh(issModGeo, issWhiteMat);
  mod.rotation.x = Math.PI / 2;
  issRig.add(truss, mod);
  for (const sx of [-0.34, -0.18, 0.18, 0.34]) {
    const wing = new THREE.Mesh(issSolarGeo, issGoldMat);
    wing.position.set(sx, 0, 0);
    issRig.add(wing);
  }
  issRig.position.set(leoR, 0, 0);
  issOrbit.add(issRig);
  leoGroup.add(issOrbit);
  disposables.push(() => {
    issTrussGeo.dispose();
    issSolarGeo.dispose();
    issModGeo.dispose();
    issWhiteMat.dispose();
    issGoldMat.dispose();
  });

  // LEO Instanced Satellite Swarm (64 satellites)
  const leoSatMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
  const leoInst = new THREE.InstancedMesh(satGeo, leoSatMat, 64);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 64; i++) {
    const phi = Math.acos(1 - 2 * ((i + 0.5) / 64));
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const r = leoR + ((i % 5) - 2) * 0.12;
    dummy.position.set(
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi),
      r * Math.sin(phi) * Math.sin(theta),
    );
    dummy.lookAt(0, 0, 0);
    dummy.updateMatrix();
    leoInst.setMatrixAt(i, dummy.matrix);
  }
  leoInst.instanceMatrix.needsUpdate = true;
  leoGroup.add(leoInst);
  disposables.push(() => leoSatMat.dispose());

  // 2. MEO Shell (2,000 - 35,786 km) — 3 inclined GPS/Galileo navigation planes
  const meoR = earthRadius * EARTH_SATELLITE_SHELLS[1].shellRadiusScale;
  const meoPlanes = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3];
  const meoSatMat = new THREE.MeshBasicMaterial({ color: 0x6ee7b7 });
  const meoInst = new THREE.InstancedMesh(satGeo, meoSatMat, 24);
  let meoIdx = 0;
  for (const node of meoPlanes) {
    const plane = new THREE.Group();
    plane.rotation.y = node;
    plane.rotation.z = THREE.MathUtils.degToRad(55);
    const loop = createOrbitLoop(meoR, '#34d399', 0.34, 96);
    plane.add(loop);
    meoGroup.add(plane);
    shellMats.meo.push(loop.material as THREE.LineBasicMaterial);
    disposables.push(() => {
      loop.geometry.dispose();
      (loop.material as THREE.Material).dispose();
    });

    const rotQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, node, THREE.MathUtils.degToRad(55)));
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * meoR, 0, Math.sin(a) * meoR).applyQuaternion(rotQ);
      dummy.lookAt(0, 0, 0);
      dummy.scale.setScalar(1.25);
      dummy.updateMatrix();
      meoInst.setMatrixAt(meoIdx++, dummy.matrix);
    }
  }
  meoInst.instanceMatrix.needsUpdate = true;
  meoGroup.add(meoInst);
  disposables.push(() => meoSatMat.dispose());

  // 3. GEO Shell (35,786 km Equatorial) — crisp golden geostationary belt
  const geoR = earthRadius * EARTH_SATELLITE_SHELLS[2].shellRadiusScale;
  const geoLoop = createOrbitLoop(geoR, '#fbbf24', 0.48, 128);
  geoGroup.add(geoLoop);
  shellMats.geo.push(geoLoop.material as THREE.LineBasicMaterial);
  disposables.push(() => {
    geoLoop.geometry.dispose();
    (geoLoop.material as THREE.Material).dispose();
  });

  const geoSatMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  const geoInst = new THREE.InstancedMesh(satGeo, geoSatMat, 18);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * geoR, 0, Math.sin(a) * geoR);
    dummy.lookAt(0, 0, 0);
    dummy.scale.setScalar(1.45);
    dummy.updateMatrix();
    geoInst.setMatrixAt(i, dummy.matrix);
  }
  geoInst.instanceMatrix.needsUpdate = true;
  geoGroup.add(geoInst);
  disposables.push(() => geoSatMat.dispose());

  // 4. Sun-Earth L2 Halo Ring indicator (purple dashed halo beyond GEO)
  const l2R = earthRadius * EARTH_SATELLITE_SHELLS[3].shellRadiusScale;
  const l2Loop = createOrbitLoop(l2R, '#c084fc', 0.24, 128);
  l2Group.add(l2Loop);
  shellMats.l2.push(l2Loop.material as THREE.LineBasicMaterial);
  disposables.push(() => {
    l2Loop.geometry.dispose();
    (l2Loop.material as THREE.Material).dispose();
  });

  return {
    group,
    update(dt: number) {
      leoInst.rotation.y += dt * 0.62;
      leoInst.rotation.x += dt * 0.22;
      issOrbit.rotation.y += dt * 0.85;
      meoGroup.rotation.y += dt * 0.24;
      geoGroup.rotation.y += dt * 0.09;
      l2Group.rotation.y += dt * 0.04;
    },
    setVisible(visible: boolean) {
      group.visible = visible;
    },
    highlightShell(shellId) {
      const shells: Array<'leo' | 'meo' | 'geo' | 'l2'> = ['leo', 'meo', 'geo', 'l2'];
      for (const id of shells) {
        const active = shellId === null || shellId === id;
        const base = id === 'geo' ? 0.52 : id === 'l2' ? 0.28 : 0.38;
        for (const m of shellMats[id]) {
          m.opacity = shellId === id ? 0.92 : active ? base : 0.1;
        }
      }
    },
    dispose() {
      disposables.forEach((fn) => fn());
    },
  };
}

/**
 * Creates a procedural 3D deep space probe (Voyager/Pioneer dish, JWST sunshield & mirror,
 * Parker heat shield, or Juno solar wings) along with its trajectory line from the Sun.
 */
export function createDeepSpaceProbeRig(data: DeepSpaceProbeData): DeepSpaceProbeRig {
  const group = new THREE.Group();
  const disposables: Array<() => void> = [];

  const worldPos = new THREE.Vector3(
    Math.cos(data.sceneAngle) * data.sceneRadius,
    data.sceneElevation,
    Math.sin(data.sceneAngle) * data.sceneRadius,
  );
  group.position.copy(worldPos);

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf4c44e,
    metalness: 0.78,
    roughness: 0.24,
    emissive: 0x3a2606,
    emissiveIntensity: 0.45,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xe6eef9,
    metalness: 0.35,
    roughness: 0.42,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x222c3c,
    metalness: 0.6,
    roughness: 0.48,
  });
  const solarBlueMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    metalness: 0.5,
    roughness: 0.25,
    emissive: 0x0b225c,
    emissiveIntensity: 0.45,
  });
  const beaconMat = new THREE.MeshBasicMaterial({ color: data.swatch });

  disposables.push(() => {
    goldMat.dispose();
    whiteMat.dispose();
    darkMat.dispose();
    solarBlueMat.dispose();
    beaconMat.dispose();
  });

  if (data.probeKind === 'interstellar') {
    // Voyager / Pioneer / New Horizons silhouette: parabolic high-gain dish + bus + RTG + magnetometer boom
    const dishGeo = new THREE.ConeGeometry(1.15, 0.42, 24, 1, true);
    const dish = new THREE.Mesh(dishGeo, whiteMat);
    dish.rotation.x = Math.PI * 0.5;
    dish.position.z = 0.25;

    const busGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.46, 10);
    const bus = new THREE.Mesh(busGeo, goldMat);
    bus.rotation.x = Math.PI * 0.5;
    bus.position.z = -0.18;

    const rtgGeo = new THREE.CylinderGeometry(0.09, 0.09, 1.8, 8);
    const rtg = new THREE.Mesh(rtgGeo, darkMat);
    rtg.rotation.z = Math.PI * 0.42;
    rtg.position.set(0.95, -0.25, -0.2);

    const boomGeo = new THREE.CylinderGeometry(0.03, 0.03, 3.2, 6);
    const boom = new THREE.Mesh(boomGeo, whiteMat);
    boom.rotation.z = -Math.PI * 0.36;
    boom.position.set(-1.35, 0.72, -0.22);

    // Golden Record disc mounted on bus side
    const recGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.04, 16);
    const rec = new THREE.Mesh(recGeo, goldMat);
    rec.position.set(0, 0.44, -0.18);

    group.add(dish, bus, rtg, boom, rec);
    disposables.push(() => {
      dishGeo.dispose();
      busGeo.dispose();
      rtgGeo.dispose();
      boomGeo.dispose();
      recGeo.dispose();
    });
  } else if (data.probeKind === 'telescope') {
    // JWST silhouette: diamond 5-layer silver sunshield + golden hexagonal primary mirror
    const shieldGeo = new THREE.CylinderGeometry(1.85, 1.85, 0.08, 4);
    const shield = new THREE.Mesh(shieldGeo, whiteMat);
    shield.scale.set(1.35, 1, 0.72);

    const mirrorGeo = new THREE.CylinderGeometry(0.88, 0.88, 0.1, 6);
    const mirror = new THREE.Mesh(mirrorGeo, goldMat);
    mirror.rotation.x = Math.PI / 2;
    mirror.position.set(0, 0.88, 0);

    const tripodGeo = new THREE.ConeGeometry(0.55, 1.05, 3, 1, true);
    const tripod = new THREE.Mesh(tripodGeo, darkMat);
    tripod.rotation.x = Math.PI / 2;
    tripod.position.set(0, 0.88, 0.56);

    group.add(shield, mirror, tripod);
    disposables.push(() => {
      shieldGeo.dispose();
      mirrorGeo.dispose();
      tripodGeo.dispose();
    });
  } else if (data.probeKind === 'solar') {
    // Parker Solar Probe: hexagonal carbon thermal shield + instrument boom
    const shieldGeo = new THREE.CylinderGeometry(1.05, 1.05, 0.16, 6);
    const shield = new THREE.Mesh(shieldGeo, whiteMat);
    shield.rotation.x = Math.PI / 2;
    shield.position.z = 0.55;

    const bodyGeo = new THREE.CylinderGeometry(0.45, 0.52, 0.95, 8);
    const body = new THREE.Mesh(bodyGeo, darkMat);
    body.rotation.x = Math.PI / 2;

    const tailGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.9, 6);
    const tail = new THREE.Mesh(tailGeo, goldMat);
    tail.rotation.x = Math.PI / 2;
    tail.position.z = -1.25;

    group.add(shield, body, tail);
    disposables.push(() => {
      shieldGeo.dispose();
      bodyGeo.dispose();
      tailGeo.dispose();
    });
  } else {
    // Juno / Psyche / Europa Clipper: central armored bus + wide blue solar wing arrays
    const busGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.65, 6);
    const bus = new THREE.Mesh(busGeo, goldMat);
    const wingGeo = new THREE.BoxGeometry(2.2, 0.05, 0.58);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const w = new THREE.Mesh(wingGeo, solarBlueMat);
      w.position.set(Math.cos(a) * 1.45, 0, Math.sin(a) * 1.45);
      w.rotation.y = -a;
      group.add(w);
    }
    group.add(bus);
    disposables.push(() => {
      busGeo.dispose();
      wingGeo.dispose();
    });
  }

  // Subtle glowing telemetry beacon node on spacecraft
  const beaconGeo = new THREE.SphereGeometry(0.18, 10, 10);
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.position.set(0, 1.25, 0);
  group.add(beacon);
  disposables.push(() => beaconGeo.dispose());

  // Orient dish/shield toward the Sun
  group.lookAt(0, 0, 0);

  // Outbound trajectory arc from the inner Solar System to the probe's current position
  const trajPts: THREE.Vector3[] = [];
  const startR = Math.min(760, data.sceneRadius * 0.45);
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const r = THREE.MathUtils.lerp(startR, data.sceneRadius, t);
    const a = data.sceneAngle - (1 - t) * 0.55;
    const y = data.sceneElevation * Math.pow(t, 1.35);
    trajPts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  const trajGeo = new THREE.BufferGeometry().setFromPoints(trajPts);
  const trajMat = new THREE.LineBasicMaterial({
    color: data.swatch,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const trajectoryLine = new THREE.Line(trajGeo, trajMat);
  disposables.push(() => {
    trajGeo.dispose();
    trajMat.dispose();
  });

  return {
    data,
    group,
    worldPos,
    trajectoryLine,
    update(dt: number, elapsed: number) {
      group.rotation.z += dt * 0.24;
      const pulse = 0.78 + 0.32 * Math.sin(elapsed * 3.4 + data.sceneAngle);
      beacon.scale.setScalar(pulse);
    },
    dispose() {
      disposables.forEach((fn) => fn());
    },
  };
}

/**
 * Builds the Solar System's Heliosphere magnetic bubble (Termination Shock + Heliopause)
 * and a live animated Heliosphere Solar Wind Pulse GLSL shader rippling outward from the Sun.
 */
export function createHeliospherePulseSystem(): HeliospherePulseRig {
  const group = new THREE.Group();
  const disposables: Array<() => void> = [];

  // 1. Expanding Parker-Spiral Solar Wind Pulse Disc (GLSL Shader)
  const termR = DEEP_SPACE_BOUNDARIES.TERMINATION_SHOCK_RADIUS;
  const pauseR = DEEP_SPACE_BOUNDARIES.HELIOPAUSE_RADIUS;
  const discInnerR = 64;
  const discGeo = new THREE.RingGeometry(discInnerR, pauseR, 144, 10);
  discGeo.rotateX(-Math.PI / 2);

  const pulseMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBurstTime: { value: -100 },
      uInnerRadius: { value: discInnerR },
      uOuterRadius: { value: pauseR },
      uTermNorm: { value: (termR - discInnerR) / (pauseR - discInnerR) },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uBurstTime;
      uniform float uInnerRadius;
      uniform float uOuterRadius;
      uniform float uTermNorm;
      varying vec3 vPos;

      void main() {
        float dist = length(vPos.xz);
        float rNorm = clamp((dist - uInnerRadius) / max(1.0, uOuterRadius - uInnerRadius), 0.0, 1.0);
        float angle = atan(vPos.z, vPos.x);

        // Rotating Parker Spiral solar wind arms scaled to expanded heliosphere
        float spiral = 0.5 + 0.5 * sin(angle * 4.0 - rNorm * 16.0 + uTime * 0.9);
        float spiral2 = 0.5 + 0.5 * sin(angle * 2.0 - rNorm * 9.5 + uTime * 0.55);

        // Continuous rhythmic outward heliosphere pulses
        float wave1 = pow(0.5 + 0.5 * sin(rNorm * 18.85 - uTime * 2.15), 7.0);
        float wave2 = pow(0.5 + 0.5 * sin(rNorm * 9.42 - uTime * 1.15 + 1.2), 5.0) * 0.55;

        // Manual coronal mass ejection burst wave when triggered by user
        float burstAge = uTime - uBurstTime;
        float burstFront = burstAge * 0.28;
        float burstWave = exp(-pow((rNorm - burstFront) / 0.045, 2.0)) * smoothstep(4.2, 0.0, burstAge) * step(0.0, burstAge);

        // Termination shock ring highlight & Heliopause outer edge glow
        float termShock = exp(-pow((rNorm - uTermNorm) / 0.016, 2.0)) * 0.55;
        float heliopause = exp(-pow((rNorm - 0.985) / 0.018, 2.0)) * 0.85;

        float fadeIn = smoothstep(0.0, 0.06, rNorm);
        float fadeOut = 1.0 - smoothstep(0.97, 1.0, rNorm);

        vec3 innerCol = vec3(1.0, 0.72, 0.28);
        vec3 midCol = vec3(0.22, 0.74, 1.0);
        vec3 outerCol = vec3(0.58, 0.36, 0.98);

        vec3 col = mix(innerCol, midCol, smoothstep(0.04, 0.38, rNorm));
        col = mix(col, outerCol, smoothstep(0.68, 0.96, rNorm));

        float intensity =
          (wave1 * (0.55 + 0.45 * spiral) + wave2 * spiral2) * 0.26 +
          burstWave * 0.85 +
          termShock * (0.75 + 0.25 * wave1) +
          heliopause * (0.8 + 0.3 * sin(uTime * 1.8 + angle * 3.0));

        float alpha = clamp(intensity * fadeIn * fadeOut, 0.0, 0.72);
        if (alpha < 0.006) discard;
        gl_FragColor = vec4(col * (1.0 + burstWave * 0.9), alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const pulseDisc = new THREE.Mesh(discGeo, pulseMat);
  pulseDisc.position.y = -0.35;
  group.add(pulseDisc);
  disposables.push(() => {
    discGeo.dispose();
    pulseMat.dispose();
  });

  // 2. Heliopause & Termination Shock 3D Magnetic Bubble Shells (Fresnel Rim Shader)
  const createBubbleMat = (hex: string, baseOpacity: number, pulseFreq: number) =>
    new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(hex) },
        uOpacity: { value: baseOpacity },
        uTime: { value: 0 },
        uFreq: { value: pulseFreq },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying vec3 vLocal;
        void main() {
          vLocal = normalize(position);
          vNormal = normalize(normalMatrix * normal);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uTime;
        uniform float uFreq;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying vec3 vLocal;
        void main() {
          float ndv = abs(dot(normalize(vNormal), normalize(vViewDir)));
          float rim = pow(1.0 - ndv, 2.8);
          float shimmer = 0.78 + 0.22 * sin(vLocal.y * 12.0 - uTime * uFreq + vLocal.x * 6.0);
          gl_FragColor = vec4(uColor * (0.9 + rim * 0.6), rim * uOpacity * shimmer);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

  const termGeo = new THREE.SphereGeometry(termR, 48, 32);
  const termMat = createBubbleMat('#38bdf8', 0.24, 1.5);
  const termShell = new THREE.Mesh(termGeo, termMat);
  termShell.scale.set(1.0, 0.76, 1.08);
  group.add(termShell);

  const pauseGeo = new THREE.SphereGeometry(pauseR, 48, 32);
  const pauseMat = createBubbleMat('#8b5cf6', 0.34, 1.15);
  const pauseShell = new THREE.Mesh(pauseGeo, pauseMat);
  // Subtle heliospheric teardrop elongation along the heliotail axis
  pauseShell.scale.set(1.02, 0.78, 1.14);
  group.add(pauseShell);

  // 3. Crisp Equatorial Boundary Rings for Termination Shock (85 AU) & Heliopause (121 AU)
  const termRing = createOrbitLoop(termR, '#60a5fa', 0.58, 160);
  const pauseRing = createOrbitLoop(pauseR, '#c084fc', 0.78, 180);
  group.add(termRing, pauseRing);

  // 4. Composite 3D Heliopause Boundary Marker Gate (Deep-Space Interstellar Crossing Buoy)
  const heliopausePos = new THREE.Vector3(
    Math.cos(HELIOPAUSE_MARKER.sceneAngle) * HELIOPAUSE_MARKER.sceneRadius,
    HELIOPAUSE_MARKER.sceneElevation,
    Math.sin(HELIOPAUSE_MARKER.sceneAngle) * HELIOPAUSE_MARKER.sceneRadius,
  );
  const gateGroup = new THREE.Group();
  gateGroup.position.copy(heliopausePos);
  // Orient gate perpendicular to radial outbound flight vector so shuttle can fly straight through it
  gateGroup.lookAt(0, HELIOPAUSE_MARKER.sceneElevation, 0);

  const outerGateGeo = new THREE.TorusGeometry(14.5, 0.38, 12, 64);
  const outerGateMat = new THREE.MeshBasicMaterial({
    color: 0xc084fc,
    transparent: true,
    opacity: 0.88,
  });
  const outerGate = new THREE.Mesh(outerGateGeo, outerGateMat);

  const innerGateGeo = new THREE.TorusGeometry(11.6, 0.2, 10, 48);
  const innerGateMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.74,
  });
  const innerGate = new THREE.Mesh(innerGateGeo, innerGateMat);

  const pylonGeo = new THREE.CylinderGeometry(0.32, 0.52, 4.4, 8);
  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.78,
    roughness: 0.28,
    emissive: 0x4c1d95,
    emissiveIntensity: 0.45,
  });
  const beaconNodeGeo = new THREE.OctahedronGeometry(0.95, 0);
  const beaconNodeMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const pylon = new THREE.Mesh(pylonGeo, pylonMat);
    pylon.position.set(Math.cos(a) * 15.6, Math.sin(a) * 15.6, 0);
    pylon.rotation.z = a - Math.PI / 2;
    const node = new THREE.Mesh(beaconNodeGeo, beaconNodeMat);
    node.position.set(Math.cos(a) * 17.6, Math.sin(a) * 17.6, 0);
    gateGroup.add(pylon, node);
  }
  gateGroup.add(outerGate, innerGate);
  group.add(gateGroup);

  // 5. Interstellar Medium Cosmic Dust Halo (Beyond the Heliopause)
  const ismCount = 1100;
  const ismPositions = new Float32Array(ismCount * 3);
  const ismColors = new Float32Array(ismCount * 3);
  const tmpCol = new THREE.Color();
  const ismSpan = Math.max(1200, DEEP_SPACE_BOUNDARIES.INTERSTELLAR_MAX_RADIUS - pauseR);
  for (let i = 0; i < ismCount; i++) {
    const r = pauseR + 120 + Math.random() * ismSpan;
    const theta = Math.random() * Math.PI * 2;
    const y = (Math.random() - 0.5) * 1450;
    ismPositions[i * 3] = Math.cos(theta) * r;
    ismPositions[i * 3 + 1] = y;
    ismPositions[i * 3 + 2] = Math.sin(theta) * r;
    tmpCol.setHSL(0.58 + Math.random() * 0.16, 0.72, 0.62 + Math.random() * 0.25);
    ismColors[i * 3] = tmpCol.r;
    ismColors[i * 3 + 1] = tmpCol.g;
    ismColors[i * 3 + 2] = tmpCol.b;
  }
  const ismGeo = new THREE.BufferGeometry();
  ismGeo.setAttribute('position', new THREE.BufferAttribute(ismPositions, 3));
  ismGeo.setAttribute('color', new THREE.BufferAttribute(ismColors, 3));
  const ismMat = new THREE.PointsMaterial({
    size: 7.5,
    vertexColors: true,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ismPoints = new THREE.Points(ismGeo, ismMat);
  group.add(ismPoints);

  disposables.push(() => {
    termGeo.dispose();
    termMat.dispose();
    pauseGeo.dispose();
    pauseMat.dispose();
    termRing.geometry.dispose();
    (termRing.material as THREE.Material).dispose();
    pauseRing.geometry.dispose();
    (pauseRing.material as THREE.Material).dispose();
    outerGateGeo.dispose();
    outerGateMat.dispose();
    innerGateGeo.dispose();
    innerGateMat.dispose();
    pylonGeo.dispose();
    pylonMat.dispose();
    beaconNodeGeo.dispose();
    beaconNodeMat.dispose();
    ismGeo.dispose();
    ismMat.dispose();
  });

  return {
    group,
    heliopausePos,
    update(elapsed: number) {
      pulseMat.uniforms.uTime.value = elapsed;
      termMat.uniforms.uTime.value = elapsed;
      pauseMat.uniforms.uTime.value = elapsed;
      innerGate.rotation.z = elapsed * 0.35;
      outerGate.rotation.z = -elapsed * 0.16;
      const pulse = 0.72 + 0.24 * Math.sin(elapsed * 2.2);
      outerGateMat.opacity = pulse;
    },
    setVisible(visible: boolean) {
      group.visible = visible;
    },
    triggerBurst(elapsed: number) {
      pulseMat.uniforms.uBurstTime.value = elapsed;
    },
    dispose() {
      disposables.forEach((fn) => fn());
    },
  };
}
