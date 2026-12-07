import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SOLAR_BODIES, MoonData, PlanetData } from '../data/solarSystem';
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
import { createSpaceShuttle, SpaceShuttleRig } from './shuttle';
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
  MoonSurfaceWorld,
  resolveMoonLandingTarget,
  resolvePlanetLandingTarget,
  SurfaceExplorerTelemetry,
} from './surfaceWorld';

export type CameraMode = 'chase' | 'cockpit';
export type FlightMode =
  | 'free'
  | 'autopilot'
  | 'orbit'
  | 'moon-orbit'
  | 'probe-inspect'
  | 'surface';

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

export interface TelemetrySnapshot {
  flightMode: FlightMode;
  cameraMode: CameraMode;
  speedKms: number;
  throttlePct: number;
  boosting: boolean;
  autopilotTargetId: string | null;
  autopilotTargetName: string | null;
  autopilotProgress: number;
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
  surface: SurfaceExplorerTelemetry | null;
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
}

interface PlanetRuntime {
  data: PlanetData;
  pivot: THREE.Group;
  tiltGroup: THREE.Group;
  mesh: THREE.Mesh;
  clouds?: THREE.Mesh;
  ringMat?: THREE.ShaderMaterial;
  moons: MoonRuntime[];
  orbitLine?: THREE.LineLoop;
  angle: number;
  worldPos: THREE.Vector3;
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

function createAtmosphereMaterial(hex: string, intensity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(hex) },
      uIntensity: { value: intensity },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float ndv = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        float fresnel = pow(1.0 - ndv, 3.2);
        gl_FragColor = vec4(uColor * (0.9 + fresnel * 0.7), fresnel * uIntensity);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide,
  });
}

