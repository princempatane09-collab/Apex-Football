import * as THREE from 'three';
import { createPlayerMesh, animatePlayerRig } from './players.js';
import { BALL_RADIUS } from './physics.js';
import { PITCH_HALF_X, PITCH_HALF_Z, GOAL_HALF_Z } from './stadium.js';

const HOME_FORMATION = [
  { role: 'GK', num: 1, x: -49.5, z: 0 },
  { role: 'DEF', num: 4, x: -32, z: -11 },
  { role: 'DEF', num: 5, x: -32, z: 11 },
  { role: 'MID', num: 8, x: -14, z: -13 },
  { role: 'MID', num: 6, x: -12, z: 13 },
  { role: 'FWD', num: 10, x: -3, z: -5 },
  { role: 'FWD', num: 9, x: -2, z: 6 },
];

const AWAY_FORMATION = [
  { role: 'GK', num: 1, x: 49.5, z: 0 },
  { role: 'DEF', num: 2, x: 32, z: -11 },
  { role: 'DEF', num: 3, x: 32, z: 11 },
  { role: 'MID', num: 7, x: 14, z: -13 },
  { role: 'MID', num: 11, x: 12, z: 13 },
  { role: 'FWD', num: 9, x: 5, z: -6 },
  { role: 'FWD', num: 10, x: 6, z: 6 },
];

