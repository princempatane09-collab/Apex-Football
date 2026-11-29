import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import './style.css';
import { createStadium } from './stadium.js';
import { createBall } from './physics.js';
import { createAudioEngine } from './audio.js';
import { createMatchEngine } from './match.js';
import {
  SPONSOR_SLOTS,
  SHOP_CATALOG,
  IAP_PACKS,
  createMonetizationManager,
} from './monetization.js';

// Scene & Renderer
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.2, 1600);
camera.position.set(0, 36, 56);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
document.querySelector('#app').appendChild(renderer.domElement);

// Post-Processing Pipeline (Bloom on floodlights & LED boards + ACES OutputPass)
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(innerWidth, innerHeight),
  0.38, // strength
  0.35, // radius
  0.92  // threshold: only bright floodlights/LEDs bloom
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// Free Orbit Camera (active in Orbit mode & pre-match showcase)
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.target.set(0, 1.5, 0);
orbit.enableDamping = true;
orbit.dampingFactor = 0.06;
orbit.maxPolarAngle = Math.PI * 0.47;
orbit.minDistance = 24;
orbit.maxDistance = 135;

// Subsystems
const audio = createAudioEngine();
let lastMatchReward = null;
let doubledThisMatch = false;

const monetization = createMonetizationManager(updateWalletUI);
const initProfile = monetization.getSnapshot();

const stadium = createStadium(scene, renderer, SPONSOR_SLOTS);
stadium.setAtmosphere(initProfile.equippedStadium);

const ball = createBall(scene, initProfile.equippedBall);
ball.setWetSurface(initProfile.equippedStadium === 'rain');

const getEquippedKitObj = (id) =>
  SHOP_CATALOG.kits.find((k) => k.id === id) || SHOP_CATALOG.kits[0];

const awayKit = {
  primary: '#1d4ed8',
  secondary: '#e0f2fe',
  pattern: 'shoulders',
  shorts: 0x0f172a,
  gkPrimary: '#f97316',
  gkSecondary: '#ffffff',
  gkShorts: 0x0f172a,
  boots: 0xffffff,
};

const match = createMatchEngine({
  scene,
  ball,
  stadium,
  audio,
  homeKit: getEquippedKitObj(initProfile.equippedKit),
  awayKit,
  onEvent: handleMatchEvent,
});

// Camera Modes
const CAMERA_MODES = ['BROADCAST TV CAM', 'PRO ACTION CAM', 'FREE STADIUM ORBIT'];
let camMode = 0;
const camTarget = new THREE.Vector3();
const camDesired = new THREE.Vector3();

// Toast Helper
let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

// UI Elements
const elIntro = document.getElementById('intro-screen');
const elScoreText = document.getElementById('score-text');
const elClockText = document.getElementById('clock-text');
const elGoalBanner = document.getElementById('goal-banner');
const elGoalScorer = document.getElementById('goal-scorer');
const elStaminaFill = document.getElementById('stamina-fill');
const elPowerFill = document.getElementById('power-fill');
const elActionMeters = document.getElementById('action-meters');
const elShopModal = document.getElementById('shop-modal');
const elShopBody = document.getElementById('shop-body');
const elFtModal = document.getElementById('fulltime-modal');
const elAdModal = document.getElementById('ad-modal');
const elTouchControls = document.getElementById('touch-controls');
const elRadar = document.getElementById('radar');
const radarCtx = elRadar.getContext('2d');

function updateWalletUI(snap = monetization.getSnapshot()) {
  document.getElementById('ui-coins').textContent = snap.coins.toLocaleString();
  document.getElementById('ui-gems').textContent = snap.gems.toLocaleString();
  document.getElementById('club-rank').textContent =
    `${snap.division} · ${snap.xp} XP${snap.vip ? ' · VIP PRO' : ''}`;

  const kit = getEquippedKitObj(snap.equippedKit);
  document.getElementById('home-swatch').style.background = kit.primary;

  const stad = SHOP_CATALOG.stadiums.find((s) => s.id === snap.equippedStadium);
  if (stad) document.getElementById('stadium-label').textContent = stad.name.toUpperCase();

  const dailyBtn = document.getElementById('btn-daily');
  dailyBtn.disabled = !snap.canClaimDaily;
  dailyBtn.textContent = snap.canClaimDaily ? 'CLAIM DAILY BONUS' : `STREAK DAY ${snap.streak} CLAIMED`;
}
updateWalletUI();

