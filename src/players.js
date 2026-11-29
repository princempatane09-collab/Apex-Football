import * as THREE from 'three';
import { createJerseyTexture, createClothNormalMap } from './textures.js';

const SKIN_TONES = [0xf2c9a5, 0xd9a077, 0xb87b52, 0x8a5233, 0x5c341f];
const HAIR_TONES = [0x1c1714, 0x3b281c, 0x6b4728, 0xc79b4b, 0x111111];
let sharedClothNormal = null;

/**
 * Builds an articulated, sculpted athletic 3D footballer rig using tapered chest/shorts,
 * capsule limbs, elbow & knee joints, sculpted football boots, hair styles, and woven cloth normals.
 */
export function createPlayerMesh({
  kit,
  number = 10,
  isGK = false,
  teamColor = 0xd62828,
  skinIdx = 0,
}) {
  if (!sharedClothNormal) sharedClothNormal = createClothNormalMap();

  const root = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({
    color: SKIN_TONES[skinIdx % SKIN_TONES.length],
    roughness: 0.52, // subtle sweat sheen under floodlights
    metalness: 0.04,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: HAIR_TONES[(skinIdx * 3 + number) % HAIR_TONES.length],
    roughness: 0.82,
  });

  const jerseyTex = createJerseyTexture({
    primary: isGK ? kit.gkPrimary : kit.primary,
    secondary: isGK ? kit.gkSecondary : kit.secondary,
    pattern: isGK ? 'shoulders' : kit.pattern,
    number,
  });
  const jerseyMat = new THREE.MeshStandardMaterial({
    map: jerseyTex,
    normalMap: sharedClothNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.65,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: isGK ? kit.gkShorts : kit.shorts,
    normalMap: sharedClothNormal,
    normalScale: new THREE.Vector2(0.3, 0.3),
    roughness: 0.72,
  });
  const sockMat = new THREE.MeshStandardMaterial({
    color: isGK ? kit.gkPrimary : kit.primary,
    roughness: 0.75,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: kit.boots || 0x12161c,
    roughness: 0.25,
    metalness: 0.35,
  });
  const bootAccentMat = new THREE.MeshStandardMaterial({
    color: 0x38e89e,
    roughness: 0.3,
  });

  // Soft contact shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.45, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.025;
  root.add(shadowDisc);

  // FC-style crisp active player ring + directional triangle indicator
  const ringMat = new THREE.MeshBasicMaterial({
    color: teamColor,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });
  const activeRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.69, 32), ringMat);
  activeRing.rotation.x = -Math.PI / 2;
  activeRing.position.y = 0.032;
  activeRing.visible = false;
  root.add(activeRing);

  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 3), ringMat);
  arrow.rotation.x = Math.PI / 2;
  arrow.rotation.y = Math.PI;
  arrow.position.set(0, 0.04, 0.82);
  activeRing.add(arrow);

  // Pelvis & Athletic Shorts
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.94;
  root.add(pelvis);

  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.19, 0.2, 12), shortsMat);
  waist.scale.set(1.18, 1, 0.78);
  waist.castShadow = true;
  pelvis.add(waist);

  // Sculpted Athletic Torso (tapered chest-to-waist + collar)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 0.08;
  pelvis.add(torsoPivot);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.165, 0.52, 14), jerseyMat);
  chest.scale.set(1.18, 1, 0.74);
  chest.position.y = 0.27;
  chest.castShadow = true;
  torsoPivot.add(chest);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.09, 0.022, 8, 16),
    new THREE.MeshStandardMaterial({ color: kit.secondary, roughness: 0.6 })
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.53;
  torsoPivot.add(collar);

  // Neck & Sculpted Head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.1, 10), skinMat);
  neck.position.y = 0.56;
  torsoPivot.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.y = 0.61;
  torsoPivot.add(headGroup);

  const headMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.06, 6, 12), skinMat);
  headMesh.position.y = 0.11;
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Subtle brow & eyes for close-up camera realism
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x161616 });
  for (const ex of [-0.038, 0.038]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), eyeMat);
    eye.position.set(ex, 0.13, 0.098);
    headGroup.add(eye);
  }

  // Distinct hairstyles
  const style = (number + skinIdx) % 3;
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.115, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
    hairMat
  );
  hairCap.position.y = 0.145;
  hairCap.rotation.x = -0.18;
  headGroup.add(hairCap);
  if (style === 1) {
    // Textured top tuft
    const topHair = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.06, 0.14), hairMat);
    topHair.position.set(0, 0.24, 0.01);
    headGroup.add(topHair);
  } else if (style === 2) {
    // Man bun / ponytail
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), hairMat);
    bun.position.set(0, 0.18, -0.11);
    headGroup.add(bun);
  }

  // Sculpted Arms with deltoid, elbow & hand
  const makeArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.275, 0.47, 0);
    torsoPivot.add(shoulder);

    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), jerseyMat);
    shoulder.add(deltoid);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.22, 10), jerseyMat);
    sleeve.position.y = -0.11;
    sleeve.castShadow = true;
    shoulder.add(sleeve);

    const elbow = new THREE.Group();
    elbow.position.y = -0.22;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.18, 4, 8), skinMat);
    forearm.position.y = -0.12;
    forearm.castShadow = true;
    elbow.add(forearm);

    if (isGK) {
      const glove = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.052, 0.06, 4, 8),
        new THREE.MeshStandardMaterial({ color: 0x38e89e, roughness: 0.35 })
      );
      glove.position.y = -0.26;
      elbow.add(glove);
    } else {
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), skinMat);
      hand.position.y = -0.25;
      elbow.add(hand);
    }
    return { shoulder, elbow };
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // Sculpted Legs (shorts cuff -> muscular thigh -> knee -> calf sock -> sculpted boot)
  const makeLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.115, -0.05, 0);
    pelvis.add(hip);

    const shortLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.088, 0.2, 10), shortsMat);
    shortLeg.position.y = -0.08;
    shortLeg.castShadow = true;
    hip.add(shortLeg);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.18, 4, 10), skinMat);
    thigh.position.y = -0.24;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.4;
    hip.add(knee);

    const sockCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.06, 0.06, 10), sockMat);
    sockCuff.position.y = -0.04;
    knee.add(sockCuff);

    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.24, 4, 10), sockMat);
    calf.position.y = -0.21;
    calf.castShadow = true;
    knee.add(calf);

    const bootGroup = new THREE.Group();
    bootGroup.position.set(0, -0.43, 0.05);
    knee.add(bootGroup);

    const bootUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.12, 4, 10), bootMat);
    bootUpper.rotation.x = Math.PI / 2;
    bootUpper.scale.set(1.0, 1.0, 0.72);
    bootUpper.castShadow = true;
    bootGroup.add(bootUpper);

    const bootStripe = new THREE.Mesh(new THREE.BoxGeometry(0.106, 0.02, 0.14), bootAccentMat);
    bootStripe.position.y = -0.01;
    bootGroup.add(bootStripe);

    return { hip, knee };
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  return {
    root,
    activeRing,
    ringMat,
    parts: { pelvis, torsoPivot, headGroup, armL, armR, legL, legR },
  };
}

