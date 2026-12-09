import * as THREE from 'three';

// Re-export the dedicated procedural Cyclonic Storm Shader module for full backwards compatibility
export {
  createCyclonicStormShaderRig as createCyclonicStormRig,
  createCyclonicStormShaderRig,
  resolvePlanetCyclonicStormConfig,
} from './shaders/cyclonicStormShader';
export type {
  CyclonicStormConfig,
  CyclonicStormRig,
  CyclonicStormStyle,
} from './shaders/cyclonicStormShader';

export interface RadiationBeltParticleRig {
  points: THREE.Points;
  material: THREE.ShaderMaterial;
  update: (elapsed: number) => void;
  dispose: () => void;
}

const RADIATION_PARTICLE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPlanetRadius;
  uniform float uPixelRatio;

  attribute float aShellL;
  attribute float aAzimuth;
  attribute float aBouncePhase;
  attribute float aPitchLimit;
  attribute float aDriftRate;
  attribute float aBounceRate;
  attribute float aSize;
  attribute float aEnergy;
  attribute float aSpecies; // 0.0 = inner high-energy proton belt, 1.0 = outer relativistic electron belt

  varying float vEnergy;
  varying float vTwinkle;
  varying float vLatFade;
  varying float vSpecies;
  varying float vMirrorGlow;

  void main() {
    // Dipole magnetic mirror oscillation along field lines: r(lambda) = L * R * cos^2(lambda)
    float bounceArg = aBouncePhase + uTime * aBounceRate;
    float mirrorCycle = sin(bounceArg);
    float lat = mirrorCycle * aPitchLimit;
    float cosLat = cos(lat);
    float sinLat = sin(lat);

    float r = aShellL * uPlanetRadius * cosLat * cosLat;
    // Protons drift westward while relativistic electrons drift eastward around the magnetic dipole
    float driftSign = mix(-1.0, 1.0, aSpecies);
    float phi = aAzimuth + uTime * aDriftRate * driftSign;

    // Helical Larmor cyclotron gyration around the guiding dipole magnetic field line
    float gyroPhase = uTime * (4.6 + aEnergy * 4.2) + aBouncePhase * 5.0;
    float gyroAmp = uPlanetRadius * mix(0.022, 0.014, aSpecies) * (0.55 + aEnergy * 0.78);

    vec3 pos = vec3(
      r * cosLat * cos(phi),
      r * sinLat,
      r * cosLat * sin(phi)
    );
    pos.x += cos(gyroPhase) * gyroAmp;
    pos.y += sin(gyroPhase) * gyroAmp * 0.65;
    pos.z += sin(gyroPhase * 1.15) * gyroAmp;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(1.5, -mvPos.z);

    // Charged particles pause & brighten near magnetic mirror turning points
    vEnergy = aEnergy;
    vSpecies = aSpecies;
    vMirrorGlow = pow(abs(mirrorCycle), 3.0);
    vTwinkle = 0.72 + 0.28 * sin(uTime * (3.2 + aEnergy * 4.8) + aAzimuth * 11.0);
    vLatFade = smoothstep(1.22, 0.18, abs(lat));

    float pointSize = aSize * uPlanetRadius * uPixelRatio * (38.0 / dist) * (1.0 + vMirrorGlow * 0.35);
    gl_PointSize = clamp(pointSize, 2.0, 24.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const RADIATION_PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uInnerSpeciesColor;
  uniform float uIntensity;

  varying float vEnergy;
  varying float vTwinkle;
  varying float vLatFade;
  varying float vSpecies;
  varying float vMirrorGlow;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv) * 2.0;
    if (d > 1.0) discard;

    float core = exp(-d * d * 8.2);
    float halo = pow(max(0.0, 1.0 - d), 2.15) * 0.68;
    float mask = core + halo;

    vec3 baseCol = mix(uInnerSpeciesColor, uColor, vSpecies);
    vec3 hotTint = mix(baseCol, vec3(0.92, 0.98, 1.0), 0.36 + vEnergy * 0.45 + vMirrorGlow * 0.22);
    vec3 col = mix(baseCol, hotTint, core * 0.86) * (1.18 + vEnergy * 0.65 + vMirrorGlow * 0.35);
    float alpha = clamp(mask * uIntensity * vTwinkle * vLatFade * 0.84, 0.0, 1.0);

    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Builds a GPU-animated dipole radiation belt particle system rendering trapped ionized
 * inner protons and outer relativistic electrons spiraling along planetary magnetic field lines.
 */
export function createRadiationBeltParticleRig(
  planetRadius: number,
  innerScale: number,
  outerScale: number,
  colorHex: string,
  intensity: number,
  particleCount = 1800,
): RadiationBeltParticleRig {
  const geo = new THREE.BufferGeometry();

  const positions = new Float32Array(particleCount * 3);
  const shellL = new Float32Array(particleCount);
  const azimuth = new Float32Array(particleCount);
  const bouncePhase = new Float32Array(particleCount);
  const pitchLimit = new Float32Array(particleCount);
  const driftRate = new Float32Array(particleCount);
  const bounceRate = new Float32Array(particleCount);
  const sizes = new Float32Array(particleCount);
  const energies = new Float32Array(particleCount);
  const species = new Float32Array(particleCount);

  // Deterministic pseudo-random generator for clean, repeatable magnetosphere geometry
  let seed = Math.floor(planetRadius * 131 + innerScale * 977 + outerScale * 541) >>> 0;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < particleCount; i++) {
    // Inner high-energy proton belt vs. outer relativistic electron belt separated by a sparse slot region
    const inInnerZone = rand() < 0.42;
    const zoneT = inInnerZone
      ? 0.04 + Math.pow(rand(), 1.15) * 0.34
      : 0.46 + Math.pow(rand(), 0.9) * 0.54;
    const L = innerScale + (outerScale - innerScale) * zoneT;
    const az = rand() * Math.PI * 2;
    const bp = rand() * Math.PI * 2;
    const pLimit = 0.36 + rand() * 0.6;
    const energy = rand();

    // Inner belt drifts & bounces faster (stronger dipole field gradient)
    const speedBoost = 1.42 - zoneT * 0.65;
    shellL[i] = L;
    azimuth[i] = az;
    bouncePhase[i] = bp;
    pitchLimit[i] = pLimit;
    driftRate[i] = (0.16 + rand() * 0.24) * speedBoost;
    bounceRate[i] = (0.82 + rand() * 1.2) * speedBoost;
    sizes[i] = 0.095 + Math.pow(rand(), 1.75) * 0.24;
    energies[i] = energy;
    species[i] = inInnerZone ? 0.0 : 1.0;

    // Seed initial position at equator for valid geometry metadata
    positions[i * 3] = Math.cos(az) * L * planetRadius;
    positions[i * 3 + 1] = 0;
    positions[i * 3 + 2] = Math.sin(az) * L * planetRadius;
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aShellL', new THREE.BufferAttribute(shellL, 1));
  geo.setAttribute('aAzimuth', new THREE.BufferAttribute(azimuth, 1));
  geo.setAttribute('aBouncePhase', new THREE.BufferAttribute(bouncePhase, 1));
  geo.setAttribute('aPitchLimit', new THREE.BufferAttribute(pitchLimit, 1));
  geo.setAttribute('aDriftRate', new THREE.BufferAttribute(driftRate, 1));
  geo.setAttribute('aBounceRate', new THREE.BufferAttribute(bounceRate, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aEnergy', new THREE.BufferAttribute(energies, 1));
  geo.setAttribute('aSpecies', new THREE.BufferAttribute(species, 1));
  geo.boundingSphere = new THREE.Sphere(
    new THREE.Vector3(0, 0, 0),
    planetRadius * outerScale * 1.18,
  );

  // Inner proton species glows warmer/magenta-violet compared to the outer cyan/gold electron shell
  const outerCol = new THREE.Color(colorHex);
  const innerSpeciesCol = outerCol.clone().offsetHSL(0.14, 0.12, 0.08);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPlanetRadius: { value: planetRadius },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uColor: { value: outerCol },
      uInnerSpeciesColor: { value: innerSpeciesCol },
      uIntensity: { value: intensity },
    },
    vertexShader: RADIATION_PARTICLE_VERTEX_SHADER,
    fragmentShader: RADIATION_PARTICLE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geo, material);
  points.renderOrder = 4;

  return {
    points,
    material,
    update(elapsed: number) {
      material.uniforms.uTime.value = elapsed;
    },
    dispose() {
      geo.dispose();
      material.dispose();
    },
  };
}