function handleMatchEvent(type, data) {
  if (type === 'kickoff') {
    elIntro.classList.add('hidden');
    elActionMeters.classList.add('visible');
    elRadar.classList.add('visible');
    elTouchControls.classList.add('active');
    elFtModal.classList.remove('open');
    elScoreText.textContent = '0 - 0';
    elClockText.textContent = '00:00';
    doubledThisMatch = false;
  } else if (type === 'goal') {
    elScoreText.textContent = `${data.homeScore} - ${data.awayScore}`;
    elGoalScorer.textContent = data.lastScorer;
    elGoalBanner.classList.add('show');
    setTimeout(() => elGoalBanner.classList.remove('show'), 2600);
  } else if (type === 'fulltime') {
    elActionMeters.classList.remove('visible');
    elRadar.classList.remove('visible');
    elTouchControls.classList.remove('active');
    const res = monetization.recordMatchResult({
      homeScore: data.homeScore,
      awayScore: data.awayScore,
      homePasses: data.stats.homePasses,
    });
    lastMatchReward = res;

    const totalPoss = data.stats.homePossessionTime + data.stats.awayPossessionTime || 1;
    const homePossPct = Math.round((data.stats.homePossessionTime / totalPoss) * 100);

    document.getElementById('ft-title').textContent = res.won
      ? 'VICTORY!'
      : res.draw
      ? 'FULL TIME · DRAW'
      : 'FULL TIME · DEFEAT';
    document.getElementById('ft-score').textContent = `${data.homeScore} - ${data.awayScore}`;
    document.getElementById('ft-stats').innerHTML = `
      <div>SHOTS<b>${data.stats.homeShots} - ${data.stats.awayShots}</b></div>
      <div>PASSES<b>${data.stats.homePasses}</b></div>
      <div>POSSESSION<b>${homePossPct}%</b></div>
    `;
    document.getElementById('ft-reward').textContent =
      `+${res.totalCoins} COINS · +${res.earnedGems} GEMS · +${res.earnedXp} XP${res.mult > 1 ? ' (2X VIP!)' : ''}`;
    document.getElementById('btn-double-coins').disabled = false;
    elFtModal.classList.add('open');
  }
}

// Shop & Store Rendering
let activeTab = 'kits';
function openShop(tab = 'kits') {
  activeTab = tab;
  document.querySelectorAll('.tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.tab === tab);
  });
  renderShopTab();
  elShopModal.classList.add('open');
}

