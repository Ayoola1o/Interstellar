import * as THREE from 'three';
import {
  CONSTELLATIONS,
  ConstellationData,
  getConstellationCentroid,
  raDecToCartesian,
} from '../data/constellations';

export interface ConstellationAnchor {
  data: ConstellationData;
  /** World-space position on the celestial sky dome */
  worldPos: THREE.Vector3;
  /** Unit direction vector from origin toward this constellation */
  direction: THREE.Vector3;
}

export interface ConstellationsDomeRig {
  group: THREE.Group;
  anchors: ConstellationAnchor[];
  setVisible: (visible: boolean) => void;
  update: (elapsed: number, highlightConstellationId?: string | null) => void;
  dispose: () => void;
}

const CONSTELLATION_STAR_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aTwinklePhase;
  uniform float uTime;
  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    vColor = aColor;
    vTwinkle = 0.86 + 0.14 * sin(uTime * 1.9 + aTwinklePhase);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * vTwinkle, 3.0, 26.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const CONSTELLATION_STAR_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float r = length(p);
    if (r > 0.5) discard;

    // Crisp hot stellar core + airy diffraction halo + subtle 4-point cross glint on bright stars
    float core = exp(-r * r * 34.0);
    float halo = exp(-r * r * 9.5) * 0.58;
    float spikeX = exp(-abs(p.y) * 26.0) * exp(-abs(p.x) * 6.5) * 0.28;
    float spikeY = exp(-abs(p.x) * 26.0) * exp(-abs(p.y) * 6.5) * 0.28;

    float intensity = core * 1.15 + halo + spikeX + spikeY;
    vec3 col = mix(vColor, vec3(1.0), core * 0.62);
    float alpha = clamp(intensity * vTwinkle, 0.0, 1.0);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col * intensity, alpha);
  }
`;

/**
 * Builds the complete 360-degree celestial constellation sphere surrounding the scene:
 * 1) Magnitude-scaled spectral star points with subtle scintillation shader
 * 2) Subtle ice-blue asterism stick-figure lines (brighter cyan-gold on visitable constellations)
 * 3) Precomputed 3D sky-dome anchors for HUD labeling and interstellar course alignment
 */
export function createConstellationsDome(domeRadius = 24500): ConstellationsDomeRig {
  const group = new THREE.Group();
  const disposables: Array<() => void> = [];
  const anchors: ConstellationAnchor[] = [];

  // Count total stars & edges across all 28 constellations
  let totalStars = 0;
  let totalEdges = 0;
  for (const c of CONSTELLATIONS) {
    totalStars += c.stars.length;
    totalEdges += c.edges.length;
  }

  const starPos = new Float32Array(totalStars * 3);
  const starCol = new Float32Array(totalStars * 3);
  const starSize = new Float32Array(totalStars);
  const starPhase = new Float32Array(totalStars);

  const linePos = new Float32Array(totalEdges * 6);
  const lineCol = new Float32Array(totalEdges * 6);

  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  const tmpColor = new THREE.Color();

  const stdLineCol = new THREE.Color('#5a86bd');
  const visitLineCol = new THREE.Color('#5eead4');

  let sIdx = 0;
  let eIdx = 0;

  for (let ci = 0; ci < CONSTELLATIONS.length; ci++) {
    const c = CONSTELLATIONS[ci];
    const isVisitable = Boolean(c.visitableSystemId);
    const localPositions: THREE.Vector3[] = [];

    for (let si = 0; si < c.stars.length; si++) {
      const st = c.stars[si];
      const pos = raDecToCartesian(st.raHours, st.decDeg, domeRadius, new THREE.Vector3());
      localPositions.push(pos);

      starPos[sIdx * 3] = pos.x;
      starPos[sIdx * 3 + 1] = pos.y;
      starPos[sIdx * 3 + 2] = pos.z;

      tmpColor.set(st.color);
      starCol[sIdx * 3] = tmpColor.r;
      starCol[sIdx * 3 + 1] = tmpColor.g;
      starCol[sIdx * 3 + 2] = tmpColor.b;

      // Apparent magnitude -> crisp point size (e.g. Sirius -1.46 -> ~22px, mag 4.5 -> ~6px)
      const magNorm = THREE.MathUtils.clamp((4.8 - st.mag) / 6.3, 0, 1);
      starSize[sIdx] = (5.8 + Math.pow(magNorm, 1.35) * 16.5) * (isVisitable ? 1.12 : 1.0);
      starPhase[sIdx] = (ci * 1.7 + si * 2.3) % 6.283;
      sIdx++;
    }

    const edgeColor = isVisitable ? visitLineCol : stdLineCol;
    const edgeGain = isVisitable ? 0.72 : 0.44;
    for (const [a, b] of c.edges) {
      const pa = localPositions[a];
      const pb = localPositions[b];
      if (!pa || !pb) continue;
      tmpA.copy(pa);
      tmpB.copy(pb);

      const base = eIdx * 6;
      linePos[base] = tmpA.x;
      linePos[base + 1] = tmpA.y;
      linePos[base + 2] = tmpA.z;
      linePos[base + 3] = tmpB.x;
      linePos[base + 4] = tmpB.y;
      linePos[base + 5] = tmpB.z;

      lineCol[base] = edgeColor.r * edgeGain;
      lineCol[base + 1] = edgeColor.g * edgeGain;
      lineCol[base + 2] = edgeColor.b * edgeGain;
      lineCol[base + 3] = edgeColor.r * edgeGain;
      lineCol[base + 4] = edgeColor.g * edgeGain;
      lineCol[base + 5] = edgeColor.b * edgeGain;
      eIdx++;
    }

    const worldPos = getConstellationCentroid(c, domeRadius, new THREE.Vector3());
    const direction = worldPos.clone().normalize();
    anchors.push({ data: c, worldPos, direction });
  }

  // 1. Constellation Stick-Figure Lines
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  lineGeo.setAttribute('color', new THREE.BufferAttribute(lineCol, 3));
  const lineMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.54,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const lines = new THREE.LineSegments(lineGeo, lineMat);
  lines.frustumCulled = false;
  lines.renderOrder = -2;
  group.add(lines);
  disposables.push(() => {
    lineGeo.dispose();
    lineMat.dispose();
  });

  // 2. Spectral Constellation Star Nodes
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aColor', new THREE.BufferAttribute(starCol, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
  starGeo.setAttribute('aTwinklePhase', new THREE.BufferAttribute(starPhase, 1));

  const starMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: CONSTELLATION_STAR_VERTEX,
    fragmentShader: CONSTELLATION_STAR_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.frustumCulled = false;
  starPoints.renderOrder = -1;
  group.add(starPoints);
  disposables.push(() => {
    starGeo.dispose();
    starMat.dispose();
  });

  return {
    group,
    anchors,
    setVisible(visible: boolean) {
      lines.visible = visible;
      // Keep the real bright constellation stars gently gleaming even if asterism lines are toggled off
      starPoints.visible = true;
      lineMat.opacity = visible ? 0.54 : 0;
    },
    update(elapsed: number, highlightConstellationId?: string | null) {
      starMat.uniforms.uTime.value = elapsed;
      if (lines.visible) {
        lineMat.opacity = highlightConstellationId ? 0.72 : 0.54;
      }
    },
    dispose() {
      disposables.forEach((fn) => fn());
    },
  };
}
