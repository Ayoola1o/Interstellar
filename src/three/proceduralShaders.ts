import * as THREE from 'three';
import { SurfaceBiome } from '../data/solarSystem';

export type RingStyle = 'saturn' | 'uranus' | 'jupiter' | 'neptune';

export interface PlanetarySurfaceUniforms {
  uAtmoDensity: { value: number };
  uBaseAtmoDensity: { value: number };
  uBaseBiome: { value: number };
  uAtmoColor: { value: THREE.Color };
  uSunPos: { value: THREE.Vector3 };
  uPlanetCenter: { value: THREE.Vector3 };
  uPlanetRadius: { value: number };
  uIsGasGiant: { value: number };
  uHasRings: { value: number };
  uRingInner: { value: number };
  uRingOuter: { value: number };
  uRingStyle: { value: number };
  uRingNormal: { value: THREE.Vector3 };
  uTime: { value: number };
}

export function biomeToCode(biome: SurfaceBiome): number {
  switch (biome) {
    case 'barren':
      return 0;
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

export function ringStyleToCode(style: RingStyle): number {
  switch (style) {
    case 'saturn':
      return 0;
    case 'uranus':
      return 1;
    case 'jupiter':
      return 2;
    case 'neptune':
      return 3;
    default:
      return 0;
  }
}

export function createPlanetarySurfaceUniforms(params: {
  atmosphericDensity: number;
  biome: SurfaceBiome;
  atmosphereColor: string;
  planetRadius: number;
  isGasGiant: boolean;
  rings?: {
    innerRadius: number;
    outerRadius: number;
    style: RingStyle;
  };
}): PlanetarySurfaceUniforms {
  const density = THREE.MathUtils.clamp(params.atmosphericDensity, 0, 1);
  return {
    uAtmoDensity: { value: density },
    uBaseAtmoDensity: { value: density },
    uBaseBiome: { value: biomeToCode(params.biome) },
    uAtmoColor: { value: new THREE.Color(params.atmosphereColor) },
    uSunPos: { value: new THREE.Vector3(0, 0, 0) },
    uPlanetCenter: { value: new THREE.Vector3(0, 0, 0) },
    uPlanetRadius: { value: params.planetRadius },
    uIsGasGiant: { value: params.isGasGiant ? 1.0 : 0.0 },
    uHasRings: { value: params.rings ? 1.0 : 0.0 },
    uRingInner: { value: params.rings ? params.rings.innerRadius : 0.0 },
    uRingOuter: { value: params.rings ? params.rings.outerRadius : 1.0 },
    uRingStyle: { value: params.rings ? ringStyleToCode(params.rings.style) : 0.0 },
    uRingNormal: { value: new THREE.Vector3(0, 1, 0) },
    uTime: { value: 0 },
  };
}

/**
 * Shared GLSL snippet computing procedural ring optical depth for Saturn, Uranus,
 * Jupiter, and Neptune—used by both the ring shader and ring-shadow projection onto planets.
 */
const RING_OPTICAL_DEPTH_GLSL = /* glsl */ `
float ringGaussian(float r, float center, float width) {
  float d = (r - center) / max(0.0001, width);
  return exp(-d * d);
}

// Returns vec2(opticalDepth, colorGradientT) for procedural planetary rings
vec2 evalProceduralRingStructure(float r, float theta, float style, float time) {
  if (style < 0.5) {
    // SATURN: D-ring, translucent C-ring, dense banded B-ring, Cassini Division + Huygens ringlet,
    // A-ring with Encke & Keeler gaps, and shepherd-braided F-ring.
    float dRing = smoothstep(0.00, 0.04, r) * (1.0 - smoothstep(0.05, 0.08, r)) * 0.14;
    float cRing = smoothstep(0.05, 0.11, r) * (1.0 - smoothstep(0.20, 0.235, r)) * 0.30;
    float bRing = smoothstep(0.21, 0.255, r) * (1.0 - smoothstep(0.575, 0.592, r)) * 0.94;
    // B-ring internal density ripples
    bRing *= 0.86 + 0.14 * sin(r * 145.0) * cos(r * 52.0);

    float cassiniGap = 1.0 - 0.96 * smoothstep(0.584, 0.594, r) * (1.0 - smoothstep(0.634, 0.644, r));
    float huygensRinglet = ringGaussian(r, 0.595, 0.0045) * 0.42;

    float aRing = smoothstep(0.638, 0.658, r) * (1.0 - smoothstep(0.912, 0.928, r)) * 0.68;
    float enckeGap = 1.0 - 0.92 * ringGaussian(r, 0.848, 0.0065);
    float keelerGap = 1.0 - 0.88 * ringGaussian(r, 0.910, 0.0035);

    // Braided F-ring with subtle shepherd-moon azimuthal kinks
    float fCenter = 0.968 + 0.0022 * sin(theta * 5.0 + time * 0.45) + 0.0011 * cos(theta * 11.0 - time * 0.3);
    float fRing = ringGaussian(r, fCenter, 0.0062) * 0.64;

    float mainTau = (dRing + cRing + bRing + aRing) * cassiniGap * enckeGap * keelerGap;
    float tau = max(max(mainTau, huygensRinglet), fRing);
    return vec2(clamp(tau, 0.0, 0.98), r);
  } else if (style < 1.5) {
    // URANUS: 13 narrow vertical rings (6, 5, 4, Alpha, Beta, Eta, Gamma, Delta, Lambda/Zeta dust,
    // plus the eccentric, variable-width Epsilon ring & faint outer Mu/Nu gossamer bands)
    float eccPhase = theta + 0.72;
    float epsCenter = 0.868 + 0.013 * sin(eccPhase);
    float epsWidth = 0.019 + 0.0075 * (0.5 + 0.5 * sin(eccPhase));
    float epsilonRing = ringGaussian(r, epsCenter, epsWidth) * 0.94;

    float innerRings =
      ringGaussian(r, 0.115, 0.008) * 0.34 + // Ring 6
      ringGaussian(r, 0.165, 0.008) * 0.38 + // Ring 5
      ringGaussian(r, 0.215, 0.008) * 0.40 + // Ring 4
      ringGaussian(r, 0.330, 0.010) * 0.50 + // Alpha
      ringGaussian(r, 0.410, 0.010) * 0.52 + // Beta
      ringGaussian(r, 0.520, 0.011) * 0.46 + // Eta
      ringGaussian(r, 0.595, 0.011) * 0.58 + // Gamma
      ringGaussian(r, 0.675, 0.012) * 0.62 + // Delta
      ringGaussian(r, 0.765, 0.009) * 0.30;  // Lambda

    // Outer Mu / Nu faint dusty ice rings
    float outerGossamer =
      ringGaussian(r, 0.945, 0.016) * 0.20 +
      ringGaussian(r, 0.982, 0.012) * 0.16;

    float zetaDust = smoothstep(0.03, 0.16, r) * (1.0 - smoothstep(0.88, 0.99, r)) * 0.11;
    float tau = clamp(epsilonRing + innerRings + outerGossamer + zetaDust, 0.0, 0.96);
    return vec2(tau, clamp(r * 0.85 + epsilonRing * 0.25, 0.0, 1.0));
  } else if (style < 2.5) {
    // JUPITER: Halo + Main gossamer ring
    float mainBand = ringGaussian(r, 0.48, 0.18) * 0.26;
    float innerHalo = smoothstep(0.05, 0.30, r) * (1.0 - smoothstep(0.35, 0.72, r)) * 0.14;
    return vec2(clamp(mainBand + innerHalo, 0.0, 0.36), r);
  } else {
    // NEPTUNE: Galle, Le Verrier, Lassell, Arago & clumped Adams ring arcs
    float leVerrier = ringGaussian(r, 0.38, 0.025) * 0.30;
    float arago = ringGaussian(r, 0.62, 0.022) * 0.24;
    float arcClump = 0.42 + 0.58 * smoothstep(-0.25, 0.72, sin(theta * 3.0 + 0.6) + 0.35 * cos(theta * 5.0));
    float adams = ringGaussian(r, 0.84, 0.028) * 0.50 * arcClump;
    float sheet = smoothstep(0.10, 0.28, r) * (1.0 - smoothstep(0.88, 0.98, r)) * 0.09;
    return vec2(clamp(leVerrier + arago + adams + sheet, 0.0, 0.62), r);
  }
}
`;

/**
 * Extends a planet's MeshStandardMaterial with a 3D procedural GLSL surface shader
 * that dynamically adjusts planetary visuals (icy, volcanic, desert, barren, terran,
 * atmospheric Rayleigh/Mie scattering, and real-time ring shadows on Saturn & Uranus)
 * based on the planet's live atmospheric density (`uAtmoDensity`).
 */
export function attachPlanetarySurfaceShader(
  material: THREE.MeshStandardMaterial,
  uniforms: PlanetarySurfaceUniforms,
  cacheKey: string,
): void {
  material.customProgramCacheKey = () => `planetary-surface-v2-${cacheKey}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying vec3 vObjPos;
        varying vec3 vObjNormal;
        varying vec3 vPlanetWorldPos;
        varying vec3 vPlanetWorldNormal;
        `,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vObjPos = position;
        vObjNormal = normalize(normal);
        vec4 pWorld = modelMatrix * vec4(transformed, 1.0);
        vPlanetWorldPos = pWorld.xyz;
        vPlanetWorldNormal = normalize(mat3(modelMatrix) * normal);
        `,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uAtmoDensity;
        uniform float uBaseAtmoDensity;
        uniform float uBaseBiome;
        uniform vec3 uAtmoColor;
        uniform vec3 uSunPos;
        uniform vec3 uPlanetCenter;
        uniform float uPlanetRadius;
        uniform float uIsGasGiant;
        uniform float uHasRings;
        uniform float uRingInner;
        uniform float uRingOuter;
        uniform float uRingStyle;
        uniform vec3 uRingNormal;
        uniform float uTime;

        varying vec3 vObjPos;
        varying vec3 vObjNormal;
        varying vec3 vPlanetWorldPos;
        varying vec3 vPlanetWorldNormal;

        float psHash(vec3 p) {
          p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float psNoise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(
              mix(psHash(i + vec3(0, 0, 0)), psHash(i + vec3(1, 0, 0)), f.x),
              mix(psHash(i + vec3(0, 1, 0)), psHash(i + vec3(1, 1, 0)), f.x),
              f.y
            ),
            mix(
              mix(psHash(i + vec3(0, 0, 1)), psHash(i + vec3(1, 0, 1)), f.x),
              mix(psHash(i + vec3(0, 1, 1)), psHash(i + vec3(1, 1, 1)), f.x),
              f.y
            ),
            f.z
          );
        }

        float psFbm(vec3 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * psNoise(p);
            p = p * 2.06 + vec3(13.1, 7.7, 5.3);
            a *= 0.5;
          }
          return v;
        }

        float psRidged(vec3 p) {
          float v = 0.0;
          float a = 0.55;
          for (int i = 0; i < 3; i++) {
            float n = 1.0 - abs(psNoise(p) * 2.0 - 1.0);
            v += a * n * n;
            p = p * 2.15 + vec3(4.2, 9.1, 2.7);
            a *= 0.48;
          }
          return v;
        }

        ${RING_OPTICAL_DEPTH_GLSL}
        `,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        #include <map_fragment>
        {
          vec3 unitP = normalize(vObjPos);
          float absLat = abs(unitP.y);
          float atmo = clamp(uAtmoDensity, 0.0, 1.0);
          float shift = clamp(abs(atmo - uBaseAtmoDensity) * 1.45, 0.0, 1.0);

          float macroN = psFbm(unitP * 3.8);
          float detailN = psFbm(unitP * 11.5);
          float ridgeN = psRidged(unitP * 6.5 + vec3(macroN * 1.1));

          // Procedural biome archetypes driven by atmospheric density & latitude
          // 1. Vacuum / Barren regolith (cratered silicate dust)
          float craterMask = smoothstep(0.62, 0.88, ridgeN);
          vec3 barrenCol = mix(vec3(0.36, 0.34, 0.33), vec3(0.62, 0.59, 0.56), macroN * 0.7 + craterMask * 0.3);

          // 2. Icy cryogenic crust (glacial rifts + bright polar/frozen sheen)
          float iceCrack = smoothstep(0.70, 0.90, ridgeN);
          vec3 icyCol = mix(vec3(0.76, 0.89, 0.96), vec3(0.28, 0.52, 0.72), iceCrack * 0.72 + (1.0 - macroN) * 0.25);

          // 3. Aeolian wind-swept desert (dunes + red-ochre canyon strata)
          float duneWave = 0.5 + 0.5 * sin(unitP.x * 26.0 + unitP.z * 14.0 + macroN * 5.0);
          vec3 desertCol = mix(vec3(0.62, 0.31, 0.17), vec3(0.86, 0.58, 0.34), duneWave * 0.45 + macroN * 0.55);
          desertCol = mix(desertCol, vec3(0.88, 0.91, 0.95), smoothstep(0.76, 0.92, absLat + macroN * 0.12));

          // 4. Temperate biosphere (oceans, emerald continents, alpine snow)
          float landMask = smoothstep(0.45, 0.56, macroN + (detailN - 0.5) * 0.22);
          vec3 oceanCol = mix(vec3(0.05, 0.18, 0.42), vec3(0.10, 0.36, 0.58), detailN);
          vec3 landCol = mix(vec3(0.18, 0.44, 0.22), vec3(0.58, 0.50, 0.34), smoothstep(0.55, 0.82, detailN));
          vec3 terranCol = mix(oceanCol, landCol, landMask);
          terranCol = mix(terranCol, vec3(0.92, 0.96, 1.0), smoothstep(0.72, 0.88, absLat + macroN * 0.1));

          // 5. Dense volcanic / greenhouse crust (basalt + glowing magma fissures + sulfur clouds)
          float swirl = psFbm(vec3(unitP.x * 4.5 + uTime * 0.025, unitP.y * 8.5, unitP.z * 4.5));
          vec3 volcanicCol = mix(vec3(0.24, 0.15, 0.11), vec3(0.82, 0.60, 0.30), swirl * 0.72 + macroN * 0.28);

          // Continuous biome spectrum controlled by atmospheric density
          vec3 densityBiomeCol;
          if (uIsGasGiant > 0.5) {
            // Gas & ice giants: banded zonal storms + super-rotating haze modulated by uAtmoDensity
            float bandY = unitP.y * 14.0 + (macroN - 0.5) * mix(0.6, 2.8, atmo);
            float zonal = 0.5 + 0.5 * sin(bandY + sin(bandY * 0.5) * 0.8);
            vec3 calmCore = mix(diffuseColor.rgb * 0.72, diffuseColor.rgb * 1.15, zonal);
            vec3 stormHaze = mix(calmCore, uAtmoColor * 1.08, smoothstep(0.35, 0.95, swirl) * 0.45);
            densityBiomeCol = mix(mix(icyCol, diffuseColor.rgb, 0.55), stormHaze, smoothstep(0.08, 0.85, atmo));
          } else {
            // Rocky worlds smoothly morph across atmospheric regimes as uAtmoDensity changes:
            // 0.0 -> Barren/Icy, 0.25 -> Desert, 0.58 -> Terran/Clouded, 0.95 -> Volcanic Greenhouse
            vec3 coldBase = (uBaseBiome > 2.5 && uBaseBiome < 3.5) ? icyCol : mix(barrenCol, icyCol, smoothstep(0.52, 0.85, absLat) * 0.65);
            vec3 c01 = mix(coldBase, desertCol, smoothstep(0.06, 0.30, atmo));
            vec3 c12 = mix(c01, terranCol, smoothstep(0.36, 0.62, atmo));
            densityBiomeCol = mix(c12, volcanicCol, smoothstep(0.72, 0.96, atmo));
          }

          // Blend procedural biome detail onto base planetary map:
          // Natural state keeps rich planet identity + adds subtle procedural micro-relief/biome tint;
          // As user dynamically adjusts atmospheric density away from natural value, procedural biome takes over smoothly.
          float naturalProcWeight = (uIsGasGiant > 0.5) ? 0.24 : 0.32;
          float blendW = clamp(naturalProcWeight + shift * 0.68, 0.0, 0.94);

          // Subtle natural biome enhancement matching the world's assigned biome
          vec3 naturalBoost = diffuseColor.rgb;
          if (uBaseBiome < 0.5) {
            naturalBoost *= 0.88 + 0.24 * (macroN * 0.6 + craterMask * 0.4);
          } else if (uBaseBiome < 1.5) {
            naturalBoost = mix(naturalBoost, desertCol, 0.24 * (0.4 + atmo * 0.6));
          } else if (uBaseBiome < 2.5) {
            naturalBoost = mix(naturalBoost, volcanicCol, 0.28);
          } else if (uBaseBiome < 3.5) {
            naturalBoost = mix(naturalBoost, icyCol, 0.26);
          } else {
            naturalBoost = mix(naturalBoost, terranCol, 0.16);
          }

          diffuseColor.rgb = mix(naturalBoost, densityBiomeCol, blendW);

          // Dynamic swirling atmospheric cloud veil that thickens with uAtmoDensity
          if (uIsGasGiant < 0.5) {
            float cloudVeil = smoothstep(0.46, 0.82, psFbm(unitP * 5.2 + vec3(uTime * 0.018, 0.0, -uTime * 0.012)));
            float cloudOpacity = smoothstep(0.22, 0.98, atmo) * cloudVeil * mix(0.28, 0.68, smoothstep(0.65, 1.0, atmo));
            vec3 veilTint = mix(vec3(0.95, 0.97, 1.0), uAtmoColor * 1.15, smoothstep(0.62, 0.98, atmo));
            diffuseColor.rgb = mix(diffuseColor.rgb, veilTint, cloudOpacity);
          }
        }
        `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        {
          float atmo = clamp(uAtmoDensity, 0.0, 1.0);
          // Icy low-atmo surfaces & oceanic temperate bands gleam crisply; dusty deserts stay matte
          float icyGloss = (uBaseBiome > 2.5 && uBaseBiome < 3.5) ? 0.35 : 0.0;
          float oceanGloss = smoothstep(0.42, 0.68, atmo) * (1.0 - smoothstep(0.72, 0.92, atmo)) * 0.22;
          roughnessFactor = clamp(roughnessFactor - icyGloss - oceanGloss + smoothstep(0.12, 0.36, atmo) * (1.0 - smoothstep(0.42, 0.65, atmo)) * 0.12, 0.18, 0.96);
        }
        `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        #include <emissivemap_fragment>
        {
          vec3 N = normalize(vPlanetWorldNormal);
          vec3 V = normalize(cameraPosition - vPlanetWorldPos);
          vec3 L = normalize(uSunPos - vPlanetWorldPos);
          float atmo = clamp(uAtmoDensity, 0.0, 1.0);
          float ndl = dot(N, L);
          float ndv = clamp(dot(N, V), 0.0, 1.0);

          // Procedural volcanic magma fissures when world is volcanic or atmospheric pressure exceeds 0.78 on rocky bodies
          float volcanicFactor = (uIsGasGiant < 0.5)
            ? max(
                (uBaseBiome > 1.5 && uBaseBiome < 2.5) ? 0.75 : 0.0,
                smoothstep(0.74, 0.96, atmo)
              )
            : 0.0;
          if (volcanicFactor > 0.02) {
            vec3 unitP = normalize(vObjPos);
            float fissure = psRidged(unitP * 8.5 + vec3(uTime * 0.01));
            float lavaVein = smoothstep(0.78, 0.93, fissure);
            float pulse = 0.76 + 0.24 * sin(uTime * 2.1 + unitP.x * 12.0 + unitP.z * 10.0);
            // Magma glows most vividly on the night side & terminator
            float nightVis = mix(1.0, 0.42, smoothstep(-0.15, 0.45, ndl));
            totalEmissiveRadiance += vec3(1.55, 0.42, 0.05) * lavaVein * volcanicFactor * pulse * nightVis * 0.95;
          }

          // Dynamic atmospheric Rayleigh & twilight limb scattering driven by uAtmoDensity
          float daySide = smoothstep(-0.22, 0.42, ndl);
          float terminator = exp(-pow((ndl + 0.04) / 0.24, 2.0));
          float fresnel = pow(1.0 - ndv, mix(4.2, 2.2, atmo));
          vec3 scatterCol = mix(uAtmoColor, vec3(1.0, 0.56, 0.28), terminator * 0.45);
          totalEmissiveRadiance += scatterCol * fresnel * atmo * (0.28 + 0.78 * daySide) * 0.65;
        }
        `,
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `
        #include <lights_fragment_end>
        // Exact procedural ring shadow cast by Saturn's & Uranus's rings onto their planet cloud tops
        if (uHasRings > 0.5) {
          vec3 L = normalize(uSunPos - vPlanetWorldPos);
          vec3 RN = normalize(uRingNormal);
          float denom = dot(L, RN);
          if (abs(denom) > 0.0005) {
            float tHit = dot(uPlanetCenter - vPlanetWorldPos, RN) / denom;
            if (tHit > 0.0) {
              vec3 hitPos = vPlanetWorldPos + L * tHit;
              vec3 rel = hitPos - uPlanetCenter;
              float distR = length(rel);
              if (distR > uRingInner && distR < uRingOuter) {
                float rNorm = clamp((distR - uRingInner) / max(0.0001, uRingOuter - uRingInner), 0.0, 1.0);
                // Azimuth in ring plane for Uranus eccentric Epsilon ring shadow
                vec3 refAxis = abs(RN.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
                vec3 rU = normalize(cross(refAxis, RN));
                vec3 rV = cross(RN, rU);
                float theta = atan(dot(rel, rV), dot(rel, rU));
                vec2 ringSample = evalProceduralRingStructure(rNorm, theta, uRingStyle, uTime);
                float ringShadow = 1.0 - clamp(ringSample.x * 0.78, 0.0, 0.80);
                reflectedLight.directDiffuse *= ringShadow;
                reflectedLight.directSpecular *= ringShadow;
              }
            }
          }
        }
        `,
      );
  };
  material.needsUpdate = true;
}

/**
 * Fully procedural, light- and camera-orientation-reactive planetary ring shader for
 * Saturn, Uranus, Jupiter, and Neptune.
 *
 * Physical optics implemented per-fragment:
 *  - Exact polar coordinates (r, theta) from local ring plane geometry (zero chord UV distortion)
 *  - Procedural Saturn bands (D, C, B, Cassini Division, Huygens ringlet, A, Encke, Keeler, braided F-ring)
 *  - Procedural Uranus 13-ring system (6/5/4, Alpha/Beta/Eta/Gamma/Delta, eccentric Epsilon ring, Mu/Nu)
 *  - Camera elevation response (Beer-Lambert slant optical depth + smooth edge-on micro-wave AA)
 *  - Sun + camera phase angle optics: Henyey-Greenstein Mie forward scattering when backlit,
 *    Seeliger opposition surge when Sun is behind camera, anisotropic ice-crystal specular glint,
 *    and gl_FrontFacing side separation between sunlit reflection vs. backlit transmission
 *  - Exact ray-sphere planetary umbra + soft penumbra shadow across the rings
 */
export function createProceduralRingMaterial(
  ringTex: THREE.Texture,
  planetRadius: number,
  innerRadius: number,
  outerRadius: number,
  style: RingStyle,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uRingMap: { value: ringTex },
      uSunPos: { value: new THREE.Vector3(0, 0, 0) },
      uPlanetCenter: { value: new THREE.Vector3(0, 0, 0) },
      uPlanetRadius: { value: planetRadius },
      uInnerRadius: { value: innerRadius },
      uOuterRadius: { value: outerRadius },
      uStyle: { value: ringStyleToCode(style) },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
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
    fragmentShader: /* glsl */ `
      uniform sampler2D uRingMap;
      uniform vec3 uSunPos;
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

      ${RING_OPTICAL_DEPTH_GLSL}

      // Henyey-Greenstein phase function for ice/dust forward & back scattering
      float henyeyGreenstein(float cosTheta, float g) {
        float g2 = g * g;
        float denom = max(0.05, 1.0 + g2 - 2.0 * g * cosTheta);
        return (1.0 - g2) / (4.0 * 3.14159265 * pow(denom, 1.5));
      }

      void main() {
        float radialDist = length(vLocalPos.xz);
        float r = clamp((radialDist - uInnerRadius) / max(0.0001, uOuterRadius - uInnerRadius), 0.0, 1.0);
        float theta = atan(vLocalPos.z, vLocalPos.x);

        // True world-space normal oriented toward the camera using gl_FrontFacing
        vec3 baseN = normalize(vWorldNormal);
        vec3 faceN = gl_FrontFacing ? baseN : -baseN;
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunPos - vWorldPos);

        // Camera elevation relative to ring plane (0 = grazing edge-on, 1 = perpendicular face-on)
        float ndv = abs(dot(baseN, V));
        float ndlAbs = abs(dot(baseN, L));
        // Anti-aliasing fade suppresses sub-pixel moire at shallow grazing camera tilts
        float aaFade = smoothstep(0.02, 0.22, ndv);

        vec4 tex = texture2D(uRingMap, vec2(r, 0.5));
        vec2 proc = evalProceduralRingStructure(r, theta, uStyle, uTime);
        float procTau = proc.x;
        float tau = procTau;
        vec3 baseCol = tex.rgb;

        if (uStyle < 0.5) {
          // SATURN: Blend procedural band architecture with fine spiral density waves & icy spoke shimmer
          tau = mix(tex.a, procTau, 0.72);
          // Enforce razor-sharp Cassini, Encke & Keeler divisions
          float cassiniCut = 1.0 - 0.96 * smoothstep(0.584, 0.594, r) * (1.0 - smoothstep(0.634, 0.644, r));
          float enckeCut = 1.0 - 0.90 * ringGaussian(r, 0.848, 0.0065);
          float keelerCut = 1.0 - 0.86 * ringGaussian(r, 0.910, 0.0035);
          tau = max(tau * cassiniCut * enckeCut * keelerCut, procTau * step(0.94, r));

          float microWaves =
            0.90 +
            0.10 * aaFade * sin(r * 280.0 + sin(r * 52.0) * 1.4) * (0.78 + 0.22 * cos(r * 540.0));
          // Subtle electrostatic B-ring radial spokes & icy particle glitter
          float bMask = smoothstep(0.24, 0.30, r) * (1.0 - smoothstep(0.52, 0.57, r));
          float spoke = 1.0 - 0.09 * bMask * smoothstep(0.55, 0.95, sin(theta * 7.0 + uTime * 0.14) * cos(theta * 3.0 - 0.8));
          float iceGlitter = 0.97 + 0.055 * aaFade * sin(theta * 42.0 + r * 125.0 + uTime * 0.35);

          vec3 dTone = vec3(0.56, 0.54, 0.56);
          vec3 cTone = vec3(0.64, 0.63, 0.62);
          vec3 bTone = vec3(0.96, 0.88, 0.72);
          vec3 aTone = vec3(0.84, 0.78, 0.68);
          vec3 fTone = vec3(0.92, 0.90, 0.86);
          vec3 procCol = mix(dTone, cTone, smoothstep(0.04, 0.12, r));
          procCol = mix(procCol, bTone, smoothstep(0.20, 0.27, r));
          procCol = mix(procCol, aTone, smoothstep(0.60, 0.67, r));
          procCol = mix(procCol, fTone, smoothstep(0.93, 0.97, r));
          baseCol = mix(baseCol, procCol, 0.55) * microWaves * spoke * iceGlitter;
        } else if (uStyle < 1.5) {
          // URANUS: Crisp ice-cyan/slate vertical rings with bright eccentric Epsilon ring
          tau = max(tex.a * 0.75, procTau);
          vec3 innerSlate = vec3(0.46, 0.64, 0.76);
          vec3 epsilonIce = vec3(0.84, 0.96, 1.00);
          vec3 outerDust = vec3(0.58, 0.80, 0.94);
          vec3 uCol = mix(innerSlate, epsilonIce, smoothstep(0.42, 0.88, r));
          uCol = mix(uCol, outerDust, smoothstep(0.91, 0.98, r));
          float ringShimmer = 0.95 + 0.07 * aaFade * sin(theta * 28.0 + r * 92.0 - uTime * 0.30);
          baseCol = mix(baseCol, uCol, 0.62) * ringShimmer;
        } else if (uStyle < 2.5) {
          tau = max(tex.a * 0.6, procTau);
          baseCol = mix(baseCol, vec3(0.76, 0.66, 0.55), 0.5);
        } else {
          tau = max(tex.a * 0.65, procTau);
          baseCol = mix(baseCol, vec3(0.48, 0.70, 0.98), 0.55);
        }

        if (tau < 0.012) discard;

        // Beer-Lambert slant optical depth: rings grow optically thicker at shallow camera angles
        float slantPath = 1.0 / mix(0.36, 1.0, smoothstep(0.03, 0.68, ndv));
        float effectiveAlpha = 1.0 - exp(-tau * slantPath * 1.15);
        // Subtle grazing ice-plane silhouette floor so rings never snap invisible at 0 deg tilt
        float edgeFloor = pow(1.0 - ndv, 4.0) * smoothstep(0.02, 0.25, tau) * 0.44;
        effectiveAlpha = clamp(effectiveAlpha + edgeFloor, 0.0, 0.97);

        // Exact ray-sphere planetary umbra + soft penumbra shadow cast onto the rings
        vec3 toPlanet = uPlanetCenter - vWorldPos;
        float tProj = dot(toPlanet, L);
        float shadow = 1.0;
        if (tProj > 0.0) {
          vec3 perp = toPlanet - L * tProj;
          float d = length(perp);
          float penumbra = smoothstep(uPlanetRadius * 0.93, uPlanetRadius * 1.055, d);
          shadow = mix(0.11, 1.0, penumbra);
        }

        // Camera & Sun orientation phase lighting:
        // Positive dot(faceN, L) means camera & Sun are on the SAME face of the ring plane (lit reflection);
        // Negative dot(faceN, L) means camera is on the UNLIT underside looking through backlit particles.
        float faceLitDot = dot(faceN, L);
        float sunlitFace = smoothstep(-0.08, 0.14, faceLitDot);

        // Forward Mie scattering (camera looks toward Sun through ring) & Seeliger opposition surge
        float cosForward = dot(-L, V);
        float cosBack = dot(L, V);
        float mieForward = clamp(henyeyGreenstein(cosForward, 0.64) * 1.35, 0.0, 2.2);
        float oppositionSurge = pow(max(cosBack, 0.0), 4.0);

        // Anisotropic ice-crystal specular glint along the ring plane
        vec3 H = normalize(L + V);
        float specAniso = pow(abs(dot(faceN, H)), 24.0) * (0.25 + 0.75 * ndlAbs) * aaFade;
        float grazingSheen = pow(1.0 - ndv, 2.6) * (0.28 + 0.58 * mieForward);

        // Sunlit side: diffuse solar illumination + Seeliger opposition surge + subtle ice glint
        float solarIncidence = mix(0.68, 1.12, smoothstep(0.02, 0.45, ndlAbs));
        float litSide = solarIncidence + oppositionSurge * 0.34 + specAniso * 0.32 + grazingSheen * 0.42;

        // Backlit underside: Beer-Lambert transmittance illuminates thin rings (C, F, Uranus dust) brightly
        float transmittance = exp(-tau * 0.95);
        float backlitSide = 0.44 + transmittance * (0.36 + mieForward * 0.92) + grazingSheen * 0.58;

        float phaseLight = mix(backlitSide, litSide, sunlitFace);
        vec3 col = baseCol * phaseLight * shadow;

        // Warm golden glint on sunlit icy face; cool azure-white forward scatter on backlit underside
        vec3 warmGlint = (uStyle < 0.5) ? vec3(1.0, 0.92, 0.76) : vec3(0.80, 0.95, 1.0);
        col += warmGlint * specAniso * 0.24 * sunlitFace * shadow;
        col += vec3(0.16, 0.24, 0.34) * mieForward * (1.0 - sunlitFace) * transmittance * shadow;

        gl_FragColor = vec4(col, effectiveAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Matching camera- and light-reactive procedural ring shader for host-planet sky rings
 * viewed from the surface of moons orbiting Saturn, Uranus, Jupiter, or Neptune.
 */
export function createSkyRingShaderMaterial(
  ringTex: THREE.Texture,
  planetCenter: THREE.Vector3,
  planetRadius: number,
  innerRadius: number,
  outerRadius: number,
  style: RingStyle,
  sunDir: THREE.Vector3,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uRingMap: { value: ringTex },
      uPlanetCenter: { value: planetCenter.clone() },
      uPlanetRadius: { value: planetRadius },
      uInnerRadius: { value: innerRadius },
      uOuterRadius: { value: outerRadius },
      uSunDir: { value: sunDir.clone().normalize() },
      uStyle: { value: ringStyleToCode(style) },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uRingMap;
      uniform vec3 uPlanetCenter;
      uniform float uPlanetRadius;
      uniform float uInnerRadius;
      uniform float uOuterRadius;
      uniform vec3 uSunDir;
      uniform float uStyle;
      uniform float uTime;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;

      ${RING_OPTICAL_DEPTH_GLSL}

      void main() {
        float radialDist = length(vLocalPos.xz);
        float r = clamp((radialDist - uInnerRadius) / max(0.0001, uOuterRadius - uInnerRadius), 0.0, 1.0);
        float theta = atan(vLocalPos.z, vLocalPos.x);

        vec3 baseN = normalize(vWorldNormal);
        vec3 faceN = gl_FrontFacing ? baseN : -baseN;
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        float ndv = abs(dot(baseN, V));
        float aaFade = smoothstep(0.02, 0.20, ndv);

        vec4 tex = texture2D(uRingMap, vec2(r, 0.5));
        vec2 proc = evalProceduralRingStructure(r, theta, uStyle, uTime);
        float tau = mix(tex.a, proc.x, 0.72);
        vec3 col = tex.rgb;

        if (uStyle < 0.5) {
          float waves = 0.89 + 0.11 * aaFade * sin(r * 260.0 + sin(r * 45.0) * 1.4);
          col = mix(col, mix(vec3(0.68, 0.65, 0.62), vec3(0.95, 0.87, 0.72), smoothstep(0.18, 0.35, r)), 0.42) * waves;
        } else if (uStyle < 1.5) {
          tau = max(tex.a * 0.78, proc.x);
          col = mix(col, vec3(0.76, 0.93, 0.99), 0.48);
        }

        if (tau < 0.014) discard;

        float slantAlpha = 1.0 - exp(-tau * (1.0 / mix(0.38, 1.0, smoothstep(0.04, 0.58, ndv))));

        vec3 toPlanet = uPlanetCenter - vWorldPos;
        float tProj = dot(toPlanet, L);
        float shadow = 1.0;
        if (tProj > 0.0) {
          float d = length(toPlanet - L * tProj);
          shadow = mix(0.14, 1.0, smoothstep(uPlanetRadius * 0.92, uPlanetRadius * 1.06, d));
        }

        float sunlitFace = smoothstep(-0.08, 0.14, dot(faceN, L));
        float fwd = pow(max(dot(-L, V), 0.0), 2.2);
        float opp = pow(max(dot(L, V), 0.0), 3.6);
        float rimGlow = pow(1.0 - ndv, 2.6) * (0.28 + 0.48 * fwd);

        float lit = 0.96 + opp * 0.28 + rimGlow * 0.48;
        float backlit = 0.52 + exp(-tau * 0.9) * (0.35 + fwd * 0.85) + rimGlow * 0.55;
        float phase = mix(backlit, lit, sunlitFace);

        gl_FragColor = vec4(col * phase * shadow, clamp(slantAlpha + pow(1.0 - ndv, 4.0) * 0.30 * tau, 0.0, 0.96));
      }
    `,
    transparent: true,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });
}
