import * as THREE from 'three';
import type { PlanetData } from '../../data/solarSystem';

export type CyclonicStormStyle =
  | 'great-red-spot'
  | 'north-hexagon'
  | 'dark-vortex'
  | 'polar-vortex'
  | 'terran-cyclones';

export interface CyclonicStormConfig {
  style: CyclonicStormStyle;
  primaryColor: string;
  secondaryColor: string;
  intensity: number;
  speed: number;
  latitudeDeg?: number;
}

export interface CyclonicStormRig {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  style: CyclonicStormStyle;
  update: (elapsed: number, dt: number, sunDir: THREE.Vector3) => void;
  dispose: () => void;
}

const STORM_STYLE_INDEX: Record<CyclonicStormStyle, number> = {
  'great-red-spot': 0,
  'north-hexagon': 1,
  'dark-vortex': 2,
  'polar-vortex': 3,
  'terran-cyclones': 4,
};

const CYCLONIC_STORM_VERTEX_SHADER = /* glsl */ `
  varying vec3 vLocalDir;
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  void main() {
    vLocalDir = normalize(position);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const CYCLONIC_STORM_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform float uIntensity;
  uniform float uSpeed;
  uniform float uStormStyle;
  uniform float uLatitudeRad;
  uniform vec3 uSunDir;

  varying vec3 vLocalDir;
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  const float PI = 3.14159265359;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float noise3D(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);

    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

    float nx00 = mix(n000, n100, f.x);
    float nx10 = mix(n010, n110, f.x);
    float nx01 = mix(n001, n101, f.x);
    float nx11 = mix(n011, n111, f.x);

    float nxy0 = mix(nx00, nx10, f.y);
    float nxy1 = mix(nx01, nx11, f.y);
    return mix(nxy0, nxy1, f.z);
  }

  float fbm(vec3 p) {
    float sum = 0.0;
    float amp = 0.52;
    for (int i = 0; i < 4; i++) {
      sum += amp * noise3D(p);
      p = p * 2.04 + vec3(13.1, -7.4, 5.7);
      amp *= 0.5;
    }
    return sum;
  }

  float wrapLonDelta(float a, float b) {
    float d = a - b;
    return atan(sin(d), cos(d));
  }

  // Evaluates a logarithmic swirling spiral cyclone eye + turbulent cloud arms at (eyeLat, eyeLon)
  vec2 evalSpiralCyclone(
    float lat,
    float lon,
    float eyeLat,
    float eyeLon,
    float rx,
    float ry,
    float twist,
    float phase,
    float armCount
  ) {
    float dLon = wrapLonDelta(lon, eyeLon) * max(0.28, cos(eyeLat));
    float dLat = lat - eyeLat;
    vec2 q = vec2(dLon / rx, dLat / ry);
    float r = length(q);
    if (r > 1.9) return vec2(0.0);

    float ang = atan(q.y, q.x);
    float spiralAng = ang + twist * exp(-r * 1.28) - phase;
    float radialEnv = exp(-r * r * 1.38) * smoothstep(1.82, 0.42, r);
    float eyeWall = smoothstep(0.06, 0.26, r);
    float arms = 0.5 + 0.5 * sin(spiralAng * armCount - r * 7.8);
    arms = pow(arms, 1.32);

    vec3 swirlSample = vec3(
      cos(spiralAng) * (1.85 + r * 2.9),
      sin(spiralAng) * (1.85 + r * 2.9),
      r * 3.4 - phase * 0.48
    );
    float turb = fbm(swirlSample);
    float core = exp(-r * r * 2.1) * (0.62 + 0.38 * turb);
    float density = radialEnv * mix(0.38, 1.0, arms * (0.55 + 0.65 * turb)) * mix(0.42, 1.0, eyeWall);
    return vec2(clamp(density, 0.0, 1.0), clamp(core, 0.0, 1.0));
  }

  void main() {
    vec3 dir = normalize(vLocalDir);
    float lat = asin(clamp(dir.y, -1.0, 1.0));
    float lon = atan(dir.z, dir.x);
    float t = uTime * uSpeed;

    vec3 stormColor = uPrimaryColor;
    float alpha = 0.0;

    if (uStormStyle < 0.5) {
      // STYLE 0: JUPITER — Great Red Spot anticyclone + Oval BA + wake eddies + Juno circumpolar cyclone cluster
      float spotLon = 0.55 + t * 0.065;
      vec2 grs = evalSpiralCyclone(lat, lon, uLatitudeRad, spotLon, 0.36, 0.19, 5.8, t * 0.9, 2.0);

      // Oval BA & turbulent lee-wave eddies trailing east & north of the Great Red Spot
      vec2 ovalBA = evalSpiralCyclone(lat, lon, uLatitudeRad - 0.19, spotLon + 0.56, 0.16, 0.095, -4.8, t * 1.12, 2.0);
      vec2 wakeEddy = evalSpiralCyclone(lat, lon, uLatitudeRad + 0.25, spotLon - 0.84, 0.18, 0.105, 4.4, -t * 0.94, 2.0);

      // Juno octagonal circumpolar cyclone ring at high northern & southern latitudes
      float polarMask = smoothstep(1.04, 1.42, abs(lat));
      float polarSwirl = fbm(vec3(dir.xz * 8.0 + vec2(cos(t * 0.35), sin(t * 0.35)), dir.y * 4.2 + t * 0.14));
      float polarCyclones = polarMask * smoothstep(0.4, 0.78, polarSwirl) * 0.64;

      // Differential zonal jet-stream shear filaments wrapping the equatorial belts
      float jetDir = sign(sin(lat * 9.5));
      float bandShear = fbm(vec3(lon * 2.4 + t * 0.22 * jetDir, lat * 11.0, t * 0.09));
      float jetFilaments = smoothstep(0.54, 0.84, bandShear) * (1.0 - smoothstep(0.92, 1.34, abs(lat))) * 0.3;

      float redMask = clamp(grs.x * 1.2, 0.0, 1.0);
      float paleMask = clamp(ovalBA.x * 0.92 + wakeEddy.x * 0.78 + jetFilaments, 0.0, 1.0);

      vec3 deepCore = uPrimaryColor * 0.58;
      vec3 fieryCollar = mix(uPrimaryColor, uSecondaryColor, 0.65);
      stormColor = mix(fieryCollar, deepCore, grs.y * 0.78);
      stormColor = mix(stormColor, uSecondaryColor, clamp(paleMask * 0.84, 0.0, 1.0));
      stormColor = mix(stormColor, mix(uSecondaryColor, vec3(0.54, 0.7, 0.92), 0.56), polarCyclones);

      alpha = clamp(redMask * 0.94 + paleMask * 0.58 + polarCyclones * 0.74, 0.0, 0.95);
    } else if (uStormStyle < 1.5) {
      // STYLE 1: SATURN — Iconic North Polar Hexagon standing jet wave + rotating polar hurricane eye
      float northColat = (PI * 0.5) - lat;
      float hexAngle = lon + t * 0.19;
      float hexMod = 1.0 + 0.088 * cos(6.0 * hexAngle);
      float hexRadius = northColat * hexMod;

      float hexWall = exp(-pow((hexRadius - 0.255) / 0.066, 2.0));
      float hexSwirl = fbm(vec3(cos(hexAngle * 2.0) * 3.1, sin(hexAngle * 2.0) * 3.1, hexRadius * 14.5 - t * 0.48));
      float hexJet = hexWall * (0.6 + 0.6 * hexSwirl);

      float polarEye = smoothstep(0.24, 0.05, hexRadius) * smoothstep(0.015, 0.065, northColat);
      float eyeSpiral = 0.5 + 0.5 * sin(lon * 4.0 - northColat * 34.0 - t * 1.65);
      float innerVortex = polarEye * (0.54 + 0.46 * eyeSpiral);

      // Mid-latitude golden ribbon super-storm bands
      float ribbonLat = exp(-pow((lat - 0.42) / 0.14, 2.0)) + exp(-pow((lat + 0.36) / 0.12, 2.0)) * 0.78;
      float ribbonNoise = fbm(vec3(lon * 3.2 + t * 0.24, lat * 9.5, t * 0.1));
      float ribbons = ribbonLat * smoothstep(0.45, 0.82, ribbonNoise) * 0.45;

      stormColor = mix(uPrimaryColor, uSecondaryColor, clamp(innerVortex * 0.88 + hexJet * 0.34, 0.0, 1.0));
      stormColor = mix(stormColor, uPrimaryColor * 1.14, ribbons * 0.65);
      alpha = clamp(hexJet * 0.9 + innerVortex * 0.84 + ribbons * 0.54, 0.0, 0.94);
    } else if (uStormStyle < 2.5) {
      // STYLE 2: NEPTUNE — Supersonic Great Dark Spot + Scooter storm + bright methane companion cirrus
      float spotLon = 0.92 + t * 0.12;
      vec2 gds = evalSpiralCyclone(lat, lon, uLatitudeRad, spotLon, 0.33, 0.18, 6.1, t * 1.22, 2.0);
      vec2 scooter = evalSpiralCyclone(lat, lon, uLatitudeRad - 0.34, spotLon + 1.24, 0.16, 0.095, -5.2, t * 1.48, 2.0);
      vec2 northVortex = evalSpiralCyclone(lat, lon, -uLatitudeRad + 0.14, spotLon - 1.55, 0.2, 0.11, 4.8, t * 1.1, 2.0);

      // Luminous high-altitude white methane companion clouds hugging the Great Dark Spot rim
      float dLon = wrapLonDelta(lon, spotLon) * max(0.28, cos(uLatitudeRad));
      float dLat = lat - uLatitudeRad;
      float rSpot = length(vec2(dLon / 0.36, dLat / 0.2));
      float companionArc = exp(-pow((rSpot - 0.96) / 0.22, 2.0)) * smoothstep(-0.08, 0.13, dLat);

      // Supersonic equatorial & mid-latitude methane cirrus jet streaks (2,100 km/h winds)
      float cirrusNoise = fbm(vec3(lon * 5.2 + t * 0.42, lat * 12.5, t * 0.18));
      float cirrusStreaks = smoothstep(0.53, 0.83, cirrusNoise) * (0.3 + 0.7 * exp(-pow((abs(lat) - 0.45) / 0.26, 2.0)));
      float brightMethane = clamp(companionArc * (0.58 + 0.62 * cirrusNoise) + cirrusStreaks * 0.62 + scooter.x * 0.78, 0.0, 1.0);

      float darkMask = clamp(gds.x + northVortex.x * 0.75, 0.0, 1.0);
      stormColor = mix(uPrimaryColor * 0.56, uSecondaryColor, clamp(brightMethane * 1.18, 0.0, 1.0));
      alpha = clamp(darkMask * 0.9 + brightMethane * 0.8, 0.0, 0.94);
    } else if (uStormStyle < 3.5) {
      // STYLE 3: URANUS — Bright seasonal polar hood cyclone collar + high-latitude methane storm plumes
      float northColat = (PI * 0.5) - lat;
      float hood = smoothstep(0.68, 0.16, northColat);
      float hoodSwirl = fbm(vec3(dir.xz * 6.5 + vec2(cos(t * 0.28), sin(t * 0.28)), dir.y * 5.0 + t * 0.12));
      float collar = exp(-pow((northColat - 0.42) / 0.11, 2.0)) * (0.55 + 0.45 * hoodSwirl);
      vec2 plume1 = evalSpiralCyclone(lat, lon, 0.48, 0.7 + t * 0.09, 0.22, 0.12, 4.6, t * 0.9, 2.0);
      vec2 plume2 = evalSpiralCyclone(lat, lon, -0.36, -1.4 + t * 0.075, 0.19, 0.11, -4.4, t * 0.8, 2.0);

      float stormMask = clamp(hood * (0.36 + 0.42 * hoodSwirl) + collar * 0.72 + plume1.x * 0.82 + plume2.x * 0.68, 0.0, 1.0);
      stormColor = mix(uPrimaryColor, uSecondaryColor, clamp(collar * 0.75 + plume1.y * 0.6 + hoodSwirl * 0.45, 0.0, 1.0));
      alpha = stormMask * 0.84;
    } else {
      // STYLE 4: TERRAN / HABITABLE WORLDS — Rotating mesoscale spiral cyclones / typhoons
      float cLat = abs(uLatitudeRad);
      vec2 c1 = evalSpiralCyclone(lat, lon, cLat, 0.45 + t * 0.07, 0.28, 0.24, 6.2, t * 0.95, 3.0);
      vec2 c2 = evalSpiralCyclone(lat, lon, -cLat * 0.92, -1.65 + t * 0.055, 0.26, 0.22, -5.8, t * 0.82, 3.0);
      vec2 c3 = evalSpiralCyclone(lat, lon, cLat * 1.48, 2.35 - t * 0.06, 0.24, 0.20, 5.4, t * 0.88, 2.0);

      float totalStorm = clamp(c1.x + c2.x + c3.x, 0.0, 1.0);
      float coreBright = clamp(c1.y + c2.y + c3.y, 0.0, 1.0);
      stormColor = mix(uSecondaryColor, uPrimaryColor, smoothstep(0.15, 0.72, totalStorm + coreBright * 0.35));
      alpha = totalStorm * 0.88;
    }

    // Physically grounded solar illumination across the planet's dayside & terminator
    vec3 N = normalize(vWorldNormal);
    float ndl = dot(N, normalize(uSunDir));
    float dayLight = smoothstep(-0.24, 0.42, ndl);
    float terminatorScatter = exp(-pow((ndl + 0.04) / 0.24, 2.0)) * 0.22;
    float ndv = max(dot(N, normalize(vViewDir)), 0.0);
    float limbLift = mix(0.84, 1.18, pow(1.0 - ndv, 2.0));

    vec3 litColor = stormColor * (0.15 + 0.92 * dayLight) * limbLift + uSecondaryColor * terminatorScatter * 0.45;
    float finalAlpha = clamp(alpha * uIntensity * (0.28 + 0.72 * dayLight), 0.0, 0.94);
    if (finalAlpha < 0.008) discard;

    gl_FragColor = vec4(litColor, finalAlpha);
  }
`;