function renderShopTab() {
  const snap = monetization.getSnapshot();
  elShopBody.innerHTML = '';

  if (activeTab === 'store') {
    // Rewarded Ad Card
    const adCard = document.createElement('div');
    adCard.className = 'shop-card';
    adCard.innerHTML = `
      <div>
        <div class="preview-bar" style="background:linear-gradient(90deg,#38e89e,#ffd166)"></div>
        <h4>FREE STADIUM SPONSOR BONUS</h4>
        <p>Watch a short rewarded video ad to earn <strong>+250 Coins</strong> instantly.</p>
      </div>
      <button class="card-btn buy" id="store-watch-ad">WATCH AD (+250 COINS)</button>
    `;
    elShopBody.appendChild(adCard);
    adCard.querySelector('#store-watch-ad').onclick = () => triggerRewardedCoins(250);

    for (const pack of IAP_PACKS) {
      const card = document.createElement('div');
      card.className = 'shop-card';
      const ownedVip = pack.grantsVip && snap.vip && pack.sku === 'pro_pass';
      card.innerHTML = `
        <div>
          <div class="preview-bar" style="background:linear-gradient(90deg,#ffd166,#f4a261)"></div>
          <h4>${pack.name} · ${pack.priceUSD}</h4>
          <p>${pack.desc}</p>
        </div>
        <button class="card-btn iap" ${ownedVip ? 'disabled' : ''}>
          ${ownedVip ? 'VIP ACTIVE' : `UNLOCK ${pack.priceUSD}`}
        </button>
      `;
      card.querySelector('button').onclick = () => {
        const out = monetization.purchaseRealMoneyPack(pack.sku);
        if (out.ok) {
          audio.playCoinChime();
          applyEquippedVisuals();
          renderShopTab();
          showToast(
            out.mode === 'stripe_redirect'
              ? 'Opening Stripe Checkout...'
              : `[SANDBOX] Unlocked ${pack.name}!`
          );
        }
      };
      elShopBody.appendChild(card);
    }
    return;
  }

  const list = SHOP_CATALOG[activeTab];
  const ownedKey =
    activeTab === 'kits' ? 'ownedKits' : activeTab === 'balls' ? 'ownedBalls' : 'ownedStadiums';
  const eqKey =
    activeTab === 'kits' ? 'equippedKit' : activeTab === 'balls' ? 'equippedBall' : 'equippedStadium';

  for (const item of list) {
    const owned = snap[ownedKey].includes(item.id);
    const equipped = snap[eqKey] === item.id;
    const card = document.createElement('div');
    card.className = `shop-card${equipped ? ' equipped' : ''}`;

    let barStyle = 'background:linear-gradient(90deg,#2b7339,#38e89e)';
    if (activeTab === 'kits') barStyle = `background:linear-gradient(90deg,${item.primary},${item.secondary})`;
    else if (activeTab === 'balls') barStyle = item.id === 'gold' ? 'background:#f5b82e' : item.id === 'neon' ? 'background:#00f5a0' : 'background:#4ea8ff';
    else if (item.id === 'night') barStyle = 'background:#0d1b2a';
    else if (item.id === 'rain') barStyle = 'background:#334e68';
    else if (item.id === 'golden') barStyle = 'background:linear-gradient(90deg,#ff9e5e,#ffd166)';

    const btnLabel = equipped
      ? 'EQUIPPED'
      : owned
      ? 'EQUIP'
      : item.priceGems > 0
      ? `BUY · ${item.priceCoins} COINS`
      : `BUY · ${item.priceCoins} COINS`;

    card.innerHTML = `
      <div>
        <div class="preview-bar" style="${barStyle}"></div>
        <h4>${item.name}</h4>
        <p>${owned ? 'Owned in Club Locker' : `Unlock for ${item.priceCoins} Coins`}</p>
      </div>
      <div style="display:flex;gap:6px">
        <button class="card-btn ${owned ? '' : 'buy'}" ${equipped ? 'disabled' : ''}>${btnLabel}</button>
        ${!owned && item.priceGems > 0 ? `<button class="card-btn iap" style="width:auto;padding:9px 10px">${item.priceGems}G</button>` : ''}
      </div>
    `;

    const buttons = card.querySelectorAll('button');
    buttons[0].onclick = () => {
      const r = monetization.buyOrEquip(activeTab, item.id, 'coins');
      if (!r.ok) { showToast(r.reason); return; }
      audio.playCoinChime();
      applyEquippedVisuals();
      renderShopTab();
      showToast(`${r.action === 'purchased' ? 'Unlocked' : 'Equipped'} ${item.name}`);
    };
    if (buttons[1]) {
      buttons[1].onclick = () => {
        const r = monetization.buyOrEquip(activeTab, item.id, 'gems');
        if (!r.ok) { showToast(r.reason); return; }
        audio.playCoinChime();
        applyEquippedVisuals();
        renderShopTab();
        showToast(`Unlocked ${item.name} with Gems!`);
      };
    }

    elShopBody.appendChild(card);
  }
}

function applyEquippedVisuals() {
  const snap = monetization.getSnapshot();
  stadium.setAtmosphere(snap.equippedStadium);
  ball.setSkin(snap.equippedBall);
  ball.setWetSurface(snap.equippedStadium === 'rain');
  match.buildTeams(getEquippedKitObj(snap.equippedKit), awayKit);
}

async function triggerRewardedCoins(amount, isDouble = false) {
  elAdModal.classList.add('open');
  const timerEl = document.getElementById('ad-timer');
  const res = await monetization.showRewardedAd((sec) => {
    timerEl.textContent = sec > 0 ? String(sec) : '✓';
  });
  elAdModal.classList.remove('open');
  if (res.ok) {
    monetization.grantCoins(amount);
    audio.playCoinChime();
    showToast(`+${amount} Coins added via ${res.provider}!`);
    if (isDouble) {
      doubledThisMatch = true;
      document.getElementById('btn-double-coins').disabled = true;
      document.getElementById('ft-reward').textContent += ` (+${amount} AD BONUS!)`;
    }
  } else {
    showToast(res.reason || 'Ad could not load');
  }
}

// Button Bindings
document.getElementById('btn-kickoff').onclick = () => match.startMatch();
document.getElementById('btn-play-again').onclick = () => match.startMatch();
document.getElementById('btn-hero-shop').onclick = () => openShop('kits');
document.getElementById('btn-shop').onclick = () => openShop('kits');
document.getElementById('btn-ft-shop').onclick = () => { elFtModal.classList.remove('open'); openShop('kits'); };
document.getElementById('btn-open-store').onclick = () => openShop('store');
document.getElementById('btn-free-coins').onclick = () => triggerRewardedCoins(250);
document.getElementById('btn-close-shop').onclick = () => elShopModal.classList.remove('open');