/**
 * Animates a player's joints with stride physics, lean-into-turns, slide tackles,
 * left/right foot kick swing, goalkeeper dives, and goal celebrations.
 */
export function animatePlayerRig(player, dt, elapsed) {
  const { parts, activeRing } = player.rig;
  const speed = Math.hypot(player.vx, player.vz);
  const normSpeed = Math.min(1, speed / 8.5);

  activeRing.visible = player.isControlled || player.isPassTarget;
  if (player.isControlled) {
    player.rig.ringMat.color.setHex(0x38e89e);
    activeRing.scale.setScalar(1 + Math.sin(elapsed * 6) * 0.04);
  } else if (player.isPassTarget) {
    player.rig.ringMat.color.setHex(0xffd166);
    activeRing.scale.setScalar(0.9);
  }

  if (player.kickAnim > 0) player.kickAnim = Math.max(0, player.kickAnim - dt * 4.5);

  // Celebration jump & fist pump
  if (player.celebrating > 0) {
    player.celebrating = Math.max(0, player.celebrating - dt);
    const jump = Math.abs(Math.sin(elapsed * 8 + player.number)) * 0.45;
    parts.pelvis.position.y = 0.94 + jump;
    parts.pelvis.rotation.set(0, 0, 0);
    parts.armL.shoulder.rotation.set(-2.4, 0, -0.35);
    parts.armR.shoulder.rotation.set(-2.4, 0, 0.35);
    parts.legL.hip.rotation.x = 0.25;
    parts.legR.hip.rotation.x = -0.25;
    return;
  }

  // Slide Tackle horizontal drop on turf
  if (player.slideTimer > 0) {
    player.slideTimer = Math.max(0, player.slideTimer - dt);
    const s = Math.sin((player.slideTimer / 0.48) * Math.PI);
    parts.pelvis.position.y = THREE.MathUtils.lerp(0.94, 0.28, s);
    parts.pelvis.rotation.x = -1.18 * s;
    parts.legR.hip.rotation.x = -0.35 * s;
    parts.legL.hip.rotation.x = 0.65 * s;
    parts.legL.knee.rotation.x = 0.9 * s;
    parts.armL.shoulder.rotation.set(0.4, 0, -0.8);
    parts.armR.shoulder.rotation.set(-0.6, 0, 0.6);
    return;
  }

  // Goalkeeper Dive
  if (player.diveTimer > 0) {
    player.diveTimer = Math.max(0, player.diveTimer - dt);
    const t = Math.sin((player.diveTimer / 0.55) * Math.PI);
    parts.pelvis.rotation.z = player.diveDir * 1.18 * t;
    parts.pelvis.position.y = 0.94 - 0.38 * t;
    parts.armL.shoulder.rotation.x = -2.65 * t;
    parts.armR.shoulder.rotation.x = -2.65 * t;
    return;
  }

  parts.pelvis.rotation.z = THREE.MathUtils.lerp(parts.pelvis.rotation.z, player.bankLean || 0, dt * 10);
  parts.pelvis.rotation.x = THREE.MathUtils.lerp(parts.pelvis.rotation.x, 0, dt * 12);

  // Athletic Run Cycle
  player.stridePhase += dt * (2.6 + speed * 1.85);
  const s = Math.sin(player.stridePhase) * normSpeed;
  const c = Math.cos(player.stridePhase) * normSpeed;

  parts.pelvis.position.y = 0.94 + Math.abs(c) * 0.065 * normSpeed;
  parts.torsoPivot.rotation.x = 0.08 + normSpeed * 0.22;

  // Arms swing + natural bent elbows
  parts.armL.shoulder.rotation.set(-s * 0.8, 0, -0.16);
  parts.armR.shoulder.rotation.set(s * 0.8, 0, 0.16);
  parts.armL.elbow.rotation.x = -0.35 - normSpeed * 0.65;
  parts.armR.elbow.rotation.x = -0.35 - normSpeed * 0.65;

  // Legs
  parts.legL.hip.rotation.x = s * 0.9;
  parts.legR.hip.rotation.x = -s * 0.9;
  parts.legL.knee.rotation.x = Math.max(0, -s) * 0.82 + normSpeed * 0.16;
  parts.legR.knee.rotation.x = Math.max(0, s) * 0.82 + normSpeed * 0.16;

  // Kick leg swing (supports right or left foot)
  if (player.kickAnim > 0) {
    const k = Math.sin(player.kickAnim * Math.PI);
    const kickLeg = player.kickFoot === 'left' ? parts.legL : parts.legR;
    kickLeg.hip.rotation.x = -1.32 * k;
    kickLeg.knee.rotation.x = 0.28 * (1 - k);
    parts.torsoPivot.rotation.x = -0.15 * k;
  }
}
