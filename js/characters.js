// Save Your Brothers — Tactical Military Characters (Articulated Rig + GLTF Soldier Loader)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { SOLDIER_GLB_URL } from './config.js';

// Shared materials so characters reuse GPU resources cleanly
const _matCache = {};
function getMat(key, opts) {
  if (!_matCache[key]) _matCache[key] = new THREE.MeshStandardMaterial(opts);
  return _matCache[key];
}

function buildMaterials(isHostage) {
  if (isHostage) {
    return {
      uniform: getMat('h_uni', { color: 0x6b775a, roughness: 0.88 }),
      vest: getMat('h_vest', { color: 0x424d3b, roughness: 0.82 }),
      helmet: getMat('h_helm', { color: 0x4d5a42, roughness: 0.68, metalness: 0.12 }),
      skin: getMat('skin', { color: 0xc29b7a, roughness: 0.72 }),
      gear: getMat('gear', { color: 0x262b26, roughness: 0.75 }),
      boot: getMat('boot', { color: 0x2b2620, roughness: 0.85 }),
      band: getMat('h_band', { color: 0x4ec6eb, roughness: 0.4, emissive: 0x1e6e88, emissiveIntensity: 0.6 }),
    };
  }
  return {
    uniform: getMat('e_uni', { color: 0x3b423c, roughness: 0.88 }),
    vest: getMat('e_vest', { color: 0x242925, roughness: 0.78 }),
    helmet: getMat('e_helm', { color: 0x222723, roughness: 0.58, metalness: 0.2 }),
    skin: getMat('e_mask', { color: 0x292d29, roughness: 0.85 }), // balaclava
    gear: getMat('gear', { color: 0x262b26, roughness: 0.75 }),
    boot: getMat('boot', { color: 0x1c1b19, roughness: 0.85 }),
    band: getMat('e_band', { color: 0xb83c32, roughness: 0.5, emissive: 0x52120e, emissiveIntensity: 0.35 }),
  };
}

/**
 * Builds a richly detailed articulated military soldier facing +Z.
 * Works immediately with zero network dependency and full procedural animations.
 */
