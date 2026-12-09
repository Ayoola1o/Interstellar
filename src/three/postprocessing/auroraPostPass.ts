import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  createWarpTunnelPostPass,
  WarpTunnelPostParams,
} from './warpTunnelPostPass';

export type { WarpTunnelPostParams };

export interface AuroraScreenBody {
  /** Screen-space UV center (0..1, 0..1) */
  centerX: number;
  centerY: number;
  /** Apparent angular radius in normalized viewport height units */
  radiusY: number;
  /** Projected 2D magnetic north-pole axis direction (unit vector) */
  axisX: number;
  axisY: number;
  /** Magnetic aurora strength (0..1.8) */
  strength: number;
  colorA: THREE.Color;
  colorB: THREE.Color;
}

const MAX_AURORA_BODIES = 4;

const AtmosphericAuroraShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uAspect: { value: 1.77 },
    uBodyCount: { value: 0 },
    // xy = screen UV center, z = apparent radiusY, w = magnetic aurora strength
    uBodies: {
      value: Array.from({ length: MAX_AURORA_BODIES }, () => new THREE.Vector4(0, 0, 0, 0)),
    },
    // xy = projected 2D magnetic north axis
    uAxes: {
      value: Array.from({ length: MAX_AURORA_BODIES }, () => new THREE.Vector2(0, 1)),
    },
    uColorsA: {
      value: Array.from({ length: MAX_AURORA_BODIES }, () => new THREE.Color(0x22c55e)),
    },
    uColorsB: {
      value: Array.from({ length: MAX_AURORA_BODIES }, () => new THREE.Color(0x38bdf8)),
    },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uAspect;
    uniform int uBodyCount;
    uniform vec4 uBodies[${MAX_AURORA_BODIES}];
    uniform vec2 uAxes[${MAX_AURORA_BODIES}];
    uniform vec3 uColorsA[${MAX_AURORA_BODIES}];
    uniform vec3 uColorsB[${MAX_AURORA_BODIES}];
    varying vec2 vUv;

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float noise2(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash21(i);
      float b = hash21(i + vec2(1.0, 0.0));
      float c = hash21(i + vec2(0.0, 1.0));
      float d = hash21(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }

    float fbm2(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 3; i++) {
        v += a * noise2(p);
        p = p * 2.08 + vec2(1.7, 3.1);
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      vec3 auroraAccum = vec3(0.0);

      for (int i = 0; i < ${MAX_AURORA_BODIES}; i++) {
        if (i >= uBodyCount) break;
        vec4 body = uBodies[i];
        float r = body.z;
        float strength = body.w;
        if (r < 0.008 || strength <= 0.001) continue;

        // Aspect-corrected offset from projected planet center
        vec2 delta = vUv - body.xy;
        delta.x *= uAspect;

        float dist = length(delta);
        if (dist > r * 1.48) continue;

        // Rotate into planet's 2D projected magnetic axis frame (+Y = North Magnetic Pole)
        vec2 north = normalize(uAxes[i]);
        vec2 east = vec2(north.y, -north.x);
        vec2 local = vec2(dot(delta, east), dot(delta, north)) / r;

        float radial = length(local);
        float absY = abs(local.y);
        float ang = atan(local.x, local.y);

        // Polar geomagnetic oval band (concentrated around North & South magnetic poles & atmospheric limb)
        float poleZone = smoothstep(0.46, 0.92, absY);
        float atmosphericHalo =
          smoothstep(0.68, 0.98, radial) * (1.0 - smoothstep(1.02, 1.42, radial));
        float polarCrown =
          smoothstep(0.55, 0.96, radial) * (1.0 - smoothstep(0.98, 1.36, radial)) * poleZone;

        // Dynamic flickering aurora curtain ribbons streaming along magnetic field lines
        float curtainWave = sin(local.x * 16.0 + uTime * 2.4 + fbm2(vec2(local.x * 4.5, uTime * 0.7)) * 4.2);
        float ribbonA = 0.5 + 0.5 * curtainWave;
        float ribbonB = fbm2(vec2(ang * 5.2 + uTime * 0.65, radial * 6.5 - uTime * 1.35));

        // Rapid geomagnetic substorm flicker modulation
        float flicker =
          0.62 +
          0.26 * sin(uTime * 7.8 + local.x * 11.0 + float(i) * 2.1) +
          0.18 * cos(uTime * 13.4 - absY * 9.0);
        flicker = clamp(flicker, 0.35, 1.25);

        // Tall shimmering curtains extending gently outward above the polar horizon
        float streamer = pow(max(0.0, ribbonA * 0.55 + ribbonB * 0.65), 1.45) * flicker;
        float mask = (polarCrown * 1.15 + atmosphericHalo * poleZone * 0.58) * streamer;

        // Blend primary (e.g. emerald green) & secondary (e.g. electric cyan/violet) with altitude gradient
        float altGrad = clamp((radial - 0.78) * 2.4 + ribbonB * 0.35, 0.0, 1.0);
        vec3 col = mix(uColorsA[i], uColorsB[i], altGrad);

        auroraAccum += col * mask * strength * 0.72;
      }

      gl_FragColor = vec4(base.rgb + auroraAccum, base.a);
    }
  `,
};

export interface AtmosphericAuroraPipeline {
  composer: EffectComposer;
  updateBodies: (elapsed: number, aspect: number, bodies: AuroraScreenBody[]) => void;
  updateWarpTunnel: (params: WarpTunnelPostParams) => void;
  setSize: (width: number, height: number) => void;
  render: () => void;
  dispose: () => void;
}

export function createAtmosphericAuroraPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
): AtmosphericAuroraPipeline {
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const auroraPass = new ShaderPass(AtmosphericAuroraShader);
  const warpTunnelPost = createWarpTunnelPostPass();
  const outputPass = new OutputPass();

  composer.addPass(renderPass);
  composer.addPass(auroraPass);
  composer.addPass(warpTunnelPost.pass);
  composer.addPass(outputPass);

  const bodiesUniform = auroraPass.uniforms.uBodies.value as THREE.Vector4[];
  const axesUniform = auroraPass.uniforms.uAxes.value as THREE.Vector2[];
  const colorsAUniform = auroraPass.uniforms.uColorsA.value as THREE.Color[];
  const colorsBUniform = auroraPass.uniforms.uColorsB.value as THREE.Color[];

  return {
    composer,
    updateBodies: (elapsed: number, aspect: number, bodies: AuroraScreenBody[]) => {
      auroraPass.uniforms.uTime.value = elapsed;
      auroraPass.uniforms.uAspect.value = aspect;
      const count = Math.min(MAX_AURORA_BODIES, bodies.length);
      auroraPass.uniforms.uBodyCount.value = count;
      for (let i = 0; i < count; i++) {
        const b = bodies[i];
        bodiesUniform[i].set(b.centerX, b.centerY, b.radiusY, b.strength);
        axesUniform[i].set(b.axisX, b.axisY);
        colorsAUniform[i].copy(b.colorA);
        colorsBUniform[i].copy(b.colorB);
      }
      for (let i = count; i < MAX_AURORA_BODIES; i++) {
        bodiesUniform[i].set(0, 0, 0, 0);
      }
    },
    updateWarpTunnel: (params: WarpTunnelPostParams) => {
      warpTunnelPost.update(params);
    },
    setSize: (width: number, height: number) => {
      composer.setSize(width, height);
    },
    render: () => {
      composer.render();
    },
    dispose: () => {
      warpTunnelPost.dispose();
      composer.dispose();
    },
  };
}