function createPlanetaryRingMaterial(
  ringTex: THREE.Texture,
  planetRadius: number,
  innerRadius: number,
  outerRadius: number,
  style: 'saturn' | 'uranus' | 'jupiter' | 'neptune',
): THREE.ShaderMaterial {
  const styleCode =
    style === 'saturn' ? 0 : style === 'uranus' ? 1 : style === 'jupiter' ? 2 : 3;

  return new THREE.ShaderMaterial({
    uniforms: {
      uRingMap: { value: ringTex },
      uPlanetCenter: { value: new THREE.Vector3() },
      uPlanetRadius: { value: planetRadius },
      uInnerRadius: { value: innerRadius },
      uOuterRadius: { value: outerRadius },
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
      uniform float uInnerRadius;
      uniform float uOuterRadius;
      uniform float uStyle;
      uniform float uTime;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;

      float gaussianBand(float r, float center, float width) {
        float d = (r - center) / width;
        return exp(-d * d);
      }

      void main() {
        // Exact per-fragment radial coordinate (zero polygon-chord UV distortion)
        float radialDist = length(vLocalPos.xz);
        float r = clamp((radialDist - uInnerRadius) / max(0.0001, uOuterRadius - uInnerRadius), 0.0, 1.0);
        float theta = atan(vLocalPos.z, vLocalPos.x);

        // Camera-orientation vectors in world space
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(-vWorldPos); // Sun sits at world origin (0,0,0)

        // Sine of camera elevation angle relative to the ring plane (0 = edge-on, 1 = face-on)
        float ndv = abs(dot(N, V));
        // Anti-aliasing fade for fine micro-ringlets when viewed nearly edge-on
        float aaFade = smoothstep(0.025, 0.24, ndv);

        vec4 tex = texture2D(uRingMap, vec2(r, 0.5));
        vec3 baseCol = tex.rgb;
        float tau = tex.a;

        if (uStyle < 0.5) {
          // SATURN: Procedural C / B / Cassini Division / A / Encke / Keeler / F-Ring structure
          float cRing = smoothstep(0.02, 0.09, r) * (1.0 - smoothstep(0.19, 0.23, r)) * 0.26;
          float bRing = smoothstep(0.20, 0.25, r) * (1.0 - smoothstep(0.57, 0.59, r)) * 0.92;
          float aRing = smoothstep(0.638, 0.66, r) * (1.0 - smoothstep(0.912, 0.928, r)) * 0.64;
          float cassiniCut = 1.0 - 0.96 * smoothstep(0.582, 0.592, r) * (1.0 - smoothstep(0.635, 0.645, r));
          float enckeCut = 1.0 - 0.90 * gaussianBand(r, 0.848, 0.0065);
          float keelerCut = 1.0 - 0.85 * gaussianBand(r, 0.910, 0.0035);
          float fRing = gaussianBand(r, 0.968 + 0.002 * sin(theta * 5.0 + uTime * 0.4), 0.0065) * 0.58;

          float procTau = max((cRing + bRing + aRing) * cassiniCut * enckeCut * keelerCut, fRing);
          tau = mix(tex.a, procTau, 0.58) * cassiniCut * enckeCut * keelerCut;
          tau = max(tau, fRing * 0.85);

          // Fine concentric spiral density waves damped smoothly at edge-on angles
          float microWaves =
            0.90 +
            0.10 * aaFade * sin(r * 260.0 + sin(r * 48.0) * 1.5) * (0.8 + 0.2 * cos(r * 520.0));
          float iceShimmer = 0.97 + 0.05 * aaFade * sin(theta * 36.0 + r * 110.0 + uTime * 0.3);

          vec3 cTone = vec3(0.66, 0.64, 0.62);
          vec3 bTone = vec3(0.95, 0.87, 0.71);
          vec3 aTone = vec3(0.84, 0.78, 0.67);
          vec3 procCol = mix(cTone, bTone, smoothstep(0.18, 0.26, r));
          procCol = mix(procCol, aTone, smoothstep(0.60, 0.68, r));
          baseCol = mix(baseCol, procCol, 0.42) * microWaves * iceShimmer;
        } else if (uStyle < 1.5) {
          // URANUS: Distinct narrow 6/5/4, Alpha/Beta, Eta/Gamma/Delta & eccentric Epsilon rings
          float epsCenter = 0.892 + 0.011 * sin(theta + 0.7);
          float epsWidth = 0.020 + 0.007 * (0.5 + 0.5 * sin(theta + 0.7));
          float epsilonRing = gaussianBand(r, epsCenter, epsWidth) * 0.92;
          float innerBands =
            gaussianBand(r, 0.12, 0.009) * 0.30 +
            gaussianBand(r, 0.18, 0.009) * 0.34 +
            gaussianBand(r, 0.24, 0.009) * 0.36 +
            gaussianBand(r, 0.36, 0.011) * 0.44 +
            gaussianBand(r, 0.44, 0.011) * 0.46 +
            gaussianBand(r, 0.56, 0.012) * 0.48 +
            gaussianBand(r, 0.63, 0.012) * 0.54 +
            gaussianBand(r, 0.71, 0.013) * 0.60;
          float dustSheet = smoothstep(0.05, 0.2, r) * (1.0 - smoothstep(0.92, 0.99, r)) * 0.12;
          float procTau = clamp(epsilonRing + innerBands + dustSheet, 0.0, 0.94);

          tau = max(tex.a * 0.82, procTau);
          vec3 uCol = mix(vec3(0.52, 0.72, 0.82), vec3(0.84, 0.96, 1.0), smoothstep(0.35, 0.9, r));
          float shimmer = 0.96 + 0.06 * aaFade * sin(theta * 24.0 + r * 80.0 - uTime * 0.28);
          baseCol = mix(baseCol, uCol, 0.48) * shimmer;
        } else if (uStyle > 2.5 && r > 0.78) {
          // NEPTUNE: Adams ring clumped arcs
          float arc = 0.45 + 0.55 * smoothstep(-0.2, 0.7, sin(theta * 3.0 + 0.6) + 0.35 * cos(theta * 5.0));
          tau *= arc;
        }

        if (tau < 0.012) discard;

        // Slant optical depth: viewing rings at shallow grazing angles increases optical thickness
        float slantFactor = mix(2.35, 1.04, smoothstep(0.03, 0.55, ndv));
        float effectiveAlpha = 1.0 - exp(-tau * slantFactor);
        // Subtle edge-on bright ice-plane visibility so rings never abruptly vanish at 0° tilt
        float edgeFloor = pow(1.0 - ndv, 4.0) * smoothstep(0.02, 0.25, tau) * 0.42;
        effectiveAlpha = clamp(effectiveAlpha + edgeFloor, 0.0, 0.96);

        // Exact ray-sphere planetary umbra shadow cast onto the rings away from the Sun
        vec3 toPlanet = uPlanetCenter - vWorldPos;
        float tProj = dot(toPlanet, L);
        float shadow = 1.0;
        if (tProj > 0.0) {
          vec3 perp = toPlanet - L * tProj;
          float d = length(perp);
          float penumbra = smoothstep(uPlanetRadius * 0.93, uPlanetRadius * 1.06, d);
          shadow = mix(0.14, 1.0, penumbra);
        }

        // Camera-orientation phase lighting:
        // Distinguish directly sunlit face (reflection + opposition surge) vs. backlit underside (Mie forward transmission)
        float sideSign = dot(N, L) * dot(N, V);
        float sunlitFace = smoothstep(-0.10, 0.14, sideSign);

        float forwardScatter = pow(max(dot(-L, V), 0.0), 2.3);
        float oppositionSurge = pow(max(dot(L, V), 0.0), 3.6);
        float grazingSheen = pow(1.0 - ndv, 2.8) * (0.30 + 0.55 * forwardScatter);

        // Front-lit face stays luminous with opposition surge; backlit face lets thin rings glow while dense cores dim slightly
        float litSide = 0.96 + oppositionSurge * 0.26 + grazingSheen * 0.55;
        float transmittance = exp(-tau * 0.85);
        float backlitSide = 0.54 + transmittance * (0.32 + forwardScatter * 0.78) + grazingSheen * 0.65;

        float phaseLight = mix(backlitSide, litSide, sunlitFace);
        vec3 col = baseCol * phaseLight * shadow;
        // Subtle cool-ice forward scatter rim tint when backlit
        col += vec3(0.12, 0.16, 0.22) * forwardScatter * (1.0 - sunlitFace) * transmittance * shadow;

        gl_FragColor = vec4(col, effectiveAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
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

  private sunShaderMat: THREE.ShaderMaterial;
  private planets: PlanetRuntime[] = [];
  private planetMap = new Map<string, PlanetRuntime>();
  private moonMap = new Map<string, { moon: MoonRuntime; host: PlanetRuntime }>();
  private asteroids!: THREE.InstancedMesh;
  private shuttle: SpaceShuttleRig;
  private earthSatellites: EarthSatelliteRig | null = null;
  private deepSpaceProbes: DeepSpaceProbeRig[] = [];
  private probeMap = new Map<string, DeepSpaceProbeRig>();
  private heliosphere!: HeliospherePulseRig;
  private surfaceWorld: MoonSurfaceWorld | null = null;

  private warpStreaks!: THREE.LineSegments;
  private warpStreakMat!: THREE.LineBasicMaterial;
  private warpOffsets!: Float32Array;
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

  // Autopilot state (supports Planet, Moon, Probe, Heliosphere Overview, Heliopause Gate, or Interstellar Space)
  private autopilotKind: 'planet' | 'moon' | 'probe' | 'overview' | 'heliopause' | 'interstellar' | null = null;
  private autopilotTarget: PlanetRuntime | null = null;
  private autopilotMoonTarget: { moon: MoonRuntime; host: PlanetRuntime } | null = null;
  private autopilotProbeTarget: DeepSpaceProbeRig | null = null;
  private autopilotOverviewPos = new THREE.Vector3(0, 320, 740);
  private autopilotStartPos = new THREE.Vector3();
  private autopilotDuration = 2.4;
  private autopilotElapsed = 0;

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
    this.scene.fog = new THREE.FogExp2(0x03060d, 0.00028);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.25, 3600);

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

    // Warm Solar Key PointLight + Cool Cosmic Hemisphere Fill
    const sunLight = new THREE.PointLight(0xfff1d6, 3.8, 1600, 0.35);
    sunLight.position.set(0, 0, 0);
    this.scene.add(sunLight);

    const hemiLight = new THREE.HemisphereLight(0x6ea8ff, 0x161b2c, 0.55);
    this.scene.add(hemiLight);

    // Build Starfield, Sun, Planets, Asteroid Belt, Deep Space Probes, Heliosphere Pulse, Space Shuttle
    this.sunShaderMat = createSunShaderMaterial();
    this.buildStarfield();
    this.buildSolarSystem();
    this.buildAsteroidBelt();
    this.buildSpaceMissionsAndHeliosphere();

    this.shuttle = createSpaceShuttle();
    this.shuttle.group.scale.setScalar(0.85);
    this.scene.add(this.shuttle.group);

    this.buildWarpStreaks();

    // Position shuttle near Earth looking gracefully toward Earth & the Sun
    const earth = this.planetMap.get('earth');
    if (earth) {
      this.updatePlanetPositions(0, 0);
      this.shuttlePos.copy(earth.worldPos).add(new THREE.Vector3(-22, 6.5, 22));
      _m1.lookAt(this.shuttlePos, earth.worldPos, _up);
      this.shuttleQuat.setFromRotationMatrix(_m1);
      this.shuttle.group.position.copy(this.shuttlePos);
      this.shuttle.group.quaternion.copy(this.shuttleQuat);
      this.camPos.copy(this.shuttlePos).add(new THREE.Vector3(-6, 3.2, 9));
      this.camLook.copy(earth.worldPos);
    }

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
      const r = 900 + Math.random() * 1400;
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
      size: 4.8,
      map: starTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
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

  private buildSolarSystem(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const glowTex = createSoftGlowTexture();
    this.disposables.push(() => glowTex.dispose());

    // Cache procedural moon textures by textureKind so shared icy/rocky moons reuse GPU textures
    const moonTexCache = new Map<string, { map: THREE.CanvasTexture; bumpMap?: THREE.CanvasTexture }>();
    const getMoonTex = (kind: string) => {
      let cached = moonTexCache.get(kind);
      if (!cached) {
        cached = createPlanetTextures(kind, maxAniso);
        moonTexCache.set(kind, cached);
        this.disposables.push(() => {
          cached!.map.dispose();
          cached!.bumpMap?.dispose();
        });
      }
      return cached;
    };

    for (const data of SOLAR_BODIES) {
      const pivot = new THREE.Group();
      this.scene.add(pivot);

      const tiltGroup = new THREE.Group();
      tiltGroup.rotation.z = THREE.MathUtils.degToRad(data.axialTiltDeg);
      pivot.add(tiltGroup);

      let mesh: THREE.Mesh;
      if (data.id === 'sun') {
        const sunGeo = new THREE.SphereGeometry(data.radius, 48, 36);
        mesh = new THREE.Mesh(sunGeo, this.sunShaderMat);
        tiltGroup.add(mesh);

        // Soft volumetric solar corona sprite
        const coronaMat = new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xffa63a,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const corona = new THREE.Sprite(coronaMat);
        corona.scale.set(data.radius * 4.8, data.radius * 4.8, 1);
        pivot.add(corona);

        this.disposables.push(() => {
          sunGeo.dispose();
          this.sunShaderMat.dispose();
          coronaMat.dispose();
        });
      } else {
        const { map, bumpMap } = createPlanetTextures(data.id, maxAniso);
        const sphereGeo = new THREE.SphereGeometry(data.radius, 48, 36);
        const mat = new THREE.MeshStandardMaterial({
          map,
          bumpMap,
          bumpScale: data.id === 'mercury' || data.id === 'mars' ? 0.16 : 0.05,
          roughness: data.id === 'earth' ? 0.52 : data.id === 'mercury' || data.id === 'mars' ? 0.88 : 0.68,
          metalness: data.id === 'earth' ? 0.14 : 0.04,
        });
        mesh = new THREE.Mesh(sphereGeo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        tiltGroup.add(mesh);

        this.disposables.push(() => {
          sphereGeo.dispose();
          mat.dispose();
          map.dispose();
          bumpMap?.dispose();
        });

        // Earth clouds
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
          this.disposables.push(() => {
            cloudGeo.dispose();
            cloudMat.dispose();
            cloudTex.dispose();
          });
        }

        // Atmosphere Fresnel rim shell
        if (data.atmosphereColor && data.atmosphereIntensity) {
          const atmoGeo = new THREE.SphereGeometry(data.radius * 1.055, 36, 28);
          const atmoMat = createAtmosphereMaterial(data.atmosphereColor, data.atmosphereIntensity);
          const atmo = new THREE.Mesh(atmoGeo, atmoMat);
          tiltGroup.add(atmo);
          this.disposables.push(() => {
            atmoGeo.dispose();
            atmoMat.dispose();
          });
        }

        // Procedural Planetary Rings (Saturn, Uranus, Jupiter, Neptune)
        let ringMat: THREE.ShaderMaterial | undefined;
        if (data.rings) {
          const innerR = data.radius * data.rings.innerScale;
          const outerR = data.radius * data.rings.outerScale;
          const ringGeo = new THREE.RingGeometry(innerR, outerR, 160, 2);
          // Remap UVs radially so U=0 at inner edge, U=1 at outer edge
          const posAttr = ringGeo.attributes.position;
          const uvAttr = ringGeo.attributes.uv;
          for (let i = 0; i < posAttr.count; i++) {
            const x = posAttr.getX(i);
            const y = posAttr.getY(i);
            const dist = Math.sqrt(x * x + y * y);
            const u = (dist - innerR) / (outerR - innerR);
            uvAttr.setXY(i, u, 0.5);
          }
          ringGeo.rotateX(-Math.PI / 2);
          const ringTex = createRingTexture(data.rings.style, maxAniso);
          ringMat = createPlanetaryRingMaterial(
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
          this.disposables.push(() => {
            ringGeo.dispose();
            disposedRingMat.dispose();
            ringTex.dispose();
          });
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
              Math.sin(mData.initialAngle) * mData.orbitRadius,
            );
            orbitGroup.add(moonMesh);

            this.disposables.push(() => {
              moonGeo.dispose();
              moonMat.dispose();
            });

            // Atmospheric rim glow for hazy moons like Titan
            if (mData.atmosphereColor) {
              const mAtmoGeo = new THREE.SphereGeometry(mData.radius * 1.13, 22, 16);
              const mAtmoMat = createAtmosphereMaterial(mData.atmosphereColor, 0.85);
              const mAtmo = new THREE.Mesh(mAtmoGeo, mAtmoMat);
              moonMesh.add(mAtmo);
              this.disposables.push(() => {
                mAtmoGeo.dispose();
                mAtmoMat.dispose();
              });
            }

            // Delicate moon orbital path ring
            const mSegs = 72;
            const mPts: THREE.Vector3[] = [];
            for (let s = 0; s < mSegs; s++) {
              const a = (s / mSegs) * Math.PI * 2;
              mPts.push(
                new THREE.Vector3(
                  Math.cos(a) * mData.orbitRadius,
                  0,
                  Math.sin(a) * mData.orbitRadius,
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
            this.disposables.push(() => {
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
            });
          }
        }

        // Crisp Orbital Path Ring
        let orbitLine: THREE.LineLoop | undefined;
        if (data.orbitRadius > 0) {
          const segs = 160;
          const pts: THREE.Vector3[] = [];
          for (let s = 0; s < segs; s++) {
            const a = (s / segs) * Math.PI * 2;
            pts.push(new THREE.Vector3(Math.cos(a) * data.orbitRadius, 0, Math.sin(a) * data.orbitRadius));
          }
          const orbitGeo = new THREE.BufferGeometry().setFromPoints(pts);
          const orbitMat = new THREE.LineBasicMaterial({
            color: data.swatch,
            transparent: true,
            opacity: 0.22,
          });
          orbitLine = new THREE.LineLoop(orbitGeo, orbitMat);
          this.scene.add(orbitLine);
          this.disposables.push(() => {
            orbitGeo.dispose();
            orbitMat.dispose();
          });
        }

        const rt: PlanetRuntime = {
          data,
          pivot,
          tiltGroup,
          mesh,
          clouds,
          ringMat,
          moons,
          orbitLine,
          angle: data.initialAngle,
          worldPos: new THREE.Vector3(),
        };
        for (const m of moons) {
          this.moonMap.set(m.data.id, { moon: m, host: rt });
        }
        // Attach Earth's LEO / MEO / GEO / L2 satellite orbital system directly to Earth
        if (data.id === 'earth') {
          this.earthSatellites = createEarthSatelliteSystem(data.radius);
          pivot.add(this.earthSatellites.group);
          this.disposables.push(() => this.earthSatellites?.dispose());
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
      };
      this.planets.push(sunRt);
      this.planetMap.set(data.id, sunRt);
    }
  }

  private buildAsteroidBelt(): void {
    const count = 420;
    const geo = new THREE.DodecahedronGeometry(0.68, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.12,
    });
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
      const radius = 212 + Math.random() * 28;
      const y = (Math.random() - 0.5) * 9;
      dummy.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      dummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      const sx = 0.55 + Math.random() * 1.45;
      const sy = 0.45 + Math.random() * 1.1;
      const sz = 0.55 + Math.random() * 1.45;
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
    this.scene.add(inst);

    this.disposables.push(() => {
      geo.dispose();
      mat.dispose();
    });
  }

  private buildSpaceMissionsAndHeliosphere(): void {
    // 1. Heliosphere Bubble & Solar Wind Pulse System
    this.heliosphere = createHeliospherePulseSystem();
    this.heliosphere.setVisible(this.heliosphereVisible);
    this.scene.add(this.heliosphere.group);
    this.disposables.push(() => this.heliosphere.dispose());

    // 2. Deep Space Human Probes (Parker, JWST, Psyche, Juno, New Horizons, Pioneer 10, Voyager 2, Voyager 1)
    for (const pData of DEEP_SPACE_PROBES) {
      const rig = createDeepSpaceProbeRig(pData);
      this.scene.add(rig.group);
      this.scene.add(rig.trajectoryLine);
      this.deepSpaceProbes.push(rig);
      this.probeMap.set(pData.id, rig);
      this.disposables.push(() => rig.dispose());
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
    // Slow orbital motion slightly during orbit inspection so landmarks are easy to read
    const orbitTimeScale = this.flightMode === 'orbit' ? 0.12 : 0.45;
    for (const p of this.planets) {
      if (p.data.orbitRadius > 0) {
        p.angle += p.data.orbitSpeed * dt * orbitTimeScale;
        p.pivot.position.set(
          Math.cos(p.angle) * p.data.orbitRadius,
          0,
          Math.sin(p.angle) * p.data.orbitRadius,
        );
      }
      p.worldPos.copy(p.pivot.position);
      const rotScale = this.flightMode === 'orbit' && this.orbitPlanet === p ? 0.32 : 1.0;
      p.mesh.rotation.y += p.data.rotationSpeed * dt * rotScale;
      if (p.clouds) {
        p.clouds.rotation.y += p.data.rotationSpeed * dt * 1.24 * rotScale;
      }
      if (p.ringMat) {
        p.ringMat.uniforms.uPlanetCenter.value.copy(p.worldPos);
        p.ringMat.uniforms.uTime.value = elapsed;
      }
      if (p.moons.length > 0) {
        const isOrbitingHere =
          (this.flightMode === 'orbit' && this.orbitPlanet === p) ||
          (this.flightMode === 'moon-orbit' && this.orbitMoon?.host === p);
        const moonTimeScale = isOrbitingHere ? 0.3 : 0.72;
        for (const m of p.moons) {
          m.angle += m.data.orbitSpeed * dt * moonTimeScale;
          m.mesh.position.set(
            Math.cos(m.angle) * m.data.orbitRadius,
            0,
            Math.sin(m.angle) * m.data.orbitRadius,
          );
          m.mesh.rotation.y += dt * (m.data.irregular ? 0.6 : 0.32);
        }
      }
    }
    this.asteroids.rotation.y += dt * 0.008;
    this.earthSatellites?.update(dt);
    this.heliosphere.update(elapsed);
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

  public flyToPlanet(planetId: string): void {
    const target = this.planetMap.get(planetId);
    if (!target) return;

    this.cleanupSurfaceWorld();
    if (this.flightMode === 'orbit' && this.orbitPlanet === target) {
      return;
    }

    this.orbitPlanet = null;
    this.orbitMoon = null;
    this.inspectProbe = null;
    this.autopilotKind = 'planet';
    this.autopilotTarget = target;
    this.autopilotMoonTarget = null;
    this.autopilotProbeTarget = null;
    this.autopilotStartPos.copy(this.shuttlePos);
    const dist = this.shuttlePos.distanceTo(target.worldPos);
    this.autopilotDuration = THREE.MathUtils.clamp(1.25 + dist / 145, 1.35, 3.2);
    this.autopilotElapsed = 0;
    this.flightMode = 'autopilot';
    this.audio.playChime('launch');
    this.emitTelemetry(true);
  }

  public flyToMoon(moonId: string): void {
    const entry = this.moonMap.get(moonId);
    if (!entry) return;

    this.cleanupSurfaceWorld();
    if (this.flightMode === 'moon-orbit' && this.orbitMoon?.moon.data.id === moonId) {
      return;
    }

    entry.host.pivot.updateMatrixWorld(true);
    entry.moon.mesh.getWorldPosition(entry.moon.worldPos);

    this.orbitPlanet = null;
    this.orbitMoon = null;
    this.inspectProbe = null;
    this.autopilotKind = 'moon';
    this.autopilotTarget = null;
    this.autopilotMoonTarget = entry;
    this.autopilotProbeTarget = null;
    this.autopilotStartPos.copy(this.shuttlePos);
    const dist = this.shuttlePos.distanceTo(entry.moon.worldPos);
    this.autopilotDuration = THREE.MathUtils.clamp(0.95 + dist / 140, 1.0, 2.8);
    this.autopilotElapsed = 0;
    this.flightMode = 'autopilot';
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
    this.autopilotDuration = THREE.MathUtils.clamp(1.6 + dist / 240, 1.8, 3.6);
    this.autopilotElapsed = 0;
    this.flightMode = 'autopilot';
    this.audio.playChime('launch');
    this.emitTelemetry(true);
  }

  public flyToInterstellarSpace(): void {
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
    this.inspectYawOffset = 0.45;
    this.inspectPitchOffset = 0.22;
    this.audio.playChime('arrive');
    this.emitTelemetry(true);
  }

  public landOnActivePlanet(): void {
    if (!this.orbitPlanet || !this.orbitPlanet.data.landable) return;
    const planet = this.orbitPlanet.data;
    this.cleanupSurfaceWorld();
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.surfaceWorld = new MoonSurfaceWorld(
      resolvePlanetLandingTarget(planet),
      w / h,
      maxAniso,
      this.scene.environment,
    );
    this.flightMode = 'surface';
    this.audio.playChime('launch');
    this.emitTelemetry(true);
  }

  public landOnActiveMoon(): void {
    if (!this.orbitMoon) return;
    const { moon, host } = this.orbitMoon;
    this.cleanupSurfaceWorld();
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.surfaceWorld = new MoonSurfaceWorld(
      resolveMoonLandingTarget(moon.data, host.data),
      w / h,
      maxAniso,
      this.scene.environment,
    );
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
    this.heliosphere.setVisible(visible);
    if (visible) {
      this.heliosphere.triggerBurst(this.clock.elapsedTime);
    }
  }

  public triggerHeliospherePulse(): void {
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
      } else if (this.autopilotKind === 'heliopause') {
        // Approach just inside the Heliopause Boundary Marker Gate (past Termination Shock at 595u)
        _v1.copy(this.heliosphere.heliopausePos).normalize();
        _v2.copy(this.heliosphere.heliopausePos).addScaledVector(_v1, -26);
      } else if (this.autopilotKind === 'interstellar') {
        // Punch directly through the Heliopause Gate into Interstellar Space (~155 AU)
        _v1.copy(this.heliosphere.heliopausePos).normalize();
        _v2.copy(this.heliosphere.heliopausePos).addScaledVector(_v1, 125);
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

      const warpArc = Math.sin(tRaw * Math.PI);
      this.warpVisual = THREE.MathUtils.damp(this.warpVisual, warpArc * 1.15, 6, dt);
      this.bankAngle = THREE.MathUtils.damp(this.bankAngle, warpArc * 0.22, 4, dt);

      if (tRaw >= 1) {
        if (this.autopilotKind === 'planet' && this.autopilotTarget) {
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

      const boostActive = this.input.boost;
      const inOuterSpace = this.shuttlePos.length() > 500;
      const maxSpeed = boostActive ? (inOuterSpace ? 245 : 168) : inOuterSpace ? 82 : 56;
      if (this.input.brake) {
        this.speed = THREE.MathUtils.damp(this.speed, 0, 5.5, dt);
      } else if (this.input.forward || boostActive) {
        this.speed = THREE.MathUtils.damp(this.speed, maxSpeed, boostActive ? 3.2 : 2.6, dt);
      } else if (this.input.backward) {
        this.speed = THREE.MathUtils.damp(this.speed, -22, 3.2, dt);
      } else {
        this.speed = THREE.MathUtils.damp(this.speed, this.speed * 0.92, 1.4, dt);
      }

      _v2.copy(_fwd).applyQuaternion(this.shuttleQuat);
      this.shuttleVel.copy(_v2).multiplyScalar(this.speed);
      this.shuttlePos.addScaledVector(this.shuttleVel, dt);

      // Allow deep flight past Termination Shock (595u) & Heliopause (668u) deep into Interstellar Space (1320u)
      if (this.shuttlePos.length() > DEEP_SPACE_BOUNDARIES.INTERSTELLAR_MAX_RADIUS) {
        this.shuttlePos.setLength(DEEP_SPACE_BOUNDARIES.INTERSTELLAR_MAX_RADIUS);
      }

      for (const p of this.planets) {
        _v3.subVectors(this.shuttlePos, p.worldPos);
        const dist = _v3.length();
        const minDist = p.data.radius + 3.2;
        if (dist < minDist && dist > 0.001) {
          _v3.normalize().multiplyScalar(minDist);
          this.shuttlePos.copy(p.worldPos).add(_v3);
        }
      }

      const targetWarp = boostActive && this.speed > 55 ? Math.min(1, (this.speed - 55) / 85) : 0;
      this.warpVisual = THREE.MathUtils.damp(this.warpVisual, targetWarp, 4.5, dt);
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

    // Apply transform & aerodynamic visual bank to the Space Shuttle mesh
    this.shuttle.group.position.copy(this.shuttlePos);
    this.shuttle.group.quaternion.copy(this.shuttleQuat);
    this.shuttle.group.rotateZ(this.bankAngle);

    const throttleNorm = Math.min(1, Math.abs(this.speed) / 60);
    this.shuttle.updateEffects(elapsed, throttleNorm, this.warpVisual);
    this.updateWarpStreaks(dt, this.warpVisual);
    this.audio.updateThrust(throttleNorm, this.warpVisual);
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
        // Cockpit camera while orbiting
        _v1.set(0, 0.78, -0.75).applyQuaternion(this.shuttleQuat).add(this.shuttlePos);
        _v2.set(0, 0.35, -36).applyQuaternion(this.shuttleQuat).add(this.shuttlePos);
        this.camPos.copy(_v1);
        this.camLook.lerp(_v2, 1 - Math.exp(-16 * dt));
        this.camera.position.copy(this.camPos);
        this.camera.up.set(0, 1, 0).applyQuaternion(this.shuttleQuat);
        this.camera.lookAt(this.camLook);
        this.camera.up.set(0, 1, 0);
        this.shuttle.group.visible = true;
      }
    } else if (this.cameraMode === 'cockpit') {
      _v1.set(0, 0.78, -0.75).applyQuaternion(this.shuttleQuat).add(this.shuttlePos);
      _v2.set(0, 0.35, -36).applyQuaternion(this.shuttleQuat).add(this.shuttlePos);
      this.camPos.copy(_v1);
      this.camLook.lerp(_v2, 1 - Math.exp(-16 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.up.set(0, 1, 0).applyQuaternion(this.shuttleQuat);
      this.camera.lookAt(this.camLook);
      this.camera.up.set(0, 1, 0);
      this.shuttle.group.visible = true;
    } else {
      const chaseBack = 7.4 + this.warpVisual * 2.4;
      const chaseUp = 2.35 + this.warpVisual * 0.35;
      _v1.set(0, chaseUp, chaseBack).applyQuaternion(this.shuttleQuat).add(this.shuttlePos);
      _v2.set(0, 0.4, -18).applyQuaternion(this.shuttleQuat).add(this.shuttlePos);

      this.camPos.lerp(_v1, 1 - Math.exp(-7.5 * dt));
      this.camLook.lerp(_v2, 1 - Math.exp(-10 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      this.shuttle.group.visible = true;
    }

    const isInspect =
      this.flightMode === 'orbit' ||
      this.flightMode === 'moon-orbit' ||
      this.flightMode === 'probe-inspect';
    const targetFov = isInspect ? 46 : 58 + this.warpVisual * 17;
    if (Math.abs(this.currentFov - targetFov) > 0.05) {
      this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 5, dt);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private projectMarkersAndPins(): {
    markers: ProjectedMarker[];
    pins: ProjectedPin[];
    moons: ProjectedMoon[];
    probes: ProjectedProbe[];
    heliopauseMarker: ProjectedHeliopauseMarker | null;
  } {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const markers: ProjectedMarker[] = [];
    const pins: ProjectedPin[] = [];
    const moons: ProjectedMoon[] = [];
    const probes: ProjectedProbe[] = [];
    let heliopauseMarker: ProjectedHeliopauseMarker | null = null;

    if (this.flightMode === 'surface') {
      return { markers, pins, moons, probes, heliopauseMarker };
    }

    // Project planet, deep space probe, and Heliopause boundary waypoints during free flight / autopilot
    if (this.flightMode === 'free' || this.flightMode === 'autopilot') {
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
          distanceLabel: dist < 40 ? `${(dist * 1200).toFixed(0)} km` : `${(dist / 140).toFixed(2)} AU`,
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

      // Project the deep-space Heliopause Boundary Marker Gate
      if (this.heliosphereVisible) {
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

    return { markers, pins, moons, probes, heliopauseMarker };
  }

  private computeHeliocentricAU(sceneRadius: number): number {
    if (sceneRadius <= 140) return sceneRadius / 140;
    if (sceneRadius <= 516) return 1.0 + ((sceneRadius - 140) / 376) * 29.1;
    if (sceneRadius <= DEEP_SPACE_BOUNDARIES.TERMINATION_SHOCK_RADIUS) {
      return 30.1 + ((sceneRadius - 516) / (DEEP_SPACE_BOUNDARIES.TERMINATION_SHOCK_RADIUS - 516)) * 54.9;
    }
    if (sceneRadius <= DEEP_SPACE_BOUNDARIES.HELIOPAUSE_RADIUS) {
      return (
        85.0 +
        ((sceneRadius - DEEP_SPACE_BOUNDARIES.TERMINATION_SHOCK_RADIUS) /
          (DEEP_SPACE_BOUNDARIES.HELIOPAUSE_RADIUS - DEEP_SPACE_BOUNDARIES.TERMINATION_SHOCK_RADIUS)) *
          36.0
      );
    }
    return 121.0 + (sceneRadius - DEEP_SPACE_BOUNDARIES.HELIOPAUSE_RADIUS) * 0.22;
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

    const { markers, pins, moons, probes, heliopauseMarker } = this.projectMarkersAndPins();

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
      cameraMode: this.cameraMode,
      speedKms: Math.round(Math.abs(this.speed) * 420),
      throttlePct: Math.min(100, Math.round((Math.abs(this.speed) / 54) * 100)),
      boosting: this.warpVisual > 0.15,
      autopilotTargetId,
      autopilotTargetName,
      autopilotProgress: this.autopilotKind
        ? Math.min(1, this.autopilotElapsed / this.autopilotDuration)
        : 0,
      orbitPlanetId: this.orbitPlanet ? this.orbitPlanet.data.id : null,
      orbitMoonId: this.orbitMoon ? this.orbitMoon.moon.data.id : null,
      orbitMoonHostId: this.orbitMoon ? this.orbitMoon.host.data.id : null,
      inspectProbeId: this.inspectProbe ? this.inspectProbe.data.id : null,
      nearbyPlanetId,
      nearbyMoonId,
      nearbyMoonName,
      nearestBodyName: closestName,
      nearestDistanceLabel: Number.isFinite(closestDist)
        ? closestDist < 40
          ? `${(closestDist * 1200).toFixed(0)} km`
          : `${(closestDist / 140).toFixed(2)} AU`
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
      surface,
    });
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
        this.stepCamera(dt);
        this.renderer.render(this.scene, this.camera);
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
    this.shuttle.dispose();
    this.audio.dispose();
    this.disposables.forEach((fn) => fn());
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
