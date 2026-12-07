import * as THREE from 'three';
import { MoonData, PlanetData, SurfaceBiome, SurfacePin } from '../data/solarSystem';
import { createPlanetTextures, createRingTexture, createSoftGlowTexture } from './textures';
import { createSpaceShuttle, SpaceShuttleRig } from './shuttle';

export type SurfaceFlightPhase = 'descending' | 'exploring' | 'launching';

export interface SurfaceLandingTarget {
  id: string;
  name: string;
  isPlanet: boolean;
  atmosphericDensity: number;
  biome: SurfaceBiome;
  atmosphereColor: string;
  pins: SurfacePin[];
  hostPlanet?: PlanetData | null;
  moonTextureKind?: MoonData['textureKind'];
}

export interface SurfaceBeaconProjection {
  id: string;
  index: number;
  title: string;
  x: number;
  y: number;
  distanceMeters: number;
  visible: boolean;
}

export interface SurfaceExplorerTelemetry {
  targetId: string;
  targetName: string;
  isPlanetLanding: boolean;
  biome: SurfaceBiome;
  atmosphericDensity: number;
  phase: SurfaceFlightPhase;
  phaseProgress: number;
  biomeNote: string;
  xMeters: number;
  zMeters: number;
  altitudeMeters: number;
  headingDeg: number;
  beacons: SurfaceBeaconProjection[];
}

interface CraterSpec {
  cx: number;
  cz: number;
  radius: number;
  depth: number;
  hasPeak: boolean;
}

interface PlumeParticle {
  baseX: number;
  baseY: number;
  baseZ: number;
  vx: number;
  vy: number;
  vz: number;
  phase: number;
  maxHeight: number;
}

const CRATERS: CraterSpec[] = [
  { cx: -32, cz: -58, radius: 24, depth: 5.2, hasPeak: true },
  { cx: 46, cz: -42, radius: 19, depth: 3.8, hasPeak: false },
  { cx: -64, cz: 18, radius: 28, depth: 5.8, hasPeak: true },
  { cx: 58, cz: 34, radius: 16, depth: 3.1, hasPeak: false },
  { cx: 14, cz: -92, radius: 34, depth: 7.4, hasPeak: true },
  { cx: -18, cz: 62, radius: 22, depth: 4.2, hasPeak: false },
  { cx: 88, cz: -14, radius: 26, depth: 5.0, hasPeak: true },
  { cx: -82, cz: -72, radius: 31, depth: 6.1, hasPeak: true },
  { cx: 22, cz: 18, radius: 9.5, depth: 1.8, hasPeak: false },
  { cx: -24, cz: -12, radius: 7.5, depth: 1.4, hasPeak: false },
];

function evalTerrainHeight(x: number, z: number, atmoDensity: number, biome: SurfaceBiome): number {
  // Smooth landing pad plateau near origin (0, 0) to (0, -24) so shuttle & player spawn cleanly
  const padDist = Math.hypot(x, z + 10);
  const padFlat = THREE.MathUtils.smoothstep(padDist, 14, 34);

  // Higher atmospheric density weathers craters smoother and carves broader hills/dunes
  const craterAmp = THREE.MathUtils.lerp(1.0, biome === 'terran' ? 0.25 : 0.42, atmoDensity);
  const hillAmp = biome === 'terran' ? 1.45 : biome === 'desert' ? 1.25 : 1.0;

  let h =
    Math.sin(x * 0.028) * Math.cos(z * 0.025) * 3.9 * hillAmp +
    Math.sin(x * 0.075 + 1.4) * Math.sin(z * 0.068) * 1.45 +
    Math.cos((x + z) * 0.042) * 1.15;

  if (biome === 'desert') {
    // Wind-blown dune ridges
    h += Math.sin(x * 0.14 + Math.cos(z * 0.07) * 1.6) * (0.45 + atmoDensity * 0.65);
  } else if (biome === 'terran') {
    // Rolling valleys & coastal ridges
    h += Math.sin(x * 0.018 - 0.5) * Math.sin(z * 0.019 + 0.8) * 4.2;
  }

  for (const c of CRATERS) {
    const d = Math.hypot(x - c.cx, z - c.cz);
    const r = d / c.radius;
    if (r < 1.45) {
      if (r < 1.0) {
        const bowl = (r * r - 1.0) * c.depth * craterAmp;
        h += bowl;
        if (c.hasPeak && r < 0.28) {
          h += (1.0 - r / 0.28) * c.depth * 0.36 * craterAmp;
        }
      }
      // Raised ejecta rim right at r = 1.0
      const rim = Math.exp(-Math.pow((r - 1.02) / 0.16, 2)) * c.depth * 0.34 * craterAmp;
      h += rim;
    }
  }

  return h * padFlat;
}

export function resolveMoonLandingTarget(moon: MoonData, hostPlanet: PlanetData): SurfaceLandingTarget {
  let biome: SurfaceBiome = moon.surfaceBiome ?? 'barren';
  let density = moon.atmosphericDensity ?? 0.0;

  if (!moon.surfaceBiome) {
    if (moon.textureKind === 'io') biome = 'volcanic';
    else if (moon.textureKind === 'titan') biome = 'desert';
    else if (
      moon.textureKind === 'europa' ||
      moon.textureKind === 'enceladus' ||
      moon.textureKind === 'triton' ||
      moon.textureKind === 'icy' ||
      moon.textureKind === 'ganymede'
    ) {
      biome = 'icy';
    } else {
      biome = 'barren';
    }
  }

  if (moon.atmosphericDensity === undefined) {
    if (moon.id === 'titan') density = 0.92;
    else if (moon.id === 'triton') density = 0.16;
    else if (moon.id === 'io') density = 0.12;
    else if (moon.id === 'enceladus') density = 0.05;
    else if (moon.id === 'europa') density = 0.02;
    else density = 0.0;
  }

  return {
    id: moon.id,
    name: moon.name,
    isPlanet: false,
    atmosphericDensity: density,
    biome,
    atmosphereColor:
      moon.atmosphereColor ??
      (biome === 'icy' ? '#6ec8f0' : biome === 'volcanic' ? '#f59e0b' : '#4a6b94'),
    pins: moon.pins,
    hostPlanet,
    moonTextureKind: moon.textureKind,
  };
}

export function resolvePlanetLandingTarget(planet: PlanetData): SurfaceLandingTarget {
  return {
    id: planet.id,
    name: planet.name,
    isPlanet: true,
    atmosphericDensity: planet.atmosphericDensity,
    biome: planet.surfaceBiome,
    atmosphereColor: planet.atmosphereColor ?? '#6ba4ff',
    pins: planet.pins,
    hostPlanet: null,
  };
}

interface SurfacePalette {
  baseHex: string;
  accentHex: string;
  rockHex: string;
  atmoHex: string;
  fogHex: string;
  lightHex: string;
  dustHex: string;
  gravity: number;
  biomeNote: string;
}