export function createMatchEngine({ scene, ball, stadium, audio, homeKit, awayKit, onEvent }) {
  const players = [];
  let teamGroup = new THREE.Group();
  scene.add(teamGroup);

  const matchState = {
    phase: 'preview',
    homeScore: 0,
    awayScore: 0,
    matchSeconds: 0,
    durationRealSec: 120,
    realElapsed: 0,
    goalPauseTimer: 0,
    lastScorer: '',
    shotCharge: 0,
    isChargingShot: false,
    controlled: null,
    stats: {
      homeShots: 0,
      awayShots: 0,
      homePasses: 0,
      homeTackles: 0,
      homePossessionTime: 0,
      awayPossessionTime: 0,
    },
  };

  const buildTeams = (hKit, aKit) => {
    scene.remove(teamGroup);
    teamGroup = new THREE.Group();
    scene.add(teamGroup);
    players.length = 0;

    const spawnSide = (team, formation, kit, colorHex) => {
      formation.forEach((slot, idx) => {
        const rig = createPlayerMesh({
          kit,
          number: slot.num,
          isGK: slot.role === 'GK',
          teamColor: colorHex,
          skinIdx: idx + (team === 'away' ? 2 : 0),
        });
        rig.root.position.set(slot.x, 0, slot.z);
        rig.root.rotation.y = team === 'home' ? Math.PI / 2 : -Math.PI / 2;
        teamGroup.add(rig.root);

        players.push({
          id: `${team}-${slot.num}`,
          team,
          role: slot.role,
          number: slot.num,
          homeX: slot.x,
          homeZ: slot.z,
          x: slot.x,
          z: slot.z,
          vx: 0,
          vz: 0,
          facing: team === 'home' ? Math.PI / 2 : -Math.PI / 2,
          bankLean: 0,
          stamina: 100,
          maxSpeed: slot.role === 'FWD' ? 8.5 : slot.role === 'MID' ? 8.1 : 7.6,
          stridePhase: Math.random() * Math.PI * 2,
          dribbleCooldown: 0,
          kickAnim: 0,
          kickFoot: 'right',
          tackleCooldown: 0,
          slideTimer: 0,
          stunTimer: 0,
          diveTimer: 0,
          diveDir: 1,
          celebrating: 0,
          isControlled: false,
          isPassTarget: false,
          rig,
        });
      });
    };

    spawnSide('home', HOME_FORMATION, hKit, 0x38e89e);
    spawnSide('away', AWAY_FORMATION, aKit, 0xff5964);
    matchState.controlled = players.find((p) => p.team === 'home' && p.number === 10);
    if (matchState.controlled) matchState.controlled.isControlled = true;
  };

  buildTeams(homeKit, awayKit);

  const resetPositions = (kickoffTeam = 'home') => {
    ball.reset(0, 0);
    players.forEach((p) => {
      p.x = p.homeX;
      p.z = p.homeZ;
      if (p.team === kickoffTeam && p.number === 10) {
        p.x = kickoffTeam === 'home' ? -0.85 : 0.85;
        p.z = 0;
      }
      p.vx = 0;
      p.vz = 0;
      p.facing = p.team === 'home' ? Math.PI / 2 : -Math.PI / 2;
      p.bankLean = 0;
      p.stunTimer = 0;
      p.diveTimer = 0;
      p.slideTimer = 0;
      p.celebrating = 0;
      p.rig.root.position.set(p.x, 0, p.z);
      p.rig.root.rotation.y = p.facing;
    });
    switchControlledToBest();
  };

  const switchControlledToBest = () => {
    const homeOutfield = players.filter((p) => p.team === 'home' && p.role !== 'GK');
    let best = homeOutfield[0];
    let bestDist = Infinity;
    for (const p of homeOutfield) {
      const d = Math.hypot(p.x - ball.state.pos.x, p.z - ball.state.pos.z);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    if (best) {
      players.forEach((p) => (p.isControlled = false));
      best.isControlled = true;
      matchState.controlled = best;
    }
  };

  const findPassTarget = (passer, inputDirX, inputDirZ) => {
    const mates = players.filter((p) => p.team === passer.team && p !== passer);
    let best = null;
    let bestScore = -Infinity;
    const hasDir = Math.hypot(inputDirX, inputDirZ) > 0.2;
    const dirX = hasDir ? inputDirX : Math.sin(passer.facing);
    const dirZ = hasDir ? inputDirZ : Math.cos(passer.facing);

    for (const m of mates) {
      const dx = m.x - passer.x;
      const dz = m.z - passer.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 2 || dist > 52) continue;
      const align = (dx * dirX + dz * dirZ) / dist;
      const forwardBonus = passer.team === 'home' ? dx * 0.015 : -dx * 0.015;
      const score = align * 2.2 - dist * 0.022 + forwardBonus;
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
    return best;
  };

  const isBallReachableBy = (p) =>
    ball.state.owner === p ||
    Math.hypot(p.x - ball.state.pos.x, p.z - ball.state.pos.z) < 1.55;

  const executePass = (player, inputDirX = 0, inputDirZ = 0, lob = false) => {
    if (!isBallReachableBy(player)) return false;
    const target = findPassTarget(player, inputDirX, inputDirZ);
    let tx, tz;
    if (target) {
      tx = target.x + target.vx * 0.42;
      tz = target.z + target.vz * 0.42;
    } else {
      tx = player.x + Math.sin(player.facing) * 18;
      tz = player.z + Math.cos(player.facing) * 18;
    }
    const dx = tx - ball.state.pos.x;
    const dz = tz - ball.state.pos.z;
    const dist = Math.max(2, Math.hypot(dx, dz));
    const speed = lob
      ? THREE.MathUtils.clamp(dist * 0.64, 13, 25)
      : THREE.MathUtils.clamp(dist * 0.94, 12.5, 27);
    const vy = lob ? THREE.MathUtils.clamp(dist * 0.28, 5.2, 11.2) : 0.85;

    ball.kick((dx / dist) * speed, vy, (dz / dist) * speed, {
      topSpin: lob ? -4.5 : 2.5, // backspin floats lobs, topspin keeps ground passes crisp
      kicker: player,
    });
    player.kickFoot = Math.sin(player.facing) * dz - Math.cos(player.facing) * dx > 0 ? 'left' : 'right';
    player.kickAnim = 1.0;
    player.stunTimer = 0.22;
    audio.playKick(lob ? 0.65 : 0.52);

    if (player.team === 'home') {
      matchState.stats.homePasses++;
      if (target && target.role !== 'GK') {
        players.forEach((p) => (p.isControlled = false));
        target.isControlled = true;
        matchState.controlled = target;
      }
    }
    return true;
  };

  const executeShot = (player, power = 0.75, inputDirZ = 0) => {
    if (!isBallReachableBy(player)) return false;
    const targetX = player.team === 'home' ? PITCH_HALF_X : -PITCH_HALF_X;
    const aimZ = THREE.MathUtils.clamp(inputDirZ * 3.15 + (Math.random() - 0.5) * 0.9, -3.25, 3.25);
    const dx = targetX - ball.state.pos.x;
    const dz = aimZ - ball.state.pos.z;
    const dist = Math.max(1, Math.hypot(dx, dz));

    const shotSpeed = 23 + power * 16;
    const loft = 3.0 + power * 5.6;
    // Realistic 3D Magnus: sidespin bends around GK + topspin dips ball under bar
    const sideSpin = -inputDirZ * (5.0 + power * 4.5);
    const topSpin = 5.5 + power * 6.0;

    ball.kick((dx / dist) * shotSpeed, loft, (dz / dist) * shotSpeed, {
      sideSpin,
      topSpin,
      kicker: player,
    });
    player.kickFoot = inputDirZ < 0 ? 'left' : 'right';
    player.kickAnim = 1.0;
    player.stunTimer = 0.3;
    audio.playKick(0.72 + power * 0.28);

    if (player.team === 'home') matchState.stats.homeShots++;
    else matchState.stats.awayShots++;
    return true;
  };

  const attemptTackle = (player, slide = false) => {
    if (player.tackleCooldown > 0) return;
    const distBall = Math.hypot(player.x - ball.state.pos.x, player.z - ball.state.pos.z);
    if (distBall < (slide ? 3.8 : 2.5)) {
      const dx = ball.state.pos.x - player.x;
      const dz = ball.state.pos.z - player.z;
      const d = Math.max(0.1, Math.hypot(dx, dz));
      const lungeSpeed = slide ? 13.5 : 10.5;
      player.vx = (dx / d) * lungeSpeed;
      player.vz = (dz / d) * lungeSpeed;
      player.facing = Math.atan2(player.vx, player.vz);
      player.tackleCooldown = slide ? 1.15 : 0.78;
      if (slide) {
        player.slideTimer = 0.48;
        player.stunTimer = 0.42;
        ball.emitTurfBurst(player.x, player.z, 10, 4.0);
      } else {
        player.kickAnim = 0.85;
      }

      if (distBall < (slide ? 2.25 : 1.55)) {
        if (ball.state.owner) ball.state.owner.stunTimer = 0.72;
        // Dislodge ball cleanly in tackle direction
        ball.kick((dx / d) * 7.5, 0.5, (dz / d) * 7.5, { kicker: player, burst: true });
        audio.playKick(0.5);
        if (player.team === 'home') matchState.stats.homeTackles++;
      }
    } else if (!slide) {
      switchControlledToBest();
    }
  };

  const startMatch = () => {
    matchState.homeScore = 0;
    matchState.awayScore = 0;
    matchState.matchSeconds = 0;
    matchState.realElapsed = 0;
    matchState.phase = 'playing';
    matchState.stats = {
      homeShots: 0,
      awayShots: 0,
      homePasses: 0,
      homeTackles: 0,
      homePossessionTime: 0,
      awayPossessionTime: 0,
    };
    resetPositions('home');
    stadium.updateJumbotron(0, 0, '00:00', 'APEX FC', 'TITANS');
    audio.unlock();
    audio.playWhistle(true);
    if (onEvent) onEvent('kickoff', matchState);
  };

  const steerPlayer = (p, targetVx, targetVz, dt, accel = 8.5) => {
    const prevAngle = p.facing;
    p.vx = THREE.MathUtils.lerp(p.vx, targetVx, 1 - Math.exp(-dt * accel));
    p.vz = THREE.MathUtils.lerp(p.vz, targetVz, 1 - Math.exp(-dt * accel));
    const sp = Math.hypot(p.vx, p.vz);
    if (sp > 0.3) {
      const targetAngle = Math.atan2(p.vx, p.vz);
      let diff = targetAngle - prevAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.facing = prevAngle + diff * Math.min(1, dt * 11);
      // Realistic lean into turns
      p.bankLean = THREE.MathUtils.clamp(-diff * (sp / 7.5) * 0.28, -0.26, 0.26);
    } else {
      p.bankLean = THREE.MathUtils.lerp(p.bankLean, 0, dt * 8);
    }
  };

  const updateAI = (p, dt) => {
    const bx = ball.state.pos.x;
    const bz = ball.state.pos.z;
    const attackDir = p.team === 'home' ? 1 : -1;

    if (p.role === 'GK') {
      const gx = p.team === 'home' ? -50.2 : 50.2;
      const targetZ = THREE.MathUtils.clamp(bz * 0.55, -GOAL_HALF_Z + 0.45, GOAL_HALF_Z - 0.45);
      const ballThreat = Math.abs(bx - gx) < 15 && Math.abs(bz) < 11;

      if (ball.state.owner === p) {
        setTimeout(() => {
          if (ball.state.owner === p && matchState.phase === 'playing') {
            executePass(p, attackDir, (Math.random() - 0.5) * 0.8, true);
          }
        }, 420);
        return;
      }

      const incoming = p.team === 'home' ? ball.state.vel.x < -10 : ball.state.vel.x > 10;
      if (incoming && Math.abs(bx - gx) < 9.5 && Math.abs(bz - p.z) < 3.8 && p.diveTimer <= 0) {
        p.diveTimer = 0.55;
        p.diveDir = bz > p.z ? 1 : -1;
        p.vx = 0;
        p.vz = p.diveDir * 7.2;
      } else if (p.diveTimer <= 0) {
        const tx = ballThreat && !ball.state.owner ? THREE.MathUtils.lerp(gx, bx, 0.35) : gx;
        const dx = tx - p.x;
        const dz = (ballThreat ? bz : targetZ) - p.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.2) {
          const sp = Math.min(6.6, d * 4);
          p.vx = (dx / d) * sp;
          p.vz = (dz / d) * sp;
        } else {
          p.vx *= 0.8;
          p.vz *= 0.8;
        }
      }
      p.facing = p.team === 'home' ? Math.PI / 2 : -Math.PI / 2;
      return;
    }

    const teamHasBall = ball.state.owner && ball.state.owner.team === p.team;
    const isBallHolder = ball.state.owner === p;

    if (isBallHolder) {
      const goalX = p.team === 'home' ? PITCH_HALF_X : -PITCH_HALF_X;
      const distToGoal = Math.hypot(goalX - p.x, -p.z);
      const nearestOpp = players
        .filter((o) => o.team !== p.team)
        .reduce((best, o) => {
          const d = Math.hypot(o.x - p.x, o.z - p.z);
          return d < best.d ? { o, d } : best;
        }, { o: null, d: 99 });

      if (distToGoal < 24 && Math.random() < dt * 2.4) {
        executeShot(p, 0.65 + Math.random() * 0.3, (Math.random() - 0.5) * 1.4);
        return;
      }
      if (nearestOpp.d < 3.5 && Math.random() < dt * 3.6) {
        executePass(p, attackDir, (Math.random() - 0.5) * 0.6, false);
        return;
      }

      const dx = goalX - p.x;
      const dz = -p.z * 0.35;
      const d = Math.max(0.1, Math.hypot(dx, dz));
      const sp = p.maxSpeed * 0.86;
      steerPlayer(p, (dx / d) * sp, (dz / d) * sp, dt, 7.5);
      return;
    }

    const teamMates = players.filter((m) => m.team === p.team && m.role !== 'GK');
    let closest = teamMates[0];
    let minD = Infinity;
    for (const m of teamMates) {
      const d = Math.hypot(m.x - bx, m.z - bz);
      if (d < minD) { minD = d; closest = m; }
    }

    let targetX = p.homeX;
    let targetZ = p.homeZ;
    if (!teamHasBall && closest === p) {
      targetX = bx;
      targetZ = bz;
    } else {
      const shiftX = bx * 0.45 + (teamHasBall ? attackDir * 9 : -attackDir * 5);
      const shiftZ = bz * 0.35;
      targetX = THREE.MathUtils.clamp(p.homeX + shiftX, -PITCH_HALF_X + 4, PITCH_HALF_X - 4);
      targetZ = THREE.MathUtils.clamp(p.homeZ + shiftZ, -PITCH_HALF_Z + 3, PITCH_HALF_Z - 3);
    }

    const dx = targetX - p.x;
    const dz = targetZ - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.6) {
      const sp = Math.min(p.maxSpeed * (closest === p ? 0.95 : 0.78), dist * 2.4);
      steerPlayer(p, (dx / dist) * sp, (dz / dist) * sp, dt, 7.0);
    } else {
      steerPlayer(p, 0, 0, dt, 6.0);
    }
  };

  const update = (dt, elapsed, input) => {
    if (matchState.phase === 'preview') {
      players.forEach((p) => animatePlayerRig(p, dt, elapsed));
      return;
    }
    if (matchState.phase === 'paused' || matchState.phase === 'fulltime') return;

    if (matchState.phase === 'goal') {
      matchState.goalPauseTimer -= dt;
      ball.update(dt);
      players.forEach((p) => animatePlayerRig(p, dt, elapsed));
      if (matchState.goalPauseTimer <= 0) {
        matchState.phase = 'playing';
        resetPositions(matchState.lastGoalAgainst || 'away');
        audio.playWhistle(false);
        if (onEvent) onEvent('resume', matchState);
      }
      return;
    }

    matchState.realElapsed += dt;
    matchState.matchSeconds = Math.min(90, (matchState.realElapsed / matchState.durationRealSec) * 90);
    const mins = Math.floor(matchState.matchSeconds);
    const secs = Math.floor((matchState.matchSeconds - mins) * 60);
    const clockStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    if (Math.floor(elapsed * 2) !== Math.floor((elapsed - dt) * 2)) {
      stadium.updateJumbotron(matchState.homeScore, matchState.awayScore, clockStr, 'APEX FC', 'TITANS');
    }

    if (matchState.realElapsed >= matchState.durationRealSec) {
      matchState.phase = 'fulltime';
      audio.playWhistle(true);
      if (onEvent) onEvent('fulltime', matchState);
      return;
    }

    if (ball.state.owner) {
      if (ball.state.owner.team === 'home') matchState.stats.homePossessionTime += dt;
      else matchState.stats.awayPossessionTime += dt;
    }

    const boxDanger = Math.max(0, (Math.abs(ball.state.pos.x) - 26) / 26);
    audio.setCrowdExcitement(0.15 + boxDanger * 0.55);

    players.forEach((p) => (p.isPassTarget = false));
    const ctrl = matchState.controlled;
    if (ctrl && isBallReachableBy(ctrl)) {
      const target = findPassTarget(ctrl, input.moveX, input.moveZ);
      if (target) target.isPassTarget = true;
    }

    // Controlled Player Physics (Inertia, Turning Lean, Shot Charge, Slide Tackle)
    if (ctrl) {
      const hasInput = Math.hypot(input.moveX, input.moveZ) > 0.05;
      const sprinting = input.sprint && ctrl.stamina > 5 && hasInput;
      if (sprinting) ctrl.stamina = Math.max(0, ctrl.stamina - dt * 25);
      else ctrl.stamina = Math.min(100, ctrl.stamina + dt * 16);

      if (ctrl.slideTimer <= 0) {
        const speed = ctrl.maxSpeed * (sprinting ? 1.24 : 0.96);
        if (hasInput) {
          const len = Math.hypot(input.moveX, input.moveZ);
          steerPlayer(ctrl, (input.moveX / len) * speed, (input.moveZ / len) * speed, dt, sprinting ? 7.5 : 10.5);
        } else {
          steerPlayer(ctrl, 0, 0, dt, 9.0);
        }
      }

      if (input.shootHeld && isBallReachableBy(ctrl)) {
        matchState.isChargingShot = true;
        matchState.shotCharge = Math.min(1, matchState.shotCharge + dt * 1.35);
      } else if (matchState.isChargingShot) {
        matchState.isChargingShot = false;
        executeShot(ctrl, Math.max(0.32, matchState.shotCharge), input.moveZ);
        matchState.shotCharge = 0;
      }

      if (input.passPressed) {
        if (!executePass(ctrl, input.moveX, input.moveZ, false)) attemptTackle(ctrl, false);
      }
      if (input.lobPressed) {
        if (!executePass(ctrl, input.moveX, input.moveZ, true)) attemptTackle(ctrl, true);
      }
      if (input.switchPressed) switchControlledToBest();
    }

    // Update All Players & Physical Ball-Foot Touches
    for (const p of players) {
      if (p.tackleCooldown > 0) p.tackleCooldown -= dt;
      if (p.stunTimer > 0) p.stunTimer -= dt;
      if (p.dribbleCooldown > 0) p.dribbleCooldown -= dt;

      if (p !== ctrl && p.slideTimer <= 0) updateAI(p, dt);

      p.x = THREE.MathUtils.clamp(p.x + p.vx * dt, -PITCH_HALF_X - 1.5, PITCH_HALF_X + 1.5);
      p.z = THREE.MathUtils.clamp(p.z + p.vz * dt, -PITCH_HALF_Z - 1.5, PITCH_HALF_Z + 1.5);

      for (const other of players) {
        if (other === p) continue;
        const dx = p.x - other.x;
        const dz = p.z - other.z;
        const d = Math.hypot(dx, dz);
        if (d > 0 && d < 0.96) {
          const push = (0.96 - d) * 0.5;
          p.x += (dx / d) * push;
          p.z += (dz / d) * push;
        }
      }

      p.rig.root.position.set(p.x, 0, p.z);
      p.rig.root.rotation.y = p.facing;
      animatePlayerRig(p, dt, elapsed);

      // Goalkeeper Dive Parry / Deflection Physics
      if (p.role === 'GK' && p.diveTimer > 0 && !ball.state.inNet) {
        const dBall = Math.hypot(p.x - ball.state.pos.x, p.z - ball.state.pos.z);
        if (dBall < 1.65 && ball.state.pos.y < 2.35 && ball.state.pickupCooldown <= 0) {
          const bSpeed = ball.state.vel.length();
          if (bSpeed > 15) {
            // Realistic GK glove parry away from goal!
            const outDir = p.team === 'home' ? 1 : -1;
            const parryZ = Math.sign(ball.state.pos.z - p.z || p.diveDir) * (4 + Math.random() * 5);
            ball.kick(outDir * (9 + Math.random() * 5), 2.5 + Math.random() * 2, parryZ, {
              kicker: p,
              burst: false,
            });
            audio.playKick(0.6);
          } else {
            ball.state.owner = p;
            ball.state.lastTouchTeam = p.team;
            ball.state.lastTouchPlayer = p;
          }
          continue;
        }
      }

      // First-Touch & Touch-Based Dribbling Capture
      if (p.stunTimer <= 0 && !ball.state.inNet && ball.state.pickupCooldown <= 0) {
        const dist = Math.hypot(p.x - ball.state.pos.x, p.z - ball.state.pos.z);
        const reach = p.role === 'GK' ? 1.35 : 0.95;
        const ballHeightOk = ball.state.pos.y < (p.role === 'GK' ? 2.15 : 1.35);

        if (dist < reach && ballHeightOk) {
          const ballSpeed = ball.state.vel.length();
          const playerSpeed = Math.hypot(p.vx, p.vz);

          if (!ball.state.owner) {
            // First-touch trap: fast incoming ball + sprinting causes realistic heavy touch forward!
            if (ballSpeed > 14 && playerSpeed > 7.5 && p.role !== 'GK') {
              const fx = Math.sin(p.facing);
              const fz = Math.cos(p.facing);
              ball.kick(p.vx + fx * 3.8, 0.35, p.vz + fz * 3.8, { kicker: p, burst: false });
              audio.playKick(0.32);
            }
            ball.state.owner = p;
            ball.state.lastTouchTeam = p.team;
            ball.state.lastTouchPlayer = p;
            if (p.team === 'home' && p.role !== 'GK') {
              players.forEach((m) => (m.isControlled = false));
              p.isControlled = true;
              matchState.controlled = p;
            }
          } else if (
            ball.state.owner !== p &&
            ball.state.owner.team !== p.team &&
            p.tackleCooldown <= 0 &&
            Math.random() < dt * 4.2
          ) {
            ball.state.owner.stunTimer = 0.55;
            ball.state.owner = p;
            ball.state.lastTouchTeam = p.team;
            ball.state.lastTouchPlayer = p;
            audio.playKick(0.35);
          }
        }
      }
    }

    // Touch-Based Dribbling Physics (ball runs freely ahead of feet via stride taps!)
    if (ball.state.owner) {
      const o = ball.state.owner;
      const distFromOwner = Math.hypot(ball.state.pos.x - o.x, ball.state.pos.z - o.z);
      if (distFromOwner > 1.75 || o.stunTimer > 0) {
        // Knocked too far ahead or dispossessed
        ball.state.owner = null;
      } else if (o.dribbleCooldown <= 0) {
        const pSpeed = Math.hypot(o.vx, o.vz);
        const fx = Math.sin(o.facing);
        const fz = Math.cos(o.facing);
        // Push ball cleanly ahead of player's feet proportionally to pace
        const leadDist = 0.62 + (pSpeed / 10) * 0.35;
        const targetX = o.x + fx * leadDist;
        const targetZ = o.z + fz * leadDist;
        ball.state.vel.x = o.vx + (targetX - ball.state.pos.x) * 8.5;
        ball.state.vel.z = o.vz + (targetZ - ball.state.pos.z) * 8.5;
        ball.state.vel.y = 0;
        o.dribbleCooldown = 0.08;
      }
    }

    // Always step real ball physics (even during touch dribbling!)
    ball.update(dt, {
      onPostHit: () => audio.playPostClang(),
      onBounce: (amp) => audio.playKick(amp * 0.45),
      onGoal: (sideSign) => {
        const homeScored = sideSign > 0;
        if (homeScored) matchState.homeScore++;
        else matchState.awayScore++;

        const scorer = ball.state.lastTouchPlayer;
        matchState.lastScorer = scorer
          ? `#${scorer.number} ${homeScored ? 'APEX FC' : 'TITANS'}`
          : homeScored
          ? 'APEX FC'
          : 'TITANS';
        matchState.lastGoalAgainst = homeScored ? 'away' : 'home';
        matchState.phase = 'goal';
        matchState.goalPauseTimer = 3.2;

        players.forEach((pl) => {
          if ((homeScored && pl.team === 'home') || (!homeScored && pl.team === 'away')) {
            pl.celebrating = 3.0;
          }
        });

        stadium.triggerGoalNetRipple(sideSign, ball.state.pos.z, ball.state.pos.y);
        stadium.updateJumbotron(matchState.homeScore, matchState.awayScore, clockStr, 'APEX FC', 'TITANS');
        audio.playWhistle(true);
        audio.playGoalRoar();
        if (onEvent) onEvent('goal', { ...matchState, homeScored });
      },
      onOut: (kind, ox, oz) => {
        audio.playWhistle(false);
        const rx = THREE.MathUtils.clamp(ox, -PITCH_HALF_X + 2, PITCH_HALF_X - 2);
        const rz = THREE.MathUtils.clamp(oz, -PITCH_HALF_Z + 1.5, PITCH_HALF_Z - 1.5);
        if (kind === 'endline') {
          const defendTeam = ox > 0 ? 'away' : 'home';
          const gk = players.find((p) => p.team === defendTeam && p.role === 'GK');
          ball.reset(ox > 0 ? 48 : -48, 0);
          if (gk) {
            gk.x = ox > 0 ? 49.5 : -49.5;
            gk.z = 0;
            ball.state.owner = gk;
          }
        } else {
          ball.reset(rx, rz);
          const takerTeam = ball.state.lastTouchTeam === 'home' ? 'away' : 'home';
          const nearest = players
            .filter((p) => p.team === takerTeam && p.role !== 'GK')
            .sort((a, b) => Math.hypot(a.x - rx, a.z - rz) - Math.hypot(b.x - rx, b.z - rz))[0];
          if (nearest) {
            nearest.x = rx;
            nearest.z = rz;
            ball.state.owner = nearest;
          }
        }
      },
    });
  };

  return {
    matchState,
    players,
    buildTeams,
    startMatch,
    resetPositions,
    update,
  };
}