export function createProceduralSoldier(isHostage = false) {
  const m = buildMaterials(isHostage);
  const root = new THREE.Group();
  root.userData.isHostage = isHostage;
  root.userData.isProcedural = true;

  const body = new THREE.Group();
  root.add(body);

  const mkBox = (w, h, d, mat, x, y, z, parent = body) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Pelvis / Belt
  mkBox(0.36, 0.16, 0.24, m.gear, 0, 0.92, 0);

  // Torso + Plate Carrier Tactical Vest
  const torso = new THREE.Group();
  torso.position.set(0, 1.0, 0);
  body.add(torso);
  mkBox(0.42, 0.5, 0.25, m.uniform, 0, 0.25, 0, torso);
  mkBox(0.44, 0.36, 0.29, m.vest, 0, 0.26, 0, torso);
  // Front magazine pouches
  for (const px of [-0.11, 0, 0.11]) {
    mkBox(0.085, 0.13, 0.06, m.gear, px, 0.18, 0.16, torso);
  }
  // Tactical backpack
  if (!isHostage) {
    mkBox(0.3, 0.34, 0.14, m.vest, 0, 0.28, -0.19, torso);
  }
  // ID armband (cyan for friendly brothers, red for hostiles)
  mkBox(0.06, 0.09, 0.14, m.band, 0.25, 0.38, 0, torso);

  // Head + Ballistic Helmet + Goggles/NVG mount
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.56, 0);
  torso.add(headGroup);
  mkBox(0.11, 0.09, 0.11, m.skin, 0, 0.02, 0, headGroup); // neck
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), m.skin);
  head.scale.set(0.92, 1.08, 0.98);
  head.position.set(0, 0.14, 0);
  head.castShadow = true;
  head.userData.isHead = true;
  headGroup.add(head);

  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.142, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), m.helmet);
  helm.position.set(0, 0.16, -0.01);
  helm.castShadow = true;
  helm.userData.isHead = true;
  headGroup.add(helm);
  // Goggles band & NVG mount
  mkBox(0.22, 0.065, 0.06, m.gear, 0, 0.19, 0.115, headGroup);
  if (!isHostage) mkBox(0.06, 0.055, 0.05, m.gear, 0, 0.26, 0.125, headGroup);

  // Arms
  const makeArm = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.27, 0.44, 0);
    torso.add(pivot);
    mkBox(0.115, 0.28, 0.115, m.uniform, 0, -0.12, 0, pivot);
    mkBox(0.125, 0.09, 0.125, m.gear, 0, -0.02, 0, pivot); // shoulder pad
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.26, 0);
    pivot.add(elbow);
    mkBox(0.095, 0.26, 0.095, m.uniform, 0, -0.12, 0, elbow);
    mkBox(0.09, 0.09, 0.09, m.gear, 0, -0.26, 0, elbow); // glove
    return { pivot, elbow };
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Rifle attached to right arm for enemies
  let gun = null;
  let muzzlePoint = null;
  if (!isHostage) {
    gun = new THREE.Group();
    gun.position.set(0.02, -0.24, 0.16);
    gun.rotation.x = Math.PI / 2;
    rightArm.elbow.add(gun);
    mkBox(0.055, 0.08, 0.46, m.gear, 0, 0, 0.12, gun);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.34, 8), m.gear);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.01, 0.44);
    gun.add(barrel);
    mkBox(0.04, 0.15, 0.06, m.gear, 0, -0.09, 0.14, gun); // mag
    muzzlePoint = new THREE.Object3D();
    muzzlePoint.position.set(0, 0.01, 0.62);
    gun.add(muzzlePoint);
  }

  // Legs
  const makeLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.11, 0.88, 0);
    body.add(hip);
    mkBox(0.14, 0.42, 0.15, m.uniform, 0, -0.2, 0, hip);
    mkBox(0.11, 0.09, 0.06, m.gear, 0, -0.39, 0.08, hip); // knee pad
    const knee = new THREE.Group();
    knee.position.set(0, -0.4, 0);
    hip.add(knee);
    mkBox(0.12, 0.38, 0.13, m.uniform, 0, -0.19, 0, knee);
    mkBox(0.12, 0.1, 0.21, m.boot, 0, -0.41, 0.04, knee); // boot
    return { hip, knee };
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  root.userData.rig = { body, torso, headGroup, leftArm, rightArm, leftLeg, rightLeg, gun, muzzlePoint };
  root.userData.anim = 'idle';
  root.userData.animPhase = Math.random() * Math.PI * 2;
  root.userData.deathProgress = 0;
  return root;
}

/**
 * Updates procedural skeletal animation on a character root every frame.
 */
