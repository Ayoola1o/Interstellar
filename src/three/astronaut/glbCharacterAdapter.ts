import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DetectedAnimationClips } from '../../game/persistence/characterAssetStore';

export interface CustomGlbCharacterRig {
  group: THREE.Group;
  modelRoot: THREE.Object3D;
  detectedClips: DetectedAnimationClips;
  hasEmbeddedAnimations: boolean;
  setScanActive: (active: boolean, elapsed: number) => void;
  setTransformOverrides: (yawOffsetDeg: number, scaleMultiplier: number) => void;
  animate: (speed: number, grounded: boolean, elapsed: number, dt: number) => void;
  dispose: () => void;
}

type LocomotionState = 'idle' | 'walk' | 'run' | 'jump';

const TARGET_EVA_HEIGHT_METERS = 1.84;

function isBinaryGlb(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 12) return false;
  const view = new DataView(buffer);
  // Magic ASCII "glTF" -> 0x46546C67 in little-endian
  return view.getUint32(0, true) === 0x46546c67;
}

function parseGlbBuffer(buffer: ArrayBuffer): Promise<GLTF> {
  const loader = new GLTFLoader();
  // Copy buffer slice so IndexedDB storage retains an undetached ArrayBuffer
  const cloned = buffer.slice(0);
  const payload: ArrayBuffer | string = isBinaryGlb(cloned)
    ? cloned
    : new TextDecoder('utf-8').decode(cloned);

  return new Promise((resolve, reject) => {
    loader.parse(
      payload,
      '',
      (gltf) => resolve(gltf),
      (err) => {
        const message =
          err instanceof Error
            ? err.message
            : typeof err === 'string'
              ? err
              : 'Could not parse 3D model. Ensure it is a valid self-contained .glb or embedded .gltf file.';
        reject(new Error(message));
      },
    );
  });
}

function matchClipByPatterns(
  clips: THREE.AnimationClip[],
  patterns: RegExp[],
  exclude?: Set<THREE.AnimationClip>,
): THREE.AnimationClip | null {
  for (const rx of patterns) {
    const found = clips.find((c) => (!exclude || !exclude.has(c)) && rx.test(c.name));
    if (found) return found;
  }
  return null;
}

function detectClips(clips: THREE.AnimationClip[]): {
  summary: DetectedAnimationClips;
  idleClip: THREE.AnimationClip | null;
  walkClip: THREE.AnimationClip | null;
  runClip: THREE.AnimationClip | null;
  jumpClip: THREE.AnimationClip | null;
} {
  const allNames = clips.map((c, i) => c.name?.trim() || `Clip ${i + 1}`);
  if (clips.length === 0) {
    return {
      summary: { idle: null, walk: null, run: null, jump: null, allNames: [] },
      idleClip: null,
      walkClip: null,
      runClip: null,
      jumpClip: null,
    };
  }

  const idleClip = matchClipByPatterns(clips, [
    /\bidle\b/i,
    /idle|stand|breath|wait|rest|t-?pose|default/i,
  ]);
  const walkClip = matchClipByPatterns(clips, [
    /\bwalk\b/i,
    /walk|stride|march|jog|locomot|move/i,
  ]);
  const runClip = matchClipByPatterns(clips, [/\brun\b/i, /run|sprint|dash|fast/i]);
  const jumpClip = matchClipByPatterns(clips, [/\bjump\b/i, /jump|air|leap|hop|fall|float/i]);

  // Smart fallbacks when generic names like "mixamo.com" or "ArmatureAction" are present
  const resolvedWalk = walkClip ?? runClip ?? (clips.length === 1 && !idleClip ? clips[0] : null);
  const resolvedRun = runClip ?? resolvedWalk;
  const resolvedIdle = idleClip ?? (clips.length > 1 ? clips.find((c) => c !== resolvedWalk) ?? clips[0] : clips[0]);

  return {
    summary: {
      idle: resolvedIdle?.name || null,
      walk: resolvedWalk?.name || null,
      run: resolvedRun?.name || null,
      jump: jumpClip?.name || null,
      allNames,
    },
    idleClip: resolvedIdle,
    walkClip: resolvedWalk,
    runClip: resolvedRun,
    jumpClip,
  };
}

