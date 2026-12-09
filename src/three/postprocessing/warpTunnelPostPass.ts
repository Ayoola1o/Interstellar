import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export interface WarpTunnelPostParams {
  /** Elapsed simulation time in seconds */
  elapsed: number;
  /** Viewport aspect ratio (width / height) */
  aspect: number;
  /** Overall post-processing warp tunnel intensity (0 = off, 1 = peak warp corridor, up to 1.35) */
  intensity: number;
  /** Brief spool-up / orbital-capture Alcubierre shockwave flash (0..1) */
  spoolFlash: number;
  /** Normalized warp cruise velocity factor (0..1) controlling radial streak length & tunnel scroll speed */
  warpSpeedNorm: number;
  /** Normalized screen-space vanishing point X (default 0.5) */
  centerX: number;
  /** Normalized screen-space vanishing point Y (default 0.5) */
  centerY: number;
}

const WarpTunnelPostShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uAspect: { value: 1.77 },
    uIntensity: { value: 0 },
    uSpoolFlash: { value: 0 },
    uWarpSpeedNorm: { value: 0 },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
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
    uniform float uIntensity;
    uniform float uSpoolFlash;
    uniform float uWarpSpeedNorm;
    uniform vec2 uCenter;
    varying vec2 vUv;

    float hash21(vec2 p) {
      p = fract(p * vec2(127.1, 311.7));
      p += dot(p, p + 34.53);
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

    void main() {
      float strength = clamp(uIntensity, 0.0, 1.35);
      float flash = clamp(uSpoolFlash, 0.0, 1.0);
      if (strength <= 0.001 && flash <= 0.001) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }

      // Aspect-corrected polar coordinates around the flight vanishing point
      vec2 delta = vUv - uCenter;
      vec2 aspectDelta = vec2(delta.x * uAspect, delta.y);
      float r = length(aspectDelta);
      float angle = atan(aspectDelta.y, aspectDelta.x);

      // Keep the central spacecraft hull sharp while ramping distortion smoothly outward
      float edgeMask = smoothstep(0.11, 0.68, r);
      float outerTunnel = smoothstep(0.18, 0.78, r);

      // 1. High-speed spacetime distortion tunnel (radial barrel/pinch lensing + travelling compression waves)
      float waveSpeed = 9.5 + uWarpSpeedNorm * 8.5;
      float compressionWave = sin(r * 17.0 - uTime * waveSpeed) * 0.018 * outerTunnel;
      float pinch = (0.145 * r * r + compressionWave) * edgeMask * (strength + flash * 0.35);

      // Subtle torsional slipstream shear at extreme periphery
      float twistAmt = 0.045 * outerTunnel * strength * sin(uTime * 2.2 + r * 5.0);
      float cs = cos(twistAmt);
      float sn = sin(twistAmt);
      vec2 twistedDelta = mat2(cs, -sn, sn, cs) * delta;
      vec2 warpedUv = clamp(uCenter + twistedDelta * (1.0 - pinch), vec2(0.002), vec2(0.998));

      // 2. 10-tap radial zoom motion blur along velocity rays + relativistic Doppler RGB split
      float blurSpan = (0.042 + uWarpSpeedNorm * 0.072) * edgeMask * (strength + flash * 0.3);
      vec2 radialStep = (warpedUv - uCenter) * blurSpan;

      vec3 accum = vec3(0.0);
      float totalWeight = 0.0;
      const int TAPS = 10;
      for (int i = 0; i < TAPS; i++) {
        float t = float(i) / float(TAPS - 1);
        float w = 1.0 - t * 0.62;
        vec2 sampleUv = clamp(warpedUv - radialStep * t, vec2(0.002), vec2(0.998));
        vec3 s = texture2D(tDiffuse, sampleUv).rgb;
        // Boost bright starlight & thruster highlights slightly along the motion trail so stars streak vividly
        float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
        float streakBoost = 1.0 + smoothstep(0.55, 1.25, lum) * t * 0.45 * strength;
        accum += s * w * streakBoost;
        totalWeight += w;
      }
      vec3 blurred = accum / max(totalWeight, 1e-4);

      // Relativistic chromatic aberration near the tunnel walls (blueshift inner, cyan/violet outer)
      float chroma = (0.0055 + uWarpSpeedNorm * 0.0085) * outerTunnel * (strength + flash * 0.4);
      vec2 chromaOffset = delta * chroma;
      float rChan = texture2D(tDiffuse, clamp(warpedUv + chromaOffset, vec2(0.002), vec2(0.998))).r;
      float bChan = texture2D(tDiffuse, clamp(warpedUv - chromaOffset * 1.15, vec2(0.002), vec2(0.998))).b;
      vec3 baseCol = vec3(
        mix(blurred.r, rChan, 0.42 * outerTunnel * min(1.0, strength)),
        blurred.g,
        mix(blurred.b, bChan, 0.48 * outerTunnel * min(1.0, strength))
      );

      // 3. Procedural high-speed camera streak filaments & luminous slipstream distortion tunnel
      float logR = log(max(r, 0.04));
      float scrollSpeed = 4.6 + uWarpSpeedNorm * 6.4;
      float radialFlow = logR * 3.8 - uTime * scrollSpeed;

      // Wrap angle seamlessly via sin/cos projection so there is never an atan(-pi..pi) seam
      vec2 angDir = vec2(cos(angle), sin(angle));
      float streakA = noise2(angDir * 11.5 + vec2(radialFlow * 1.15, radialFlow * 0.85));
      float streakB = noise2(angDir * 27.0 + vec2(-radialFlow * 1.9, radialFlow * 1.6));
      float fineRays = pow(clamp(streakA * 0.56 + streakB * 0.62, 0.0, 1.0), 3.1);

      // Radial high-velocity slipstream ribs pulsing outward from the tunnel vanishing point
      float phaseRing = pow(0.5 + 0.5 * sin(logR * 15.0 - uTime * (9.0 + uWarpSpeedNorm * 6.0)), 5.0);
      float angularFilaments = pow(0.5 + 0.5 * sin(angle * 22.0 + sin(radialFlow * 1.4) * 2.2), 6.0);

      vec3 colCore = vec3(0.76, 0.96, 1.0);
      vec3 colCyan = vec3(0.24, 0.82, 1.0);
      vec3 colViolet = vec3(0.56, 0.34, 1.0);

      vec3 tunnelCol = mix(colCyan, colCore, clamp(fineRays * 1.4, 0.0, 1.0));
      tunnelCol = mix(tunnelCol, colViolet, smoothstep(0.32, 0.92, r) * 0.48 + angularFilaments * 0.22);

      float streakEnergy = (fineRays * 0.85 + angularFilaments * 0.32 + phaseRing * 0.24) * outerTunnel;
      vec3 finalCol = baseCol * (1.0 - outerTunnel * min(1.0, strength) * 0.16);
      finalCol += tunnelCol * streakEnergy * strength * (0.42 + uWarpSpeedNorm * 0.34);

      // 4. Alcubierre warp engagement / deceleration shockwave ring pulse
      if (flash > 0.005) {
        float shockRadius = mix(0.22, 0.86, 1.0 - flash);
        float shockRing = exp(-pow((r - shockRadius) * 11.5, 2.0)) * flash;
        finalCol += mix(colCyan, colCore, 0.65) * shockRing * 0.58;
      }

      gl_FragColor = vec4(finalCol, 1.0);
    }
  `,
};

export interface WarpTunnelPostPassController {
  pass: ShaderPass;
  update: (params: WarpTunnelPostParams) => void;
  dispose: () => void;
}

/**
 * Creates a full-screen Three.js ShaderPass implementing the high-speed Warp Tunnel
 * post-processing effect: radial zoom motion-blur streaks, spacetime distortion lensing,
 * relativistic chromatic aberration, and procedural slipstream light filaments.
 */
export function createWarpTunnelPostPass(): WarpTunnelPostPassController {
  const pass = new ShaderPass(WarpTunnelPostShader);
  pass.enabled = false;

  const centerUniform = pass.uniforms.uCenter.value as THREE.Vector2;

  return {
    pass,
    update(params: WarpTunnelPostParams) {
      const intensity = THREE.MathUtils.clamp(params.intensity, 0, 1.35);
      const spoolFlash = THREE.MathUtils.clamp(params.spoolFlash, 0, 1);
      const active = intensity > 0.004 || spoolFlash > 0.004;
      pass.enabled = active;
      if (!active) return;

      pass.uniforms.uTime.value = params.elapsed;
      pass.uniforms.uAspect.value = params.aspect;
      pass.uniforms.uIntensity.value = intensity;
      pass.uniforms.uSpoolFlash.value = spoolFlash;
      pass.uniforms.uWarpSpeedNorm.value = THREE.MathUtils.clamp(params.warpSpeedNorm, 0, 1);
      centerUniform.set(
        THREE.MathUtils.clamp(params.centerX, 0.38, 0.62),
        THREE.MathUtils.clamp(params.centerY, 0.38, 0.62),
      );
    },
    dispose() {
      pass.dispose();
    },
  };
}
