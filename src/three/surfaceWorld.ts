import * as THREE from 'three';
import { MoonData, PlanetData, SurfaceBiome, SurfacePin } from '../data/solarSystem';
import { createPlanetTextures, createRingTexture, createSoftGlowTexture } from './textures';
import { createSpaceShuttle, SpaceShuttleRig } from './shuttle';
import { createSkyRingShaderMaterial } from './proceduralShaders';
import { AstronautRig, createAstronautModel } from './astronaut/astronautModel';
import { createCustomGlbCharacterRig, CustomGlbCharacterRig } from './astronaut/glbCharacterAdapter';
import { createPlanetaryRover, PlanetaryRoverRig } from './vehicles/roverModel';
import {
  ARTEMIS_LUNAR_BASE_MARKERS,
  getLunarBasePlateauFactor,
  ModularLunarBaseRig,
  placeModularLunarBase,
} from './structures/modularLunarBase';
import { getWorldEnvironmentProfile, WorldEnvironmentProfile } from '../data/upgrades';
import { DiscoveryCategory } from '../game/persistence/saveStore';
import { DetectedAnimationClips } from '../game/persistence/characterAssetStore';

export type SurfaceFlightPhase = 'descending' | 'exploring' | 'launching';
export type WeatherKind = 'clear' | 'dust-storm' | 'ice-crystals' | 'volcanic-ash' | 'mist-squall';
export type EvaCameraMode = 'first-person' | 'third-person';
export type DescentVelocityState = 'nominal' | 'caution' | 'warning' | 'touchdown';

export interface LunarLandingHazard {
  id: string;
  kind: 'uneven-terrain' | 'solar-array';
  severity: 'caution' | 'warning';
  label: string;
  clearanceMeters: number;
  detail: string;
}

export interface LunarBaseLandingHudTelemetry {
  active: boolean;
  source: 'orbit-approach' | 'surface-descent' | 'surface-pad';
  baseName: string;
  padId: string;
  distanceKm: number;
  distanceMeters: number;
  altitudeMeters: number;
  offsetXMeters: number;
  offsetZMeters: number;
  lateralErrorMeters: number;
  padAligned: boolean;
  descentVelocityMps: number;
  safeMaxVelocityMps: number;
  velocityState: DescentVelocityState;
  velocityLabel: string;
  guidanceHint: string;
  hazards: LunarLandingHazard[];
}

