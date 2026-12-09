import * as THREE from 'three';

export interface PlanetaryRoverRig {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  frontPivots: THREE.Group[];
  dishPivot: THREE.Group;
  mastHead: THREE.Group;
  seatAnchor: THREE.Object3D;
  headLight: THREE.PointLight;
  updateDrive: (forwardSpeed: number, steerInput: number, elapsed: number, dt: number) => void;
}

/**
 * Composite 11-part 6-wheel Planetary Exploration Rover with bottom-center pivot at y = 0.
 * Faces -Z in local coordinates.
 */
export function createPlanetaryRover(): PlanetaryRoverRig {
  const group = new THREE.Group();

  const chassisWhite = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.52,
    metalness: 0.22,
  });
  const goldFoil = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    roughness: 0.26,
    metalness: 0.88,
  });
  const darkFrame = new THREE.MeshStandardMaterial({
    color: 0x263140,
    roughness: 0.78,
    metalness: 0.35,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1c222b,
    roughness: 0.94,
    metalness: 0.14,
  });
  const hubMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.25,
    metalness: 0.86,
  });
  const solarPanelMat = new THREE.MeshStandardMaterial({
    color: 0x132b52,
    roughness: 0.22,
    metalness: 0.65,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.2,
    roughness: 0.25,
    metalness: 0.1,
  });

  // 1. Primary Structural Chassis Deck
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.42, 3.25), chassisWhite);
  chassis.position.set(0, 0.86, 0);
  group.add(chassis);

  // 2. Gold Multi-Layer Insulation (MLI) Equipment Bay
  const mliBay = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.46, 1.35), goldFoil);
  mliBay.position.set(0, 1.24, 0.72);
  group.add(mliBay);

  // 3. Open Crew Roll-Cage & Seating Console (front half)
  const seatBase = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.16, 1.05), darkFrame);
  seatBase.position.set(0, 1.12, -0.58);
  group.add(seatBase);

  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.36, 0.35), darkFrame);
  dash.position.set(0, 1.28, -1.25);
  group.add(dash);

  const dashGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.14), accentMat);
  dashGlow.position.set(0, 1.34, -1.07);
  group.add(dashGlow);

  // Seat anchor for third-person seated astronaut
  const seatAnchor = new THREE.Object3D();
  seatAnchor.position.set(0, 1.16, -0.58);
  group.add(seatAnchor);

  // Roll bar arches
  const barGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.25, 10);
  for (const sx of [-0.74, 0.74]) {
    const pillar = new THREE.Mesh(barGeo, darkFrame);
    pillar.position.set(sx, 1.62, -0.15);
    group.add(pillar);
  }
  const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.56, 10), darkFrame);
  topBar.rotation.z = Math.PI / 2;
  topBar.position.set(0, 2.22, -0.15);
  group.add(topBar);

  // 4. Rear Solar / Radiator Wings
  for (const sx of [-1.22, 1.22]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.05, 1.48), solarPanelMat);
    wing.position.set(sx, 1.38, 0.72);
    wing.rotation.z = sx < 0 ? 0.14 : -0.14;
    group.add(wing);
  }

  // 5. Rear RTG Finned Nuclear Battery
  const rtg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.78, 12), darkFrame);
  rtg.rotation.x = 0.55;
  rtg.position.set(0, 1.26, 1.62);
  group.add(rtg);

  // 6. Stereo Science Mast Camera
  const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 1.02, 10), hubMat);
  mastPole.position.set(0.62, 1.65, -1.12);
  group.add(mastPole);

  const mastHead = new THREE.Group();
  mastHead.position.set(0.62, 2.18, -1.12);
  const camBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.24), chassisWhite);
  mastHead.add(camBox);
  const lensGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.08, 12);
  lensGeo.rotateX(Math.PI / 2);
  const leftLens = new THREE.Mesh(lensGeo, accentMat);
  leftLens.position.set(-0.1, 0, -0.13);
  const rightLens = new THREE.Mesh(lensGeo, accentMat);
  rightLens.position.set(0.1, 0, -0.13);
  mastHead.add(leftLens, rightLens);
  group.add(mastHead);

  // 7. High-Gain Parabolic Dish Antenna
  const dishPivot = new THREE.Group();
  dishPivot.position.set(-0.56, 1.56, 1.02);
  const dishPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.42, 10), darkFrame);
  dishPost.position.y = 0.15;
  dishPivot.add(dishPost);

  const dishPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.18, 0.03),
    new THREE.Vector2(0.36, 0.11),
    new THREE.Vector2(0.52, 0.23),
  ];
  const dishMesh = new THREE.Mesh(new THREE.LatheGeometry(dishPoints, 20), hubMat);
  dishMesh.position.y = 0.42;
  dishMesh.rotation.x = 0.55;
  dishPivot.add(dishMesh);
  group.add(dishPivot);

  // 8. Front Dual LED Headlights
  const headLampMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  for (const sx of [-0.66, 0.66]) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.14), darkFrame);
    housing.position.set(sx, 0.94, -1.66);
    group.add(housing);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.06, 12), headLampMat);
    lens.position.set(sx, 0.94, -1.735);
    lens.rotation.y = Math.PI;
    group.add(lens);
  }
  const headLight = new THREE.PointLight(0xe0f2fe, 0.0, 28, 1.5);
  headLight.position.set(0, 1.35, -2.1);
  group.add(headLight);

  // 9. Rocker-Bogie Suspension Struts & 6 Articulated Wheels (wheel radius 0.44 -> y = 0.44 touches ground at y = 0)
  const wheelRadius = 0.44;
  const wheelGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.34, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.37, 10);
  hubGeo.rotateZ(Math.PI / 2);

  const wheels: THREE.Mesh[] = [];
  const frontPivots: THREE.Group[] = [];
  const zPositions = [-1.28, 0.0, 1.28];

  for (const side of [-1, 1]) {
    // Rocker beam along each side
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 2.7), darkFrame);
    beam.position.set(side * 1.18, 0.68, 0);
    group.add(beam);

    for (let i = 0; i < zPositions.length; i++) {
      const zp = zPositions[i];
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.36, 8), darkFrame);
      strut.position.set(side * 1.24, 0.62, zp);
      group.add(strut);

      const steerPivot = new THREE.Group();
      steerPivot.position.set(side * 1.32, wheelRadius, zp);

      const tire = new THREE.Mesh(wheelGeo, tireMat);
      const hub = new THREE.Mesh(hubGeo, hubMat);
      tire.add(hub);
      steerPivot.add(tire);
      group.add(steerPivot);

      wheels.push(tire);
      if (i === 0) frontPivots.push(steerPivot);
    }
  }

  let steerAngle = 0;

  return {
    group,
    wheels,
    frontPivots,
    dishPivot,
    mastHead,
    seatAnchor,
    headLight,
    updateDrive(forwardSpeed: number, steerInput: number, elapsed: number, dt: number) {
      const targetSteer = steerInput * 0.42;
      steerAngle += (targetSteer - steerAngle) * (1 - Math.exp(-10 * dt));
      for (const fp of frontPivots) {
        fp.rotation.y = steerAngle;
      }
      const wheelRot = -(forwardSpeed / wheelRadius) * dt;
      for (const w of wheels) {
        w.rotation.x += wheelRot;
      }
      dishPivot.rotation.y = Math.sin(elapsed * 0.45) * 0.4;
      mastHead.rotation.y = Math.sin(elapsed * 0.7) * 0.25 + steerAngle * 0.6;
    },
  };
}