export function updateProceduralAnimation(root, animName, dt) {
  const rig = root.userData.rig;
  if (!rig) return;

  root.userData.anim = animName;
  root.userData.animPhase += dt * (animName === 'run' || animName === 'sprint' ? 11.5 : animName === 'walk' || animName === 'follow' || animName === 'patrol' ? 6.8 : 2.1);
  const t = root.userData.animPhase;
  const lerp = THREE.MathUtils.lerp;

  const { body, torso, headGroup, leftArm, rightArm, leftLeg, rightLeg } = rig;

  if (animName === 'dead') {
    root.userData.deathProgress = Math.min(1, root.userData.deathProgress + dt * 2.8);
    const p = root.userData.deathProgress;
    body.rotation.x = lerp(body.rotation.x, -Math.PI / 2 + 0.08, dt * 8);
    body.position.y = lerp(body.position.y, 0.16, dt * 8);
    torso.rotation.x = lerp(torso.rotation.x, 0.1, dt * 6);
    leftArm.pivot.rotation.z = lerp(leftArm.pivot.rotation.z, -0.55 * p, dt * 6);
    rightArm.pivot.rotation.z = lerp(rightArm.pivot.rotation.z, 0.45 * p, dt * 6);
    return;
  }

  // Smoothly reset death tilt if reused
  body.rotation.x = lerp(body.rotation.x, 0, dt * 10);

  if (animName === 'idle') {
    body.position.y = lerp(body.position.y, Math.sin(t) * 0.012, dt * 8);
    torso.rotation.x = lerp(torso.rotation.x, 0.03, dt * 6);
    torso.rotation.y = lerp(torso.rotation.y, Math.sin(t * 0.5) * 0.04, dt * 5);
    leftLeg.hip.rotation.x = lerp(leftLeg.hip.rotation.x, 0, dt * 8);
    rightLeg.hip.rotation.x = lerp(rightLeg.hip.rotation.x, 0, dt * 8);
    leftLeg.knee.rotation.x = lerp(leftLeg.knee.rotation.x, 0, dt * 8);
    rightLeg.knee.rotation.x = lerp(rightLeg.knee.rotation.x, 0, dt * 8);
    rightArm.pivot.rotation.x = lerp(rightArm.pivot.rotation.x, -0.55, dt * 6);
    leftArm.pivot.rotation.x = lerp(leftArm.pivot.rotation.x, -0.42, dt * 6);
    headGroup.rotation.y = lerp(headGroup.rotation.y, Math.sin(t * 0.65) * 0.14, dt * 4);
  } else if (animName === 'scared') {
    // Crouched hostage pose with hands slightly raised, glancing nervously
    body.position.y = lerp(body.position.y, -0.24 + Math.sin(t * 1.4) * 0.015, dt * 7);
    torso.rotation.x = lerp(torso.rotation.x, 0.24, dt * 6);
    leftLeg.hip.rotation.x = lerp(leftLeg.hip.rotation.x, -0.68, dt * 6);
    leftLeg.knee.rotation.x = lerp(leftLeg.knee.rotation.x, 1.05, dt * 6);
    rightLeg.hip.rotation.x = lerp(rightLeg.hip.rotation.x, -0.68, dt * 6);
    rightLeg.knee.rotation.x = lerp(rightLeg.knee.rotation.x, 1.05, dt * 6);
    leftArm.pivot.rotation.x = lerp(leftArm.pivot.rotation.x, -1.25 + Math.sin(t * 1.8) * 0.06, dt * 7);
    rightArm.pivot.rotation.x = lerp(rightArm.pivot.rotation.x, -1.2 + Math.cos(t * 1.8) * 0.06, dt * 7);
    headGroup.rotation.y = lerp(headGroup.rotation.y, Math.sin(t * 1.1) * 0.35, dt * 5);
  } else if (animName === 'aim' || animName === 'shoot') {
    const recoil = animName === 'shoot' ? Math.abs(Math.sin(t * 7)) * 0.14 : 0;
    body.position.y = lerp(body.position.y, -0.04, dt * 8);
    torso.rotation.x = lerp(torso.rotation.x, 0.08 - recoil * 0.4, dt * 10);
    rightArm.pivot.rotation.x = lerp(rightArm.pivot.rotation.x, -1.42 - recoil, dt * 12);
    rightArm.elbow.rotation.x = lerp(rightArm.elbow.rotation.x, -0.2, dt * 12);
    leftArm.pivot.rotation.x = lerp(leftArm.pivot.rotation.x, -1.28, dt * 10);
    leftArm.pivot.rotation.y = lerp(leftArm.pivot.rotation.y, 0.32, dt * 10);
    leftLeg.hip.rotation.x = lerp(leftLeg.hip.rotation.x, -0.14, dt * 8);
    rightLeg.hip.rotation.x = lerp(rightLeg.hip.rotation.x, 0.14, dt * 8);
    leftLeg.knee.rotation.x = lerp(leftLeg.knee.rotation.x, 0.15, dt * 8);
    rightLeg.knee.rotation.x = lerp(rightLeg.knee.rotation.x, 0.08, dt * 8);
    headGroup.rotation.y = lerp(headGroup.rotation.y, 0, dt * 8);
  } else {
    // Walk / Patrol / Run / Follow
    const isRun = animName === 'run' || animName === 'sprint';
    const swing = isRun ? 0.85 : 0.48;
    const bounce = isRun ? 0.065 : 0.03;
    body.position.y = lerp(body.position.y, Math.abs(Math.sin(t)) * bounce, dt * 12);
    torso.rotation.x = lerp(torso.rotation.x, isRun ? 0.18 : 0.06, dt * 8);
    leftLeg.hip.rotation.x = Math.sin(t) * swing;
    rightLeg.hip.rotation.x = -Math.sin(t) * swing;
    leftLeg.knee.rotation.x = Math.max(0, -Math.sin(t) * swing * 0.9);
    rightLeg.knee.rotation.x = Math.max(0, Math.sin(t) * swing * 0.9);

    if (rig.gun) {
      rightArm.pivot.rotation.x = lerp(rightArm.pivot.rotation.x, -0.85 + Math.cos(t) * 0.08, dt * 8);
      leftArm.pivot.rotation.x = lerp(leftArm.pivot.rotation.x, -0.68 - Math.cos(t) * 0.08, dt * 8);
    } else {
      rightArm.pivot.rotation.x = -Math.sin(t) * swing * 0.7;
      leftArm.pivot.rotation.x = Math.sin(t) * swing * 0.7;
    }
    headGroup.rotation.y = lerp(headGroup.rotation.y, 0, dt * 6);
  }
}