export interface SurfaceLandingTarget {
  id: string;
  name: string;
  isPlanet: boolean;
  atmosphericDensity: number;
  biome: SurfaceBiome;
  atmosphereColor: string;
  sunDistanceAU: number;
  pins: SurfacePin[];
  hostPlanet?: PlanetData | null;
  moonTextureKind?: MoonData['textureKind'];
  initialSiteIndex?: number;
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

export interface SurfaceScannableSummary {
  id: string;
  title: string;
  category: DiscoveryCategory;
  classification: string;
  summary: string;
  sampleName: string;
  sampleComposition: string;
  sampleMassKg: number;
  analysisReport: string;
  distanceMeters: number;
  inScanRange: boolean;
  canCollect: boolean;
}

export interface SuitSurvivalTelemetry {
  oxygenPct: number;
  batteryPct: number;
  integrityPct: number;
  temperatureC: number;
  radiationLevel: string;
  gravityG: number;
  armoredProbeMode: boolean;
}

export interface SurfaceEntryTelemetry {
  stageLabel: string;
  altitudeKm: number;
  verticalSpeedMps: number;
  gravityPullG: number;
  gLoadFelt: number;
  hullTempC: number;
  atmoDragPct: number;
  etaSeconds: number;
  plasmaActive: boolean;
}

export interface SurfaceExplorerTelemetry {
  targetId: string;
  targetName: string;
  isPlanetLanding: boolean;
  biome: SurfaceBiome;
  atmosphericDensity: number;
  sunDistanceAU: number;
  solarIrradiancePct: number;
  solarTimeHours: number;
  solarPhaseLabel: string;
  dayCyclePaused: boolean;
  weatherKind: WeatherKind;
  weatherLabel: string;
  weatherIntensityPct: number;
  phase: SurfaceFlightPhase;
  phaseProgress: number;
  biomeNote: string;
  xMeters: number;
  zMeters: number;
  altitudeMeters: number;
  headingDeg: number;
  evaCameraMode: EvaCameraMode;
  drivingRover: boolean;
  nearRover: boolean;
  roverDistanceMeters: number;
  nearShuttleOrRover: boolean;
  scanActive: boolean;
  nearbyScannable: SurfaceScannableSummary | null;
  suit: SuitSurvivalTelemetry;
  beacons: SurfaceBeaconProjection[];
  lunarBaseLanding: LunarBaseLandingHudTelemetry | null;
  entry: SurfaceEntryTelemetry | null;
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

function parseDistanceAU(label: string): number {
  const m = label.match(/([\d.]+)/);
  if (!m) return 1.0;
  const v = parseFloat(m[1]);
  return Number.isFinite(v) && v > 0 ? v : 1.0;
}

export function resolveMoonLandingTarget(
  moon: MoonData,
  hostPlanet: PlanetData,
  sunDistanceAUOverride?: number,
  initialSiteIndex?: number,
): SurfaceLandingTarget {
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
    sunDistanceAU: sunDistanceAUOverride ?? parseDistanceAU(hostPlanet.distanceAU),
    pins: moon.pins,
    hostPlanet,
    moonTextureKind: moon.textureKind,
    initialSiteIndex,
  };
}

export function resolvePlanetLandingTarget(
  planet: PlanetData,
  sunDistanceAUOverride?: number,
  initialSiteIndex?: number,
): SurfaceLandingTarget {
  return {
    id: planet.id,
    name: planet.name,
    isPlanet: true,
    atmosphericDensity: planet.atmosphericDensity,
    biome: planet.surfaceBiome,
    atmosphereColor: planet.atmosphereColor ?? '#6ba4ff',
    sunDistanceAU: sunDistanceAUOverride ?? parseDistanceAU(planet.distanceAU),
    pins: planet.pins,
    hostPlanet: null,
    initialSiteIndex,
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
  const initialAtmo = THREE.MathUtils.clamp(target.atmosphericDensity, 0, 1);
  return new THREE.ShaderMaterial({
    uniforms: {
      uBiome: { value: biomeToCode(target.biome) },
      uAtmoDensity: { value: initialAtmo },
      uBaseAtmoDensity: { value: initialAtmo },
      uBaseColor: { value: new THREE.Color(palette.baseHex) },
      uAccentColor: { value: new THREE.Color(palette.accentHex) },
      uRockColor: { value: new THREE.Color(palette.rockHex) },
      uAtmoColor: { value: new THREE.Color(palette.atmoHex) },
      uFogColor: { value: new THREE.Color(palette.fogHex) },
      uSunColor: { value: new THREE.Color(palette.lightHex) },
      uSunDir: { value: sunPos.clone().normalize() },
      uSolarFlux: { value: 1.0 },
      uDayFactor: { value: 1.0 },
      uTwilight: { value: 0.0 },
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
      uniform float uBaseAtmoDensity;
      uniform vec3 uBaseColor;
      uniform vec3 uAccentColor;
      uniform vec3 uRockColor;
      uniform vec3 uAtmoColor;
      uniform vec3 uFogColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uSolarFlux;
      uniform float uDayFactor;
      uniform float uTwilight;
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

        // Dynamic Atmospheric-Density Biome Morphing:
        // When atmospheric density shifts away from the body's baseline, smoothly blend
        // into the corresponding procedural biome archetype (icy -> desert -> terran -> volcanic).
        float atmoShift = clamp(abs(erosion - uBaseAtmoDensity) * 1.65, 0.0, 1.0);
        if (atmoShift > 0.01) {
          float dynCracks = ridged(xz * 0.11 + vec2(macroN * 1.2));
          float dynIceVein = smoothstep(0.72, 0.91, dynCracks);
          vec3 dynIcy = mix(vec3(0.78, 0.89, 0.96), vec3(0.30, 0.56, 0.78), smoothstep(0.14, 0.40, slope) * 0.7 + dynIceVein * 0.55);

          float dynWind = fbm(xz * 0.075) * 4.2;
          float dynRipples = 0.5 + 0.5 * sin(xz.x * 1.45 + xz.y * 0.55 + dynWind);
          vec3 dynDesert = mix(vec3(0.64, 0.34, 0.18), vec3(0.86, 0.58, 0.34), dynRipples * 0.42 + macroN * 0.55);
          dynDesert = mix(dynDesert, vec3(0.42, 0.22, 0.14), smoothstep(0.18, 0.45, slope));

          vec3 dynTerran = mix(vec3(0.20, 0.45, 0.24), vec3(0.46, 0.44, 0.38), smoothstep(0.18, 0.44, slope));
          dynTerran = mix(dynTerran, vec3(0.90, 0.95, 0.99), smoothstep(2.6, 5.2, vHeight + macroN * 1.2));

          float dynFissure = ridged(xz * 0.095 + vec2(macroN * 1.5));
          float dynLava = smoothstep(0.76, 0.92, dynFissure) * (1.0 - smoothstep(1.2, 4.2, vHeight));
          float dynPulse = 0.78 + 0.22 * sin(uTime * 2.2 + xz.x * 0.12 + xz.y * 0.14);
          vec3 dynVolcanic = mix(vec3(0.18, 0.12, 0.10), vec3(0.56, 0.36, 0.18), macroN * 0.72);

          vec3 targetAlbedo = mix(dynIcy, dynDesert, smoothstep(0.08, 0.32, erosion));
          targetAlbedo = mix(targetAlbedo, dynTerran, smoothstep(0.40, 0.65, erosion));
          targetAlbedo = mix(targetAlbedo, dynVolcanic, smoothstep(0.74, 0.96, erosion));

          float targetSpec = mix(0.52, 0.14, smoothstep(0.08, 0.32, erosion));
          targetSpec = mix(targetSpec, 0.24, smoothstep(0.74, 0.96, erosion));

          albedo = mix(albedo, targetAlbedo, atmoShift * 0.86);
          specStrength = mix(specStrength, targetSpec, atmoShift * 0.8);
          vec3 dynEmissive = vec3(1.45, 0.42, 0.06) * dynLava * dynPulse * smoothstep(0.74, 0.96, erosion);
          emissive = mix(emissive, dynEmissive, atmoShift);
        }

        // Subtle procedural normal perturbation for tactile terrain detail
        vec3 bumpN = normalize(N + vec3((detailN - 0.5) * 0.24, 0.0, (gritMix - 0.5) * 0.24));

        // Direct solar key + dynamic directional terrain self-shadow overlay driven by local solar time
        float sunElev = clamp(L.y, 0.0, 1.0);
        float ndl = max(dot(bumpN, L), 0.0) * uDayFactor;

        // Long directional ridge/crater cast-shadow overlay that sweeps across the terrain at dawn & dusk
        vec2 sunXZ = length(L.xz) > 0.001 ? normalize(L.xz) : vec2(1.0, 0.0);
        float shadowReach = mix(14.0, 2.5, smoothstep(0.05, 0.72, sunElev));
        float hHere = macroN * 2.4 + detailN * 0.65;
        float hNear = fbm((xz + sunXZ * shadowReach * 0.45) * 0.032) * 2.4 + fbm((xz + sunXZ * shadowReach * 0.45) * 0.22) * 0.65;
        float hFar = fbm((xz + sunXZ * shadowReach) * 0.032) * 2.4;
        float ridgeOccl = max((hNear - hHere) * 1.15, (hFar - hHere) * 0.95);
        float horizonBlock = smoothstep(0.08, 0.58, ridgeOccl * (1.25 - sunElev * 0.85));
        // Vacuum worlds have razor-hard shadows; dense atmospheres soften shadows with sky scattering
        float castShadow = mix(1.0, mix(0.14, 0.48, erosion), horizonBlock * uDayFactor);

        // Local-solar-time shadow terminator overlay (deep cool night shadow when Sun sets)
        float skyBounce = mix(0.06, 0.38, erosion) * mix(0.24, 1.0, uDayFactor) + 0.06 * (1.0 - uDayFactor);
        vec3 dynAtmoTint = mix(vec3(0.56, 0.76, 0.95), vec3(0.86, 0.52, 0.30), smoothstep(0.10, 0.35, erosion));
        dynAtmoTint = mix(dynAtmoTint, vec3(0.36, 0.68, 0.96), smoothstep(0.42, 0.68, erosion));
        dynAtmoTint = mix(dynAtmoTint, vec3(0.92, 0.64, 0.26), smoothstep(0.75, 0.98, erosion));
        vec3 activeAtmoCol = mix(uAtmoColor, dynAtmoTint, atmoShift * 0.85);
        vec3 twilightTint = mix(activeAtmoCol, vec3(0.95, 0.44, 0.22), uTwilight * (0.28 + erosion * 0.65));
        vec3 nightStarTint = vec3(0.10, 0.16, 0.28);
        vec3 hemiColor = mix(nightStarTint, mix(vec3(0.18, 0.24, 0.36), twilightTint * 0.85, erosion), uDayFactor);

        // Specular highlight (ice glint, coastal ocean shimmer, volcanic basalt sheen)
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(bumpN, H), 0.0), specPower) * specStrength * ndl * castShadow * uSolarFlux;

        // Shuttle landing pad cyan floodlight contribution (pops dramatically at night!)
        vec3 toPad = uPadLightPos - vWorldPos;
        float padDist = length(toPad);
        float padAtten = 1.0 / (1.0 + padDist * padDist * 0.0095);
        float padNdl = max(dot(bumpN, normalize(toPad)), 0.0);
        vec3 padBounce = vec3(0.55, 0.88, 1.0) * padAtten * padNdl * mix(1.65, 0.85, uDayFactor);

        vec3 lit = albedo * (uSunColor * ndl * castShadow * uSolarFlux * mix(1.24, 0.96, erosion * 0.5) + hemiColor * skyBounce)
                 + uSunColor * spec
                 + padBounce
                 + emissive * mix(1.45, 1.0, uDayFactor);

        // Atmospheric-density-driven aerial perspective & day/night horizon scattering
        float dist = length(cameraPosition - vWorldPos);
        float densityCoeff = 0.00055 + erosion * erosion * 0.0082 + erosion * 0.0022;
        float fogAmt = clamp(1.0 - exp(-dist * densityCoeff), 0.0, 0.92);
        float sunForward = pow(max(dot(-V, L), 0.0), 3.0) * erosion * uDayFactor;
        vec3 dayScatter = mix(uFogColor, twilightTint * 0.72 + uSunColor * sunForward * 0.38, erosion * 0.85);
        vec3 nightScatter = mix(vec3(0.015, 0.022, 0.045), activeAtmoCol * 0.12, erosion);
        vec3 scatterCol = mix(nightScatter, dayScatter, clamp(uDayFactor + uTwilight * 0.45, 0.0, 1.0));
        vec3 finalCol = mix(lit, scatterCol, fogAmt);

        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
}

/**
 * Procedural Atmospheric Sky Dome Shader that transitions smoothly across the
 * Sun-proximity Day/Night cycle and atmospheric density (vacuum starfield ->
 * Martian twilight -> Earth Rayleigh blue -> amber Titan haze -> Venus clouds).
 */
function createAtmosphericSkyMaterial(
  atmoDensity: number,
  atmoHex: string,
  fogHex: string,
  sunPos: THREE.Vector3,
  sunDiscThreshold: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtmoDensity: { value: THREE.MathUtils.clamp(atmoDensity, 0, 1) },
      uAtmoColor: { value: new THREE.Color(atmoHex) },
      uFogColor: { value: new THREE.Color(fogHex) },
      uSunDir: { value: sunPos.clone().normalize() },
      uSunDiscThreshold: { value: sunDiscThreshold },
      uDayFactor: { value: 1.0 },
      uTwilight: { value: 0.0 },
      uSolarFlux: { value: 1.0 },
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
      uniform float uSunDiscThreshold;
      uniform float uDayFactor;
      uniform float uTwilight;
      uniform float uSolarFlux;
      varying vec3 vDir;

      void main() {
        vec3 d = normalize(vDir);
        float elev = clamp(d.y, 0.0, 1.0);
        float horizon = pow(1.0 - elev, mix(5.5, 1.6, uAtmoDensity));

        vec3 spaceBlack = vec3(0.012, 0.018, 0.036);
        vec3 nightHorizon = mix(vec3(0.025, 0.038, 0.068), uAtmoColor * 0.14, uAtmoDensity);

        vec3 dayZenith = mix(spaceBlack, uAtmoColor * 0.44 * clamp(uSolarFlux, 0.45, 1.25), smoothstep(0.16, 0.95, uAtmoDensity));
        vec3 dayHorizon = mix(uFogColor, uAtmoColor * 0.92 * clamp(uSolarFlux, 0.45, 1.25), smoothstep(0.05, 0.8, uAtmoDensity));

        // Dawn / dusk sunset glow along the solar horizon
        vec3 sunsetGlow = vec3(0.96, 0.42, 0.18) * uTwilight * (0.20 + uAtmoDensity * 0.85) * horizon;

        vec3 zenithCol = mix(spaceBlack, dayZenith, uDayFactor);
        vec3 horizonCol = mix(nightHorizon, dayHorizon, clamp(uDayFactor + uTwilight * 0.35, 0.0, 1.0)) + sunsetGlow;
        vec3 sky = mix(zenithCol, horizonCol, horizon);

        // Solar Mie aureole glow & proximity-scaled Sun disc (fades cleanly below the horizon)
        vec3 sDir = normalize(uSunDir);
        float aboveHorizon = smoothstep(-0.04, 0.06, sDir.y);
        float sunDot = max(dot(d, sDir), 0.0);
        float sunGlow = pow(sunDot, mix(14.0, 4.5, uAtmoDensity)) * (0.14 + uAtmoDensity * 0.58) * clamp(uSolarFlux, 0.4, 1.45);
        float sunDisc = smoothstep(uSunDiscThreshold, min(0.9997, uSunDiscThreshold + 0.0022), sunDot) * (1.35 - uAtmoDensity * 0.62) * clamp(uSolarFlux, 0.55, 1.5);
        vec3 sunTint = mix(vec3(1.0, 0.93, 0.80), vec3(1.0, 0.56, 0.26), uTwilight * (0.35 + uAtmoDensity * 0.65));
        sky += sunTint * (sunGlow + max(0.0, sunDisc)) * aboveHorizon;

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
}

function createShadowBlobTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(2, 4, 10, 0.92)');
  grad.addColorStop(0.55, 'rgba(3, 6, 14, 0.58)');
  grad.addColorStop(1, 'rgba(3, 6, 14, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWeatherParticleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  grad.addColorStop(0.42, 'rgba(255, 255, 255, 0.52)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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
  private terrainShadowMat?: THREE.ShadowMaterial;
  private skyMat!: THREE.ShaderMaterial;
  private starMat?: THREE.PointsMaterial;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private baseLightColor = new THREE.Color();
  private twilightLightColor = new THREE.Color(0xff7b38);
  private nightLightColor = new THREE.Color(0x304a78);
  private workingColor = new THREE.Color();
  private sunDirVec = new THREE.Vector3();

  // Sun-proximity Day/Night Cycle state
  private readonly sunDistanceAU: number;
  private readonly solarFlux: number;
  private readonly sunDiscThreshold: number;
  private solarTimeHours = 10.4; // Local solar time 0..24 (starts in crisp late morning)
  private dayCyclePaused = false;
  private dayFactor = 1.0;
  private twilightFactor = 0.0;
  private shuttleShadowMesh?: THREE.Mesh;
  private shuttleShadowMat?: THREE.MeshBasicMaterial;
  private shuttleGroundY = 0;

  // Atmospheric Density & Weather Particle System state
  private currentAtmoDensity: number;
  private readonly defaultAtmoDensity: number;
  private weatherPoints?: THREE.Points;
  private weatherMat?: THREE.PointsMaterial;
  private weatherSeeds!: Float32Array;
  private readonly weatherCount = 1600;
  private activeWeatherKind: WeatherKind = 'clear';
  private activeWeatherLabel = 'Clear Vacuum';
  private activeWeatherIntensity = 0;

  // Landed Shuttle + Modular Lunar Base + Descent / Ascent Sequence state
  private shuttleRig!: SpaceShuttleRig;
  private lunarBase?: ModularLunarBaseRig;
  private shuttlePadPos = new THREE.Vector3(-6.5, 0, -17);
  private readonly shuttleLandedScale = 2.35;
  private readonly shuttleHighAltScale = 1.02;
  private currentShuttleScale = 1.02;
  private descentAltitudeKm = 68;
  private descentVelocityMps = 0;
  private padOffsetXMeters = 0;
  private padOffsetZMeters = 0;
  private touchdownHudTimer = 0;
  private pendingLunarPadTouchdown = false;
  private surfaceAtmoHex = '#6ba4ff';
  private dustRing?: THREE.Mesh;
  private dustRingMat?: THREE.MeshBasicMaterial;
  private entryPlasmaMesh?: THREE.Mesh;
  private entryPlasmaMat?: THREE.ShaderMaterial;
  private entryStageLabel = 'DE-ORBIT · GRAVITY CAPTURE';
  private entryGLoad = 0.2;
  private entryHullTempC = 22;
  private entryAtmoDragPct = 0;
  private entryPlasmaIntensity = 0;
  private descentRetroThrust = 0.25;
  private phase: SurfaceFlightPhase = 'descending';
  private phaseTimer = 0;
  private readonly descentDuration: number;
  private readonly launchDuration = 1.35;
  private launchComplete = false;
  private biomeNote = '';

  // Animated volcanic / cryovolcanic plume particle system
  private plumePoints?: THREE.Points;
  private plumeParticles: PlumeParticle[] = [];

  // Player EVA, Visible Astronaut / Custom GLB Character, Rover, Scanner & Suit Survival state
  private pos = new THREE.Vector3(0, 2.35, 6);
  private velY = 0;
  private grounded = true;
  private yaw = Math.PI;
  private pitch = 0.08;
  private walkBob = 0;
  private gravity = 8.4;
  private evaCameraMode: EvaCameraMode = 'third-person';
  private astronaut!: AstronautRig;
  private customCharacter: CustomGlbCharacterRig | null = null;
  private rover!: PlanetaryRoverRig;
  private roverPos = new THREE.Vector3(8.8, 0, -10.5);
  private roverYaw = Math.PI - 0.35;
  private roverSpeed = 0;
  private drivingRover = false;
  private scanTimer = 0;
  private scanRangeMeters = 28;
  private envProfile: WorldEnvironmentProfile;
  private survivalEnabled = true;
  private lifeSupportDrainMult = 1.0;
  private hazardDrainMult = 1.0;
  private suitOxygen = 100;
  private suitBattery = 100;
  private suitIntegrity = 100;
  private scannables: Array<{
    id: string;
    title: string;
    category: DiscoveryCategory;
    classification: string;
    summary: string;
    sampleName: string;
    sampleComposition: string;
    sampleMassKg: number;
    analysisReport: string;
    pos: THREE.Vector3;
    ring?: THREE.Mesh;
  }> = [];

  constructor(
    target: SurfaceLandingTarget,
    aspect: number,
    maxAniso: number,
    envMap?: THREE.Texture | null,
  ) {
    this.target = target;
    this.envProfile = getWorldEnvironmentProfile(target.id);
    this.defaultAtmoDensity = THREE.MathUtils.clamp(target.atmosphericDensity, 0, 1);
    this.currentAtmoDensity = this.defaultAtmoDensity;
    // Prolonged, physically grounded planetary entry duration (~13.4s on low-g vacuum moons up to ~19s on high-g atmospheric planets)
    this.descentDuration = Number(
      (
        13.0 +
        Math.min(3.4, this.envProfile.gravityG * 2.8) +
        this.defaultAtmoDensity * 3.0
      ).toFixed(1),
    );

    // Derive Sun-proximity irradiance & angular Sun disc size from heliocentric distance (AU)
    this.sunDistanceAU = Math.max(0.25, target.sunDistanceAU || 1.0);
    this.solarFlux = THREE.MathUtils.clamp(
      1.0 / (0.34 + 0.66 * Math.pow(this.sunDistanceAU, 0.55)),
      0.32,
      1.42,
    );
    // Closer to Sun -> visibly larger solar disc in sky; outer system -> sharp distant solar pinpoint
    this.sunDiscThreshold = THREE.MathUtils.clamp(
      0.9968 + (Math.log10(this.sunDistanceAU) * 0.0022),
      0.9918,
      0.9991,
    );

    const palette = getSurfacePalette(target);
    this.gravity = palette.gravity;
    this.biomeNote = palette.biomeNote;
    this.baseLightColor.set(palette.lightHex);

    if (envMap) {
      this.scene.environment = envMap;
    }
    this.scene.background = new THREE.Color(palette.fogHex);
    const fogDensity = 0.001 + target.atmosphericDensity * 0.0058;
    this.scene.fog = new THREE.FogExp2(palette.fogHex, fogDensity);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.15, 1600);

    // Dynamic solar key light with real-time PCF shadows covering the base, shuttle, rover & EVA character
    this.sunLight = new THREE.DirectionalLight(palette.lightHex, 2.95 * this.solarFlux);
    this.sunLight.position.set(110, 72, -140);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 25;
    this.sunLight.shadow.camera.far = 360;
    this.sunLight.shadow.camera.left = -74;
    this.sunLight.shadow.camera.right = 74;
    this.sunLight.shadow.camera.top = 74;
    this.sunLight.shadow.camera.bottom = -74;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.04;
    this.sunLight.target.position.set(target.id === 'moon' ? 14 : 0, 0, target.id === 'moon' ? -28 : -14);
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(
      new THREE.Color(palette.atmoHex),
      new THREE.Color(0x1d2028),
      0.5 + target.atmosphericDensity * 0.45,
    );
    this.scene.add(this.hemiLight);

    // Build Modular Lunar Base upfront on Earth's Moon so shuttle lands directly on primary hex pad
    if (this.target.id === 'moon') {
      this.lunarBase = placeModularLunarBase(
        ARTEMIS_LUNAR_BASE_MARKERS,
        (x, z) => this.heightAt(x, z),
        this.scene,
      );
      this.disposables.push(() => this.lunarBase?.dispose());
      this.pos.set(
        this.lunarBase.primaryPadWorldPos.x,
        this.lunarBase.primaryPadWorldPos.y + 2.35,
        this.lunarBase.primaryPadWorldPos.z + 11.2,
      );
      this.roverPos.set(
        this.lunarBase.primaryPadWorldPos.x - 10.2,
        0,
        this.lunarBase.primaryPadWorldPos.z + 4.8,
      );
    }

    // Compute shuttle pad elevation upfront for shader pad-light uniform
    const padX = this.lunarBase ? this.lunarBase.primaryPadWorldPos.x : -6.5;
    const padZ = this.lunarBase ? this.lunarBase.primaryPadWorldPos.z : -17;
    const padY = this.lunarBase ? this.lunarBase.primaryPadWorldPos.y : this.heightAt(padX, padZ);
    const padLightPos = new THREE.Vector3(padX, padY + 4.5, padZ + 2.5);

    // 1. Procedural Atmospheric Sky Dome + Starfield (dims smoothly with atmospheric density & day/night)
    this.buildSkyAndStars(palette, this.sunLight.position);

    // 2. Procedural Displaced 3D Terrain with Atmospheric-Density GLSL Biome & Real Shadow Receiver Overlay
    this.buildTerrain(palette, this.sunLight.position, padLightPos);

    // 3. Instanced Boulders & Regolith Rocks
    this.buildBoulders(palette.rockHex);

    // 4. Biome-Specific 3D Landmarks (Volcanic calderas/plumes, Cryogeysers, Methane shore, Terran pines, Mars rover, Ice spires)
    this.buildBiomeFeatures();

    // 5. Landed Space Shuttle (with animated powered descent & ascent + dynamic solar shadow overlay) & Historic Monuments
    this.buildLandedCraft(palette.dustHex, padLightPos);

    // 6. Sky Celestial Body (Host Gas Giant with procedural rings when on a Moon; Sun/Moon companion when on a Planet)
    this.buildSkyBodies(maxAniso, this.sunLight.position);

    // 7. Explorable Surface Site Beacons matching the body's researched landing pins
    this.buildSiteBeacons();

    // 8. Visible 3D Astronaut, Drivable 3D Planetary Rover & Scannable Scientific Outcrops
    this.buildAstronautAndRover();
    this.buildScannableOutcrops();

    // 9. Atmospheric Weather Particle System (Dust Storms, Ice Crystals, Volcanic Ash, Mist Squalls)
    this.buildWeatherSystem();

    const groundY = this.surfaceElevationAt(this.pos.x, this.pos.z);
    this.pos.y = groundY + 2.35;
    this.astronaut.group.position.set(this.pos.x, groundY, this.pos.z);
    this.astronaut.group.rotation.y = this.yaw + Math.PI;
    this.applySolarCycle(0);
    this.updateDescentCamera(0, 0);
  }

  private heightAt(x: number, z: number): number {
    const raw = evalTerrainHeight(x, z, this.target.atmosphericDensity, this.target.biome);
    if (this.target.id === 'moon') {
      // Grade a smooth sintered-regolith foundation across all Artemis Modular Lunar Base markers
      const baseFlat = getLunarBasePlateauFactor(x, z, ARTEMIS_LUNAR_BASE_MARKERS);
      return raw * baseFlat;
    }
    return raw;
  }

  private surfaceElevationAt(x: number, z: number): number {
    const terrainY = this.heightAt(x, z);
    return this.lunarBase ? this.lunarBase.getSurfaceElevationAt(x, z, terrainY) : terrainY;
  }

  public beginLaunch(): void {
    if (this.phase === 'launching') return;
    this.phase = 'launching';
    this.phaseTimer = 0;
    this.launchComplete = false;
  }

  public skipDescentToSurface(): void {
    if (this.phase !== 'descending') return;
    this.finishDescentImmediate();
    this.syncCamera();
  }

  /**
   * Consumes the one-shot lunar base landing pad touchdown contact flag
   * so SolarExplorerEngine can trigger the landing gear contact sound effect.
   */
  public consumeLunarPadTouchdownEvent(): boolean {
    if (!this.pendingLunarPadTouchdown) return false;
    this.pendingLunarPadTouchdown = false;
    return true;
  }

  public isLaunchComplete(): boolean {
    return this.launchComplete;
  }

  public getPhase(): SurfaceFlightPhase {
    return this.phase;
  }

  public getShuttleDescentMetrics(): {
    phase: SurfaceFlightPhase;
    altitudeKm: number;
    cameraToSurfaceDist: number;
    highAltScale: number;
    landedScale: number;
  } {
    const camGround = this.heightAt(this.camera.position.x, this.camera.position.z);
    const cameraToSurfaceDist = Math.max(0.1, this.camera.position.y - camGround);
    return {
      phase: this.phase,
      altitudeKm: this.descentAltitudeKm,
      cameraToSurfaceDist,
      highAltScale: this.shuttleHighAltScale,
      landedScale: this.shuttleLandedScale,
    };
  }

  public applyShuttleScaleScalar(scaleScalar: number): void {
    const clamped = THREE.MathUtils.clamp(scaleScalar, 0.75, 2.85);
    this.currentShuttleScale = clamped;
    this.shuttleRig.group.scale.setScalar(clamped);

    // Keep landed pad height synced to deployed gear bottom so skids stay flush on terrain
    const gearFootClearance = this.shuttleRig.deployedGearBottomY * clamped;
    this.shuttlePadPos.y = this.shuttleGroundY + gearFootClearance;
    if (this.phase === 'exploring') {
      this.shuttleRig.group.position.y = this.shuttlePadPos.y;
    }
  }

  public getEngineThrust(): number {
    if (this.phase === 'descending') {
      return THREE.MathUtils.clamp(this.descentRetroThrust, 0.08, 1.0);
    }
    if (this.phase === 'launching') {
      return 1.0;
    }
    return 0;
  }

  public setSolarTime(hours: number): void {
    this.solarTimeHours = ((hours % 24) + 24) % 24;
    this.applySolarCycle(0);
  }

  public toggleDayCyclePaused(): boolean {
    this.dayCyclePaused = !this.dayCyclePaused;
    return this.dayCyclePaused;
  }

  public setAtmosphericDensity(density: number): void {
    const clamped = THREE.MathUtils.clamp(density, 0, 1);
    this.currentAtmoDensity = clamped;
    this.terrainMat.uniforms.uAtmoDensity.value = clamped;
    this.skyMat.uniforms.uAtmoDensity.value = clamped;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = 0.0008 + clamped * 0.0062;
    }
    this.applySolarCycle(0);
  }

  public resetAtmosphericDensity(): void {
    this.setAtmosphericDensity(this.defaultAtmoDensity);
  }

  public getAtmosphericDensity(): number {
    return this.currentAtmoDensity;
  }

  public getDefaultAtmosphericDensity(): number {
    return this.defaultAtmoDensity;
  }

  public toggleEvaCamera(): EvaCameraMode {
    this.evaCameraMode = this.evaCameraMode === 'third-person' ? 'first-person' : 'third-person';
    this.syncCamera();
    return this.evaCameraMode;
  }

  public setSuitTuning(
    survivalEnabled: boolean,
    lifeSupportDrainMult: number,
    hazardDrainMult: number,
    scanRangeMeters: number,
  ): void {
    this.survivalEnabled = survivalEnabled;
    this.lifeSupportDrainMult = lifeSupportDrainMult;
    this.hazardDrainMult = hazardDrainMult;
    this.scanRangeMeters = scanRangeMeters;
  }

  public restoreSuit(): void {
    this.suitOxygen = 100;
    this.suitBattery = 100;
    this.suitIntegrity = 100;
  }

  public toggleRover(): boolean {
    if (this.phase !== 'exploring') return false;
    if (this.drivingRover) {
      this.drivingRover = false;
      this.roverSpeed = 0;
      const exitX = this.roverPos.x + Math.cos(this.roverYaw) * 2.8;
      const exitZ = this.roverPos.z - Math.sin(this.roverYaw) * 2.8;
      const gy = this.heightAt(exitX, exitZ);
      this.pos.set(exitX, gy + 2.35, exitZ);
      this.yaw = this.roverYaw;
      this.grounded = true;
      this.velY = 0;
      return false;
    }

    const dist = Math.hypot(this.pos.x - this.roverPos.x, this.pos.z - this.roverPos.z);
    if (dist > 14) {
      // Summon autonomous rover right beside the astronaut for smooth gameplay
      const sx = THREE.MathUtils.clamp(this.pos.x + 3.2, -168, 168);
      const sz = THREE.MathUtils.clamp(this.pos.z - 2.5, -168, 168);
      this.roverPos.set(sx, this.heightAt(sx, sz), sz);
      this.roverYaw = this.yaw;
      this.rover.group.position.copy(this.roverPos);
      this.rover.group.rotation.set(0, this.roverYaw + Math.PI, 0);
    }
    this.drivingRover = true;
    this.roverSpeed = 0;
    this.pos.set(this.roverPos.x, this.roverPos.y + 2.35, this.roverPos.z);
    this.yaw = this.roverYaw;
    return true;
  }

  public isDrivingRover(): boolean {
    return this.drivingRover;
  }

  public async applyCustomCharacter(
    buffer: ArrayBuffer,
    yawOffsetDeg = 0,
    scaleMultiplier = 1.0,
  ): Promise<DetectedAnimationClips> {
    const nextRig = await createCustomGlbCharacterRig(buffer, yawOffsetDeg, scaleMultiplier);
    if (this.customCharacter) {
      this.scene.remove(this.customCharacter.group);
      this.customCharacter.dispose();
    }
    this.customCharacter = nextRig;
    const baseY = this.drivingRover ? this.roverPos.y + 0.52 : this.pos.y - 2.35;
    this.customCharacter.group.position.set(this.pos.x, baseY, this.pos.z);
    this.customCharacter.group.rotation.set(
      0,
      (this.drivingRover ? this.roverYaw : this.yaw) + Math.PI,
      0,
    );
    this.customCharacter.group.visible = this.evaCameraMode === 'third-person';
    this.astronaut.group.visible = false;
    this.scene.add(this.customCharacter.group);
    return nextRig.detectedClips;
  }

  public updateCustomCharacterTransform(yawOffsetDeg: number, scaleMultiplier: number): void {
    this.customCharacter?.setTransformOverrides(yawOffsetDeg, scaleMultiplier);
  }

  public clearCustomCharacter(): void {
    if (this.customCharacter) {
      this.scene.remove(this.customCharacter.group);
      this.customCharacter.dispose();
      this.customCharacter = null;
    }
    this.astronaut.group.visible = this.evaCameraMode === 'third-person';
  }

  public triggerScan(): SurfaceScannableSummary | null {
    if (this.phase !== 'exploring') return null;
    this.scanTimer = 1.65;
    const nearby = this.findNearestScannable();
    if (nearby && nearby.inScanRange) {
      return nearby;
    }
    return null;
  }

  public getCollectableTarget(): SurfaceScannableSummary | null {
    if (this.phase !== 'exploring') return null;
    const nearby = this.findNearestScannable();
    if (nearby && nearby.canCollect) return nearby;
    return null;
  }

  private getActiveBiome(): SurfaceBiome {
    const shifted = Math.abs(this.currentAtmoDensity - this.defaultAtmoDensity) > 0.08;
    if (!shifted) return this.target.biome;
    if (this.currentAtmoDensity < 0.14) return 'icy';
    if (this.currentAtmoDensity < 0.42) return 'desert';
    if (this.currentAtmoDensity < 0.75) return 'terran';
    return 'volcanic';
  }

  private getSolarPhaseLabel(): string {
    const h = this.solarTimeHours;
    if (h >= 5.2 && h < 7.2) return 'Dawn';
    if (h >= 7.2 && h < 11.0) return 'Morning';
    if (h >= 11.0 && h < 13.5) return 'Midday';
    if (h >= 13.5 && h < 16.8) return 'Afternoon';
    if (h >= 16.8 && h < 18.8) return 'Dusk';
    if ((h >= 18.8 && h < 20.2) || (h >= 4.0 && h < 5.2)) return 'Twilight';
    return 'Night';
  }

  private applySolarCycle(dt: number): void {
    if (!this.dayCyclePaused && dt > 0) {
      // Smooth local solar day progression (~24 solar hours per ~80 seconds; slightly faster near inner worlds)
      const proximityRate = THREE.MathUtils.clamp(1.15 - Math.log10(this.sunDistanceAU) * 0.2, 0.7, 1.35);
      this.solarTimeHours = (this.solarTimeHours + dt * 0.28 * proximityRate) % 24;
    }

    // 06:00 = East sunrise (angle 0), 12:00 = High Noon (PI/2), 18:00 = West sunset (PI), 00:00 = Midnight (3PI/2)
    const angle = ((this.solarTimeHours - 6) / 24) * Math.PI * 2;
    const sinElev = Math.sin(angle);
    const cosAz = Math.cos(angle);
    // Slight northern declination so midday shadows still reveal terrain relief
    this.sunDirVec.set(cosAz * 0.92, sinElev, -0.39).normalize();

    this.dayFactor = THREE.MathUtils.smoothstep(sinElev, -0.10, 0.24);
    this.twilightFactor = Math.exp(-Math.pow((sinElev - 0.04) / 0.16, 2));

    // Move directional key light & keep shadow frustum centered around active lunar base / shuttle
    const targetPos = this.sunLight.target.position;
    this.sunLight.position.copy(targetPos).addScaledVector(this.sunDirVec, 180);
    const activeSunIntensity = Math.max(0.06, this.dayFactor * 2.95 * this.solarFlux);
    this.sunLight.intensity = activeSunIntensity;
    if (this.terrainShadowMat) {
      this.terrainShadowMat.opacity =
        this.dayFactor * THREE.MathUtils.lerp(0.62, 0.34, this.currentAtmoDensity);
    }

    this.workingColor.copy(this.baseLightColor);
    const duskBlend = this.twilightFactor * (0.35 + this.currentAtmoDensity * 0.65);
    this.workingColor.lerp(this.twilightLightColor, duskBlend);
    this.workingColor.lerp(this.nightLightColor, 1 - this.dayFactor);
    this.sunLight.color.copy(this.workingColor);

    // Ambient hemisphere light scales with both atmospheric density and local solar time
    this.hemiLight.intensity =
      (0.18 + this.currentAtmoDensity * 0.42) * THREE.MathUtils.lerp(0.28, 1.12, this.dayFactor);

    // Sync Terrain Shader, Sky Dome Shader & Sky Ring Shader
    if (this.terrainMat) {
      this.terrainMat.uniforms.uSunDir.value.copy(this.sunDirVec);
      this.terrainMat.uniforms.uSunColor.value.copy(this.workingColor);
      this.terrainMat.uniforms.uSolarFlux.value = this.solarFlux;
      this.terrainMat.uniforms.uDayFactor.value = this.dayFactor;
      this.terrainMat.uniforms.uTwilight.value = this.twilightFactor;
    }
    if (this.skyMat) {
      this.skyMat.uniforms.uSunDir.value.copy(this.sunDirVec);
      this.skyMat.uniforms.uDayFactor.value = this.dayFactor;
      this.skyMat.uniforms.uTwilight.value = this.twilightFactor;
      this.skyMat.uniforms.uSolarFlux.value = this.solarFlux;
    }
    if (this.skyRingMat) {
      this.skyRingMat.uniforms.uSunDir.value.copy(this.sunDirVec);
    }

    // Stars fade out during bright atmospheric day and emerge cleanly after sunset!
    if (this.starMat) {
      const dayAtmoMask = Math.max(0.03, 1.0 - this.currentAtmoDensity * 1.15);
      const nightStars = Math.max(0.18, 1.0 - this.currentAtmoDensity * 0.55);
      const starOpacity = THREE.MathUtils.lerp(nightStars, dayAtmoMask, this.dayFactor);
      this.starMat.opacity = starOpacity * 0.94;
    }

    // Update ground-projected Shuttle Dynamic Solar Shadow Overlay opposite the Sun
    if (this.shuttleShadowMesh && this.shuttleShadowMat && this.shuttleRig) {
      const shuttleHeight = Math.max(0.5, this.shuttleRig.group.position.y - this.shuttleGroundY);
      const elevSafe = Math.max(0.14, sinElev);
      const projLen = THREE.MathUtils.clamp((shuttleHeight * 1.45) / elevSafe, 1.2, 26);
      const offX = -this.sunDirVec.x * projLen * 0.52;
      const offZ = -this.sunDirVec.z * projLen * 0.52;
      this.shuttleShadowMesh.position.set(
        this.shuttleRig.group.position.x + offX,
        this.shuttleGroundY + 0.09,
        this.shuttleRig.group.position.z + offZ,
      );
      const az = Math.atan2(-this.sunDirVec.x, -this.sunDirVec.z);
      this.shuttleShadowMesh.rotation.set(-Math.PI / 2, 0, az);
      const stretch = THREE.MathUtils.clamp(1.0 / elevSafe, 1.0, 3.6);
      const altitudeFade = 1.0 - THREE.MathUtils.smoothstep(shuttleHeight, 10, 46);
      const scaleNorm = this.shuttleRig.group.scale.x / 1.35;
      this.shuttleShadowMesh.scale.set(1.15 * scaleNorm, 1.15 * scaleNorm * stretch, 1);
      // Crisp dark shadow on low-atmo worlds, softer diffused shadow on dense atmospheres; vanishes at night
      const shadowStrength =
        this.dayFactor *
        altitudeFade *
        THREE.MathUtils.lerp(0.76, 0.42, this.currentAtmoDensity);
      this.shuttleShadowMat.opacity = shadowStrength;
    }
  }

  private buildSkyAndStars(palette: SurfacePalette, sunPos: THREE.Vector3): void {
    // Procedural atmospheric sky dome
    const skyGeo = new THREE.SphereGeometry(980, 32, 20);
    this.skyMat = createAtmosphericSkyMaterial(
      this.currentAtmoDensity,
      palette.atmoHex,
      palette.fogHex,
      sunPos,
      this.sunDiscThreshold,
    );
    const skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(skyMesh);
    this.disposables.push(() => {
      skyGeo.dispose();
      this.skyMat.dispose();
    });

    // Crisp Starfield Dome — visibility attenuates naturally with atmospheric density & daylight
    const starVisibility = Math.max(0.04, 1.0 - this.currentAtmoDensity * 1.15);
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
    this.starMat = mat;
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

    // Real-time PCF directional shadow-catcher overlay matched exactly to the displaced terrain mesh
    this.terrainShadowMat = new THREE.ShadowMaterial({
      color: 0x02040a,
      opacity: 0.56,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const shadowCatcher = new THREE.Mesh(geo, this.terrainShadowMat);
    shadowCatcher.receiveShadow = true;
    shadowCatcher.renderOrder = 1;
    this.scene.add(shadowCatcher);

    this.disposables.push(() => {
      geo.dispose();
      this.terrainMat.dispose();
      this.terrainShadowMat?.dispose();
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
    inst.castShadow = true;
    inst.receiveShadow = true;
    const dummy = new THREE.Object3D();

    let placed = 0;
    for (let i = 0; i < count * 2 && placed < count; i++) {
      const ang = (i * 2.39996) % (Math.PI * 2);
      const rad = 16 + Math.sqrt((i + 1) / (count * 2)) * 165;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      if (Math.hypot(x, z + 10) < 13) continue;
      // Keep the entire Artemis Modular Lunar Base plateau clear of random boulders
      if (this.lunarBase && getLunarBasePlateauFactor(x, z, ARTEMIS_LUNAR_BASE_MARKERS) < 0.75) {
        continue;
      }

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
    const sx = this.lunarBase ? this.lunarBase.primaryPadWorldPos.x : -6.5;
    const sz = this.lunarBase ? this.lunarBase.primaryPadWorldPos.z : -17;
    const sy = this.lunarBase ? this.lunarBase.primaryPadWorldPos.y : this.heightAt(sx, sz);
    this.shuttleGroundY = sy;
    this.surfaceAtmoHex = this.target.atmosphereColor || dustHex;

    this.shuttleRig = createSpaceShuttle();
    this.shuttleRig.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
    // Seat shuttle pad height exactly so deployed landing gear skids rest flush on hex pad / terrain
    const gearFootClearance = this.shuttleRig.deployedGearBottomY * this.shuttleLandedScale;
    this.shuttlePadPos.set(sx, sy + gearFootClearance, sz);

    this.shuttleRig.group.position.set(sx, sy + 68, sz);
    this.shuttleRig.group.rotation.y = this.lunarBase ? 0.35 : 0.58;
    this.shuttleRig.group.scale.setScalar(this.shuttleHighAltScale);
    this.shuttleRig.updateEffects(0, 0.85, 0.25);
    this.scene.add(this.shuttleRig.group);

    // Dynamic Solar Shadow Overlay projected on the terrain beneath the landed Shuttle
    const shadowTex = createShadowBlobTexture();
    const shadowGeo = new THREE.PlaneGeometry(11.5, 16.5);
    this.shuttleShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.shuttleShadowMesh = new THREE.Mesh(shadowGeo, this.shuttleShadowMat);
    this.shuttleShadowMesh.rotation.x = -Math.PI / 2;
    this.shuttleShadowMesh.position.set(sx, sy + 0.09, sz);
    this.scene.add(this.shuttleShadowMesh);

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

    // 3D Additive GLSL Re-Entry Plasma Shock Bow Envelope around shuttle heat shield & nose
    const plasmaGeo = new THREE.SphereGeometry(2.35, 28, 20);
    this.entryPlasmaMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vPos;
        void main() {
          vNormal = normalize(normal);
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        varying vec3 vNormal;
        varying vec3 vPos;
        void main() {
          if (uIntensity <= 0.01) discard;
          // Concentrate shock compression on leading nose & ventral heat-shield belly
          float noseBias = smoothstep(-0.35, 1.4, -vPos.z * 0.65 - vPos.y * 0.55);
          float streak = 0.62 + 0.38 * sin(vPos.z * 7.5 - uTime * 22.0 + vPos.x * 4.0)
                              * cos(vPos.y * 6.0 - uTime * 15.0);
          float rim = pow(clamp(1.0 - abs(vNormal.z * 0.35 + vNormal.y * 0.25), 0.0, 1.0), 1.45);
          float mask = clamp((noseBias * 0.85 + rim * 0.45) * streak, 0.0, 1.0);
          vec3 coreCol = vec3(1.0, 0.94, 0.72);
          vec3 midCol = vec3(1.0, 0.46, 0.12);
          vec3 fringeCol = vec3(0.75, 0.22, 0.58);
          vec3 col = mix(fringeCol, midCol, smoothstep(0.12, 0.58, mask));
          col = mix(col, coreCol, smoothstep(0.62, 0.95, mask));
          float alpha = mask * uIntensity * 0.72;
          gl_FragColor = vec4(col * (1.2 + uIntensity * 0.6), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.entryPlasmaMesh = new THREE.Mesh(plasmaGeo, this.entryPlasmaMat);
    this.entryPlasmaMesh.scale.set(1.16, 0.76, 1.85);
    this.entryPlasmaMesh.position.set(0, -0.22, -0.52);
    this.entryPlasmaMesh.visible = false;
    this.shuttleRig.group.add(this.entryPlasmaMesh);

    const padLight = new THREE.PointLight(0x9be8ff, 3.2, 34, 1.4);
    padLight.position.copy(padLightPos);
    this.scene.add(padLight);
    this.disposables.push(() => {
      this.shuttleRig.dispose();
      plasmaGeo.dispose();
      this.entryPlasmaMat?.dispose();
      shadowGeo.dispose();
      shadowTex.dispose();
      this.shuttleShadowMat?.dispose();
      dustGeo.dispose();
      this.dustRingMat?.dispose();
    });

    // On Earth's Moon, include an Apollo-inspired Gold Foil Lunar Descent Stage & Flag Monument beside the base
    if (this.target.id === 'moon') {
      const mx = -14.5;
      const mz = -12.5;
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

      lander.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
      });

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
        const rGeo = new THREE.RingGeometry(innerR, outerR, 160, 4);
        rGeo.rotateX(-Math.PI / 2);
        const rTex = createRingTexture(hostPlanet.rings.style, maxAniso);
        this.skyRingMat = createSkyRingShaderMaterial(
          rTex,
          skyGroup.position,
          pRadius,
          innerR,
          outerR,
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

    // Rotate site order so the player's chosen landing pin starts closest to the shuttle pad
    const pinCount = this.target.pins.length;
    const startIdx =
      this.target.initialSiteIndex !== undefined && pinCount > 0
        ? ((this.target.initialSiteIndex % pinCount) + pinCount) % pinCount
        : 0;

    this.target.pins.forEach((pin, idx) => {
      const slotIdx = (idx - startIdx + pinCount) % Math.max(1, pinCount);
      const [bx, bz] = siteCoords[slotIdx % siteCoords.length];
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

      const cat: DiscoveryCategory =
        this.target.biome === 'icy'
          ? 'Water & Ice'
          : this.target.biome === 'volcanic'
            ? 'Geological'
            : pin.title.toLowerCase().includes('apollo') || pin.title.toLowerCase().includes('huygens')
              ? 'Historical Mission'
              : 'Geological';
      this.scannables.push({
        id: `${this.target.id}-pin-${pin.id}`,
        title: pin.title,
        category: cat,
        classification: `${pin.region} · ${pin.metric}`,
        summary: pin.desc,
        sampleName: `${this.target.name} ${pin.title.split(' ')[0]} Core`,
        sampleComposition:
          this.target.biome === 'icy'
            ? 'Crystalline H₂O ice · Hydrated MgSO₄ salts'
            : this.target.biome === 'volcanic'
              ? 'High-sulfur basalt · Silicate glass'
              : this.target.biome === 'desert'
                ? 'Hematite-rich iron oxide · Phyllosilicate clay'
                : 'Anorthositic breccia · Titanium basalt',
        sampleMassKg: Number((1.4 + (idx % 3) * 0.65).toFixed(1)),
        analysisReport: `Spectrometer confirms ${pin.title} preserves primary strata from ${this.target.name}'s ${pin.region}, validating ${pin.metric}.`,
        pos: new THREE.Vector3(bx, by + 1.2, bz),
        ring,
      });
    });
  }

  private buildAstronautAndRover(): void {
    const armoredMode = this.envProfile.landingEligibility === 'robotic-probe';
    this.astronaut = createAstronautModel(armoredMode);
    this.scene.add(this.astronaut.group);

    this.rover = createPlanetaryRover();
    this.rover.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
    const ry = this.surfaceElevationAt(this.roverPos.x, this.roverPos.z);
    this.roverPos.y = ry;
    this.rover.group.position.copy(this.roverPos);
    this.rover.group.rotation.y = this.roverYaw + Math.PI;
    this.scene.add(this.rover.group);
  }

  private buildScannableOutcrops(): void {
    const biome = this.target.biome;
    const specs: Array<{
      slug: string;
      x: number;
      z: number;
      title: string;
      category: DiscoveryCategory;
      classification: string;
      summary: string;
      sampleName: string;
      composition: string;
      massKg: number;
      report: string;
      color: number;
    }> =
      biome === 'icy'
        ? [
            {
              slug: 'cryo-vein',
              x: -14,
              z: -6,
              title: 'Brine-Infused Ice Vein',
              category: 'Water & Ice',
              classification: 'Cryotectonic Fracture Deposit',
              summary: 'Refrozen subsurface brine pushed upward through tidal flexing cracks, rich in dissolved salts.',
              sampleName: 'Salty Cryo-Brine Core',
              composition: '88% H₂O Ice · 9% NaCl/MgSO₄ · 3% Organics',
              massKg: 1.8,
              report: 'Isotopic oxygen ratios match an active liquid ocean beneath the ice crust.',
              color: 0x38bdf8,
            },
            {
              slug: 'frost-spire',
              x: 22,
              z: -8,
              title: 'Sublimated Frost Spire',
              category: 'Habitability',
              classification: 'Cryo-Plume Condensation Pillar',
              summary: 'Towering blade of crystalline water-ice and silica nanoparticles condensed from subsurface vents.',
              sampleName: 'Silica Frost Crystal',
              composition: '94% H₂O Ice · 6% Hydrothermal SiO₂',
              massKg: 1.2,
              report: 'Nanoscale silica grains indicate alkaline hydrothermal vent activity on the deep seafloor.',
              color: 0x7dd3fc,
            },
          ]
        : biome === 'volcanic'
          ? [
              {
                slug: 'sulfur-vent',
                x: -14,
                z: -6,
                title: 'Fumarolic Sulfur Mound',
                category: 'Mineral',
                classification: 'Active Volcanic Sublimate',
                summary: 'Bright sulfur and basalt crust deposited along a superheated magmatic fissure.',
                sampleName: 'Crystalline Sulfur Nodule',
                composition: '62% Elemental Sulfur · 38% Basaltic Glass',
                massKg: 2.3,
                report: 'Trace metallic sulfides point to deep tidal-heating magma reservoirs.',
                color: 0xf59e0b,
              },
              {
                slug: 'obsidian-ridge',
                x: 20,
                z: -10,
                title: 'Quenched Basalt Glass Outcrop',
                category: 'Geological',
                classification: 'Rapidly Cooled Magma Flow',
                summary: 'Vitreous dark silicate outcrop preserving trapped volatile bubbles from recent eruptions.',
                sampleName: 'Volcanic Obsidian Shard',
                composition: '51% SiO₂ · 22% FeO · 14% MgO · SO₂ inclusions',
                massKg: 2.6,
                report: 'Micro-inclusions preserve primitive mantle gas chemistry.',
                color: 0xf97316,
              },
            ]
          : biome === 'desert'
            ? [
                {
                  slug: 'clay-delta',
                  x: -14,
                  z: -6,
                  title: 'Layered Paleolake Claystone',
                  category: 'Habitability',
                  classification: 'Fluvial-Lacustrine Sedimentary Bed',
                  summary: 'Fine iron-oxide mudstone beds deposited by ancient standing water billions of years ago.',
                  sampleName: 'Smectite Clay Core',
                  composition: '44% Phyllosilicate Clay · 31% Hematite · 25% Carbonates',
                  massKg: 1.9,
                  report: 'Hydrated clay minerals formed in neutral-pH liquid water suitable for ancient microbial chemistry.',
                  color: 0xea580c,
                },
                {
                  slug: 'hematite-nodules',
                  x: 20,
                  z: -9,
                  title: 'Hematite Concretion Field',
                  category: 'Mineral',
                  classification: 'Groundwater Mineral Precipitate',
                  summary: 'Metallic spherules weathered out of ancient sandstone, signaling prolonged subsurface groundwater.',
                  sampleName: 'Iron-Oxide Spherules',
                  composition: '78% Fe₂O₃ Hematite · 22% Basaltic Sand',
                  massKg: 1.5,
                  report: 'Concentric iron-oxide banding confirms long-lived mineral-rich aquifers.',
                  color: 0xfb923c,
                },
              ]
            : [
                {
                  slug: 'regolith-breccia',
                  x: -14,
                  z: -6,
                  title: 'Impact-Melt Breccia Outcrop',
                  category: 'Geological',
                  classification: 'Highland Anorthosite Ejecta',
                  summary: 'Shock-fused crustal rock excavated from deep beneath an ancient asteroid impact basin.',
                  sampleName: 'Highland Breccia Specimen',
                  composition: '58% Plagioclase · 29% Pyroxene · 13% Ilmenite',
                  massKg: 2.1,
                  report: 'Radiometric lead-uranium decay dates the impact melt to 3.92 billion years ago.',
                  color: 0x38bdf8,
                },
                {
                  slug: 'ilmenite-vein',
                  x: 21,
                  z: -8,
                  title: 'Titanium-Rich Basalt Ridge',
                  category: 'Mineral',
                  classification: 'In-Situ Resource Deposit (ISRU)',
                  summary: 'Dark mare lava outcrop rich in ilmenite ore capable of yielding breathable oxygen and propellant.',
                  sampleName: 'Ilmenite Ore Core',
                  composition: '48% Basalt · 36% FeTiO₃ Ilmenite · 16% Olivine',
                  massKg: 2.4,
                  report: 'High oxygen-extraction yield makes this site ideal for a permanent crewed outpost.',
                  color: 0x22d3ee,
                },
              ];

    const crystalGeo = new THREE.DodecahedronGeometry(0.92, 0);
    const ringGeo = new THREE.TorusGeometry(1.5, 0.055, 8, 28);
    this.disposables.push(() => {
      crystalGeo.dispose();
      ringGeo.dispose();
    });

    for (const sp of specs) {
      const y = this.heightAt(sp.x, sp.z);
      const rockMat = new THREE.MeshStandardMaterial({
        color: sp.color,
        roughness: 0.36,
        metalness: 0.32,
        emissive: sp.color,
        emissiveIntensity: 0.28,
      });
      const ringMat = new THREE.MeshBasicMaterial({
        color: sp.color,
        transparent: true,
        opacity: 0.72,
      });
      const cluster = new THREE.Group();
      cluster.position.set(sp.x, y, sp.z);

      const mainStone = new THREE.Mesh(crystalGeo, rockMat);
      mainStone.position.y = 0.65;
      mainStone.scale.set(1.1, 1.35, 0.95);
      const sideStone = new THREE.Mesh(crystalGeo, rockMat);
      sideStone.position.set(0.85, 0.38, 0.45);
      sideStone.scale.set(0.6, 0.75, 0.6);
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.16;

      cluster.add(mainStone, sideStone, ring);
      this.scene.add(cluster);
      this.disposables.push(() => {
        rockMat.dispose();
        ringMat.dispose();
      });

      this.scannables.push({
        id: `${this.target.id}-${sp.slug}`,
        title: sp.title,
        category: sp.category,
        classification: sp.classification,
        summary: sp.summary,
        sampleName: sp.sampleName,
        sampleComposition: sp.composition,
        sampleMassKg: sp.massKg,
        analysisReport: sp.report,
        pos: new THREE.Vector3(sp.x, y + 0.7, sp.z),
        ring,
      });
    }

    // Add interactive scannable telemetry hub right at the Artemis Modular Lunar Base airlock
    if (this.target.id === 'moon' && this.lunarBase) {
      this.scannables.push({
        id: 'moon-artemis-station-alpha',
        title: 'Artemis Lunar Base Alpha',
        category: 'Habitability',
        classification: 'Modular Crewed Lunar Surface Base',
        summary:
          'Modular lunar colony with dual pressurized geodesic habitat domes, science & ISRU wings, Sun-tracking photovoltaic solar arrays, deep-space comms tower, and illuminated hexagonal landing pads.',
        sampleName: 'Lunar Base Habitat & Ice-Core Log',
        sampleComposition: 'Closed-Loop O₂ Telemetry · Polar H₂O Ice Extraction Data',
        sampleMassKg: 0.4,
        analysisReport:
          'All pressurized domes and solar array banks nominal; primary hex landing pad beacon locked for autonomous & guided shuttle approaches.',
        pos: this.lunarBase.airlockWorldPos.clone(),
      });
    }
  }

  private findNearestScannable(): SurfaceScannableSummary | null {
    let best: (typeof this.scannables)[number] | null = null;
    let bestDistUnits = Infinity;
    for (const s of this.scannables) {
      const d = Math.hypot(s.pos.x - this.pos.x, s.pos.z - this.pos.z);
      if (d < bestDistUnits) {
        bestDistUnits = d;
        best = s;
      }
    }
    if (!best) return null;
    const distanceMeters = Math.round(bestDistUnits * 4);
    const inScanRange = distanceMeters <= this.scanRangeMeters * 2.2;
    const canCollect = distanceMeters <= Math.max(36, this.scanRangeMeters * 1.6);
    return {
      id: best.id,
      title: best.title,
      category: best.category,
      classification: best.classification,
      summary: best.summary,
      sampleName: best.sampleName,
      sampleComposition: best.sampleComposition,
      sampleMassKg: best.sampleMassKg,
      analysisReport: best.analysisReport,
      distanceMeters,
      inScanRange,
      canCollect,
    };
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
    const wasDescending = this.phase === 'descending';
    this.phase = 'exploring';
    this.phaseTimer = this.descentDuration;
    this.descentAltitudeKm = 0;
    this.descentVelocityMps = 0;
    this.padOffsetXMeters = 0;
    this.padOffsetZMeters = 0;
    this.entryAtmoDragPct = 0;
    this.entryPlasmaIntensity = 0;
    this.entryGLoad = this.envProfile.gravityG;
    this.descentRetroThrust = 0.04;
    this.touchdownHudTimer = this.lunarBase ? 3.2 : 0;
    if (wasDescending && this.lunarBase) {
      this.pendingLunarPadTouchdown = true;
    }
    const gearFootClearance = this.shuttleRig.deployedGearBottomY * this.currentShuttleScale;
    this.shuttlePadPos.y = this.shuttleGroundY + gearFootClearance;
    this.shuttleRig.group.position.copy(this.shuttlePadPos);
    this.shuttleRig.group.rotation.set(0, this.lunarBase ? 0.35 : 0.58, 0);
    this.shuttleRig.group.scale.setScalar(this.currentShuttleScale);
    this.shuttleRig.updateEffects(0, 0.05, 0);
    this.updateShuttleSurfaceLod(1.0, 0.0);
    if (this.dustRingMat) this.dustRingMat.opacity = 0;
    if (this.entryPlasmaMesh) this.entryPlasmaMesh.visible = false;
    if (this.entryPlasmaMat) this.entryPlasmaMat.uniforms.uIntensity.value = 0;
  }

  private updateShuttleSurfaceLod(landingGearDeploy: number, thermalGlow: number): void {
    const curScale = Math.max(0.25, this.shuttleRig.group.scale.x);
    const camDist = this.camera.position.distanceTo(this.shuttleRig.group.position);
    const altitude = Math.max(0, this.shuttleRig.group.position.y - this.shuttlePadPos.y);
    const horizonProx = 1 - THREE.MathUtils.smoothstep(altitude, 2, 115);

    this.shuttleRig.updateProximityLod({
      normalizedCamDist: camDist / curScale,
      horizonProximity: THREE.MathUtils.clamp(0.45 + horizonProx * 0.55, 0, 1),
      atmosphereColor: this.surfaceAtmoHex,
      atmosphereDensity: this.currentAtmoDensity,
      thermalGlow,
      landingGearDeploy,
      worldScale: curScale,
    });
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

  private updateDescentCamera(tRaw: number, elapsed: number): void {
    const t = THREE.MathUtils.clamp(tRaw, 0, 1);
    const isMoonBase = Boolean(this.lunarBase);
    const gravityG = Math.max(0.06, this.envProfile.gravityG);
    const gravNorm = THREE.MathUtils.clamp(gravityG, 0.12, 1.35);
    const atmo = this.currentAtmoDensity;
    const ambientTempC = THREE.MathUtils.lerp(
      this.envProfile.nightTempC,
      this.envProfile.dayTempC,
      this.dayFactor,
    );

    // 4-phase realistic planetary entry profile:
    // 0.00-0.24: De-orbit & gravity well capture (craft accelerates & pitches nose-down under gravity)
    // 0.24-0.60: Atmospheric peak drag / plasma heating OR deep gravity free-fall & retro prep
    // 0.60-0.81: High-thrust retro-braking burn, attitude flare & gear deployment
    // 0.81-1.00: Terminal gravity-balanced hover, safe-landing corridor & damped touchdown settle
    const plasmaBell =
      THREE.MathUtils.smoothstep(t, 0.16, 0.36) *
      (1 - THREE.MathUtils.smoothstep(t, 0.48, 0.68));
    const atmoDragFactor = atmo > 0.04 ? plasmaBell * Math.min(1.0, atmo * 1.18) : 0;
    const retroBurnBell =
      THREE.MathUtils.smoothstep(t, 0.54, 0.67) *
      (1 - THREE.MathUtils.smoothstep(t, 0.80, 0.94));
    const terminalFlare = THREE.MathUtils.smoothstep(t, 0.78, 0.98);

    // Stage readout
    if (t < 0.24) {
      this.entryStageLabel = 'DE-ORBIT · GRAVITY CAPTURE';
    } else if (t < 0.60) {
      this.entryStageLabel =
        atmo > 0.06 ? 'ATMOSPHERIC ENTRY · PEAK DRAG' : 'GRAVITY WELL · POWERED DESCENT';
    } else if (t < 0.81) {
      this.entryStageLabel = 'RETRO-BRAKING BURN & FLARE';
    } else {
      this.entryStageLabel = 'TERMINAL HOVER · SOFT TOUCHDOWN';
    }

    // Physical altitude curve: higher-gravity worlds accelerate downward earlier before retro-flare arrests drop
    const altExponent = 2.05 + gravNorm * 0.42;
    const altRemain = Math.pow(1 - t, altExponent);
    if (isMoonBase) {
      // Guided approach starting inside the 5 km Artemis Lunar Base landing corridor
      const altMeters = Math.max(0, 4920 * Math.pow(1 - t, 2.22));
      this.descentAltitudeKm = altMeters / 1000;
      // Realistic vertical velocity curve: high gravity-assisted speed -> retro-braking caution ->
      // extended safe 'nominal' landing window (final ~3 seconds) -> 0 m/s soft touchdown
      if (t < 0.54) {
        const gravAccel = THREE.MathUtils.smoothstep(t, 0, 0.28);
        this.descentVelocityMps = (36 + gravAccel * 34) * (1 - t * 0.28);
      } else if (t < 0.76) {
        const k = (t - 0.54) / 0.22;
        const startRate = 58.6;
        const targetNominal = 7.4;
        this.descentVelocityMps = THREE.MathUtils.lerp(startRate, targetNominal, k * k * (3 - 2 * k));
      } else {
        const k = (t - 0.76) / 0.24;
        this.descentVelocityMps = Math.max(0, 7.4 * Math.pow(1 - k, 1.35));
      }
    } else {
      const entryStartKm = 46 + atmo * 36 + gravNorm * 8;
      this.descentAltitudeKm = Math.max(0, entryStartKm * altRemain);
      const peakSpeed = 115 + gravNorm * 145 + atmo * 125;
      if (t < 0.52) {
        const accel = 0.42 + 0.58 * THREE.MathUtils.smoothstep(t, 0, 0.34);
        const dragSlow = 1 - atmoDragFactor * 0.38;
        this.descentVelocityMps = peakSpeed * accel * dragSlow;
      } else if (t < 0.80) {
        const k = (t - 0.52) / 0.28;
        const startRate = peakSpeed * (1 - atmoDragFactor * 0.35);
        this.descentVelocityMps = THREE.MathUtils.lerp(startRate, 11.5, 1 - Math.pow(1 - k, 2.4));
      } else {
        const k = (t - 0.80) / 0.20;
        this.descentVelocityMps = Math.max(0, 11.5 * Math.pow(1 - k, 1.45));
      }
    }

    // Dynamic G-load felt by crew (baseline planetary gravity + atmospheric deceleration + retro-braking burn)
    const dragG = atmoDragFactor * (1.45 + gravNorm * 2.15);
    const retroG = retroBurnBell * (0.65 + gravNorm * 1.45);
    const hoverG = terminalFlare * gravityG * 0.22;
    this.entryGLoad = Number(
      Math.max(0.08, gravityG * (0.45 + t * 0.55) + dragG + retroG + hoverG).toFixed(2),
    );

    // Aerodynamic drag % & thermal shock heating on spacecraft hull
    this.entryAtmoDragPct = Math.round(THREE.MathUtils.clamp(atmoDragFactor * 100, 0, 100));
    this.entryPlasmaIntensity = THREE.MathUtils.clamp(atmoDragFactor * 1.15, 0, 1);
    const heatingDeltaC =
      atmo > 0.04
        ? this.entryPlasmaIntensity * (580 + atmo * 1120 + gravNorm * 240)
        : retroBurnBell * 95;
    this.entryHullTempC = Math.round(ambientTempC + heatingDeltaC);

    // Retro-thruster power drives both 3D engine plumes & WebAudio rumble
    this.descentRetroThrust = THREE.MathUtils.clamp(
      0.16 +
        retroBurnBell * (0.68 + gravNorm * 0.16) +
        terminalFlare * (0.22 + gravNorm * 0.28) * (1 - THREE.MathUtils.smoothstep(t, 0.96, 1.0)),
      0.08,
      1.0,
    );

    // Visual 3D altitude trajectory starting high in upper sky (+155u) with gravity-weighted drop & soft flare
    const skyStartOffset = isMoonBase ? 132 : 158;
    const heightEase = 1 - Math.pow(1 - t, 2.55);
    let shuttleY = THREE.MathUtils.lerp(this.shuttlePadPos.y + skyStartOffset, this.shuttlePadPos.y, heightEase);

    // Subtle damped landing-gear suspension compression settle right at touchdown scaled by planet gravity
    if (t > 0.945) {
      const bounceT = (t - 0.945) / 0.055;
      const settleDepth = Math.min(0.42, 0.12 + gravityG * 0.26);
      shuttleY -= Math.sin(bounceT * Math.PI) * settleDepth * (1 - bounceT * 0.4);
    }

    // Lateral alignment glide onto landing pad bullseye (curved S-approach centering smoothly before touchdown)
    const alignRemain = Math.pow(1 - t, 2.25);
    const lateralX =
      (isMoonBase ? -22 : -26) * alignRemain +
      Math.sin(t * Math.PI * 1.65) * (isMoonBase ? 2.6 : 4.2) * alignRemain;
    const lateralZ = (isMoonBase ? 15 : 18) * alignRemain;
    const shuttleX = this.shuttlePadPos.x + lateralX;
    const shuttleZ = this.shuttlePadPos.z + lateralZ;

    this.padOffsetXMeters = lateralX * 4.2;
    this.padOffsetZMeters = lateralZ * 4.2;

    // Aerodynamic buffeting & gravity pull attitude dynamics on spacecraft
    const buffetAmp =
      atmoDragFactor * (0.048 + gravNorm * 0.025) +
      retroBurnBell * 0.014 * (0.4 + gravNorm * 0.6);
    const buffetRoll =
      (Math.sin(elapsed * 23.5) * 0.65 + Math.cos(elapsed * 37.0) * 0.35) * buffetAmp;
    const buffetPitch =
      (Math.cos(elapsed * 19.2) * 0.6 + Math.sin(elapsed * 31.4) * 0.4) * buffetAmp * 0.8;

    // Gravity pulls nose downward early; retro-braking pitches nose up to bleed sink velocity; levels for touchdown
    const gravityNoseDip =
      -THREE.MathUtils.smoothstep(t, 0.02, 0.26) *
      (1 - THREE.MathUtils.smoothstep(t, 0.48, 0.66)) *
      (0.14 + gravNorm * 0.22);
    const retroFlarePitch = retroBurnBell * (0.20 + gravNorm * 0.14);
    const pitchAngle = gravityNoseDip + retroFlarePitch + buffetPitch;
    const rollAngle = -(1 - heightEase) * 0.14 + buffetRoll;

    this.shuttleRig.group.position.set(shuttleX, shuttleY, shuttleZ);
    this.shuttleRig.group.rotation.set(pitchAngle, isMoonBase ? 0.35 : 0.58, rollAngle);

    // Update 3D Re-Entry Plasma Shock Bow Mesh
    if (this.entryPlasmaMesh && this.entryPlasmaMat) {
      this.entryPlasmaMesh.visible = this.entryPlasmaIntensity > 0.02;
      this.entryPlasmaMat.uniforms.uTime.value = elapsed;
      this.entryPlasmaMat.uniforms.uIntensity.value = this.entryPlasmaIntensity;
    }

    const gearDeploy = THREE.MathUtils.smoothstep(t, 0.58, 0.84);
    const entryHeatGlow = Math.max(
      this.entryPlasmaIntensity * 1.1,
      (1 - THREE.MathUtils.smoothstep(t, 0.12, 0.66)) * atmo * 0.85,
    );

    if (this.dustRing && this.dustRingMat) {
      const dustWindow =
        THREE.MathUtils.smoothstep(t, 0.72, 0.94) *
        (1 - THREE.MathUtils.smoothstep(t, 0.95, 1.0));
      this.dustRingMat.opacity = dustWindow * (0.38 + Math.min(0.28, gravNorm * 0.22));
      const scale = 0.55 + THREE.MathUtils.smoothstep(t, 0.70, 1.0) * 2.15;
      this.dustRing.scale.setScalar(scale);
    }

    // Dynamic tracking chase camera that pulls smoothly from high atmospheric entry vantage to EVA landing spot,
    // with real physical aerodynamic & retro-burn buffeting tremor
    const camEase = 1 - Math.pow(1 - t, 2.35);
    const groundY = this.surfaceElevationAt(this.pos.x, this.pos.z) + 2.35;
    const camShakeAmp =
      atmoDragFactor * (0.48 + gravNorm * 0.28) +
      retroBurnBell * (0.16 + gravNorm * 0.14);
    const shakeX = (Math.sin(elapsed * 29.0) + Math.cos(elapsed * 43.0) * 0.5) * camShakeAmp;
    const shakeY = (Math.cos(elapsed * 24.5) + Math.sin(elapsed * 39.5) * 0.5) * camShakeAmp * 0.85;
    const shakeZ = Math.sin(elapsed * 18.7) * camShakeAmp * 0.55;

    _camPos.set(
      THREE.MathUtils.lerp(shuttleX + 26, this.pos.x, camEase) + shakeX,
      THREE.MathUtils.lerp(shuttleY - 7, groundY, camEase) + shakeY,
      THREE.MathUtils.lerp(shuttleZ + 32, this.pos.z, camEase) + shakeZ,
    );
    _camPos.y = Math.max(this.surfaceElevationAt(_camPos.x, _camPos.z) + 1.8, _camPos.y);

    const lookTransition = THREE.MathUtils.smoothstep(t, 0.78, 1.0);
    _camLook.set(
      THREE.MathUtils.lerp(shuttleX, this.pos.x + Math.sin(this.yaw) * 20, lookTransition),
      THREE.MathUtils.lerp(shuttleY + 1.2, groundY + Math.sin(this.pitch) * 20, lookTransition),
      THREE.MathUtils.lerp(shuttleZ, this.pos.z + Math.cos(this.yaw) * 20, lookTransition),
    );
    this.camera.position.copy(_camPos);
    this.camera.lookAt(_camLook);
    this.updateShuttleSurfaceLod(gearDeploy, entryHeatGlow);
  }

  private buildWeatherSystem(): void {
    const count = this.weatherCount;
    const positions = new Float32Array(count * 3);
    // Per-particle seed: [offsetX, offsetY, offsetZ, speedJitter]
    this.weatherSeeds = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const ox = (Math.random() - 0.5) * 92;
      const oy = Math.random() * 24;
      const oz = (Math.random() - 0.5) * 92;
      const jitter = 0.65 + Math.random() * 0.7;
      this.weatherSeeds[i * 4] = ox;
      this.weatherSeeds[i * 4 + 1] = oy;
      this.weatherSeeds[i * 4 + 2] = oz;
      this.weatherSeeds[i * 4 + 3] = jitter;
      positions[i * 3] = ox;
      positions[i * 3 + 1] = oy;
      positions[i * 3 + 2] = oz;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const tex = createWeatherParticleTexture();
    this.weatherMat = new THREE.PointsMaterial({
      size: 0.45,
      map: tex,
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.weatherPoints = new THREE.Points(geo, this.weatherMat);
    this.weatherPoints.frustumCulled = false;
    this.scene.add(this.weatherPoints);
    this.disposables.push(() => {
      geo.dispose();
      tex.dispose();
      this.weatherMat?.dispose();
    });
  }

  private updateWeather(dt: number, elapsed: number): void {
    if (!this.weatherPoints || !this.weatherMat) return;
    const biome = this.getActiveBiome();
    const atmo = this.currentAtmoDensity;

    // Determine biome-appropriate weather species & intensity scaled by active atmospheric density.
    // Cryogenic icy worlds like Europa & Enceladus still show subtle glittering surface diamond-dust frost
    // even at thin exosphere density, ramping sharply into a full blizzard as atmospheric density rises.
    let kind: WeatherKind = 'clear';
    let label = 'Clear Vacuum';
    let intensity = 0;
    let vx = 0;
    let vy = 0;
    let vz = 0;
    let size = 0.42;
    let r = 0.9;
    let g = 0.92;
    let b = 0.96;
    let additive = false;

    if (biome === 'desert') {
      kind = 'dust-storm';
      intensity = THREE.MathUtils.clamp(atmo * 1.15, 0, 1);
      label = intensity > 0.62 ? 'Severe Dust Storm' : intensity > 0.2 ? 'Aeolian Dust Squall' : 'Light Dust Drift';
      vx = 5.5 + intensity * 19.0;
      vy = -0.35 + Math.sin(elapsed * 1.4) * 0.45;
      vz = 2.4 + intensity * 8.5;
      size = 0.55 + intensity * 0.72;
      r = 0.88;
      g = 0.54;
      b = 0.30;
    } else if (biome === 'icy') {
      kind = 'ice-crystals';
      const cryoBaseline =
        this.target.id === 'europa' || this.target.id === 'enceladus' || this.target.id === 'triton'
          ? 0.22
          : 0.08;
      intensity = THREE.MathUtils.clamp(Math.max(cryoBaseline, atmo * 1.1), 0, 1);
      label = intensity > 0.65 ? 'Cryo Ice Blizzard' : intensity > 0.3 ? 'Ice Crystal Flurry' : 'Ice Crystal Drift';
      vx = 1.6 + intensity * 11.0;
      vy = -(1.1 + intensity * 2.8);
      vz = 0.9 + intensity * 5.2;
      size = 0.36 + intensity * 0.36;
      r = 0.78;
      g = 0.93;
      b = 1.0;
      additive = true;
    } else if (biome === 'volcanic') {
      kind = 'volcanic-ash';
      const ashBaseline = this.target.id === 'io' ? 0.26 : 0.0;
      intensity = THREE.MathUtils.clamp(Math.max(ashBaseline, atmo * 1.08), 0, 1);
      label = intensity > 0.65 ? 'Sulfuric Ember Storm' : 'Volcanic Ash & Embers';
      vx = 3.2 + intensity * 12.0;
      vy = 0.8 + intensity * 2.4; // Hot embers drift upward in thermal drafts
      vz = 1.8 + intensity * 6.5;
      size = 0.44 + intensity * 0.42;
      r = 1.0;
      g = 0.56;
      b = 0.18;
      additive = true;
    } else if (biome === 'terran') {
      kind = 'mist-squall';
      intensity = THREE.MathUtils.clamp(atmo * 1.05, 0, 1);
      label = intensity > 0.72 ? 'Heavy Rain Squall' : intensity > 0.35 ? 'Atmospheric Mist' : 'Light Breeze';
      vx = 2.2 + intensity * 9.5;
      vy = -(3.4 + intensity * 8.5);
      vz = 1.1 + intensity * 4.5;
      size = 0.34 + intensity * 0.26;
      r = 0.76;
      g = 0.88;
      b = 0.98;
    } else {
      // Barren vacuum world (Mercury, Moon): zero weather at 0% density, ramps into regolith dust if slider raised
      if (atmo > 0.04) {
        kind = 'dust-storm';
        intensity = THREE.MathUtils.clamp((atmo - 0.04) * 1.1, 0, 1);
        label = intensity > 0.5 ? 'Regolith Windstorm' : 'Dust Motes';
        vx = 3.0 + intensity * 14.0;
        vy = -0.4;
        vz = 1.5 + intensity * 6.0;
        size = 0.48 + intensity * 0.45;
        r = 0.74;
        g = 0.71;
        b = 0.68;
      }
    }

    this.activeWeatherKind = kind;
    this.activeWeatherLabel = label;
    this.activeWeatherIntensity = intensity;

    const activeCount = intensity <= 0.01 ? 0 : Math.min(this.weatherCount, Math.floor(140 + intensity * (this.weatherCount - 140)));
    const geo = this.weatherPoints.geometry;
    geo.setDrawRange(0, activeCount);
    this.weatherPoints.visible = activeCount > 0;
    if (activeCount === 0) return;

    // Modulate weather brightness with local solar time (glowing embers stay bright at night!)
    const lightMul = kind === 'volcanic-ash' ? 1.0 : THREE.MathUtils.lerp(0.32, 1.05, this.dayFactor);
    this.weatherMat.color.setRGB(r * lightMul, g * lightMul, b * lightMul);
    this.weatherMat.size = size;
    this.weatherMat.opacity = THREE.MathUtils.clamp(0.16 + intensity * 0.64, 0, 0.82);
    const nextBlend = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    if (this.weatherMat.blending !== nextBlend) {
      this.weatherMat.blending = nextBlend;
      this.weatherMat.needsUpdate = true;
    }

    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    const span = 92;
    const halfSpan = 46;
    const maxY = 24;
    const cx = this.pos.x;
    const cy = Math.max(0, this.pos.y - 4);
    const cz = this.pos.z;

    for (let i = 0; i < activeCount; i++) {
      const si = i * 4;
      const jitter = this.weatherSeeds[si + 3];
      const swirl = Math.sin(elapsed * (1.2 + jitter) + i * 0.37) * (0.45 + intensity * 1.4);

      let ox = this.weatherSeeds[si] + (vx * jitter + swirl) * dt;
      let oy = this.weatherSeeds[si + 1] + (vy * jitter) * dt;
      let oz = this.weatherSeeds[si + 2] + (vz * jitter + Math.cos(elapsed + i) * 0.5) * dt;

      // Wrap toroidally around player so weather envelops the camera seamlessly anywhere on terrain
      while (ox > halfSpan) ox -= span;
      while (ox < -halfSpan) ox += span;
      while (oz > halfSpan) oz -= span;
      while (oz < -halfSpan) oz += span;
      while (oy > maxY) oy -= maxY;
      while (oy < 0) oy += maxY;

      this.weatherSeeds[si] = ox;
      this.weatherSeeds[si + 1] = oy;
      this.weatherSeeds[si + 2] = oz;

      posAttr.setXYZ(i, cx + ox, cy + oy, cz + oz);
    }
    posAttr.needsUpdate = true;
  }

  public step(
    dt: number,
    elapsed: number,
    input: { forward: boolean; backward: boolean; left: boolean; right: boolean; sprint: boolean; jump: boolean },
  ): void {
    this.terrainMat.uniforms.uTime.value = elapsed;
    this.applySolarCycle(dt);
    if (this.hostMesh) {
      this.hostMesh.rotation.y += dt * 0.025;
    }
    if (this.skyRingMat) {
      this.skyRingMat.uniforms.uTime.value = elapsed;
    }
    this.updatePlumes(dt);
    this.updateWeather(dt, elapsed);
    if (this.lunarBase) {
      this.lunarBase.update(elapsed, this.dayFactor, this.sunDirVec);
    }
    if (this.touchdownHudTimer > 0) {
      this.touchdownHudTimer = Math.max(0, this.touchdownHudTimer - dt);
    }

    for (const b of this.beacons) {
      const s = 0.9 + 0.16 * Math.sin(elapsed * 2.8);
      b.ring.scale.setScalar(s);
    }

    if (this.phase === 'descending') {
      this.phaseTimer += dt;
      const tRaw = Math.min(1, this.phaseTimer / this.descentDuration);
      this.updateDescentCamera(tRaw, elapsed);
      this.shuttleRig.updateEffects(
        elapsed,
        this.descentRetroThrust,
        this.entryPlasmaIntensity * 0.45,
      );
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
      this.descentAltitudeKm = easeIn * 78;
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
      this.updateShuttleSurfaceLod(1 - THREE.MathUtils.smoothstep(tRaw, 0.08, 0.45), easeIn * 0.35);

      if (tRaw >= 1) {
        this.launchComplete = true;
      }
      return;
    }

    this.descentAltitudeKm = 0;
    this.shuttleRig.updateEffects(elapsed, 0.04, 0);
    this.updateShuttleSurfaceLod(1.0, 0.0);

    // Animate scannable outcrop rings
    for (const s of this.scannables) {
      if (s.ring) {
        s.ring.rotation.z = elapsed * 0.85;
      }
    }

    if (this.scanTimer > 0) {
      this.scanTimer = Math.max(0, this.scanTimer - dt);
    }

    const moveZ = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
    const moveX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let moveSpeed = 0;

    if (this.drivingRover) {
      // Rover steering & high-speed planetary traverse
      const turnRate = 1.65;
      if (moveX !== 0) {
        this.roverYaw -= moveX * turnRate * dt;
        this.yaw = this.roverYaw;
      }
      const targetSpeed = moveZ * (input.sprint ? 34 : 23);
      this.roverSpeed = THREE.MathUtils.damp(this.roverSpeed, targetSpeed, 5.5, dt);
      _fwd.set(Math.sin(this.roverYaw), 0, Math.cos(this.roverYaw)).normalize();
      this.roverPos.addScaledVector(_fwd, this.roverSpeed * dt);
      this.roverPos.x = THREE.MathUtils.clamp(this.roverPos.x, -172, 172);
      this.roverPos.z = THREE.MathUtils.clamp(this.roverPos.z, -172, 172);
      if (this.lunarBase) {
        const hit = this.lunarBase.resolveHorizontalCollision(this.roverPos.x, this.roverPos.z, 1.75);
        this.roverPos.x = hit.x;
        this.roverPos.z = hit.z;
        if (hit.collided) {
          this.roverSpeed *= 0.45;
        }
      }
      const ry = this.surfaceElevationAt(this.roverPos.x, this.roverPos.z);
      this.roverPos.y = ry;

      // Ground-matched gentle slope pitch
      const hAhead = this.surfaceElevationAt(
        this.roverPos.x + _fwd.x * 1.6,
        this.roverPos.z + _fwd.z * 1.6,
      );
      const slopePitch = Math.atan2(hAhead - ry, 1.6) * 0.55;

      this.rover.group.position.copy(this.roverPos);
      this.rover.group.rotation.set(slopePitch, this.roverYaw + Math.PI, 0);
      this.rover.updateDrive(this.roverSpeed, -moveX, elapsed, dt);
      this.rover.headLight.intensity = THREE.MathUtils.lerp(4.2, 0.3, this.dayFactor);

      this.pos.set(this.roverPos.x, ry + 2.35, this.roverPos.z);
      this.grounded = true;
      this.velY = 0;
      moveSpeed = Math.abs(this.roverSpeed);

      // Seat active EVA character (custom GLB or default EMU astronaut) cleanly inside rover cockpit
      const showCharacter = this.evaCameraMode === 'third-person';
      if (this.customCharacter) {
        this.astronaut.group.visible = false;
        this.customCharacter.group.visible = showCharacter;
        this.customCharacter.group.position.set(this.roverPos.x, ry + 0.52, this.roverPos.z);
        this.customCharacter.group.rotation.set(0, this.roverYaw + Math.PI, 0);
        this.customCharacter.setScanActive(this.scanTimer > 0, elapsed);
        this.customCharacter.animate(0, true, elapsed, dt);
      } else {
        this.astronaut.group.visible = showCharacter;
        this.astronaut.group.position.set(this.roverPos.x, ry + 0.52, this.roverPos.z);
        this.astronaut.group.rotation.set(0, this.roverYaw + Math.PI, 0);
        this.astronaut.setScanActive(this.scanTimer > 0, elapsed);
        this.astronaut.animate(0, true, elapsed, dt);
      }
    } else {
      // On-foot Astronaut EVA movement with modular lunar base collision detection
      _fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).normalize();
      _right.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw)).normalize();

      const speed = input.sprint ? 21 : 11.2;
      const moving = moveZ !== 0 || moveX !== 0;
      if (moving) {
        this.pos.addScaledVector(_fwd, moveZ * speed * dt);
        this.pos.addScaledVector(_right, moveX * speed * dt);
        this.pos.x = THREE.MathUtils.clamp(this.pos.x, -175, 175);
        this.pos.z = THREE.MathUtils.clamp(this.pos.z, -175, 175);
        if (this.lunarBase) {
          const hit = this.lunarBase.resolveHorizontalCollision(this.pos.x, this.pos.z, 0.72);
          this.pos.x = hit.x;
          this.pos.z = hit.z;
        }
        moveSpeed = speed;
        if (this.grounded) {
          this.walkBob += dt * (input.sprint ? 10.5 : 7.0);
        }
      }

      if (input.jump && this.grounded) {
        this.velY = 7.4;
        this.grounded = false;
      }

      const groundY = this.surfaceElevationAt(this.pos.x, this.pos.z) + 2.35;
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

      this.rover.updateDrive(0, 0, elapsed, dt);
      this.rover.headLight.intensity = THREE.MathUtils.lerp(1.4, 0.0, this.dayFactor);

      // Update visible 3D EVA character (custom GLB or procedural EMU) anchored cleanly to ground/pad elevation
      const showCharacter = this.evaCameraMode === 'third-person';
      if (this.customCharacter) {
        this.astronaut.group.visible = false;
        this.customCharacter.group.visible = showCharacter;
        this.customCharacter.group.position.set(this.pos.x, this.pos.y - 2.35, this.pos.z);
        this.customCharacter.group.rotation.set(0, this.yaw + Math.PI, 0);
        this.customCharacter.setScanActive(this.scanTimer > 0, elapsed);
        this.customCharacter.animate(moveSpeed, this.grounded, elapsed, dt);
      } else {
        this.astronaut.group.visible = showCharacter;
        this.astronaut.group.position.set(this.pos.x, this.pos.y - 2.35, this.pos.z);
        this.astronaut.group.rotation.set(0, this.yaw + Math.PI, 0);
        this.astronaut.setScanActive(this.scanTimer > 0, elapsed);
        this.astronaut.animate(moveSpeed, this.grounded, elapsed, dt);
      }
    }

    // Update Astronaut Suit Environmental Survival Telemetry
    this.updateSuitSurvival(dt);

    this.syncCamera();
  }

  private updateSuitSurvival(dt: number): void {
    const distShuttle = Math.hypot(
      this.pos.x - this.shuttlePadPos.x,
      this.pos.z - this.shuttlePadPos.z,
    );
    const distRover = Math.hypot(
      this.pos.x - this.roverPos.x,
      this.pos.z - this.roverPos.z,
    );
    const distStation = this.lunarBase
      ? Math.hypot(
          this.pos.x - this.lunarBase.baseCenterPos.x,
          this.pos.z - this.lunarBase.baseCenterPos.z,
        )
      : Infinity;
    const nearSupport = this.drivingRover || distShuttle < 18 || distRover < 8 || distStation < 34;

    if (!this.survivalEnabled || this.envProfile.breathable || nearSupport) {
      // Smoothly recharge O2, battery, and thermal integrity near shuttle/rover or in Exploration Mode
      this.suitOxygen = Math.min(100, this.suitOxygen + dt * 14);
      this.suitBattery = Math.min(100, this.suitBattery + dt * 12);
      if (nearSupport || !this.survivalEnabled) {
        this.suitIntegrity = Math.min(100, this.suitIntegrity + dt * 6);
      }
      return;
    }

    const o2Drain = 0.62 * this.lifeSupportDrainMult * dt;
    const batDrain =
      (0.45 + this.envProfile.thermalFactor * 0.65) * this.lifeSupportDrainMult * dt;
    const hazardDrain =
      Math.max(0, this.envProfile.radiationFactor * 0.42 + this.envProfile.thermalFactor * 0.25 - 0.14) *
      this.hazardDrainMult *
      dt;

    this.suitOxygen = Math.max(8, this.suitOxygen - o2Drain);
    this.suitBattery = Math.max(10, this.suitBattery - batDrain);
    this.suitIntegrity = Math.max(18, this.suitIntegrity - hazardDrain);
  }

  private syncCamera(): void {
    const bobOffset = !this.drivingRover && this.grounded ? Math.sin(this.walkBob) * 0.08 : 0;

    if (this.evaCameraMode === 'third-person') {
      const camDist = this.drivingRover ? 7.4 : 4.8;
      const camHeight = this.drivingRover ? 3.1 : 1.75;
      const camX = this.pos.x - Math.sin(this.yaw) * Math.cos(this.pitch * 0.65) * camDist;
      const camZ = this.pos.z - Math.cos(this.yaw) * Math.cos(this.pitch * 0.65) * camDist;
      const terrainUnderCam = this.heightAt(camX, camZ) + 0.85;
      const camY = Math.max(
        terrainUnderCam,
        this.pos.y - 0.6 + camHeight - Math.sin(this.pitch) * 2.2,
      );
      this.camera.position.set(camX, camY, camZ);

      const lookX = this.pos.x + Math.sin(this.yaw) * 14;
      const lookY = this.pos.y - 0.55 + Math.sin(this.pitch) * 10;
      const lookZ = this.pos.z + Math.cos(this.yaw) * 14;
      this.camera.lookAt(lookX, lookY, lookZ);
      return;
    }

    const eyeY = this.drivingRover ? this.pos.y + 0.25 : this.pos.y + bobOffset;
    this.camera.position.set(this.pos.x, eyeY, this.pos.z);

    const lookX = this.pos.x + Math.sin(this.yaw) * Math.cos(this.pitch) * 20;
    const lookY = eyeY + Math.sin(this.pitch) * 20;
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
    const activeBiome = this.getActiveBiome();
    const distShuttle = Math.hypot(
      this.pos.x - this.shuttlePadPos.x,
      this.pos.z - this.shuttlePadPos.z,
    );
    const distRover = Math.hypot(
      this.pos.x - this.roverPos.x,
      this.pos.z - this.roverPos.z,
    );
    const localTemp = Math.round(
      THREE.MathUtils.lerp(this.envProfile.nightTempC, this.envProfile.dayTempC, this.dayFactor),
    );

    const nearShuttleOrRover =
      this.drivingRover ||
      distShuttle < 18 ||
      distRover < 8 ||
      (Boolean(this.lunarBase) &&
        Math.hypot(
          this.pos.x - this.lunarBase!.baseCenterPos.x,
          this.pos.z - this.lunarBase!.baseCenterPos.z,
        ) < 34);

    let lunarBaseLanding: LunarBaseLandingHudTelemetry | null = null;
    if (this.lunarBase && (this.phase === 'descending' || this.touchdownHudTimer > 0)) {
      const altMeters = this.phase === 'descending' ? Math.round(this.descentAltitudeKm * 1000) : 0;
      const lateralErrorMeters = Math.hypot(this.padOffsetXMeters, this.padOffsetZMeters);
      const distanceMeters = Math.round(Math.hypot(altMeters, lateralErrorMeters));
      const distanceKm = Number((distanceMeters / 1000).toFixed(2));

      if (distanceKm <= 5.0) {
        const safeMaxVelocityMps = Number(
          Math.max(3.0, Math.sqrt(Math.max(1, altMeters)) * 0.72).toFixed(1),
        );
        const sinkRate = Number(this.descentVelocityMps.toFixed(1));
        let velocityState: DescentVelocityState = 'nominal';
        let velocityLabel = 'NOMINAL · SAFE DESCENT';
        let guidanceHint = 'Hold pad bullseye lock for vertical touchdown';

        if (this.phase === 'exploring') {
          velocityState = 'touchdown';
          velocityLabel = 'PAD LOCKED · TOUCHDOWN';
          guidanceHint = 'Gear seated flush on Primary Hex Landing Pad Alpha';
        } else if (sinkRate > safeMaxVelocityMps * 1.15) {
          velocityState = 'warning';
          velocityLabel = 'WARNING · HIGH SINK RATE';
          guidanceHint = 'Retro-braking thrust active to arrest vertical descent';
        } else if (sinkRate > safeMaxVelocityMps * 0.82) {
          velocityState = 'caution';
          velocityLabel = 'CAUTION · BRAKING BURN';
          guidanceHint = 'Trimming sink velocity for final approach flare';
        }

        // Evaluate live lunar base descent hazards (uneven regolith terrain & solar array proximity)
        const hazards: LunarLandingHazard[] = [];
        if (this.phase === 'descending') {
          const sx = this.shuttleRig.group.position.x;
          const sz = this.shuttleRig.group.position.z;

          // 1. Uneven terrain slope/roughness check outside the graded primary hex pad deck
          const sampleStep = 4.2;
          const hC = this.heightAt(sx, sz);
          const maxSlopeDiff = Math.max(
            Math.abs(this.heightAt(sx + sampleStep, sz) - hC),
            Math.abs(this.heightAt(sx - sampleStep, sz) - hC),
            Math.abs(this.heightAt(sx, sz + sampleStep) - hC),
            Math.abs(this.heightAt(sx, sz - sampleStep) - hC),
          );
          if (lateralErrorMeters > 14.5 || maxSlopeDiff > 0.24) {
            const severeSlope = lateralErrorMeters > 36 || maxSlopeDiff > 0.65;
            hazards.push({
              id: 'hazard-uneven-terrain',
              kind: 'uneven-terrain',
              severity: severeSlope ? 'warning' : 'caution',
              label: 'UNEVEN TERRAIN',
              clearanceMeters: Math.max(2, Math.round(lateralErrorMeters)),
              detail: severeSlope
                ? 'Cratered highland slope below — align onto flat hex pad'
                : 'Regolith grade variance near pad apron edge',
            });
          }

          // 2. Solar array bank proximity check during approach corridor sweep
          let nearestSolarDistUnits = Infinity;
          let nearestSolarLabel = 'Solar Array Bank';
          for (const marker of this.lunarBase.markers) {
            if (marker.type !== 'solar-array') continue;
            const dUnits = Math.hypot(sx - marker.x, sz - marker.z);
            if (dUnits < nearestSolarDistUnits) {
              nearestSolarDistUnits = dUnits;
              nearestSolarLabel = marker.label;
            }
          }
          // Report active proximity warning while approaching laterally within the base's solar array keep-out zone
          const solarClearanceM = Math.max(8, Math.round((nearestSolarDistUnits - 9.5) * 3.1));
          if (lateralErrorMeters > 18 || solarClearanceM < 130) {
            const closeArray = solarClearanceM < 95 || lateralErrorMeters > 45;
            hazards.push({
              id: 'hazard-solar-array',
              kind: 'solar-array',
              severity: closeArray ? 'warning' : 'caution',
              label: 'SOLAR ARRAY PROXIMITY',
              clearanceMeters: solarClearanceM,
              detail: `Avoid thruster wash near ${nearestSolarLabel}`,
            });
          }
        }

        lunarBaseLanding = {
          active: true,
          source: this.phase === 'descending' ? 'surface-descent' : 'surface-pad',
          baseName: 'Artemis Lunar Base Alpha',
          padId: this.lunarBase.primaryPadId,
          distanceKm,
          distanceMeters,
          altitudeMeters: altMeters,
          offsetXMeters: Number(this.padOffsetXMeters.toFixed(1)),
          offsetZMeters: Number(this.padOffsetZMeters.toFixed(1)),
          lateralErrorMeters: Number(lateralErrorMeters.toFixed(1)),
          padAligned: lateralErrorMeters <= 12.0,
          descentVelocityMps: sinkRate,
          safeMaxVelocityMps,
          velocityState,
          velocityLabel,
          guidanceHint,
          hazards,
        };
      }
    }

    const entry: SurfaceEntryTelemetry | null =
      this.phase === 'descending'
        ? {
            stageLabel: this.entryStageLabel,
            altitudeKm: Number(this.descentAltitudeKm.toFixed(2)),
            verticalSpeedMps: Number(this.descentVelocityMps.toFixed(1)),
            gravityPullG: this.envProfile.gravityG,
            gLoadFelt: this.entryGLoad,
            hullTempC: this.entryHullTempC,
            atmoDragPct: this.entryAtmoDragPct,
            etaSeconds: Number(Math.max(0, this.descentDuration - this.phaseTimer).toFixed(1)),
            plasmaActive: this.entryPlasmaIntensity > 0.14,
          }
        : null;

    return {
      targetId: this.target.id,
      targetName: this.target.name,
      isPlanetLanding: this.target.isPlanet,
      biome: activeBiome,
      atmosphericDensity: this.currentAtmoDensity,
      sunDistanceAU: Number(this.sunDistanceAU.toFixed(2)),
      solarIrradiancePct: Math.round(this.solarFlux * 100),
      solarTimeHours: Number(this.solarTimeHours.toFixed(2)),
      solarPhaseLabel: this.getSolarPhaseLabel(),
      dayCyclePaused: this.dayCyclePaused,
      weatherKind: this.activeWeatherKind,
      weatherLabel: this.activeWeatherLabel,
      weatherIntensityPct: Math.round(this.activeWeatherIntensity * 100),
      phase: this.phase,
      phaseProgress,
      biomeNote: this.biomeNote,
      xMeters: Math.round(this.pos.x * 4),
      zMeters: Math.round(this.pos.z * 4),
      altitudeMeters,
      headingDeg,
      evaCameraMode: this.evaCameraMode,
      drivingRover: this.drivingRover,
      nearRover: distRover < 12,
      roverDistanceMeters: Math.round(distRover * 4),
      nearShuttleOrRover,
      scanActive: this.scanTimer > 0,
      nearbyScannable: this.phase === 'exploring' ? this.findNearestScannable() : null,
      suit: {
        oxygenPct: Math.round(this.suitOxygen),
        batteryPct: Math.round(this.suitBattery),
        integrityPct: Math.round(this.suitIntegrity),
        temperatureC: localTemp,
        radiationLevel: this.envProfile.radiationLevel,
        gravityG: this.envProfile.gravityG,
        armoredProbeMode: this.envProfile.landingEligibility === 'robotic-probe',
      },
      beacons,
      lunarBaseLanding,
      entry,
    };
  }

  public dispose(): void {
    if (this.customCharacter) {
      this.scene.remove(this.customCharacter.group);
      this.customCharacter.dispose();
      this.customCharacter = null;
    }
    this.disposables.forEach((fn) => fn());
  }
}
