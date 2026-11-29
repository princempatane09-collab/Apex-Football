import * as THREE from 'three';
import { createFootballTexture } from './textures.js';
import { PITCH_HALF_X, PITCH_HALF_Z, GOAL_HALF_Z, GOAL_HEIGHT, GOAL_DEPTH } from './stadium.js';

export const BALL_RADIUS = 0.22;
const GRAVITY = -21.8;

export function createBall(scene, initialSkin = 'classic') {
  const tex = createFootballTexture(initialSkin);
  const mat = new THREE.MeshStandardMaterial({
    map: tex.map,
    bumpMap: tex.bumpMap,
    bumpScale: 0.018,
    roughness: 0.3,
    metalness: 0.1,
    envMapIntensity: 1.15,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 32, 24), mat);
  mesh.castShadow = true;
  mesh.position.set(0, BALL_RADIUS, 0);
  scene.add(mesh);

  // Soft ground shadow directly under ball
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.28, 18),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.022;
  scene.add(shadow);

  // Power-shot wake ribbon
  const trailLen = 16;
  const trailPos = new Float32Array(trailLen * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  const trailLine = new THREE.Line(
    trailGeo,
    new THREE.LineBasicMaterial({ color: 0x38e89e, transparent: true, opacity: 0.0 })
  );
  scene.add(trailLine);

  // Grass / Turf Splash Particles on hard kicks & bounces
  const puffCount = 24;
  const puffGeo = new THREE.BufferGeometry();
  const puffPos = new Float32Array(puffCount * 3);
  const puffVel = Array.from({ length: puffCount }, () => new THREE.Vector3());
  const puffLife = new Float32Array(puffCount);
  puffGeo.setAttribute('position', new THREE.BufferAttribute(puffPos, 3));
  const puffPoints = new THREE.Points(
    puffGeo,
    new THREE.PointsMaterial({ color: 0x62b85a, size: 0.16, transparent: true, opacity: 0.75 })
  );
  scene.add(puffPoints);
  let puffIdx = 0;

  const emitTurfBurst = (x, z, count = 8, spread = 3.2) => {
    for (let i = 0; i < count; i++) {
      const idx = puffIdx % puffCount;
      puffIdx++;
      puffPos[idx * 3] = x + (Math.random() - 0.5) * 0.25;
      puffPos[idx * 3 + 1] = 0.08;
      puffPos[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.25;
      puffVel[idx].set(
        (Math.random() - 0.5) * spread,
        1.8 + Math.random() * 2.6,
        (Math.random() - 0.5) * spread
      );
      puffLife[idx] = 0.45 + Math.random() * 0.25;
    }
    puffGeo.attributes.position.needsUpdate = true;
  };

  let wetPitch = false;

  const state = {
    pos: mesh.position,
    vel: new THREE.Vector3(),
    spin: new THREE.Vector3(), // 3D angular velocity (rad/s) for full Magnus curve & dip
    owner: null,
    lastTouchTeam: null,
    lastTouchPlayer: null,
    pickupCooldown: 0,
    inNet: false,
  };

  const setSkin = (skin) => {
    const next = createFootballTexture(skin);
    mat.map.dispose();
    mat.bumpMap.dispose();
    mat.map = next.map;
    mat.bumpMap = next.bumpMap;
    mat.needsUpdate = true;
  };

  const setWetSurface = (isWet) => {
    wetPitch = isWet;
    puffPoints.material.color.setHex(isWet ? 0xaedbf2 : 0x62b85a);
  };

  const reset = (x = 0, z = 0) => {
    state.pos.set(x, BALL_RADIUS, z);
    state.vel.set(0, 0, 0);
    state.spin.set(0, 0, 0);
    state.owner = null;
    state.pickupCooldown = 0;
    state.inNet = false;
    for (let i = 0; i < trailLen; i++) {
      trailPos[i * 3] = x;
      trailPos[i * 3 + 1] = BALL_RADIUS;
      trailPos[i * 3 + 2] = z;
    }
    trailGeo.attributes.position.needsUpdate = true;
  };

  /**
   * Strikes the ball with 3D linear velocity and 3D angular spin (sidespin + topspin/backspin).
   */
  const kick = (vx, vy, vz, { sideSpin = 0, topSpin = 0, kicker = null, burst = true } = {}) => {
    state.owner = null;
    state.pickupCooldown = 0.16;
    state.vel.set(vx, vy, vz);

    // Compute topspin axis perpendicular to horizontal velocity in XZ plane
    const horizLen = Math.hypot(vx, vz) || 1;
    const perpX = -vz / horizLen;
    const perpZ = vx / horizLen;
    state.spin.set(perpX * topSpin, sideSpin, perpZ * topSpin);

    if (kicker) {
      state.lastTouchTeam = kicker.team;
      state.lastTouchPlayer = kicker;
    }
    if (burst && state.pos.y < 0.6) emitTurfBurst(state.pos.x, state.pos.z, 7, 3.0);
  };

  const magnusAccel = new THREE.Vector3();
  const rotAxis = new THREE.Vector3();

  const update = (dt, callbacks = {}) => {
    const { onGoal, onPostHit, onOut, onBounce } = callbacks;

    if (state.pickupCooldown > 0) state.pickupCooldown = Math.max(0, state.pickupCooldown - dt);

    // Update turf spray particles
    let puffDirty = false;
    for (let i = 0; i < puffCount; i++) {
      if (puffLife[i] > 0) {
        puffLife[i] -= dt;
        puffVel[i].y += GRAVITY * 0.55 * dt;
        puffPos[i * 3] += puffVel[i].x * dt;
        puffPos[i * 3 + 1] = Math.max(0.02, puffPos[i * 3 + 1] + puffVel[i].y * dt);
        puffPos[i * 3 + 2] += puffVel[i].z * dt;
        if (puffLife[i] <= 0) puffPos[i * 3 + 1] = -5;
        puffDirty = true;
      }
    }
    if (puffDirty) puffGeo.attributes.position.needsUpdate = true;

    // Trail update
    const speed = state.vel.length();
    for (let i = trailLen - 1; i > 0; i--) {
      trailPos[i * 3] = trailPos[(i - 1) * 3];
      trailPos[i * 3 + 1] = trailPos[(i - 1) * 3 + 1];
      trailPos[i * 3 + 2] = trailPos[(i - 1) * 3 + 2];
    }
    trailPos[0] = state.pos.x;
    trailPos[1] = state.pos.y;
    trailPos[2] = state.pos.z;
    trailGeo.attributes.position.needsUpdate = true;
    trailLine.material.opacity = THREE.MathUtils.clamp((speed - 17) / 16, 0, 0.58);

    if (state.inNet) {
      state.vel.multiplyScalar(Math.pow(0.08, dt));
      state.vel.y += GRAVITY * dt;
      state.pos.addScaledVector(state.vel, dt);
      if (state.pos.y < BALL_RADIUS) {
        state.pos.y = BALL_RADIUS;
        state.vel.y = Math.max(0, -state.vel.y * 0.25);
      }
      shadow.position.set(state.pos.x, 0.022, state.pos.z);
      return;
    }

    const steps = 4;
    const subDt = dt / steps;
    const rollGrip = wetPitch ? 0.44 : 0.24; // wet turf lets ball skid further!
    const bounceRestitution = wetPitch ? 0.65 : 0.56;

    for (let s = 0; s < steps; s++) {
      // Gravity
      state.vel.y += GRAVITY * subDt;

      // Quadratic aerodynamic drag: a_drag = -k * |v| * v
      const vMag = state.vel.length();
      if (vMag > 0.01) {
        const dragCoeff = 0.0082;
        state.vel.addScaledVector(state.vel, -dragCoeff * vMag * subDt);
      }

      // Full 3D Magnus Force: a_magnus = k_m * (spin x vel)
      if (state.spin.lengthSq() > 0.01 && vMag > 1.5) {
        magnusAccel.crossVectors(state.spin, state.vel).multiplyScalar(0.032);
        state.vel.addScaledVector(magnusAccel, subDt);
        state.spin.multiplyScalar(Math.pow(0.76, subDt));
      }

      state.pos.addScaledVector(state.vel, subDt);

      // Ground bounce + grass rolling resistance
      if (state.pos.y <= BALL_RADIUS) {
        if (state.vel.y < -2.4 && onBounce) {
          onBounce(Math.min(1, -state.vel.y / 14));
          emitTurfBurst(state.pos.x, state.pos.z, 5, 2.2);
        }
        state.pos.y = BALL_RADIUS;
        if (state.vel.y < 0) {
          state.vel.y = -state.vel.y * bounceRestitution;
          if (Math.abs(state.vel.y) < 0.65) state.vel.y = 0;
        }
        const grassDecel = Math.pow(rollGrip, subDt);
        state.vel.x *= grassDecel;
        state.vel.z *= grassDecel;
        state.spin.y *= Math.pow(0.25, subDt);
      }

      // Goal-post & crossbar metallic collision
      for (const sign of [-1, 1]) {
        const gx = sign * PITCH_HALF_X;
        for (const pz of [-GOAL_HALF_Z, GOAL_HALF_Z]) {
          const dx = state.pos.x - gx;
          const dz = state.pos.z - pz;
          const dist = Math.hypot(dx, dz);
          const minD = BALL_RADIUS + 0.09;
          if (dist < minD && state.pos.y <= GOAL_HEIGHT + BALL_RADIUS) {
            const nx = dx / (dist || 1);
            const nz = dz / (dist || 1);
            state.pos.x = gx + nx * minD;
            state.pos.z = pz + nz * minD;
            const dot = state.vel.x * nx + state.vel.z * nz;
            if (dot < 0) {
              state.vel.x -= 1.75 * dot * nx;
              state.vel.z -= 1.75 * dot * nz;
              if (onPostHit) onPostHit();
            }
          }
        }
        if (Math.abs(state.pos.z) <= GOAL_HALF_Z) {
          const dx = state.pos.x - gx;
          const dy = state.pos.y - GOAL_HEIGHT;
          const dist = Math.hypot(dx, dy);
          const minD = BALL_RADIUS + 0.09;
          if (dist < minD) {
            const nx = dx / (dist || 1);
            const ny = dy / (dist || 1);
            state.pos.x = gx + nx * minD;
            state.pos.y = GOAL_HEIGHT + ny * minD;
            const dot = state.vel.x * nx + state.vel.y * ny;
            if (dot < 0) {
              state.vel.x -= 1.75 * dot * nx;
              state.vel.y -= 1.75 * dot * ny;
              if (onPostHit) onPostHit();
            }
          }
        }

        // Goal detection
        const pastLine = sign > 0
          ? state.pos.x > PITCH_HALF_X + BALL_RADIUS * 0.45
          : state.pos.x < -PITCH_HALF_X - BALL_RADIUS * 0.45;
        if (
          pastLine &&
          Math.abs(state.pos.z) < GOAL_HALF_Z - BALL_RADIUS * 0.28 &&
          state.pos.y < GOAL_HEIGHT - BALL_RADIUS * 0.15
        ) {
          state.inNet = true;
          state.pos.x = THREE.MathUtils.clamp(
            state.pos.x,
            -PITCH_HALF_X - GOAL_DEPTH + BALL_RADIUS,
            PITCH_HALF_X + GOAL_DEPTH - BALL_RADIUS
          );
          if (onGoal) onGoal(sign);
          break;
        }
      }

      if (state.inNet) break;

      if (Math.abs(state.pos.z) > PITCH_HALF_Z + BALL_RADIUS) {
        if (onOut) onOut('throw', state.pos.x, Math.sign(state.pos.z) * PITCH_HALF_Z);
        break;
      }
      if (Math.abs(state.pos.x) > PITCH_HALF_X + BALL_RADIUS) {
        if (onOut) onOut('endline', Math.sign(state.pos.x) * PITCH_HALF_X, state.pos.z);
        break;
      }
    }

    // Visual rotation combining rolling velocity + flight spin
    const horizSpeed = Math.hypot(state.vel.x, state.vel.z);
    if (horizSpeed > 0.04) {
      rotAxis.set(state.vel.z, 0, -state.vel.x).normalize();
      mesh.rotateOnWorldAxis(rotAxis, (horizSpeed * dt) / BALL_RADIUS);
    }
    if (Math.abs(state.spin.y) > 0.1) {
      mesh.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), state.spin.y * dt);
    }

    const h = Math.max(0, state.pos.y - BALL_RADIUS);
    shadow.position.set(state.pos.x, 0.022, state.pos.z);
    shadow.scale.setScalar(Math.max(0.42, 1 - h * 0.08));
    shadow.material.opacity = Math.max(0.08, 0.38 - h * 0.04);
  };

  return { mesh, state, setSkin, setWetSurface, reset, kick, update, emitTurfBurst };
}