/**
 * Resolves a planet's cyclonic storm configuration from explicit PlanetData.cyclonicStorms
 * or infers a realistic giant-planet vortex shader profile from planetary properties.
 */
export function resolvePlanetCyclonicStormConfig(planet: PlanetData): CyclonicStormConfig | null {
  if (planet.cyclonicStorms) {
    return planet.cyclonicStorms;
  }
  const cat = planet.category.toLowerCase();
  if (cat.includes('gas giant')) {
    return {
      style: planet.stormFeature === 'north-hexagon' ? 'north-hexagon' : 'great-red-spot',
      primaryColor: planet.swatch,
      secondaryColor: '#f8e6cf',
      intensity: 0.78,
      speed: 0.56,
      latitudeDeg: -22,
    };
  }
  if (cat.includes('ice giant')) {
    return {
      style: 'dark-vortex',
      primaryColor: planet.swatch,
      secondaryColor: '#e0f2fe',
      intensity: 0.74,
      speed: 0.68,
      latitudeDeg: -20,
    };
  }
  return null;
}

/**
 * Builds the procedural upper-atmosphere cyclonic storm shader mesh for gas giants, ice giants,
 * and storm-active terrestrial worlds.
 */
export function createCyclonicStormShaderRig(
  planetRadius: number,
  config: CyclonicStormConfig,
): CyclonicStormRig {
  const geo = new THREE.SphereGeometry(planetRadius * 1.024, 64, 48);
  const styleIndex = STORM_STYLE_INDEX[config.style] ?? 0;
  const latDeg = config.latitudeDeg ?? (config.style === 'north-hexagon' ? 78 : -22);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPrimaryColor: { value: new THREE.Color(config.primaryColor) },
      uSecondaryColor: { value: new THREE.Color(config.secondaryColor) },
      uIntensity: { value: config.intensity },
      uSpeed: { value: config.speed },
      uStormStyle: { value: styleIndex },
      uLatitudeRad: { value: THREE.MathUtils.degToRad(latDeg) },
      uSunDir: { value: new THREE.Vector3(1, 0, 0) },
    },
    vertexShader: CYCLONIC_STORM_VERTEX_SHADER,
    fragmentShader: CYCLONIC_STORM_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.FrontSide,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = 1;

  return {
    mesh,
    material,
    style: config.style,
    update(elapsed: number, dt: number, sunDir: THREE.Vector3) {
      material.uniforms.uTime.value = elapsed;
      material.uniforms.uSunDir.value.copy(sunDir);
      // Gentle differential super-rotation relative to the lower cloud deck
      mesh.rotation.y += dt * config.speed * 0.085;
    },
    dispose() {
      geo.dispose();
      material.dispose();
    },
  };
}