document.getElementById('btn-daily').onclick = () => {
  const reward = monetization.claimDailyBonus();
  if (reward) {
    audio.playCoinChime();
    showToast(`Day ${reward.streak} Bonus: +${reward.rewardCoins} Coins & +${reward.rewardGems} Gems!`);
  } else {
    showToast('Daily bonus already claimed today!');
  }
};

document.getElementById('btn-double-coins').onclick = () => {
  if (!lastMatchReward || doubledThisMatch) return;
  triggerRewardedCoins(lastMatchReward.totalCoins, true);
};

document.querySelectorAll('.tab').forEach((t) => {
  t.onclick = () => openShop(t.dataset.tab);
});

const cycleCamera = () => {
  camMode = (camMode + 1) % CAMERA_MODES.length;
  document.getElementById('cam-label').textContent = CAMERA_MODES[camMode];
  orbit.enabled = camMode === 2 || match.matchState.phase === 'preview';
  showToast(`Camera: ${CAMERA_MODES[camMode]}`);
};
document.getElementById('btn-cam').onclick = cycleCamera;

document.getElementById('btn-mute').onclick = () => {
  const m = audio.toggleMute();
  document.getElementById('btn-mute').textContent = m ? 'MUTE' : 'SFX';
};

// Keyboard & Touch Input State
const keys = new Set();
let passQueued = false;
let lobQueued = false;
let switchQueued = false;
const touchState = { moveX: 0, moveZ: 0, sprint: false, shoot: false };

window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
    e.preventDefault();
  }
  if (!keys.has(code)) {
    if (code === 'Space' || code === 'KeyJ') passQueued = true;
    if (code === 'KeyL') lobQueued = true;
    if (code === 'KeyQ' || code === 'Tab') switchQueued = true;
    if (code === 'KeyC') cycleCamera();
    if (code === 'KeyM') document.getElementById('btn-mute').click();
  }
  keys.add(code);
});

window.addEventListener('keyup', (e) => keys.delete(e.code));

// Touch D-Pad & Buttons
const dpad = document.getElementById('touch-dpad');
let dpadOrigin = null;
dpad.addEventListener('pointerdown', (e) => {
  dpad.setPointerCapture(e.pointerId);
  const rect = dpad.getBoundingClientRect();
  dpadOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
});
dpad.addEventListener('pointermove', (e) => {
  if (!dpadOrigin) return;
  const dx = e.clientX - dpadOrigin.x;
  const dz = e.clientY - dpadOrigin.y;
  const len = Math.max(1, Math.hypot(dx, dz));
  const clamped = Math.min(1, len / 40);
  touchState.moveX = (dx / len) * clamped;
  touchState.moveZ = (dz / len) * clamped;
});
const resetDpad = () => { dpadOrigin = null; touchState.moveX = 0; touchState.moveZ = 0; };
dpad.addEventListener('pointerup', resetDpad);
dpad.addEventListener('pointercancel', resetDpad);

document.querySelectorAll('.tbtn').forEach((btn) => {
  const act = btn.dataset.act;
  btn.addEventListener('pointerdown', () => {
    if (act === 'pass') passQueued = true;
    if (act === 'lob') lobQueued = true;
    if (act === 'shoot') touchState.shoot = true;
    if (act === 'sprint') touchState.sprint = true;
  });
  btn.addEventListener('pointerup', () => {
    if (act === 'shoot') touchState.shoot = false;
    if (act === 'sprint') touchState.sprint = false;
  });
  btn.addEventListener('pointercancel', () => {
    touchState.shoot = false;
    touchState.sprint = false;
  });
});

function readInput() {
  let mx = touchState.moveX;
  let mz = touchState.moveZ;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) mz -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) mz += 1;

  const input = {
    moveX: mx,
    moveZ: mz,
    sprint: keys.has('ShiftLeft') || keys.has('ShiftRight') || touchState.sprint,
    shootHeld: keys.has('KeyK') || keys.has('Enter') || touchState.shoot,
    passPressed: passQueued,
    lobPressed: lobQueued,
    switchPressed: switchQueued,
  };
  passQueued = false;
  lobQueued = false;
  switchQueued = false;
  return input;
}

// Resize Handler
window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
});

// Main 60fps Loop
const clock = new THREE.Clock();
let uiSyncAcc = 0;

