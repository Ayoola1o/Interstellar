import * as THREE from 'three';

export interface AstronautRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  scannerCone: THREE.Mesh;
  statusLed: THREE.MeshStandardMaterial;
  setScanActive: (active: boolean, elapsed: number) => void;
  animate: (speed: number, grounded: boolean, elapsed: number, dt: number) => void;
}

/**
 * Composite 11-part procedural EMU Astronaut model with bottom-center pivot at y = 0.
 * Faces -Z in local space to match surface camera yaw conventions.
 */
export function createAstronautModel(armoredProbeMode = false): AstronautRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const suitWhite = new THREE.MeshStandardMaterial({
    color: armoredProbeMode ? 0xd9a043 : 0xe9eef5,
    roughness: 0.72,
    metalness: 0.08,
  });
  const suitJoint = new THREE.MeshStandardMaterial({
    color: 0x3b4657,
    roughness: 0.85,
    metalness: 0.14,
  });
  const metallicTrim = new THREE.MeshStandardMaterial({
    color: 0xb8c5d6,
    roughness: 0.28,
    metalness: 0.84,
  });
  const visorGold = new THREE.MeshPhysicalMaterial({
    color: armoredProbeMode ? 0x38bdf8 : 0xe6a832,
    roughness: 0.12,
    metalness: 0.92,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: armoredProbeMode ? 0x0ea5e9 : 0xe0522b,
    roughness: 0.45,
    metalness: 0.12,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x262d38,
    roughness: 0.9,
    metalness: 0.1,
  });
  const statusLed = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.8,
    roughness: 0.2,
    metalness: 0.1,
  });

  // 1. Torso HUT (Hard Upper Torso)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.58, 0.32), suitWhite);
  torso.position.set(0, 1.16, 0);
  bodyGroup.add(torso);

  // Chest DCM (Display & Control Module)
  const chestDcm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.09), metallicTrim);
  chestDcm.position.set(0, 1.22, -0.18);
  bodyGroup.add(chestDcm);

  const chestScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.07), statusLed);
  chestScreen.position.set(0, 1.23, -0.228);
  chestScreen.rotation.y = Math.PI;
  bodyGroup.add(chestScreen);

  // Waist / Hip ring
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.16, 16), suitJoint);
  waist.position.set(0, 0.84, 0);
  bodyGroup.add(waist);

  // 2. PLSS Life-Support Backpack
  const plss = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.6, 0.24), suitWhite);
  plss.position.set(0, 1.22, 0.25);
  bodyGroup.add(plss);

  const plssTopCap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.2), metallicTrim);
  plssTopCap.position.set(0, 1.54, 0.25);
  bodyGroup.add(plssTopCap);

  // Dual communications whip antenna
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.42, 8), metallicTrim);
  antenna.position.set(0.15, 1.72, 0.27);
  bodyGroup.add(antenna);

  // 3. Neck ring + Helmet + Reflective Gold Visor + Dual Headlamps
  const neckRing = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.032, 10, 20), metallicTrim);
  neckRing.rotation.x = Math.PI / 2;
  neckRing.position.set(0, 1.46, 0);
  bodyGroup.add(neckRing);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.21, 20, 16), suitWhite);
  helmet.position.set(0, 1.66, -0.01);
  bodyGroup.add(helmet);

  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.195, 20, 14, -Math.PI * 0.38, Math.PI * 0.76, Math.PI * 0.2, Math.PI * 0.52),
    visorGold,
  );
  visor.position.set(0, 1.66, -0.045);
  visor.rotation.y = Math.PI;
  bodyGroup.add(visor);

  const headlampMat = new THREE.MeshBasicMaterial({ color: 0xf0f9ff });
  for (const side of [-1, 1]) {
    const lampHousing = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.08), suitJoint);
    lampHousing.position.set(side * 0.21, 1.68, -0.04);
    bodyGroup.add(lampHousing);
    const lampLens = new THREE.Mesh(new THREE.CircleGeometry(0.02, 10), headlampMat);
    lampLens.position.set(side * 0.21, 1.68, -0.082);
    lampLens.rotation.y = Math.PI;
    bodyGroup.add(lampLens);
  }

  // 4. Articulated Legs (pivot at hips y = 0.78, soles touch y = 0)
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.14, 0.78, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.088, 0.36, 12), suitWhite);
    thigh.position.set(0, -0.18, 0);
    leg.add(thigh);

    const kneeStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.093, 0.093, 0.06, 12), stripeMat);
    kneeStripe.position.set(0, -0.37, 0);
    leg.add(kneeStripe);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.08, 0.3, 12), suitWhite);
    shin.position.set(0, -0.54, 0);
    leg.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.26), bootMat);
    boot.position.set(0, -0.72, -0.04);
    leg.add(boot);

    return leg;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  bodyGroup.add(leftLeg, rightLeg);

  // 5. Articulated Arms (pivot at shoulders y = 1.38)
  const buildArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.31, 1.38, 0);

    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), suitJoint);
    arm.add(shoulder);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.068, 0.28, 12), suitWhite);
    upper.position.set(0, -0.16, 0);
    arm.add(upper);

    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.073, 0.073, 0.045, 12), stripeMat);
    stripe.position.set(0, -0.22, 0);
    arm.add(stripe);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.058, 0.24, 12), suitWhite);
    forearm.position.set(0, -0.4, -0.05);
    forearm.rotation.x = 0.24;
    arm.add(forearm);

    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), bootMat);
    glove.position.set(0, -0.52, -0.09);
    arm.add(glove);

    return arm;
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  bodyGroup.add(leftArm, rightArm);

  // Handheld Planet Scanner on right glove
  const scannerBody = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.22), metallicTrim);
  scannerBody.position.set(0, -0.52, -0.2);
  rightArm.add(scannerBody);

  const scannerConeGeo = new THREE.ConeGeometry(1.15, 4.6, 20, 1, true);
  scannerConeGeo.rotateX(Math.PI / 2);
  scannerConeGeo.translate(0, 0, -2.35);
  const scannerConeMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const scannerCone = new THREE.Mesh(scannerConeGeo, scannerConeMat);
  scannerCone.position.set(0, -0.52, -0.3);
  scannerCone.visible = false;
  rightArm.add(scannerCone);

  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh !== scannerCone) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });

  let stridePhase = 0;

  return {
    group,
    bodyGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    scannerCone,
    statusLed,
    setScanActive(active: boolean, elapsed: number) {
      scannerCone.visible = active;
      if (active) {
        scannerConeMat.opacity = 0.18 + Math.sin(elapsed * 14) * 0.08;
        scannerCone.rotation.z = elapsed * 2.4;
      } else {
        scannerConeMat.opacity = 0;
      }
    },
    animate(speed: number, grounded: boolean, elapsed: number, dt: number) {
      const moving = speed > 0.35;
      if (moving && grounded) {
        stridePhase += dt * (4.5 + speed * 0.45);
      }
      const swing = grounded && moving ? Math.min(0.68, speed * 0.065) : 0;
      const targetLeftLeg = grounded ? Math.sin(stridePhase) * swing : -0.28;
      const targetRightLeg = grounded ? -Math.sin(stridePhase) * swing : 0.24;
      const targetLeftArm = grounded ? -Math.sin(stridePhase) * swing * 0.72 : -0.35;
      const targetRightArm = scannerCone.visible
        ? -1.05
        : grounded
          ? Math.sin(stridePhase) * swing * 0.72
          : -0.35;

      const damp = 1 - Math.exp(-12 * dt);
      leftLeg.rotation.x += (targetLeftLeg - leftLeg.rotation.x) * damp;
      rightLeg.rotation.x += (targetRightLeg - rightLeg.rotation.x) * damp;
      leftArm.rotation.x += (targetLeftArm - leftArm.rotation.x) * damp;
      rightArm.rotation.x += (targetRightArm - rightArm.rotation.x) * damp;

      // Subtle walk bounce or idle breathing
      const targetBob = grounded
        ? moving
          ? Math.abs(Math.sin(stridePhase)) * 0.06
          : Math.sin(elapsed * 2.1) * 0.012
        : 0.05;
      bodyGroup.position.y += (targetBob - bodyGroup.position.y) * damp;
    },
  };
}