function disposeObjectSubtree(root: THREE.Object3D): void {
  const seenGeos = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();
  const seenTex = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      if (mesh.geometry && !seenGeos.has(mesh.geometry)) {
        seenGeos.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m || seenMats.has(m)) continue;
        seenMats.add(m);
        for (const value of Object.values(m)) {
          if (value instanceof THREE.Texture && !seenTex.has(value)) {
            seenTex.add(value);
            value.dispose();
          }
        }
        m.dispose();
      }
    }
  });
}

/**
 * Parses a user-uploaded .glb / .gltf character binary into an EVA-ready Three.js rig:
 * - Auto-normalizes character height to ~1.84 m with bottom-center ground pivot at y = 0
 * - Enables shadow casting/receiving and calibrated PBR envMap intensity
 * - Auto-binds embedded skeletal AnimationClips (idle / walk / run / jump) via AnimationMixer
 * - Falls back cleanly to smooth procedural stride bob & lean when unrigged / static
 * - Preserves the additive cyan holographic scanner cone for surface scanning
 */
export async function createCustomGlbCharacterRig(
  buffer: ArrayBuffer,
  yawOffsetDeg = 0,
  scaleMultiplier = 1.0,
): Promise<CustomGlbCharacterRig> {
  const gltf = await parseGlbBuffer(buffer);
  const modelRoot = gltf.scene;
  if (!modelRoot) {
    throw new Error('The uploaded GLB file contains no 3D scene meshes.');
  }

  // Verify the file actually contains at least one renderable mesh
  let meshCount = 0;
  modelRoot.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      meshCount++;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
          if (!Number.isFinite(mat.envMapIntensity) || mat.envMapIntensity < 0.8) {
            mat.envMapIntensity = 0.95;
          }
        }
      }
    }
  });

  if (meshCount === 0) {
    disposeObjectSubtree(modelRoot);
    throw new Error('No 3D meshes were found inside this GLB/GLTF file.');
  }

  const group = new THREE.Group();
  const motionPivot = new THREE.Group();
  const orientPivot = new THREE.Group();
  group.add(motionPivot);
  motionPivot.add(orientPivot);
  orientPivot.add(modelRoot);

  // Compute raw bounding box to normalize height to ~1.84m and seat feet flush on y = 0
  modelRoot.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(modelRoot);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  const maxDim = Math.max(rawSize.y, rawSize.x, rawSize.z, 0.001);
  const baseHeight = rawSize.y > 0.05 ? rawSize.y : maxDim;
  const baseScale = TARGET_EVA_HEIGHT_METERS / baseHeight;

  modelRoot.scale.setScalar(baseScale);
  modelRoot.position.set(
    -rawCenter.x * baseScale,
    -rawBox.min.y * baseScale,
    -rawCenter.z * baseScale,
  );

  // Most GLTF characters face +Z by convention, while Interstellar's EVA rig faces -Z locally
  const applyTransformOverrides = (nextYawDeg: number, nextScaleMul: number) => {
    const clampedScale = THREE.MathUtils.clamp(nextScaleMul, 0.7, 1.5);
    orientPivot.rotation.y = Math.PI + THREE.MathUtils.degToRad(nextYawDeg);
    orientPivot.scale.setScalar(clampedScale);
  };
  applyTransformOverrides(yawOffsetDeg, scaleMultiplier);

  // Attach holographic surface scanner beam cone (facing -Z in local EVA coordinates)
  const scannerConeGeo = new THREE.ConeGeometry(1.15, 4.6, 20, 1, true);
  scannerConeGeo.rotateX(Math.PI / 2);
  scannerConeGeo.translate(0, 0, -2.35);
  const scannerConeMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const scannerCone = new THREE.Mesh(scannerConeGeo, scannerConeMat);
  scannerCone.position.set(0.28, 1.05, -0.25);
  scannerCone.visible = false;
  motionPivot.add(scannerCone);

  // Auto-detect embedded animations and prepare AnimationMixer
  const { summary, idleClip, walkClip, runClip, jumpClip } = detectClips(gltf.animations ?? []);
  const hasEmbeddedAnimations = Boolean(idleClip || walkClip || runClip || jumpClip);

  let mixer: THREE.AnimationMixer | null = null;
  const actions: Partial<Record<LocomotionState, THREE.AnimationAction>> = {};
  let activeState: LocomotionState | null = null;

  if (hasEmbeddedAnimations) {
    mixer = new THREE.AnimationMixer(modelRoot);
    if (idleClip) {
      actions.idle = mixer.clipAction(idleClip);
    }
    if (walkClip) {
      actions.walk = mixer.clipAction(walkClip);
    }
    if (runClip) {
      const a = mixer.clipAction(runClip);
      if (runClip === walkClip) {
        a.timeScale = 1.42;
      }
      actions.run = a;
    }
    if (jumpClip) {
      actions.jump = mixer.clipAction(jumpClip);
    }

    const startAction = actions.idle ?? actions.walk ?? actions.run ?? actions.jump;
    if (startAction) {
      startAction.reset().play();
      activeState = actions.idle ? 'idle' : actions.walk ? 'walk' : actions.run ? 'run' : 'jump';
    }
  }

  let stridePhase = 0;

  const transitionTo = (target: LocomotionState) => {
    if (!mixer) return;
    const nextAction =
      actions[target] ??
      (target === 'run' ? actions.walk : null) ??
      (target === 'jump' ? actions.idle ?? actions.walk : null) ??
      actions.idle ??
      actions.walk;
    if (!nextAction) return;

    const currentAction = activeState ? actions[activeState] : null;
    if (currentAction === nextAction && activeState === target) return;

    nextAction.enabled = true;
    nextAction.setEffectiveWeight(1);
    if (target === 'run' && runClip && runClip === walkClip) {
      nextAction.setEffectiveTimeScale(1.42);
    } else if (target === 'walk') {
      nextAction.setEffectiveTimeScale(1.0);
    } else if (target === 'idle' && idleClip && idleClip === walkClip) {
      // Single-clip rig that only has a walk cycle: pause gently when standing still
      nextAction.setEffectiveTimeScale(0.05);
    } else {
      nextAction.setEffectiveTimeScale(1.0);
    }

    if (currentAction && currentAction !== nextAction) {
      nextAction.reset().play();
      currentAction.crossFadeTo(nextAction, 0.22, false);
    } else {
      nextAction.play();
    }
    activeState = target;
  };

  return {
    group,
    modelRoot,
    detectedClips: summary,
    hasEmbeddedAnimations,
    setScanActive(active: boolean, elapsed: number) {
      scannerCone.visible = active;
      if (active) {
        scannerConeMat.opacity = 0.18 + Math.sin(elapsed * 14) * 0.08;
        scannerCone.rotation.z = elapsed * 2.4;
      } else {
        scannerConeMat.opacity = 0;
      }
    },
    setTransformOverrides: applyTransformOverrides,
    animate(speed: number, grounded: boolean, elapsed: number, dt: number) {
      const moving = speed > 0.35;
      const sprinting = speed > 15.0;

      if (mixer) {
        const desiredState: LocomotionState = !grounded
          ? 'jump'
          : sprinting
            ? 'run'
            : moving
              ? 'walk'
              : 'idle';
        transitionTo(desiredState);
        mixer.update(dt);
      }

      // Procedural motion fallback (full when unrigged, subtle grounding lift when rigged without jump clip)
      const needsProceduralStride = !hasEmbeddedAnimations || (!walkClip && !runClip);
      if (moving && grounded) {
        stridePhase += dt * (4.6 + speed * 0.42);
      }
      const damp = 1 - Math.exp(-11 * dt);
      if (needsProceduralStride) {
        const targetY = grounded
          ? moving
            ? Math.abs(Math.sin(stridePhase)) * (sprinting ? 0.11 : 0.075)
            : Math.sin(elapsed * 2.0) * 0.014
          : 0.08;
        const targetPitch = grounded ? (moving ? (sprinting ? -0.1 : -0.055) : 0) : -0.08;
        const targetRoll = grounded && moving ? Math.sin(stridePhase) * 0.052 : 0;

        motionPivot.position.y += (targetY - motionPivot.position.y) * damp;
        motionPivot.rotation.x += (targetPitch - motionPivot.rotation.x) * damp;
        motionPivot.rotation.z += (targetRoll - motionPivot.rotation.z) * damp;
      } else {
        // Keep upright & grounded for skeletal animated characters
        motionPivot.position.y += (0 - motionPivot.position.y) * damp;
        motionPivot.rotation.x += (0 - motionPivot.rotation.x) * damp;
        motionPivot.rotation.z += (0 - motionPivot.rotation.z) * damp;
      }
    },
    dispose() {
      if (mixer) {
        mixer.stopAllAction();
        mixer.uncacheRoot(modelRoot);
        mixer = null;
      }
      disposeObjectSubtree(modelRoot);
      scannerConeGeo.dispose();
      scannerConeMat.dispose();
    },
  };
}
