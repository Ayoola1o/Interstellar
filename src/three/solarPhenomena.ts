import * as THREE from 'three';
import type { StarSpectralPalette } from '../data/starSystems';
import {
  CometOrbitalSpec,
  HALLEY_STYLE_COMET_CATALOG,
  KUIPER_BELT_REGION_CONFIG,
  KuiperBeltRegionConfig,
} from '../data/solarSystem';

const _sunAway = new THREE.Vector3();
const _tailQuat = new THREE.Quaternion();
const _yAxis = new THREE.Vector3(0, 1, 0);
const _orbitVec = new THREE.Vector3();
const _playerDir = new THREE.Vector3();
const _tangentA = new THREE.Vector3();
const _tangentB = new THREE.Vector3();
const _trailLag = new THREE.Vector3();

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Sculpts procedural faceted icy Kuiper Belt rock geometry by displacing vertex positions
 * deterministically so KBOs look like genuine irregular frozen boulders & contact binaries.
 */
function createProceduralIcyRockGeometry(
  variant: 'boulder' | 'binary' | 'shard',
): THREE.BufferGeometry {
  let geo: THREE.BufferGeometry;
  if (variant === 'boulder') {
    geo = new THREE.IcosahedronGeometry(1.0, 1);
  } else if (variant === 'binary') {
    geo = new THREE.SphereGeometry(0.95, 12, 9);
  } else {
    geo = new THREE.DodecahedronGeometry(1.0, 1);
  }

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const len = Math.max(0.001, Math.hypot(x, y, z));
    const nx = x / len;
    const ny = y / len;
    const nz = z / len;

    if (variant === 'boulder') {
      const ridge =
        Math.sin(nx * 5.2 + ny * 3.7) * 0.16 +
        Math.cos(nz * 6.4 - nx * 2.9) * 0.13 +
        Math.sin((nx + ny + nz) * 8.1) * 0.08;
      const sc = 0.86 + ridge;
      x *= sc * 1.18;
      y *= sc * 0.82;
      z *= sc * 0.96;
    } else if (variant === 'binary') {
      // Arrokoth-style bilobed contact-binary icy KBO pinched near the equatorial neck
      const neckPinch = 0.52 + 0.48 * Math.min(1, Math.abs(nx) * 1.45);
      const bump = 1 + 0.12 * Math.sin(nx * 7.3 + nz * 5.1) * Math.cos(ny * 6.2);
      x *= 1.52 * bump;
      y *= 0.84 * neckPinch * bump;
      z *= 0.9 * neckPinch * bump;
    } else {
      // Angular cryo-ice shard with pockmarked basins
      const facet =
        Math.cos(nx * 7.1 - ny * 5.4) * 0.18 +
        Math.sin(nz * 4.8 + ny * 6.3) * 0.14;
      const sc = 0.82 + facet;
      x *= sc * 0.92;
      y *= sc * 1.24;
      z *= sc * 0.76;
    }
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Evaluates a true 3D inclined Keplerian ellipse in right-handed Three.js coordinates (+Y = Celestial North).
 * Positive `angleRad` sweeps COUNTERCLOCKWISE when viewed from +Y (prograde); decreasing `angleRad`
 * sweeps CLOCKWISE (retrograde). `argumentOfPeriapsisDeg` rotates each ellipse uniquely in its orbital plane
 * so every planet maintains a distinct elliptical orientation.
 */
export function evaluateEllipticalOrbitPoint(
  semiMajorAxis: number,
  eccentricity: number,
  inclinationDeg: number,
  ascendingNodeDeg: number,
  angleRad: number,
  out: THREE.Vector3,
  argumentOfPeriapsisDeg = 0,
): THREE.Vector3 {
  const e = THREE.MathUtils.clamp(eccentricity, 0, 0.92);
  const b = semiMajorAxis * Math.sqrt(Math.max(0.01, 1 - e * e));
  // Local orbital-plane ellipse with host star at the origin focus
  const xLocal = semiMajorAxis * (Math.cos(angleRad) - e);
  const zLocal = -b * Math.sin(angleRad);

  // Rotate in-plane by argument of periapsis (ω) so every planet has a unique perihelion direction
  const argP = THREE.MathUtils.degToRad(argumentOfPeriapsisDeg);
  const cosP = Math.cos(argP);
  const sinP = Math.sin(argP);
  const xOrb = xLocal * cosP - zLocal * sinP;
  const zOrb = xLocal * sinP + zLocal * cosP;

  // Tilt orbital plane around X axis by inclination (i)
  const inc = THREE.MathUtils.degToRad(inclinationDeg);
  const cosI = Math.cos(inc);
  const sinI = Math.sin(inc);
  const yTilt = -zOrb * sinI;
  const zTilt = zOrb * cosI;

  // Rotate around Celestial North (+Y) by longitude of ascending node (Ω)
  const node = THREE.MathUtils.degToRad(ascendingNodeDeg);
  const cosN = Math.cos(node);
  const sinN = Math.sin(node);

  out.set(
    xOrb * cosN - zTilt * sinN,
    yTilt,
    xOrb * sinN + zTilt * cosN,
  );
  return out;
}

// =========================================================================
// 1. ANIMATED BOILING FIREBALL SUN + ERUPTING 3D FLARE PROMINENCES + CORONA
// =========================================================================

export interface BoilingSunRig {
  group: THREE.Group;
  surfaceMesh: THREE.Mesh;
  update: (elapsed: number, dt: number, playerWorldPos?: THREE.Vector3) => void;
  getFlareIntensity: (elapsed: number) => number;
  getDirectedFlareIntensity: () => number;
  dispose: () => void;
}

const DEFAULT_STAR_PALETTE: StarSpectralPalette = {
  deepHex: '#6b0f03',
  midHex: '#fa570a',
  hotHex: '#ffbd38',
  coreHex: '#fffbe0',
  coronaHex: '#ff8a24',
  lightHex: '#fff1d6',
  lightIntensity: 4.3,
  flareColorHex: '#ff7a1f',
};

export function createBoilingSunRig(
  radius: number,
  palette: StarSpectralPalette = DEFAULT_STAR_PALETTE,
): BoilingSunRig {
  const group = new THREE.Group();
  const disposables: Array<() => void> = [];

  // 1a. Convective Boiling Photosphere Shader (supports spectral star palettes + reactive hot-spot toward nearby player)
  const sunGeo = new THREE.SphereGeometry(radius, 64, 48);
  const sunMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFlareBoost: { value: 0 },
      uDirectedFlare: { value: 0 },
      uPlayerDir: { value: new THREE.Vector3(1, 0, 0) },
      uDeepCol: { value: new THREE.Color(palette.deepHex) },
      uMidCol: { value: new THREE.Color(palette.midHex) },
      uHotCol: { value: new THREE.Color(palette.hotHex) },
      uCoreCol: { value: new THREE.Color(palette.coreHex) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vLocalPos;
      varying vec3 vWorldDir;
      varying vec3 vViewDir;
      uniform float uTime;
      uniform float uDirectedFlare;
      uniform vec3 uPlayerDir;

      void main() {
        vLocalPos = normalize(position);
        vec3 worldNorm = normalize((modelMatrix * vec4(vLocalPos, 0.0)).xyz);
        vWorldDir = worldNorm;
        float facingPlayer = pow(max(0.0, dot(worldNorm, normalize(uPlayerDir))), 5.0);
        // Living photospheric convection boil + extra swelling toward nearby spacecraft
        float boil = sin(vLocalPos.x * 11.0 + uTime * 2.1) * cos(vLocalPos.y * 13.0 - uTime * 1.6)
                   * sin(vLocalPos.z * 12.0 + uTime * 1.4);
        float swell = sin(uTime * 7.5 + vLocalPos.y * 16.0) * 0.42 * facingPlayer * uDirectedFlare;
        vec3 displaced = position + normal * (boil * 0.28 + swell);
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uFlareBoost;
      uniform float uDirectedFlare;
      uniform vec3 uPlayerDir;
      uniform vec3 uDeepCol;
      uniform vec3 uMidCol;
      uniform vec3 uHotCol;
      uniform vec3 uCoreCol;
      varying vec3 vNormal;
      varying vec3 vLocalPos;
      varying vec3 vWorldDir;
      varying vec3 vViewDir;

      float hash3(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise3(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
              mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
              mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.52;
        for (int i = 0; i < 4; i++) {
          v += a * noise3(p);
          p = p * 2.07 + vec3(0.17, -0.23, 0.31);
          a *= 0.48;
        }
        return v;
      }

      void main() {
        vec3 p = vLocalPos * 5.2;
        vec3 flow = vec3(uTime * 0.26, -uTime * 0.18, uTime * 0.21);
        float warp = fbm(p * 0.85 + flow * 0.72);
        float gran = fbm(p * 1.9 + vec3(warp * 2.2) - flow * 1.2);
        float micro = fbm(p * 4.6 - flow * 1.95);

        float spotField = fbm(vLocalPos * 3.1 + vec3(0.0, uTime * 0.05, 0.0));
        float sunspot = smoothstep(0.24, 0.14, spotField) * (1.0 - abs(vLocalPos.y) * 0.85);

        // Active magnetic flare eruption site heating up right beneath a nearby spacecraft
        float playerHotspot = pow(max(0.0, dot(normalize(vWorldDir), normalize(uPlayerDir))), 8.0) * uDirectedFlare;

        float heat = clamp(gran * 0.66 + micro * 0.38 + uFlareBoost * 0.16 + playerHotspot * 0.55 - sunspot * 0.56, 0.0, 1.25);

        vec3 col = mix(uDeepCol, uMidCol, smoothstep(0.08, 0.42, heat));
        col = mix(col, uHotCol, smoothstep(0.38, 0.74, heat));
        col = mix(col, uCoreCol, smoothstep(0.72, 1.04, heat));

        float ndv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
        float limb = pow(1.0 - ndv, 2.3);
        col += uMidCol * limb * (0.78 + uFlareBoost * 0.48 + uDirectedFlare * 0.35);
        col *= 1.16 + uFlareBoost * 0.18 + playerHotspot * 0.28;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const surfaceMesh = new THREE.Mesh(sunGeo, sunMat);
  group.add(surfaceMesh);
  disposables.push(() => {
    sunGeo.dispose();
    sunMat.dispose();
  });

  // 1b. Soft Translucent Fiery Chromosphere Corona Shell
  const coronaGeo = new THREE.SphereGeometry(radius * 1.16, 40, 30);
  const coronaMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFlareBoost: { value: 0 },
      uCoronaA: { value: new THREE.Color(palette.midHex) },
      uCoronaB: { value: new THREE.Color(palette.hotHex) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocal;
      void main() {
        vLocal = normalize(position);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uFlareBoost;
      uniform vec3 uCoronaA;
      uniform vec3 uCoronaB;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocal;
      void main() {
        float ndv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
        float rim = pow(1.0 - ndv, 2.8);
        float flame = 0.65 + 0.35 * sin(vLocal.x * 16.0 + uTime * 3.1) * cos(vLocal.y * 14.0 - uTime * 2.4);
        vec3 col = mix(uCoronaA, uCoronaB, rim);
        float alpha = rim * flame * (0.58 + uFlareBoost * 0.32);
        gl_FragColor = vec4(col * 1.35, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
  const coronaShell = new THREE.Mesh(coronaGeo, coronaMat);
  group.add(coronaShell);
  disposables.push(() => {
    coronaGeo.dispose();
    coronaMat.dispose();
  });

  // 1c. Erupting 3D Solar Prominence / Magnetic Flare Loops spilling off the star
  const flareMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFlareBoost: { value: 0 },
      uFlareA: { value: new THREE.Color(palette.flareColorHex) },
      uFlareB: { value: new THREE.Color(palette.coreHex) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uFlareBoost;
      uniform vec3 uFlareA;
      uniform vec3 uFlareB;
      varying vec2 vUv;
      void main() {
        float archFade = sin(vUv.x * 3.14159265);
        float pulse = 0.55 + 0.45 * sin(vUv.x * 18.0 - uTime * 4.8);
        float crossCore = 1.0 - abs(vUv.y - 0.5) * 2.0;
        float intensity = pow(max(0.0, archFade), 0.7) * pow(max(0.0, crossCore), 0.85) * pulse;
        vec3 col = mix(uFlareA, uFlareB, intensity);
        gl_FragColor = vec4(col * (1.35 + uFlareBoost * 0.55), intensity * (0.72 + uFlareBoost * 0.25));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  disposables.push(() => flareMat.dispose());

  const flareSpecs = [
    { lat: 18, lon: 15, span: 0.46, height: 0.34, thick: 0.72, tilt: 0.3 },
    { lat: -24, lon: 92, span: 0.54, height: 0.44, thick: 0.88, tilt: -0.45 },
    { lat: 8, lon: 175, span: 0.42, height: 0.38, thick: 0.76, tilt: 0.2 },
    { lat: -14, lon: 248, span: 0.58, height: 0.48, thick: 0.92, tilt: 0.6 },
    { lat: 36, lon: 312, span: 0.40, height: 0.30, thick: 0.65, tilt: -0.35 },
    { lat: -38, lon: 18, span: 0.48, height: 0.36, thick: 0.7, tilt: 0.5 },
    { lat: 22, lon: 134, span: 0.52, height: 0.42, thick: 0.82, tilt: -0.22 },
  ];

  const flareMeshes: Array<{ mesh: THREE.Mesh; phase: number; baseScale: number }> = [];
  for (let i = 0; i < flareSpecs.length; i++) {
    const f = flareSpecs[i];
    const pts: THREE.Vector3[] = [];
    const segs = 18;
    for (let s = 0; s <= segs; s++) {
      const k = s / segs;
      const archAngle = (k - 0.5) * f.span;
      const lift = Math.sin(k * Math.PI) * radius * f.height;
      const r = radius * 0.97 + lift;
      pts.push(
        new THREE.Vector3(
          Math.sin(archAngle) * r,
          Math.cos(archAngle) * r,
          Math.sin(k * Math.PI) * Math.sin(f.tilt) * radius * 0.12,
        ),
      );
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 28, f.thick, 8, false);
    const mesh = new THREE.Mesh(tubeGeo, flareMat);

    // Orient flare onto surface latitude/longitude
    const holder = new THREE.Group();
    holder.rotation.y = THREE.MathUtils.degToRad(f.lon);
    holder.rotation.z = THREE.MathUtils.degToRad(90 - f.lat);
    holder.add(mesh);
    group.add(holder);

    flareMeshes.push({ mesh, phase: i * 1.17, baseScale: 1.0 });
    disposables.push(() => tubeGeo.dispose());
  }

  // 1d. Spilling Solar Plasma Embers & Outward Coronal Ejection Particles
  const sparkCount = 460;
  const sparkPos = new Float32Array(sparkCount * 3);
  const sparkDirs = new Float32Array(sparkCount * 3);
  const sparkPhases = new Float32Array(sparkCount);
  for (let i = 0; i < sparkCount; i++) {
    const u = Math.random() * 2 - 1;
    const phi = Math.random() * Math.PI * 2;
    const sq = Math.sqrt(Math.max(0, 1 - u * u));
    const dx = sq * Math.cos(phi);
    const dy = u;
    const dz = sq * Math.sin(phi);
    sparkDirs[i * 3] = dx;
    sparkDirs[i * 3 + 1] = dy;
    sparkDirs[i * 3 + 2] = dz;
    sparkPhases[i] = Math.random();
    const r = radius * (1.02 + sparkPhases[i] * 0.72);
    sparkPos[i * 3] = dx * r;
    sparkPos[i * 3 + 1] = dy * r;
    sparkPos[i * 3 + 2] = dz * r;
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkMat = new THREE.PointsMaterial({
    color: new THREE.Color(palette.coronaHex),
    size: 1.55,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  sparks.frustumCulled = false;
  group.add(sparks);
  disposables.push(() => {
    sparkGeo.dispose();
    sparkMat.dispose();
  });

  // 1e. Procedurally Triggered Reactive CME Particle Flares erupting directly toward the player when close!
  const jetCount = 540;
  const jetPos = new Float32Array(jetCount * 3);
  const jetColors = new Float32Array(jetCount * 3);
  const jetPhase = new Float32Array(jetCount);
  const jetSpreadA = new Float32Array(jetCount);
  const jetSpreadB = new Float32Array(jetCount);
  const jetSpeedMul = new Float32Array(jetCount);
  const jetArcCurl = new Float32Array(jetCount);
  const colHot = new THREE.Color(palette.coreHex);
  const colFlare = new THREE.Color(palette.flareColorHex);
  const colTmp = new THREE.Color();

  for (let i = 0; i < jetCount; i++) {
    jetPhase[i] = Math.random();
    const ang = Math.random() * Math.PI * 2;
    const rad = Math.pow(Math.random(), 0.65);
    jetSpreadA[i] = Math.cos(ang) * rad;
    jetSpreadB[i] = Math.sin(ang) * rad;
    jetSpeedMul[i] = 0.65 + Math.random() * 0.85;
    jetArcCurl[i] = (Math.random() - 0.5) * 1.4;
    colTmp.copy(colHot).lerp(colFlare, Math.random() * 0.85);
    jetColors[i * 3] = colTmp.r;
    jetColors[i * 3 + 1] = colTmp.g;
    jetColors[i * 3 + 2] = colTmp.b;
  }

  const jetGeo = new THREE.BufferGeometry();
  jetGeo.setAttribute('position', new THREE.BufferAttribute(jetPos, 3));
  jetGeo.setAttribute('color', new THREE.BufferAttribute(jetColors, 3));
  const jetMat = new THREE.PointsMaterial({
    size: 2.35,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const reactiveFlareJet = new THREE.Points(jetGeo, jetMat);
  reactiveFlareJet.frustumCulled = false;
  reactiveFlareJet.visible = false;
  group.add(reactiveFlareJet);
  disposables.push(() => {
    jetGeo.dispose();
    jetMat.dispose();
  });

  let directedFlareIntensity = 0;
  let burstCycle = 0;

  const getFlareIntensity = (elapsed: number): number => {
    const wave = Math.sin(elapsed * 0.44) * 0.5 + 0.5;
    const spike = Math.pow(wave, 3.5);
    return THREE.MathUtils.clamp(spike + directedFlareIntensity * 0.45, 0, 1);
  };

  return {
    group,
    surfaceMesh,
    getFlareIntensity,
    getDirectedFlareIntensity: () => directedFlareIntensity,
    update: (elapsed: number, dt: number, playerWorldPos?: THREE.Vector3) => {
      // Evaluate proximity-triggered directional solar flare eruption aimed straight toward the player
      let targetDirected = 0;
      let reachDistance = radius * 2.8;
      if (playerWorldPos) {
        const distToPlayer = playerWorldPos.length();
        const triggerRadius = radius * 4.85; // ~145u around our Sun, proportionally scaled for dwarf stars
        if (distToPlayer < triggerRadius && distToPlayer > 0.01) {
          const prox = THREE.MathUtils.clamp(
            1 - (distToPlayer - radius * 1.2) / (triggerRadius - radius * 1.2),
            0.08,
            1,
          );
          burstCycle += dt * (1.25 + prox * 1.9);
          // Procedural surging flare pulses that erupt fiercely toward the approaching craft
          const surge = 0.42 + 0.58 * Math.pow(Math.sin(burstCycle) * 0.5 + 0.5, 1.6);
          targetDirected = THREE.MathUtils.clamp(prox * (0.45 + surge * 0.72), 0, 1);
          reachDistance = Math.min(distToPlayer * 1.15, radius * (2.6 + prox * 2.9));
          _playerDir.copy(playerWorldPos).normalize();
          sunMat.uniforms.uPlayerDir.value.copy(_playerDir);
        }
      }
      directedFlareIntensity = THREE.MathUtils.damp(directedFlareIntensity, targetDirected, 4.2, dt);

      const flareBoost = getFlareIntensity(elapsed);
      sunMat.uniforms.uTime.value = elapsed;
      sunMat.uniforms.uFlareBoost.value = flareBoost;
      sunMat.uniforms.uDirectedFlare.value = directedFlareIntensity;
      coronaMat.uniforms.uTime.value = elapsed;
      coronaMat.uniforms.uFlareBoost.value = flareBoost;
      flareMat.uniforms.uTime.value = elapsed;
      flareMat.uniforms.uFlareBoost.value = flareBoost;

      // Slowly expand and contract erupting prominence arches
      for (const f of flareMeshes) {
        const swell =
          0.86 +
          0.24 * Math.sin(elapsed * 0.95 + f.phase) +
          flareBoost * 0.16 +
          directedFlareIntensity * 0.22;
        f.mesh.scale.set(1, swell, 1);
      }

      // Stream isotropic coronal ejection sparks radially outward
      const posAttr = sparkGeo.attributes.position as THREE.BufferAttribute;
      const speed = 0.18 + flareBoost * 0.22;
      for (let i = 0; i < sparkCount; i++) {
        let p = sparkPhases[i] + dt * speed * (0.7 + (i % 5) * 0.14);
        if (p > 1) p -= 1;
        sparkPhases[i] = p;
        const r = radius * (1.01 + p * (0.78 + flareBoost * 0.35));
        posAttr.setXYZ(
          i,
          sparkDirs[i * 3] * r,
          sparkDirs[i * 3 + 1] * r,
          sparkDirs[i * 3 + 2] * r,
        );
      }
      posAttr.needsUpdate = true;

      // Update reactive directional particle flare erupting directly toward the player
      reactiveFlareJet.visible = directedFlareIntensity > 0.03;
      if (reactiveFlareJet.visible) {
        // Build orthonormal tangent basis perpendicular to _playerDir
        if (Math.abs(_playerDir.y) < 0.92) {
          _tangentA.set(0, 1, 0).cross(_playerDir).normalize();
        } else {
          _tangentA.set(1, 0, 0).cross(_playerDir).normalize();
        }
        _tangentB.crossVectors(_playerDir, _tangentA).normalize();

        const jetAttr = jetGeo.attributes.position as THREE.BufferAttribute;
        const jetAdvance = (0.55 + directedFlareIntensity * 1.15) * dt;
        const plumeLen = Math.max(radius * 1.1, reachDistance - radius * 0.96);

        for (let i = 0; i < jetCount; i++) {
          let ph = jetPhase[i] + jetAdvance * jetSpeedMul[i];
          if (ph > 1) ph -= 1;
          jetPhase[i] = ph;

          // Launch from a tight magnetic eruption footpoint on the sun facing the player and widen along helical plasma filaments
          const axialR = radius * 0.96 + Math.pow(ph, 0.88) * plumeLen;
          const coneSpread = radius * (0.14 + ph * 0.42) * (0.7 + directedFlareIntensity * 0.55);
          const helixAngle = ph * 4.5 + elapsed * 3.2 + jetArcCurl[i] * 2.0;
          const swirlA = jetSpreadA[i] * Math.cos(helixAngle * 0.35) - jetSpreadB[i] * Math.sin(helixAngle * 0.35);
          const swirlB = jetSpreadA[i] * Math.sin(helixAngle * 0.35) + jetSpreadB[i] * Math.cos(helixAngle * 0.35);

          const px = _playerDir.x * axialR + (_tangentA.x * swirlA + _tangentB.x * swirlB) * coneSpread;
          const py = _playerDir.y * axialR + (_tangentA.y * swirlA + _tangentB.y * swirlB) * coneSpread;
          const pz = _playerDir.z * axialR + (_tangentA.z * swirlA + _tangentB.z * swirlB) * coneSpread;
          jetAttr.setXYZ(i, px, py, pz);
        }
        jetAttr.needsUpdate = true;
        jetMat.opacity = THREE.MathUtils.clamp(directedFlareIntensity * 0.94, 0, 0.94);
        jetMat.size = 1.9 + directedFlareIntensity * 2.1;
      }
    },
    dispose: () => {
      disposables.forEach((fn) => fn());
    },
  };
}

// =========================================================================
// 2. PROCEDURAL KUIPER BELT REGION GENERATOR (ICY ROCKS OUTSIDE NEPTUNE)
// =========================================================================

export interface KuiperBeltRig {
  group: THREE.Group;
  /** Backwards-compatible reference to the root Kuiper Belt Object3D */
  mesh: THREE.Object3D;
  icyRockCount: number;
  update: (dt: number) => void;
  dispose: () => void;
}

export function createKuiperBeltRegionRig(
  config: KuiperBeltRegionConfig = KUIPER_BELT_REGION_CONFIG,
): KuiperBeltRig {
  const group = new THREE.Group();
  const disposables: Array<() => void> = [];
  const rand = createSeededRandom(config.seed);

  const classicalCount = Math.floor(config.icyRockCount * 0.5);
  const scatteredCount = Math.floor(config.icyRockCount * 0.3);
  const resonantCount = Math.max(100, config.icyRockCount - classicalCount - scatteredCount);
  const span = Math.max(200, config.outerRadius - config.innerRadius);

  // 2a. Cold Classical Kuiper Belt — jagged water/nitrogen ice boulders (lower inclination)
  const boulderGeo = createProceduralIcyRockGeometry('boulder');
  const boulderMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.58,
    metalness: 0.14,
    emissive: 0x0c243a,
    emissiveIntensity: 0.18,
  });
  const classicalMesh = new THREE.InstancedMesh(boulderGeo, boulderMat, classicalCount);

  // 2b. Scattered Disk — bilobed contact-binary & reddish tholin-crusted KBOs (higher inclination)
  const binaryGeo = createProceduralIcyRockGeometry('binary');
  const binaryMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.82,
    metalness: 0.06,
    emissive: 0x1c120d,
    emissiveIntensity: 0.12,
  });
  const scatteredMesh = new THREE.InstancedMesh(binaryGeo, binaryMat, scatteredCount);

  // 2c. Resonant Plutino Belt — angular glistening frost shards near Pluto/Charon's 3:2 Neptune resonance
  const shardGeo = createProceduralIcyRockGeometry('shard');
  const shardMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.2,
    emissive: 0x16324d,
    emissiveIntensity: 0.24,
  });
  const resonantMesh = new THREE.InstancedMesh(shardGeo, shardMat, resonantCount);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // Populate Cold Classical Belt
  for (let i = 0; i < classicalCount; i++) {
    const angle = rand() * Math.PI * 2;
    const t = Math.pow(rand(), 0.92);
    const r = config.innerRadius + t * span * 0.76;
    const y = (rand() - 0.5) * config.verticalSpread * 0.85;
    dummy.position.set(Math.cos(angle) * r, y, -Math.sin(angle) * r);
    dummy.rotation.set(rand() * Math.PI * 2, rand() * Math.PI * 2, rand() * Math.PI * 2);
    const sc = 0.72 + Math.pow(rand(), 2.1) * 3.1;
    dummy.scale.set(sc * (0.82 + rand() * 0.36), sc * (0.74 + rand() * 0.34), sc * (0.85 + rand() * 0.3));
    dummy.updateMatrix();
    classicalMesh.setMatrixAt(i, dummy.matrix);

    // Nitrogen/water ice frost-blue & silver-gray hues
    color.setRGB(0.66 + rand() * 0.22, 0.78 + rand() * 0.18, 0.88 + rand() * 0.12);
    classicalMesh.setColorAt(i, color);
  }
  classicalMesh.instanceMatrix.needsUpdate = true;
  if (classicalMesh.instanceColor) classicalMesh.instanceColor.needsUpdate = true;
  classicalMesh.computeBoundingSphere();

  // Populate Scattered Disk KBOs
  for (let i = 0; i < scatteredCount; i++) {
    const angle = rand() * Math.PI * 2;
    const t = Math.pow(rand(), 0.75);
    const r = config.innerRadius + span * 0.16 + t * (span * 1.05);
    const y = (rand() - 0.5) * config.verticalSpread * 2.05;
    dummy.position.set(Math.cos(angle) * r, y, -Math.sin(angle) * r);
    dummy.rotation.set(rand() * Math.PI * 2, rand() * Math.PI * 2, rand() * Math.PI * 2);
    const sc = 0.85 + Math.pow(rand(), 2.3) * 3.6;
    dummy.scale.set(sc * (0.9 + rand() * 0.35), sc * (0.78 + rand() * 0.28), sc * (0.82 + rand() * 0.3));
    dummy.updateMatrix();
    scatteredMesh.setMatrixAt(i, dummy.matrix);

    // Irradiated organic tholin reddish-ochre and dusty ice hues
    if (rand() < 0.72) {
      color.setRGB(0.68 + rand() * 0.18, 0.52 + rand() * 0.15, 0.44 + rand() * 0.12);
    } else {
      color.setRGB(0.72 + rand() * 0.16, 0.74 + rand() * 0.15, 0.78 + rand() * 0.14);
    }
    scatteredMesh.setColorAt(i, color);
  }
  scatteredMesh.instanceMatrix.needsUpdate = true;
  if (scatteredMesh.instanceColor) scatteredMesh.instanceColor.needsUpdate = true;
  scatteredMesh.computeBoundingSphere();

  // Populate Resonant Plutino Cryo-Shards
  const resonantMidR = config.innerRadius + span * 0.5;
  for (let i = 0; i < resonantCount; i++) {
    const angle = rand() * Math.PI * 2;
    const radialOffset = (rand() - 0.5) * span * 0.56;
    const r = THREE.MathUtils.clamp(resonantMidR + radialOffset, config.innerRadius, config.outerRadius);
    const y = (rand() - 0.5) * config.verticalSpread * 1.35;
    dummy.position.set(Math.cos(angle) * r, y, -Math.sin(angle) * r);
    dummy.rotation.set(rand() * Math.PI * 2, rand() * Math.PI * 2, rand() * Math.PI * 2);
    const sc = 0.62 + Math.pow(rand(), 2.0) * 2.5;
    dummy.scale.set(sc * (0.78 + rand() * 0.4), sc * (0.9 + rand() * 0.45), sc * (0.76 + rand() * 0.35));
    dummy.updateMatrix();
    resonantMesh.setMatrixAt(i, dummy.matrix);

    // Pale crystalline cyan-white ice glints
    color.setRGB(0.76 + rand() * 0.2, 0.86 + rand() * 0.12, 0.94 + rand() * 0.06);
    resonantMesh.setColorAt(i, color);
  }
  resonantMesh.instanceMatrix.needsUpdate = true;
  if (resonantMesh.instanceColor) resonantMesh.instanceColor.needsUpdate = true;
  resonantMesh.computeBoundingSphere();

  // 2d. Distant Icy Frost Dust & Micro-Crystal Glint Cloud spanning the Kuiper annulus
  const dustCount = Math.max(120, config.frostDustCount);
  const dustPositions = new Float32Array(dustCount * 3);
  const dustColors = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const angle = rand() * Math.PI * 2;
    const r = config.innerRadius + rand() * (span * 1.12);
    const y = (rand() - 0.5) * config.verticalSpread * 1.8;
    dustPositions[i * 3] = Math.cos(angle) * r;
    dustPositions[i * 3 + 1] = y;
    dustPositions[i * 3 + 2] = -Math.sin(angle) * r;
    const frostTint = rand();
    if (frostTint < 0.72) {
      color.setRGB(0.62 + rand() * 0.28, 0.82 + rand() * 0.16, 0.96);
    } else {
      color.setRGB(0.84, 0.72, 0.64);
    }
    dustColors[i * 3] = color.r;
    dustColors[i * 3 + 1] = color.g;
    dustColors[i * 3 + 2] = color.b;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  dustGeo.setAttribute('color', new THREE.BufferAttribute(dustColors, 3));
  const dustMat = new THREE.PointsMaterial({
    size: 4.8,
    vertexColors: true,
    transparent: true,
    opacity: 0.44,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const frostDust = new THREE.Points(dustGeo, dustMat);

  group.add(classicalMesh, scatteredMesh, resonantMesh, frostDust);
  disposables.push(() => {
    boulderGeo.dispose();
    boulderMat.dispose();
    binaryGeo.dispose();
    binaryMat.dispose();
    shardGeo.dispose();
    shardMat.dispose();
    dustGeo.dispose();
    dustMat.dispose();
  });

  return {
    group,
    mesh: group,
    icyRockCount: config.icyRockCount,
    update: (dt: number) => {
      // Differential counterclockwise prograde drift across Kuiper dynamical populations
      classicalMesh.rotation.y += dt * 0.00145;
      resonantMesh.rotation.y += dt * 0.00118;
      scatteredMesh.rotation.y += dt * 0.00086;
      frostDust.rotation.y += dt * 0.00105;
    },
    dispose: () => {
      disposables.forEach((fn) => fn());
    },
  };
}

/** Backwards-compatible wrapper creating the procedural Kuiper Belt region outside Neptune */
export function createKuiperBeltRig(innerRadius: number, outerRadius: number): KuiperBeltRig {
  return createKuiperBeltRegionRig({
    ...KUIPER_BELT_REGION_CONFIG,
    innerRadius,
    outerRadius,
  });
}

// =========================================================================
// 3. ACTIVE HALLEY-STYLE COMET WITH HIGHLY ELLIPTICAL ORBIT &
//    TRAILING GPU PARTICLE TAIL SHADER (ION PLASMA + CURVED DUST STREAMS)
// =========================================================================

export interface HalleyCometRig {
  id: string;
  group: THREE.Group;
  orbitLine: THREE.LineLoop;
  worldPos: THREE.Vector3;
  name: string;
  spec: CometOrbitalSpec;
  getSolarHeat: () => number;
  update: (dt: number, elapsed: number) => void;
  setOrbitVisible: (visible: boolean) => void;
  dispose: () => void;
}

export function createHalleyCometRig(
  spec: CometOrbitalSpec = HALLEY_STYLE_COMET_CATALOG[0],
): HalleyCometRig {
  const {
    semiMajorAxis,
    eccentricity,
    inclinationDeg,
    ascendingNodeDeg,
    argumentOfPeriapsisDeg,
    orbitDirection,
    orbitalRate,
    nucleusScale,
    innerFlareRadius,
  } = spec;
  let angle = spec.initialAngleRad;
  let currentSolarHeat = 0.5;

  const group = new THREE.Group();
  const worldPos = new THREE.Vector3();
  const prevWorldPos = new THREE.Vector3();
  const disposables: Array<() => void> = [];

  // 3a. Sculpted craggy carbonaceous icy nucleus (bilobed comet core)
  const nucGeo = createProceduralIcyRockGeometry('binary');
  nucGeo.scale(1.12 * nucleusScale, 0.92 * nucleusScale, 0.96 * nucleusScale);
  const nucMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.88,
    metalness: 0.1,
    emissive: new THREE.Color(spec.ionOuterColorHex),
    emissiveIntensity: 0.24,
  });
  const nucleus = new THREE.Mesh(nucGeo, nucMat);
  group.add(nucleus);

  // 3b. Luminous Cyan-White Outgassing Coma Sphere
  const comaGeo = new THREE.SphereGeometry(3.6 * nucleusScale, 24, 18);
  const comaMat = new THREE.ShaderMaterial({
    uniforms: {
      uSolarHeat: { value: 1.0 },
      uIonColor: { value: new THREE.Color(spec.ionColorHex) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uSolarHeat;
      uniform vec3 uIonColor;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float core = pow(clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0), 1.65);
        vec3 col = mix(uIonColor, vec3(0.97, 0.99, 1.0), core);
        gl_FragColor = vec4(col * (1.0 + uSolarHeat * 0.85), core * (0.38 + uSolarHeat * 0.52));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const coma = new THREE.Mesh(comaGeo, comaMat);
  group.add(coma);

  // 3c. Inner Luminous Core Cones (visible from huge interplanetary distances)
  const tailsPivot = new THREE.Group();
  group.add(tailsPivot);

  const createTailConeMaterial = (innerCol: THREE.Color, outerCol: THREE.Color) =>
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSolarHeat: { value: 1.0 },
        uInner: { value: innerCol },
        uOuter: { value: outerCol },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uSolarHeat;
        uniform vec3 uInner;
        uniform vec3 uOuter;
        varying vec2 vUv;
        void main() {
          // vUv.y = 0 at far tip, 1 at nucleus base
          float along = pow(clamp(vUv.y, 0.0, 1.0), 1.7);
          float streak = 0.72 + 0.28 * sin(vUv.x * 24.0 + vUv.y * 9.0 + uTime * 5.2);
          vec3 col = mix(uOuter, uInner, along);
          float alpha = along * streak * (0.14 + uSolarHeat * 0.42);
          gl_FragColor = vec4(col * 1.25, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

  const ionGeo = new THREE.ConeGeometry(4.4 * nucleusScale, 74 * nucleusScale, 18, 1, true);
  ionGeo.rotateX(Math.PI);
  ionGeo.translate(0, 37 * nucleusScale, 0);
  const ionMat = createTailConeMaterial(
    new THREE.Color(spec.ionColorHex),
    new THREE.Color(spec.ionOuterColorHex),
  );
  const ionTail = new THREE.Mesh(ionGeo, ionMat);
  tailsPivot.add(ionTail);

  const dustGeo = new THREE.ConeGeometry(8.2 * nucleusScale, 54 * nucleusScale, 18, 1, true);
  dustGeo.rotateX(Math.PI);
  dustGeo.translate(0, 27 * nucleusScale, 0);
  const dustMat = createTailConeMaterial(
    new THREE.Color(spec.dustColorHex),
    new THREE.Color(spec.dustOuterColorHex),
  );
  const dustTail = new THREE.Mesh(dustGeo, dustMat);
  dustTail.rotation.z = 0.16;
  tailsPivot.add(dustTail);

  // 3d. GPU Trailing Particle Tail Shader (720 animated ionized plasma & curved dust motes)
  const particleCount = 720;
  const pRand = createSeededRandom(Math.round(semiMajorAxis * 17 + ascendingNodeDeg * 31));
  const pPos = new Float32Array(particleCount * 3);
  const pSeed = new Float32Array(particleCount);
  const pStream = new Float32Array(particleCount); // 0 = fast anti-solar ion stream, 1 = curved dust fan
  const pSpread = new Float32Array(particleCount * 3); // (cosAngle * r, sinAngle * r, turbulencePhase)
  const pSize = new Float32Array(particleCount);

  for (let i = 0; i < particleCount; i++) {
    pPos[i * 3] = 0;
    pPos[i * 3 + 1] = 0;
    pPos[i * 3 + 2] = 0;
    pSeed[i] = pRand();
    const isDust = i >= particleCount * 0.55 ? 1.0 : 0.0;
    pStream[i] = isDust;
    const ang = pRand() * Math.PI * 2;
    const rad = Math.pow(pRand(), 0.7);
    pSpread[i * 3] = Math.cos(ang) * rad;
    pSpread[i * 3 + 1] = Math.sin(ang) * rad;
    pSpread[i * 3 + 2] = pRand() * Math.PI * 2;
    pSize[i] = (isDust > 0.5 ? 0.9 + pRand() * 1.35 : 0.65 + pRand() * 1.05) * nucleusScale;
  }

  const tailParticleGeo = new THREE.BufferGeometry();
  tailParticleGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  tailParticleGeo.setAttribute('aSeed', new THREE.BufferAttribute(pSeed, 1));
  tailParticleGeo.setAttribute('aStream', new THREE.BufferAttribute(pStream, 1));
  tailParticleGeo.setAttribute('aSpread', new THREE.BufferAttribute(pSpread, 3));
  tailParticleGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));

  const tailParticleMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSolarHeat: { value: 0.6 },
      uAntiSolarDir: { value: new THREE.Vector3(1, 0, 0) },
      uTrailLagDir: { value: new THREE.Vector3(0, 0, 1) },
      uIonLength: { value: 115 * nucleusScale },
      uDustLength: { value: 86 * nucleusScale },
      uIonInner: { value: new THREE.Color(spec.ionColorHex) },
      uIonOuter: { value: new THREE.Color(spec.ionOuterColorHex) },
      uDustInner: { value: new THREE.Color(spec.dustColorHex) },
      uDustOuter: { value: new THREE.Color(spec.dustOuterColorHex) },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute float aStream;
      attribute vec3 aSpread;
      attribute float aSize;

      uniform float uTime;
      uniform float uSolarHeat;
      uniform vec3 uAntiSolarDir;
      uniform vec3 uTrailLagDir;
      uniform float uIonLength;
      uniform float uDustLength;

      varying float vAge;
      varying float vStream;
      varying float vSparkle;

      void main() {
        // Ion plasma streams faster away from the Sun; heavier dust particles drift & curve along orbital wake
        float flowRate = mix(0.34, 0.19, aStream) * (0.55 + uSolarHeat * 0.95);
        float age = fract(aSeed + uTime * flowRate);
        vAge = age;
        vStream = aStream;
        vSparkle = 0.72 + 0.28 * sin(uTime * 6.0 + aSpread.z * 3.0 + aSeed * 25.0);

        vec3 ionDir = normalize(uAntiSolarDir);
        vec3 dustDir = normalize(mix(ionDir, normalize(uTrailLagDir), clamp(age * 0.68, 0.0, 0.72)));
        vec3 axis = normalize(mix(ionDir, dustDir, aStream));

        // Build stable orthonormal basis around the tail flow axis
        vec3 upRef = abs(axis.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 tangentA = normalize(cross(upRef, axis));
        vec3 tangentB = normalize(cross(axis, tangentA));

        float maxLen = mix(uIonLength, uDustLength, aStream) * (0.34 + uSolarHeat * 1.15);
        float alongDist = pow(age, 1.16) * maxLen;

        // Solar-wind Alfvén turbulence ripples down the plasma tail
        float coneWidth = mix(1.8 + age * 11.5, 3.0 + age * 21.0, aStream) * (0.65 + uSolarHeat * 0.55);
        float wave = sin(age * 11.0 - uTime * 3.8 + aSpread.z) * (0.7 + age * 2.2) * (1.0 - aStream * 0.45);

        vec3 localOffset =
          axis * alongDist +
          tangentA * (aSpread.x * coneWidth + wave) +
          tangentB * (aSpread.y * coneWidth + cos(age * 9.0 - uTime * 3.1 + aSpread.z) * (0.4 + age * 1.4));

        vec4 mvPos = modelViewMatrix * vec4(localOffset, 1.0);
        gl_Position = projectionMatrix * mvPos;

        float distScale = 1050.0 / max(22.0, -mvPos.z);
        float sizeLife = smoothstep(0.0, 0.08, age) * (1.0 - age * 0.42);
        gl_PointSize = clamp(aSize * (1.2 + uSolarHeat * 1.15) * sizeLife * distScale, 1.5, 24.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uSolarHeat;
      uniform vec3 uIonInner;
      uniform vec3 uIonOuter;
      uniform vec3 uDustInner;
      uniform vec3 uDustOuter;

      varying float vAge;
      varying float vStream;
      varying float vSparkle;

      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float r2 = dot(uv, uv) * 4.0;
        if (r2 > 1.0) discard;

        // Soft glowing plasma/dust kernel
        float kernel = exp(-r2 * 3.1);
        vec3 ionCol = mix(uIonInner, uIonOuter, smoothstep(0.06, 0.88, vAge));
        vec3 dustCol = mix(uDustInner, uDustOuter, smoothstep(0.08, 0.92, vAge));
        vec3 col = mix(ionCol, dustCol, vStream);

        float fadeIn = smoothstep(0.0, 0.07, vAge);
        float fadeOut = 1.0 - smoothstep(0.48, 1.0, vAge);
        float innerHeatBoost = 0.16 + uSolarHeat * 0.84;
        float alpha = kernel * fadeIn * fadeOut * innerHeatBoost * vSparkle * mix(0.76, 0.62, vStream);
        if (alpha < 0.008) discard;

        gl_FragColor = vec4(col * (1.15 + uSolarHeat * 0.65), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const tailParticles = new THREE.Points(tailParticleGeo, tailParticleMat);
  tailParticles.frustumCulled = false;
  group.add(tailParticles);

  // 3e. Steeply inclined highly elliptical comet orbit path
  const segs = 220;
  const orbitPts: THREE.Vector3[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    orbitPts.push(
      evaluateEllipticalOrbitPoint(
        semiMajorAxis,
        eccentricity,
        inclinationDeg,
        ascendingNodeDeg,
        a,
        new THREE.Vector3(),
        argumentOfPeriapsisDeg,
      ),
    );
  }
  const orbitGeo = new THREE.BufferGeometry().setFromPoints(orbitPts);
  const orbitMat = new THREE.LineBasicMaterial({
    color: spec.ionColorHex,
    transparent: true,
    opacity: 0.24,
  });
  const orbitLine = new THREE.LineLoop(orbitGeo, orbitMat);

  disposables.push(() => {
    nucGeo.dispose();
    nucMat.dispose();
    comaGeo.dispose();
    comaMat.dispose();
    ionGeo.dispose();
    ionMat.dispose();
    dustGeo.dispose();
    dustMat.dispose();
    tailParticleGeo.dispose();
    tailParticleMat.dispose();
    orbitGeo.dispose();
    orbitMat.dispose();
  });

  // Initialize position & initial tangent wake
  evaluateEllipticalOrbitPoint(
    semiMajorAxis,
    eccentricity,
    inclinationDeg,
    ascendingNodeDeg,
    angle - orbitDirection * 0.02,
    prevWorldPos,
    argumentOfPeriapsisDeg,
  );
  evaluateEllipticalOrbitPoint(
    semiMajorAxis,
    eccentricity,
    inclinationDeg,
    ascendingNodeDeg,
    angle,
    worldPos,
    argumentOfPeriapsisDeg,
  );
  group.position.copy(worldPos);

  return {
    id: spec.id,
    group,
    orbitLine,
    worldPos,
    name: spec.name,
    spec,
    getSolarHeat: () => currentSolarHeat,
    setOrbitVisible: (visible: boolean) => {
      orbitLine.visible = visible;
    },
    update: (dt: number, elapsed: number) => {
      prevWorldPos.copy(worldPos);
      // Kepler's Second Law: whips dramatically faster as the comet dives through perihelion!
      const distNorm = Math.max(0.18, 1 - eccentricity * Math.cos(angle));
      angle += (orbitDirection * dt * orbitalRate) / (distNorm * distNorm);
      evaluateEllipticalOrbitPoint(
        semiMajorAxis,
        eccentricity,
        inclinationDeg,
        ascendingNodeDeg,
        angle,
        worldPos,
        argumentOfPeriapsisDeg,
      );
      group.position.copy(worldPos);
      nucleus.rotation.x += dt * 0.68;
      nucleus.rotation.y += dt * 0.44;

      // Anti-solar vector (pointing strictly away from the Sun at origin)
      const distToSun = Math.max(40, worldPos.length());
      _sunAway.copy(worldPos).normalize();
      _tailQuat.setFromUnitVectors(_yAxis, _sunAway);
      tailsPivot.quaternion.copy(_tailQuat);

      // Orbital wake vector (pointing opposite to live comet motion for curved dust tail lag)
      _trailLag.subVectors(prevWorldPos, worldPos);
      if (_trailLag.lengthSq() > 1e-8) {
        _trailLag.normalize();
      } else {
        _trailLag.copy(_sunAway);
      }

      // Sublimation & trailing particle tail intensify sharply when approaching the inner Solar System
      const innerProx = THREE.MathUtils.clamp(
        1.0 - (distToSun - 420) / Math.max(800, innerFlareRadius),
        0.06,
        1.32,
      );
      currentSolarHeat = innerProx;

      const tailLenScale = 0.32 + innerProx * 1.12;
      tailsPivot.scale.set(0.75 + innerProx * 0.35, tailLenScale, 0.75 + innerProx * 0.35);
      coma.scale.setScalar(0.72 + innerProx * 0.65);

      comaMat.uniforms.uSolarHeat.value = innerProx;
      ionMat.uniforms.uTime.value = elapsed;
      ionMat.uniforms.uSolarHeat.value = innerProx;
      dustMat.uniforms.uTime.value = elapsed;
      dustMat.uniforms.uSolarHeat.value = innerProx;

      // Update GPU Trailing Particle Tail Shader uniforms
      tailParticleMat.uniforms.uTime.value = elapsed;
      tailParticleMat.uniforms.uSolarHeat.value = innerProx;
      tailParticleMat.uniforms.uAntiSolarDir.value.copy(_sunAway);
      tailParticleMat.uniforms.uTrailLagDir.value.copy(_trailLag);
    },
    dispose: () => {
      disposables.forEach((fn) => fn());
    },
  };
}

// =========================================================================
// 4. POLAR AURORA OVAL CURTAINS (EARTH, JUPITER, SATURN)
// =========================================================================

export interface PlanetaryAuroraRig {
  group: THREE.Group;
  update: (elapsed: number) => void;
  dispose: () => void;
}

export function createPlanetaryAuroraRig(
  planetRadius: number,
  primaryHex: string,
  secondaryHex: string,
  intensity: number,
): PlanetaryAuroraRig {
  const group = new THREE.Group();
  const rOval = planetRadius * 0.44;
  const hCurtain = planetRadius * 0.22;
  const crownGeo = new THREE.CylinderGeometry(rOval * 1.16, rOval * 0.88, hCurtain, 48, 1, true);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPrimary: { value: new THREE.Color(primaryHex) },
      uSecondary: { value: new THREE.Color(secondaryHex) },
      uIntensity: { value: intensity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        vUv = uv;
        vec3 p = position;
        // Undulating magnetic field curtain ripple
        float wave = sin(uv.x * 31.4159 + uTime * 1.8) * 0.045 + cos(uv.x * 18.84 - uTime * 1.2) * 0.03;
        p.x += p.x * wave;
        p.z += p.z * wave;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        float vertFade = sin(vUv.y * 3.14159265);
        float ribbons = 0.5 + 0.5 * sin(vUv.x * 37.699 + uTime * 2.1 + sin(vUv.x * 12.56 - uTime));
        float fine = 0.5 + 0.5 * cos(vUv.x * 75.398 - uTime * 2.8);
        float mask = pow(max(0.0, vertFade), 1.35) * (0.45 + 0.55 * ribbons * fine);
        vec3 col = mix(uPrimary, uSecondary, vUv.y * 0.85 + 0.15 * ribbons);
        gl_FragColor = vec4(col * 1.4, mask * uIntensity * 0.68);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const northCrown = new THREE.Mesh(crownGeo, mat);
  northCrown.position.y = planetRadius * 0.94;
  group.add(northCrown);

  const southCrown = new THREE.Mesh(crownGeo, mat);
  southCrown.position.y = -planetRadius * 0.94;
  southCrown.rotation.z = Math.PI;
  group.add(southCrown);

  return {
    group,
    update: (elapsed: number) => {
      mat.uniforms.uTime.value = elapsed;
    },
    dispose: () => {
      crownGeo.dispose();
      mat.dispose();
    },
  };
}

// =========================================================================
// 5. MAGNETOSPHERIC RADIATION BELT TORUS (VAN ALLEN & JOVIAN TORUS)
// =========================================================================

export interface RadiationBeltRig {
  mesh: THREE.Mesh;
  update: (elapsed: number) => void;
  dispose: () => void;
}

export function createRadiationBeltRig(
  planetRadius: number,
  innerScale: number,
  outerScale: number,
  colorHex: string,
  intensity: number,
): RadiationBeltRig {
  const majorR = planetRadius * ((innerScale + outerScale) * 0.5);
  const tubeR = planetRadius * Math.max(0.22, (outerScale - innerScale) * 0.36);
  const geo = new THREE.TorusGeometry(majorR, tubeR, 20, 72);
  geo.rotateX(Math.PI / 2);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: intensity },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        float ndv = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float shell = pow(1.0 - ndv, 1.85);
        float flux = 0.65 + 0.35 * sin(vUv.x * 25.1327 - uTime * 2.2) * cos(vUv.y * 12.566 + uTime * 1.4);
        float alpha = shell * flux * uIntensity * 0.24;
        gl_FragColor = vec4(uColor * 1.25, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 3;

  return {
    mesh,
    update: (elapsed: number) => {
      mat.uniforms.uTime.value = elapsed;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

export function createInclinedOrbitLine(
  semiMajorAxis: number,
  eccentricity: number,
  inclinationDeg: number,
  ascendingNodeDeg: number,
  swatchHex: string,
  segments = 256,
  argumentOfPeriapsisDeg = 0,
): { line: THREE.LineLoop; dispose: () => void } {
  const pts: THREE.Vector3[] = [];
  for (let s = 0; s < segments; s++) {
    const a = (s / segments) * Math.PI * 2;
    evaluateEllipticalOrbitPoint(
      semiMajorAxis,
      eccentricity,
      inclinationDeg,
      ascendingNodeDeg,
      a,
      _orbitVec,
      argumentOfPeriapsisDeg,
    );
    pts.push(_orbitVec.clone());
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color: swatchHex,
    transparent: true,
    opacity: 0.22,
  });
  const line = new THREE.LineLoop(geo, mat);
  return {
    line,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