function getSurfacePalette(target: SurfaceLandingTarget): SurfacePalette {
  switch (target.id) {
    case 'mercury':
      return {
        baseHex: '#7d7872',
        accentHex: '#b3aba0',
        rockHex: '#595550',
        atmoHex: '#181a24',
        fogHex: '#040508',
        lightHex: '#fff5de',
        dustHex: '#a8a29e',
        gravity: 9.2,
        biomeNote: 'Vacuum Barren Crust (0.00 atm) · Scorched Caloris Regolith',
      };
    case 'venus':
      return {
        baseHex: '#5c3c22',
        accentHex: '#d97706',
        rockHex: '#4a2e19',
        atmoHex: '#e08b32',
        fogHex: '#522c0c',
        lightHex: '#ffcf85',
        dustHex: '#f59e0b',
        gravity: 11.4,
        biomeNote: 'Super-Dense CO₂ Greenhouse (92 bar) · Basalt & Magma Fissures',
      };
    case 'earth':
      return {
        baseHex: '#4f7a44',
        accentHex: '#c8b48c',
        rockHex: '#64748b',
        atmoHex: '#4da6ff',
        fogHex: '#25507d',
        lightHex: '#fff9eb',
        dustHex: '#cbd5e1',
        gravity: 11.8,
        biomeNote: 'Nitrogen-Oxygen Biosphere (1.0 bar) · Terran Highlands & Coast',
      };
    case 'mars':
      return {
        baseHex: '#b85a35',
        accentHex: '#dfa06e',
        rockHex: '#7c3a22',
        atmoHex: '#d67e52',
        fogHex: '#3f1f14',
        lightHex: '#ffdfc2',
        dustHex: '#e88b5a',
        gravity: 9.0,
        biomeNote: 'Thin CO₂ Desert Dust (0.01 bar) · Wind-Carved Iron Dunes',
      };
    case 'titan':
      return {
        baseHex: '#a86b2d',
        accentHex: '#d99a4a',
        rockHex: '#6c4824',
        atmoHex: '#d98c36',
        fogHex: '#422810',
        lightHex: '#ffd18c',
        dustHex: '#d9984a',
        gravity: 7.4,
        biomeNote: 'Dense N₂ Haze (1.45 bar) · Hydrocarbon Dunes & Methane Shore',
      };
    case 'io':
      return {
        baseHex: '#bfa138',
        accentHex: '#e8d05a',
        rockHex: '#7a521e',
        atmoHex: '#c28b2c',
        fogHex: '#1d1507',
        lightHex: '#fff0b8',
        dustHex: '#f59e0b',
        gravity: 9.8,
        biomeNote: 'Tenuous SO₂ Volcanic Veil · Active Magma Veins & Sulfur Plumes',
      };
    case 'enceladus':
      return {
        baseHex: '#d2eaf6',
        accentHex: '#7fd4f5',
        rockHex: '#94bfd4',
        atmoHex: '#59b5e6',
        fogHex: '#0a1624',
        lightHex: '#e6f4ff',
        dustHex: '#bae6fd',
        gravity: 4.8,
        biomeNote: 'Cryo-Plume Ice Blanket · Active Subsurface Ocean Geysers',
      };
    case 'europa':
      return {
        baseHex: '#c2dce8',
        accentHex: '#995f4b',
        rockHex: '#7e9fb3',
        atmoHex: '#4ca6d8',
        fogHex: '#09131f',
        lightHex: '#e8f5ff',
        dustHex: '#bae6fd',
        gravity: 7.2,
        biomeNote: 'Fractured Water-Ice Shell · Tectonic Chaos Ice Ridges',
      };
    case 'triton':
      return {
        baseHex: '#c9a6bc',
        accentHex: '#e6d3e0',
        rockHex: '#8c7286',
        atmoHex: '#a87ca8',
        fogHex: '#18101c',
        lightHex: '#f6e0ee',
        dustHex: '#e9d5ff',
        gravity: 5.8,
        biomeNote: 'Thin N₂ Cryo-Frost Atmosphere · Active Nitrogen Geysers',
      };
    case 'mimas':
      return {
        baseHex: '#b4c0cc',
        accentHex: '#dbe7f2',
        rockHex: '#7a8796',
        atmoHex: '#4b6b8f',
        fogHex: '#050912',
        lightHex: '#edf4ff',
        dustHex: '#cbd5e1',
        gravity: 4.2,
        biomeNote: 'Vacuum Ice Crust · Sub-Saturnian Ring Horizon',
      };
    case 'miranda':
    case 'ariel':
    case 'titania':
      return {
        baseHex: '#9eb6c7',
        accentHex: '#c8e9f5',
        rockHex: '#6c8294',
        atmoHex: '#4db8d4',
        fogHex: '#06111b',
        lightHex: '#dff4ff',
        dustHex: '#a5f3fc',
        gravity: target.id === 'miranda' ? 4.3 : 5.4,
        biomeNote: 'Uranian Crystalline Ice Rifts · Vertical Ring System Overhead',
      };
    case 'umbriel':
    case 'oberon':
    case 'callisto':
      return {
        baseHex: '#6c6660',
        accentHex: '#9c948b',
        rockHex: '#4f4a45',
        atmoHex: '#252b38',
        fogHex: '#05070c',
        lightHex: '#f5efe6',
        dustHex: '#94a3b8',
        gravity: 6.2,
        biomeNote: 'Vacuum Carbonaceous Highlands · Ancient Crater Terrain',
      };
    case 'ganymede':
    case 'rhea':
    case 'iapetus':
      return {
        baseHex: '#9aa8b6',
        accentHex: '#cbd7e3',
        rockHex: '#6a7582',
        atmoHex: '#4a6b8c',
        fogHex: '#060a12',
        lightHex: '#e8f0ff',
        dustHex: '#cbd5e1',
        gravity: target.id === 'ganymede' ? 7.8 : 5.5,
        biomeNote: 'Grooved Silicate-Ice Terrane · Gas Giant Sky Horizon',
      };
    default:
      return {
        baseHex: '#898e96',
        accentHex: '#c2c7cf',
        rockHex: '#6b7078',
        atmoHex: '#1b2436',
        fogHex: '#04060b',
        lightHex: '#fff9ef',
        dustHex: '#cbd5e1',
        gravity: target.id === 'moon' ? 8.4 : 4.2,
        biomeNote:
          target.id === 'moon'
            ? 'Vacuum Mare Regolith (0.00 atm) · Historic Descent Stage'
            : 'Vacuum Cratered Regolith · Low-Gravity Horizon',
      };
  }
}

function biomeToCode(biome: SurfaceBiome): number {
  switch (biome) {
    case 'desert':
      return 1;
    case 'volcanic':
      return 2;
    case 'icy':
      return 3;
    case 'terran':
      return 4;
    default:
      return 0;
  }
}

/**
 * Procedural GLSL Surface Biome Shader driven directly by atmospheric density (`uAtmoDensity`)
 * and biome class (`uBiome`: barren, desert, volcanic, icy, terran).
 */
