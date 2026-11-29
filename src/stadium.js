import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import {
  createPitchTextures,
  createLEDAdTexture,
  createSeatRowTexture,
  createFlareTexture,
} from './textures.js';

export const PITCH_HALF_X = 52.5;
export const PITCH_HALF_Z = 34.0;
export const GOAL_HALF_Z = 3.66;
export const GOAL_HEIGHT = 2.44;
export const GOAL_DEPTH = 2.3;

export function createStadium(scene, renderer, sponsors) {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // Procedural Atmospheric Sky + PMREM IBL Environment Reflections
  const sky = new Sky();
  sky.scale.setScalar(1400);
  scene.add(sky);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  const envSky = new Sky();
  envSky.scale.setScalar(400);
  envScene.add(envSky);
  let envRT = null;

  // Lighting
  const hemi = new THREE.HemisphereLight(0xd8ecff, 0x263d28, 1.15);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe7c2, 3.0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -68;
  sun.shadow.camera.right = 68;
  sun.shadow.camera.top = 68;
  sun.shadow.camera.bottom = -68;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 220;
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  // Stadium Ground & Turf Runway Apron
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 220),
    new THREE.MeshStandardMaterial({ color: 0x132028, roughness: 0.92 })
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.08;
  apron.receiveShadow = true;
  scene.add(apron);

  const track = new THREE.Mesh(
    new THREE.PlaneGeometry(126, 86),
    new THREE.MeshStandardMaterial({ color: 0x163227, roughness: 0.88 })
  );
  track.rotation.x = -Math.PI / 2;
  track.position.y = -0.02;
  track.receiveShadow = true;
  scene.add(track);

  // High-detail PBR Pitch Surface
  let pitchTex = createPitchTextures(maxAniso, 'classic');
  const pitchMat = new THREE.MeshStandardMaterial({
    map: pitchTex.map,
    roughnessMap: pitchTex.roughnessMap,
    normalMap: pitchTex.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.88,
    metalness: 0.04,
    envMapIntensity: 0.9,
  });
  const pitchMesh = new THREE.Mesh(new THREE.PlaneGeometry(111.2, 73.1), pitchMat);
  pitchMesh.rotation.x = -Math.PI / 2;
  pitchMesh.receiveShadow = true;
  scene.add(pitchMesh);

  // 14,000 Instanced 3D Grass Blade Tufts for FC-style close-up turf depth
  const tuftGeo = new THREE.ConeGeometry(0.065, 0.11, 3);
  tuftGeo.translate(0, 0.055, 0);
  const tuftMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.0,
  });
  const tuftCount = 14000;
  const grassTufts = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
  grassTufts.receiveShadow = true;
  scene.add(grassTufts);

  const tuftDummy = new THREE.Object3D();
  const cA = new THREE.Color(0x286f37);
  const cB = new THREE.Color(0x338443);
  const cTint = new THREE.Color();
  for (let i = 0; i < tuftCount; i++) {
    const gx = (Math.random() - 0.5) * 105;
    const gz = (Math.random() - 0.5) * 68;
    const stripe = Math.floor(((gx + 52.5) / 105) * 18);
    tuftDummy.position.set(gx, 0, gz);
    tuftDummy.rotation.set((Math.random() - 0.5) * 0.35, Math.random() * Math.PI, (Math.random() - 0.5) * 0.35);
    tuftDummy.scale.set(0.8 + Math.random() * 0.6, 0.7 + Math.random() * 0.8, 0.8 + Math.random() * 0.6);
    tuftDummy.updateMatrix();
    grassTufts.setMatrixAt(i, tuftDummy.matrix);
    cTint.copy(stripe % 2 === 0 ? cA : cB).offsetHSL(0, 0, (Math.random() - 0.5) * 0.04);
    grassTufts.setColorAt(i, cTint);
  }
  grassTufts.instanceMatrix.needsUpdate = true;
  if (grassTufts.instanceColor) grassTufts.instanceColor.needsUpdate = true;

  // Regulation Goals (metallic anodized aluminum posts + deforming 3D net)
  const goalPostMat = new THREE.MeshStandardMaterial({
    color: 0xf6f8f6,
    metalness: 0.52,
    roughness: 0.18,
    envMapIntensity: 1.2,
  });
  const netMat = new THREE.MeshStandardMaterial({
    color: 0xeaf2ee,
    wireframe: true,
    transparent: true,
    opacity: 0.34,
  });
  const goalNets = [];

  for (const sign of [-1, 1]) {
    const goal = new THREE.Group();
    scene.add(goal);
    const x = sign * PITCH_HALF_X;
    const backX = sign * (PITCH_HALF_X + GOAL_DEPTH);

    const bar = (a, b, r = 0.09) => {
      const A = new THREE.Vector3(...a);
      const B = new THREE.Vector3(...b);
      const d = new THREE.Vector3().subVectors(B, A);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 14), goalPostMat);
      m.position.copy(A).add(B).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      m.castShadow = true;
      goal.add(m);
    };

    bar([x, 0, -GOAL_HALF_Z], [x, GOAL_HEIGHT, -GOAL_HALF_Z]);
    bar([x, 0, GOAL_HALF_Z], [x, GOAL_HEIGHT, GOAL_HALF_Z]);
    bar([x, GOAL_HEIGHT, -GOAL_HALF_Z], [x, GOAL_HEIGHT, GOAL_HALF_Z]);

    for (const z of [-GOAL_HALF_Z, GOAL_HALF_Z]) {
      bar([x, GOAL_HEIGHT, z], [backX, GOAL_HEIGHT - 0.15, z], 0.04);
      bar([backX, 0, z], [backX, GOAL_HEIGHT - 0.15, z], 0.04);
      bar([x, 0, z], [backX, 0, z], 0.04);
    }
    bar([backX, 0, -GOAL_HALF_Z], [backX, 0, GOAL_HALF_Z], 0.04);
    bar([backX, GOAL_HEIGHT - 0.15, -GOAL_HALF_Z], [backX, GOAL_HEIGHT - 0.15, GOAL_HALF_Z], 0.04);

    const netGeo = new THREE.PlaneGeometry(GOAL_HALF_Z * 2, GOAL_HEIGHT - 0.1, 18, 10);
    const netMesh = new THREE.Mesh(netGeo, netMat);
    netMesh.position.set(backX - sign * 0.05, (GOAL_HEIGHT - 0.1) * 0.5, 0);
    netMesh.rotation.y = sign > 0 ? -Math.PI / 2 : Math.PI / 2;
    goal.add(netMesh);

    const sideGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HEIGHT - 0.1, 6, 8);
    for (const zs of [-1, 1]) {
      const sNet = new THREE.Mesh(sideGeo, netMat);
      sNet.position.set((x + backX) * 0.5, (GOAL_HEIGHT - 0.1) * 0.5, zs * GOAL_HALF_Z);
      goal.add(sNet);
    }
    const topNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HALF_Z * 2, 6, 12), netMat);
    topNet.rotation.x = Math.PI / 2;
    topNet.position.set((x + backX) * 0.5, GOAL_HEIGHT - 0.08, 0);
    goal.add(topNet);

    goalNets.push({
      sign,
      mesh: netMesh,
      basePos: Float32Array.from(netGeo.attributes.position.array),
      rippleTime: -10,
      impactZ: 0,
      impactY: 1.2,
    });
  }

  // FC-Style Enclosed Angled Bowl Stadium with Curved Corner Quadrants
  const seatTex = createSeatRowTexture();
  const tierMat = new THREE.MeshStandardMaterial({
    map: seatTex,
    roughness: 0.78,
    metalness: 0.08,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x1d2b36,
    roughness: 0.88,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x0f1a22,
    metalness: 0.65,
    roughness: 0.35,
  });
  const glassRoofMat = new THREE.MeshPhysicalMaterial({
    color: 0x99cbe8,
    transparent: true,
    opacity: 0.28,
    roughness: 0.15,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  const fasciaMat = new THREE.MeshStandardMaterial({
    color: 0x0b1c24,
    emissive: 0x1de9b6,
    emissiveIntensity: 1.25,
    roughness: 0.25,
  });

  const addMesh = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = shadow;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // Sloped long stands
  for (const side of [-1, 1]) {
    // Concrete perimeter wall
    addMesh(new THREE.BoxGeometry(118, 2.2, 1.2), concreteMat, 0, 1.1, side * 39.2);
    // Lower sloped bowl deck
    addMesh(new THREE.BoxGeometry(118, 1.2, 18), tierMat, 0, 5.2, side * 47.5, side * 0.42, 0, 0);
    // Mid fascia LED ring
    addMesh(new THREE.BoxGeometry(122, 1.1, 0.7), fasciaMat, 0, 10.6, side * 54.5);
    // Upper sloped deck
    addMesh(new THREE.BoxGeometry(124, 1.2, 22), tierMat, 0, 17.8, side * 63.5, side * 0.48, 0, 0);
    // Outer wall
    addMesh(new THREE.BoxGeometry(128, 26, 2), concreteMat, 0, 13, side * 74);

    // Cantilevered steel roof + translucent inner skylight overhang
    addMesh(new THREE.BoxGeometry(132, 1.1, 24), roofMat, 0, 29.5, side * 64, side * -0.09, 0, 0);
    addMesh(new THREE.PlaneGeometry(126, 11), glassRoofMat, 0, 28.4, side * 48, -Math.PI / 2 + side * -0.09, 0, 0, false);
    for (let rx = -58; rx <= 58; rx += 11.6) {
      addMesh(new THREE.BoxGeometry(0.55, 1.7, 32), roofMat, rx, 29.2, side * 59, side * -0.09, 0, 0);
    }
  }

  // Sloped goal-end stands
  for (const side of [-1, 1]) {
    addMesh(new THREE.BoxGeometry(1.2, 2.2, 78), concreteMat, side * 59.5, 1.1, 0);
    addMesh(new THREE.BoxGeometry(18, 1.2, 78), tierMat, side * 67.5, 5.2, 0, 0, 0, side * -0.42);
    addMesh(new THREE.BoxGeometry(0.7, 1.1, 82), fasciaMat, side * 74.5, 10.6, 0);
    addMesh(new THREE.BoxGeometry(22, 1.2, 84), tierMat, side * 83.5, 17.8, 0, 0, 0, side * -0.48);
    addMesh(new THREE.BoxGeometry(2, 26, 88), concreteMat, side * 94, 13, 0);

    addMesh(new THREE.BoxGeometry(24, 1.1, 92), roofMat, side * 84, 29.5, 0, 0, 0, side * 0.09);
    addMesh(new THREE.PlaneGeometry(11, 86), glassRoofMat, side * 68, 28.4, 0, -Math.PI / 2, 0, side * 0.09, false);
    for (let rz = -38; rz <= 38; rz += 12.6) {
      addMesh(new THREE.BoxGeometry(32, 1.7, 0.55), roofMat, side * 79, 29.2, rz, 0, 0, side * 0.09);
    }
  }

  // Curved Corner Bowl Connectors (enclosing the 4 stadium corners)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cornerCyl = new THREE.Mesh(
        new THREE.CylinderGeometry(16, 31, 25, 16, 1, true, 0, Math.PI / 2),
        tierMat
      );
      cornerCyl.position.set(sx * 59, 12.5, sz * 39);
      // Orient open arc inward toward pitch
      if (sx > 0 && sz > 0) cornerCyl.rotation.y = Math.PI;
      else if (sx < 0 && sz > 0) cornerCyl.rotation.y = Math.PI * 0.5;
      else if (sx > 0 && sz < 0) cornerCyl.rotation.y = -Math.PI * 0.5;
      cornerCyl.material.side = THREE.DoubleSide;
      scene.add(cornerCyl);
    }
  }

  // Team Dugouts / Substitutes Benches along far touchline (z = -38.3)
  for (const bx of [-12, 12]) {
    addMesh(new THREE.BoxGeometry(9.5, 0.25, 2.4), concreteMat, bx, 0.12, -38.3);
    addMesh(new THREE.BoxGeometry(9.2, 1.9, 0.15), glassRoofMat, bx, 1.1, -39.4, 0, 0, 0, false);
    addMesh(new THREE.BoxGeometry(9.2, 0.12, 1.9), glassRoofMat, bx, 2.1, -38.5, 0.12, 0, 0, false);
    for (let seat = -3.6; seat <= 3.6; seat += 1.2) {
      addMesh(
        new THREE.BoxGeometry(0.55, 0.75, 0.55),
        new THREE.MeshStandardMaterial({ color: bx < 0 ? 0xc92a2a : 0x1d4ed8, roughness: 0.5 }),
        bx + seat,
        0.55,
        -38.7
      );
    }
  }

  // Jumbotron Scoreboards
  const jumboCanvas = document.createElement('canvas');
  jumboCanvas.width = 512;
  jumboCanvas.height = 192;
  const jCtx = jumboCanvas.getContext('2d');
  const jumboTex = new THREE.CanvasTexture(jumboCanvas);
  jumboTex.colorSpace = THREE.SRGBColorSpace;
  const jumboMat = new THREE.MeshBasicMaterial({ map: jumboTex });

  for (const side of [-1, 1]) {
    addMesh(new THREE.BoxGeometry(1.4, 8.2, 22), roofMat, side * 73.8, 25.5, 0);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(20.4, 7.0), jumboMat);
    screen.position.set(side * 72.9, 25.5, 0);
    screen.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    scene.add(screen);
  }

  const updateJumbotron = (homeScore, awayScore, clockText, homeName, awayName) => {
    jCtx.fillStyle = '#07141e';
    jCtx.fillRect(0, 0, 512, 192);
    jCtx.strokeStyle = '#38e89e';
    jCtx.lineWidth = 5;
    jCtx.strokeRect(6, 6, 500, 180);

    jCtx.fillStyle = '#8fa9b8';
    jCtx.font = '700 22px Inter, Arial, sans-serif';
    jCtx.textAlign = 'center';
    jCtx.fillText(`APEX STADIUM · ${clockText}`, 256, 38);

    jCtx.fillStyle = '#ffffff';
    jCtx.font = '900 54px "Barlow Condensed", Arial, sans-serif';
    jCtx.fillText(`${homeName}  ${homeScore} - ${awayScore}  ${awayName}`, 256, 112);

    jCtx.fillStyle = '#38e89e';
    jCtx.font = '600 18px Inter, Arial, sans-serif';
    jCtx.fillText('LIVE MATCH BROADCAST · ULTIMATE LEAGUE', 256, 160);
    jumboTex.needsUpdate = true;
  };
  updateJumbotron(0, 0, '00:00', 'APEX FC', 'TITANS');

  // Animated 2-Part Instanced Spectators (Torso + Head seated along sloped tiers)
  const crowdBodyGeo = new THREE.BoxGeometry(0.42, 0.56, 0.3);
  const crowdHeadGeo = new THREE.SphereGeometry(0.14, 7, 6);
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a077, roughness: 0.7 });
  const crowdColors = [0xe63946, 0x1d3557, 0xf1faee, 0x38e89e, 0xffb703, 0x2b2d42];
  const crowdEntries = [];
  const crowdBodies = crowdColors.map((col) => {
    const im = new THREE.InstancedMesh(
      crowdBodyGeo,
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 }),
      700
    );
    scene.add(im);
    return im;
  });
  const crowdHeads = new THREE.InstancedMesh(crowdHeadGeo, skinMat, 4200);
  scene.add(crowdHeads);

  const counts = new Array(crowdColors.length).fill(0);
  let headTotal = 0;

  const pushSpectator = (x, y, z, rotY) => {
    const cIdx = (crowdEntries.length * 7) % crowdColors.length;
    if (counts[cIdx] >= 700 || headTotal >= 4200) return;
    crowdEntries.push({
      cIdx,
      iIdx: counts[cIdx],
      hIdx: headTotal,
      x,
      y,
      z,
      rotY,
      phase: Math.random() * Math.PI * 2,
    });
    counts[cIdx]++;
    headTotal++;
  };

  for (const side of [-1, 1]) {
    for (let row = 0; row < 10; row++) {
      const isUpper = row >= 5;
      const dist = isUpper ? 56 + (row - 5) * 3.1 : 41.5 + row * 3.1;
      const y = isUpper ? 14.2 + (row - 5) * 1.65 : 2.9 + row * 1.45;
      for (let x = -56; x <= 56; x += 2.2) {
        if (Math.random() > 0.12) pushSpectator(x + (Math.random() - 0.5) * 0.4, y, side * dist, side > 0 ? Math.PI : 0);
      }
    }
    for (let row = 0; row < 8; row++) {
      const isUpper = row >= 4;
      const dist = isUpper ? 76 + (row - 4) * 3.2 : 61.5 + row * 3.1;
      const y = isUpper ? 14.2 + (row - 4) * 1.65 : 2.9 + row * 1.45;
      for (let z = -36; z <= 36; z += 2.2) {
        if (Math.random() > 0.12) pushSpectator(side * dist, y, z + (Math.random() - 0.5) * 0.4, side > 0 ? -Math.PI / 2 : Math.PI / 2);
      }
    }
  }
  crowdBodies.forEach((im, idx) => (im.count = counts[idx]));
  crowdHeads.count = headTotal;

  // Sponsorable Animated LED Perimeter Boards
  const ledAd = createLEDAdTexture(sponsors);
  const ledMat = new THREE.MeshStandardMaterial({
    map: ledAd.texture,
    emissiveMap: ledAd.texture,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 1.05,
    roughness: 0.35,
  });
  for (const side of [-1, 1]) {
    addMesh(new THREE.BoxGeometry(106, 1.05, 0.4), ledMat, 0, 0.55, side * 36.8, 0, 0, 0, false);
  }
  for (const side of [-1, 1]) {
    addMesh(new THREE.BoxGeometry(0.4, 1.05, 68), ledMat, side * 57.5, 0.55, 0, 0, 0, 0, false);
  }

  // Corner Flags
  const flags = [];
  for (const x of [-PITCH_HALF_X, PITCH_HALF_X]) {
    for (const z of [-PITCH_HALF_Z, PITCH_HALF_Z]) {
      addMesh(new THREE.CylinderGeometry(0.038, 0.038, 1.6, 8), goalPostMat, x, 0.8, z);
      const cloth = new THREE.Mesh(
        new THREE.PlaneGeometry(0.55, 0.38, 4, 2),
        new THREE.MeshStandardMaterial({ color: 0x38e89e, side: THREE.DoubleSide })
      );
      cloth.position.set(x + 0.27, 1.42, z);
      scene.add(cloth);
      flags.push(cloth);
    }
  }

  // Floodlights + Volumetric Cones + Optical Lens Flare Sprites
  const floodLights = [];
  const lampMats = [];
  const flareSprites = [];
  const flareTex = createFlareTexture();
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xdff6ff,
    transparent: true,
    opacity: 0.055,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  for (const [x, z] of [[-68, -48], [-68, 48], [68, -48], [68, 48]]) {
    addMesh(
      new THREE.CylinderGeometry(0.32, 0.55, 38, 10),
      new THREE.MeshStandardMaterial({ color: 0x4b5c66, metalness: 0.72, roughness: 0.3 }),
      x,
      19,
      z
    );

    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff3d4,
      emissiveIntensity: 3.0,
    });
    lampMats.push(lampMat);

    const head = new THREE.Mesh(new THREE.BoxGeometry(7.8, 2.4, 0.9), lampMat);
    head.position.set(x, 38.5, z);
    head.lookAt(0, 0, 0);
    scene.add(head);

    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: flareTex,
        color: 0xfff4d8,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sprite.position.set(x, 38.5, z);
    sprite.scale.set(24, 14, 1);
    scene.add(sprite);
    flareSprites.push(sprite);

    const spot = new THREE.SpotLight(0xfff4dc, 120, 175, Math.PI / 4.2, 0.5, 1.25);
    spot.position.set(x, 38, z);
    spot.target.position.set(0, 0, 0);
    scene.add(spot, spot.target);
    floodLights.push(spot);

    const dir = new THREE.Vector3(-x, -38, -z);
    const len = dir.length() * 0.72;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(22, len, 18, 1, true), beamMat);
    cone.position.set(x, 38, z).addScaledVector(dir.normalize(), len * 0.5);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().negate());
    scene.add(cone);
  }

  // Rain Particle System
  const rainCount = 2600;
  const rainPos = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPos[i * 3] = (Math.random() - 0.5) * 140;
    rainPos[i * 3 + 1] = Math.random() * 48;
    rainPos[i * 3 + 2] = (Math.random() - 0.5) * 100;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainPoints = new THREE.Points(
    rainGeo,
    new THREE.PointsMaterial({ color: 0xc2e0f5, size: 0.2, transparent: true, opacity: 0.45 })
  );
  rainPoints.visible = false;
  scene.add(rainPoints);

  let crowdExcitement = 0;
  let currentTheme = 'golden';

  const setAtmosphere = (theme = 'golden') => {
    currentTheme = theme;
    const u = sky.material.uniforms;
    const eu = envSky.material.uniforms;
    let elevation = 18;
    let azimuth = 140;

    if (theme === 'golden') {
      u.turbidity.value = 8; u.rayleigh.value = 2.6; u.mieCoefficient.value = 0.008; u.mieDirectionalG.value = 0.82;
      elevation = 10; azimuth = 145;
      sun.color.setHex(0xffcb85); sun.intensity = 3.2;
      hemi.color.setHex(0xffe1b8); hemi.groundColor.setHex(0x223829); hemi.intensity = 1.1;
      scene.fog = new THREE.FogExp2(0x8a7d72, 0.002);
      floodLights.forEach((l) => (l.intensity = 165));
      lampMats.forEach((m) => (m.emissiveIntensity = 3.2));
      flareSprites.forEach((s) => (s.material.opacity = 0.45));
      beamMat.opacity = 0.045;
      rainPoints.visible = false;
      renderer.toneMappingExposure = 1.06;
      pitchMat.roughness = 0.88;
    } else if (theme === 'night') {
      u.turbidity.value = 2; u.rayleigh.value = 0.25; u.mieCoefficient.value = 0.002; u.mieDirectionalG.value = 0.7;
      elevation = -4; azimuth = 180;
      sun.color.setHex(0xa8c9ff); sun.intensity = 1.5;
      hemi.color.setHex(0x3a5b82); hemi.groundColor.setHex(0x13261b); hemi.intensity = 1.0;
      scene.fog = new THREE.FogExp2(0x091420, 0.003);
      floodLights.forEach((l) => (l.intensity = 330));
      lampMats.forEach((m) => (m.emissiveIntensity = 5.4));
      flareSprites.forEach((s) => (s.material.opacity = 0.85));
      beamMat.opacity = 0.085;
      rainPoints.visible = false;
      renderer.toneMappingExposure = 1.14;
      pitchMat.roughness = 0.82;
    } else if (theme === 'rain') {
      u.turbidity.value = 14; u.rayleigh.value = 0.6; u.mieCoefficient.value = 0.012; u.mieDirectionalG.value = 0.65;
      elevation = 3; azimuth = 160;
      sun.color.setHex(0x9fb8cc); sun.intensity = 1.7;
      hemi.color.setHex(0x526b7d); hemi.groundColor.setHex(0x14261c); hemi.intensity = 1.15;
      scene.fog = new THREE.FogExp2(0x1a2a36, 0.005);
      floodLights.forEach((l) => (l.intensity = 300));
      lampMats.forEach((m) => (m.emissiveIntensity = 4.8));
      flareSprites.forEach((s) => (s.material.opacity = 0.78));
      beamMat.opacity = 0.095;
      rainPoints.visible = true;
      renderer.toneMappingExposure = 1.06;
      pitchMat.roughness = 0.42; // Wet glossy turf!
    } else {
      u.turbidity.value = 4.5; u.rayleigh.value = 1.6; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.78;
      elevation = 42; azimuth = 135;
      sun.color.setHex(0xfff4e0); sun.intensity = 3.0;
      hemi.color.setHex(0xdcf0ff); hemi.groundColor.setHex(0x28472e); hemi.intensity = 1.3;
      scene.fog = new THREE.FogExp2(0x9ab3c2, 0.0016);
      floodLights.forEach((l) => (l.intensity = 70));
      lampMats.forEach((m) => (m.emissiveIntensity = 1.4));
      flareSprites.forEach((s) => (s.material.opacity = 0.12));
      beamMat.opacity = 0.0;
      rainPoints.visible = false;
      renderer.toneMappingExposure = 1.04;
      pitchMat.roughness = 0.92;
    }

    const phi = THREE.MathUtils.degToRad(90 - elevation);
    const theta = THREE.MathUtils.degToRad(azimuth);
    const sunDir = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
    u.sunPosition.value.copy(sunDir);
    sun.position.copy(sunDir).multiplyScalar(110);
    if (sun.position.y < 32) sun.position.y = 48;

    // Sync PMREM IBL Environment Map from Sky
    eu.turbidity.value = u.turbidity.value;
    eu.rayleigh.value = u.rayleigh.value;
    eu.mieCoefficient.value = u.mieCoefficient.value;
    eu.mieDirectionalG.value = u.mieDirectionalG.value;
    eu.sunPosition.value.copy(sunDir);
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(envScene, 0.04);
    scene.environment = envRT.texture;

    const texMode = theme === 'rain' ? 'rain' : theme === 'night' ? 'night' : 'classic';
    const nextTex = createPitchTextures(maxAniso, texMode);
    pitchMat.map.dispose();
    pitchMat.roughnessMap.dispose();
    pitchMat.normalMap.dispose();
    pitchMat.map = nextTex.map;
    pitchMat.roughnessMap = nextTex.roughnessMap;
    pitchMat.normalMap = nextTex.normalMap;
    pitchMat.needsUpdate = true;
  };

  setAtmosphere('golden');

  const triggerGoalNetRipple = (sideSign, impactZ, impactY) => {
    crowdExcitement = 1.0;
    const gn = goalNets.find((g) => g.sign === sideSign);
    if (gn) {
      gn.rippleTime = 0;
      gn.impactZ = impactZ;
      gn.impactY = impactY;
    }
  };

  const dummy = new THREE.Object3D();
  const headDummy = new THREE.Object3D();
  let ledAcc = 0;

  const update = (dt, elapsed) => {
    ledAcc += dt;
    if (ledAcc > 0.04) {
      ledAd.update(elapsed);
      ledAcc = 0;
    }

    crowdExcitement = Math.max(0, crowdExcitement - dt * 0.28);
    const bounceAmp = 0.06 + crowdExcitement * 0.42;
    const bounceSpeed = 2.0 + crowdExcitement * 9.5;
    for (let i = 0; i < crowdEntries.length; i++) {
      const c = crowdEntries[i];
      const dy = Math.abs(Math.sin(elapsed * bounceSpeed + c.phase)) * bounceAmp;
      const sway = Math.sin(elapsed * 2.2 + c.phase) * 0.1;
      dummy.position.set(c.x, c.y + dy, c.z);
      dummy.rotation.set(0, c.rotY + sway, 0);
      dummy.updateMatrix();
      crowdBodies[c.cIdx].setMatrixAt(c.iIdx, dummy.matrix);

      headDummy.position.set(c.x, c.y + 0.42 + dy, c.z);
      headDummy.updateMatrix();
      crowdHeads.setMatrixAt(c.hIdx, headDummy.matrix);
    }
    crowdBodies.forEach((im) => (im.instanceMatrix.needsUpdate = true));
    crowdHeads.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < flags.length; i++) {
      flags[i].rotation.y = Math.sin(elapsed * 5.2 + i) * 0.25;
    }

    for (const gn of goalNets) {
      if (gn.rippleTime >= 0 && gn.rippleTime < 1.6) {
        gn.rippleTime += dt;
        const pos = gn.mesh.geometry.attributes.position;
        const damp = Math.exp(-gn.rippleTime * 2.8);
        for (let i = 0; i < pos.count; i++) {
          const bx = gn.basePos[i * 3];
          const by = gn.basePos[i * 3 + 1];
          const dist = Math.hypot(bx - gn.impactZ * gn.sign, by - (gn.impactY - 1.15));
          const wave = Math.sin(gn.rippleTime * 22 - dist * 2.4) * damp * Math.max(0, 1 - dist / 4.2);
          pos.setZ(i, gn.basePos[i * 3 + 2] - wave * 0.62);
        }
        pos.needsUpdate = true;
      }
    }

    if (rainPoints.visible) {
      const arr = rainGeo.attributes.position.array;
      for (let i = 0; i < rainCount; i++) {
        arr[i * 3 + 1] -= dt * 36;
        arr[i * 3] -= dt * 4.2;
        if (arr[i * 3 + 1] < 0) {
          arr[i * 3 + 1] = 46;
          arr[i * 3] = (Math.random() - 0.5) * 140;
        }
      }
      rainGeo.attributes.position.needsUpdate = true;
    }
  };

  return {
    setAtmosphere,
    triggerGoalNetRipple,
    updateJumbotron,
    update,
    getTheme: () => currentTheme,
  };
}
