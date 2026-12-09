import * as THREE from 'three';

export interface WarpTunnelRig {
  group: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    shuttlePos: THREE.Vector3,
    shuttleQuat: THREE.Quaternion,
    intensity: number,
    spoolFlash: number,
  ) => void;
  dispose: () => void;
}

const WARP_TUNNEL_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vLocalPos;

  void main() {
    vUv = uv;
    vLocalPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const WARP_TUNNEL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uSpoolFlash;

  varying vec2 vUv;
  varying vec3 vLocalPos;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2D(vec2 p) {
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
    // vUv.x wraps around the tunnel circumference; vUv.y runs along the forward flight corridor
    float angle = vUv.x * 6.2831853;
    float axial = vUv.y;

    // Fade smoothly at both ends of the tunnel so there are never hard cylinder seams
    float endFade = smoothstep(0.0, 0.22, axial) * smoothstep(1.0, 0.72, axial);

    // High-speed longitudinal hyperspace energy ribbons streaming past the hull
    float speed = 3.2 + uIntensity * 5.8;
    float streamCoord = axial * 6.5 - uTime * speed;
    float ribbonsA = noise2D(vec2(vUv.x * 26.0, streamCoord * 1.4));
    float ribbonsB = noise2D(vec2(vUv.x * 54.0 + 3.1, streamCoord * 2.8));
    float filaments = pow(clamp(ribbonsA * 0.62 + ribbonsB * 0.55, 0.0, 1.0), 2.3);

    // Subtle helical slipstream phase rings pulsing forward along the warp field
    float pulseRing = pow(0.5 + 0.5 * sin(axial * 24.0 - uTime * 11.5 + sin(angle * 3.0)), 6.0);
    float fineStreak = pow(0.5 + 0.5 * sin(angle * 18.0 + sin(streamCoord * 2.0)), 4.0) * 0.45;

    // Relativistic Doppler palette: electric cyan core -> cobalt blue -> violet outer slipstream
    vec3 colCyan = vec3(0.42, 0.92, 1.0);
    vec3 colBlue = vec3(0.22, 0.48, 1.0);
    vec3 colViolet = vec3(0.62, 0.34, 0.98);

    vec3 col = mix(colBlue, colCyan, clamp(filaments * 1.25 + pulseRing * 0.6, 0.0, 1.0));
    col = mix(col, colViolet, (1.0 - axial) * 0.42 + fineStreak * 0.32);
    col += vec3(0.75, 0.95, 1.0) * uSpoolFlash * 0.45;

    float density = filaments * 0.74 + pulseRing * 0.42 + fineStreak * 0.24;
    float alpha = clamp(density * endFade * uIntensity * 0.52, 0.0, 0.62);
    if (alpha < 0.006) discard;

    gl_FragColor = vec4(col * (1.2 + uIntensity * 0.55), alpha);
  }
`;

const BOW_RING_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BOW_RING_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uSpoolFlash;
  varying vec2 vUv;

  void main() {
    float wave = 0.55 + 0.45 * sin(vUv.x * 37.699 - uTime * 10.0);
    float edge = sin(vUv.y * 3.14159265);
    vec3 col = mix(vec3(0.22, 0.72, 1.0), vec3(0.88, 0.98, 1.0), edge * 0.7 + uSpoolFlash * 0.3);
    float alpha = clamp(edge * wave * (uIntensity * 0.48 + uSpoolFlash * 0.52), 0.0, 0.78);
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(col * 1.45, alpha);
  }
`;

/**
 * Builds a complete 3D Warp Travel visual rig anchored tightly in the shuttle's flight frame:
 * 1) Open-ended GLSL slipstream warp tunnel enveloping the shuttle & chase camera
 * 2) Glowing Alcubierre bow shockwave ring around the shuttle's forward hull
 * 3) Dense 340-streak relativistic starfield streaming directly past the camera & wings
 */
export function createWarpTunnelRig(): WarpTunnelRig {
  const group = new THREE.Group();
  group.visible = false;
  const disposables: Array<() => void> = [];

  // 1. Cylindrical Slipstream Warp Tunnel (aligned along -Z forward flight axis)
  const tunnelGeo = new THREE.CylinderGeometry(16.5, 22.0, 175, 40, 1, true);
  tunnelGeo.rotateX(Math.PI / 2); // Align cylinder length along Z
  tunnelGeo.translate(0, 0, -56); // Extend far ahead (-143) and past the chase camera (+31)

  const tunnelMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uSpoolFlash: { value: 0 },
    },
    vertexShader: WARP_TUNNEL_VERTEX_SHADER,
    fragmentShader: WARP_TUNNEL_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
  });
  const tunnelMesh = new THREE.Mesh(tunnelGeo, tunnelMat);
  tunnelMesh.frustumCulled = false;
  tunnelMesh.renderOrder = 6;
  group.add(tunnelMesh);
  disposables.push(() => {
    tunnelGeo.dispose();
    tunnelMat.dispose();
  });

  // 2. Forward Alcubierre Warp Bow Ring framing the shuttle
  const ringGeo = new THREE.TorusGeometry(4.4, 0.22, 12, 48);
  const ringMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uSpoolFlash: { value: 0 },
    },
    vertexShader: BOW_RING_VERTEX_SHADER,
    fragmentShader: BOW_RING_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const bowRing = new THREE.Mesh(ringGeo, ringMat);
  bowRing.position.set(0, 0.2, -3.2);
  bowRing.frustumCulled = false;
  bowRing.renderOrder = 7;
  group.add(bowRing);
  disposables.push(() => {
    ringGeo.dispose();
    ringMat.dispose();
  });

  // 3. Dense 340-Streak Relativistic Starfield streaming past shuttle & chase camera
  const streakCount = 340;
  const streakPositions = new Float32Array(streakCount * 6);
  const streakColors = new Float32Array(streakCount * 6);
  const streakOffsets = new Float32Array(streakCount * 3);
  const streakSpeeds = new Float32Array(streakCount);
  const cHead = new THREE.Color();
  const cTail = new THREE.Color();

  for (let i = 0; i < streakCount; i++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = 3.6 + Math.pow(Math.random(), 0.72) * 28.0;
    streakOffsets[i * 3] = Math.cos(ang) * rad;
    streakOffsets[i * 3 + 1] = Math.sin(ang) * rad;
    streakOffsets[i * 3 + 2] = 34 - Math.random() * 190;
    streakSpeeds[i] = 0.75 + Math.random() * 0.7;

    const hueRoll = Math.random();
    if (hueRoll < 0.58) {
      cHead.setRGB(0.85, 0.97, 1.0);
      cTail.setRGB(0.18, 0.68, 1.0);
    } else if (hueRoll < 0.85) {
      cHead.setRGB(0.95, 0.96, 1.0);
      cTail.setRGB(0.45, 0.48, 1.0);
    } else {
      cHead.setRGB(0.96, 0.9, 1.0);
      cTail.setRGB(0.68, 0.35, 0.98);
    }
    streakColors[i * 6] = cHead.r;
    streakColors[i * 6 + 1] = cHead.g;
    streakColors[i * 6 + 2] = cHead.b;
    streakColors[i * 6 + 3] = cTail.r;
    streakColors[i * 6 + 4] = cTail.g;
    streakColors[i * 6 + 5] = cTail.b;
  }

  const streakGeo = new THREE.BufferGeometry();
  streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPositions, 3));
  streakGeo.setAttribute('color', new THREE.BufferAttribute(streakColors, 3));
  const streakMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const streakLines = new THREE.LineSegments(streakGeo, streakMat);
  streakLines.frustumCulled = false;
  streakLines.renderOrder = 8;
  group.add(streakLines);
  disposables.push(() => {
    streakGeo.dispose();
    streakMat.dispose();
  });

  return {
    group,
    update(dt, elapsed, shuttlePos, shuttleQuat, intensity, spoolFlash) {
      const active = intensity > 0.025 || spoolFlash > 0.025;
      group.visible = active;
      if (!active) return;

      group.position.copy(shuttlePos);
      group.quaternion.copy(shuttleQuat);

      tunnelMat.uniforms.uTime.value = elapsed;
      tunnelMat.uniforms.uIntensity.value = THREE.MathUtils.clamp(intensity, 0, 1.35);
      tunnelMat.uniforms.uSpoolFlash.value = spoolFlash;

      ringMat.uniforms.uTime.value = elapsed;
      ringMat.uniforms.uIntensity.value = THREE.MathUtils.clamp(intensity, 0, 1.25);
      ringMat.uniforms.uSpoolFlash.value = spoolFlash;
      const ringScale = 0.85 + intensity * 0.45 + spoolFlash * 0.55;
      bowRing.scale.set(ringScale, ringScale, 1);
      bowRing.rotation.z = elapsed * 2.4;

      streakMat.opacity = THREE.MathUtils.clamp(intensity * 0.88 + spoolFlash * 0.35, 0, 0.94);
      const attr = streakGeo.attributes.position as THREE.BufferAttribute;
      const baseStreakLen = 5.5 + intensity * 32.0 + spoolFlash * 10.0;
      const baseSpeedZ = 85 + intensity * 340;

      for (let i = 0; i < streakCount; i++) {
        let z = streakOffsets[i * 3 + 2] + baseSpeedZ * streakSpeeds[i] * dt;
        if (z > 36) z = -152 - Math.random() * 24;
        streakOffsets[i * 3 + 2] = z;

        const x = streakOffsets[i * 3];
        const y = streakOffsets[i * 3 + 1];
        const len = baseStreakLen * streakSpeeds[i];
        attr.setXYZ(i * 2, x, y, z);
        attr.setXYZ(i * 2 + 1, x, y, z - len);
      }
      attr.needsUpdate = true;
    },
    dispose() {
      disposables.forEach((fn) => fn());
    },
  };
}
