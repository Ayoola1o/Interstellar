import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CometOrbitalSpec,
  computeSolHeliocentricAU,
  HALLEY_STYLE_COMET_CATALOG,
  KUIPER_BELT_REGION_CONFIG,
  KuiperBeltRegionConfig,
  MoonData,
  PlanetData,
  SOL_SCALE_ANCHORS,
} from '../data/solarSystem';
import { getStarSystemById, StarSystemDefinition, StarSystemId } from '../data/starSystems';
import {
  DEEP_SPACE_BOUNDARIES,
  DEEP_SPACE_PROBES,
  HELIOPAUSE_MARKER,
  SpaceRegionId,
} from '../data/spaceMissions';
import {
  createCloudTexture,
  createPlanetTextures,
  createRingTexture,
  createSoftGlowTexture,
} from './textures';
import { SpaceShuttleRig } from './shuttle';
import { createShipRig } from './shipModels';
import { createSpaceCity, SpaceCityRig } from './spaceCity';
import { getShipSpec, ShipClassId } from '../data/ships';
import { ShuttleAudioEngine } from '../audio/shuttleAudio';
import {
  createDeepSpaceProbeRig,
  createEarthSatelliteSystem,
  createHeliospherePulseSystem,
  DeepSpaceProbeRig,
  EarthSatelliteRig,
  HeliospherePulseRig,
} from './spaceAssets';
import {
  EvaCameraMode,
  LunarBaseLandingHudTelemetry,
  LunarLandingHazard,
  MoonSurfaceWorld,
  resolveMoonLandingTarget,
  resolvePlanetLandingTarget,
  SurfaceExplorerTelemetry,
  SurfaceScannableSummary,
} from './surfaceWorld';
import {
  attachPlanetarySurfaceShader,
  createPlanetarySurfaceUniforms,
  createProceduralRingMaterial,
  PlanetarySurfaceUniforms,
} from './proceduralShaders';
import { ComputedShipPerformance, computeShipPerformance, DEFAULT_UPGRADE_LEVELS } from '../data/upgrades';
import { createOrbitalLunarStationMarker } from './structures/lunarStationModel';
import { DetectedAnimationClips, StoredCharacterAsset } from '../game/persistence/characterAssetStore';
import {
  BoilingSunRig,
  createBoilingSunRig,
  createHalleyCometRig,
  createInclinedOrbitLine,
  createKuiperBeltRegionRig,
  createPlanetaryAuroraRig,
  createRadiationBeltRig,
  evaluateEllipticalOrbitPoint,
  HalleyCometRig,
  KuiperBeltRig,
  PlanetaryAuroraRig,
  RadiationBeltRig,
} from './solarPhenomena';
import {
  AtmosphericAuroraPipeline,
  AuroraScreenBody,
  createAtmosphericAuroraPipeline,
  WarpTunnelPostParams,
} from './postprocessing/auroraPostPass';
import {
  createCyclonicStormShaderRig,
  CyclonicStormRig,
  resolvePlanetCyclonicStormConfig,
} from './shaders/cyclonicStormShader';
import {
  createRadiationBeltParticleRig,
  RadiationBeltParticleRig,
} from './atmosphericEffects';
import { createWarpTunnelRig, WarpTunnelRig } from './warpTunnel';
import { createConstellationsDome, ConstellationsDomeRig } from './constellationsDome';
import { getConstellationById, raDecToCartesian } from '../data/constellations';

export type CameraMode = 'chase' | 'cockpit';
export type TravelMode = 'manual' | 'assisted' | 'cruise' | 'warp';
export type WarpTravelPhase = 'idle' | 'spooling' | 'cruising' | 'decelerating';
export type InterstellarDivePhase = 'idle' | 'aligning' | 'deep-dive' | 'system-entry' | 'braking';
export type CruiseCompression = 1 | 5 | 20 | 50;
export type FlightMode =
  | 'free'
  | 'autopilot'
  | 'orbit'
  | 'moon-orbit'
  | 'probe-inspect'
  | 'surface'
  | 'interstellar-dive';

export interface SolarMapBodyPos {
  id: string;
  name: string;
  swatch: string;
  orbitRadius: number;
  x: number;
  z: number;
}

export interface SolarMapSnapshot {
  systemId: StarSystemId;
  systemName: string;
  shuttleX: number;
  shuttleZ: number;
  shuttleHeadingRad: number;
  targetX: number | null;
  targetZ: number | null;
  maxOrbitRadius: number;
  comet?: { name: string; x: number; z: number };
  comets?: Array<{ id: string; name: string; x: number; z: number; solarHeat: number }>;
  bodies: SolarMapBodyPos[];
}

export interface SolarThermalTelemetry {
  active: boolean;
  severity: 'nominal' | 'caution' | 'critical';
  distanceSolarRadii: number;
  hullTempC: number;
  heatShieldPct: number;
  flareBurstActive: boolean;
  warningText: string;
}

export interface ProjectedMarker {
  id: string;
  name: string;
  swatch: string;
  x: number;
  y: number;
  visible: boolean;
  distanceUnits: number;
  distanceLabel: string;
}

export interface ProjectedPin {
  id: string;
  index: number;
  title: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface ProjectedMoon {
  id: string;
  name: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface ProjectedProbe {
  id: string;
  name: string;
  swatch: string;
  x: number;
  y: number;
  visible: boolean;
  distanceLabel: string;
}

export interface ProjectedHeliopauseMarker {
  id: 'heliopause';
  name: string;
  distanceAU: string;
  distanceLabel: string;
  swatch: string;
  x: number;
  y: number;
  visible: boolean;
  crossed: boolean;
}

export interface ProjectedConstellation {
  id: string;
  name: string;
  brightestStar: string;
  visitableSystemId?: StarSystemId;
  visitableSystemName?: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface InterstellarDiveTelemetry {
  active: boolean;
  phase: InterstellarDivePhase;
  fromSystemName: string;
  toSystemId: StarSystemId | null;
  toSystemName: string | null;
  toConstellation: string | null;
  progress: number;
  totalLy: number;
  remainingLy: number;
  speedLyPerSec: number;
  etaSeconds: number;
}

export interface RadiationBeltTelemetry {
  active: boolean;
  status: 'clear' | 'approaching' | 'inside' | 'severe';
  beltName: string | null;
  planetName: string | null;
  magneticFieldStrength: number;
  fluxIntensity: number;
  doseRateMsvHr: number;
  distanceRadii: number;
}

export interface SpaceCityTelemetry {
  available: boolean;
  name: string;
  docked: boolean;
  distanceUnits: number;
  distanceLabel: string;
  distanceToEntranceUnits: number;
  distanceToInteriorUnits: number;
  inProximity: boolean;
  inApproachCorridor: boolean;
  alignmentScore: number;
  lateralOffsetX: number;
  lateralOffsetY: number;
  driftVelX: number;
  driftVelY: number;
  closingSpeed: number;
  clampReady: boolean;
  markerX: number;
  markerY: number;
  markerVisible: boolean;
}

export interface HullAlertTelemetry {
  alertActive: boolean;
  severity: 'nominal' | 'caution' | 'impact' | 'combat' | 'critical';
  alertType: 'none' | 'impact' | 'solar-flare' | 'radiation' | 'combat';
  alertMessage: string | null;
  impactFlashIntensity: number;
  shieldPct: number;
  lastDamageAmount: number;
}

export interface TelemetrySnapshot {
  flightMode: FlightMode;
  travelMode: TravelMode;
  warpPhase: WarpTravelPhase;
  cruiseCompression: CruiseCompression;
  cameraMode: CameraMode;
  speedKms: number;
  warpCruiseMultiplier: number;
  throttlePct: number;
  boosting: boolean;
  autopilotTargetId: string | null;
  autopilotTargetName: string | null;
  autopilotProgress: number;
  autopilotRemainingLabel: string | null;
  etaSeconds: number | null;
  orbitPlanetId: string | null;
  orbitMoonId: string | null;
  orbitMoonHostId: string | null;
  inspectProbeId: string | null;
  nearbyPlanetId: string | null;
  nearbyMoonId: string | null;
  nearbyMoonName: string | null;
  nearestBodyName: string;
  nearestDistanceLabel: string;
  spaceRegion: SpaceRegionId;
  heliocentricAU: number;
  heliopauseCrossed: boolean;
  regionBanner: string | null;
  visitedIds: string[];
  markers: ProjectedMarker[];
  pins: ProjectedPin[];
  moons: ProjectedMoon[];
  probes: ProjectedProbe[];
  heliopauseMarker: ProjectedHeliopauseMarker | null;
  constellations: ProjectedConstellation[];
  constellationsVisible: boolean;
  constellationLabelsVisible: boolean;
  markersVisible: boolean;
  activeAtmoDensity: number | null;
  activeDefaultAtmoDensity: number | null;
  surface: SurfaceExplorerTelemetry | null;
  lunarBaseLanding: LunarBaseLandingHudTelemetry | null;
  solarThermal: SolarThermalTelemetry;
  radiationBeltName: string | null;
  radiationBelt: RadiationBeltTelemetry;
  interstellarDive: InterstellarDiveTelemetry;
  spaceCity: SpaceCityTelemetry;
  hullAlert: HullAlertTelemetry;
  activeSystemId: StarSystemId;
  activeSystemName: string;
  activeSystemDistanceLy: string;
  directedSolarFlareActive: boolean;
}

export interface FlightInputState {
  forward: boolean;
  backward: boolean;
  yawLeft: boolean;
  yawRight: boolean;
  pitchUp: boolean;
  pitchDown: boolean;
  boost: boolean;
  brake: boolean;
}

interface MoonRuntime {
  data: MoonData;
  orbitGroup: THREE.Group;
  mesh: THREE.Mesh;
  orbitLine?: THREE.LineLoop;
  angle: number;
  worldPos: THREE.Vector3;
  prevWorldPos: THREE.Vector3;
}

interface PlanetRuntime {
  data: PlanetData;
  pivot: THREE.Group;
  tiltGroup: THREE.Group;
  mesh: THREE.Mesh;
  clouds?: THREE.Mesh;
  atmoMat?: THREE.ShaderMaterial;
  cyclonicStormRig?: CyclonicStormRig;
  distantBulbSprite?: THREE.Sprite;
  defaultAtmoIntensity?: number;
  surfaceUniforms?: PlanetarySurfaceUniforms;
  ringMat?: THREE.ShaderMaterial;
  moons: MoonRuntime[];
  orbitLine?: THREE.LineLoop;
  angle: number;
  worldPos: THREE.Vector3;
  prevWorldPos: THREE.Vector3;
}

// Reusable scratch objects (zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _v5 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _m1 = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);
const _fwd = new THREE.Vector3(0, 0, -1);
const _proxColor = new THREE.Color(0x52a6ff);

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createSunShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vPos;
      varying vec3 vViewDir;
      void main() {
        vPos = normalize(position);
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vPos;
      varying vec3 vViewDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }
      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.04 + vec3(1.7, 9.2, 3.1);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        float t = uTime * 0.22;
        vec3 q = vPos * 3.8;
        float w1 = fbm(q + vec3(t, -t * 0.6, t * 0.4));
        float w2 = fbm(q * 1.4 - vec3(t * 0.5, t * 0.8, 0.0) + 4.3);
        float gran = fbm(q * 2.1 + vec3(w1, w2, w1 - w2) * 1.8);

        vec3 darkPlasma = vec3(0.86, 0.22, 0.02);
        vec3 midPlasma = vec3(1.0, 0.62, 0.12);
        vec3 hotPlasma = vec3(1.35, 1.15, 0.72);

        vec3 col = mix(darkPlasma, midPlasma, smoothstep(0.24, 0.62, gran));
        col = mix(col, hotPlasma, smoothstep(0.58, 0.88, gran));

        float ndv = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        float limb = pow(1.0 - ndv, 2.4);
        col += vec3(1.2, 0.58, 0.12) * limb * 0.85;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

interface UpperAtmosphereAuroraOptions {
  magneticFieldStrength?: number;
  auroraPrimaryHex?: string;
  auroraSecondaryHex?: string;
  auroraIntensity?: number;
}

function createAtmosphereMaterial(
  hex: string,
  intensity: number,
  auroraOptions?: UpperAtmosphereAuroraOptions,
): THREE.ShaderMaterial {
  const magneticStrength = auroraOptions?.magneticFieldStrength ?? 0;
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(hex) },
      uIntensity: { value: intensity },
      uTime: { value: 0 },
      uMagneticFieldStrength: { value: magneticStrength },
      uAuroraPrimary: { value: new THREE.Color(auroraOptions?.auroraPrimaryHex ?? '#34f5a8') },
      uAuroraSecondary: { value: new THREE.Color(auroraOptions?.auroraSecondaryHex ?? '#38bdf8') },
      uAuroraIntensity: { value: auroraOptions?.auroraIntensity ?? 1.0 },
      uSunDir: { value: new THREE.Vector3(1, 0, 0) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vWorldNormal;
      varying vec3 vLocalDir;
      varying vec3 vViewDir;
      void main() {
        vLocalDir = normalize(position);
        vNormal = normalize(normalMatrix * normal);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uTime;
      uniform float uMagneticFieldStrength;
      uniform vec3 uAuroraPrimary;
      uniform vec3 uAuroraSecondary;
      uniform float uAuroraIntensity;
      uniform vec3 uSunDir;

      varying vec3 vNormal;
      varying vec3 vWorldNormal;
      varying vec3 vLocalDir;
      varying vec3 vViewDir;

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

        return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
      }

      float fbmAurora(vec3 p) {
        float sum = 0.0;
        float amp = 0.55;
        for (int i = 0; i < 4; i++) {
          sum += amp * noise3D(p);
          p = p * 2.08 + vec3(7.3, -4.1, 11.7);
          amp *= 0.48;
        }
        return sum;
      }

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewDir);
        float ndv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndv, 3.2);

        vec3 outColor = uColor * (0.9 + fresnel * 0.7);
        float outAlpha = fresnel * uIntensity;

        // Dynamic upper-atmosphere aurora simulation driven by local dipole magnetic field strength
        if (uMagneticFieldStrength > 0.01) {
          vec3 dir = normalize(vLocalDir);
          float sinLat = clamp(dir.y, -1.0, 1.0);
          float absLat = abs(sinLat); // 0 at equator, 1 at poles
          float lon = atan(dir.z, dir.x);

          // Dipole magnetic field magnitude scales with sqrt(1 + 3 * sin^2(lat))
          float localDipoleB = uMagneticFieldStrength * sqrt(1.0 + 3.0 * sinLat * sinLat);
          float fieldFactor = clamp((localDipoleB - 0.42) / 1.45, 0.0, 1.35);

          // Stronger magnetospheres (e.g. Jupiter = 1.0) drive wider, lower-latitude energetic ovals
          float ovalCenter = mix(0.935, 0.875, clamp(uMagneticFieldStrength, 0.0, 1.0));
          float ovalWidth = mix(0.052, 0.115, clamp(uMagneticFieldStrength, 0.0, 1.0));

          // Time-varying 3D procedural noise warps the auroral oval and drives shimmering curtains
          float t = uTime * (0.48 + uMagneticFieldStrength * 0.34);
          vec3 driftCoord = vec3(
            dir.x * 4.4 + cos(t * 0.35) * 0.8,
            dir.y * 2.6 + t * 0.28,
            dir.z * 4.4 + sin(t * 0.31) * 0.8
          );
          float n1 = fbmAurora(driftCoord);
          float n2 = fbmAurora(driftCoord * 2.15 - vec3(t * 0.42, -t * 0.55, t * 0.25));

          // Undulating magnetic curtain fold shifted by noise
          float warpedLat = absLat + (n1 - 0.5) * 0.068 * (0.7 + uMagneticFieldStrength * 0.5);
          float ovalBand = exp(-pow((warpedLat - ovalCenter) / ovalWidth, 2.0));

          // Field-aligned vertical rays & longitudinal waves along the upper atmosphere layer
          float rayWaves = 0.5 + 0.5 * sin(lon * (8.0 + uMagneticFieldStrength * 6.0) + n1 * 7.2 - t * 1.45);
          float fineRays = 0.5 + 0.5 * sin(lon * 21.0 - n2 * 6.4 + t * 2.3);
          float curtain = pow(rayWaves, 1.65) * (0.55 + 0.45 * fineRays) * smoothstep(0.28, 0.82, n1 * 0.65 + n2 * 0.55);

          // Geomagnetic substorm flicker + stronger visibility on nightside/terminator and along upper limb
          float substorm = 0.78 + 0.22 * sin(uTime * (1.8 + uMagneticFieldStrength * 1.6) + lon * 3.0 + n2 * 4.0);
          float ndl = dot(normalize(vWorldNormal), normalize(uSunDir));
          float nightBoost = mix(1.22, 0.62, smoothstep(-0.25, 0.55, ndl));
          float limbSheen = mix(0.68, 1.55, pow(1.0 - ndv, 1.7));

          float auroraMask = ovalBand * curtain * fieldFactor * substorm * nightBoost * limbSheen * uAuroraIntensity;
          vec3 auroraHue = mix(uAuroraPrimary, uAuroraSecondary, clamp(n2 * 1.25 - 0.15 + pow(1.0 - ndv, 2.0) * 0.35, 0.0, 1.0));
          // Hot plasma highlight on intense Jovian / geomagnetic substorm peaks
          auroraHue = mix(auroraHue, vec3(0.92, 0.98, 1.0), smoothstep(0.75, 1.35, auroraMask) * 0.42);

          outColor += auroraHue * auroraMask * 1.45;
          outAlpha = clamp(outAlpha + auroraMask * 0.92, 0.0, 1.0);
        }

        gl_FragColor = vec4(outColor, outAlpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide,
  });
}