function createProceduralSurfaceMaterial(
  target: SurfaceLandingTarget,
  palette: SurfacePalette,
  sunPos: THREE.Vector3,
  padLightPos: THREE.Vector3,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBiome: { value: biomeToCode(target.biome) },
      uAtmoDensity: { value: THREE.MathUtils.clamp(target.atmosphericDensity, 0, 1) },
      uBaseColor: { value: new THREE.Color(palette.baseHex) },
      uAccentColor: { value: new THREE.Color(palette.accentHex) },
      uRockColor: { value: new THREE.Color(palette.rockHex) },
      uAtmoColor: { value: new THREE.Color(palette.atmoHex) },
      uFogColor: { value: new THREE.Color(palette.fogHex) },
      uSunColor: { value: new THREE.Color(palette.lightHex) },
      uSunDir: { value: sunPos.clone().normalize() },
      uPadLightPos: { value: padLightPos.clone() },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vHeight;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vHeight = position.y;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uBiome;
      uniform float uAtmoDensity;
      uniform vec3 uBaseColor;
      uniform vec3 uAccentColor;
      uniform vec3 uRockColor;
      uniform vec3 uAtmoColor;
      uniform vec3 uFogColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform vec3 uPadLightPos;
      uniform float uTime;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vHeight;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += amp * vnoise(p);
          p = rot * p * 2.04 + vec2(1.7, 9.2);
          amp *= 0.5;
        }
        return v;
      }

      float ridged(vec2 p) {
        float v = 0.0;
        float amp = 0.55;
        mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          float n = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
          v += amp * n * n;
          p = rot * p * 2.12 + vec2(3.1, 4.7);
          amp *= 0.48;
        }
        return v;
      }

      void main() {
        vec2 xz = vWorldPos.xz;
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        float slope = clamp(1.0 - N.y, 0.0, 1.0);

        float macroN = fbm(xz * 0.032);
        float detailN = fbm(xz * 0.22);
        float microN = vnoise(xz * 1.15);

        // Atmospheric weathering smooths harsh vacuum micro-grit on high-density worlds
        float erosion = clamp(uAtmoDensity, 0.0, 1.0);
        float gritMix = mix(microN, detailN, erosion * 0.72);

        vec3 albedo = uBaseColor;
        vec3 emissive = vec3(0.0);
        float specStrength = 0.08;
        float specPower = 18.0;

        if (uBiome < 0.5) {
          // 0: BARREN VACUUM REGOLITH (Mercury, Moon, Callisto, Oberon, Umbriel)
          float microCraters = smoothstep(0.62, 0.86, ridged(xz * 0.36));
          albedo = mix(uBaseColor * 0.82, uAccentColor, macroN * 0.65 + microCraters * 0.28);
          albedo = mix(albedo, uRockColor * 0.78, smoothstep(0.14, 0.45, slope));
          albedo *= 0.82 + 0.36 * gritMix;
          specStrength = 0.05;
        } else if (uBiome < 1.5) {
          // 1: DESERT / AEOLIAN DUNES (Mars, Titan) — ripples strengthen with atmospheric wind density
          float windWarp = fbm(xz * 0.075) * 4.2;
          float ripples = 0.5 + 0.5 * sin(xz.x * 1.45 + xz.y * 0.55 + windWarp);
          float rippleContrast = mix(0.16, 0.44, smoothstep(0.05, 0.85, erosion));
          // Sedimentary canyon strata bands along steep slopes
          float strata = 0.5 + 0.5 * sin(vHeight * 2.8 + macroN * 3.0);
          vec3 duneCol = mix(uBaseColor, uAccentColor, ripples * rippleContrast + macroN * 0.42);
          vec3 cliffCol = mix(uRockColor, uBaseColor * 0.75, strata * 0.6);
          albedo = mix(duneCol, cliffCol, smoothstep(0.16, 0.42, slope));
          albedo *= 0.88 + 0.24 * detailN;
          specStrength = mix(0.08, 0.22, erosion);
          specPower = 24.0;
        } else if (uBiome < 2.5) {
          // 2: VOLCANIC BASALT & MAGMA FISSURES (Venus, Io)
          float fissure = ridged(xz * 0.095 + vec2(macroN * 1.6));
          float lavaMask = smoothstep(0.76, 0.92, fissure) * (1.0 - smoothstep(1.2, 4.2, vHeight));
          float pulse = 0.78 + 0.22 * sin(uTime * 2.2 + xz.x * 0.12 + xz.y * 0.14);
          vec3 basalt = mix(uRockColor * 0.55, uBaseColor, macroN * 0.75);
          vec3 sulfurRim = mix(basalt, uAccentColor, smoothstep(0.55, 0.78, fissure) * 0.65);
          albedo = mix(sulfurRim, vec3(0.16, 0.08, 0.05), smoothstep(0.2, 0.5, slope));
          emissive = vec3(1.45, 0.42, 0.06) * lavaMask * pulse;
          specStrength = 0.18;
          specPower = 32.0;
        } else if (uBiome < 3.5) {
          // 3: ICY CRYSTALLINE GLACIER & FRACTURES (Europa, Enceladus, Triton, Mimas, Miranda, Ariel, Titania)
          float cracks = ridged(xz * 0.11 + vec2(macroN * 1.2));
          float crackVein = smoothstep(0.72, 0.91, cracks);
          vec3 snowDrift = mix(uBaseColor, vec3(0.95, 0.98, 1.0), smoothstep(0.35, 0.8, macroN) * (1.0 - slope));
          vec3 glacialIce = mix(uRockColor * 0.85, uAccentColor, 0.65);
          albedo = mix(snowDrift, glacialIce, smoothstep(0.12, 0.36, slope) * 0.75 + crackVein * 0.55);
          albedo *= 0.90 + 0.20 * detailN;
          specStrength = 0.42 + 0.25 * crackVein;
          specPower = 48.0;
        } else {
          // 4: TERRAN BIOSPHERE (Earth) — elevation & slope stratified water, shore, moss/forest, granite, snow
          float coast = smoothstep(-2.4, -0.6, vHeight);
          float alpine = smoothstep(2.4, 5.2, vHeight + macroN * 1.4);
          vec3 shallowWater = vec3(0.08, 0.34, 0.52);
          vec3 sandShore = uAccentColor;
          vec3 lushGrass = mix(uBaseColor * 0.85, vec3(0.24, 0.48, 0.26), detailN);
          vec3 granite = mix(uRockColor * 0.75, uRockColor * 1.1, detailN);
          vec3 snowCap = vec3(0.92, 0.96, 1.0);

          vec3 land = mix(sandShore, lushGrass, smoothstep(-0.7, 0.7, vHeight + macroN * 0.6));
          land = mix(land, granite, smoothstep(0.18, 0.44, slope));
          land = mix(land, snowCap, alpine * (1.0 - slope * 0.6));
          albedo = mix(shallowWater, land, coast);
          specStrength = mix(0.68, 0.14 + alpine * 0.24, coast);
          specPower = mix(64.0, 22.0, coast);
        }

        // Subtle procedural normal perturbation for tactile terrain detail
        vec3 bumpN = normalize(N + vec3((detailN - 0.5) * 0.24, 0.0, (gritMix - 0.5) * 0.24));

        // Direct solar key + atmospheric hemisphere fill (stronger ambient sky bounce on dense-atmosphere worlds)
        float ndl = max(dot(bumpN, L), 0.0);
        float skyBounce = mix(0.11, 0.42, erosion);
        vec3 hemiColor = mix(vec3(0.18, 0.24, 0.36), uAtmoColor * 0.85, erosion);

        // Specular highlight (ice glint, coastal ocean shimmer, volcanic basalt sheen)
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(bumpN, H), 0.0), specPower) * specStrength * ndl;

        // Shuttle landing pad cyan floodlight contribution
        vec3 toPad = uPadLightPos - vWorldPos;
        float padDist = length(toPad);
        float padAtten = 1.0 / (1.0 + padDist * padDist * 0.012);
        float padNdl = max(dot(bumpN, normalize(toPad)), 0.0);
        vec3 padBounce = vec3(0.55, 0.88, 1.0) * padAtten * padNdl * 0.85;

        vec3 lit = albedo * (uSunColor * ndl * mix(1.22, 0.96, erosion * 0.5) + hemiColor * skyBounce)
                 + uSunColor * spec
                 + padBounce
                 + emissive;

        // Atmospheric-density-driven aerial perspective & horizon scattering
        float dist = length(cameraPosition - vWorldPos);
        float densityCoeff = 0.00055 + erosion * erosion * 0.0082 + erosion * 0.0022;
        float fogAmt = clamp(1.0 - exp(-dist * densityCoeff), 0.0, 0.92);
        float sunForward = pow(max(dot(-V, L), 0.0), 3.0) * erosion;
        vec3 scatterCol = mix(uFogColor, uAtmoColor * 0.72 + uSunColor * sunForward * 0.35, erosion * 0.85);
        vec3 finalCol = mix(lit, scatterCol, fogAmt);

        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
}

/**
 * Procedural Atmospheric Sky Dome Shader that transitions smoothly from pitch-black
 * vacuum starfields (atmoDensity = 0) to dusty Martian twilight, Earth Rayleigh blue,
 * amber Titan haze, or opaque Venusian greenhouse clouds (atmoDensity = 1).
 */