/**
 * Optionally upgrades character meshes with Three.js's official rigged Soldier.glb.
 * Never breaks or hides characters if the CDN request fails or times out.
 */
export function loadSoldierGLTF(onLoaded, onStatus) {
  const loader = new GLTFLoader();
  onStatus?.('Loading 3D soldier models...');
  loader.load(
    SOLDIER_GLB_URL,
    (gltf) => {
      onLoaded(gltf);
      onStatus?.('Rigged GLTF soldiers active');
    },
    undefined,
    () => {
      onStatus?.('Using built-in tactical soldier rigs (offline fallback)');
    }
  );
}

export function applyGLTFToActor(actor, gltf, isHostage) {
  const model = cloneSkeleton(gltf.scene);
  model.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.material) {
        o.material = o.material.clone();
        if (o.material.color) {
          if (isHostage) o.material.color.offsetHSL(0.08, -0.05, 0.14);
          else o.material.color.offsetHSL(0.0, 0.0, -0.1);
        }
      }
      // Tag upper-area meshes heuristically for headshot feedback
      if (o.name && /head|helmet/i.test(o.name)) o.userData.isHead = true;
    }
  });

  // Three.js Soldier.glb faces -Z by default; rotate PI so it faces +Z like our AI forward vector
  model.rotation.y = Math.PI;
  model.scale.setScalar(1.0);

  // Add glowing tactical shoulder beacon so friend vs foe is crystal clear
  const badge = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 8),
    new THREE.MeshBasicMaterial({ color: isHostage ? 0x4ec6eb : 0xd94c42 })
  );
  badge.position.set(0, 1.98, 0);
  model.add(badge);

  const mixer = new THREE.AnimationMixer(model);
  const clips = gltf.animations || [];
  const idleClip = clips.find((c) => /idle/i.test(c.name)) || clips[0];
  const walkClip = clips.find((c) => /walk/i.test(c.name)) || clips[1] || idleClip;
  const runClip = clips.find((c) => /run/i.test(c.name)) || walkClip;

  const actions = {
    idle: mixer.clipAction(idleClip),
    walk: mixer.clipAction(walkClip),
    run: mixer.clipAction(runClip),
  };
  actions.idle.play();

  // Dispose procedural meshes before swapping
  while (actor.model.children.length > 0) {
    actor.model.remove(actor.model.children[0]);
  }
  actor.model.add(model);
  actor.model.userData.isProcedural = false;
  actor.model.userData.gltfModel = model;
  actor.model.userData.mixer = mixer;
  actor.model.userData.actions = actions;
  actor.model.userData.currentAction = 'idle';
}

export function setGLTFAnim(actor, name, dt) {
  const ud = actor.model.userData;
  if (!ud.mixer || !ud.actions) return;

  if (name === 'dead') {
    ud.deathProgress = Math.min(1, (ud.deathProgress || 0) + dt * 2.8);
    ud.gltfModel.rotation.x = THREE.MathUtils.lerp(ud.gltfModel.rotation.x, -Math.PI / 2, dt * 8);
    ud.gltfModel.position.y = THREE.MathUtils.lerp(ud.gltfModel.position.y, 0.14, dt * 8);
    return;
  }

  let key = 'idle';
  if (name === 'run' || name === 'sprint' || name === 'follow') key = 'run';
  else if (name === 'walk' || name === 'patrol') key = 'walk';

  if (ud.currentAction !== key) {
    const next = ud.actions[key] || ud.actions.idle;
    const prev = ud.actions[ud.currentAction] || ud.actions.idle;
    next.reset().play();
    prev.crossFadeTo(next, 0.2, true);
    ud.currentAction = key;
  }
  ud.mixer.update(dt);
}
