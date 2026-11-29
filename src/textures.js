import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

/**
 * Generates high-detail PBR textures (albedo, roughnessMap, tangent-space normalMap)
 * for a 105m x 68m regulation football pitch including technical areas, scuff marks,
 * mowing directional sheen, and crisp chalk markings.
 */
export function createPitchTextures(maxAnisotropy = 8, style = 'classic') {
  const W = 2048;
  const H = 1326;
  const [albedoC, ctx] = makeCanvas(W, H);
  const [roughC, rCtx] = makeCanvas(W, H);
  const [normC, nCtx] = makeCanvas(W, H);

  const palettes = {
    classic: { a: '#276b35', b: '#327f41', apron: '#1f532a' },
    night: { a: '#1e5b2f', b: '#27703b', apron: '#163f22' },
    rain: { a: '#1b502b', b: '#236336', apron: '#143820' },
  };
  const pal = palettes[style] || palettes.classic;

  ctx.fillStyle = pal.apron;
  ctx.fillRect(0, 0, W, H);

  // 18 alternating mowing stripes + subtle directional normal bias
  const stripes = 18;
  const sw = W / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? pal.a : pal.b;
    ctx.fillRect(i * sw, 0, sw + 1, H);

    // Mowed blade tilt creates realistic floodlight contrast
    const rVal = i % 2 === 0 ? (style === 'rain' ? 92 : 184) : (style === 'rain' ? 118 : 226);
    rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
    rCtx.fillRect(i * sw, 0, sw + 1, H);

    // Subtle tangent-space normal tilt per mowing direction
    nCtx.fillStyle = i % 2 === 0 ? 'rgb(118, 128, 255)' : 'rgb(138, 128, 255)';
    nCtx.fillRect(i * sw, 0, sw + 1, H);
  }

  // Cross-cut diamond/checker sheen
  ctx.globalAlpha = 0.055;
  for (let j = 0; j < 12; j++) {
    ctx.fillStyle = j % 2 === 0 ? '#ffffff' : '#000000';
    ctx.fillRect(0, (j * H) / 12, W, H / 12);
  }
  ctx.globalAlpha = 1;

  // High-frequency grass fiber & normal micro-grain
  const nImg = nCtx.getImageData(0, 0, W, H);
  const nd = nImg.data;
  for (let i = 0; i < 65000; i++) {
    const x = (Math.random() * W) | 0;
    const y = (Math.random() * H) | 0;
    const bright = Math.random() > 0.5;
    ctx.fillStyle = bright ? 'rgba(180,235,140,0.045)' : 'rgba(10,30,14,0.055)';
    ctx.fillRect(x, y, 2, 3);

    const idx = (y * W + x) * 4;
    nd[idx] = Math.min(255, Math.max(0, nd[idx] + (Math.random() - 0.5) * 34));
    nd[idx + 1] = Math.min(255, Math.max(0, nd[idx + 1] + (Math.random() - 0.5) * 34));
  }
  nCtx.putImageData(nImg, 0, 0);

  // Rain puddles / wet patches in rain mode
  if (style === 'rain') {
    for (let i = 0; i < 24; i++) {
      const px = Math.random() * W;
      const py = Math.random() * H;
      const pr = 40 + Math.random() * 90;
      const rg = rCtx.createRadialGradient(px, py, 4, px, py, pr);
      rg.addColorStop(0, 'rgba(38,38,38,0.85)');
      rg.addColorStop(1, 'rgba(38,38,38,0)');
      rCtx.fillStyle = rg;
      rCtx.beginPath();
      rCtx.arc(px, py, pr, 0, Math.PI * 2);
      rCtx.fill();
    }
  }

  // Realistic turf wear in goalmouths, penalty spots & center circle
  const addWear = (cx, cy, rx, ry, alpha = 0.2) => {
    const g = ctx.createRadialGradient(cx, cy, rx * 0.1, cx, cy, rx);
    g.addColorStop(0, `rgba(98, 86, 48, ${alpha})`);
    g.addColorStop(1, 'rgba(98, 86, 48, 0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  addWear(W * 0.5, H * 0.5, 92, 92, 0.14);
  addWear(W * 0.048, H * 0.5, 95, 130, 0.28);
  addWear(W * 0.952, H * 0.5, 95, 130, 0.28);

  // Regulation markings (105m x 68m inside 111.2m x 73.1m plane)
  const padX = W * 0.028;
  const padY = H * 0.035;
  const pw = W - padX * 2;
  const ph = H - padY * 2;
  const mx = (m) => padX + (m / 105) * pw;
  const my = (m) => padY + (m / 68) * ph;
  const sx = pw / 105;
  const sy = ph / 68;

  ctx.strokeStyle = 'rgba(246, 249, 243, 0.94)';
  ctx.lineWidth = Math.max(3, sx * 0.13);
  ctx.strokeRect(mx(0), my(0), pw, ph);

  // Halfway line + center circle + spot
  ctx.beginPath();
  ctx.moveTo(mx(52.5), my(0));
  ctx.lineTo(mx(52.5), my(68));
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(mx(52.5), my(34), 9.15 * sx, 9.15 * sy, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(246, 249, 243, 0.96)';
  ctx.beginPath();
  ctx.arc(mx(52.5), my(34), sx * 0.25, 0, Math.PI * 2);
  ctx.fill();

  for (const left of [true, false]) {
    const gx = left ? 0 : 105;
    const dir = left ? 1 : -1;
    ctx.strokeRect(left ? mx(0) : mx(105 - 16.5), my(34 - 20.16), 16.5 * sx, 40.32 * sy);
    ctx.strokeRect(left ? mx(0) : mx(105 - 5.5), my(34 - 9.16), 5.5 * sx, 18.32 * sy);

    const pSpotX = gx + dir * 11;
    ctx.beginPath();
    ctx.arc(mx(pSpotX), my(34), sx * 0.22, 0, Math.PI * 2);
    ctx.fill();

    const angleLim = Math.acos(5.5 / 9.15);
    ctx.beginPath();
    if (left) ctx.ellipse(mx(pSpotX), my(34), 9.15 * sx, 9.15 * sy, 0, -angleLim, angleLim);
    else ctx.ellipse(mx(pSpotX), my(34), 9.15 * sx, 9.15 * sy, 0, Math.PI - angleLim, Math.PI + angleLim);
    ctx.stroke();
  }

  const corners = [
    [0, 0, 0, Math.PI / 2],
    [105, 0, Math.PI / 2, Math.PI],
    [105, 68, Math.PI, Math.PI * 1.5],
    [0, 68, Math.PI * 1.5, Math.PI * 2],
  ];
  for (const [cx, cy, a0, a1] of corners) {
    ctx.beginPath();
    ctx.ellipse(mx(cx), my(cy), 1.0 * sx, 1.0 * sy, 0, a0, a1);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(albedoC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughC);
  roughnessMap.anisotropy = maxAnisotropy;

  const normalMap = new THREE.CanvasTexture(normC);
  normalMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap, normalMap };
}

/**
 * Generates athletic fabric mesh normal map for player jerseys & shorts.
 */
export function createClothNormalMap() {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = 'rgb(128,128,255)';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 2) {
      const n = ((x + y) % 4 === 0) ? 142 : 114;
      ctx.fillStyle = `rgb(${n},${n},255)`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

/**
 * Generates stadium seat-row concrete texture for realistic bowl tiers.
 */
export function createSeatRowTexture() {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#1b2833';
  ctx.fillRect(0, 0, 512, 256);

  // Horizontal concrete steps + individual seats + yellow safety stair aisles
  for (let row = 0; row < 16; row++) {
    const y = row * 16;
    ctx.fillStyle = row % 2 === 0 ? '#243542' : '#1e2d39';
    ctx.fillRect(0, y, 512, 14);
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillRect(0, y + 13, 512, 3);

    // Individual seat backs
    for (let sx = 4; sx < 512; sx += 12) {
      if (sx > 244 && sx < 268) continue; // stair aisle
      ctx.fillStyle = (row + sx) % 7 === 0 ? '#2f5870' : '#264458';
      ctx.fillRect(sx, y + 2, 9, 9);
    }
  }
  // Stairway aisle with subtle yellow step markers
  ctx.fillStyle = '#32414d';
  ctx.fillRect(244, 0, 24, 256);
  ctx.fillStyle = 'rgba(245, 196, 66, 0.55)';
  for (let row = 0; row < 16; row++) {
    ctx.fillRect(246, row * 16 + 11, 20, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Radial optical lens-flare / floodlight halo sprite texture.
 */
export function createFlareTexture() {
  const [c, ctx] = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 2, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,244,214,0.75)');
  g.addColorStop(0.45, 'rgba(200,230,255,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle horizontal anamorphic streak
  const streak = ctx.createLinearGradient(0, 128, 256, 128);
  streak.addColorStop(0, 'rgba(255,255,255,0)');
  streak.addColorStop(0.5, 'rgba(230,245,255,0.45)');
  streak.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = streak;
  ctx.fillRect(0, 122, 256, 12);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates realistic football panel textures (classic, UCL starball, gold VIP, neon).
 */
export function createFootballTexture(skin = 'classic') {
  const [c, ctx] = makeCanvas(512, 256);
  const [bc, bCtx] = makeCanvas(512, 256);

  const themes = {
    classic: { bg: '#f4f5f0', panel: '#181d22', accent: '#36c972', seam: '#b5bbc0' },
    champions: { bg: '#f5f7fa', panel: '#18347a', accent: '#4ea8ff', seam: '#c2cde0' },
    gold: { bg: '#f8e6b0', panel: '#1c1914', accent: '#f5b82e', seam: '#b8943a' },
    neon: { bg: '#101820', panel: '#00f5a0', accent: '#00d9f5', seam: '#083a36' },
  };
  const t = themes[skin] || themes.classic;

  ctx.fillStyle = t.bg;
  ctx.fillRect(0, 0, 512, 256);
  bCtx.fillStyle = '#c8c8c8';
  bCtx.fillRect(0, 0, 512, 256);

  const drawPoly = (cx, cy, r, sides, fill, stroke) => {
    ctx.beginPath();
    bCtx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) { ctx.moveTo(px, py); bCtx.moveTo(px, py); }
      else { ctx.lineTo(px, py); bCtx.lineTo(px, py); }
    }
    ctx.closePath();
    bCtx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = stroke;
    ctx.stroke();

    bCtx.lineWidth = 4;
    bCtx.strokeStyle = '#303030';
    bCtx.stroke();
  };

  for (let row = 0; row < 4; row++) {
    const cols = 6;
    for (let col = 0; col <= cols; col++) {
      const x = (col + (row % 2) * 0.5) * (512 / cols);
      const y = 32 + row * 64;
      const isAccent = (row + col) % 3 === 0;
      drawPoly(x, y, 22, 5, isAccent ? t.accent : t.panel, t.seam);
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bc);
  return { map, bumpMap };
}

/**
 * Generates crisp jersey kit textures with stripes/sash/hoops, collar trim, and squad number.
 */
export function createJerseyTexture({ primary = '#d62828', secondary = '#ffffff', pattern = 'stripes', number = 10 }) {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = secondary;
  if (pattern === 'stripes') {
    for (let x = 0; x < 256; x += 32) ctx.fillRect(x, 0, 14, 256);
  } else if (pattern === 'hoops') {
    for (let y = 0; y < 256; y += 36) ctx.fillRect(0, y, 256, 16);
  } else if (pattern === 'sash') {
    ctx.save();
    ctx.translate(128, 128);
    ctx.rotate(-0.55);
    ctx.fillRect(-200, -24, 400, 48);
    ctx.restore();
  } else if (pattern === 'shoulders') {
    ctx.fillRect(0, 0, 256, 42);
  }

  // Subtle fabric shading gradient
  const shad = ctx.createLinearGradient(0, 0, 0, 256);
  shad.addColorStop(0, 'rgba(255,255,255,0.08)');
  shad.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = shad;
  ctx.fillRect(0, 0, 256, 256);

  // Squad number
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  ctx.fillRect(92, 68, 72, 82);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#091017';
  ctx.lineWidth = 4;
  ctx.font = '900 62px "Barlow Condensed", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText(String(number), 128, 112);
  ctx.fillText(String(number), 128, 112);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates animated LED perimeter ad-board textures from sponsor slots.
 */
export function createLEDAdTexture(sponsors) {
  const [c, ctx] = makeCanvas(2048, 128);
  const draw = (timeSec = 0) => {
    ctx.fillStyle = '#07121b';
    ctx.fillRect(0, 0, 2048, 128);

    const slotW = 512;
    const totalW = sponsors.length * slotW;
    const shift = (timeSec * 65) % totalW;

    for (let rep = -1; rep <= 5; rep++) {
      const slotIdx = (rep + Math.floor(shift / slotW) + sponsors.length * 10) % sponsors.length;
      const s = sponsors[slotIdx];
      const drawX = rep * slotW - (shift % slotW);

      const grad = ctx.createLinearGradient(drawX, 0, drawX + slotW, 128);
      grad.addColorStop(0, s.bgA);
      grad.addColorStop(1, s.bgB);
      ctx.fillStyle = grad;
      ctx.fillRect(drawX + 4, 6, slotW - 8, 116);

      ctx.fillStyle = s.accent;
      ctx.fillRect(drawX + 16, 22, 10, 84);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 40px "Barlow Condensed", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.title, drawX + 42, 50);

      ctx.fillStyle = s.accent;
      ctx.font = '600 20px Inter, Arial, sans-serif';
      ctx.fillText(s.tagline, drawX + 42, 90);
    }
  };

  draw(0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return {
    texture: tex,
    update(t) {
      draw(t);
      tex.needsUpdate = true;
    },
  };
}