function drawRadar() {
  const w = elRadar.width;
  const h = elRadar.height;
  radarCtx.clearRect(0, 0, w, h);

  // Pitch markings
  radarCtx.strokeStyle = 'rgba(255,255,255,0.28)';
  radarCtx.lineWidth = 1;
  radarCtx.strokeRect(6, 6, w - 12, h - 12);
  radarCtx.beginPath();
  radarCtx.moveTo(w / 2, 6);
  radarCtx.lineTo(w / 2, h - 6);
  radarCtx.stroke();
  radarCtx.beginPath();
  radarCtx.arc(w / 2, h / 2, 15, 0, Math.PI * 2);
  radarCtx.stroke();

  const mapX = (x) => 6 + ((x + 52.5) / 105) * (w - 12);
  const mapZ = (z) => 6 + ((z + 34) / 68) * (h - 12);

  for (const p of match.players) {
    radarCtx.fillStyle = p.team === 'home' ? (p.isControlled ? '#38e89e' : '#ff6b6b') : '#4ea8ff';
    radarCtx.beginPath();
    radarCtx.arc(mapX(p.x), mapZ(p.z), p.isControlled ? 4.2 : 3.0, 0, Math.PI * 2);
    radarCtx.fill();
  }

  radarCtx.fillStyle = '#ffffff';
  radarCtx.beginPath();
  radarCtx.arc(mapX(ball.state.pos.x), mapZ(ball.state.pos.z), 2.8, 0, Math.PI * 2);
  radarCtx.fill();
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const elapsed = clock.elapsedTime;

  const input = readInput();
  match.update(dt, elapsed, input);
  stadium.update(dt, elapsed);

  // Sync HUD clock, radar & action meters
  uiSyncAcc += dt;
  if (uiSyncAcc > 0.08 && match.matchState.phase === 'playing') {
    uiSyncAcc = 0;
    const mins = Math.floor(match.matchState.matchSeconds);
    const secs = Math.floor((match.matchState.matchSeconds - mins) * 60);
    elClockText.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  if (match.matchState.phase === 'playing' || match.matchState.phase === 'goal') {
    drawRadar();
  }
  if (match.matchState.controlled) {
    elStaminaFill.style.width = `${match.matchState.controlled.stamina}%`;
  }
  elPowerFill.style.width = `${match.matchState.shotCharge * 100}%`;

  // FC-Style Telephoto Broadcast Camera + Action + Orbit Modes
  const targetFov = match.matchState.phase !== 'preview' && camMode === 0 ? 33 : 42;
  if (Math.abs(camera.fov - targetFov) > 0.1) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, dt * 6);
    camera.updateProjectionMatrix();
  }

  if (match.matchState.phase === 'preview') {
    orbit.enabled = true;
    const angle = elapsed * 0.14;
    camera.position.x = Math.sin(angle) * 66;
    camera.position.z = Math.cos(angle) * 66;
    camera.position.y = 26 + Math.sin(elapsed * 0.25) * 4;
    orbit.target.set(0, 2, 0);
    orbit.update();
  } else if (camMode === 0) {
    // FC Telephoto Broadcast TV Cam
    orbit.enabled = false;
    const bx = THREE.MathUtils.clamp(ball.state.pos.x * 0.68, -32, 32);
    const bz = THREE.MathUtils.clamp(ball.state.pos.z * 0.5, -14, 14);
    const zoomIn = Math.max(0, (Math.abs(ball.state.pos.x) - 26) / 26) * 5.5;
    camDesired.set(bx, 30 - zoomIn * 0.65, bz + 52 - zoomIn * 1.1);
    camTarget.set(ball.state.pos.x * 0.86, 1.0, ball.state.pos.z * 0.72);
    camera.position.lerp(camDesired, 1 - Math.exp(-dt * 4.5));
    camera.lookAt(camTarget);
  } else if (camMode === 1) {
    // Pro Action Cam
    orbit.enabled = false;
    const focus = match.matchState.controlled || ball.state.pos;
    const fx = focus.x ?? ball.state.pos.x;
    const fz = focus.z ?? ball.state.pos.z;
    camDesired.set(fx - 15, 9.5, fz * 0.85 + 6);
    camTarget.set(THREE.MathUtils.lerp(fx, ball.state.pos.x, 0.55) + 6, 1.2, ball.state.pos.z * 0.85);
    camera.position.lerp(camDesired, 1 - Math.exp(-dt * 5.5));
    camera.lookAt(camTarget);
  } else {
    orbit.enabled = true;
    orbit.update();
  }

  composer.render();
}

animate();