function createAtmosphericSkyMaterial(
  atmoDensity: number,
  atmoHex: string,
  fogHex: string,
  sunPos: THREE.Vector3,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtmoDensity: { value: THREE.MathUtils.clamp(atmoDensity, 0, 1) },
      uAtmoColor: { value: new THREE.Color(atmoHex) },
      uFogColor: { value: new THREE.Color(fogHex) },
      uSunDir: { value: sunPos.clone().normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uAtmoDensity;
      uniform vec3 uAtmoColor;
      uniform vec3 uFogColor;
      uniform vec3 uSunDir;
      varying vec3 vDir;

      void main() {
        vec3 d = normalize(vDir);
        float elev = clamp(d.y, 0.0, 1.0);
        float horizon = pow(1.0 - elev, mix(5.5, 1.6, uAtmoDensity));

        vec3 spaceBlack = vec3(0.015, 0.022, 0.042);
        vec3 zenithCol = mix(spaceBlack, uAtmoColor * 0.42, smoothstep(0.18, 0.95, uAtmoDensity));
        vec3 horizonCol = mix(uFogColor, uAtmoColor * 0.92, smoothstep(0.05, 0.8, uAtmoDensity));

        vec3 sky = mix(zenithCol, horizonCol, horizon);

        // Solar Mie aureole glow modulated by atmospheric density
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        float sunGlow = pow(sunDot, mix(14.0, 4.5, uAtmoDensity)) * (0.12 + uAtmoDensity * 0.55);
        float sunDisc = smoothstep(0.9965, 0.9985, sunDot) * (1.2 - uAtmoDensity * 0.65);
        sky += vec3(1.0, 0.92, 0.78) * (sunGlow + max(0.0, sunDisc));

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
}

function createSkyRingMaterial(
  ringTex: THREE.Texture,
  planetCenter: THREE.Vector3,
  planetRadius: number,
  style: 'saturn' | 'uranus' | 'jupiter' | 'neptune',
  sunDir: THREE.Vector3,
): THREE.ShaderMaterial {
  const styleCode =
    style === 'saturn' ? 0 : style === 'uranus' ? 1 : style === 'jupiter' ? 2 : 3;

  return new THREE.ShaderMaterial({
    uniforms: {
      uRingMap: { value: ringTex },
      uPlanetCenter: { value: planetCenter.clone() },
      uPlanetRadius: { value: planetRadius },
      uSunDir: { value: sunDir.clone().normalize() },
      uStyle: { value: styleCode },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      void main() {
        vUv = uv;
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uRingMap;
      uniform vec3 uPlanetCenter;
      uniform float uPlanetRadius;
      uniform vec3 uSunDir;
      uniform float uStyle;
      uniform float uTime;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;

      float band(float r, float c, float w) {
        return exp(-pow((r - c) / w, 2.0));
      }

      void main() {
        float r = clamp(vUv.x, 0.0, 1.0);
        vec4 tex = texture2D(uRingMap, vec2(r, 0.5));
        float theta = atan(vLocalPos.z, vLocalPos.x);

        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        float ndv = abs(dot(N, V));
        float aaFade = smoothstep(0.02, 0.2, ndv);

        float tau = tex.a;
        vec3 col = tex.rgb;

        if (uStyle < 0.5) {
          float cassini = 1.0 - 0.94 * smoothstep(0.0, 0.012, r - 0.586) * (1.0 - smoothstep(0.0, 0.012, r - 0.642));
          float encke = 1.0 - 0.88 * band(r, 0.848, 0.007);
          float fRing = band(r, 0.968, 0.007) * 0.62;
          float waves = 0.88 + 0.12 * aaFade * sin(r * 260.0 + sin(r * 45.0) * 1.4);
          tau = max(tau * cassini * encke, fRing);
          col *= waves;
        } else if (uStyle < 1.5) {
          float epsShift = 0.008 * sin(theta + 0.7);
          float eps = band(r, 0.895 + epsShift, 0.022) * 0.92;
          float inner =
            band(r, 0.18, 0.012) * 0.36 +
            band(r, 0.37, 0.012) * 0.44 +
            band(r, 0.45, 0.013) * 0.46 +
            band(r, 0.62, 0.014) * 0.52 +
            band(r, 0.71, 0.015) * 0.56;
          tau = max(tex.a * 0.85, eps + inner);
          col = mix(col, vec3(0.74, 0.91, 0.97), 0.38);
        }

        if (tau < 0.015) discard;

        float slantAlpha = 1.0 - exp(-tau * mix(2.2, 1.08, smoothstep(0.04, 0.5, ndv)));

        vec3 toPlanet = uPlanetCenter - vWorldPos;
        float tProj = dot(toPlanet, L);
        float shadow = 1.0;
        if (tProj > 0.0) {
          float d = length(toPlanet - L * tProj);
          shadow = mix(0.14, 1.0, smoothstep(uPlanetRadius * 0.92, uPlanetRadius * 1.06, d));
        }

        float sameSide = smoothstep(-0.1, 0.14, dot(N, L) * dot(N, V));
        float fwd = pow(max(dot(-L, V), 0.0), 2.2);
        float rimGlow = pow(1.0 - ndv, 2.8) * (0.28 + 0.45 * fwd);
        float lighting = mix(0.55 + fwd * 0.65, 1.06 + rimGlow, sameSide);

        gl_FragColor = vec4(col * lighting * shadow, clamp(slantAlpha, 0.0, 0.95));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
}

const _proj = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _camLook = new THREE.Vector3();

/**
 * Self-contained 3D Planetary & Lunar Surface Exploration Scene rendered inside the
 * main WebGLRenderer whenever the player lands on a moon or terrestrial planet.
 * Uses a procedural GLSL surface & sky shader driven by atmospheric density and biome.
 */
export class MoonSurfaceWorld {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;
  public readonly target: SurfaceLandingTarget;

  private disposables: Array<() => void> = [];
  private beacons: Array<{ id: string; title: string; pos: THREE.Vector3; ring: THREE.Mesh }> = [];
  private hostMesh?: THREE.Mesh;
  private skyRingMat?: THREE.ShaderMaterial;
  private terrainMat!: THREE.ShaderMaterial;

  // Landed Shuttle + Descent / Ascent Sequence state
  private shuttleRig!: SpaceShuttleRig;
  private shuttlePadPos = new THREE.Vector3(-6.5, 0, -17);
  private dustRing?: THREE.Mesh;
  private dustRingMat?: THREE.MeshBasicMaterial;
  private phase: SurfaceFlightPhase = 'descending';
  private phaseTimer = 0;
  private readonly descentDuration = 2.6;
  private readonly launchDuration = 1.35;
  private launchComplete = false;
  private biomeNote = '';

  // Animated volcanic / cryovolcanic plume particle system
  private plumePoints?: THREE.Points;
  private plumeParticles: PlumeParticle[] = [];

  // Player EVA state
  private pos = new THREE.Vector3(0, 2.35, 6);
  private velY = 0;
  private grounded = true;
  private yaw = Math.PI;
  private pitch = 0.08;
  private walkBob = 0;
  private gravity = 8.4;

  constructor(
    target: SurfaceLandingTarget,
    aspect: number,
    maxAniso: number,
    envMap?: THREE.Texture | null,
  ) {
    this.target = target;

    const palette = getSurfacePalette(target);
    this.gravity = palette.gravity;
    this.biomeNote = palette.biomeNote;

    if (envMap) {
      this.scene.environment = envMap;
    }
    this.scene.background = new THREE.Color(palette.fogHex);
    const fogDensity = 0.001 + target.atmosphericDensity * 0.0058;
    this.scene.fog = new THREE.FogExp2(palette.fogHex, fogDensity);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.15, 1600);

    // Dramatic low-angle solar key light + cool sky/ground fill
    const sunDir = new THREE.DirectionalLight(palette.lightHex, 2.95);
    sunDir.position.set(110, 72, -140);
    this.scene.add(sunDir);

    const hemi = new THREE.HemisphereLight(
      new THREE.Color(palette.atmoHex),
      new THREE.Color(0x1d2028),
      0.5 + target.atmosphericDensity * 0.45,
    );
    this.scene.add(hemi);

    // Compute shuttle pad elevation upfront for shader pad-light uniform
    const padY = this.heightAt(-6.5, -17);
    const padLightPos = new THREE.Vector3(-6.5, padY + 4.5, -14.5);

    // 1. Procedural Atmospheric Sky Dome + Starfield (dims smoothly with atmospheric density)
    this.buildSkyAndStars(palette, sunDir.position);

    // 2. Procedural Displaced 3D Terrain with Atmospheric-Density GLSL Biome Shader
    this.buildTerrain(palette, sunDir.position, padLightPos);

    // 3. Instanced Boulders & Regolith Rocks
    this.buildBoulders(palette.rockHex);

    // 4. Biome-Specific 3D Landmarks (Volcanic calderas/plumes, Cryogeysers, Methane shore, Terran pines, Mars rover, Ice spires)
    this.buildBiomeFeatures();

    // 5. Landed Space Shuttle (with animated powered descent & ascent + dust plume) & Historic Monuments
    this.buildLandedCraft(palette.dustHex, padLightPos);

    // 6. Sky Celestial Body (Host Gas Giant with procedural rings when on a Moon; Sun/Moon companion when on a Planet)
    this.buildSkyBodies(maxAniso, sunDir.position);

    // 7. Explorable Surface Site Beacons matching the body's researched landing pins
    this.buildSiteBeacons();

    const groundY = this.heightAt(this.pos.x, this.pos.z);
    this.pos.y = groundY + 2.35;
    this.updateDescentCamera(0);
  }

  private heightAt(x: number, z: number): number {
    return evalTerrainHeight(x, z, this.target.atmosphericDensity, this.target.biome);
  }

  public beginLaunch(): void {
    if (this.phase === 'launching') return;
    this.phase = 'launching';
    this.phaseTimer = 0;
    this.launchComplete = false;
  }

  public isLaunchComplete(): boolean {
    return this.launchComplete;
  }

  public getPhase(): SurfaceFlightPhase {
    return this.phase;
  }

  public getEngineThrust(): number {
    if (this.phase === 'descending') {
      const t = Math.min(1, this.phaseTimer / this.descentDuration);
      return Math.max(0.08, (1 - t) * 0.85);
    }
    if (this.phase === 'launching') {
      return 1.0;
    }
    return 0;
  }

  private buildSkyAndStars(palette: SurfacePalette, sunPos: THREE.Vector3): void {
    // Procedural atmospheric sky dome
    const skyGeo = new THREE.SphereGeometry(980, 32, 20);
    const skyMat = createAtmosphericSkyMaterial(
      this.target.atmosphericDensity,
      palette.atmoHex,
      palette.fogHex,
      sunPos,
    );
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(skyMesh);
    this.disposables.push(() => {
      skyGeo.dispose();
      skyMat.dispose();
    });

    // Crisp Starfield Dome — visibility attenuates naturally with atmospheric density
    const starVisibility = Math.max(0.04, 1.0 - this.target.atmosphericDensity * 1.15);
    const count = 2200;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const r = 680 + Math.random() * 240;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random()); // Upper hemisphere
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi) + 12;
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const b = 0.5 + Math.random() * 0.5;
      c.setRGB(b * (0.85 + Math.random() * 0.15), b * 0.94, b);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const glowTex = createSoftGlowTexture();
    const mat = new THREE.PointsMaterial({
      size: 3.6,
      map: glowTex,
      vertexColors: true,
      transparent: true,
      opacity: starVisibility * 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.scene.add(new THREE.Points(geo, mat));
    this.disposables.push(() => {
      geo.dispose();
      mat.dispose();
      glowTex.dispose();
    });
  }

  private buildTerrain(
    palette: SurfacePalette,
    sunPos: THREE.Vector3,
    padLightPos: THREE.Vector3,
  ): void {
    const size = 440;
    const segs = 128;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      posAttr.setY(i, this.heightAt(x, z));
    }
    geo.computeVertexNormals();

    this.terrainMat = createProceduralSurfaceMaterial(this.target, palette, sunPos, padLightPos);
    const terrain = new THREE.Mesh(geo, this.terrainMat);
    this.scene.add(terrain);

    this.disposables.push(() => {
      geo.dispose();
      this.terrainMat.dispose();
    });
  }

  private buildBoulders(rockHex: string): void {
    const count = 175;
    const geo = new THREE.DodecahedronGeometry(0.65, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: rockHex,
      roughness: 0.88,
      metalness: 0.08,
    });
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const dummy = new THREE.Object3D();

    let placed = 0;
    for (let i = 0; i < count * 2 && placed < count; i++) {
      const ang = (i * 2.39996) % (Math.PI * 2);
      const rad = 16 + Math.sqrt((i + 1) / (count * 2)) * 165;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      if (Math.hypot(x, z + 10) < 13) continue;

      const y = this.heightAt(x, z);
      const scale = 0.45 + ((i * 37) % 100) / 48;
      dummy.position.set(x, y + scale * 0.22, z);
      dummy.rotation.set(i * 0.7, i * 1.1, i * 0.4);
      dummy.scale.set(scale * 1.25, scale * 0.78, scale);
      dummy.updateMatrix();
      inst.setMatrixAt(placed++, dummy.matrix);
    }
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    this.scene.add(inst);
    this.disposables.push(() => {
      geo.dispose();
      mat.dispose();
    });
  }

  private buildBiomeFeatures(): void {
    // 1. VOLCANIC WORLDS (Io & Venus): Glowing molten lava calderas + rising sulfur/volcanic plumes
    if (this.target.id === 'io' || this.target.id === 'venus') {
      const lavaPools: Array<[number, number, number]> = [
        [-32, -58, 12.5],
        [46, -42, 9.8],
        [14, -92, 16.5],
      ];
      const lavaMat = new THREE.MeshStandardMaterial({
        color: 0xff5a00,
        emissive: 0xff3d00,
        emissiveIntensity: 1.55,
        roughness: 0.32,
        metalness: 0.1,
      });
      for (const [lx, lz, lr] of lavaPools) {
        const poolGeo = new THREE.CircleGeometry(lr, 28);
        poolGeo.rotateX(-Math.PI / 2);
        const ly = this.heightAt(lx, lz) + 0.9;
        const pool = new THREE.Mesh(poolGeo, lavaMat);
        pool.position.set(lx, ly, lz);
        this.scene.add(pool);
        this.disposables.push(() => poolGeo.dispose());
      }
      const glowLight = new THREE.PointLight(0xff6b1a, 4.5, 95, 1.3);
      glowLight.position.set(-32, this.heightAt(-32, -58) + 6, -58);
      this.scene.add(glowLight);
      this.disposables.push(() => lavaMat.dispose());

      this.buildVerticalPlumes(
        [
          [-32, -58],
          [46, -42],
          [14, -92],
        ],
        this.target.id === 'venus' ? 0xf59e0b : 0xffc857,
        42,
        160,
      );
      return;
    }

    // 2. MARS: Rust Sandstone Buttes + Composite Perseverance-Style Exploration Rover Monument
    if (this.target.id === 'mars') {
      const rx = 9.2;
      const rz = -20.5;
      const ry = this.heightAt(rx, rz);
      const rover = new THREE.Group();
      rover.position.set(rx, ry, rz);
      rover.rotation.y = -0.62;

      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.35, roughness: 0.45 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.72, roughness: 0.3 });
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.55 });

      const chassisGeo = new THREE.BoxGeometry(2.1, 0.72, 2.8);
      const chassis = new THREE.Mesh(chassisGeo, bodyMat);
      chassis.position.y = 1.05;

      const mastGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.25, 8);
      const mast = new THREE.Mesh(mastGeo, bodyMat);
      mast.position.set(0.45, 1.95, 0.85);

      const headGeo = new THREE.BoxGeometry(0.55, 0.34, 0.42);
      const head = new THREE.Mesh(headGeo, bodyMat);
      head.position.set(0.45, 2.58, 0.85);

      const rtgGeo = new THREE.CylinderGeometry(0.24, 0.28, 1.15, 8);
      const rtg = new THREE.Mesh(rtgGeo, goldMat);
      rtg.rotation.x = 0.42;
      rtg.position.set(0, 1.25, -1.55);

      const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 14);
      wheelGeo.rotateZ(Math.PI / 2);
      for (const sx of [-1.2, 1.2]) {
        for (const sz of [-1.0, 0.0, 1.0]) {
          const w = new THREE.Mesh(wheelGeo, wheelMat);
          w.position.set(sx, 0.38, sz);
          rover.add(w);
        }
      }
      rover.add(chassis, mast, head, rtg);
      this.scene.add(rover);
      this.disposables.push(() => {
        chassisGeo.dispose();
        mastGeo.dispose();
        headGeo.dispose();
        rtgGeo.dispose();
        wheelGeo.dispose();
        bodyMat.dispose();
        goldMat.dispose();
        wheelMat.dispose();
      });
      return;
    }

    // 3. EARTH: Coastal Ocean Basin Plane + Stylized Highland Pine Grove
    if (this.target.id === 'earth') {
      const seaGeo = new THREE.PlaneGeometry(440, 440);
      seaGeo.rotateX(-Math.PI / 2);
      const seaMat = new THREE.MeshStandardMaterial({
        color: 0x0e4f7a,
        roughness: 0.14,
        metalness: 0.32,
        transparent: true,
        opacity: 0.86,
      });
      const sea = new THREE.Mesh(seaGeo, seaMat);
      sea.position.y = -1.35;
      this.scene.add(sea);

      // Stylized instanced pine trees on elevated green slopes
      const treeCount = 85;
      const canopyGeo = new THREE.ConeGeometry(1.15, 3.8, 7);
      const canopyMat = new THREE.MeshStandardMaterial({ color: 0x1f5c34, roughness: 0.85 });
      const inst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
      const dummy = new THREE.Object3D();
      let placed = 0;
      for (let i = 0; i < treeCount * 3 && placed < treeCount; i++) {
        const ang = (i * 2.13) % (Math.PI * 2);
        const rad = 22 + ((i * 23) % 135);
        const x = Math.cos(ang) * rad;
        const z = Math.sin(ang) * rad;
        if (Math.hypot(x, z + 10) < 18) continue;
        const y = this.heightAt(x, z);
        if (y < -0.2 || y > 3.6) continue;
        const sc = 0.75 + ((i * 17) % 10) * 0.08;
        dummy.position.set(x, y + 1.8 * sc, z);
        dummy.rotation.set(0, i * 1.1, 0);
        dummy.scale.set(sc, sc * 1.15, sc);
        dummy.updateMatrix();
        inst.setMatrixAt(placed++, dummy.matrix);
      }
      inst.count = placed;
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      this.scene.add(inst);
      this.disposables.push(() => {
        seaGeo.dispose();
        seaMat.dispose();
        canopyGeo.dispose();
        canopyMat.dispose();
      });
      return;
    }

    // 4. ENCELADUS & TRITON: Supersonic Cryovolcanic Ice / Nitrogen Geyser Plumes
    if (this.target.id === 'enceladus' || this.target.id === 'triton') {
      const vents: Array<[number, number]> = [
        [24, -46],
        [-28, -54],
        [44, -36],
        [-48, -22],
      ];
      const ventColor = this.target.id === 'enceladus' ? 0x7dd3fc : 0xe9d5ff;
      const fissureMat = new THREE.MeshBasicMaterial({
        color: ventColor,
        transparent: true,
        opacity: 0.72,
      });
      const fissureGeo = new THREE.BoxGeometry(5.5, 0.25, 0.7);
      for (const [vx, vz] of vents) {
        const mesh = new THREE.Mesh(fissureGeo, fissureMat);
        mesh.position.set(vx, this.heightAt(vx, vz) + 0.12, vz);
        mesh.rotation.y = vx * 0.15;
        this.scene.add(mesh);
      }
      this.disposables.push(() => {
        fissureGeo.dispose();
        fissureMat.dispose();
      });

      this.buildVerticalPlumes(
        vents,
        this.target.id === 'enceladus' ? 0xdff6ff : 0xf3e8ff,
        52,
        190,
      );
      return;
    }

    // 5. TITAN: Reflective Liquid Methane-Ethane Sea + Composite ESA Huygens Lander Monument
    if (this.target.id === 'titan') {
      const lakeGeo = new THREE.CircleGeometry(30, 42);
      lakeGeo.rotateX(-Math.PI / 2);
      const lakeMat = new THREE.MeshStandardMaterial({
        color: 0x3b240d,
        roughness: 0.12,
        metalness: 0.42,
        emissive: 0x261404,
        emissiveIntensity: 0.35,
      });
      const lake = new THREE.Mesh(lakeGeo, lakeMat);
      lake.position.set(-34, this.heightAt(-34, -56) + 1.15, -56);
      this.scene.add(lake);
      this.disposables.push(() => {
        lakeGeo.dispose();
        lakeMat.dispose();
      });

      const hx = 9.0;
      const hz = -20.0;
      const hy = this.heightAt(hx, hz);
      const huygens = new THREE.Group();
      huygens.position.set(hx, hy, hz);
      huygens.rotation.y = -0.5;

      const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.78, roughness: 0.28 });
      const shieldMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.35, roughness: 0.72 });
      const silverMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.22 });

      const aeroshellGeo = new THREE.CylinderGeometry(1.15, 1.85, 0.65, 16);
      const aeroshell = new THREE.Mesh(aeroshellGeo, shieldMat);
      aeroshell.position.y = 0.45;

      const coreGeo = new THREE.CylinderGeometry(0.95, 1.05, 0.72, 12);
      const core = new THREE.Mesh(coreGeo, goldMat);
      core.position.y = 1.05;

      const dishGeo = new THREE.ConeGeometry(0.55, 0.24, 16, 1, true);
      const dish = new THREE.Mesh(dishGeo, silverMat);
      dish.position.set(0.35, 1.55, 0);
      dish.rotation.z = -0.35;

      const mastGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.2, 8);
      const mast = new THREE.Mesh(mastGeo, silverMat);
      mast.position.set(-0.35, 1.8, 0.1);

      huygens.add(aeroshell, core, dish, mast);
      this.scene.add(huygens);
      this.disposables.push(() => {
        aeroshellGeo.dispose();
        coreGeo.dispose();
        dishGeo.dispose();
        mastGeo.dispose();
        goldMat.dispose();
        shieldMat.dispose();
        silverMat.dispose();
      });
      return;
    }

    // 6. EUROPA & URANIAN ICY MOONS: Gleaming Crystalline Tectonic Ice Ridges
    if (
      this.target.id === 'europa' ||
      this.target.id === 'miranda' ||
      this.target.id === 'ariel' ||
      this.target.id === 'titania'
    ) {
      const count = 64;
      const spireGeo = new THREE.ConeGeometry(1.35, 6.2, 5);
      const spireMat = new THREE.MeshStandardMaterial({
        color: this.target.id === 'europa' ? 0xbbe8fa : 0x99d9eb,
        roughness: 0.22,
        metalness: 0.16,
        emissive: 0x0c4a6e,
        emissiveIntensity: 0.18,
      });
      const inst = new THREE.InstancedMesh(spireGeo, spireMat, count);
      const dummy = new THREE.Object3D();
      let placed = 0;
      for (let i = 0; i < count * 2 && placed < count; i++) {
        const ang = (i * 1.91) % (Math.PI * 2);
        const rad = 24 + ((i * 19) % 120);
        const x = Math.cos(ang) * rad;
        const z = Math.sin(ang) * rad;
        if (Math.hypot(x, z + 10) < 18) continue;
        const y = this.heightAt(x, z);
        const sx = 0.7 + ((i * 13) % 10) * 0.16;
        const sy = 0.65 + ((i * 29) % 10) * 0.22;
        dummy.position.set(x, y + sy * 1.8, z);
        dummy.rotation.set(((i % 5) - 2) * 0.18, i * 0.9, (((i + 2) % 5) - 2) * 0.22);
        dummy.scale.set(sx, sy, sx * 0.65);
        dummy.updateMatrix();
        inst.setMatrixAt(placed++, dummy.matrix);
      }
      inst.count = placed;
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      this.scene.add(inst);
      this.disposables.push(() => {
        spireGeo.dispose();
        spireMat.dispose();
      });
    }
  }

  private buildVerticalPlumes(
    vents: Array<[number, number]>,
    colorHex: number,
    maxHeight: number,
    totalParticles: number,
  ): void {
    const positions = new Float32Array(totalParticles * 3);
    this.plumeParticles = [];

    for (let i = 0; i < totalParticles; i++) {
      const [vx, vz] = vents[i % vents.length];
      const vy = this.heightAt(vx, vz) + 0.3;
      const p: PlumeParticle = {
        baseX: vx + (Math.random() - 0.5) * 2.2,
        baseY: vy,
        baseZ: vz + (Math.random() - 0.5) * 2.2,
        vx: (Math.random() - 0.5) * 3.4,
        vy: 9 + Math.random() * 14,
        vz: (Math.random() - 0.5) * 3.4,
        phase: Math.random(),
        maxHeight: maxHeight * (0.72 + Math.random() * 0.45),
      };
      this.plumeParticles.push(p);
      positions[i * 3] = p.baseX;
      positions[i * 3 + 1] = p.baseY;
      positions[i * 3 + 2] = p.baseZ;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const glowTex = createSoftGlowTexture();
    const mat = new THREE.PointsMaterial({
      size: 4.8,
      map: glowTex,
      color: colorHex,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.plumePoints = new THREE.Points(geo, mat);
    this.plumePoints.frustumCulled = false;
    this.scene.add(this.plumePoints);
    this.disposables.push(() => {
      geo.dispose();
      mat.dispose();
      glowTex.dispose();
    });
  }

  private buildLandedCraft(dustHex: string, padLightPos: THREE.Vector3): void {
    const sx = -6.5;
    const sz = -17;
    const sy = this.heightAt(sx, sz);
    this.shuttlePadPos.set(sx, sy + 1.55, sz);

    this.shuttleRig = createSpaceShuttle();
    this.shuttleRig.group.position.set(sx, sy + 68, sz);
    this.shuttleRig.group.rotation.y = 0.58;
    this.shuttleRig.group.scale.setScalar(1.35);
    this.shuttleRig.updateEffects(0, 0.85, 0.25);
    this.scene.add(this.shuttleRig.group);

    // Touchdown retro-thruster dust / cryo-vapor ring around landing pad
    const dustGeo = new THREE.RingGeometry(2.2, 11.5, 48);
    dustGeo.rotateX(-Math.PI / 2);
    this.dustRingMat = new THREE.MeshBasicMaterial({
      color: dustHex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.dustRing = new THREE.Mesh(dustGeo, this.dustRingMat);
    this.dustRing.position.set(sx, sy + 0.14, sz);
    this.scene.add(this.dustRing);

    const padLight = new THREE.PointLight(0x9be8ff, 3.2, 34, 1.4);
    padLight.position.copy(padLightPos);
    this.scene.add(padLight);
    this.disposables.push(() => {
      this.shuttleRig.dispose();
      dustGeo.dispose();
      this.dustRingMat?.dispose();
    });

    // On Earth's Moon, include an Apollo-inspired Gold Foil Lunar Descent Stage & Flag Monument
    if (this.target.id === 'moon') {
      const mx = 8.5;
      const mz = -19;
      const my = this.heightAt(mx, mz);
      const lander = new THREE.Group();
      lander.position.set(mx, my, mz);

      const goldMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.72, roughness: 0.34 });
      const legMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.65, roughness: 0.4 });
      const baseGeo = new THREE.CylinderGeometry(1.45, 1.65, 1.25, 8);
      const base = new THREE.Mesh(baseGeo, goldMat);
      base.position.y = 1.45;
      lander.add(base);

      const legGeo = new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6);
      const padGeo = new THREE.CylinderGeometry(0.32, 0.38, 0.08, 12);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const leg = new THREE.Mesh(legGeo, legMat);
        leg.position.set(Math.cos(a) * 1.75, 0.85, Math.sin(a) * 1.75);
        leg.rotation.z = -Math.cos(a) * 0.48;
        leg.rotation.x = Math.sin(a) * 0.48;
        const pad = new THREE.Mesh(padGeo, goldMat);
        pad.position.set(Math.cos(a) * 2.25, 0.05, Math.sin(a) * 2.25);
        lander.add(leg, pad);
      }

      const poleGeo = new THREE.CylinderGeometry(0.03, 0.03, 2.6, 8);
      const pole = new THREE.Mesh(poleGeo, legMat);
      pole.position.set(3.4, 1.3, 1.2);
      const barGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.3, 6);
      const bar = new THREE.Mesh(barGeo, legMat);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(4.05, 2.55, 1.2);
      const flagGeo = new THREE.PlaneGeometry(1.25, 0.78);
      const flagMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0c4a6e,
        emissiveIntensity: 0.35,
        side: THREE.DoubleSide,
        roughness: 0.75,
      });
      const flag = new THREE.Mesh(flagGeo, flagMat);
      flag.position.set(4.05, 2.15, 1.2);
      lander.add(pole, bar, flag);

      this.scene.add(lander);
      this.disposables.push(() => {
        baseGeo.dispose();
        legGeo.dispose();
        padGeo.dispose();
        poleGeo.dispose();
        barGeo.dispose();
        flagGeo.dispose();
        goldMat.dispose();
        legMat.dispose();
        flagMat.dispose();
      });
    }
  }

  private buildSkyBodies(maxAniso: number, sunPos: THREE.Vector3): void {
    const hostPlanet = this.target.hostPlanet;
    if (hostPlanet) {
      const skyGroup = new THREE.Group();
      skyGroup.position.set(32, 165, -420);
      const tiltRad =
        hostPlanet.id === 'uranus'
          ? THREE.MathUtils.degToRad(74)
          : THREE.MathUtils.degToRad(hostPlanet.axialTiltDeg * 0.72);
      skyGroup.rotation.z = tiltRad;
      skyGroup.rotation.x = hostPlanet.rings ? 0.24 : 0.08;

      const pRadius = hostPlanet.radius * 7.4;
      const { map } = createPlanetTextures(hostPlanet.id, maxAniso);
      const geo = new THREE.SphereGeometry(pRadius, 40, 30);
      const mat = new THREE.MeshStandardMaterial({
        map,
        roughness: 0.65,
        metalness: 0.04,
        emissive: new THREE.Color(hostPlanet.swatch),
        emissiveIntensity: 0.14,
        fog: false,
      });
      this.hostMesh = new THREE.Mesh(geo, mat);
      skyGroup.add(this.hostMesh);
      this.disposables.push(() => {
        geo.dispose();
        mat.dispose();
        map.dispose();
      });

      if (hostPlanet.rings) {
        const innerR = pRadius * hostPlanet.rings.innerScale;
        const outerR = pRadius * hostPlanet.rings.outerScale;
        const rGeo = new THREE.RingGeometry(innerR, outerR, 128, 1);
        const posAttr = rGeo.attributes.position;
        const uvAttr = rGeo.attributes.uv;
        for (let i = 0; i < posAttr.count; i++) {
          const x = posAttr.getX(i);
          const y = posAttr.getY(i);
          const u = (Math.hypot(x, y) - innerR) / (outerR - innerR);
          uvAttr.setXY(i, u, 0.5);
        }
        rGeo.rotateX(-Math.PI / 2);
        const rTex = createRingTexture(hostPlanet.rings.style, maxAniso);
        this.skyRingMat = createSkyRingMaterial(
          rTex,
          skyGroup.position,
          pRadius,
          hostPlanet.rings.style,
          sunPos,
        );
        const ringMesh = new THREE.Mesh(rGeo, this.skyRingMat);
        skyGroup.add(ringMesh);
        this.disposables.push(() => {
          rGeo.dispose();
          this.skyRingMat?.dispose();
          rTex.dispose();
        });
      }

      this.scene.add(skyGroup);
      return;
    }

    // Terrestrial planet landing sky feature: oversized blazing Sun on Mercury, Moon in Earth's sky, Phobos in Mars's sky
    if (this.target.id === 'mercury') {
      const sunGeo = new THREE.SphereGeometry(48, 28, 20);
      const sunMat = new THREE.MeshBasicMaterial({ color: 0xfff0c2, fog: false });
      const bigSun = new THREE.Mesh(sunGeo, sunMat);
      bigSun.position.set(160, 128, -420);
      this.scene.add(bigSun);
      this.disposables.push(() => {
        sunGeo.dispose();
        sunMat.dispose();
      });
    } else if (this.target.id === 'earth') {
      const { map } = createPlanetTextures('luna', maxAniso);
      const moonGeo = new THREE.SphereGeometry(18, 24, 18);
      const moonMat = new THREE.MeshStandardMaterial({
        map,
        roughness: 0.9,
        emissive: 0x6b7280,
        emissiveIntensity: 0.25,
        fog: false,
      });
      this.hostMesh = new THREE.Mesh(moonGeo, moonMat);
      this.hostMesh.position.set(-95, 180, -440);
      this.scene.add(this.hostMesh);
      this.disposables.push(() => {
        moonGeo.dispose();
        moonMat.dispose();
        map.dispose();
      });
    } else if (this.target.id === 'mars') {
      const phobosGeo = new THREE.DodecahedronGeometry(9, 1);
      const phobosMat = new THREE.MeshStandardMaterial({
        color: 0x9c8b7e,
        roughness: 0.92,
        fog: false,
      });
      this.hostMesh = new THREE.Mesh(phobosGeo, phobosMat);
      this.hostMesh.scale.set(1.25, 0.85, 0.95);
      this.hostMesh.position.set(-65, 160, -390);
      this.scene.add(this.hostMesh);
      this.disposables.push(() => {
        phobosGeo.dispose();
        phobosMat.dispose();
      });
    }
  }

  private buildSiteBeacons(): void {
    const siteCoords: Array<[number, number]> = [
      [12, -22],
      [-32, -52],
      [44, -38],
      [-56, 14],
    ];
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.08, 8.5, 8);
    const ringGeo = new THREE.TorusGeometry(1.15, 0.07, 8, 28);
    const poleMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.85,
    });
    this.disposables.push(() => {
      poleGeo.dispose();
      ringGeo.dispose();
      poleMat.dispose();
      ringMat.dispose();
    });

    this.target.pins.forEach((pin, idx) => {
      const [bx, bz] = siteCoords[idx % siteCoords.length];
      const by = this.heightAt(bx, bz);
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(bx, by + 4.25, bz);
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(bx, by + 1.2, bz);
      this.scene.add(pole, ring);
      this.beacons.push({
        id: pin.id,
        title: pin.title,
        pos: new THREE.Vector3(bx, by + 6.5, bz),
        ring,
      });
    });
  }

  public lookDelta(dx: number, dy: number): void {
    if (this.phase !== 'exploring') return;
    this.yaw -= dx * 0.0042;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0038, -0.82, 1.15);
  }

  public teleportToSite(index: number): void {
    if (this.phase === 'launching') return;
    const b = this.beacons[index];
    if (!b) return;
    if (this.phase === 'descending') {
      this.finishDescentImmediate();
    }
    const tx = b.pos.x;
    const tz = b.pos.z + 11;
    this.pos.set(tx, this.heightAt(tx, tz) + 2.35, tz);
    this.yaw = Math.PI;
    this.pitch = 0.08;
    this.velY = 0;
    this.grounded = true;
    this.syncCamera();
  }

  private finishDescentImmediate(): void {
    this.phase = 'exploring';
    this.phaseTimer = this.descentDuration;
    this.shuttleRig.group.position.copy(this.shuttlePadPos);
    this.shuttleRig.group.rotation.set(0, 0.58, 0);
    this.shuttleRig.updateEffects(0, 0.05, 0);
    if (this.dustRingMat) this.dustRingMat.opacity = 0;
  }

  public resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  private updatePlumes(dt: number): void {
    if (!this.plumePoints || this.plumeParticles.length === 0) return;
    const posAttr = this.plumePoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < this.plumeParticles.length; i++) {
      const p = this.plumeParticles[i];
      p.phase += (dt * p.vy) / p.maxHeight;
      if (p.phase > 1) p.phase -= 1;
      const t = p.phase;
      const spread = t * t * 3.8;
      const x = p.baseX + p.vx * spread;
      const y = p.baseY + t * p.maxHeight;
      const z = p.baseZ + p.vz * spread;
      posAttr.setXYZ(i, x, y, z);
    }
    posAttr.needsUpdate = true;
  }

  private updateDescentCamera(tRaw: number): void {
    const easeOut = 1 - Math.pow(1 - tRaw, 3);
    const shuttleY = THREE.MathUtils.lerp(this.shuttlePadPos.y + 62, this.shuttlePadPos.y, easeOut);
    const shuttleX = THREE.MathUtils.lerp(this.shuttlePadPos.x - 16, this.shuttlePadPos.x, easeOut);
    this.shuttleRig.group.position.set(shuttleX, shuttleY, this.shuttlePadPos.z);
    this.shuttleRig.group.rotation.set((1 - easeOut) * 0.24, 0.58, (1 - easeOut) * -0.1);

    if (this.dustRing && this.dustRingMat) {
      const dustWindow =
        THREE.MathUtils.smoothstep(tRaw, 0.52, 0.92) *
        (1 - THREE.MathUtils.smoothstep(tRaw, 0.92, 1.0));
      this.dustRingMat.opacity = dustWindow * 0.45;
      const scale = 0.4 + THREE.MathUtils.smoothstep(tRaw, 0.5, 1.0) * 1.45;
      this.dustRing.scale.setScalar(scale);
    }

    const groundY = this.heightAt(this.pos.x, this.pos.z) + 2.35;
    _camPos.set(
      THREE.MathUtils.lerp(18, this.pos.x, easeOut),
      THREE.MathUtils.lerp(groundY + 26, groundY, easeOut),
      THREE.MathUtils.lerp(16, this.pos.z, easeOut),
    );
    _camLook.set(
      THREE.MathUtils.lerp(shuttleX, this.pos.x + Math.sin(this.yaw) * 20, Math.pow(easeOut, 2)),
      THREE.MathUtils.lerp(shuttleY + 1.5, groundY + Math.sin(this.pitch) * 20, Math.pow(easeOut, 2)),
      THREE.MathUtils.lerp(this.shuttlePadPos.z, this.pos.z + Math.cos(this.yaw) * 20, Math.pow(easeOut, 2)),
    );
    this.camera.position.copy(_camPos);
    this.camera.lookAt(_camLook);
  }

  public step(
    dt: number,
    elapsed: number,
    input: { forward: boolean; backward: boolean; left: boolean; right: boolean; sprint: boolean; jump: boolean },
  ): void {
    this.terrainMat.uniforms.uTime.value = elapsed;
    if (this.hostMesh) {
      this.hostMesh.rotation.y += dt * 0.025;
    }
    if (this.skyRingMat) {
      this.skyRingMat.uniforms.uTime.value = elapsed;
    }
    this.updatePlumes(dt);

    for (const b of this.beacons) {
      const s = 0.9 + 0.16 * Math.sin(elapsed * 2.8);
      b.ring.scale.setScalar(s);
    }

    if (this.phase === 'descending') {
      this.phaseTimer += dt;
      const tRaw = Math.min(1, this.phaseTimer / this.descentDuration);
      this.shuttleRig.updateEffects(elapsed, Math.max(0.08, (1 - tRaw) * 0.95), (1 - tRaw) * 0.25);
      this.updateDescentCamera(tRaw);
      if (tRaw >= 1) {
        this.finishDescentImmediate();
        this.syncCamera();
      }
      return;
    }

    if (this.phase === 'launching') {
      this.phaseTimer += dt;
      const tRaw = Math.min(1, this.phaseTimer / this.launchDuration);
      const easeIn = tRaw * tRaw * tRaw;
      const liftY = this.shuttlePadPos.y + easeIn * 95;
      this.shuttleRig.group.position.set(this.shuttlePadPos.x, liftY, this.shuttlePadPos.z);
      this.shuttleRig.group.rotation.set(easeIn * 0.55, 0.58, 0);
      this.shuttleRig.updateEffects(elapsed, 1.0, 0.55);

      if (this.dustRing && this.dustRingMat) {
        const blast = (1 - tRaw) * 0.55;
        this.dustRingMat.opacity = blast;
        this.dustRing.scale.setScalar(0.8 + tRaw * 2.2);
      }

      const groundY = this.heightAt(this.pos.x, this.pos.z) + 2.35;
      _camPos.set(this.pos.x, groundY + easeIn * 14, this.pos.z + easeIn * 6);
      this.camera.position.copy(_camPos);
      this.camera.lookAt(this.shuttlePadPos.x, liftY + 2, this.shuttlePadPos.z);

      if (tRaw >= 1) {
        this.launchComplete = true;
      }
      return;
    }

    this.shuttleRig.updateEffects(elapsed, 0.04, 0);

    const moveZ = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
    const moveX = (input.right ? 1 : 0) - (input.left ? 1 : 0);

    _fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).normalize();
    _right.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw)).normalize();

    const speed = input.sprint ? 22 : 11.5;
    const moving = moveZ !== 0 || moveX !== 0;
    if (moving) {
      this.pos.addScaledVector(_fwd, moveZ * speed * dt);
      this.pos.addScaledVector(_right, moveX * speed * dt);
      this.pos.x = THREE.MathUtils.clamp(this.pos.x, -175, 175);
      this.pos.z = THREE.MathUtils.clamp(this.pos.z, -175, 175);
      if (this.grounded) {
        this.walkBob += dt * (input.sprint ? 10.5 : 7.0);
      }
    }

    if (input.jump && this.grounded) {
      this.velY = 7.4;
      this.grounded = false;
    }

    const groundY = this.heightAt(this.pos.x, this.pos.z) + 2.35;
    if (!this.grounded || this.pos.y > groundY + 0.02) {
      this.velY -= this.gravity * dt;
      this.pos.y += this.velY * dt;
      if (this.pos.y <= groundY) {
        this.pos.y = groundY;
        this.velY = 0;
        this.grounded = true;
      }
    } else {
      this.pos.y = THREE.MathUtils.damp(this.pos.y, groundY, 14, dt);
    }

    this.syncCamera();
  }

  private syncCamera(): void {
    const bobOffset = this.grounded ? Math.sin(this.walkBob) * 0.1 : 0;
    this.camera.position.set(this.pos.x, this.pos.y + bobOffset, this.pos.z);

    const lookX = this.pos.x + Math.sin(this.yaw) * Math.cos(this.pitch) * 20;
    const lookY = this.pos.y + bobOffset + Math.sin(this.pitch) * 20;
    const lookZ = this.pos.z + Math.cos(this.yaw) * Math.cos(this.pitch) * 20;
    this.camera.lookAt(lookX, lookY, lookZ);
  }

  public getTelemetry(viewportW: number, viewportH: number): SurfaceExplorerTelemetry {
    const groundY = this.heightAt(this.pos.x, this.pos.z) + 2.35;
    const beacons: SurfaceBeaconProjection[] =
      this.phase === 'exploring'
        ? this.beacons.map((b, idx) => {
            _proj.copy(b.pos).project(this.camera);
            const inFront = _proj.z < 1 && _proj.z > -1;
            const sx = (_proj.x * 0.5 + 0.5) * viewportW;
            const sy = (-_proj.y * 0.5 + 0.5) * viewportH;
            const visible = inFront && sx > 24 && sx < viewportW - 24 && sy > 54 && sy < viewportH - 60;
            return {
              id: b.id,
              index: idx,
              title: b.title,
              x: sx,
              y: sy,
              distanceMeters: Math.round(Math.hypot(b.pos.x - this.pos.x, b.pos.z - this.pos.z) * 4),
              visible,
            };
          })
        : [];

    const phaseProgress =
      this.phase === 'descending'
        ? Math.min(1, this.phaseTimer / this.descentDuration)
        : this.phase === 'launching'
          ? Math.min(1, this.phaseTimer / this.launchDuration)
          : 1;

    const altitudeMeters =
      this.phase === 'descending' || this.phase === 'launching'
        ? Math.max(0, Math.round((this.shuttleRig.group.position.y - this.shuttlePadPos.y) * 2.5))
        : Math.max(0, Math.round((this.pos.y - groundY) * 2));

    const headingDeg = ((Math.round(THREE.MathUtils.radToDeg(this.yaw)) % 360) + 360) % 360;
    return {
      targetId: this.target.id,
      targetName: this.target.name,
      isPlanetLanding: this.target.isPlanet,
      biome: this.target.biome,
      atmosphericDensity: this.target.atmosphericDensity,
      phase: this.phase,
      phaseProgress,
      biomeNote: this.biomeNote,
      xMeters: Math.round(this.pos.x * 4),
      zMeters: Math.round(this.pos.z * 4),
      altitudeMeters,
      headingDeg,
      beacons,
    };
  }

  public dispose(): void {
    this.disposables.forEach((fn) => fn());
  }
}