export class SolarExplorerEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  private activeSystem: StarSystemDefinition = getStarSystemById('sol');
  private systemRoot = new THREE.Group();
  private systemDisposables: Array<() => void> = [];
  private sunLight!: THREE.PointLight;
  private centralStar: PlanetRuntime | null = null;
  private auroraPipeline: AtmosphericAuroraPipeline | null = null;
  private auroraScreenScratch: AuroraScreenBody[] = Array.from({ length: 4 }, () => ({
    centerX: 0,
    centerY: 0,
    radiusY: 0,
    axisX: 0,
    axisY: 1,
    strength: 0,
    colorA: new THREE.Color(),
    colorB: new THREE.Color(),
  }));
  private auroraActiveList: AuroraScreenBody[] = [];
  private directedSolarFlareActive = false;

  private sunShaderMat: THREE.ShaderMaterial;
  private boilingSun?: BoilingSunRig;
  private kuiperBelt?: KuiperBeltRig;
  private halleyComet?: HalleyCometRig;
  private activeComets: HalleyCometRig[] = [];
  private auroraRigs: PlanetaryAuroraRig[] = [];
  private radiationBeltRigs: RadiationBeltRig[] = [];
  private radiationParticleRigs: RadiationBeltParticleRig[] = [];
  private planets: PlanetRuntime[] = [];
  private planetMap = new Map<string, PlanetRuntime>();
  private moonMap = new Map<string, { moon: MoonRuntime; host: PlanetRuntime }>();
  private asteroids: THREE.InstancedMesh | null = null;
  private shuttle: SpaceShuttleRig;
  private activeShipClassId: ShipClassId = 'explorer-shuttle';
  private shipHullScale = 1.0;
  private spaceCity: SpaceCityRig | null = null;
  private spaceCityDocked = false;
  private spaceCityUndockCooldownUntil = 0;
  private earthSatellites: EarthSatelliteRig | null = null;
  private deepSpaceProbes: DeepSpaceProbeRig[] = [];
  private probeMap = new Map<string, DeepSpaceProbeRig>();
  private heliosphere: HeliospherePulseRig | null = null;
  private surfaceWorld: MoonSurfaceWorld | null = null;
  private lunarStationMarkerObj: THREE.Object3D | null = null;
  private customCharacterAsset: StoredCharacterAsset | null = null;

  // Solar proximity heat-shield & planetary radiation belt telemetry
  private heatShieldPct = 100;
  private solarThermalGlow = 0;
  private lastThermalAudioAt = 0;
  private activeRadiationBeltName: string | null = null;
  private solarThermalState: SolarThermalTelemetry = {
    active: false,
    severity: 'nominal',
    distanceSolarRadii: 6.5,
    hullTempC: 24,
    heatShieldPct: 100,
    flareBurstActive: false,
    warningText: 'THERMAL NOMINAL',
  };

  private radiationBeltState: RadiationBeltTelemetry = {
    active: false,
    status: 'clear',
    beltName: null,
    planetName: null,
    magneticFieldStrength: 0,
    fluxIntensity: 0,
    doseRateMsvHr: 0,
    distanceRadii: 0,
  };

  // Hull impact & combat/hazard alert state
  private onHullDamage?: (amount: number, sourceLabel: string) => void;
  private impactFlashIntensity = 0;
  private hullAlertUntil = 0;
  private hullAlertType: HullAlertTelemetry['alertType'] = 'none';
  private hullAlertMessage: string | null = null;
  private lastDamageAmount = 0;
  private lastImpactAt = -10;
  private lastDebrisCheckAt = 0;
  private hazardDamageAccumulator = 0;
  private hullAlertState: HullAlertTelemetry = {
    alertActive: false,
    severity: 'nominal',
    alertType: 'none',
    alertMessage: null,
    impactFlashIntensity: 0,
    shieldPct: 100,
    lastDamageAmount: 0,
  };

  private warpStreaks!: THREE.LineSegments;
  private warpStreakMat!: THREE.LineBasicMaterial;
  private warpOffsets!: Float32Array;
  private warpTunnel!: WarpTunnelRig;
  private constellationsDome!: ConstellationsDomeRig;
  private constellationsVisible = true;
  private constellationLabelsVisible = true;
  private markersVisible = true;
  private highlightedConstellationId: string | null = null;
  private warpPhase: WarpTravelPhase = 'idle';
  private warpSpoolFlash = 0;
  private warpPostIntensity = 0;
  private readonly warpPostParams: WarpTunnelPostParams = {
    elapsed: 0,
    aspect: 1.77,
    intensity: 0,
    spoolFlash: 0,
    warpSpeedNorm: 0,
    centerX: 0.5,
    centerY: 0.5,
  };
  private autopilotRemainingDist = 0;

  // Overspeed Deep-Dive Interstellar Hyper-Warp state
  private diveTargetSystem: StarSystemDefinition | null = null;
  private diveFromSystemName = 'Sol System';
  private diveElapsed = 0;
  private diveDuration = 7.6;
  private diveTotalLy = 4.24;
  private diveSwapped = false;
  private divePhase: InterstellarDivePhase = 'idle';
  private diveDirection = new THREE.Vector3(0, 0, -1);
  private diveStartPos = new THREE.Vector3();
  private diveEntryStartPos = new THREE.Vector3();
  private diveEntryEndPos = new THREE.Vector3();

  private audio = new ShuttleAudioEngine();

  // Flight & camera state
  private flightMode: FlightMode = 'free';
  private cameraMode: CameraMode = 'chase';
  private orbitsVisible = true;
  private satellitesVisible = true;
  private heliosphereVisible = true;
  private paused = false;

  private shuttlePos = new THREE.Vector3(114, 18, 92);
  private shuttleQuat = new THREE.Quaternion();
  private shuttleVel = new THREE.Vector3();
  private speed = 0;
  private yawRate = 0;
  private pitchRate = 0;
  private bankAngle = 0;
  private warpVisual = 0;
  private warpCruiseMultiplier = 1.0;
  private static readonly CRUISE_SHUTTLE_SCALE = 0.85;
  private static readonly HORIZON_DECAY_THRESHOLD_KM = 50;
  private shuttleScale = SolarExplorerEngine.CRUISE_SHUTTLE_SCALE;
  private descentShuttleScale = 1.02;
  private horizonProximity = 0;
  private nearestAtmoDensity = 0.45;
  private nearestAtmoColor = new THREE.Color(0x52a6ff);
  private currentCameraNear = 0.25;

  // Autopilot & Travel Mode state (Manual / Assisted / Cruise / Warp)
  private travelMode: TravelMode = 'warp';
  private cruiseCompression: CruiseCompression = 5;
  private autopilotKind: 'planet' | 'moon' | 'probe' | 'overview' | 'heliopause' | 'interstellar' | 'space-city' | null = null;
  private autopilotTarget: PlanetRuntime | null = null;
  private autopilotMoonTarget: { moon: MoonRuntime; host: PlanetRuntime } | null = null;
  private autopilotProbeTarget: DeepSpaceProbeRig | null = null;
  private autopilotOverviewPos = new THREE.Vector3(0, 2250, 5400);
  private autopilotStartPos = new THREE.Vector3();
  private autopilotDuration = 2.4;
  private autopilotElapsed = 0;
  private manualWaypointTarget: THREE.Vector3 | null = null;
  private manualWaypointName: string | null = null;
  private manualWaypointId: string | null = null;
  private routeLine?: THREE.Line;
  private routePositions?: Float32Array;
  private gatewayStation?: THREE.Group;
  private gatewayOrbitAngle = 1.1;

  // Ship upgrade tuning & fuel hook
  private shipPerf: ComputedShipPerformance = computeShipPerformance(DEFAULT_UPGRADE_LEVELS);
  private survivalMode = true;
  private fuelAvailable = 100;
  private onFuelBurn?: (amount: number) => void;
  private fuelAccumulator = 0;

  // Deep space / Interstellar crossing state
  private currentSpaceRegion: SpaceRegionId = 'inner-heliosphere';
  private heliopauseCrossed = false;
  private regionBanner: string | null = null;
  private regionBannerUntil = 0;
  private baseSpaceBg = new THREE.Color(0x03060d);
  private interstellarSpaceBg = new THREE.Color(0x050316);
  private dynamicBg = new THREE.Color(0x03060d);

  // Orbit / Inspect state
  private orbitPlanet: PlanetRuntime | null = null;
  private orbitMoon: { moon: MoonRuntime; host: PlanetRuntime } | null = null;
  private inspectProbe: DeepSpaceProbeRig | null = null;
  private orbitTheta = 0.55;
  private inspectYawOffset = 0;
  private inspectPitchOffset = 0.16;
  private visitedSet = new Set<string>(['earth']);

  // Camera smoothing state
  private camPos = new THREE.Vector3(122, 22, 104);
  private camLook = new THREE.Vector3(140, 0, 0);
  private currentFov = 58;

  // Input state
  private input: FlightInputState = {
    forward: false,
    backward: false,
    yawLeft: false,
    yawRight: false,
    pitchUp: false,
    pitchDown: false,
    boost: false,
    brake: false,
  };
  private pointerDown = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private dragYawImpulse = 0;
  private dragPitchImpulse = 0;

  private onTelemetry: (snap: TelemetrySnapshot) => void;
  private lastUiEmit = 0;
  private resizeObserver: ResizeObserver;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerUp: () => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;

  private disposables: Array<() => void> = [];

  constructor(container: HTMLElement, onTelemetry: (snap: TelemetrySnapshot) => void) {
    this.container = container;
    this.onTelemetry = onTelemetry;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.scene = new THREE.Scene();
    this.scene.background = this.dynamicBg;
    this.scene.fog = new THREE.FogExp2(0x03060d, 0.0001);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.25, 48000);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Mandatory RoomEnvironment PMREM for realistic metallic shuttle reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = envRT.texture;
    this.scene.environmentIntensity = 0.45;
    pmrem.dispose();
    this.disposables.push(() => envRT.dispose());

    // Warm Solar Key PointLight + Cool Cosmic Hemisphere Fill (expanded range for non-linear outer planets & Kuiper Belt)
    this.sunLight = new THREE.PointLight(
      new THREE.Color(this.activeSystem.starPalette.lightHex),
      this.activeSystem.starPalette.lightIntensity,
      18000,
      0.08,
    );
    this.sunLight.position.set(0, 0, 0);
    this.scene.add(this.sunLight);

    const hemiLight = new THREE.HemisphereLight(0x6ea8ff, 0x161b2c, 0.58);
    this.scene.add(hemiLight);

    // Mount active star system root so interstellar jumps can cleanly swap entire planetary systems
    this.scene.add(this.systemRoot);

    // Build Starfield, active Star System (Sun, Planets, Belts, Probes, Stations), Space Shuttle
    this.sunShaderMat = createSunShaderMaterial();
    this.disposables.push(() => this.sunShaderMat.dispose());
    this.buildStarfield();
    this.constellationsDome = createConstellationsDome(24500);
    this.scene.add(this.constellationsDome.group);
    this.disposables.push(() => this.constellationsDome.dispose());
    this.buildActiveStarSystem();

    this.shuttle = createShipRig(this.activeShipClassId);
    this.shuttle.group.scale.setScalar(0.85 * this.shipHullScale);
    this.scene.add(this.shuttle.group);

    this.buildWarpStreaks();
    this.warpTunnel = createWarpTunnelRig();
    this.scene.add(this.warpTunnel.group);
    this.disposables.push(() => this.warpTunnel.dispose());
    this.buildRouteLine();

    // Post-processing atmospheric aurora shader pipeline (skipped on software WebGL for steady frame rate)
    if (!this.isSoftwareGl) {
      this.auroraPipeline = createAtmosphericAuroraPipeline(this.renderer, this.scene, this.camera);
      this.auroraPipeline.setSize(width, height);
      this.disposables.push(() => this.auroraPipeline?.dispose());
    }

    // Position shuttle near default home planet looking gracefully toward it
    this.positionShuttleNearSpawnWorld(this.activeSystem.defaultSpawnPlanetId);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundPointerDown = this.handlePointerDown.bind(this);
    this.boundPointerMove = this.handlePointerMove.bind(this);
    this.boundPointerUp = this.handlePointerUp.bind(this);
    this.boundContextLost = (e: Event) => {
      e.preventDefault();
      this.paused = true;
    };
    this.boundContextRestored = () => {
      this.paused = false;
    };

    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    this.renderer.domElement.addEventListener('pointerdown', this.boundPointerDown);
    window.addEventListener('pointermove', this.boundPointerMove);
    window.addEventListener('pointerup', this.boundPointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.boundContextRestored);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);

    this.clock.start();
    this.tick();
  }

  private buildStarfield(): void {
    const count = 3600;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const col = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const r = 16500 + Math.random() * 14000;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const tint = Math.random();
      if (tint < 0.25) col.setRGB(0.76, 0.88, 1.0);
      else if (tint < 0.45) col.setRGB(1.0, 0.92, 0.76);
      else col.setRGB(0.95, 0.97, 1.0);
      const bright = 0.45 + Math.random() * 0.55;
      colors[i * 3] = col.r * bright;
      colors[i * 3 + 1] = col.g * bright;
      colors[i * 3 + 2] = col.b * bright;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const starTex = createSoftGlowTexture();
    const mat = new THREE.PointsMaterial({
      size: 32,
      map: starTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const stars = new THREE.Points(geo, mat);
    this.scene.add(stars);
    this.disposables.push(() => {
      geo.dispose();
      mat.dispose();
      starTex.dispose();
    });
  }

  private buildActiveStarSystem(): void {
    this.buildSolarSystem();
    this.buildAsteroidBelt();
    this.buildSpaceMissionsAndHeliosphere();
    this.buildEarthGatewayStation();
    if (this.activeSystem.id === 'sol') {
      this.spaceCity = createSpaceCity();
      this.spaceCity.setOrbitLineVisible(this.orbitsVisible);
      this.systemRoot.add(this.spaceCity.group, this.spaceCity.orbitLine);
      this.systemDisposables.push(() => {
        this.spaceCity?.dispose();
      });
    }
  }

  private disposeActiveStarSystem(): void {
    for (const fn of this.systemDisposables) {
      fn();
    }
    this.systemDisposables = [];
    while (this.systemRoot.children.length > 0) {
      this.systemRoot.remove(this.systemRoot.children[0]);
    }
    this.planets = [];
    this.planetMap.clear();
    this.moonMap.clear();
    this.auroraRigs = [];
    this.radiationBeltRigs = [];
    this.radiationParticleRigs = [];
    this.deepSpaceProbes = [];
    this.probeMap.clear();
    this.boilingSun = undefined;
    this.kuiperBelt = undefined;
    this.halleyComet = undefined;
    this.activeComets = [];
    this.asteroids = null;
    this.earthSatellites = null;
    this.heliosphere = null;
    this.gatewayStation = undefined;
    this.spaceCity = null;
    this.spaceCityDocked = false;
    this.lunarStationMarkerObj = null;
    this.centralStar = null;
  }

  private positionShuttleNearSpawnWorld(planetId: string): void {
    this.updatePlanetPositions(0, this.clock.elapsedTime);
    const spawnPlanet =
      this.planetMap.get(planetId) ??
      this.planets.find((p) => p.data.orbitRadius > 0) ??
      this.planets[0];
    if (!spawnPlanet) return;

    this.visitedSet.add(spawnPlanet.data.id);
    const offsetDist = Math.max(18, spawnPlanet.data.radius * 3.1 + 9);
    this.shuttlePos.copy(spawnPlanet.worldPos).add(new THREE.Vector3(-offsetDist * 0.72, spawnPlanet.data.radius * 0.78 + 2.2, offsetDist * 0.68));
    _m1.lookAt(this.shuttlePos, spawnPlanet.worldPos, _up);
    this.shuttleQuat.setFromRotationMatrix(_m1);

    const initProx = this.computeShuttleProximityTarget();
    this.shuttleScale = initProx.targetScale;
    this.horizonProximity = initProx.horizonProx;
    this.nearestAtmoDensity = initProx.atmoDensity;
    this.nearestAtmoColor.copy(initProx.atmoColor);
    this.shuttle.group.scale.setScalar(this.shuttleScale * this.shipHullScale);
    this.shuttle.group.position.copy(this.shuttlePos);
    this.shuttle.group.quaternion.copy(this.shuttleQuat);
    const initRatio = this.shuttleScale / 0.85;
    _v1.set(0, 2.35 * initRatio, 7.4 * initRatio).applyQuaternion(this.shuttleQuat).add(this.shuttlePos);
    this.camPos.copy(_v1);
    this.camLook.copy(spawnPlanet.worldPos);
    this.currentCameraNear = Math.max(0.018, 0.22 * initRatio);
    this.camera.near = this.currentCameraNear;
    this.camera.updateProjectionMatrix();
  }

  public setConstellationsVisible(visible: boolean): void {
    this.constellationsVisible = visible;
    this.constellationsDome?.setVisible(visible);
    this.emitTelemetry(true);
  }

  public setConstellationLabelsVisible(visible: boolean): void {
    this.constellationLabelsVisible = visible;
    this.emitTelemetry(true);
  }

  public setMarkersVisible(visible: boolean): void {
    this.markersVisible = visible;
    this.emitTelemetry(true);
  }

  public setShipClass(shipId: ShipClassId): void {
    if (shipId === this.activeShipClassId) return;
    this.activeShipClassId = shipId;
    const spec = getShipSpec(shipId);
    this.shipHullScale = spec.hullScale;

    this.scene.remove(this.shuttle.group);
    this.shuttle.dispose();

    this.shuttle = createShipRig(shipId);
    this.shuttle.group.position.copy(this.shuttlePos);
    this.shuttle.group.quaternion.copy(this.shuttleQuat);
    this.shuttle.group.scale.setScalar(this.shuttleScale * this.shipHullScale);
    this.scene.add(this.shuttle.group);
    this.audio.playChime('pin');
    this.emitTelemetry(true);
  }

  public flyToSpaceCity(): void {
    if (this.activeSystem.id !== 'sol' || !this.spaceCity) {
      this.switchStarSystem('sol');
      return;
    }
    this.cleanupSurfaceWorld();
    this.spaceCityDocked = false;
    this.orbitPlanet = null;
    this.orbitMoon = null;
    this.inspectProbe = null;
    this.manualWaypointTarget = null;
    this.manualWaypointName = null;
    this.manualWaypointId = null;

    this.autopilotKind = 'space-city';
    this.autopilotTarget = null;
    this.autopilotMoonTarget = null;
    this.autopilotProbeTarget = null;
    this.autopilotStartPos.copy(this.shuttlePos);
    const dist = this.shuttlePos.distanceTo(this.spaceCity.approachEntryPos);
    this.autopilotRemainingDist = dist;
    this.autopilotDuration = this.computeTransitDuration(dist, 1480);
    this.autopilotElapsed = 0;
    this.warpPhase = this.travelMode === 'warp' ? 'spooling' : 'cruising';
    this.warpSpoolFlash = this.travelMode === 'warp' ? 0.9 : 0.35;
    this.flightMode = 'autopilot';
    this.regionBanner = 'PLOTTING COURSE → AETHELGARD SPACE CITY (EARTH–MARS ORBIT)';
    this.regionBannerUntil = this.clock.elapsedTime + 3.6;
    this.audio.playChime('launch');
    this.emitTelemetry(true);
  }

  public undockFromSpaceCity(): void {
    if (!this.spaceCity) return;
    this.spaceCityDocked = false;
    this.spaceCityUndockCooldownUntil = this.clock.elapsedTime + 4.0;
    this.flightMode = 'free';
    this.autopilotKind = null;
    this.spaceCity.getUndockTransform(this.shuttlePos, this.shuttleQuat);
    this.speed = 32;
    this.shuttleVel.copy(_fwd).applyQuaternion(this.shuttleQuat).multiplyScalar(this.speed);
    this.shuttle.group.position.copy(this.shuttlePos);
    this.shuttle.group.quaternion.copy(this.shuttleQuat);
    this.camPos.set(0, 2.4, 8.2).applyQuaternion(this.shuttleQuat).add(this.shuttlePos);
    this.regionBanner = 'LAUNCHED FROM AETHELGARD HANGAR BAY · CLEAR FOR FLIGHT';
    this.regionBannerUntil = this.clock.elapsedTime + 3.0;
    this.audio.playChime('launch');
    this.emitTelemetry(true);
  }

  public orientTowardConstellation(constellationId: string): void {
    const c = getConstellationById(constellationId);
    const anchor = this.constellationsDome?.anchors.find((a) => a.data.id === constellationId);
    if (!c || !anchor) return;
    this.cleanupSurfaceWorld();
    if (this.flightMode !== 'free') {
      this.flightMode = 'free';
      this.orbitPlanet = null;
      this.orbitMoon = null;
      this.inspectProbe = null;
      this.autopilotKind = null;
    }
    this.highlightedConstellationId = constellationId;
    this.constellationsVisible = true;
    this.constellationsDome.setVisible(true);
    _v1.copy(this.shuttlePos).addScaledVector(anchor.direction, 500);
    _m1.lookAt(this.shuttlePos, _v1, _up);
    this.shuttleQuat.setFromRotationMatrix(_m1);
    const sRatio = this.shuttleScale / 0.85;
    _v2.set(0, 2.35 * sRatio, 7.6 * sRatio).applyQuaternion(this.shuttleQuat).add(this.shuttlePos);
    this.camPos.copy(_v2);
    this.camLook.copy(_v1);
    this.regionBanner = `HEADING LOCKED · ${c.name.toUpperCase()} (${c.brightestStar})`;
    this.regionBannerUntil = this.clock.elapsedTime + 3.6;
    this.audio.playChime('launch');
    this.emitTelemetry(true);
  }

  private applyStarSystemSwap(systemId: StarSystemId, midDive: boolean): void {
    this.disposeActiveStarSystem();
    this.activeSystem = getStarSystemById(systemId);
    this.sunLight.color.set(this.activeSystem.starPalette.lightHex);
    this.sunLight.intensity = this.activeSystem.starPalette.lightIntensity;
    this.heatShieldPct = 100;
    this.solarThermalGlow = 0;
    this.directedSolarFlareActive = false;
    this.activeRadiationBeltName = null;
    this.currentSpaceRegion = 'inner-heliosphere';

    this.buildActiveStarSystem();
    this.updatePlanetPositions(0, this.clock.elapsedTime);

    const spawnPlanet =
      this.planetMap.get(this.activeSystem.defaultSpawnPlanetId) ??
      this.planets.find((p) => p.data.orbitRadius > 0) ??
      this.planets[0];

    if (midDive && spawnPlanet) {
      this.visitedSet.add(spawnPlanet.data.id);
      const offsetDist = Math.max(20, spawnPlanet.data.radius * 3.1 + 10);
      this.diveEntryEndPos
        .copy(spawnPlanet.worldPos)
        .add(new THREE.Vector3(-offsetDist * 0.72, spawnPlanet.data.radius * 0.82 + 2.4, offsetDist * 0.68));

      // Place shuttle deep along the outer arrival corridor diving straight into the new star system
      const plungeDist = Math.min(2200, Math.max(1250, this.activeSystem.maxOrbitRadius * 0.68));
      this.diveEntryStartPos
        .copy(this.diveEntryEndPos)
        .addScaledVector(this.diveDirection, -plungeDist);
      this.diveEntryStartPos.y += 240;

      this.shuttlePos.copy(this.diveEntryStartPos);
      _m1.lookAt(this.shuttlePos, this.diveEntryEndPos, _up);
      this.shuttleQuat.setFromRotationMatrix(_m1);
      this.shuttleScale = SolarExplorerEngine.CRUISE_SHUTTLE_SCALE;
      this.shuttle.group.scale.setScalar(this.shuttleScale * this.shipHullScale);
      this.shuttle.group.position.copy(this.shuttlePos);
      this.shuttle.group.quaternion.copy(this.shuttleQuat);

      // Keep chase camera tightly aligned in the slipstream frame across the hyperspace transition
      _v1.set(0, 2.4, 9.8).applyQuaternion(this.shuttleQuat).add(this.shuttlePos);
      _v2.set(0, 0.35, -32).applyQuaternion(this.shuttleQuat).add(this.shuttlePos);
      this.camPos.copy(_v1);
      this.camLook.copy(_v2);
    } else {
      this.positionShuttleNearSpawnWorld(this.activeSystem.defaultSpawnPlanetId);
    }
  }

  public switchStarSystem(systemId: StarSystemId, instant = false): void {
    if (systemId === this.activeSystem.id && this.flightMode !== 'surface') return;

    this.cleanupSurfaceWorld();
    this.autopilotKind = null;
    this.autopilotTarget = null;
    this.autopilotMoonTarget = null;
    this.autopilotProbeTarget = null;
    this.orbitPlanet = null;
    this.orbitMoon = null;
    this.inspectProbe = null;
    this.manualWaypointTarget = null;
    this.manualWaypointName = null;
    this.manualWaypointId = null;
    this.updateRouteLine(null);

    if (instant) {
      this.flightMode = 'free';
      this.diveTargetSystem = null;
      this.divePhase = 'idle';
      this.speed = 24;
      this.warpCruiseMultiplier = 1.0;
      this.applyStarSystemSwap(systemId, false);
      this.warpVisual = 0.95;
      this.regionBanner = `INTERSTELLAR JUMP COMPLETE · ${this.activeSystem.name.toUpperCase()} (${this.activeSystem.distanceLy})`;
      this.regionBannerUntil = this.clock.elapsedTime + 4.4;
      this.audio.playChime('launch');
      this.emitTelemetry(true);
      return;
    }

    // Launch full 4-Stage Overspeed Deep-Dive Interstellar Hyper-Warp Flight (never skips!)
    const dest = getStarSystemById(systemId);
    this.diveFromSystemName = this.activeSystem.name;
    this.diveTargetSystem = dest;
    this.diveElapsed = 0;
    this.diveSwapped = false;
    this.divePhase = 'aligning';
    this.highlightedConstellationId = dest.constellationId ?? null;

    const fromLy = this.activeSystem.distanceLyNumeric;
    const toLy = dest.distanceLyNumeric;
    this.diveTotalLy = Math.max(4.2, Math.abs(toLy - fromLy) > 0.5 ? Math.abs(toLy - fromLy) : Math.max(fromLy, toLy));
    this.diveDuration = THREE.MathUtils.clamp(7.2 + Math.log10(1 + this.diveTotalLy) * 0.72, 7.2, 9.2);

    // Compute exact 3D celestial direction toward the destination constellation on the sky dome
    if (dest.id === 'sol') {
      // Returning home toward Sol opposite the departing star's bearing
      raDecToCartesian(this.activeSystem.skyDirection.raHours, this.activeSystem.skyDirection.decDeg, 1, this.diveDirection);
      this.diveDirection.negate();
      if (this.diveDirection.lengthSq() < 0.01) this.diveDirection.set(0.3, 0.15, -0.94);
      this.diveDirection.normalize();
    } else {
      raDecToCartesian(dest.skyDirection.raHours, dest.skyDirection.decDeg, 1, this.diveDirection);
      this.diveDirection.normalize();
    }

    this.diveStartPos.copy(this.shuttlePos);
    this.flightMode = 'interstellar-dive';
    this.warpSpoolFlash = 0.92;
    this.warpVisual = Math.max(this.warpVisual, 0.35);
    this.regionBanner = `OVERSPEED DEEP DIVE · ${dest.name.toUpperCase()} (${dest.constellation.toUpperCase()})`;
    this.regionBannerUntil = this.clock.elapsedTime + 3.4;
    this.audio.playChime('launch');
    this.emitTelemetry(true);
  }

  public skipInterstellarDive(): void {
    if (this.flightMode !== 'interstellar-dive' || !this.diveTargetSystem) return;
    const dest = this.diveTargetSystem;
    if (!this.diveSwapped) {
      this.applyStarSystemSwap(dest.id, false);
    } else {
      this.positionShuttleNearSpawnWorld(dest.defaultSpawnPlanetId);
    }
    this.flightMode = 'free';
    this.diveTargetSystem = null;
    this.divePhase = 'idle';
    this.diveSwapped = false;
    this.warpVisual = 0.35;
    this.warpSpoolFlash = 0.45;
    this.speed = 24;
    this.warpCruiseMultiplier = 1.0;
    this.regionBanner = `ARRIVED · ${dest.name.toUpperCase()} (${dest.constellation})`;
    this.regionBannerUntil = this.clock.elapsedTime + 4.2;
    this.audio.playChime('arrive');
    this.emitTelemetry(true);
  }

  private buildSolarSystem(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const glowTex = createSoftGlowTexture();
    this.systemDisposables.push(() => glowTex.dispose());

    // Cache procedural moon textures by textureKind so shared icy/rocky moons reuse GPU textures
    const moonTexCache = new Map<string, { map: THREE.CanvasTexture; bumpMap?: THREE.CanvasTexture }>();
    const getMoonTex = (kind: string) => {
      let cached = moonTexCache.get(kind);
      if (!cached) {
        cached = createPlanetTextures(kind, maxAniso);
        moonTexCache.set(kind, cached);
        this.systemDisposables.push(() => {
          cached!.map.dispose();
          cached!.bumpMap?.dispose();
        });
      }
      return cached;
    };

    for (const data of this.activeSystem.bodies) {
      const pivot = new THREE.Group();
      this.systemRoot.add(pivot);

      const tiltGroup = new THREE.Group();
      tiltGroup.rotation.z = THREE.MathUtils.degToRad(data.axialTiltDeg);
      pivot.add(tiltGroup);

      let mesh: THREE.Mesh;
      if (data.orbitRadius === 0) {
        const boilingSun = createBoilingSunRig(data.radius, this.activeSystem.starPalette);
        this.boilingSun = boilingSun;
        tiltGroup.add(boilingSun.group);
        mesh = boilingSun.surfaceMesh;

        // Wide volumetric outer stellar corona halo sprite tinted by spectral class
        const coronaMat = new THREE.SpriteMaterial({
          map: glowTex,
          color: new THREE.Color(this.activeSystem.starPalette.coronaHex),
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const corona = new THREE.Sprite(coronaMat);
        corona.scale.set(data.radius * 5.4, data.radius * 5.4, 1);
        pivot.add(corona);

        this.systemDisposables.push(() => {
          boilingSun.dispose();
          coronaMat.dispose();
        });
      } else {
        const { map, bumpMap } = createPlanetTextures(data.id, maxAniso);
        const sphereGeo = new THREE.SphereGeometry(data.radius, 52, 38);
        const catLower = data.category.toLowerCase();
        const isGasGiant =
          catLower.includes('giant') ||
          data.id === 'jupiter' ||
          data.id === 'saturn' ||
          data.id === 'uranus' ||
          data.id === 'neptune';
        const mat = new THREE.MeshStandardMaterial({
          map,
          bumpMap,
          bumpScale: data.id === 'mercury' || data.id === 'mars' || data.surfaceBiome === 'volcanic' ? 0.16 : 0.05,
          roughness: data.id === 'earth' || data.surfaceBiome === 'terran' ? 0.52 : data.id === 'mercury' || data.id === 'mars' ? 0.88 : 0.68,
          metalness: data.id === 'earth' || data.surfaceBiome === 'terran' ? 0.14 : 0.04,
        });
        const surfaceUniforms = createPlanetarySurfaceUniforms({
          atmosphericDensity: data.atmosphericDensity,
          biome: data.surfaceBiome,
          atmosphereColor: data.atmosphereColor ?? data.swatch,
          planetRadius: data.radius,
          isGasGiant,
          rings: data.rings
            ? {
                innerRadius: data.radius * data.rings.innerScale,
                outerRadius: data.radius * data.rings.outerScale,
                style: data.rings.style,
              }
            : undefined,
        });
        attachPlanetarySurfaceShader(mat, surfaceUniforms, data.id);
        mesh = new THREE.Mesh(sphereGeo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        tiltGroup.add(mesh);

        this.systemDisposables.push(() => {
          sphereGeo.dispose();
          mat.dispose();
          map.dispose();
          bumpMap?.dispose();
        });

        // Planetary clouds
        let clouds: THREE.Mesh | undefined;
        if (data.hasClouds) {
          const cloudTex = createCloudTexture(maxAniso);
          const cloudGeo = new THREE.SphereGeometry(data.radius * 1.016, 40, 30);
          const cloudMat = new THREE.MeshStandardMaterial({
            map: cloudTex,
            transparent: true,
            opacity: 0.78,
            roughness: 0.9,
            depthWrite: false,
          });
          clouds = new THREE.Mesh(cloudGeo, cloudMat);
          tiltGroup.add(clouds);
          this.systemDisposables.push(() => {
            cloudGeo.dispose();
            cloudMat.dispose();
            cloudTex.dispose();
          });
        }

        // Large-Scale Procedural Cyclonic Storm Shader Layer (enabled via planet properties)
        let cyclonicStormRig: CyclonicStormRig | undefined;
        const stormConfig = resolvePlanetCyclonicStormConfig(data);
        if (stormConfig) {
          cyclonicStormRig = createCyclonicStormShaderRig(data.radius, stormConfig);
          tiltGroup.add(cyclonicStormRig.mesh);
          const disposedStormRig = cyclonicStormRig;
          this.systemDisposables.push(() => disposedStormRig.dispose());
        }

        // Upper Atmosphere Shell: Fresnel Rayleigh scattering + magnetic-field-driven dynamic aurora noise
        let atmoMat: THREE.ShaderMaterial | undefined;
        const defaultAtmoIntensity = data.atmosphereIntensity ?? (data.atmosphericDensity > 0.05 ? 0.45 : 0.0);
        if (data.atmosphereColor || data.landable || isGasGiant) {
          const atmoGeo = new THREE.SphereGeometry(data.radius * 1.055, 48, 36);
          atmoMat = createAtmosphereMaterial(
            data.atmosphereColor ?? data.swatch,
            defaultAtmoIntensity,
            {
              magneticFieldStrength: data.magneticFieldStrength ?? 0,
              auroraPrimaryHex: data.aurora?.primaryColor,
              auroraSecondaryHex: data.aurora?.secondaryColor,
              auroraIntensity: data.aurora?.intensity ?? 1.0,
            },
          );
          const atmo = new THREE.Mesh(atmoGeo, atmoMat);
          atmo.renderOrder = 5;
          tiltGroup.add(atmo);
          const disposedAtmoMat = atmoMat;
          this.systemDisposables.push(() => {
            atmoGeo.dispose();
            disposedAtmoMat.dispose();
          });
        }

        // Procedural Planetary Rings (Saturn, Uranus, Jupiter, Neptune, Exoplanet Giants)
        let ringMat: THREE.ShaderMaterial | undefined;
        if (data.rings) {
          const innerR = data.radius * data.rings.innerScale;
          const outerR = data.radius * data.rings.outerScale;
          const ringGeo = new THREE.RingGeometry(innerR, outerR, 192, 6);
          ringGeo.rotateX(-Math.PI / 2);
          const ringTex = createRingTexture(data.rings.style, maxAniso);
          ringMat = createProceduralRingMaterial(
            ringTex,
            data.radius,
            innerR,
            outerR,
            data.rings.style,
          );
          const ringMesh = new THREE.Mesh(ringGeo, ringMat);
          ringMesh.renderOrder = 2;
          tiltGroup.add(ringMesh);
          const disposedRingMat = ringMat;
          this.systemDisposables.push(() => {
            ringGeo.dispose();
            disposedRingMat.dispose();
            ringTex.dispose();
          });
        }

        // Polar Aurora Oval Curtains (Earth, Jupiter, Saturn & magnetized exoplanets)
        if (data.aurora) {
          const auroraRig = createPlanetaryAuroraRig(
            data.radius,
            data.aurora.primaryColor,
            data.aurora.secondaryColor,
            data.aurora.intensity,
          );
          tiltGroup.add(auroraRig.group);
          this.auroraRigs.push(auroraRig);
          this.systemDisposables.push(() => auroraRig.dispose());
        }

        // Magnetospheric Radiation Belt Torus & GPU Trapped Ionized Particle System
        // Enabled for all planets with high magnetic fields (Earth, Jupiter, Saturn, Uranus, Neptune & magnetized exoplanets)
        const magStrength = data.magneticFieldStrength ?? 0;
        const resolvedBelt =
          data.radiationBelt ??
          (magStrength >= 0.34
            ? {
                name: `${data.name} Radiation Belt`,
                innerScale: 1.5,
                outerScale: 2.85 + magStrength * 0.75,
                color: data.aurora?.primaryColor ?? '#38bdf8',
                intensity: THREE.MathUtils.clamp(0.45 + magStrength * 0.55, 0.45, 0.95),
              }
            : null);

        if (resolvedBelt) {
          const beltRig = createRadiationBeltRig(
            data.radius,
            resolvedBelt.innerScale,
            resolvedBelt.outerScale,
            resolvedBelt.color,
            resolvedBelt.intensity,
          );
          tiltGroup.add(beltRig.mesh);
          this.radiationBeltRigs.push(beltRig);
          this.systemDisposables.push(() => beltRig.dispose());

          const particleCount = Math.round(1250 + magStrength * 950);
          const particleRig = createRadiationBeltParticleRig(
            data.radius,
            resolvedBelt.innerScale,
            resolvedBelt.outerScale,
            resolvedBelt.color,
            resolvedBelt.intensity,
            particleCount,
          );
          tiltGroup.add(particleRig.points);
          this.radiationParticleRigs.push(particleRig);
          this.systemDisposables.push(() => particleRig.dispose());
        }

        // Major Orbiting Moons
        const moons: MoonRuntime[] = [];
        if (data.moons && data.moons.length > 0) {
          for (const mData of data.moons) {
            const orbitGroup = new THREE.Group();
            orbitGroup.rotation.z = THREE.MathUtils.degToRad(mData.inclinationDeg);
            orbitGroup.rotation.x = THREE.MathUtils.degToRad(mData.inclinationDeg * 0.35);
            if (mData.inEquatorialPlane) {
              tiltGroup.add(orbitGroup);
            } else {
              pivot.add(orbitGroup);
            }

            const moonTex = getMoonTex(mData.textureKind);
            const moonGeo = mData.irregular
              ? new THREE.DodecahedronGeometry(mData.radius, 1)
              : new THREE.SphereGeometry(mData.radius, 24, 18);
            const moonMat = new THREE.MeshStandardMaterial({
              map: moonTex.map,
              bumpMap: moonTex.bumpMap,
              bumpScale: mData.irregular ? 0.14 : 0.07,
              roughness: mData.textureKind === 'enceladus' || mData.textureKind === 'europa' ? 0.42 : 0.86,
              metalness: 0.04,
            });
            const moonMesh = new THREE.Mesh(moonGeo, moonMat);
            if (mData.irregular) {
              moonMesh.scale.set(1.24, 0.84, 0.96);
            }
            moonMesh.position.set(
              Math.cos(mData.initialAngle) * mData.orbitRadius,
              0,
              -Math.sin(mData.initialAngle) * mData.orbitRadius,
            );
            orbitGroup.add(moonMesh);

            this.systemDisposables.push(() => {
              moonGeo.dispose();
              moonMat.dispose();
            });

            // Mount visible 3D Artemis Lunar Space Station complex directly on Earth's Moon nearside
            if (mData.id === 'moon') {
              const stationMarker = createOrbitalLunarStationMarker();
              const phi = THREE.MathUtils.degToRad(90 - -18);
              const theta = THREE.MathUtils.degToRad(18 + 180);
              const normal = new THREE.Vector3(
                -Math.sin(phi) * Math.cos(theta),
                Math.cos(phi),
                Math.sin(phi) * Math.sin(theta),
              ).normalize();
              stationMarker.group.position.copy(normal).multiplyScalar(mData.radius * 0.995);
              stationMarker.group.quaternion.setFromUnitVectors(_up, normal);
              moonMesh.add(stationMarker.group);
              this.lunarStationMarkerObj = stationMarker.group;
              this.systemDisposables.push(() => stationMarker.dispose());
            }

            // Atmospheric rim glow for hazy moons like Titan
            if (mData.atmosphereColor) {
              const mAtmoGeo = new THREE.SphereGeometry(mData.radius * 1.13, 22, 16);
              const mAtmoMat = createAtmosphereMaterial(mData.atmosphereColor, 0.85);
              const mAtmo = new THREE.Mesh(mAtmoGeo, mAtmoMat);
              moonMesh.add(mAtmo);
              this.systemDisposables.push(() => {
                mAtmoGeo.dispose();
                mAtmoMat.dispose();
              });
            }

            // Delicate elliptical moon orbital path ring
            const mSegs = 72;
            const mEcc = mData.eccentricity ?? 0;
            const mSemiMinor = mData.orbitRadius * Math.sqrt(Math.max(0.05, 1 - mEcc * mEcc));
            const mPts: THREE.Vector3[] = [];
            for (let s = 0; s < mSegs; s++) {
              const a = (s / mSegs) * Math.PI * 2;
              mPts.push(
                new THREE.Vector3(
                  mData.orbitRadius * (Math.cos(a) - mEcc),
                  0,
                  -mSemiMinor * Math.sin(a),
                ),
              );
            }
            const mOrbitGeo = new THREE.BufferGeometry().setFromPoints(mPts);
            const mOrbitMat = new THREE.LineBasicMaterial({
              color: data.swatch,
              transparent: true,
              opacity: 0.24,
            });
            const mOrbitLine = new THREE.LineLoop(mOrbitGeo, mOrbitMat);
            mOrbitLine.visible = this.orbitsVisible;
            orbitGroup.add(mOrbitLine);
            this.systemDisposables.push(() => {
              mOrbitGeo.dispose();
              mOrbitMat.dispose();
            });

            moons.push({
              data: mData,
              orbitGroup,
              mesh: moonMesh,
              orbitLine: mOrbitLine,
              angle: mData.initialAngle,
              worldPos: new THREE.Vector3(),
              prevWorldPos: new THREE.Vector3(),
            });
          }
        }

        // Distant luminous "small body bulb" albedo glare sprite so far-away planets sparkle across deep space
        const bulbTex = createSoftGlowTexture();
        const bulbMat = new THREE.SpriteMaterial({
          map: bulbTex,
          color: new THREE.Color(data.swatch).lerp(new THREE.Color('#ffffff'), 0.35),
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const distantBulbSprite = new THREE.Sprite(bulbMat);
        distantBulbSprite.scale.setScalar(data.radius * 3.0);
        pivot.add(distantBulbSprite);
        this.systemDisposables.push(() => {
          bulbTex.dispose();
          bulbMat.dispose();
        });

        // True 3D Eccentric, Inclined & Periapsis-Rotated Orbital Path Ellipse
        let orbitLine: THREE.LineLoop | undefined;
        if (data.orbitRadius > 0) {
          const builtOrbit = createInclinedOrbitLine(
            data.orbitRadius,
            data.eccentricity ?? 0,
            data.orbitalInclinationDeg ?? 0,
            data.ascendingNodeDeg ?? 0,
            data.swatch,
            256,
            data.argumentOfPeriapsisDeg ?? 0,
          );
          orbitLine = builtOrbit.line;
          orbitLine.visible = this.orbitsVisible;
          this.systemRoot.add(orbitLine);
          this.systemDisposables.push(() => builtOrbit.dispose());
        }

        const rt: PlanetRuntime = {
          data,
          pivot,
          tiltGroup,
          mesh,
          clouds,
          atmoMat,
          cyclonicStormRig,
          distantBulbSprite,
          defaultAtmoIntensity,
          surfaceUniforms,
          ringMat,
          moons,
          orbitLine,
          angle: data.initialAngle,
          worldPos: new THREE.Vector3(),
          prevWorldPos: new THREE.Vector3(),
        };
        for (const m of moons) {
          this.moonMap.set(m.data.id, { moon: m, host: rt });
        }
        // Attach Earth's LEO / MEO / GEO / L2 satellite orbital system directly to Earth
        if (data.id === 'earth') {
          this.earthSatellites = createEarthSatelliteSystem(data.radius);
          pivot.add(this.earthSatellites.group);
          this.systemDisposables.push(() => this.earthSatellites?.dispose());
        }
        this.planets.push(rt);
        this.planetMap.set(data.id, rt);
        continue;
      }

      const sunRt: PlanetRuntime = {
        data,
        pivot,
        tiltGroup,
        mesh,
        moons: [],
        angle: 0,
        worldPos: new THREE.Vector3(0, 0, 0),
        prevWorldPos: new THREE.Vector3(0, 0, 0),
      };
      this.centralStar = sunRt;
      this.planets.push(sunRt);
      this.planetMap.set(data.id, sunRt);
    }
  }

  private buildAsteroidBelt(): void {
    // 1. Main Asteroid Belt (expanded across the wide Mars–Jupiter interplanetary gap)
    if (this.activeSystem.hasAsteroidBelt) {
      const innerR = this.activeSystem.asteroidInnerRadius ?? 1380;
      const outerR = this.activeSystem.asteroidOuterRadius ?? 1840;
      const count = 880;
      const geo = new THREE.DodecahedronGeometry(1.15, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.9,
        metalness: 0.12,
      });
      const inst = new THREE.InstancedMesh(geo, mat, count);
      const dummy = new THREE.Object3D();
      const col = new THREE.Color();

      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.24;
        const radius = innerR + Math.random() * (outerR - innerR);
        const y = (Math.random() - 0.5) * 42;
        dummy.position.set(Math.cos(angle) * radius, y, -Math.sin(angle) * radius);
        dummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
        const sx = 0.65 + Math.random() * 1.95;
        const sy = 0.5 + Math.random() * 1.45;
        const sz = 0.65 + Math.random() * 1.95;
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);

        const shade = 0.38 + Math.random() * 0.34;
        col.setRGB(shade * 1.06, shade * 0.98, shade * 0.9);
        inst.setColorAt(i, col);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      this.asteroids = inst;
      this.systemRoot.add(inst);

      this.systemDisposables.push(() => {
        geo.dispose();
        mat.dispose();
      });
    }

    // 2. Procedural Kuiper Belt Region Generator (spawns icy rocks outside Neptune's orbit)
    if (this.activeSystem.hasKuiperBelt) {
      this.generateKuiperBeltRegion(KUIPER_BELT_REGION_CONFIG);
    }

    // 3. Active Halley-Style Comet Generator (highly elliptical orbits + GPU trailing particle tail shader)
    if (this.activeSystem.hasComet) {
      this.generateHalleyCometField(HALLEY_STYLE_COMET_CATALOG);
    }
  }

  /**
   * Procedurally generates the icy Kuiper Belt region outside Neptune's orbit,
   * spawning multi-morphology icy boulders, bilobed contact binaries, cryo-shards, and frost dust.
   */
  public generateKuiperBeltRegion(
    config: KuiperBeltRegionConfig = KUIPER_BELT_REGION_CONFIG,
  ): KuiperBeltRig {
    if (this.kuiperBelt) {
      this.systemRoot.remove(this.kuiperBelt.group);
      this.kuiperBelt.dispose();
    }
    const safeInner = Math.max(SOL_SCALE_ANCHORS.NEPTUNE_RADIUS + 220, config.innerRadius);
    const rig = createKuiperBeltRegionRig({
      ...config,
      innerRadius: safeInner,
      outerRadius: Math.max(safeInner + 600, config.outerRadius),
    });
    this.kuiperBelt = rig;
    this.systemRoot.add(rig.group);
    this.systemDisposables.push(() => rig.dispose());
    return rig;
  }

  /**
   * Generates a field of active Halley-style comets with highly elliptical Keplerian orbits
   * and GPU trailing particle tail shaders that flare when diving into the inner Solar System.
   */
  public generateHalleyCometField(
    specs: CometOrbitalSpec[] = HALLEY_STYLE_COMET_CATALOG,
  ): HalleyCometRig[] {
    for (const existing of this.activeComets) {
      this.systemRoot.remove(existing.group);
      this.systemRoot.remove(existing.orbitLine);
      existing.dispose();
    }
    this.activeComets = [];
    this.halleyComet = undefined;

    for (const spec of specs) {
      this.spawnHalleyComet(spec);
    }
    return this.activeComets;
  }

  /**
   * Spawns a single active Halley-style comet into the live star system. Any omitted orbital
   * parameters are procedurally generated with high eccentricity (0.76..0.88) and steep inclination.
   */
  public spawnHalleyComet(overrides: Partial<CometOrbitalSpec> = {}): HalleyCometRig {
    const idx = this.activeComets.length;
    const proceduralSpec: CometOrbitalSpec = {
      id: overrides.id ?? `halley-gen-${idx + 1}`,
      name: overrides.name ?? `C/Halley-${idx + 1}`,
      semiMajorAxis: overrides.semiMajorAxis ?? 2100 + Math.random() * 1700,
      eccentricity: overrides.eccentricity ?? 0.76 + Math.random() * 0.12,
      inclinationDeg: overrides.inclinationDeg ?? (Math.random() < 0.65 ? 140 + Math.random() * 34 : 32 + Math.random() * 58),
      ascendingNodeDeg: overrides.ascendingNodeDeg ?? Math.random() * 360,
      argumentOfPeriapsisDeg: overrides.argumentOfPeriapsisDeg ?? Math.random() * 360,
      initialAngleRad: overrides.initialAngleRad ?? (Math.random() - 0.5) * 2.2,
      orbitDirection: overrides.orbitDirection ?? (Math.random() < 0.65 ? -1 : 1),
      orbitalRate: overrides.orbitalRate ?? 0.011 + Math.random() * 0.008,
      nucleusScale: overrides.nucleusScale ?? 0.85 + Math.random() * 0.45,
      ionColorHex: overrides.ionColorHex ?? '#a5f3fc',
      ionOuterColorHex: overrides.ionOuterColorHex ?? '#2563eb',
      dustColorHex: overrides.dustColorHex ?? '#fef3c7',
      dustOuterColorHex: overrides.dustOuterColorHex ?? '#d97706',
      innerFlareRadius: overrides.innerFlareRadius ?? 2650,
    };

    const rig = createHalleyCometRig(proceduralSpec);
    rig.setOrbitVisible(this.orbitsVisible);
    this.systemRoot.add(rig.group);
    this.systemRoot.add(rig.orbitLine);
    this.activeComets.push(rig);
    if (!this.halleyComet) {
      this.halleyComet = rig;
    }
    this.systemDisposables.push(() => rig.dispose());
    return rig;
  }

  private buildSpaceMissionsAndHeliosphere(): void {
    if (!this.activeSystem.hasHeliosphere) return;

    // 1. Heliosphere Bubble & Solar Wind Pulse System
    this.heliosphere = createHeliospherePulseSystem();
    this.heliosphere.setVisible(this.heliosphereVisible);
    this.systemRoot.add(this.heliosphere.group);
    this.systemDisposables.push(() => this.heliosphere?.dispose());

    // 2. Deep Space Human Probes (Parker, JWST, Psyche, Juno, New Horizons, Pioneer 10, Voyager 2, Voyager 1)
    for (const pData of DEEP_SPACE_PROBES) {
      const rig = createDeepSpaceProbeRig(pData);
      this.systemRoot.add(rig.group);
      this.systemRoot.add(rig.trajectoryLine);
      this.deepSpaceProbes.push(rig);
      this.probeMap.set(pData.id, rig);
      this.systemDisposables.push(() => rig.dispose());
    }
  }

  private buildWarpStreaks(): void {
    const count = 110;
    const positions = new Float32Array(count * 6);
    this.warpOffsets = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 4 + Math.random() * 24;
      this.warpOffsets[i * 3] = Math.cos(ang) * rad;
      this.warpOffsets[i * 3 + 1] = Math.sin(ang) * rad;
      this.warpOffsets[i * 3 + 2] = -Math.random() * 90;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.warpStreakMat = new THREE.LineBasicMaterial({
      color: 0x9be8ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.warpStreaks = new THREE.LineSegments(geo, this.warpStreakMat);
    this.warpStreaks.frustumCulled = false;
    this.scene.add(this.warpStreaks);
    this.disposables.push(() => {
      geo.dispose();
      this.warpStreakMat.dispose();
    });
  }

  private updatePlanetPositions(dt: number, elapsed: number): void {
    this.boilingSun?.update(elapsed, dt, this.shuttlePos);

    // Keep planets, moons & the colossal Space City moving smoothly in live orbits!
    const orbitTimeScale = 0.45;
    this.spaceCity?.update(elapsed, dt, orbitTimeScale, this.shuttlePos);
    for (const p of this.planets) {
      p.prevWorldPos.copy(p.worldPos);
      if (p.data.orbitRadius > 0) {
        const ecc = p.data.eccentricity ?? 0;
        const orbitDir = p.data.orbitDirection ?? 1; // +1 = non-clockwise/counterclockwise prograde, -1 = retrograde
        // Kepler's Second Law approximation: faster at perihelion, slower at aphelion
        const rFactor = Math.max(0.45, 1 - ecc * Math.cos(p.angle));
        p.angle += orbitDir * ((Math.abs(p.data.orbitSpeed) * dt * orbitTimeScale) / (rFactor * rFactor));
        evaluateEllipticalOrbitPoint(
          p.data.orbitRadius,
          ecc,
          p.data.orbitalInclinationDeg ?? 0,
          p.data.ascendingNodeDeg ?? 0,
          p.angle,
          p.pivot.position,
          p.data.argumentOfPeriapsisDeg ?? 0,
        );
      }
      p.worldPos.copy(p.pivot.position);
      if (dt === 0) {
        p.prevWorldPos.copy(p.worldPos);
      }

      // Fade in tiny luminous planet "bulb" glare at vast interplanetary distances, fade out on approach
      if (p.distantBulbSprite) {
        const camDist = this.camera.position.distanceTo(p.worldPos);
        const fadeInStart = p.data.radius * 18;
        const fadeInFull = p.data.radius * 68;
        const bulbOpacity = THREE.MathUtils.smoothstep(camDist, fadeInStart, fadeInFull) * 0.82;
        p.distantBulbSprite.material.opacity = bulbOpacity;
        p.distantBulbSprite.visible = bulbOpacity > 0.01;
        if (p.distantBulbSprite.visible) {
          const bulbSize = THREE.MathUtils.clamp(camDist * 0.018, p.data.radius * 2.1, 78);
          p.distantBulbSprite.scale.setScalar(bulbSize);
        }
      }

      // Authentic axial spin: positive = prograde counterclockwise, negative = retrograde (Venus, Uranus, Pluto)
      p.mesh.rotation.y += p.data.rotationSpeed * dt;
      if (p.clouds) {
        p.clouds.rotation.y += p.data.rotationSpeed * dt * 1.24;
      }
      if (p.surfaceUniforms) {
        p.surfaceUniforms.uPlanetCenter.value.copy(p.worldPos);
        p.surfaceUniforms.uTime.value = elapsed;
        if (p.data.rings) {
          _v1.set(0, 1, 0).applyQuaternion(p.tiltGroup.quaternion).normalize();
          p.surfaceUniforms.uRingNormal.value.copy(_v1);
        }
      }
      if (p.atmoMat || p.cyclonicStormRig) {
        if (p.worldPos.lengthSq() > 0.0001) {
          _v2.copy(p.worldPos).negate().normalize();
        } else {
          _v2.set(1, 0, 0);
        }
        if (p.atmoMat) {
          p.atmoMat.uniforms.uTime.value = elapsed;
          p.atmoMat.uniforms.uSunDir.value.copy(_v2);
        }
        if (p.cyclonicStormRig) {
          p.cyclonicStormRig.update(elapsed, dt, _v2);
        }
      }
      if (p.ringMat) {
        p.ringMat.uniforms.uPlanetCenter.value.copy(p.worldPos);
        p.ringMat.uniforms.uTime.value = elapsed;
      }
      if (p.moons.length > 0) {
        const moonTimeScale = 0.72;
        for (const m of p.moons) {
          m.prevWorldPos.copy(m.worldPos);
          const mDir = m.data.orbitDirection ?? (m.data.orbitSpeed < 0 ? -1 : 1);
          const mEcc = m.data.eccentricity ?? 0;
          const mRFactor = Math.max(0.6, 1 - mEcc * Math.cos(m.angle));
          m.angle += mDir * ((Math.abs(m.data.orbitSpeed) * dt * moonTimeScale) / (mRFactor * mRFactor));
          const mSemiMinor = m.data.orbitRadius * Math.sqrt(Math.max(0.05, 1 - mEcc * mEcc));
          // Non-clockwise prograde (+1) or retrograde (-1) elliptical moon motion
          m.mesh.position.set(
            m.data.orbitRadius * (Math.cos(m.angle) - mEcc),
            0,
            -mSemiMinor * Math.sin(m.angle),
          );
          m.mesh.rotation.y += dt * (m.data.irregular ? 0.6 : 0.32);
        }
        if (dt === 0) {
          p.pivot.updateMatrixWorld(true);
          for (const m of p.moons) {
            m.mesh.getWorldPosition(m.worldPos);
            m.prevWorldPos.copy(m.worldPos);
          }
        }
      }
    }

    // Co-move docked shuttle & camera smoothly with the live orbiting host planet or moon (zero lag/jitter)
    if (dt > 0) {
      if (this.flightMode === 'orbit' && this.orbitPlanet) {
        _v1.subVectors(this.orbitPlanet.worldPos, this.orbitPlanet.prevWorldPos);
        this.shuttlePos.add(_v1);
        this.camPos.add(_v1);
        this.camLook.add(_v1);
      } else if (this.flightMode === 'moon-orbit' && this.orbitMoon) {
        const { moon, host } = this.orbitMoon;
        host.pivot.updateMatrixWorld(true);
        moon.mesh.getWorldPosition(moon.worldPos);
        _v1.subVectors(moon.worldPos, moon.prevWorldPos);
        this.shuttlePos.add(_v1);
        this.camPos.add(_v1);
        this.camLook.add(_v1);
      }
    }

    // Counterclockwise Main Asteroid Belt & Outer Kuiper Belt drift, plus Active Halley-Style Comets
    if (this.asteroids) {
      this.asteroids.rotation.y += dt * 0.0045;
    }
    this.kuiperBelt?.update(dt);
    for (const comet of this.activeComets) {
      comet.update(dt, elapsed);
    }

    for (const aurora of this.auroraRigs) {
      aurora.update(elapsed);
    }
    for (const belt of this.radiationBeltRigs) {
      belt.update(elapsed);
    }
    for (const pRig of this.radiationParticleRigs) {
      pRig.update(elapsed);
    }

    this.earthSatellites?.update(dt);
    this.heliosphere?.update(elapsed);
    for (const probe of this.deepSpaceProbes) {
      probe.update(dt, elapsed);
    }
  }

  private updateWarpStreaks(dt: number, intensity: number): void {
    this.warpStreakMat.opacity = THREE.MathUtils.clamp(intensity * 0.72, 0, 0.72);
    this.warpStreaks.visible = intensity > 0.03;
    if (!this.warpStreaks.visible) return;

    this.warpStreaks.position.copy(this.shuttlePos);
    this.warpStreaks.quaternion.copy(this.shuttleQuat);

    const attr = this.warpStreaks.geometry.attributes.position as THREE.BufferAttribute;
    const count = this.warpOffsets.length / 3;
    const streakLen = 3 + intensity * 16;
    const speedZ = 45 + intensity * 170;

    for (let i = 0; i < count; i++) {
      let z = this.warpOffsets[i * 3 + 2] + speedZ * dt;
      if (z > 14) z = -90 - Math.random() * 20;
      this.warpOffsets[i * 3 + 2] = z;

      const x = this.warpOffsets[i * 3];
      const y = this.warpOffsets[i * 3 + 1];
      attr.setXYZ(i * 2, x, y, z);
      attr.setXYZ(i * 2 + 1, x, y, z - streakLen);
    }
    attr.needsUpdate = true;
  }

  // =========================================================================
  // PUBLIC CONTROLS FOR REACT HUD
  // =========================================================================
  private cleanupSurfaceWorld(): void {
    if (this.surfaceWorld) {
      this.surfaceWorld.dispose();
      this.surfaceWorld = null;
    }
  }

  private buildRouteLine(): void {
    const segments = 36;
    this.routePositions = new Float32Array(segments * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.routePositions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.routeLine = new THREE.Line(geo, mat);
    this.routeLine.visible = false;
    this.routeLine.frustumCulled = false;
    this.scene.add(this.routeLine);
    this.disposables.push(() => {
      geo.dispose();
      mat.dispose();
    });
  }

  private buildEarthGatewayStation(): void {
    const earth = this.planetMap.get('earth');
    if (!earth) return;
    const station = new THREE.Group();

    const hullMat = new THREE.MeshStandardMaterial({
      color: 0xdbe6f2,
      roughness: 0.35,
      metalness: 0.72,
    });
    const trussMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.55,
      metalness: 0.6,
    });
    const solarMat = new THREE.MeshStandardMaterial({
      color: 0x16386b,
      emissive: 0x0b254a,
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.75,
    });
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    // Habitat ring & central docking spine
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.11, 10, 24), hullMat);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.4, 12), hullMat);
    const truss = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.08), trussMat);
    station.add(ring, core, truss);

    for (const sx of [-1.05, 1.05]) {
      for (const sz of [-0.36, 0.36]) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.02, 0.28), solarMat);
        panel.position.set(sx, 0, sz);
        station.add(panel);
      }
    }

    const dockingBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), beaconMat);
    dockingBeacon.position.set(0, 0.76, 0);
    station.add(dockingBeacon);

    station.scale.setScalar(0.85);
    earth.pivot.add(station);
    this.gatewayStation = station;

    this.systemDisposables.push(() => {
      hullMat.dispose();
      trussMat.dispose();
      solarMat.dispose();
      beaconMat.dispose();
    });
  }

  private updateRouteLine(dest: THREE.Vector3 | null): void {
    if (!this.routeLine || !this.routePositions) return;
    if (!dest || this.flightMode === 'orbit' || this.flightMode === 'moon-orbit' || this.flightMode === 'surface') {
      this.routeLine.visible = false;
      return;
    }
    this.routeLine.visible = true;
    const count = this.routePositions.length / 3;
    const midX = (this.shuttlePos.x + dest.x) * 0.5;
    const midZ = (this.shuttlePos.z + dest.z) * 0.5;
    const arcY = (this.shuttlePos.y + dest.y) * 0.5 + Math.min(48, this.shuttlePos.distanceTo(dest) * 0.12);
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const omt = 1 - t;
      this.routePositions[i * 3] = omt * omt * this.shuttlePos.x + 2 * omt * t * midX + t * t * dest.x;
      this.routePositions[i * 3 + 1] = omt * omt * this.shuttlePos.y + 2 * omt * t * arcY + t * t * dest.y;
      this.routePositions[i * 3 + 2] = omt * omt * this.shuttlePos.z + 2 * omt * t * midZ + t * t * dest.z;
    }
    const attr = this.routeLine.geometry.attributes.position as THREE.BufferAttribute;
    attr.needsUpdate = true;
  }

  private computeTransitDuration(dist: number, baseScale = 1480): number {
    // Non-linear Warp Cruise velocity multiplier: ALWAYS displays full visible Warp Travel (never skipped!)
    const warpMul = this.shipPerf.warpSpeedMultiplier;
    const nonLinearWarpFactor = 1.0 + Math.log1p(dist / 360) * 0.72;
    const effectiveDist = dist / nonLinearWarpFactor;
    if (this.travelMode === 'assisted') {
      return THREE.MathUtils.clamp((4.4 + effectiveDist / (baseScale * 0.34)) / Math.pow(warpMul, 0.55), 4.2, 9.6);
    }
    if (this.travelMode === 'cruise') {
      const compSpeed = Math.max(1, Math.pow(this.cruiseCompression, 0.56));
      return THREE.MathUtils.clamp((6.4 + effectiveDist / (baseScale * 0.22)) / (compSpeed * Math.pow(warpMul, 0.5)), 3.2, 16.0);
    }
    // Warp Travel: 4.2s–8.2s continuous visible slipstream journey scaled smoothly to interplanetary distance
    return THREE.MathUtils.clamp((3.9 + Math.log1p(dist / 240) * 1.25) / Math.pow(warpMul, 0.45), 4.2, 8.2);
  }

  public setTravelMode(mode: TravelMode): void {
    this.travelMode = mode;
    this.emitTelemetry(true);
  }

  public setCruiseCompression(mult: CruiseCompression): void {
    this.cruiseCompression = mult;
    this.emitTelemetry(true);
  }

  public cancelAutopilot(): void {
    if (this.flightMode === 'autopilot') {
      this.flightMode = 'free';
      this.autopilotKind = null;
      this.autopilotTarget = null;
      this.autopilotMoonTarget = null;
      this.autopilotProbeTarget = null;
      this.manualWaypointTarget = null;
      this.manualWaypointName = null;
      this.manualWaypointId = null;
      this.speed = Math.min(this.speed, 18);
      this.emitTelemetry(true);
    } else if (this.manualWaypointTarget) {
      this.manualWaypointTarget = null;
      this.manualWaypointName = null;
      this.manualWaypointId = null;
      this.emitTelemetry(true);
    }
  }

  public applyShipConfiguration(
    perf: ComputedShipPerformance,
    survivalMode: boolean,
    fuelAvailable: number,
    onFuelBurn?: (amount: number) => void,
    onHullDamage?: (amount: number, sourceLabel: string) => void,
  ): void {
    this.shipPerf = perf;
    this.survivalMode = survivalMode;
    this.fuelAvailable = fuelAvailable;
    this.onFuelBurn = onFuelBurn;
    this.onHullDamage = onHullDamage;
    if (this.surfaceWorld) {
      this.surfaceWorld.setSuitTuning(
        survivalMode,
        perf.lifeSupportDrainMultiplier,
        perf.hazardDrainMultiplier,
        perf.scanRangeMeters,
      );
    }
  }

  public capturePhotoDataUrl(): string | null {
    try {
      if (this.flightMode === 'surface' && this.surfaceWorld) {
        this.renderer.render(this.surfaceWorld.scene, this.surfaceWorld.camera);
      } else {
        this.renderer.render(this.scene, this.camera);
      }
      this.audio.playChime('pin');
      return this.renderer.domElement.toDataURL('image/jpeg', 0.78);
    } catch {
      return null;
    }
  }

  public getSolarMapSnapshot(): SolarMapSnapshot {
    let targetX: number | null = null;
    let targetZ: number | null = null;
    if (this.autopilotTarget) {
      targetX = this.autopilotTarget.worldPos.x;
      targetZ = this.autopilotTarget.worldPos.z;
    } else if (this.autopilotMoonTarget) {
      targetX = this.autopilotMoonTarget.host.worldPos.x;
      targetZ = this.autopilotMoonTarget.host.worldPos.z;
    } else if (this.manualWaypointTarget) {
      targetX = this.manualWaypointTarget.x;
      targetZ = this.manualWaypointTarget.z;
    }
    _v1.copy(_fwd).applyQuaternion(this.shuttleQuat);
    return {
      systemId: this.activeSystem.id,
      systemName: this.activeSystem.name,
      shuttleX: this.shuttlePos.x,
      shuttleZ: this.shuttlePos.z,
      shuttleHeadingRad: Math.atan2(_v1.z, _v1.x),
      targetX,
      targetZ,
      maxOrbitRadius: this.activeSystem.maxOrbitRadius,
      comet: this.halleyComet
        ? {
            name: this.halleyComet.name,
            x: this.halleyComet.worldPos.x,
            z: this.halleyComet.worldPos.z,
          }
        : undefined,
      comets:
        this.activeComets.length > 0
          ? this.activeComets.map((c) => ({
              id: c.id,
              name: c.name,
              x: c.worldPos.x,
              z: c.worldPos.z,
              solarHeat: c.getSolarHeat(),
            }))
          : undefined,
      bodies: this.planets.map((p) => ({
        id: p.data.id,
        name: p.data.name,
        swatch: p.data.swatch,
        orbitRadius: p.data.orbitRadius,
        x: p.worldPos.x,
        z: p.worldPos.z,
      })),
    };
  }

  public dockAtEarthGateway(): void {
    this.flyToPlanet('earth');
    this.regionBanner = 'APPROACHING EARTH ORBITAL GATEWAY STATION';
    this.regionBannerUntil = this.clock.elapsedTime + 3.6;
    this.emitTelemetry(true);
  }

  public flyToPlanet(planetId: string, modeOverride?: TravelMode): void {
    const target = this.planetMap.get(planetId);
    if (!target) return;
    if (modeOverride) this.travelMode = modeOverride;

    this.cleanupSurfaceWorld();
    if (this.flightMode === 'orbit' && this.orbitPlanet === target) {
      return;
    }

    if (this.travelMode === 'manual') {
      this.orbitPlanet = null;
      this.orbitMoon = null;
      this.inspectProbe = null;
      this.flightMode = 'free';
      this.autopilotKind = null;
      this.manualWaypointTarget = target.worldPos.clone();
      this.manualWaypointName = target.data.name;
      this.manualWaypointId = target.data.id;
      this.regionBanner = `MANUAL COURSE PLOTTED → ${target.data.name.toUpperCase()}`;
      this.regionBannerUntil = this.clock.elapsedTime + 3.2;
      this.audio.playChime('pin');
      this.emitTelemetry(true);
      return;
    }

    this.orbitPlanet = null;
    this.orbitMoon = null;
    this.inspectProbe = null;
    this.manualWaypointTarget = null;
    this.manualWaypointName = null;
    this.manualWaypointId = null;
    this.autopilotKind = 'planet';
    this.autopilotTarget = target;
    this.autopilotMoonTarget = null;
    this.autopilotProbeTarget = null;
    this.autopilotStartPos.copy(this.shuttlePos);
    const dist = this.shuttlePos.distanceTo(target.worldPos);
    this.autopilotRemainingDist = dist;
    this.autopilotDuration = this.computeTransitDuration(dist, 1480);
    this.autopilotElapsed = 0;
    this.warpPhase = this.travelMode === 'warp' ? 'spooling' : 'cruising';
    this.warpSpoolFlash = this.travelMode === 'warp' ? 0.95 : 0.35;
    this.flightMode = 'autopilot';
    // Orient shuttle promptly toward destination and seat chase camera behind hull so Warp Travel is immediately visible
    _v1.subVectors(target.worldPos, this.shuttlePos);
    if (_v1.lengthSq() > 0.01) {
      _v2.copy(this.shuttlePos).add(_v1.normalize());
      _m1.lookAt(this.shuttlePos, _v2, _up);
      this.shuttleQuat.setFromRotationMatrix(_m1);
      this.camPos.set(0, 2.5, 8.2).applyQuaternion(this.shuttleQuat).add(this.shuttlePos);
    }
    this.audio.playChime('launch');
    this.emitTelemetry(true);
  }

  public flyToMoon(moonId: string, modeOverride?: TravelMode): void {
    const entry = this.moonMap.get(moonId);
    if (!entry) return;
    if (modeOverride) this.travelMode = modeOverride;

    this.cleanupSurfaceWorld();
    if (this.flightMode === 'moon-orbit' && this.orbitMoon?.moon.data.id === moonId) {
      return;
    }

    entry.host.pivot.updateMatrixWorld(true);
    entry.moon.mesh.getWorldPosition(entry.moon.worldPos);

    if (this.travelMode === 'manual') {
      this.orbitPlanet = null;
      this.orbitMoon = null;
      this.inspectProbe = null;
      this.flightMode = 'free';
      this.autopilotKind = null;
      this.manualWaypointTarget = entry.moon.worldPos.clone();
      this.manualWaypointName = entry.moon.data.name;
      this.manualWaypointId = entry.moon.data.id;
      this.regionBanner = `MANUAL COURSE PLOTTED → ${entry.moon.data.name.toUpperCase()}`;
      this.regionBannerUntil = this.clock.elapsedTime + 3.2;
      this.audio.playChime('pin');
      this.emitTelemetry(true);
      return;
    }

    this.orbitPlanet = null;
    this.orbitMoon = null;
    this.inspectProbe = null;
    this.manualWaypointTarget = null;
    this.manualWaypointName = null;
    this.manualWaypointId = null;
    this.autopilotKind = 'moon';
    this.autopilotTarget = null;
    this.autopilotMoonTarget = entry;
    this.autopilotProbeTarget = null;
    this.autopilotStartPos.copy(this.shuttlePos);
    const dist = this.shuttlePos.distanceTo(entry.moon.worldPos);
    this.autopilotRemainingDist = dist;
    this.autopilotDuration = this.computeTransitDuration(dist, 1480);
    this.autopilotElapsed = 0;
    this.warpPhase = this.travelMode === 'warp' ? 'spooling' : 'cruising';
    this.warpSpoolFlash = this.travelMode === 'warp' ? 0.9 : 0.3;
    this.flightMode = 'autopilot';
    _v1.subVectors(entry.moon.worldPos, this.shuttlePos);
    if (_v1.lengthSq() > 0.01) {
      _v2.copy(this.shuttlePos).add(_v1.normalize());
      _m1.lookAt(this.shuttlePos, _v2, _up);
      this.shuttleQuat.setFromRotationMatrix(_m1);
      this.camPos.set(0, 2.5, 8.2).applyQuaternion(this.shuttleQuat).add(this.shuttlePos);
    }
    this.audio.playChime('launch');
    this.emitTelemetry(true);
  }

  public flyToProbe(probeId: string): void {
    const rig = this.probeMap.get(probeId);
    if (!rig) return;

    this.cleanupSurfaceWorld();
    if (this.flightMode === 'probe-inspect' && this.inspectProbe === rig) {
      return;
    }

    this.orbitPlanet = null;
    this.orbitMoon = null;
    this.inspectProbe = null;
    this.autopilotKind = 'probe';
    this.autopilotTarget = null;
    this.autopilotMoonTarget = null;
    this.autopilotProbeTarget = rig;
    this.autopilotStartPos.copy(this.shuttlePos);
    const dist = this.shuttlePos.distanceTo(rig.worldPos);
    this.autopilotDuration = THREE.MathUtils.clamp(1.25 + dist / 170, 1.35, 3.4);
    this.autopilotElapsed = 0;
    this.flightMode = 'autopilot';
    this.audio.playChime('launch');
    this.emitTelemetry(true);
  }

  public flyToHeliosphereOverview(): void {
    if (!this.heliosphere) {
      this.switchStarSystem('sol', true);
    }
    if (!this.heliosphere) return;
    this.cleanupSurfaceWorld();
    this.heliosphereVisible = true;
    this.heliosphere.setVisible(true);
    this.heliosphere.triggerBurst(this.clock.elapsedTime);

    this.orbitPlanet = null;
    this.orbitMoon = null;
    this.inspectProbe = null;
    this.autopilotKind = 'overview';
    this.autopilotTarget = null;
    this.autopilotMoonTarget = null;
    this.autopilotProbeTarget = null;
    this.autopilotStartPos.copy(this.shuttlePos);
    this.autopilotDuration = 2.4;
    this.autopilotElapsed = 0;
    this.flightMode = 'autopilot';
    this.audio.playChime('launch');
    this.emitTelemetry(true);
  }

  public flyToHeliopause(): void {
    if (!this.heliosphere) {
      this.switchStarSystem('sol', true);
    }
    if (!this.heliosphere) return;
    this.cleanupSurfaceWorld();
    this.heliosphereVisible = true;
    this.heliosphere.setVisible(true);
    this.heliosphere.triggerBurst(this.clock.elapsedTime);

    this.orbitPlanet = null;
    this.orbitMoon = null;
    this.inspectProbe = null;
    this.autopilotKind = 'heliopause';
    this.autopilotTarget = null;
    this.autopilotMoonTarget = null;
    this.autopilotProbeTarget = null;
    this.autopilotStartPos.copy(this.shuttlePos);
    const dist = this.shuttlePos.distanceTo(this.heliosphere.heliopausePos);
    this.autopilotDuration = THREE.MathUtils.clamp(1.7 + dist / 1850, 1.9, 4.4);
    this.autopilotElapsed = 0;
    this.flightMode = 'autopilot';
    this.audio.playChime('launch');
    this.emitTelemetry(true);
  }

  public flyToInterstellarSpace(): void {
    if (!this.heliosphere) {
      this.switchStarSystem('sol', true);
    }
    if (!this.heliosphere) return;
    this.cleanupSurfaceWorld();
    this.heliosphereVisible = true;
    this.heliosphere.setVisible(true);
    this.heliosphere.triggerBurst(this.clock.elapsedTime);

    this.orbitPlanet = null;
    this.orbitMoon = null;
    this.inspectProbe = null;
    this.autopilotKind = 'interstellar';
    this.autopilotTarget = null;
    this.autopilotMoonTarget = null;
    this.autopilotProbeTarget = null;
    this.autopilotStartPos.copy(this.shuttlePos);
    this.autopilotDuration = 2.8;
    this.autopilotElapsed = 0;
    this.flightMode = 'autopilot';
    this.audio.playChime('launch');
    this.emitTelemetry(true);
  }

  public enterOrbit(planetId: string): void {
    const target = this.planetMap.get(planetId);
    if (!target) return;
    this.cleanupSurfaceWorld();
    this.autopilotKind = null;
    this.autopilotTarget = null;
    this.autopilotMoonTarget = null;
    this.autopilotProbeTarget = null;
    this.orbitMoon = null;
    this.inspectProbe = null;
    this.orbitPlanet = target;
    this.flightMode = 'orbit';
    this.warpCruiseMultiplier = 1.0;
    this.inspectYawOffset = 0;
    this.inspectPitchOffset = target.data.rings ? 0.28 : 0.16;
    this.visitedSet.add(target.data.id);

    _v1.subVectors(this.shuttlePos, target.worldPos);
    this.orbitTheta = Math.atan2(_v1.z, _v1.x);
    this.audio.playChime('arrive');
    this.emitTelemetry(true);
  }

  public enterMoonOrbit(moonId: string): void {
    const entry = this.moonMap.get(moonId);
    if (!entry) return;
    this.cleanupSurfaceWorld();
    this.autopilotKind = null;
    this.autopilotTarget = null;
    this.autopilotMoonTarget = null;
    this.autopilotProbeTarget = null;
    this.orbitPlanet = null;
    this.inspectProbe = null;
    this.orbitMoon = entry;
    this.flightMode = 'moon-orbit';
    this.warpCruiseMultiplier = 1.0;
    this.inspectYawOffset = 0.25;
    this.inspectPitchOffset = 0.18;
    this.visitedSet.add(entry.host.data.id);

    entry.host.pivot.updateMatrixWorld(true);
    entry.moon.mesh.getWorldPosition(entry.moon.worldPos);
    _v1.subVectors(this.shuttlePos, entry.moon.worldPos);
    this.orbitTheta = Math.atan2(_v1.z, _v1.x);
    this.audio.playChime('arrive');
    this.emitTelemetry(true);
  }

  public enterProbeInspect(probeId: string): void {
    const rig = this.probeMap.get(probeId);
    if (!rig) return;
    this.cleanupSurfaceWorld();
    this.autopilotKind = null;
    this.autopilotTarget = null;
    this.autopilotMoonTarget = null;
    this.autopilotProbeTarget = null;
    this.orbitPlanet = null;
    this.orbitMoon = null;
    this.inspectProbe = rig;
    this.flightMode = 'probe-inspect';
    this.warpCruiseMultiplier = 1.0;
    this.inspectYawOffset = 0.45;
    this.inspectPitchOffset = 0.22;
    this.audio.playChime('arrive');
    this.emitTelemetry(true);
  }

  public landOnActivePlanet(siteIndex?: number): void {
    if (!this.orbitPlanet || !this.orbitPlanet.data.landable) return;
    const planet = this.orbitPlanet.data;
    const tunedAtmo = this.orbitPlanet.surfaceUniforms?.uAtmoDensity.value;
    const liveSunAU = Math.max(0.35, this.computeHeliocentricAU(this.orbitPlanet.worldPos.length()));
    this.cleanupSurfaceWorld();
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.surfaceWorld = new MoonSurfaceWorld(
      resolvePlanetLandingTarget(planet, liveSunAU, siteIndex),
      w / h,
      maxAniso,
      this.scene.environment,
    );
    this.surfaceWorld.setSuitTuning(
      this.survivalMode,
      this.shipPerf.lifeSupportDrainMultiplier,
      this.shipPerf.hazardDrainMultiplier,
      this.shipPerf.scanRangeMeters,
    );
    if (typeof tunedAtmo === 'number' && Math.abs(tunedAtmo - planet.atmosphericDensity) > 0.005) {
      this.surfaceWorld.setAtmosphericDensity(tunedAtmo);
    }
    if (this.customCharacterAsset) {
      void this.surfaceWorld
        .applyCustomCharacter(
          this.customCharacterAsset.buffer,
          this.customCharacterAsset.yawOffsetDeg,
          this.customCharacterAsset.scaleMultiplier,
        )
        .catch(() => {
          // Keep default EMU astronaut if stored binary fails to parse
        });
    }
    this.descentShuttleScale = 1.02;
    this.flightMode = 'surface';
    this.audio.playChime('launch');
    this.emitTelemetry(true);
  }

  public async setCustomCharacterAsset(
    asset: StoredCharacterAsset,
  ): Promise<DetectedAnimationClips | null> {
    this.customCharacterAsset = asset;
    if (this.surfaceWorld) {
      return await this.surfaceWorld.applyCustomCharacter(
        asset.buffer,
        asset.yawOffsetDeg,
        asset.scaleMultiplier,
      );
    }
    return null;
  }

  public updateCustomCharacterTransform(yawOffsetDeg: number, scaleMultiplier: number): void {
    if (this.customCharacterAsset) {
      this.customCharacterAsset = {
        ...this.customCharacterAsset,
        yawOffsetDeg,
        scaleMultiplier,
      };
    }
    this.surfaceWorld?.updateCustomCharacterTransform(yawOffsetDeg, scaleMultiplier);
  }

  public clearCustomCharacterAsset(): void {
    this.customCharacterAsset = null;
    this.surfaceWorld?.clearCustomCharacter();
  }

  public toggleSurfaceEvaCamera(): EvaCameraMode | null {
    if (this.flightMode !== 'surface' || !this.surfaceWorld) return null;
    const mode = this.surfaceWorld.toggleEvaCamera();
    this.audio.playChime('pin');
    this.emitTelemetry(true);
    return mode;
  }

  public toggleSurfaceRover(): boolean {
    if (this.flightMode !== 'surface' || !this.surfaceWorld) return false;
    const driving = this.surfaceWorld.toggleRover();
    this.audio.playChime(driving ? 'launch' : 'pin');
    this.emitTelemetry(true);
    return driving;
  }

  public triggerSurfaceScan(): SurfaceScannableSummary | null {
    if (this.flightMode !== 'surface' || !this.surfaceWorld) return null;
    const hit = this.surfaceWorld.triggerScan();
    this.audio.playChime(hit ? 'arrive' : 'pin');
    this.emitTelemetry(true);
    return hit;
  }

  public getSurfaceCollectable(): SurfaceScannableSummary | null {
    if (this.flightMode !== 'surface' || !this.surfaceWorld) return null;
    return this.surfaceWorld.getCollectableTarget();
  }

  public restoreSurfaceSuit(): void {
    this.surfaceWorld?.restoreSuit();
    this.emitTelemetry(true);
  }

  public setSurfaceSolarTime(hours: number): void {
    if (this.flightMode !== 'surface' || !this.surfaceWorld) return;
    this.surfaceWorld.setSolarTime(hours);
    this.emitTelemetry(true);
  }

  public toggleSurfaceDayCycle(): void {
    if (this.flightMode !== 'surface' || !this.surfaceWorld) return;
    this.surfaceWorld.toggleDayCyclePaused();
    this.emitTelemetry(true);
  }

  public setActiveAtmosphericDensity(density: number): void {
    const clamped = THREE.MathUtils.clamp(density, 0, 1);
    if (this.flightMode === 'surface' && this.surfaceWorld) {
      this.surfaceWorld.setAtmosphericDensity(clamped);
      if (this.orbitPlanet?.surfaceUniforms) {
        this.applyPlanetAtmosphericDensity(this.orbitPlanet, clamped);
      }
      this.emitTelemetry(true);
      return;
    }
    if (this.flightMode === 'orbit' && this.orbitPlanet) {
      this.applyPlanetAtmosphericDensity(this.orbitPlanet, clamped);
      this.emitTelemetry(true);
    }
  }

  public resetActiveAtmosphericDensity(): void {
    if (this.flightMode === 'surface' && this.surfaceWorld) {
      this.surfaceWorld.resetAtmosphericDensity();
      if (this.orbitPlanet) {
        this.applyPlanetAtmosphericDensity(this.orbitPlanet, this.orbitPlanet.data.atmosphericDensity);
      }
      this.emitTelemetry(true);
      return;
    }
    if (this.flightMode === 'orbit' && this.orbitPlanet) {
      this.applyPlanetAtmosphericDensity(this.orbitPlanet, this.orbitPlanet.data.atmosphericDensity);
      this.emitTelemetry(true);
    }
  }

  private applyPlanetAtmosphericDensity(planet: PlanetRuntime, density: number): void {
    const clamped = THREE.MathUtils.clamp(density, 0, 1);
    if (planet.surfaceUniforms) {
      planet.surfaceUniforms.uAtmoDensity.value = clamped;
    }
    if (planet.atmoMat) {
      const baseInt = planet.defaultAtmoIntensity ?? 0.55;
      const scaled = clamped < 0.04 ? 0 : Math.max(0.18, Math.min(1.0, baseInt * 0.4 + clamped * 0.72));
      planet.atmoMat.uniforms.uIntensity.value = scaled;
    }
  }

  public landOnActiveMoon(siteIndex?: number): void {
    if (!this.orbitMoon) return;
    const { moon, host } = this.orbitMoon;
    host.pivot.updateMatrixWorld(true);
    moon.mesh.getWorldPosition(moon.worldPos);
    const liveSunAU = Math.max(0.35, this.computeHeliocentricAU(moon.worldPos.length()));
    this.cleanupSurfaceWorld();
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.surfaceWorld = new MoonSurfaceWorld(
      resolveMoonLandingTarget(moon.data, host.data, liveSunAU, siteIndex),
      w / h,
      maxAniso,
      this.scene.environment,
    );
    this.surfaceWorld.setSuitTuning(
      this.survivalMode,
      this.shipPerf.lifeSupportDrainMultiplier,
      this.shipPerf.hazardDrainMultiplier,
      this.shipPerf.scanRangeMeters,
    );
    if (this.customCharacterAsset) {
      void this.surfaceWorld
        .applyCustomCharacter(
          this.customCharacterAsset.buffer,
          this.customCharacterAsset.yawOffsetDeg,
          this.customCharacterAsset.scaleMultiplier,
        )
        .catch(() => {
          // Keep default EMU astronaut if stored binary fails to parse
        });
    }
    this.descentShuttleScale = 1.02;
    this.flightMode = 'surface';
    this.audio.playChime('launch');
    this.emitTelemetry(true);
  }

  public launchFromSurface(): void {
    if (this.flightMode !== 'surface') return;
    if (this.surfaceWorld) {
      if (this.surfaceWorld.getPhase() === 'launching') return;
      this.surfaceWorld.beginLaunch();
      this.audio.playChime('launch');
      this.emitTelemetry(true);
      return;
    }
    const activeMoonId = this.orbitMoon?.moon.data.id;
    const activePlanetId = this.orbitPlanet?.data.id;
    if (activeMoonId && this.moonMap.has(activeMoonId)) {
      this.enterMoonOrbit(activeMoonId);
    } else if (activePlanetId && this.planetMap.has(activePlanetId)) {
      this.enterOrbit(activePlanetId);
    } else {
      this.departOrbit();
    }
  }

  public skipSurfaceDescent(): void {
    if (this.flightMode !== 'surface' || !this.surfaceWorld) return;
    if (this.surfaceWorld.getPhase() !== 'descending') return;
    this.surfaceWorld.skipDescentToSurface();
    if (this.surfaceWorld.consumeLunarPadTouchdownEvent()) {
      this.audio.playLandingGearContact();
    } else {
      this.audio.playChime('arrive');
    }
    this.emitTelemetry(true);
  }

  public teleportSurfaceSite(index: number): void {
    if (this.flightMode !== 'surface' || !this.surfaceWorld) return;
    this.surfaceWorld.teleportToSite(index);
    this.audio.playChime('pin');
    this.emitTelemetry(true);
  }

  public departOrbit(): void {
    if (this.flightMode === 'surface') {
      this.launchFromSurface();
      return;
    }
    if (this.flightMode === 'free') return;
    this.flightMode = 'free';
    this.autopilotKind = null;
    this.autopilotTarget = null;
    this.autopilotMoonTarget = null;
    this.autopilotProbeTarget = null;
    this.orbitPlanet = null;
    this.orbitMoon = null;
    this.inspectProbe = null;
    this.speed = Math.max(this.speed, 22);
    this.audio.playChime('launch');
    this.emitTelemetry(true);
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.emitTelemetry(true);
  }

  public toggleCameraMode(): CameraMode {
    this.cameraMode = this.cameraMode === 'chase' ? 'cockpit' : 'chase';
    this.emitTelemetry(true);
    return this.cameraMode;
  }

  public setOrbitsVisible(visible: boolean): void {
    this.orbitsVisible = visible;
    for (const p of this.planets) {
      if (p.orbitLine) p.orbitLine.visible = visible;
      for (const m of p.moons) {
        if (m.orbitLine) m.orbitLine.visible = visible;
      }
    }
    this.spaceCity?.setOrbitLineVisible(visible);
    if (this.routeLine && !visible) {
      this.routeLine.visible = false;
    }
    for (const comet of this.activeComets) {
      comet.setOrbitVisible(visible);
    }
    for (const pr of this.deepSpaceProbes) {
      pr.trajectoryLine.visible = visible && this.satellitesVisible;
    }
  }

  public setSatellitesVisible(visible: boolean): void {
    this.satellitesVisible = visible;
    this.earthSatellites?.setVisible(visible);
    for (const pr of this.deepSpaceProbes) {
      pr.group.visible = visible;
      pr.trajectoryLine.visible = visible && this.orbitsVisible;
    }
    this.emitTelemetry(true);
  }

  public highlightEarthShell(shellId: 'leo' | 'meo' | 'geo' | 'l2' | null): void {
    this.earthSatellites?.highlightShell(shellId);
  }

  public setHeliosphereVisible(visible: boolean): void {
    this.heliosphereVisible = visible;
    this.heliosphere?.setVisible(visible);
    if (visible) {
      this.heliosphere?.triggerBurst(this.clock.elapsedTime);
    }
  }

  public triggerHeliospherePulse(): void {
    if (!this.heliosphere) return;
    if (!this.heliosphereVisible) {
      this.heliosphereVisible = true;
      this.heliosphere.setVisible(true);
    }
    this.heliosphere.triggerBurst(this.clock.elapsedTime);
    this.audio.playChime('pin');
  }

  public toggleAudio(): boolean {
    return this.audio.toggle();
  }

  public playPinChime(): void {
    this.audio.playChime('pin');
  }

  public setVirtualInput(key: keyof FlightInputState, active: boolean): void {
    this.input[key] = active;
    if (
      active &&
      this.flightMode !== 'free' &&
      this.flightMode !== 'surface' &&
      (key === 'forward' || key === 'boost')
    ) {
      this.departOrbit();
    }
  }

  public focusSurfacePin(lat: number, lon: number): void {
    const activeMesh =
      this.flightMode === 'orbit'
        ? this.orbitPlanet?.mesh
        : this.flightMode === 'moon-orbit'
          ? this.orbitMoon?.moon.mesh
          : null;
    if (!activeMesh) return;
    const phi = THREE.MathUtils.degToRad(90 - lat);
    const theta = THREE.MathUtils.degToRad(lon + 180);
    _v1.set(
      -Math.sin(phi) * Math.cos(theta),
      Math.cos(phi),
      Math.sin(phi) * Math.sin(theta),
    );
    _v1.applyQuaternion(activeMesh.getWorldQuaternion(_q1)).normalize();
    this.inspectYawOffset = Math.atan2(_v1.x, _v1.z);
    this.inspectPitchOffset = THREE.MathUtils.clamp(THREE.MathUtils.degToRad(lat) * 0.48, -0.45, 0.52);
  }

  // =========================================================================
  // INPUT HANDLERS
  // =========================================================================
  private handleKeyDown(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const code = e.code;
    if (code === 'KeyW' || code === 'ArrowUp') {
      this.input.forward = true;
      if (this.flightMode === 'orbit' || this.flightMode === 'moon-orbit' || this.flightMode === 'probe-inspect') {
        this.departOrbit();
      }
    } else if (code === 'KeyS' || code === 'ArrowDown') {
      this.input.backward = true;
    } else if (code === 'KeyA' || code === 'ArrowLeft') {
      this.input.yawLeft = true;
    } else if (code === 'KeyD' || code === 'ArrowRight') {
      this.input.yawRight = true;
    } else if (code === 'KeyQ') {
      this.input.pitchUp = true;
    } else if (code === 'KeyE') {
      this.input.pitchDown = true;
    } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
      this.input.boost = true;
      if (this.flightMode === 'orbit' || this.flightMode === 'moon-orbit' || this.flightMode === 'probe-inspect') {
        this.departOrbit();
      }
    } else if (code === 'Space') {
      e.preventDefault();
      this.input.brake = true;
    } else if (code === 'KeyC') {
      if (this.flightMode !== 'surface') this.toggleCameraMode();
    } else if (code === 'KeyL') {
      if (this.flightMode === 'moon-orbit') {
        this.landOnActiveMoon();
      } else if (this.flightMode === 'orbit' && this.orbitPlanet?.data.landable) {
        this.landOnActivePlanet();
      }
    } else if (code === 'KeyF') {
      if (this.flightMode === 'surface') {
        this.launchFromSurface();
      } else if (this.flightMode === 'moon-orbit') {
        this.landOnActiveMoon();
      } else if (this.flightMode === 'orbit' || this.flightMode === 'probe-inspect') {
        this.departOrbit();
      } else {
        const nearMoon = this.findNearestMoon();
        if (nearMoon && nearMoon.dist < nearMoon.moon.data.radius * 7.5 + 8.5) {
          this.enterMoonOrbit(nearMoon.moon.data.id);
        } else {
          const near = this.findNearestBody();
          if (near && near.dist < near.planet.data.radius * 6.5 + 16) {
            this.enterOrbit(near.planet.data.id);
          }
        }
      }
    } else if (code === 'Escape') {
      if (this.flightMode === 'surface') this.launchFromSurface();
      else if (this.flightMode !== 'free') this.departOrbit();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    const code = e.code;
    if (code === 'KeyW' || code === 'ArrowUp') this.input.forward = false;
    else if (code === 'KeyS' || code === 'ArrowDown') this.input.backward = false;
    else if (code === 'KeyA' || code === 'ArrowLeft') this.input.yawLeft = false;
    else if (code === 'KeyD' || code === 'ArrowRight') this.input.yawRight = false;
    else if (code === 'KeyQ') this.input.pitchUp = false;
    else if (code === 'KeyE') this.input.pitchDown = false;
    else if (code === 'ShiftLeft' || code === 'ShiftRight') this.input.boost = false;
    else if (code === 'Space') this.input.brake = false;
  }

  private handlePointerDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    this.pointerDown = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.pointerDown) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    if (this.flightMode === 'surface' && this.surfaceWorld) {
      this.surfaceWorld.lookDelta(dx, dy);
    } else if (
      this.flightMode === 'orbit' ||
      this.flightMode === 'moon-orbit' ||
      this.flightMode === 'probe-inspect'
    ) {
      this.inspectYawOffset -= dx * 0.0055;
      this.inspectPitchOffset = THREE.MathUtils.clamp(
        this.inspectPitchOffset + dy * 0.0045,
        -0.65,
        0.72,
      );
    } else if (this.flightMode === 'free') {
      this.dragYawImpulse -= dx * 0.0045;
      this.dragPitchImpulse -= dy * 0.0038;
    }
  }

  private handlePointerUp(): void {
    this.pointerDown = false;
  }

  private findNearestBody(): { planet: PlanetRuntime; dist: number } | null {
    let best: PlanetRuntime | null = null;
    let bestDist = Infinity;
    for (const p of this.planets) {
      const d = this.shuttlePos.distanceTo(p.worldPos) - p.data.radius;
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best ? { planet: best, dist: Math.max(0, bestDist) } : null;
  }

  private findNearestMoon(): { moon: MoonRuntime; host: PlanetRuntime; dist: number } | null {
    let best: { moon: MoonRuntime; host: PlanetRuntime } | null = null;
    let bestDist = Infinity;
    for (const p of this.planets) {
      if (p.moons.length === 0) continue;
      // Fast reject if shuttle is far from this planet's entire moon system
      if (this.shuttlePos.distanceTo(p.worldPos) > 95) continue;
      p.pivot.updateMatrixWorld(true);
      for (const m of p.moons) {
        m.mesh.getWorldPosition(m.worldPos);
        const d = this.shuttlePos.distanceTo(m.worldPos) - m.data.radius;
        if (d < bestDist) {
          bestDist = d;
          best = { moon: m, host: p };
        }
      }
    }
    return best ? { moon: best.moon, host: best.host, dist: Math.max(0, bestDist) } : null;
  }

  // =========================================================================
  // MAIN SIMULATION LOOP
  // =========================================================================
  private stepFlight(dt: number, elapsed: number): void {
    this.constellationsDome?.update(elapsed, this.highlightedConstellationId);

    if (this.flightMode === 'interstellar-dive' && this.diveTargetSystem) {
      this.diveElapsed += dt;
      const tRaw = Math.min(1, this.diveElapsed / this.diveDuration);

      let targetWarp = 1.0;
      let targetFlash = 0;

      if (tRaw < 0.2) {
        // Stage 1: Align straight toward the destination constellation & ignite overspeed dive
        this.divePhase = 'aligning';
        const p = THREE.MathUtils.smoothstep(tRaw, 0, 0.2);
        _v1.copy(this.shuttlePos).addScaledVector(this.diveDirection, 400);
        _m1.lookAt(this.shuttlePos, _v1, _up);
        _q1.setFromRotationMatrix(_m1);
        this.shuttleQuat.slerp(_q1, 1 - Math.exp(-8.5 * dt));

        this.speed = THREE.MathUtils.lerp(180, 1650, p * p);
        this.shuttlePos.addScaledVector(this.diveDirection, this.speed * dt);
        targetWarp = 0.35 + p * 0.9;
        targetFlash = Math.sin((tRaw / 0.2) * Math.PI) * 0.92;
        this.bankAngle = THREE.MathUtils.damp(this.bankAngle, Math.sin(p * Math.PI) * 0.32, 6, dt);
      } else if (tRaw < 0.56) {
        // Stage 2: Overspeed Deep-Dive Hyperspace Corridor racing into interstellar void
        this.divePhase = 'deep-dive';
        const p = (tRaw - 0.2) / 0.36;
        _v1.copy(this.shuttlePos).addScaledVector(this.diveDirection, 600);
        _m1.lookAt(this.shuttlePos, _v1, _up);
        _q1.setFromRotationMatrix(_m1);
        this.shuttleQuat.slerp(_q1, 1 - Math.exp(-10 * dt));

        this.speed = THREE.MathUtils.lerp(1650, 9600, p * p);
        this.shuttlePos.addScaledVector(this.diveDirection, this.speed * dt);
        targetWarp = 1.28 + 0.08 * Math.sin(elapsed * 9.5);
        // Alcubierre hyperspace crest brightens right as we cross into the destination star system
        const crest = THREE.MathUtils.smoothstep(p, 0.78, 1.0);
        targetFlash = 0.22 + crest * 0.78;
        this.bankAngle = THREE.MathUtils.damp(this.bankAngle, Math.sin(elapsed * 2.2) * 0.14, 5, dt);
      } else {
        // Midpoint Hyperspace Transition into Destination Star System
        if (!this.diveSwapped) {
          this.diveSwapped = true;
          this.applyStarSystemSwap(this.diveTargetSystem.id, true);
          this.audio.playChime('launch');
        }

        // Update destination planet overlook live while diving in
        const spawnPlanet =
          this.planetMap.get(this.activeSystem.defaultSpawnPlanetId) ??
          this.planets.find((pl) => pl.data.orbitRadius > 0) ??
          this.planets[0];
        if (spawnPlanet) {
          const offsetDist = Math.max(20, spawnPlanet.data.radius * 3.1 + 10);
          this.diveEntryEndPos
            .copy(spawnPlanet.worldPos)
            .add(new THREE.Vector3(-offsetDist * 0.72, spawnPlanet.data.radius * 0.82 + 2.4, offsetDist * 0.68));
        }

        const entryNorm = THREE.MathUtils.clamp((tRaw - 0.56) / 0.44, 0, 1);
        // Fast overspeed entry plunge slowing smoothly into final orbital braking
        const easedEntry = 1 - Math.pow(1 - entryNorm, 2.75);

        _v3.lerpVectors(this.diveEntryStartPos, this.diveEntryEndPos, 0.5);
        _v3.y += 110 * (1 - entryNorm);

        const omt = 1 - easedEntry;
        _v4.set(0, 0, 0)
          .addScaledVector(this.diveEntryStartPos, omt * omt)
          .addScaledVector(_v3, 2 * omt * easedEntry)
          .addScaledVector(this.diveEntryEndPos, easedEntry * easedEntry);

        _v5.subVectors(_v4, this.shuttlePos);
        const stepDist = _v5.length();
        this.speed = dt > 0.0001 ? stepDist / dt : 0;
        this.shuttlePos.copy(_v4);

        if (entryNorm < 0.78 && stepDist > 0.05) {
          _v5.normalize();
          _v1.copy(this.shuttlePos).add(_v5);
          _m1.lookAt(this.shuttlePos, _v1, _up);
          _q1.setFromRotationMatrix(_m1);
          this.shuttleQuat.slerp(_q1, 1 - Math.exp(-9 * dt));
        } else if (spawnPlanet) {
          _m1.lookAt(this.shuttlePos, spawnPlanet.worldPos, _up);
          _q1.setFromRotationMatrix(_m1);
          this.shuttleQuat.slerp(_q1, 1 - Math.exp(-6.5 * dt));
        }

        if (tRaw < 0.86) {
          // Stage 3: Destination Solar System Entry Plunge
          this.divePhase = 'system-entry';
          const plungeP = (tRaw - 0.56) / 0.3;
          targetWarp = THREE.MathUtils.lerp(1.32, 0.72, plungeP);
          targetFlash = Math.max(0.14, (1 - THREE.MathUtils.smoothstep(plungeP, 0, 0.28)) * 0.9);
          this.bankAngle = THREE.MathUtils.damp(this.bankAngle, -0.22 * (1 - plungeP), 5, dt);
        } else {
          // Stage 4: Hyper-Brake & Orbital Capture
          this.divePhase = 'braking';
          const brakeP = THREE.MathUtils.smoothstep(tRaw, 0.86, 1.0);
          targetWarp = (1 - brakeP) * 0.72;
          targetFlash = Math.sin(brakeP * Math.PI) * 0.62;
          this.bankAngle = THREE.MathUtils.damp(this.bankAngle, 0, 6, dt);
        }
      }

      this.warpVisual = THREE.MathUtils.damp(this.warpVisual, targetWarp, 8.0, dt);
      this.warpSpoolFlash = THREE.MathUtils.damp(this.warpSpoolFlash, targetFlash, 7.5, dt);
      this.warpCruiseMultiplier = Number((12 + this.warpVisual * 48).toFixed(1));

      // Shift cosmic sky backdrop into deep hyper-indigo during the interstellar deep dive
      const diveGlow = Math.sin(tRaw * Math.PI);
      this.dynamicBg.copy(this.baseSpaceBg).lerp(this.interstellarSpaceBg, diveGlow * 0.92);
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.copy(this.dynamicBg);
      }

      this.shuttle.group.position.copy(this.shuttlePos);
      this.shuttle.group.quaternion.copy(this.shuttleQuat);
      this.shuttle.group.rotateZ(this.bankAngle);

      const throttleNorm = Math.min(1, Math.max(0.4, this.warpVisual));
      this.shuttle.updateEffects(elapsed, throttleNorm, this.warpVisual);
      this.updateWarpStreaks(dt, this.warpVisual);
      this.warpTunnel.update(
        dt,
        elapsed,
        this.shuttlePos,
        this.shuttleQuat,
        this.warpVisual,
        this.warpSpoolFlash,
      );
      this.audio.updateThrust(throttleNorm, this.warpVisual);

      if (tRaw >= 1) {
        const dest = this.diveTargetSystem;
        this.flightMode = 'free';
        this.diveTargetSystem = null;
        this.divePhase = 'idle';
        this.diveSwapped = false;
        this.warpSpoolFlash = 0;
        this.warpCruiseMultiplier = 1.0;
        this.speed = 18;
        this.regionBanner = `ARRIVED · ${dest.name.toUpperCase()} (${dest.constellation.toUpperCase()})`;
        this.regionBannerUntil = elapsed + 4.4;
        this.audio.playChime('arrive');
        this.emitTelemetry(true);
      }
      return;
    }

    if (this.flightMode === 'autopilot' && this.autopilotKind) {
      this.autopilotElapsed += dt;
      const tRaw = Math.min(1, this.autopilotElapsed / this.autopilotDuration);
      const t = tRaw < 0.5 ? 4 * tRaw * tRaw * tRaw : 1 - Math.pow(-2 * tRaw + 2, 3) / 2;

      // Determine destination coordinate based on autopilot kind
      if (this.autopilotKind === 'planet' && this.autopilotTarget) {
        const target = this.autopilotTarget;
        const orbitDist = target.data.rings
          ? Math.max(target.data.radius * 2.45 + 6.5, target.data.radius * target.data.rings.outerScale + 4.0)
          : target.data.radius * 2.45 + 6.5;
        _v1.subVectors(this.autopilotStartPos, target.worldPos);
        if (_v1.lengthSq() < 1) _v1.set(0, 0, 1);
        _v1.normalize();
        _v2.copy(target.worldPos).addScaledVector(_v1, orbitDist);
        _v2.y += target.data.radius * 0.35 + 2.2;
      } else if (this.autopilotKind === 'moon' && this.autopilotMoonTarget) {
        const { moon, host } = this.autopilotMoonTarget;
        host.pivot.updateMatrixWorld(true);
        moon.mesh.getWorldPosition(moon.worldPos);
        const orbitDist = moon.data.radius * 3.0 + 2.4;
        _v1.subVectors(this.autopilotStartPos, moon.worldPos);
        if (_v1.lengthSq() < 0.5) _v1.set(0, 0, 1);
        _v1.normalize();
        _v2.copy(moon.worldPos).addScaledVector(_v1, orbitDist);
        _v2.y += moon.data.radius * 0.4 + 0.8;
      } else if (this.autopilotKind === 'probe' && this.autopilotProbeTarget) {
        const rig = this.autopilotProbeTarget;
        _v1.subVectors(this.autopilotStartPos, rig.worldPos);
        if (_v1.lengthSq() < 1) _v1.set(0, 0, 1);
        _v1.normalize();
        _v2.copy(rig.worldPos).addScaledVector(_v1, 7.5);
        _v2.y += 2.0;
      } else if (this.autopilotKind === 'heliopause' && this.heliosphere) {
        // Approach just inside the Heliopause Boundary Marker Gate (past Termination Shock at 595u)
        _v1.copy(this.heliosphere.heliopausePos).normalize();
        _v2.copy(this.heliosphere.heliopausePos).addScaledVector(_v1, -26);
      } else if (this.autopilotKind === 'interstellar' && this.heliosphere) {
        // Punch directly through the Heliopause Gate into Interstellar Space (~155 AU)
        _v1.copy(this.heliosphere.heliopausePos).normalize();
        _v2.copy(this.heliosphere.heliopausePos).addScaledVector(_v1, 125);
      } else if (this.autopilotKind === 'space-city' && this.spaceCity) {
        // Guide ship smoothly into the illuminated approach corridor right outside the hangar mouth
        _v2.copy(this.spaceCity.approachEntryPos);
      } else {
        _v2.copy(this.autopilotOverviewPos);
      }

      // Curved mid-point arc above the ecliptic
      _v3.lerpVectors(this.autopilotStartPos, _v2, 0.5);
      _v3.y += Math.min(58, this.autopilotStartPos.distanceTo(_v2) * 0.14);

      const omt = 1 - t;
      _v4.set(0, 0, 0)
        .addScaledVector(this.autopilotStartPos, omt * omt)
        .addScaledVector(_v3, 2 * omt * t)
        .addScaledVector(_v2, t * t);

      _v5.subVectors(_v4, this.shuttlePos);
      const stepDist = _v5.length();
      this.speed = dt > 0.0001 ? stepDist / dt : 0;
      this.shuttlePos.copy(_v4);

      if (stepDist > 0.001) {
        _v5.normalize();
        _v1.copy(this.shuttlePos).add(_v5);
        _m1.lookAt(this.shuttlePos, _v1, _up);
        _q1.setFromRotationMatrix(_m1);
        this.shuttleQuat.slerp(_q1, 1 - Math.exp(-8 * dt));
      }

      this.autopilotRemainingDist = this.shuttlePos.distanceTo(_v2);

      // 3-Phase Visible Warp Travel envelope (Spool-Up -> Sustained Warp Corridor -> Orbital Deceleration)
      let targetWarpIntensity = 0;
      let targetFlash = 0;
      if (this.travelMode === 'warp') {
        if (tRaw < 0.14) {
          this.warpPhase = 'spooling';
          const p = THREE.MathUtils.smoothstep(tRaw, 0.0, 0.14);
          targetWarpIntensity = 0.25 + p * 0.95;
          targetFlash = Math.sin((tRaw / 0.14) * Math.PI) * 0.95;
        } else if (tRaw <= 0.84) {
          this.warpPhase = 'cruising';
          targetWarpIntensity = 1.24 + 0.08 * Math.sin(elapsed * 7.5);
          targetFlash = 0.18;
        } else {
          this.warpPhase = 'decelerating';
          const p = THREE.MathUtils.smoothstep(tRaw, 0.84, 1.0);
          targetWarpIntensity = (1 - p) * 1.2;
          targetFlash = Math.sin(p * Math.PI) * 0.72;
        }
      } else {
        const warpArc = Math.sin(tRaw * Math.PI);
        const warpVisualScale = this.travelMode === 'cruise' ? 0.78 : 0.42;
        this.warpPhase = tRaw < 0.15 ? 'spooling' : tRaw > 0.85 ? 'decelerating' : 'cruising';
        targetWarpIntensity = warpArc * warpVisualScale;
        targetFlash = tRaw < 0.12 ? 0.3 : 0;
      }

      this.warpVisual = THREE.MathUtils.damp(this.warpVisual, targetWarpIntensity, 7.5, dt);
      this.warpSpoolFlash = THREE.MathUtils.damp(this.warpSpoolFlash, targetFlash, 7.0, dt);
      this.bankAngle = THREE.MathUtils.damp(this.bankAngle, Math.sin(tRaw * Math.PI) * 0.18, 4.5, dt);

      // Update live 3D trajectory line to destination
      this.updateRouteLine(_v2);

      // Smooth propellant usage during active interplanetary transit
      if (this.onFuelBurn && this.fuelAvailable > 0) {
        this.fuelAccumulator += dt * 1.4 * this.shipPerf.fuelBurnMultiplier;
        if (this.fuelAccumulator >= 0.4) {
          this.onFuelBurn(this.fuelAccumulator);
          this.fuelAccumulator = 0;
        }
      }

      if (tRaw >= 1) {
        this.warpPhase = 'idle';
        this.warpSpoolFlash = 0;
        this.autopilotRemainingDist = 0;
        this.updateRouteLine(null);
        if (this.autopilotKind === 'planet' && this.autopilotTarget) {
          this.regionBanner = `ARRIVED IN ${this.autopilotTarget.data.name.toUpperCase()} ORBIT`;
          this.regionBannerUntil = elapsed + 3.0;
          this.enterOrbit(this.autopilotTarget.data.id);
        } else if (this.autopilotKind === 'moon' && this.autopilotMoonTarget) {
          this.enterMoonOrbit(this.autopilotMoonTarget.moon.data.id);
        } else if (this.autopilotKind === 'probe' && this.autopilotProbeTarget) {
          this.enterProbeInspect(this.autopilotProbeTarget.data.id);
        } else if (this.autopilotKind === 'heliopause' || this.autopilotKind === 'interstellar') {
          // Orient outward through the Heliopause Gate toward Interstellar Space
          _v1.copy(this.shuttlePos).normalize();
          _v2.copy(this.shuttlePos).addScaledVector(_v1, 80);
          _m1.lookAt(this.shuttlePos, _v2, _up);
          this.shuttleQuat.setFromRotationMatrix(_m1);
          this.flightMode = 'free';
          this.autopilotKind = null;
          this.speed = 18;
          this.audio.playChime('arrive');
          this.emitTelemetry(true);
        } else if (this.autopilotKind === 'space-city' && this.spaceCity) {
          // Point ship straight down the glowing hangar bay tunnel so pilot can fly straight in!
          this.shuttlePos.copy(this.spaceCity.approachEntryPos);
          _m1.lookAt(this.shuttlePos, this.spaceCity.tunnelCenterPos, _up);
          this.shuttleQuat.setFromRotationMatrix(_m1);
          this.flightMode = 'free';
          this.autopilotKind = null;
          this.speed = 12;
          this.regionBanner = 'AETHELGARD APPROACH CORRIDOR · FLY STRAIGHT INTO HANGAR BAY [W]';
          this.regionBannerUntil = elapsed + 5.2;
          this.audio.playChime('arrive');
          this.emitTelemetry(true);
        } else {
          // Heliosphere Overview arrival: point shuttle toward the Sun in free cruise
          _m1.lookAt(this.shuttlePos, _v1.set(0, 0, 0), _up);
          this.shuttleQuat.setFromRotationMatrix(_m1);
          this.flightMode = 'free';
          this.autopilotKind = null;
          this.speed = 0;
          this.audio.playChime('arrive');
          this.emitTelemetry(true);
        }
      }
    } else if (this.flightMode === 'orbit' && this.orbitPlanet) {
      const p = this.orbitPlanet;
      const ringClearance = p.data.rings ? p.data.radius * p.data.rings.outerScale + 3.6 : 0;
      const orbitDist = Math.max(p.data.radius * 2.25 + 5.6, ringClearance);
      this.orbitTheta += dt * 0.28;

      const ox = Math.cos(this.orbitTheta) * orbitDist;
      const oz = Math.sin(this.orbitTheta) * orbitDist;
      const oy =
        (p.data.rings ? p.data.radius * 0.65 : 0) +
        Math.sin(this.orbitTheta * 1.3) * (p.data.radius * 0.22 + 1.4);

      _v1.set(p.worldPos.x + ox, p.worldPos.y + oy, p.worldPos.z + oz);
      _v2.subVectors(_v1, this.shuttlePos);
      this.shuttlePos.lerp(_v1, 1 - Math.exp(-6.5 * dt));

      _v3.set(-Math.sin(this.orbitTheta), Math.cos(this.orbitTheta * 1.3) * 0.14, Math.cos(this.orbitTheta)).normalize();
      _v4.copy(this.shuttlePos).add(_v3);
      _m1.lookAt(this.shuttlePos, _v4, _up);
      _q1.setFromRotationMatrix(_m1);
      this.shuttleQuat.slerp(_q1, 1 - Math.exp(-6 * dt));

      this.speed = THREE.MathUtils.damp(this.speed, 14, 4, dt);
      this.warpVisual = THREE.MathUtils.damp(this.warpVisual, 0, 5, dt);
      this.bankAngle = THREE.MathUtils.damp(this.bankAngle, -0.22, 4, dt);
    } else if (this.flightMode === 'moon-orbit' && this.orbitMoon) {
      const { moon, host } = this.orbitMoon;
      host.pivot.updateMatrixWorld(true);
      moon.mesh.getWorldPosition(moon.worldPos);

      const orbitDist = Math.max(moon.data.radius * 2.85 + 2.0, 3.6);
      this.orbitTheta += dt * 0.42;

      const ox = Math.cos(this.orbitTheta) * orbitDist;
      const oz = Math.sin(this.orbitTheta) * orbitDist;
      const oy = Math.sin(this.orbitTheta * 1.4) * (moon.data.radius * 0.35 + 0.5);

      _v1.set(moon.worldPos.x + ox, moon.worldPos.y + oy, moon.worldPos.z + oz);
      this.shuttlePos.lerp(_v1, 1 - Math.exp(-8 * dt));

      _v3.set(-Math.sin(this.orbitTheta), Math.cos(this.orbitTheta * 1.4) * 0.12, Math.cos(this.orbitTheta)).normalize();
      _v4.copy(this.shuttlePos).add(_v3);
      _m1.lookAt(this.shuttlePos, _v4, _up);
      _q1.setFromRotationMatrix(_m1);
      this.shuttleQuat.slerp(_q1, 1 - Math.exp(-7 * dt));

      this.speed = THREE.MathUtils.damp(this.speed, 6, 4, dt);
      this.warpVisual = THREE.MathUtils.damp(this.warpVisual, 0, 5, dt);
      this.bankAngle = THREE.MathUtils.damp(this.bankAngle, -0.18, 4, dt);
    } else if (this.flightMode === 'probe-inspect' && this.inspectProbe) {
      const rig = this.inspectProbe;
      this.orbitTheta += dt * 0.22;
      const orbitDist = 6.2;
      _v1.set(
        rig.worldPos.x + Math.cos(this.orbitTheta) * orbitDist,
        rig.worldPos.y + Math.sin(this.orbitTheta * 1.2) * 1.4,
        rig.worldPos.z + Math.sin(this.orbitTheta) * orbitDist,
      );
      this.shuttlePos.lerp(_v1, 1 - Math.exp(-6 * dt));
      _m1.lookAt(this.shuttlePos, rig.worldPos, _up);
      _q1.setFromRotationMatrix(_m1);
      this.shuttleQuat.slerp(_q1, 1 - Math.exp(-6 * dt));
      this.speed = THREE.MathUtils.damp(this.speed, 4, 4, dt);
      this.warpVisual = THREE.MathUtils.damp(this.warpVisual, 0, 5, dt);
      this.bankAngle = THREE.MathUtils.damp(this.bankAngle, 0, 4, dt);
    } else {
      // Free Manual Space Flight
      const yawCmd = (this.input.yawLeft ? 1 : 0) - (this.input.yawRight ? 1 : 0);
      const pitchCmd = (this.input.pitchUp ? 1 : 0) - (this.input.pitchDown ? 1 : 0);

      const targetYaw = yawCmd * 1.55 + this.dragYawImpulse * 14;
      const targetPitch = pitchCmd * 1.25 + this.dragPitchImpulse * 14;
      this.dragYawImpulse *= Math.exp(-14 * dt);
      this.dragPitchImpulse *= Math.exp(-14 * dt);

      this.yawRate = THREE.MathUtils.damp(this.yawRate, targetYaw, 7.5, dt);
      this.pitchRate = THREE.MathUtils.damp(this.pitchRate, targetPitch, 7.5, dt);

      _q1.setFromAxisAngle(_up, this.yawRate * dt);
      this.shuttleQuat.premultiply(_q1);
      _v1.set(1, 0, 0).applyQuaternion(this.shuttleQuat);
      _q2.setFromAxisAngle(_v1, this.pitchRate * dt);
      this.shuttleQuat.premultiply(_q2);
      this.shuttleQuat.normalize();

      this.bankAngle = THREE.MathUtils.damp(this.bankAngle, THREE.MathUtils.clamp(this.yawRate * 0.42, -0.65, 0.65), 6, dt);

      const boostActive = this.input.boost && this.fuelAvailable > 0.5;
      const helioDist = this.shuttlePos.length();
      const nearestForWarp = this.findNearestBody();
      const surfaceClearance = nearestForWarp ? nearestForWarp.dist : 9999;
      const clearRadius = nearestForWarp ? nearestForWarp.planet.data.radius * 7.5 + 24 : 60;
      const openSpaceFactor = THREE.MathUtils.smoothstep(surfaceClearance, clearRadius * 0.55, clearRadius * 2.4);

      // Non-linear Warp Cruise velocity multiplier scales smoothly across the vast inner-to-outer planet void
      const outerVoidScale = 1.0 + Math.pow(Math.max(0, helioDist - 420) / 1400, 1.15) * 2.4;
      const modeCruiseBonus =
        this.travelMode === 'warp'
          ? 1.85
          : this.travelMode === 'cruise'
            ? 1.0 + Math.log2(this.cruiseCompression) * 0.35
            : 1.0;
      const targetWarpCruiseMul =
        boostActive || (this.input.forward && openSpaceFactor > 0.2)
          ? 1.0 + openSpaceFactor * outerVoidScale * modeCruiseBonus * (boostActive ? 2.65 : 1.0)
          : 1.0;
      this.warpCruiseMultiplier = THREE.MathUtils.damp(this.warpCruiseMultiplier, targetWarpCruiseMul, 3.2, dt);

      const thrustMul = this.shipPerf.thrustMultiplier * this.shipPerf.warpSpeedMultiplier;
      const baseCruiseSpeed = boostActive ? 240 : 96;
      const maxSpeed = Math.min(3400, baseCruiseSpeed * this.warpCruiseMultiplier * thrustMul);
      if (this.input.brake) {
        this.speed = THREE.MathUtils.damp(this.speed, 0, 5.5, dt);
      } else if (this.input.forward || boostActive) {
        this.speed = THREE.MathUtils.damp(this.speed, maxSpeed, boostActive ? 3.0 : 2.4, dt);
      } else if (this.input.backward) {
        this.speed = THREE.MathUtils.damp(this.speed, -26 * thrustMul, 3.2, dt);
      } else {
        this.speed = THREE.MathUtils.damp(this.speed, this.speed * 0.92, 1.4, dt);
      }

      if (boostActive && this.onFuelBurn) {
        this.fuelAccumulator += dt * 1.8 * this.shipPerf.fuelBurnMultiplier;
        if (this.fuelAccumulator >= 0.4) {
          this.onFuelBurn(this.fuelAccumulator);
          this.fuelAccumulator = 0;
        }
      }

      // Update live manual waypoint route line if plotted
      if (this.manualWaypointId) {
        const p = this.planetMap.get(this.manualWaypointId);
        const m = this.moonMap.get(this.manualWaypointId);
        if (p) this.manualWaypointTarget?.copy(p.worldPos);
        else if (m) this.manualWaypointTarget?.copy(m.moon.worldPos);
      }
      this.updateRouteLine(this.manualWaypointTarget);

      _v2.copy(_fwd).applyQuaternion(this.shuttleQuat);
      this.shuttleVel.copy(_v2).multiplyScalar(this.speed);
      this.shuttlePos.addScaledVector(this.shuttleVel, dt);

      // Allow deep flight past Termination Shock & Heliopause deep into Interstellar Space
      if (this.shuttlePos.length() > DEEP_SPACE_BOUNDARIES.INTERSTELLAR_MAX_RADIUS) {
        this.shuttlePos.setLength(DEEP_SPACE_BOUNDARIES.INTERSTELLAR_MAX_RADIUS);
      }

      const sRatioCollision = this.shuttleScale / 0.85;
      for (const p of this.planets) {
        _v3.subVectors(this.shuttlePos, p.worldPos);
        const dist = _v3.length();
        const minDist = p.data.radius + Math.max(0.52, 2.9 * sRatioCollision);
        if (dist < minDist && dist > 0.001) {
          _v3.normalize().multiplyScalar(minDist);
          this.shuttlePos.copy(p.worldPos).add(_v3);
          if (Math.abs(this.speed) > 18 && elapsed - this.lastImpactAt > 1.1) {
            const impactDmg = Math.min(18, Math.max(3, Math.abs(this.speed) * 0.09)) * this.shipPerf.hazardDrainMultiplier;
            this.speed *= 0.35;
            this.triggerHullAlert(impactDmg, 'impact', `HULL IMPACT · ${p.data.name.toUpperCase()} GRAZE`, elapsed);
          }
        }
        if (p.moons.length > 0 && dist < 155) {
          p.pivot.updateMatrixWorld(true);
          for (const m of p.moons) {
            m.mesh.getWorldPosition(m.worldPos);
            _v3.subVectors(this.shuttlePos, m.worldPos);
            const mDist = _v3.length();
            const mMin = m.data.radius + Math.max(0.24, 1.35 * sRatioCollision);
            if (mDist < mMin && mDist > 0.001) {
              _v3.normalize().multiplyScalar(mMin);
              this.shuttlePos.copy(m.worldPos).add(_v3);
              if (Math.abs(this.speed) > 18 && elapsed - this.lastImpactAt > 1.1) {
                const impactDmg = Math.min(14, Math.max(2.5, Math.abs(this.speed) * 0.075)) * this.shipPerf.hazardDrainMultiplier;
                this.speed *= 0.35;
                this.triggerHullAlert(impactDmg, 'impact', `HULL IMPACT · ${m.data.name.toUpperCase()} SURFACE`, elapsed);
              }
            }
          }
        }
      }

      // High-speed Asteroid Belt micrometeoroid / debris impact detection
      if (this.activeSystem.hasAsteroidBelt && Math.abs(this.speed) > 65 && elapsed - this.lastDebrisCheckAt > 2.4) {
        const innerR = this.activeSystem.asteroidInnerRadius ?? 1380;
        const outerR = this.activeSystem.asteroidOuterRadius ?? 1840;
        const radialXZ = Math.hypot(this.shuttlePos.x, this.shuttlePos.z);
        if (radialXZ >= innerR && radialXZ <= outerR && Math.abs(this.shuttlePos.y) < 28) {
          this.lastDebrisCheckAt = elapsed;
          const strikeSeed = Math.sin(elapsed * 19.7 + radialXZ * 0.13);
          if (strikeSeed > 0.62 && elapsed - this.lastImpactAt > 2.2) {
            const debrisDmg = Math.max(2, Math.min(9, Math.abs(this.speed) * 0.04)) * this.shipPerf.hazardDrainMultiplier;
            this.triggerHullAlert(debrisDmg, 'impact', 'MICROMETEOROID IMPACT · ASTEROID BELT', elapsed);
          }
        }
      }

      // Space City Hangar Bay Tunnel Docking Detection (fly straight into the glowing central tunnel!)
      if (this.spaceCity) {
        if (this.spaceCityDocked) {
          this.shuttlePos.lerp(this.spaceCity.tunnelCenterPos, 1 - Math.exp(-8 * dt));
          this.speed = 0;
          this.shuttleVel.set(0, 0, 0);
        } else if (elapsed > this.spaceCityUndockCooldownUntil) {
          const cityStatus = this.spaceCity.getShipTunnelStatus(this.shuttlePos);
          if (cityStatus.insideDockingBay) {
            this.spaceCityDocked = true;
            this.speed = 0;
            this.shuttleVel.set(0, 0, 0);
            this.warpVisual = 0;
            this.regionBanner = 'DOCKED INSIDE AETHELGARD SPACE CITY · HANGAR SERVICES OPEN';
            this.regionBannerUntil = elapsed + 4.5;
            this.audio.playChime('arrive');
            this.emitTelemetry(true);
          } else if (
            cityStatus.distanceToCity < 55 &&
            cityStatus.distanceToCity > 15 &&
            !cityStatus.inApproachCorridor &&
            Math.abs(this.speed) > 26 &&
            elapsed - this.lastImpactAt > 1.5
          ) {
            // Glancing exterior hull scrape outside the runway corridor
            _v3.subVectors(this.shuttlePos, this.spaceCity.worldPosition);
            if (_v3.lengthSq() > 0.01) {
              _v3.normalize().multiplyScalar(56);
              this.shuttlePos.copy(this.spaceCity.worldPosition).add(_v3);
            }
            this.speed *= 0.3;
            const scrapeDmg = Math.max(2.5, 5.5 * this.shipPerf.hazardDrainMultiplier);
            this.triggerHullAlert(scrapeDmg, 'impact', 'EXTERIOR SUPERSTRUCTURE GRAZE · ALIGN RUNWAY', elapsed);
          }
        }
      }

      const warpCruiseActive =
        !this.spaceCityDocked &&
        ((this.travelMode === 'warp' && this.warpCruiseMultiplier > 1.35 && this.speed > 75) ||
          ((boostActive || this.warpCruiseMultiplier > 1.85) && this.speed > 85));
      const targetWarp = warpCruiseActive
        ? Math.min(1.1, Math.max(0.18, (this.speed - 70) / 340) + Math.max(0, (this.warpCruiseMultiplier - 1.4) * 0.14))
        : 0;
      this.warpVisual = THREE.MathUtils.damp(this.warpVisual, targetWarp, 4.5, dt);
    }

    // Orbit Earth Gateway Station cleanly in LEO around Earth
    if (this.gatewayStation) {
      this.gatewayOrbitAngle += dt * 0.34;
      this.gatewayStation.position.set(
        Math.cos(this.gatewayOrbitAngle) * 8.4,
        Math.sin(this.gatewayOrbitAngle * 1.4) * 1.8,
        Math.sin(this.gatewayOrbitAngle) * 8.4,
      );
      this.gatewayStation.rotation.y = -this.gatewayOrbitAngle;
    }

    // Track live Termination Shock (85 AU) & Heliopause (121 AU) crossings into Interstellar Space
    const helioR = this.shuttlePos.length();
    const nextRegion: SpaceRegionId =
      helioR >= DEEP_SPACE_BOUNDARIES.HELIOPAUSE_RADIUS
        ? 'interstellar'
        : helioR >= DEEP_SPACE_BOUNDARIES.TERMINATION_SHOCK_RADIUS
          ? 'heliosheath'
          : 'inner-heliosphere';

    if (nextRegion !== this.currentSpaceRegion) {
      const prev = this.currentSpaceRegion;
      this.currentSpaceRegion = nextRegion;
      if (nextRegion === 'interstellar') {
        this.heliopauseCrossed = true;
        this.regionBanner = 'HELIOPAUSE CROSSED · ENTERING INTERSTELLAR SPACE (>121 AU)';
        this.regionBannerUntil = elapsed + 5.0;
        this.audio.playChime('arrive');
      } else if (nextRegion === 'heliosheath' && prev === 'inner-heliosphere') {
        this.regionBanner = 'TERMINATION SHOCK CROSSED · ENTERING HELIOSHEATH (85–121 AU)';
        this.regionBannerUntil = elapsed + 4.5;
        this.audio.playChime('pin');
      } else if (nextRegion === 'inner-heliosphere' && prev !== 'inner-heliosphere') {
        this.regionBanner = 'RE-ENTERING SOLAR WIND HELIOSPHERE';
        this.regionBannerUntil = elapsed + 3.2;
      }
    }
    if (this.regionBanner && elapsed > this.regionBannerUntil) {
      this.regionBanner = null;
    }

    // Subtle cosmic-indigo shift once crossing the Heliopause into Interstellar Space
    const ismBlend = THREE.MathUtils.smoothstep(
      helioR,
      DEEP_SPACE_BOUNDARIES.TERMINATION_SHOCK_RADIUS,
      DEEP_SPACE_BOUNDARIES.HELIOPAUSE_RADIUS + 80,
    );
    this.dynamicBg.copy(this.baseSpaceBg).lerp(this.interstellarSpaceBg, ismBlend);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.dynamicBg);
    }

    // Apply transform & aerodynamic visual bank to the Space Shuttle mesh (scale applied via updateShuttleScale)
    this.shuttle.group.position.copy(this.shuttlePos);
    this.shuttle.group.quaternion.copy(this.shuttleQuat);
    this.shuttle.group.rotateZ(this.bankAngle);

    if (this.flightMode !== 'autopilot') {
      this.warpPhase = 'idle';
      this.warpSpoolFlash = THREE.MathUtils.damp(this.warpSpoolFlash, 0, 5.5, dt);
    }

    const throttleNorm = Math.min(1, Math.abs(this.speed) / 88);
    this.shuttle.updateEffects(elapsed, throttleNorm, this.warpVisual);
    this.updateWarpStreaks(dt, this.warpVisual);
    this.warpTunnel.update(
      dt,
      elapsed,
      this.shuttlePos,
      this.shuttleQuat,
      this.warpVisual,
      this.warpSpoolFlash,
    );
    this.audio.updateThrust(throttleNorm, this.warpVisual);
  }

  /**
   * Evaluates live Solar Corona proximity thermal load, draining Heat-Shield Integrity when approaching
   * the boiling fireball Sun, triggering cockpit thermal alarm audio, heating the shuttle hull shader,
   * and detecting traversal through Earth's Van Allen Belts or Jupiter's Jovian Radiation Torus.
   */
  private updateSolarThermalAndRadiation(dt: number, elapsed: number): void {
    const sunRadius = this.centralStar?.data.radius ?? 30;
    const distFromSun = this.shuttlePos.length();
    const distanceSolarRadii = Number((distFromSun / sunRadius).toFixed(2));
    const baseFlare = this.boilingSun?.getFlareIntensity(elapsed) ?? 0;
    const directedFlare = this.boilingSun?.getDirectedFlareIntensity() ?? 0;
    this.directedSolarFlareActive = directedFlare > 0.34;
    const flareBurstActive = baseFlare > 0.62 || this.directedSolarFlareActive;

    const cautionRadius = sunRadius * 3.93; // ~3.9 R★ (inner flare & corona hazard perimeter)
    const criticalRadius = sunRadius * 2.27; // ~2.25 R★ (extreme plasma prominence zone)

    if (distFromSun < cautionRadius) {
      const severity: SolarThermalTelemetry['severity'] =
        distFromSun < criticalRadius ? 'critical' : 'caution';
      const heatNorm = THREE.MathUtils.clamp(
        1 - (distFromSun - sunRadius * 1.1) / (cautionRadius - sunRadius * 1.1),
        0.05,
        1,
      );
      const flareBonus = flareBurstActive ? 0.28 + directedFlare * 0.25 : 0;
      const hullTempC = Math.round(
        180 + Math.pow(heatNorm, 1.45) * 2450 + (flareBurstActive ? 340 + directedFlare * 280 : 0),
      );
      const targetGlow = THREE.MathUtils.clamp(heatNorm * 1.15 + flareBonus, 0.15, 1.45);
      this.solarThermalGlow = THREE.MathUtils.damp(this.solarThermalGlow, targetGlow, 4.5, dt);

      const baseDrain = severity === 'critical' ? 14.5 : 4.2;
      const flareMul = this.directedSolarFlareActive ? 1.65 : flareBurstActive ? 1.4 : 1.0;
      const drain =
        (baseDrain + heatNorm * 6.5) * flareMul * this.shipPerf.hazardDrainMultiplier * dt;
      this.heatShieldPct = Math.max(0, this.heatShieldPct - drain);

      // Periodic audible cockpit thermal warning tone
      const audioInterval = severity === 'critical' ? 0.85 : 1.85;
      if (elapsed - this.lastThermalAudioAt >= audioInterval) {
        this.lastThermalAudioAt = elapsed;
        this.audio.playThermalWarning(severity === 'critical');
      }

      // Emergency thermal deflection auto-push if heat shield depletes in free flight
      if (this.heatShieldPct <= 0.1 && this.flightMode === 'free' && distFromSun > 0.1) {
        _v1.copy(this.shuttlePos).normalize();
        this.shuttlePos.addScaledVector(_v1, dt * 26);
      }

      const starName = (this.centralStar?.data.name ?? 'STAR').toUpperCase();
      this.solarThermalState = {
        active: true,
        severity,
        distanceSolarRadii,
        hullTempC,
        heatShieldPct: Math.round(this.heatShieldPct),
        flareBurstActive,
        warningText: this.directedSolarFlareActive
          ? `CME FLARE ERUPTING TOWARD SHIP · ${starName} RADIATION SURGE`
          : severity === 'critical'
            ? flareBurstActive
              ? 'CRITICAL SOLAR FLARE EXPOSURE · HEAT SHIELD FAILING'
              : `CRITICAL CORONA HEAT · PULL AWAY FROM ${starName}`
            : flareBurstActive
              ? 'SOLAR FLARE SURGE · HEAT SHIELD DRAINING'
              : `${starName} PROXIMITY THERMAL WARNING`,
      };
    } else {
      // Smoothly cool hull and recharge thermal shield once outside solar caution zone
      this.solarThermalGlow = THREE.MathUtils.damp(this.solarThermalGlow, 0, 3.2, dt);
      if (this.heatShieldPct < 100) {
        this.heatShieldPct = Math.min(100, this.heatShieldPct + dt * 14);
      }
      this.solarThermalState = {
        active: false,
        severity: 'nominal',
        distanceSolarRadii,
        hullTempC: Math.round(24 + this.solarThermalGlow * 280),
        heatShieldPct: Math.round(this.heatShieldPct),
        flareBurstActive: false,
        warningText: 'THERMAL NOMINAL',
      };
    }

    // Evaluate magnetospheric radiation belt proximity & ionizing particle flux across all magnetized worlds
    let bestBelt: RadiationBeltTelemetry = {
      active: false,
      status: 'clear',
      beltName: null,
      planetName: null,
      magneticFieldStrength: 0,
      fluxIntensity: 0,
      doseRateMsvHr: 0,
      distanceRadii: 0,
    };

    for (const p of this.planets) {
      const magStrength = p.data.magneticFieldStrength ?? 0;
      const rb =
        p.data.radiationBelt ??
        (magStrength >= 0.34
          ? {
              name: `${p.data.name} Radiation Belt`,
              innerScale: 1.5,
              outerScale: 2.85 + magStrength * 0.75,
              color: '#38bdf8',
              intensity: 0.65,
            }
          : null);
      if (!rb) continue;

      const dist = this.shuttlePos.distanceTo(p.worldPos);
      const distRadii = dist / Math.max(0.5, p.data.radius);
      const approachOuter = rb.outerScale * 1.32;
      if (distRadii > approachOuter) continue;

      const midScale = (rb.innerScale + rb.outerScale) * 0.5;
      const halfWidth = Math.max(0.25, (rb.outerScale - rb.innerScale) * 0.55);
      let flux = 0;
      let status: RadiationBeltTelemetry['status'] = 'approaching';

      if (distRadii >= rb.innerScale * 0.88 && distRadii <= rb.outerScale) {
        const coreBell = Math.exp(-Math.pow((distRadii - midScale) / halfWidth, 2));
        flux = THREE.MathUtils.clamp((0.35 + coreBell * 0.65) * Math.max(0.45, rb.intensity), 0.25, 1.0);
        status = magStrength >= 0.85 && flux > 0.58 ? 'severe' : 'inside';
      } else if (distRadii > rb.outerScale) {
        const prox = 1 - (distRadii - rb.outerScale) / Math.max(0.1, approachOuter - rb.outerScale);
        flux = THREE.MathUtils.clamp(prox * 0.36, 0.08, 0.36);
        status = 'approaching';
      } else {
        // Below inner belt slot (safe low orbit beneath radiation torus)
        const innerProx = THREE.MathUtils.clamp(distRadii / Math.max(1.0, rb.innerScale), 0, 1);
        flux = innerProx * 0.22;
        status = 'approaching';
      }

      // Realistic order-of-magnitude simulated ionizing radiation dose rate (mSv/h)
      const peakDose = magStrength >= 0.9 ? 4800 : magStrength >= 0.6 ? 640 : magStrength >= 0.5 ? 360 : 190;
      const doseRateMsvHr = Math.round(peakDose * flux);

      if (flux > bestBelt.fluxIntensity) {
        bestBelt = {
          active: true,
          status,
          beltName: rb.name,
          planetName: p.data.name,
          magneticFieldStrength: Number(magStrength.toFixed(2)),
          fluxIntensity: Number(flux.toFixed(2)),
          doseRateMsvHr,
          distanceRadii: Number(distRadii.toFixed(2)),
        };
      }
    }

    this.radiationBeltState = bestBelt;
    this.activeRadiationBeltName = bestBelt.active ? bestBelt.beltName : null;

    // Update live hull integrity alert state & hazard-driven damage accumulation
    this.impactFlashIntensity = Math.max(0, this.impactFlashIntensity - dt * 1.45);
    const solarCritical =
      this.solarThermalState.active &&
      (this.solarThermalState.severity === 'critical' || this.directedSolarFlareActive);
    const radSevere = this.radiationBeltState.active && this.radiationBeltState.status === 'severe';

    if (solarCritical && this.heatShieldPct < 60 && !this.spaceCityDocked) {
      this.hazardDamageAccumulator += dt * 4.8 * this.shipPerf.hazardDrainMultiplier;
      if (this.hazardDamageAccumulator >= 1.0) {
        const dmg = Number(this.hazardDamageAccumulator.toFixed(1));
        this.hazardDamageAccumulator = 0;
        this.onHullDamage?.(dmg, this.directedSolarFlareActive ? 'CME Flare Barrage' : 'Solar Corona Heat');
        this.lastDamageAmount = dmg;
      }
      this.impactFlashIntensity = Math.max(this.impactFlashIntensity, 0.55 + 0.35 * Math.sin(elapsed * 9.5));
    } else if (radSevere && !this.spaceCityDocked) {
      this.hazardDamageAccumulator += dt * 2.2 * this.shipPerf.hazardDrainMultiplier;
      if (this.hazardDamageAccumulator >= 1.0) {
        const dmg = Number(this.hazardDamageAccumulator.toFixed(1));
        this.hazardDamageAccumulator = 0;
        this.onHullDamage?.(dmg, this.radiationBeltState.beltName ?? 'Radiation Storm');
        this.lastDamageAmount = dmg;
      }
      this.impactFlashIntensity = Math.max(this.impactFlashIntensity, 0.35 + 0.25 * Math.sin(elapsed * 7.0));
    } else {
      this.hazardDamageAccumulator = Math.max(0, this.hazardDamageAccumulator - dt * 0.5);
    }

    const impactTimedActive = elapsed < this.hullAlertUntil;
    const alertActive = impactTimedActive || solarCritical || radSevere;
    const activeType: HullAlertTelemetry['alertType'] = impactTimedActive
      ? this.hullAlertType
      : solarCritical
        ? this.directedSolarFlareActive
          ? 'combat'
          : 'solar-flare'
        : radSevere
          ? 'radiation'
          : 'none';
    const activeMessage = impactTimedActive
      ? this.hullAlertMessage
      : solarCritical
        ? this.directedSolarFlareActive
          ? 'RED ALERT · CME PLASMA BARRAGE'
          : 'THERMAL BREACH · SOLAR CORONA'
        : radSevere
          ? 'SEVERE RADIATION SURGE · HULL STRESS'
          : null;
    const severity: HullAlertTelemetry['severity'] =
      activeType === 'combat'
        ? 'combat'
        : activeType === 'impact'
          ? 'impact'
          : solarCritical || radSevere
            ? 'critical'
            : this.solarThermalState.active || this.radiationBeltState.status === 'inside'
              ? 'caution'
              : 'nominal';

    this.hullAlertState = {
      alertActive,
      severity,
      alertType: activeType,
      alertMessage: activeMessage,
      impactFlashIntensity: Number(THREE.MathUtils.clamp(this.impactFlashIntensity, 0, 1).toFixed(2)),
      shieldPct: Math.round(this.heatShieldPct),
      lastDamageAmount: Number(this.lastDamageAmount.toFixed(1)),
    };
  }

  private triggerHullAlert(
    damageAmount: number,
    alertType: HullAlertTelemetry['alertType'],
    message: string,
    elapsed: number,
  ): void {
    const rounded = Number(Math.max(1, damageAmount).toFixed(1));
    this.lastImpactAt = elapsed;
    this.lastDamageAmount = rounded;
    this.impactFlashIntensity = 1.0;
    this.hullAlertUntil = elapsed + 3.0;
    this.hullAlertType = alertType;
    this.hullAlertMessage = message;
    this.audio.playThermalWarning(true);
    this.onHullDamage?.(rounded, message);
    this.emitTelemetry(true);
  }

  /**
   * Modulates visual footprint with a logarithmic decay function once altitude drops below 50 km.
   * Returns 0 at >= 50 km and ramps logarithmically toward 1.0 at 0 km touchdown.
   */
  private computeLogarithmicHorizonDecay(altitudeKm: number): number {
    const thresholdKm = SolarExplorerEngine.HORIZON_DECAY_THRESHOLD_KM;
    if (altitudeKm >= thresholdKm) return 0;
    const normAlt = THREE.MathUtils.clamp(altitudeKm / thresholdKm, 0, 1);
    return 1.0 - Math.log(1.0 + 9.0 * normAlt) / Math.log(10.0);
  }

  /**
   * Computes exact distance from the active space camera to the nearest planetary or lunar body surface.
   */
  private getCameraToNearestSurfaceDist(): { dist: number; radius: number } {
    let bestDist = Infinity;
    let bestRadius = 1;
    const camPos = this.camera.position;

    for (const p of this.planets) {
      const d = camPos.distanceTo(p.worldPos) - p.data.radius;
      if (d < bestDist) {
        bestDist = d;
        bestRadius = p.data.radius;
      }
      if (p.moons.length > 0 && d < 90) {
        p.pivot.updateMatrixWorld(true);
        for (const m of p.moons) {
          m.mesh.getWorldPosition(m.worldPos);
          const md = camPos.distanceTo(m.worldPos) - m.data.radius;
          if (md < bestDist) {
            bestDist = md;
            bestRadius = m.data.radius;
          }
        }
      }
    }
    return { dist: Math.max(0, bestDist), radius: bestRadius };
  }

  /**
   * Calculates and applies the proximity-based scale scalar to the space shuttle's root object.
   * - During surface landing descent (< 50 km threshold): modulates footprint via logarithmic decay
   *   and camera-to-surface distance so the craft grows substantially against the procedural terrain.
   * - In planetary/lunar orbit & flybys: scales proportionally against the nearest body using
   *   camera-to-surface proximity.
   * - In interstellar / deep-space cruise modes: preserves standard cruise proportions (0.85).
   */
  public updateShuttleScale(dt: number): number {
    if (this.flightMode === 'surface' && this.surfaceWorld) {
      const { phase, altitudeKm, cameraToSurfaceDist, highAltScale, landedScale } =
        this.surfaceWorld.getShuttleDescentMetrics();

      // 50 km horizon threshold check with logarithmic decay modulation as shuttle nears procedural terrain
      let targetScale = highAltScale;
      if (altitudeKm < SolarExplorerEngine.HORIZON_DECAY_THRESHOLD_KM) {
        const logDecay = this.computeLogarithmicHorizonDecay(altitudeKm);
        // Camera-to-surface proximity scalar reinforces physical mass during final descent approach
        const camSurfaceProx = THREE.MathUtils.clamp(1.0 - cameraToSurfaceDist / 42.0, 0, 1);
        const massScalar = phase === 'descending' ? 1.0 + camSurfaceProx * 0.12 * logDecay : 1.0;
        targetScale = THREE.MathUtils.lerp(highAltScale, landedScale, logDecay) * massScalar;
      }

      this.descentShuttleScale = THREE.MathUtils.damp(this.descentShuttleScale, targetScale, 8.0, dt);
      this.surfaceWorld.applyShuttleScaleScalar(this.descentShuttleScale);
      return this.descentShuttleScale;
    }

    // Standard proportions guaranteed in interstellar space or deep-space Heliopause transit
    const inInterstellarCruise =
      this.currentSpaceRegion !== 'inner-heliosphere' ||
      this.autopilotKind === 'heliopause' ||
      this.autopilotKind === 'interstellar';

    if (inInterstellarCruise) {
      this.shuttleScale = THREE.MathUtils.damp(
        this.shuttleScale,
        SolarExplorerEngine.CRUISE_SHUTTLE_SCALE,
        4.5,
        dt,
      );
      this.horizonProximity = THREE.MathUtils.damp(this.horizonProximity, 0, 4.5, dt);
      this.shuttle.group.scale.setScalar(this.shuttleScale * this.shipHullScale);
      return this.shuttleScale;
    }

    const proxState = this.computeShuttleProximityTarget();
    const camSurface = this.getCameraToNearestSurfaceDist();
    // Blend camera-to-surface proximity directly into the scale scalar & check ultra-low (<50 km) horizon skim
    const camOuter = Math.max(22, camSurface.radius * 6.0);
    const camClose = Math.max(0.8, camSurface.radius * 1.05);
    const camProx = 1 - THREE.MathUtils.smoothstep(camSurface.dist, camClose, camOuter);

    const surfaceAltKm = camSurface.dist * 1200;
    const horizonLogBoost =
      surfaceAltKm < SolarExplorerEngine.HORIZON_DECAY_THRESHOLD_KM
        ? 1.0 + this.computeLogarithmicHorizonDecay(surfaceAltKm) * 0.18
        : 1.0;

    const combinedTarget =
      THREE.MathUtils.lerp(
        SolarExplorerEngine.CRUISE_SHUTTLE_SCALE,
        proxState.targetScale,
        Math.max(proxState.horizonProx, camProx * 0.85),
      ) * horizonLogBoost;

    this.shuttleScale = THREE.MathUtils.damp(this.shuttleScale, combinedTarget, 4.8, dt);
    this.horizonProximity = THREE.MathUtils.damp(
      this.horizonProximity,
      Math.max(proxState.horizonProx, camProx),
      4.5,
      dt,
    );
    this.nearestAtmoDensity = THREE.MathUtils.damp(this.nearestAtmoDensity, proxState.atmoDensity, 4.5, dt);
    this.nearestAtmoColor.lerp(proxState.atmoColor, 1 - Math.exp(-5.0 * dt));

    this.shuttle.group.scale.setScalar(this.shuttleScale * this.shipHullScale);
    return this.shuttleScale;
  }

  private computeShuttleProximityTarget(): {
    targetScale: number;
    horizonProx: number;
    atmoDensity: number;
    atmoColor: THREE.Color;
  } {
    const cruiseScale = 0.85;
    const outColor = _proxColor.set(0x52a6ff);

    // Locked planet orbit: keep crisp true-to-scale orbital proportions relative to host planet
    if (this.flightMode === 'orbit' && this.orbitPlanet) {
      const p = this.orbitPlanet;
      const nearScale = THREE.MathUtils.clamp(p.data.radius * 0.025, 0.095, 0.22);
      outColor.set(p.data.atmosphereColor ?? p.data.swatch);
      return {
        targetScale: nearScale,
        horizonProx: 0.72,
        atmoDensity: p.surfaceUniforms?.uAtmoDensity.value ?? p.data.atmosphericDensity,
        atmoColor: outColor,
      };
    }

    // Locked moon orbit: keep realistic tiny spacecraft scale next to the moon
    if (this.flightMode === 'moon-orbit' && this.orbitMoon) {
      const m = this.orbitMoon.moon;
      const nearScale = THREE.MathUtils.clamp(m.data.radius * 0.06, 0.048, 0.125);
      outColor.set(m.data.atmosphereColor ?? this.orbitMoon.host.data.swatch);
      return {
        targetScale: nearScale,
        horizonProx: 0.68,
        atmoDensity: m.data.atmosphericDensity ?? 0.05,
        atmoColor: outColor,
      };
    }

    // Deep-space probe close inspection: match realistic spacecraft-to-probe proportion
    if (this.flightMode === 'probe-inspect' && this.inspectProbe) {
      outColor.set(this.inspectProbe.data.swatch);
      return {
        targetScale: 0.28,
        horizonProx: 0.18,
        atmoDensity: 0,
        atmoColor: outColor,
      };
    }

    // Evaluate nearest planet & nearest moon proximity in free flight and autopilot transit
    let targetScale = cruiseScale;
    let horizonProx = 0;
    let atmoDensity = 0;

    const nearest = this.findNearestBody();
    if (nearest) {
      const p = nearest.planet;
      const outerR = Math.max(24, p.data.radius * 6.2);
      const closeAlt = Math.max(1.1, p.data.radius * 1.15);
      const prox = 1 - THREE.MathUtils.smoothstep(nearest.dist, closeAlt, outerR);
      if (prox > 0.001) {
        const nearScale = THREE.MathUtils.clamp(p.data.radius * 0.024, 0.085, 0.21);
        targetScale = THREE.MathUtils.lerp(cruiseScale, nearScale, prox);
        horizonProx = prox;
        atmoDensity = p.surfaceUniforms?.uAtmoDensity.value ?? p.data.atmosphericDensity;
        outColor.set(p.data.atmosphereColor ?? p.data.swatch);
      }
    }

    const nearestMoon = this.findNearestMoon();
    if (nearestMoon) {
      const m = nearestMoon.moon;
      const outerR = Math.max(10, m.data.radius * 6.8);
      const closeAlt = Math.max(0.45, m.data.radius * 1.1);
      const mProx = 1 - THREE.MathUtils.smoothstep(nearestMoon.dist, closeAlt, outerR);
      if (mProx > 0.001) {
        const moonNearScale = THREE.MathUtils.clamp(m.data.radius * 0.058, 0.045, 0.12);
        const moonCandidate = THREE.MathUtils.lerp(cruiseScale, moonNearScale, mProx);
        if (moonCandidate < targetScale) {
          targetScale = moonCandidate;
          horizonProx = Math.max(horizonProx, mProx);
          atmoDensity = m.data.atmosphericDensity ?? 0.04;
          outColor.set(m.data.atmosphereColor ?? nearestMoon.host.data.swatch);
        }
      }
    }

    // During high-speed interplanetary warp, smoothly favor cruise proportions until final arrival approach
    if (this.flightMode === 'autopilot' && this.autopilotKind) {
      const progress = Math.min(1, this.autopilotElapsed / Math.max(0.01, this.autopilotDuration));
      const midWarpBias = Math.sin(progress * Math.PI) * (this.travelMode === 'warp' ? 0.72 : 0.35);
      targetScale = THREE.MathUtils.lerp(targetScale, cruiseScale, midWarpBias);
    }

    return {
      targetScale,
      horizonProx,
      atmoDensity,
      atmoColor: outColor,
    };
  }

  private stepCamera(dt: number): void {
    const isDesktop = (this.container.clientWidth || window.innerWidth) >= 900;

    if (
      (this.flightMode === 'orbit' && this.orbitPlanet) ||
      (this.flightMode === 'moon-orbit' && this.orbitMoon) ||
      (this.flightMode === 'probe-inspect' && this.inspectProbe)
    ) {
      if (this.cameraMode === 'chase') {
        let focusPos: THREE.Vector3;
        let focusRadius: number;
        let camDist: number;

        if (this.flightMode === 'orbit' && this.orbitPlanet) {
          const p = this.orbitPlanet;
          focusPos = p.worldPos;
          focusRadius = p.data.radius;
          const ringFactor = p.data.rings ? Math.max(4.4, p.data.rings.outerScale * 2.32) : 3.45;
          camDist = p.data.radius * ringFactor + 5.4;
        } else if (this.flightMode === 'moon-orbit' && this.orbitMoon) {
          const { moon, host } = this.orbitMoon;
          host.pivot.updateMatrixWorld(true);
          moon.mesh.getWorldPosition(moon.worldPos);
          focusPos = moon.worldPos;
          focusRadius = moon.data.radius;
          camDist = moon.data.radius * 3.85 + 2.6;
        } else {
          const rig = this.inspectProbe!;
          focusPos = rig.worldPos;
          focusRadius = 2.2;
          camDist = 9.2;
        }

        const yaw = this.inspectYawOffset;
        const pitch = this.inspectPitchOffset;

        _v1.set(
          Math.sin(yaw) * Math.cos(pitch) * camDist,
          Math.sin(pitch) * camDist,
          Math.cos(yaw) * Math.cos(pitch) * camDist,
        );
        _v2.copy(focusPos).add(_v1);

        _v3.subVectors(focusPos, _v2).normalize();
        _v4.crossVectors(_v3, _up).normalize();
        _v5.crossVectors(_v4, _v3).normalize();

        const targetOffset = _v1.copy(focusPos);
        if (isDesktop) {
          targetOffset.addScaledVector(_v4, -focusRadius * 0.92 - 1.1);
        } else {
          targetOffset.addScaledVector(_v5, -focusRadius * 0.85 - 0.9);
        }

        this.camPos.lerp(_v2, 1 - Math.exp(-6.0 * dt));
        this.camLook.lerp(targetOffset, 1 - Math.exp(-7.0 * dt));
        this.camera.position.copy(this.camPos);
        this.camera.lookAt(this.camLook);
        this.shuttle.group.visible = true;
      } else {
        // Cockpit camera while orbiting (scaled synchronously with shuttleScale)
        const sRatio = this.shuttleScale / 0.85;
        _v1.set(0, 0.78 * sRatio, -0.75 * sRatio).applyQuaternion(this.shuttleQuat).add(this.shuttlePos);
        _v2.set(0, 0.35 * sRatio, -36 * Math.max(0.25, sRatio)).applyQuaternion(this.shuttleQuat).add(this.shuttlePos);
        this.camPos.copy(_v1);
        this.camLook.lerp(_v2, 1 - Math.exp(-16 * dt));
        this.camera.position.copy(this.camPos);
        this.camera.up.set(0, 1, 0).applyQuaternion(this.shuttleQuat);
        this.camera.lookAt(this.camLook);
        this.camera.up.set(0, 1, 0);
        this.shuttle.group.visible = true;
      }
    } else if (this.cameraMode === 'cockpit') {
      const sRatio = this.shuttleScale / 0.85;
      _v1.set(0, 0.78 * sRatio, -0.75 * sRatio).applyQuaternion(this.shuttleQuat).add(this.shuttlePos);
      _v2.set(0, 0.35 * sRatio, -36 * Math.max(0.25, sRatio)).applyQuaternion(this.shuttleQuat).add(this.shuttlePos);
      this.camPos.copy(_v1);
      this.camLook.lerp(_v2, 1 - Math.exp(-16 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.up.set(0, 1, 0).applyQuaternion(this.shuttleQuat);
      this.camera.lookAt(this.camLook);
      this.camera.up.set(0, 1, 0);
      this.shuttle.group.visible = true;
    } else {
      // Adaptive Chase Camera scales follow distance in lockstep with shuttleScale.
      // During Autopilot / Warp Travel, lock the camera directly in the shuttle's slipstream frame
      // so the ship never outruns the camera and the 3D Warp Tunnel & streaks frame the flight cleanly!
      const sRatio = this.shuttleScale / 0.85;
      const isWarpTransit = this.flightMode === 'autopilot' || this.flightMode === 'interstellar-dive';
      const isDeepDive = this.flightMode === 'interstellar-dive';
      const chaseBack = (isWarpTransit ? 8.0 + this.warpVisual * (isDeepDive ? 2.6 : 2.2) : 7.4 + this.warpVisual * 2.4) * sRatio;
      const chaseUp = (isWarpTransit ? 2.15 + this.warpVisual * 0.25 : 2.35 + this.warpVisual * 0.35) * sRatio;
      const lookDist = -22 * Math.max(0.32, sRatio);

      // Subtle high-energy warp slipstream vibration during full warp corridor & overspeed deep dive
      const vibAmp = isWarpTransit ? this.warpVisual * (isDeepDive ? 0.085 : 0.055) * sRatio : 0;
      const vibX = vibAmp * Math.sin(this.clock.elapsedTime * 38.0);
      const vibY = vibAmp * Math.cos(this.clock.elapsedTime * 31.0);

      _v1.set(vibX, chaseUp + vibY, chaseBack).applyQuaternion(this.shuttleQuat).add(this.shuttlePos);
      _v2.set(0, 0.35 * sRatio, lookDist).applyQuaternion(this.shuttleQuat).add(this.shuttlePos);

      if (isWarpTransit) {
        // Lock tightly to shuttle during supersonic/warp velocity so Warp Travel is continuously visible
        this.camPos.copy(_v1);
        this.camLook.copy(_v2);
      } else {
        const followRate = 8.5 + this.warpVisual * 26.0;
        this.camPos.lerp(_v1, 1 - Math.exp(-followRate * dt));
        this.camLook.lerp(_v2, 1 - Math.exp(-(followRate + 1.5) * dt));
      }
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      this.shuttle.group.visible = true;
    }

    // Synchronize camera near clipping plane & FOV with dynamic shuttle scale so close framing never clips
    const isInspect =
      this.flightMode === 'orbit' ||
      this.flightMode === 'moon-orbit' ||
      this.flightMode === 'probe-inspect';
    const sRatio = this.shuttleScale / 0.85;
    const targetFov = isInspect
      ? 46
      : this.flightMode === 'interstellar-dive'
        ? Math.min(90, 58 + this.warpVisual * 24)
        : 58 + this.warpVisual * 21;
    const targetNear =
      this.cameraMode === 'cockpit'
        ? Math.max(0.008, 0.08 * sRatio)
        : isInspect
          ? Math.max(0.04, 0.22 * Math.min(1, sRatio * 2.4))
          : Math.max(0.016, 0.22 * sRatio);

    let projDirty = false;
    if (Math.abs(this.currentFov - targetFov) > 0.05) {
      this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 5, dt);
      this.camera.fov = this.currentFov;
      projDirty = true;
    }
    if (Math.abs(this.currentCameraNear - targetNear) > 0.0015) {
      this.currentCameraNear = THREE.MathUtils.damp(this.currentCameraNear, targetNear, 7, dt);
      this.camera.near = this.currentCameraNear;
      projDirty = true;
    }
    if (projDirty) {
      this.camera.updateProjectionMatrix();
    }

    // Feed live camera-distance & planetary-horizon shader LOD parameters to the Space Shuttle
    const normCamDist =
      this.camera.position.distanceTo(this.shuttlePos) / Math.max(0.03, this.shuttleScale);
    this.shuttle.updateProximityLod({
      normalizedCamDist: normCamDist,
      horizonProximity: this.horizonProximity,
      atmosphereColor: this.nearestAtmoColor,
      atmosphereDensity: this.nearestAtmoDensity,
      thermalGlow: this.solarThermalGlow,
      landingGearDeploy: 0,
      worldScale: this.shuttleScale,
    });
  }

  /**
   * Projects magnetized planets (Earth, Jupiter, Saturn, and magnetized exoplanets) into screen UV space
   * for the EffectComposer post-processing atmospheric aurora shader pass (zero per-frame allocations).
   */
  private updateAuroraPostProcess(elapsed: number): void {
    if (!this.auroraPipeline || this.isSoftwareGl) return;

    this.camera.updateMatrixWorld();
    const aspect = this.camera.aspect || 1.77;
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    this.auroraActiveList.length = 0;

    for (const p of this.planets) {
      if (!p.data.aurora) continue;
      if (this.auroraActiveList.length >= this.auroraScreenScratch.length) break;

      const camDist = this.camera.position.distanceTo(p.worldPos);
      if (camDist < p.data.radius * 0.9) continue;

      _v1.copy(p.worldPos).project(this.camera);
      if (_v1.z < -1 || _v1.z > 1) continue;
      if (Math.abs(_v1.x) > 1.7 || Math.abs(_v1.y) > 1.7) continue;

      const radiusY = p.data.radius / Math.max(0.1, camDist) / (2 * tanHalfFov);
      if (radiusY < 0.009) continue;

      const centerX = _v1.x * 0.5 + 0.5;
      const centerY = _v1.y * 0.5 + 0.5;

      // Project planet's 3D tilted magnetic north pole into screen space for true polar alignment
      _v2.set(0, 1, 0).applyQuaternion(p.tiltGroup.quaternion).normalize();
      _v3.copy(p.worldPos).addScaledVector(_v2, p.data.radius).project(this.camera);
      const northX = (_v3.x * 0.5 + 0.5 - centerX) * aspect;
      const northY = _v3.y * 0.5 + 0.5 - centerY;
      const axisLen = Math.hypot(northX, northY);

      const slot = this.auroraScreenScratch[this.auroraActiveList.length];
      slot.centerX = centerX;
      slot.centerY = centerY;
      slot.radiusY = radiusY;
      slot.axisX = axisLen > 1e-4 ? northX / axisLen : 0;
      slot.axisY = axisLen > 1e-4 ? northY / axisLen : 1;
      slot.strength =
        p.data.aurora.intensity *
        THREE.MathUtils.smoothstep(radiusY, 0.009, 0.068) *
        1.25;
      slot.colorA.set(p.data.aurora.primaryColor);
      slot.colorB.set(p.data.aurora.secondaryColor);
      this.auroraActiveList.push(slot);
    }

    this.auroraPipeline.updateBodies(elapsed, aspect, this.auroraActiveList);
  }

  /**
   * Drives the full-screen Warp Tunnel post-processing shader pass (radial zoom motion-blur streaks,
   * spacetime distortion tunnel, and Doppler chromatic aberration) during long-distance interplanetary
   * travel and high-speed Warp Cruise.
   */
  private updateWarpTunnelPostProcess(dt: number, elapsed: number): void {
    if (!this.auroraPipeline || this.isSoftwareGl) return;

    let targetIntensity = 0;
    let warpSpeedNorm = 0;

    if (this.flightMode === 'interstellar-dive') {
      targetIntensity = Math.min(1.35, this.warpVisual * 1.12);
      warpSpeedNorm = THREE.MathUtils.clamp(0.75 + this.warpVisual * 0.25, 0, 1);
    } else if (this.flightMode === 'autopilot') {
      // Scale tunnel distortion & motion-blur streak intensity with interplanetary leg distance
      const estLegDist = this.autopilotStartPos.distanceTo(this.shuttlePos) + this.autopilotRemainingDist;
      const longDistFactor = THREE.MathUtils.clamp((estLegDist - 40) / 280, 0.42, 1.0);
      if (this.travelMode === 'warp') {
        targetIntensity = this.warpVisual * (0.78 + longDistFactor * 0.36);
        warpSpeedNorm = THREE.MathUtils.clamp(0.45 + this.warpVisual * 0.52, 0, 1);
      } else if (this.travelMode === 'cruise') {
        const compScale = THREE.MathUtils.clamp(Math.log2(this.cruiseCompression) / Math.log2(50), 0.25, 1.0);
        targetIntensity = this.warpVisual * (0.42 + longDistFactor * compScale * 0.5);
        warpSpeedNorm = THREE.MathUtils.clamp(0.28 + compScale * 0.55, 0, 1);
      } else {
        targetIntensity = this.warpVisual * longDistFactor * 0.4;
        warpSpeedNorm = THREE.MathUtils.clamp(this.warpVisual * 0.45, 0, 1);
      }
    } else if (this.flightMode === 'free' && this.warpVisual > 0.03) {
      // Free-flight interplanetary Warp Cruise (enabled in Warp mode or high-multiplier outer void flight)
      const cruiseBoost = THREE.MathUtils.clamp((this.warpCruiseMultiplier - 1.15) * 0.16, 0, 0.45);
      const modeGain = this.travelMode === 'warp' ? 0.78 : 0.58;
      targetIntensity = Math.min(1.15, this.warpVisual * (modeGain + cruiseBoost));
      warpSpeedNorm = THREE.MathUtils.clamp((this.speed - 65) / 1400 + cruiseBoost * 0.65, 0, 1);
    }

    const dampRate = targetIntensity > this.warpPostIntensity ? 6.5 : 5.2;
    this.warpPostIntensity = THREE.MathUtils.damp(this.warpPostIntensity, targetIntensity, dampRate, dt);
    if (this.warpPostIntensity < 0.003 && targetIntensity === 0) {
      this.warpPostIntensity = 0;
    }

    const params = this.warpPostParams;
    params.elapsed = elapsed;
    params.aspect = this.camera.aspect || 1.77;
    params.intensity = this.warpPostIntensity;
    params.spoolFlash = this.warpSpoolFlash;
    params.warpSpeedNorm = warpSpeedNorm;
    params.centerX = 0.5 - THREE.MathUtils.clamp(this.bankAngle * 0.12, -0.09, 0.09);
    params.centerY = 0.5 + THREE.MathUtils.clamp(this.pitchRate * 0.04, -0.07, 0.07);

    this.auroraPipeline.updateWarpTunnel(params);
  }

  private projectMarkersAndPins(): {
    markers: ProjectedMarker[];
    pins: ProjectedPin[];
    moons: ProjectedMoon[];
    probes: ProjectedProbe[];
    heliopauseMarker: ProjectedHeliopauseMarker | null;
    constellations: ProjectedConstellation[];
  } {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const markers: ProjectedMarker[] = [];
    const pins: ProjectedPin[] = [];
    const moons: ProjectedMoon[] = [];
    const probes: ProjectedProbe[] = [];
    const constellations: ProjectedConstellation[] = [];
    let heliopauseMarker: ProjectedHeliopauseMarker | null = null;

    if (this.flightMode === 'surface') {
      return { markers, pins, moons, probes, heliopauseMarker, constellations };
    }

    // Project planet, deep space probe, and Heliopause boundary waypoints during free flight / autopilot
    if ((this.flightMode === 'free' || this.flightMode === 'autopilot') && this.markersVisible) {
      for (const p of this.planets) {
        _v1.copy(p.worldPos);
        const dist = Math.max(0, this.shuttlePos.distanceTo(p.worldPos) - p.data.radius);
        _v1.y += p.data.radius + 2.2;
        _v1.project(this.camera);

        const inFront = _v1.z < 1 && _v1.z > -1;
        const sx = (_v1.x * 0.5 + 0.5) * w;
        const sy = (-_v1.y * 0.5 + 0.5) * h;
        const onScreen = inFront && sx > 36 && sx < w - 36 && sy > 60 && sy < h - 110;

        markers.push({
          id: p.data.id,
          name: p.data.name,
          swatch: p.data.swatch,
          x: sx,
          y: sy,
          visible: onScreen,
          distanceUnits: dist,
          distanceLabel: dist < 48 ? `${(dist * 1200).toFixed(0)} km` : `${(dist / 196).toFixed(2)} AU`,
        });
      }

      if (this.satellitesVisible) {
        for (const pr of this.deepSpaceProbes) {
          _v1.copy(pr.worldPos);
          _v1.y += 2.6;
          _v1.project(this.camera);

          const inFront = _v1.z < 1 && _v1.z > -1;
          const sx = (_v1.x * 0.5 + 0.5) * w;
          const sy = (-_v1.y * 0.5 + 0.5) * h;
          const onScreen = inFront && sx > 44 && sx < w - 44 && sy > 68 && sy < h - 120;

          probes.push({
            id: pr.data.id,
            name: pr.data.name,
            swatch: pr.data.swatch,
            x: sx,
            y: sy,
            visible: onScreen,
            distanceLabel: pr.data.distanceAU,
          });
        }
      }

      // Project the deep-space Heliopause Boundary Marker Gate (Sol system only)
      if (this.heliosphereVisible && this.heliosphere) {
        _v1.copy(this.heliosphere.heliopausePos);
        const gateDist = this.shuttlePos.distanceTo(this.heliosphere.heliopausePos);
        _v1.y += 18;
        _v1.project(this.camera);

        const inFront = _v1.z < 1 && _v1.z > -1;
        const sx = (_v1.x * 0.5 + 0.5) * w;
        const sy = (-_v1.y * 0.5 + 0.5) * h;
        const onScreen = inFront && sx > 48 && sx < w - 48 && sy > 68 && sy < h - 120;

        heliopauseMarker = {
          id: 'heliopause',
          name: HELIOPAUSE_MARKER.name,
          distanceAU: HELIOPAUSE_MARKER.distanceAU,
          distanceLabel: gateDist < 36 ? 'AT BOUNDARY' : `${(gateDist / 5.5).toFixed(0)} AU away`,
          swatch: HELIOPAUSE_MARKER.swatch,
          x: sx,
          y: sy,
          visible: onScreen,
          crossed: this.currentSpaceRegion === 'interstellar',
        };
      }
    }

    // Project 3D spherical surface pins & clickable orbiting moons when orbiting a planet
    if (this.flightMode === 'orbit' && this.orbitPlanet) {
      const p = this.orbitPlanet;
      p.pivot.updateMatrixWorld(true);
      const meshQuat = p.mesh.getWorldQuaternion(_q1);

      p.data.pins.forEach((pin, idx) => {
        const phi = THREE.MathUtils.degToRad(90 - pin.lat);
        const theta = THREE.MathUtils.degToRad(pin.lon + 180);
        _v1.set(
          -Math.sin(phi) * Math.cos(theta),
          Math.cos(phi),
          Math.sin(phi) * Math.sin(theta),
        );
        _v2.copy(_v1).applyQuaternion(meshQuat).normalize();
        _v3.copy(p.worldPos).addScaledVector(_v2, p.data.radius * 1.03);

        _v4.subVectors(this.camera.position, _v3).normalize();
        const facing = _v2.dot(_v4);

        _v3.project(this.camera);
        const sx = (_v3.x * 0.5 + 0.5) * w;
        const sy = (-_v3.y * 0.5 + 0.5) * h;
        const visible = facing > 0.12 && _v3.z < 1 && sx > 20 && sx < w - 20 && sy > 52 && sy < h - 20;

        pins.push({
          id: pin.id,
          index: idx,
          title: pin.title,
          x: sx,
          y: sy,
          visible,
        });
      });

      for (const m of p.moons) {
        m.mesh.getWorldPosition(m.worldPos);
        _v1.copy(m.worldPos);
        _v1.y += m.data.radius + 0.9;
        _v1.project(this.camera);

        const inFront = _v1.z < 1 && _v1.z > -1;
        const sx = (_v1.x * 0.5 + 0.5) * w;
        const sy = (-_v1.y * 0.5 + 0.5) * h;
        const visible = inFront && sx > 28 && sx < w - 28 && sy > 54 && sy < h - 80;

        moons.push({
          id: m.data.id,
          name: m.data.name,
          x: sx,
          y: sy,
          visible,
        });
      }
    }

    // Project 3D spherical surface landing pins when orbiting a Moon
    if (this.flightMode === 'moon-orbit' && this.orbitMoon) {
      const { moon, host } = this.orbitMoon;
      host.pivot.updateMatrixWorld(true);
      moon.mesh.getWorldPosition(moon.worldPos);
      const meshQuat = moon.mesh.getWorldQuaternion(_q1);

      moon.data.pins.forEach((pin, idx) => {
        const phi = THREE.MathUtils.degToRad(90 - pin.lat);
        const theta = THREE.MathUtils.degToRad(pin.lon + 180);
        _v1.set(
          -Math.sin(phi) * Math.cos(theta),
          Math.cos(phi),
          Math.sin(phi) * Math.sin(theta),
        );
        _v2.copy(_v1).applyQuaternion(meshQuat).normalize();
        _v3.copy(moon.worldPos).addScaledVector(_v2, moon.data.radius * 1.06);

        _v4.subVectors(this.camera.position, _v3).normalize();
        const facing = _v2.dot(_v4);

        _v3.project(this.camera);
        const sx = (_v3.x * 0.5 + 0.5) * w;
        const sy = (-_v3.y * 0.5 + 0.5) * h;
        const visible = facing > 0.08 && _v3.z < 1 && sx > 20 && sx < w - 20 && sy > 52 && sy < h - 20;

        pins.push({
          id: pin.id,
          index: idx,
          title: pin.title,
          x: sx,
          y: sy,
          visible,
        });
      });
    }

    if (this.constellationLabelsVisible && this.flightMode === 'free' && this.constellationsDome) {
      for (const anchor of this.constellationsDome.anchors) {
        _v1.copy(anchor.worldPos).project(this.camera);
        const inFront = _v1.z < 1 && _v1.z > -1;
        const sx = (_v1.x * 0.5 + 0.5) * w;
        const sy = (-_v1.y * 0.5 + 0.5) * h;
        const onScreen = inFront && sx > 52 && sx < w - 52 && sy > 74 && sy < h - 130;
        if (!onScreen) continue;

        constellations.push({
          id: anchor.data.id,
          name: anchor.data.name,
          brightestStar: anchor.data.brightestStar,
          visitableSystemId: anchor.data.visitableSystemId,
          visitableSystemName: anchor.data.visitableSystemName,
          x: sx,
          y: sy,
          visible: true,
        });
      }
    }

    return { markers, pins, moons, probes, heliopauseMarker, constellations };
  }

  private computeHeliocentricAU(sceneRadius: number): number {
    return computeSolHeliocentricAU(sceneRadius);
  }

  private emitTelemetry(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastUiEmit < 45) return;
    this.lastUiEmit = now;

    const nearest = this.findNearestBody();
    const nearestMoon = this.flightMode === 'free' ? this.findNearestMoon() : null;
    const moonInRange =
      nearestMoon && nearestMoon.dist < nearestMoon.moon.data.radius * 7.5 + 8.5
        ? nearestMoon
        : null;
    const nearbyMoonId = moonInRange ? moonInRange.moon.data.id : null;
    const nearbyMoonName = moonInRange ? moonInRange.moon.data.name : null;

    const nearbyPlanetId =
      this.flightMode === 'free' &&
      !nearbyMoonId &&
      nearest &&
      nearest.dist < nearest.planet.data.radius * 6.5 + 16
        ? nearest.planet.data.id
        : null;

    const { markers, pins, moons, probes, heliopauseMarker, constellations } = this.projectMarkersAndPins();

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const surface =
      this.flightMode === 'surface' && this.surfaceWorld
        ? this.surfaceWorld.getTelemetry(w, h)
        : null;

    const autopilotTargetId =
      this.autopilotKind === 'planet'
        ? this.autopilotTarget?.data.id ?? null
        : this.autopilotKind === 'moon'
          ? this.autopilotMoonTarget?.moon.data.id ?? null
          : this.autopilotKind === 'probe'
            ? this.autopilotProbeTarget?.data.id ?? null
            : this.autopilotKind === 'space-city'
              ? 'space-city'
              : this.autopilotKind === 'overview' || this.autopilotKind === 'heliopause'
                ? 'heliopause'
                : this.autopilotKind === 'interstellar'
                  ? 'interstellar'
                  : null;

    const autopilotTargetName =
      this.autopilotKind === 'planet'
        ? this.autopilotTarget?.data.name ?? null
        : this.autopilotKind === 'moon'
          ? this.autopilotMoonTarget?.moon.data.name ?? null
          : this.autopilotKind === 'probe'
            ? this.autopilotProbeTarget?.data.name ?? null
            : this.autopilotKind === 'space-city'
              ? 'Aethelgard Space City'
              : this.autopilotKind === 'heliopause'
                ? 'Heliopause Boundary (121 AU)'
                : this.autopilotKind === 'interstellar'
                  ? 'Interstellar Space (>121 AU)'
                  : this.autopilotKind === 'overview'
                    ? 'Heliosphere Boundary'
                    : null;

    const closestName = moonInRange
      ? moonInRange.moon.data.name
      : nearest
        ? nearest.planet.data.name
        : 'Deep Space';
    const closestDist = moonInRange ? moonInRange.dist : nearest ? nearest.dist : Infinity;
    const heliocentricAU = Number(this.computeHeliocentricAU(this.shuttlePos.length()).toFixed(1));

    this.onTelemetry({
      flightMode: this.flightMode,
      travelMode: this.travelMode,
      warpPhase: this.warpPhase,
      cruiseCompression: this.cruiseCompression,
      cameraMode: this.cameraMode,
      speedKms: Math.round(Math.abs(this.speed) * 420),
      warpCruiseMultiplier: Number(
        (this.flightMode === 'autopilot' && this.travelMode === 'warp'
          ? Math.max(4.0, this.warpVisual * 12.0)
          : this.warpCruiseMultiplier
        ).toFixed(1),
      ),
      throttlePct: Math.min(100, Math.round((Math.abs(this.speed) / 96) * 100)),
      boosting: this.warpVisual > 0.15,
      autopilotTargetId: autopilotTargetId ?? this.manualWaypointId,
      autopilotTargetName: autopilotTargetName ?? this.manualWaypointName,
      autopilotProgress: this.autopilotKind
        ? Math.min(1, this.autopilotElapsed / this.autopilotDuration)
        : 0,
      autopilotRemainingLabel:
        this.flightMode === 'autopilot' && this.autopilotKind
          ? this.autopilotRemainingDist < 95
            ? `${Math.round(this.autopilotRemainingDist * 1200).toLocaleString()} km`
            : `${(this.autopilotRemainingDist / SOL_SCALE_ANCHORS.EARTH_RADIUS).toFixed(2)} AU`
          : null,
      etaSeconds:
        this.flightMode === 'autopilot' && this.autopilotKind
          ? Math.max(0, Number((this.autopilotDuration - this.autopilotElapsed).toFixed(1)))
          : null,
      orbitPlanetId: this.orbitPlanet ? this.orbitPlanet.data.id : null,
      orbitMoonId: this.orbitMoon ? this.orbitMoon.moon.data.id : null,
      orbitMoonHostId: this.orbitMoon ? this.orbitMoon.host.data.id : null,
      inspectProbeId: this.inspectProbe ? this.inspectProbe.data.id : null,
      nearbyPlanetId,
      nearbyMoonId,
      nearbyMoonName,
      nearestBodyName: closestName,
      nearestDistanceLabel: Number.isFinite(closestDist)
        ? closestDist < 95
          ? `${(closestDist * 1200).toFixed(0)} km`
          : `${(closestDist / SOL_SCALE_ANCHORS.EARTH_RADIUS).toFixed(2)} AU`
        : '—',
      spaceRegion: this.currentSpaceRegion,
      heliocentricAU,
      heliopauseCrossed: this.heliopauseCrossed,
      regionBanner: this.regionBanner,
      visitedIds: Array.from(this.visitedSet),
      markers,
      pins,
      moons,
      probes,
      heliopauseMarker,
      constellations,
      constellationsVisible: this.constellationsVisible,
      constellationLabelsVisible: this.constellationLabelsVisible,
      markersVisible: this.markersVisible,
      activeAtmoDensity:
        this.flightMode === 'surface' && this.surfaceWorld
          ? this.surfaceWorld.getAtmosphericDensity()
          : this.flightMode === 'orbit' && this.orbitPlanet?.surfaceUniforms
            ? this.orbitPlanet.surfaceUniforms.uAtmoDensity.value
            : null,
      activeDefaultAtmoDensity:
        this.flightMode === 'surface' && this.surfaceWorld
          ? this.surfaceWorld.getDefaultAtmosphericDensity()
          : this.flightMode === 'orbit' && this.orbitPlanet
            ? this.orbitPlanet.data.atmosphericDensity
            : null,
      surface,
      lunarBaseLanding:
        this.flightMode === 'surface'
          ? surface?.lunarBaseLanding ?? null
          : this.computeOrbitalLunarBaseLandingHud(),
      solarThermal: this.solarThermalState,
      radiationBeltName: this.activeRadiationBeltName,
      radiationBelt: this.radiationBeltState,
      hullAlert: this.hullAlertState,
      interstellarDive: (() => {
        const active = this.flightMode === 'interstellar-dive' && Boolean(this.diveTargetSystem);
        const progress = active ? Math.min(1, this.diveElapsed / this.diveDuration) : 0;
        const remainingLy = active ? Math.max(0, this.diveTotalLy * (1 - progress)) : 0;
        const etaSeconds = active ? Math.max(0, this.diveDuration - this.diveElapsed) : 0;
        const speedLyPerSec = active
          ? Number(((this.diveTotalLy / Math.max(1, this.diveDuration)) * (0.4 + Math.sin(progress * Math.PI) * 1.45)).toFixed(2))
          : 0;
        return {
          active,
          phase: active ? this.divePhase : 'idle',
          fromSystemName: this.diveFromSystemName,
          toSystemId: active ? this.diveTargetSystem?.id ?? null : null,
          toSystemName: active ? this.diveTargetSystem?.name ?? null : null,
          toConstellation: active ? this.diveTargetSystem?.constellation ?? null : null,
          progress,
          totalLy: Number(this.diveTotalLy.toFixed(2)),
          remainingLy: Number(remainingLy.toFixed(2)),
          speedLyPerSec,
          etaSeconds: Number(etaSeconds.toFixed(1)),
        };
      })(),
      spaceCity: (() => {
        if (!this.spaceCity || this.activeSystem.id !== 'sol') {
          return {
            available: false,
            name: 'Aethelgard Space City',
            docked: false,
            distanceUnits: Infinity,
            distanceLabel: 'Sol System',
            distanceToEntranceUnits: Infinity,
            distanceToInteriorUnits: Infinity,
            inProximity: false,
            inApproachCorridor: false,
            alignmentScore: 0,
            lateralOffsetX: 0,
            lateralOffsetY: 0,
            driftVelX: 0,
            driftVelY: 0,
            closingSpeed: 0,
            clampReady: false,
            markerX: 0,
            markerY: 0,
            markerVisible: false,
          };
        }
        const status = this.spaceCity.getShipTunnelStatus(this.shuttlePos, this.shuttleVel);
        _v1.copy(this.spaceCity.worldPosition);
        _v1.y += 58;
        _v1.project(this.camera);
        const inFront = _v1.z < 1 && _v1.z > -1;
        const sx = (_v1.x * 0.5 + 0.5) * w;
        const sy = (-_v1.y * 0.5 + 0.5) * h;
        const markerVisible =
          this.markersVisible &&
          (this.flightMode === 'free' || this.flightMode === 'autopilot') &&
          !this.spaceCityDocked &&
          inFront &&
          sx > 48 &&
          sx < w - 48 &&
          sy > 64 &&
          sy < h - 115;

        const d = status.distanceToCity;
        const distanceLabel =
          d < 85
            ? `${Math.max(0.1, d * 0.08).toFixed(1)} km`
            : `${(d / SOL_SCALE_ANCHORS.EARTH_RADIUS).toFixed(2)} AU`;

        return {
          available: true,
          name: 'Aethelgard Space City',
          docked: this.spaceCityDocked,
          distanceUnits: d,
          distanceLabel,
          distanceToEntranceUnits: status.distanceToEntrance,
          distanceToInteriorUnits: status.distanceToInterior,
          inProximity: status.inProximity,
          inApproachCorridor: status.inApproachCorridor,
          alignmentScore: status.alignmentScore,
          lateralOffsetX: status.lateralOffsetX,
          lateralOffsetY: status.lateralOffsetY,
          driftVelX: status.driftVelX,
          driftVelY: status.driftVelY,
          closingSpeed: status.closingSpeed,
          clampReady: status.clampReady,
          markerX: sx,
          markerY: sy,
          markerVisible,
        };
      })(),
      activeSystemId: this.activeSystem.id,
      activeSystemName: this.activeSystem.name,
      activeSystemDistanceLy: this.activeSystem.distanceLy,
      directedSolarFlareActive: this.directedSolarFlareActive,
    });
  }

  private computeOrbitalLunarBaseLandingHud(): LunarBaseLandingHudTelemetry | null {
    const moonEntry = this.moonMap.get('moon');
    if (!moonEntry || !this.lunarStationMarkerObj) return null;

    const inMoonOrbit = this.flightMode === 'moon-orbit' && this.orbitMoon?.moon.data.id === 'moon';
    const shuttleToMoonSurface =
      this.shuttlePos.distanceTo(moonEntry.moon.worldPos) - moonEntry.moon.data.radius;

    // Activate in low Moon orbit or when flying within 5 km approach corridor of the Moon base
    if (!inMoonOrbit && (this.flightMode !== 'free' || shuttleToMoonSurface > 4.2)) {
      return null;
    }

    this.lunarStationMarkerObj.getWorldPosition(_v5);
    const rawStationDist = this.shuttlePos.distanceTo(_v5);
    // Map orbital world units around Moon's surface into realistic 5.0 km final approach scale
    const distanceKm = inMoonOrbit
      ? Number(THREE.MathUtils.clamp(1.4 + rawStationDist * 1.15, 1.4, 4.95).toFixed(2))
      : Number(THREE.MathUtils.clamp(rawStationDist * 1.35, 0.25, 5.2).toFixed(2));

    if (distanceKm > 5.0) return null;

    // Lateral offset relative to the orbital Artemis Base beacon in meters
    const relX = (_v5.x - this.shuttlePos.x) * 32;
    const relZ = (_v5.z - this.shuttlePos.z) * 32;
    const offsetXMeters = Number(THREE.MathUtils.clamp(relX, -95, 95).toFixed(1));
    const offsetZMeters = Number(THREE.MathUtils.clamp(relZ, -95, 95).toFixed(1));
    const lateralErrorMeters = Number(Math.hypot(offsetXMeters, offsetZMeters).toFixed(1));
    const altitudeMeters = Math.round(distanceKm * 820);

    // Compute radial closing sink velocity toward the lunar base
    const dirToBase = _v4.copy(_v5).sub(this.shuttlePos).normalize();
    const closingUnits = Math.max(0, this.shuttleVel.dot(dirToBase));
    const descentVelocityMps = inMoonOrbit
      ? 0
      : Number(Math.min(68, closingUnits * 9.5).toFixed(1));
    const safeMaxVelocityMps = Number(
      Math.max(6.0, Math.sqrt(Math.max(100, altitudeMeters)) * 0.65).toFixed(1),
    );

    let velocityState: LunarBaseLandingHudTelemetry['velocityState'] = 'nominal';
    let velocityLabel = inMoonOrbit ? 'ORBIT LOCK · READY' : 'NOMINAL · APPROACH';
    let guidanceHint = inMoonOrbit
      ? 'Within 5 km of Artemis Base · Engage guided descent to PAD-ALPHA'
      : 'Align reticle on PAD-ALPHA and reduce closing speed below safe limit';

    if (!inMoonOrbit && descentVelocityMps > safeMaxVelocityMps * 1.15) {
      velocityState = 'warning';
      velocityLabel = 'WARNING · EXCESS APPROACH';
      guidanceHint = 'Apply retro-brake [Space] before entering final pad descent';
    } else if (!inMoonOrbit && descentVelocityMps > safeMaxVelocityMps * 0.82) {
      velocityState = 'caution';
      velocityLabel = 'CAUTION · HIGH CLOSING RATE';
      guidanceHint = 'Ease throttle to stabilize lunar base landing corridor';
    }

    const hazards: LunarLandingHazard[] = [];
    if (!inMoonOrbit && lateralErrorMeters > 26) {
      hazards.push({
        id: 'uneven-terrain',
        kind: 'uneven-terrain',
        label: 'UNEVEN TERRAIN',
        clearanceMeters: Math.max(4, Math.round(altitudeMeters)),
        detail: 'Cratered slope off pad corridor',
        severity: lateralErrorMeters > 52 ? 'warning' : 'caution',
      });
    }
    if (!inMoonOrbit && offsetXMeters < -16 && Math.abs(offsetZMeters) < 28) {
      hazards.push({
        id: 'solar-array',
        kind: 'solar-array',
        label: 'SOLAR ARRAY PROXIMITY',
        clearanceMeters: Math.max(6, Math.round(Math.abs(offsetXMeters + 42))),
        detail: 'West solar farm clearance zone',
        severity: offsetXMeters < -34 ? 'warning' : 'caution',
      });
    }

    return {
      active: true,
      source: 'orbit-approach',
      baseName: 'Artemis Lunar Base Alpha',
      padId: 'PAD-ALPHA',
      distanceKm,
      distanceMeters: Math.round(distanceKm * 1000),
      altitudeMeters,
      offsetXMeters,
      offsetZMeters,
      lateralErrorMeters,
      padAligned: lateralErrorMeters <= 18.0,
      descentVelocityMps,
      safeMaxVelocityMps,
      velocityState,
      velocityLabel,
      guidanceHint,
      hazards,
    };
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    if (!this.paused) {
      if (this.flightMode === 'surface' && this.surfaceWorld) {
        this.surfaceWorld.step(dt, elapsed, {
          forward: this.input.forward,
          backward: this.input.backward,
          left: this.input.yawLeft,
          right: this.input.yawRight,
          sprint: this.input.boost,
          jump: this.input.brake,
        });
        // Trigger distinct lunar base landing-gear contact audio on pad touchdown
        if (this.surfaceWorld.consumeLunarPadTouchdownEvent()) {
          this.audio.playLandingGearContact();
        }
        // Apply 50 km logarithmic horizon-proximity shuttle scaling during landing descent & surface ops
        this.updateShuttleScale(dt);
        const surfThrust = this.surfaceWorld.getEngineThrust();
        this.audio.updateThrust(surfThrust, this.surfaceWorld.getPhase() === 'launching' ? 0.35 : 0);

        if (this.surfaceWorld.isLaunchComplete()) {
          const surfaceTarget = this.surfaceWorld.target;
          this.cleanupSurfaceWorld();
          if (surfaceTarget.isPlanet && this.planetMap.has(surfaceTarget.id)) {
            this.enterOrbit(surfaceTarget.id);
          } else if (!surfaceTarget.isPlanet && this.moonMap.has(surfaceTarget.id)) {
            this.enterMoonOrbit(surfaceTarget.id);
          } else {
            this.departOrbit();
          }
          this.renderer.render(this.scene, this.camera);
        } else {
          this.renderer.render(this.surfaceWorld.scene, this.surfaceWorld.camera);
          this.emitTelemetry(false);
        }
      } else {
        this.sunShaderMat.uniforms.uTime.value = elapsed;
        this.updatePlanetPositions(dt, elapsed);
        this.stepFlight(dt, elapsed);
        this.updateSolarThermalAndRadiation(dt, elapsed);
        this.updateShuttleScale(dt);
        this.stepCamera(dt);
        this.updateAuroraPostProcess(elapsed);
        this.updateWarpTunnelPostProcess(dt, elapsed);
        if (this.auroraPipeline && !this.isSoftwareGl) {
          this.auroraPipeline.render();
        } else {
          this.renderer.render(this.scene, this.camera);
        }
        this.emitTelemetry(false);
      }
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private resize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.surfaceWorld?.resize(w / h);
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.auroraPipeline?.setSize(w, h);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.boundPointerDown);
    window.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('pointerup', this.boundPointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.boundContextRestored);

    this.cleanupSurfaceWorld();
    this.disposeActiveStarSystem();
    this.shuttle.dispose();
    this.audio.dispose();
    this.disposables.forEach((fn) => fn());
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
