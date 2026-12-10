import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ProceduralTextureSet } from './textures';

export interface HogwartsAssetsAssembly {
  group: THREE.Group;
  haloPoints: { pos: [number, number, number]; size: number; phase: number }[];
  update: (elapsed: number, nightFactor: number) => void;
}

function normGeo(geo: THREE.BufferGeometry, withColor = false): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (g !== geo) geo.dispose();
  if (!g.attributes.normal) g.computeVertexNormals();
  const count = g.attributes.position.count;
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (withColor && !g.attributes.color) {
    const arr = new Float32Array(count * 3);
    arr.fill(1);
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  }
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv' && (!withColor || attr !== 'color')) {
      g.deleteAttribute(attr);
    }
  }
  return g;
}

function safeMerge(geos: THREE.BufferGeometry[], withColor = false): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  const prepped = geos.map((g) => normGeo(g, withColor));
  const merged = prepped.length === 1 ? prepped[0] : mergeGeometries(prepped, false);
  if (prepped.length > 1) prepped.forEach((g) => g.dispose());
  return merged;
}

function addTableContactShadow(
  parent: THREE.Group,
  textures: ProceduralTextureSet,
  x: number,
  y: number,
  z: number,
  radius: number,
  opacity = 0.44,
) {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity,
    }),
  );
  m.position.set(x, y + 0.005, z);
  m.renderOrder = 1;
  parent.add(m);
}

export function buildHogwartsAssets(
  textures: ProceduralTextureSet,
  brassMat: THREE.MeshStandardMaterial,
  ironMat: THREE.MeshStandardMaterial,
  darkWoodMat: THREE.MeshStandardMaterial,
  clocheGlassMat: THREE.MeshPhysicalMaterial,
  terraMat: THREE.MeshStandardMaterial,
  ivyMat: THREE.MeshStandardMaterial,
): HogwartsAssetsAssembly {
  const group = new THREE.Group();
  group.name = 'HogwartsSignatureAssets';
  const haloPoints: { pos: [number, number, number]; size: number; phase: number }[] = [];

  const brassGeos: THREE.BufferGeometry[] = [];
  const ironGeos: THREE.BufferGeometry[] = [];
  const woodGeos: THREE.BufferGeometry[] = [];
  const crimsonVelvetGeos: THREE.BufferGeometry[] = [];
  const goldGeos: THREE.BufferGeometry[] = [];
  const leafGeos: THREE.BufferGeometry[] = [];

  const weatheredLeatherMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#3b2619'),
    normalMap: textures.blotterNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.88,
    metalness: 0.03,
    envMapIntensity: 0.22,
  });

  const patchLeatherMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#533623'),
    normalMap: textures.blotterNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.9,
    metalness: 0.02,
  });

  const pewterMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2d3136'),
    roughnessMap: textures.metalRoughness,
    normalMap: textures.metalNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.46,
    metalness: 0.82,
    envMapIntensity: 1.35,
  });

  const crimsonVelvetMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#74141b'),
    roughness: 0.9,
    metalness: 0.02,
    sheen: 0.85,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color('#c8454e'),
    envMapIntensity: 0.25,
  });

  const houseGoldMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e6bc5e'),
    roughnessMap: textures.metalRoughness,
    normalMap: textures.metalNormal,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughness: 0.2,
    metalness: 0.94,
    clearcoat: 0.35,
    envMapIntensity: 2.1,
  });

  const mahoganyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#4a1f16'),
    normalMap: textures.tableNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.42,
    metalness: 0.05,
    envMapIntensity: 0.52,
  });

  // ============================================================================
  // 1. THE SORTING HAT — Sculpted Weathered Leather & Stitched Creases (-12.6, 0, 3.35)
  // ============================================================================
  const hatX = -12.6;
  const hatZ = 3.35;
  const hatYaw = 0.58;
  addTableContactShadow(group, textures, hatX, 0, hatZ, 0.52, 0.48);

  // Undulating wide floppy brim
  const brimGeo = new THREE.RingGeometry(0.19, 0.44, 32, 4);
  brimGeo.rotateX(-Math.PI / 2);
  const brimPos = brimGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < brimPos.count; i++) {
    const bx = brimPos.getX(i);
    const bz = brimPos.getZ(i);
    const rad = Math.hypot(bx, bz);
    const ang = Math.atan2(bz, bx);
    const edgeT = THREE.MathUtils.clamp((rad - 0.19) / 0.25, 0, 1);
    const wave =
      Math.sin(ang * 2.0 + 0.6) * 0.028 * edgeT +
      Math.cos(ang * 3.0 - 0.4) * 0.016 * edgeT +
      (bz > 0 ? -0.014 : 0.024) * edgeT;
    brimPos.setY(i, 0.022 + wave);
  }
  brimGeo.computeVertexNormals();

  // Crumpled conical crown with expressive brow & mouth creases + bent tip
  const crownGeo = new THREE.ConeGeometry(0.22, 0.62, 24, 14, false);
  crownGeo.translate(0, 0.31, 0);
  const cPos = crownGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cPos.count; i++) {
    let x = cPos.getX(i);
    const y = cPos.getY(i);
    let z = cPos.getZ(i);
    const t = THREE.MathUtils.clamp(y / 0.62, 0, 1);
    // Natural forward-right droop at peak
    x += Math.pow(t, 1.8) * 0.11;
    z += Math.pow(t, 2.1) * 0.05;
    // Expressive horizontal mouth & brow folds on front (+Z face)
    if (z > 0.03) {
      const mouthFold = Math.exp(-Math.pow((y - 0.14) / 0.032, 2)) * -0.034;
      const browFold = Math.exp(-Math.pow((y - 0.24) / 0.035, 2)) * 0.028;
      z += mouthFold + browFold;
    }
    // Organic crumpled leather pleats around height
    const ang = Math.atan2(z, x);
    const pleat = Math.sin(ang * 5.0 + t * 4.5) * 0.015 * (1 - t * 0.5);
    x += Math.cos(ang) * pleat;
    z += Math.sin(ang) * pleat;
    cPos.setXYZ(i, x, y + 0.02, z);
  }
  crownGeo.computeVertexNormals();

  const hatGroup = new THREE.Group();
  hatGroup.position.set(hatX, 0, hatZ);
  hatGroup.rotation.y = hatYaw;

  const hatBrimMesh = new THREE.Mesh(brimGeo, weatheredLeatherMat);
  hatBrimMesh.castShadow = true;
  hatBrimMesh.receiveShadow = true;
  // Double-sided brim edge
  weatheredLeatherMat.side = THREE.DoubleSide;
  const hatCrownMesh = new THREE.Mesh(crownGeo, weatheredLeatherMat);
  hatCrownMesh.castShadow = true;
  hatCrownMesh.receiveShadow = true;
  hatGroup.add(hatBrimMesh, hatCrownMesh);

  // Braided cord hatband + leather patches
  const hatBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.215, 0.014, 7, 24),
    patchLeatherMat,
  );
  hatBand.rotation.x = Math.PI / 2;
  hatBand.position.y = 0.045;
  hatGroup.add(hatBand);

  const hatPatch = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.075, 0.012), patchLeatherMat);
  hatPatch.position.set(-0.11, 0.24, 0.095);
  hatPatch.rotation.set(0.25, -0.78, 0.22);
  hatGroup.add(hatPatch);
  group.add(hatGroup);

  // ============================================================================
  // 2. PEWTER POTION CAULDRON OVER BRASS SPIRIT BURNER (-12.8, 0, 0.45)
  // ============================================================================
  const caulX = -12.8;
  const caulZ = 0.45;
  addTableContactShadow(group, textures, caulX, 0, caulZ, 0.38, 0.48);

  // Circular brass trivet plate + spirit burner bowl + ember core
  const trivetPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.22, 0.018),
    new THREE.Vector2(0.09, 0.022),
    new THREE.Vector2(0.075, 0.055),
    new THREE.Vector2(0.0, 0.055),
  ];
  const trivet = new THREE.LatheGeometry(trivetPts, 20);
  trivet.translate(caulX, 0, caulZ);
  brassGeos.push(trivet);

  const emberMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ff7a22'),
    emissive: new THREE.Color('#ff5a0e'),
    emissiveIntensity: 1.85,
    roughness: 0.4,
  });
  const emberBed = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 8), emberMat);
  emberBed.scale.set(1, 0.42, 1);
  emberBed.position.set(caulX, 0.056, caulZ);
  group.add(emberBed);
  haloPoints.push({ pos: [caulX, 0.075, caulZ], size: 1.05, phase: 1.9 });

  // Forged Pewter Cauldron body (LatheGeometry from y=0.095..0.44)
  const caulPts = [
    new THREE.Vector2(0.0, 0.092),
    new THREE.Vector2(0.11, 0.098),
    new THREE.Vector2(0.215, 0.16),
    new THREE.Vector2(0.238, 0.255),
    new THREE.Vector2(0.215, 0.345),
    new THREE.Vector2(0.185, 0.385),
    new THREE.Vector2(0.212, 0.425),
    new THREE.Vector2(0.228, 0.438),
    new THREE.Vector2(0.196, 0.442),
    new THREE.Vector2(0.174, 0.385),
    new THREE.Vector2(0.195, 0.255),
    new THREE.Vector2(0.0, 0.135),
  ];
  const caulGeo = new THREE.LatheGeometry(caulPts, 24);
  caulGeo.translate(caulX, 0, caulZ);
  const caulMesh = new THREE.Mesh(caulGeo, pewterMat);
  caulMesh.castShadow = true;
  caulMesh.receiveShadow = true;
  group.add(caulMesh);

  // 3 forged claw legs + 2 forged side ring handles
  for (let l = 0; l < 3; l++) {
    const la = (l / 3) * Math.PI * 2 + 0.35;
    const legCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(caulX + Math.cos(la) * 0.16, 0.145, caulZ + Math.sin(la) * 0.16),
      new THREE.Vector3(caulX + Math.cos(la) * 0.205, 0.075, caulZ + Math.sin(la) * 0.205),
      new THREE.Vector3(caulX + Math.cos(la) * 0.195, 0.015, caulZ + Math.sin(la) * 0.195),
    ]);
    ironGeos.push(new THREE.TubeGeometry(legCurve, 8, 0.016, 6, false));
  }
  [-1, 1].forEach((side) => {
    const ring = new THREE.TorusGeometry(0.046, 0.011, 7, 14);
    ring.rotateY(Math.PI / 2);
    ring.rotateX(0.32 * side);
    ring.translate(caulX + side * 0.232, 0.315, caulZ);
    ironGeos.push(ring);
  });

  // Simmering glowing emerald-gold Felix potion inside cauldron + animated bubbles + brass ladle
  const potionMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#27b879'),
    emissive: new THREE.Color('#199860'),
    emissiveIntensity: 0.95,
    roughness: 0.08,
    clearcoat: 1.0,
    envMapIntensity: 1.5,
  });
  const potionDisc = new THREE.Mesh(new THREE.CircleGeometry(0.184, 22), potionMat);
  potionDisc.rotation.x = -Math.PI / 2;
  potionDisc.position.set(caulX, 0.365, caulZ);
  group.add(potionDisc);

  const potionBubbles: { mesh: THREE.Mesh; baseX: number; baseZ: number; phase: number; speed: number }[] = [];
  const bubbleGeo = new THREE.SphereGeometry(0.015, 8, 6);
  for (let b = 0; b < 6; b++) {
    const ba = (b / 6) * Math.PI * 2 + 0.4;
    const br = 0.04 + (b % 3) * 0.042;
    const bm = new THREE.Mesh(bubbleGeo, potionMat);
    const bx = caulX + Math.cos(ba) * br;
    const bz = caulZ + Math.sin(ba) * br;
    bm.position.set(bx, 0.37, bz);
    bm.userData.dynamicAnim = true;
    group.add(bm);
    potionBubbles.push({ mesh: bm, baseX: bx, baseZ: bz, phase: b * 1.15, speed: 0.55 + (b % 3) * 0.2 });
  }

  const ladleStem = new THREE.CylinderGeometry(0.008, 0.01, 0.38, 8);
  ladleStem.rotateZ(-0.58);
  ladleStem.rotateY(0.45);
  ladleStem.translate(caulX + 0.12, 0.45, caulZ - 0.06);
  brassGeos.push(ladleStem);

  // ============================================================================
  // 3. CARVED ELDER-STYLE WAND IN VELVET CASE + OPTICAL REMEMBRALL (-3.2, 0, 9.05)
  // ============================================================================
  const wcX = -3.2;
  const wcZ = 9.05;
  const wcRot = 0.18;
  addTableContactShadow(group, textures, wcX, 0, wcZ, 0.56, 0.42);

  const wandCaseGroup = new THREE.Group();
  wandCaseGroup.position.set(wcX, 0, wcZ);
  wandCaseGroup.rotation.y = wcRot;

  const caseBase = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.056, 0.24), mahoganyMat);
  caseBase.position.y = 0.028;
  caseBase.castShadow = true;
  caseBase.receiveShadow = true;
  wandCaseGroup.add(caseBase);

  const velvetInsert = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.014, 0.185), crimsonVelvetMat);
  velvetInsert.position.y = 0.054;
  wandCaseGroup.add(velvetInsert);

  // Hinged open mahogany lid tilted backward
  const caseLid = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.024, 0.24), mahoganyMat);
  caseLid.position.set(0, 0.155, -0.17);
  caseLid.rotation.x = -1.25;
  caseLid.castShadow = true;
  wandCaseGroup.add(caseLid);

  // Lathe-sculpted beaded Elder-style wand resting inside
  const wandPts: THREE.Vector2[] = [new THREE.Vector2(0.0, -0.4)];
  for (let s = 0; s <= 40; s++) {
    const t = s / 40;
    const x = -0.4 + t * 0.8;
    const baseR = THREE.MathUtils.lerp(0.018, 0.0045, Math.pow(t, 0.85));
    // Six sculpted Elder-style spherical nodes along the grip & shaft
    let nodeBump = 0;
    if (t < 0.65) {
      nodeBump = Math.pow(Math.max(0, Math.sin(t * Math.PI * 8.5)), 4) * 0.0075;
    }
    wandPts.push(new THREE.Vector2(baseR + nodeBump, x));
  }
  wandPts.push(new THREE.Vector2(0.0, 0.405));
  const wandGeo = new THREE.LatheGeometry(wandPts, 14);
  wandGeo.rotateZ(-Math.PI / 2);
  const wandMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#9c8264'),
    roughness: 0.48,
    metalness: 0.06,
    envMapIntensity: 0.4,
  });
  const wandMesh = new THREE.Mesh(wandGeo, wandMat);
  wandMesh.position.set(0, 0.072, 0.01);
  wandMesh.rotation.y = 0.03;
  wandMesh.castShadow = true;
  wandCaseGroup.add(wandMesh);

  // Faint Lumos amber crystal spark at wand tip
  const lumosMat = new THREE.MeshStandardMaterial({
    color: '#fff6d0',
    emissive: '#ffd278',
    emissiveIntensity: 1.5,
    roughness: 0.1,
  });
  const wandTipSpark = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), lumosMat);
  wandTipSpark.position.set(0.402, 0.072, -0.002);
  wandCaseGroup.add(wandTipSpark);
  group.add(wandCaseGroup);

  const cosWc = Math.cos(wcRot);
  const sinWc = Math.sin(wcRot);
  haloPoints.push({
    pos: [wcX + 0.402 * cosWc, 0.075, wcZ - 0.402 * sinWc],
    size: 0.78,
    phase: 3.3,
  });

  // Glowing Crystal Remembrall beside Wand Box (-2.25, 0, 8.9)
  const remX = -2.25;
  const remZ = 8.9;
  addTableContactShadow(group, textures, remX, 0, remZ, 0.16, 0.4);
  const remBasePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.068, 0.0),
    new THREE.Vector2(0.058, 0.018),
    new THREE.Vector2(0.035, 0.032),
    new THREE.Vector2(0.064, 0.048),
    new THREE.Vector2(0.0, 0.045),
  ];
  const remBase = new THREE.LatheGeometry(remBasePts, 16);
  remBase.translate(remX, 0, remZ);
  goldGeos.push(remBase);

  const remRing = new THREE.TorusGeometry(0.088, 0.0065, 8, 24);
  remRing.rotateX(Math.PI / 2);
  remRing.translate(remX, 0.125, remZ);
  goldGeos.push(remRing);

  const remSmokeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d82a34'),
    emissive: new THREE.Color('#c81c28'),
    emissiveIntensity: 1.15,
    roughness: 0.35,
    transparent: true,
    opacity: 0.88,
  });
  const remSmoke = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), remSmokeMat);
  remSmoke.position.set(remX, 0.125, remZ);
  remSmoke.userData.dynamicAnim = true;
  group.add(remSmoke);

  const remGlass = new THREE.Mesh(new THREE.SphereGeometry(0.085, 18, 14), clocheGlassMat);
  remGlass.position.set(remX, 0.125, remZ);
  remGlass.renderOrder = 8;
  group.add(remGlass);

  // ============================================================================
  // 4. CHOCOLATE FROG PENTAGON BOX + WIZARD CARD + BERTIE BOTT'S BEANS (-5.6, 0, 8.95)
  // ============================================================================
  const cfX = -5.6;
  const cfZ = 8.95;
  addTableContactShadow(group, textures, cfX, 0, cfZ, 0.24, 0.42);
  const frogBoxMat = new THREE.MeshStandardMaterial({
    map: textures.chocolateFrogAlbedo,
    roughness: 0.38,
    metalness: 0.22,
    envMapIntensity: 0.75,
  });
  const cfBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.185, 0.052, 5), frogBoxMat);
  cfBase.position.set(cfX, 0.026, cfZ);
  cfBase.rotation.y = 0.35;
  cfBase.castShadow = true;
  group.add(cfBase);

  const cfTrim = new THREE.CylinderGeometry(0.184, 0.184, 0.012, 5);
  cfTrim.rotateY(0.35);
  cfTrim.translate(cfX, 0.052, cfZ);
  goldGeos.push(cfTrim);

  // Lid offset slightly ajar on one side
  const cfLid = new THREE.Mesh(new THREE.CylinderGeometry(0.188, 0.188, 0.024, 5), frogBoxMat);
  cfLid.position.set(cfX - 0.14, 0.052, cfZ - 0.09);
  cfLid.rotation.set(0.28, 0.65, -0.35);
  cfLid.castShadow = true;
  group.add(cfLid);

  // Glossy dark-chocolate frog peeking out atop the box
  const chocMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#2c160d'),
    roughness: 0.22,
    clearcoat: 0.8,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.9,
  });
  const frogGroup = new THREE.Group();
  frogGroup.position.set(cfX + 0.02, 0.072, cfZ + 0.02);
  frogGroup.rotation.y = -0.3;
  const frogBody = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), chocMat);
  frogBody.scale.set(1.0, 0.68, 1.32);
  const frogHead = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), chocMat);
  frogHead.position.set(0, 0.022, 0.044);
  frogGroup.add(frogBody, frogHead);
  [-0.036, 0.036].forEach((hx) => {
    const leg = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), chocMat);
    leg.scale.set(0.7, 0.8, 1.4);
    leg.position.set(hx, -0.006, -0.022);
    frogGroup.add(leg);
  });
  group.add(frogGroup);

  // Collectible Gold-Trimmed Wizard Card propped beside box
  const wizCard = new THREE.CylinderGeometry(0.088, 0.088, 0.006, 5);
  wizCard.rotateY(0.18);
  wizCard.translate(cfX + 0.24, 0.004, cfZ + 0.12);
  goldGeos.push(wizCard);

  // Bertie Bott's Striped Carton + Spilled Colorful Beans (-5.05, 0, 9.15)
  const bbX = -5.05;
  const bbZ = 9.15;
  addTableContactShadow(group, textures, bbX, 0, bbZ, 0.18, 0.38);
  const bbMat = new THREE.MeshStandardMaterial({
    map: textures.bertieBeansAlbedo,
    roughness: 0.56,
    metalness: 0.05,
  });
  const bbBox = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.12), bbMat);
  bbBox.position.set(bbX, 0.11, bbZ);
  bbBox.rotation.y = -0.4;
  bbBox.castShadow = true;
  group.add(bbBox);
  const bbRoof = new THREE.Mesh(new THREE.ConeGeometry(0.086, 0.075, 4), bbMat);
  bbRoof.position.set(bbX, 0.255, bbZ);
  bbRoof.rotation.y = Math.PI / 4 - 0.4;
  group.add(bbRoof);

  const beanPalette = ['#c9222a', '#2ea658', '#ebbf34', '#7a3ec9', '#2b7bd6', '#e86a28'];
  beanPalette.forEach((col, bIdx) => {
    const bean = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.009, 0.012, 4, 6),
      new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.16, clearcoat: 0.9 }),
    );
    const a = bIdx * 1.05;
    bean.position.set(bbX + 0.11 + Math.cos(a) * 0.045, 0.009, bbZ + 0.08 + Math.sin(a) * 0.045);
    bean.rotation.set(Math.PI / 2, a, 0.4);
    group.add(bean);
  });

  // ============================================================================
  // 5. BRASS ASTROLOGICAL TELESCOPE / SPYGLASS ON MAHOGANY TRIPOD (-12.4, 0, -5.2)
  // ============================================================================
  const telX = -12.4;
  const telZ = -5.2;
  addTableContactShadow(group, textures, telX, 0, telZ, 0.36, 0.42);
  for (let l = 0; l < 3; l++) {
    const la = (l / 3) * Math.PI * 2 + 0.4;
    const footX = telX + Math.cos(la) * 0.24;
    const footZ = telZ + Math.sin(la) * 0.24;
    const legCurve = new THREE.LineCurve3(
      new THREE.Vector3(footX, 0.01, footZ),
      new THREE.Vector3(telX, 0.48, telZ),
    );
    woodGeos.push(new THREE.TubeGeometry(legCurve, 1, 0.016, 7, false));
    const footCap = new THREE.CylinderGeometry(0.018, 0.012, 0.04, 8);
    footCap.translate(footX, 0.02, footZ);
    brassGeos.push(footCap);
  }
  const telCollar = new THREE.CylinderGeometry(0.048, 0.056, 0.065, 14);
  telCollar.translate(telX, 0.48, telZ);
  brassGeos.push(telCollar);

  // Multi-stepped lathe spyglass barrel aimed upward toward conservatory cupola
  const telAimGroup = new THREE.Group();
  telAimGroup.position.set(telX, 0.52, telZ);
  telAimGroup.rotation.y = 0.72;
  const telPitchGroup = new THREE.Group();
  telPitchGroup.rotation.x = 0.94; // Tilts +Y barrel ~36 deg above horizontal toward cupola

  const spyPts = [
    new THREE.Vector2(0.0, -0.34),
    new THREE.Vector2(0.02, -0.34),
    new THREE.Vector2(0.026, -0.24),
    new THREE.Vector2(0.036, -0.22),
    new THREE.Vector2(0.038, -0.02),
    new THREE.Vector2(0.052, 0.0),
    new THREE.Vector2(0.054, 0.28),
    new THREE.Vector2(0.066, 0.34),
    new THREE.Vector2(0.068, 0.44),
    new THREE.Vector2(0.056, 0.44),
    new THREE.Vector2(0.054, 0.38),
  ];
  const spyBarrel = new THREE.Mesh(new THREE.LatheGeometry(spyPts, 20), houseGoldMat);
  spyBarrel.castShadow = true;
  telPitchGroup.add(spyBarrel);

  const telLensMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#28598a'),
    roughness: 0.04,
    metalness: 0.1,
    clearcoat: 1.0,
    ior: 1.55,
    envMapIntensity: 2.2,
  });
  const telLens = new THREE.Mesh(new THREE.CircleGeometry(0.055, 18), telLensMat);
  telLens.rotation.x = -Math.PI / 2;
  telLens.position.set(0, 0.415, 0);
  telPitchGroup.add(telLens);

  telAimGroup.add(telPitchGroup);
  group.add(telAimGroup);

  // ============================================================================
  // 6. MARAUDER'S TRI-FOLD PARCHMENT MAP + BRASS POCKET COMPASS (3.2, 0, 9.05)
  // ============================================================================
  const mpX = 3.2;
  const mpZ = 9.05;
  const mpRot = -0.16;
  const mapMat = new THREE.MeshStandardMaterial({
    map: textures.marauderMapAlbedo,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.16,
  });
  // Tri-fold open accordion geometry with raised wing panels
  const mapGeo = new THREE.PlaneGeometry(0.96, 0.62, 18, 2);
  mapGeo.rotateX(-Math.PI / 2);
  const mPos = mapGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < mPos.count; i++) {
    const mx = mPos.getX(i);
    let lift = 0.01;
    if (mx < -0.16) lift += (-0.16 - mx) * 0.055;
    else if (mx > 0.16) lift += (mx - 0.16) * 0.055;
    mPos.setY(i, lift);
  }
  mapGeo.computeVertexNormals();
  mapGeo.rotateY(mpRot);
  mapGeo.translate(mpX, 0, mpZ);
  const mapMesh = new THREE.Mesh(mapGeo, mapMat);
  mapMesh.receiveShadow = true;
  group.add(mapMesh);

  // Open Brass Pocket Compass beside map (3.95, 0, 8.92)
  const cmpX = 3.95;
  const cmpZ = 8.92;
  addTableContactShadow(group, textures, cmpX, 0, cmpZ, 0.12, 0.36);
  const cmpBody = new THREE.CylinderGeometry(0.068, 0.068, 0.024, 18);
  cmpBody.translate(cmpX, 0.012, cmpZ);
  goldGeos.push(cmpBody);
  const cmpBezel = new THREE.TorusGeometry(0.064, 0.008, 7, 18);
  cmpBezel.rotateX(Math.PI / 2);
  cmpBezel.translate(cmpX, 0.026, cmpZ);
  goldGeos.push(cmpBezel);
  const cmpLid = new THREE.CylinderGeometry(0.066, 0.066, 0.008, 18);
  cmpLid.rotateZ(1.18);
  cmpLid.translate(cmpX - 0.085, 0.072, cmpZ);
  goldGeos.push(cmpLid);

  const cmpFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.056, 18),
    new THREE.MeshStandardMaterial({ color: '#efe3c4', roughness: 0.72 }),
  );
  cmpFace.rotation.x = -Math.PI / 2;
  cmpFace.position.set(cmpX, 0.025, cmpZ);
  group.add(cmpFace);

  const cmpNeedle = new THREE.Mesh(
    new THREE.ConeGeometry(0.009, 0.068, 4),
    new THREE.MeshStandardMaterial({ color: '#9c1b22', metalness: 0.45, roughness: 0.32 }),
  );
  cmpNeedle.rotation.x = Math.PI / 2;
  cmpNeedle.rotation.z = 0.65;
  cmpNeedle.position.set(cmpX, 0.029, cmpZ);
  group.add(cmpNeedle);

  // ============================================================================
  // 7. GOLDEN HOGWARTS HOUSE CUP CHALICE TROPHY (12.4, 0, 3.65)
  // ============================================================================
  const cupX = 12.4;
  const cupZ = 3.65;
  addTableContactShadow(group, textures, cupX, 0, cupZ, 0.3, 0.45);
  const cupPlinth = new THREE.CylinderGeometry(0.18, 0.21, 0.085, 8);
  cupPlinth.rotateY(Math.PI / 8);
  cupPlinth.translate(cupX, 0.0425, cupZ);
  woodGeos.push(cupPlinth);

  const cupPlate = new THREE.BoxGeometry(0.11, 0.042, 0.016);
  cupPlate.rotateY(-0.45);
  cupPlate.translate(cupX - 0.082, 0.042, cupZ + 0.165);
  goldGeos.push(cupPlate);

  const chalicePts = [
    new THREE.Vector2(0.0, 0.085),
    new THREE.Vector2(0.135, 0.085),
    new THREE.Vector2(0.11, 0.115),
    new THREE.Vector2(0.042, 0.16),
    new THREE.Vector2(0.058, 0.215),
    new THREE.Vector2(0.036, 0.265),
    new THREE.Vector2(0.145, 0.345),
    new THREE.Vector2(0.195, 0.56),
    new THREE.Vector2(0.215, 0.61),
    new THREE.Vector2(0.185, 0.615),
    new THREE.Vector2(0.165, 0.54),
    new THREE.Vector2(0.0, 0.33),
  ];
  const cupBody = new THREE.LatheGeometry(chalicePts, 24);
  cupBody.translate(cupX, 0, cupZ);
  goldGeos.push(cupBody);

  // Dual swept S-curved chalice handles + 4 emerald cabochon jewel studs
  [-1, 1].forEach((side) => {
    const hCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cupX + side * 0.19, 0.54, cupZ),
      new THREE.Vector3(cupX + side * 0.295, 0.52, cupZ),
      new THREE.Vector3(cupX + side * 0.27, 0.36, cupZ),
      new THREE.Vector3(cupX + side * 0.115, 0.32, cupZ),
    ]);
    goldGeos.push(new THREE.TubeGeometry(hCurve, 14, 0.014, 7, false));
  });

  const gemMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#1f9c64'),
    emissive: new THREE.Color('#0c4f31'),
    emissiveIntensity: 0.45,
    roughness: 0.08,
    clearcoat: 1.0,
  });
  for (let g = 0; g < 4; g++) {
    const ga = (g / 4) * Math.PI * 2 + 0.4;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), gemMat);
    gem.position.set(cupX + Math.cos(ga) * 0.162, 0.41, cupZ + Math.sin(ga) * 0.162);
    group.add(gem);
  }

  // ============================================================================
  // 8. POTTED SCREAMING MANDRAKE ROOT + CRIMSON HERBOLOGY EARMUFFS (12.6, 0, 1.45)
  // ============================================================================
  const mdX = 12.6;
  const mdZ = 1.45;
  addTableContactShadow(group, textures, mdX, 0, mdZ, 0.34, 0.45);
  const mdPotPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.16, 0.0),
    new THREE.Vector2(0.225, 0.26),
    new THREE.Vector2(0.245, 0.28),
    new THREE.Vector2(0.245, 0.335),
    new THREE.Vector2(0.215, 0.335),
    new THREE.Vector2(0.205, 0.28),
    new THREE.Vector2(0.0, 0.28),
  ];
  const mdPot = new THREE.LatheGeometry(mdPotPts, 18);
  mdPot.translate(mdX, 0, mdZ);
  const mdPotMesh = new THREE.Mesh(mdPot, terraMat);
  mdPotMesh.castShadow = true;
  group.add(mdPotMesh);

  const mdSoil = new THREE.Mesh(
    new THREE.CylinderGeometry(0.205, 0.205, 0.03, 16),
    new THREE.MeshStandardMaterial({
      map: textures.soilAlbedo,
      normalMap: textures.soilNormal,
      roughness: 0.94,
    }),
  );
  mdSoil.position.set(mdX, 0.285, mdZ);
  group.add(mdSoil);

  const rootMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#7c5b3e'),
    normalMap: textures.woodNormal,
    roughness: 0.88,
  });
  const mdHead = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), rootMat);
  mdHead.scale.set(1.05, 1.15, 0.95);
  mdHead.position.set(mdX, 0.37, mdZ);
  mdHead.castShadow = true;
  group.add(mdHead);

  // Knobby root cheeks, recessed eyes & open screaming O-mouth facing the front-left camera
  const mdFaceDarkMat = new THREE.MeshStandardMaterial({ color: '#1b120c', roughness: 0.92 });
  [-0.028, 0.028].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 5), mdFaceDarkMat);
    eye.position.set(mdX - 0.055 + ex * 0.45, 0.39, mdZ + 0.062 - ex * 0.55);
    group.add(eye);
  });
  const mdMouth = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.007, 6, 10), rootMat);
  mdMouth.position.set(mdX - 0.058, 0.348, mdZ + 0.064);
  mdMouth.rotation.y = -0.7;
  group.add(mdMouth);

  // Lush leafy frond tuft sprouting directly out of the Mandrake crown
  for (let f = 0; f < 7; f++) {
    const fa = (f / 7) * Math.PI * 2;
    const frond = new THREE.ConeGeometry(0.048, 0.24, 5);
    frond.scale(1.0, 1.0, 0.36);
    frond.rotateX(0.62 + (f % 2) * 0.24);
    frond.rotateY(fa);
    frond.translate(mdX + Math.cos(fa) * 0.055, 0.53, mdZ + Math.sin(fa) * 0.055);
    leafGeos.push(frond);
  }

  // Fluffy Crimson & Brass Herbology Earmuffs resting beside Mandrake (12.45, 0, 2.2)
  const emX = 12.45;
  const emZ = 2.2;
  const emRot = 0.42;
  const emGroup = new THREE.Group();
  emGroup.position.set(emX, 0.065, emZ);
  emGroup.rotation.set(0.18, emRot, 0);
  const emBand = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.01, 8, 22, Math.PI), brassMat);
  emBand.position.y = 0.06;
  emGroup.add(emBand);
  [-0.115, 0.115].forEach((sideX) => {
    const cup = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), crimsonVelvetMat);
    cup.scale.set(0.68, 1.05, 1.05);
    cup.position.set(sideX, 0.03, 0);
    emGroup.add(cup);
    const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.014, 10), brassMat);
    yoke.rotation.z = Math.PI / 2;
    yoke.position.set(sideX * 1.15, 0.03, 0);
    emGroup.add(yoke);
  });
  group.add(emGroup);

  // ============================================================================
  // 9. APOTHECARY BRASS BALANCE SCALE + GRADUATED WEIGHTS (11.2, 0, -5.2)
  // ============================================================================
  const scX = 11.2;
  const scZ = -5.2;
  const scYaw = -0.45;
  addTableContactShadow(group, textures, scX, 0, scZ, 0.36, 0.42);
  const scGroup = new THREE.Group();
  scGroup.position.set(scX, 0, scZ);
  scGroup.rotation.y = scYaw;

  const scBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.048, 0.24), darkWoodMat);
  scBase.position.y = 0.024;
  scBase.castShadow = true;
  scGroup.add(scBase);

  const scPillarPts = [
    new THREE.Vector2(0.0, 0.048),
    new THREE.Vector2(0.064, 0.048),
    new THREE.Vector2(0.028, 0.11),
    new THREE.Vector2(0.018, 0.42),
    new THREE.Vector2(0.032, 0.455),
    new THREE.Vector2(0.016, 0.51),
    new THREE.Vector2(0.0, 0.545),
  ];
  scGroup.add(new THREE.Mesh(new THREE.LatheGeometry(scPillarPts, 16), brassMat));

  // Cross-beam tilted subtly (-0.06 rad) with suspended dual weighing pans on 3 chains each
  const beamGroup = new THREE.Group();
  beamGroup.position.set(0, 0.47, 0);
  beamGroup.rotation.z = -0.06;
  const beamBar = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.46, 8), brassMat);
  beamBar.rotation.z = Math.PI / 2;
  beamGroup.add(beamBar);

  [-0.22, 0.22].forEach((px, pIdx) => {
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.062, 0.018, 16), brassMat);
    pan.position.set(px, -0.22, 0);
    beamGroup.add(pan);
    for (let c = 0; c < 3; c++) {
      const ca = (c / 3) * Math.PI * 2;
      const chainLine = new THREE.LineCurve3(
        new THREE.Vector3(px, 0, 0),
        new THREE.Vector3(px + Math.cos(ca) * 0.072, -0.215, Math.sin(ca) * 0.072),
      );
      beamGroup.add(new THREE.Mesh(new THREE.TubeGeometry(chainLine, 1, 0.003, 4, false), brassMat));
    }
    if (pIdx === 0) {
      // Glowing quartz reagent crystal on left pan
      const qz = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), gemMat);
      qz.position.set(px, -0.195, 0);
      beamGroup.add(qz);
    } else {
      // Brass gram calibration cylinder on right pan
      const wt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.038, 10), houseGoldMat);
      wt.position.set(px, -0.195, 0);
      beamGroup.add(wt);
    }
  });
  scGroup.add(beamGroup);

  // Spare graduated brass weights seated in front of wooden plinth
  [0.018, 0.014, 0.01].forEach((wr, wi) => {
    const wMesh = new THREE.Mesh(new THREE.CylinderGeometry(wr, wr, wr * 1.9, 10), brassMat);
    wMesh.position.set(-0.14 + wi * 0.055, 0.048 + wr * 0.95, 0.068);
    scGroup.add(wMesh);
  });
  group.add(scGroup);

  // ============================================================================
  // 10. SNOWY OWL ON ORNATE WROUGHT-BRASS PERCH STAND (12.65, 0, -5.0)
  // ============================================================================
  const owlX = 12.65;
  const owlZ = -5.0;
  addTableContactShadow(group, textures, owlX, 0, owlZ, 0.26, 0.42);
  const perchPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.18, 0.0),
    new THREE.Vector2(0.16, 0.025),
    new THREE.Vector2(0.06, 0.058),
    new THREE.Vector2(0.022, 0.14),
    new THREE.Vector2(0.018, 0.56),
    new THREE.Vector2(0.034, 0.585),
    new THREE.Vector2(0.0, 0.595),
  ];
  const perchBase = new THREE.LatheGeometry(perchPts, 18);
  perchBase.translate(owlX, 0, owlZ);
  brassGeos.push(perchBase);

  const perchCrossbar = new THREE.CylinderGeometry(0.016, 0.016, 0.36, 10);
  perchCrossbar.rotateZ(Math.PI / 2);
  perchCrossbar.rotateY(-0.55);
  perchCrossbar.translate(owlX, 0.61, owlZ);
  woodGeos.push(perchCrossbar);

  [-0.18, 0.18].forEach((off) => {
    const fin = new THREE.SphereGeometry(0.024, 8, 6);
    fin.translate(owlX + Math.cos(-0.55) * off, 0.61, owlZ - Math.sin(-0.55) * off);
    brassGeos.push(fin);
  });

  // Sculpted Snowy Owl perched cleanly at y=0.625
  const snowyWhiteMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f1f3f5'),
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.35,
  });
  const barredWingMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d2d7de'),
    roughness: 0.82,
  });
  const owlGroup = new THREE.Group();
  owlGroup.position.set(owlX, 0.625, owlZ);
  owlGroup.rotation.y = -0.62;

  const owlTorso = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12), snowyWhiteMat);
  owlTorso.scale.set(0.92, 1.38, 0.96);
  owlTorso.position.y = 0.14;
  owlTorso.castShadow = true;
  owlGroup.add(owlTorso);

  [-0.088, 0.088].forEach((wx, wIdx) => {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), barredWingMat);
    wing.scale.set(0.45, 1.55, 0.95);
    wing.position.set(wx, 0.145, -0.018);
    wing.rotation.z = wIdx === 0 ? 0.12 : -0.12;
    owlGroup.add(wing);
  });

  const owlTail = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.15, 7), barredWingMat);
  owlTail.rotation.x = Math.PI + 0.36;
  owlTail.position.set(0, 0.02, -0.095);
  owlGroup.add(owlTail);

  const owlHeadPivot = new THREE.Group();
  owlHeadPivot.position.set(0, 0.295, 0.015);
  owlHeadPivot.userData.dynamicAnim = true;

  const owlHead = new THREE.Mesh(new THREE.SphereGeometry(0.078, 16, 12), snowyWhiteMat);
  owlHead.scale.set(1.06, 0.92, 0.98);
  owlHeadPivot.add(owlHead);

  const owlEyeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#f5a623'),
    emissive: new THREE.Color('#6b3b06'),
    emissiveIntensity: 0.4,
    roughness: 0.08,
    clearcoat: 1.0,
  });
  [-0.032, 0.032].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), owlEyeMat);
    eye.position.set(ex, 0.01, 0.066);
    owlHeadPivot.add(eye);
  });
  const owlBeak = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.036, 5), mdFaceDarkMat);
  owlBeak.rotation.x = Math.PI * 0.62;
  owlBeak.position.set(0, -0.008, 0.082);
  owlHeadPivot.add(owlBeak);
  owlGroup.add(owlHeadPivot);
  group.add(owlGroup);

  // ============================================================================
  // 11. HOGWARTS EXPRESS BRASS-BOUND STEAMER TRUNK & NIMBUS BROOM ON FLOOR (y = -3.6)
  // ============================================================================
  const trX = 10.2;
  const trY = -3.6;
  const trZ = -13.2;
  const trRot = -0.32;
  const trunkGroup = new THREE.Group();
  trunkGroup.position.set(trX, trY, trZ);
  trunkGroup.rotation.y = trRot;

  const trunkBody = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.56, 0.78), mahoganyMat);
  trunkBody.position.y = 0.28;
  trunkBody.castShadow = true;
  trunkBody.receiveShadow = true;
  trunkGroup.add(trunkBody);

  const trunkLid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.39, 0.39, 1.36, 12, 1, false, 0, Math.PI),
    weatheredLeatherMat,
  );
  trunkLid.rotation.z = Math.PI / 2;
  trunkLid.scale.set(0.55, 1.0, 1.0);
  trunkLid.position.y = 0.56;
  trunkGroup.add(trunkLid);

  // Twin leather straps & brass clasps + corner brass protectors
  [-0.36, 0.36].forEach((sx) => {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.62, 0.81), patchLeatherMat);
    strap.position.set(sx, 0.31, 0);
    trunkGroup.add(strap);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.03), brassMat);
    buckle.position.set(sx, 0.34, 0.415);
    trunkGroup.add(buckle);
  });
  const lockPlate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 0.025), brassMat);
  lockPlate.position.set(0, 0.52, 0.4);
  trunkGroup.add(lockPlate);
  group.add(trunkGroup);

  // Carved Mahogany Nimbus Racing Broomstick leaning gracefully against the Steamer Trunk (9.2, -3.6, -13.2)
  const brX = 9.2;
  const brY = -3.56;
  const brZ = -13.2;
  const broomGroup = new THREE.Group();
  broomGroup.position.set(brX, brY, brZ);
  broomGroup.rotation.set(0.06, 0.18, -0.35);

  const broomShaftCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.38, 0),
    new THREE.Vector3(0.02, 0.82, 0.03),
    new THREE.Vector3(-0.015, 1.36, -0.02),
    new THREE.Vector3(0.01, 1.88, 0),
  ]);
  const broomShaft = new THREE.Mesh(new THREE.TubeGeometry(broomShaftCurve, 18, 0.028, 8, false), mahoganyMat);
  broomShaft.castShadow = true;
  broomGroup.add(broomShaft);

  // Flared willow-twig bristle tail + twin brass binding hoops + stirrups
  const bristlePts = [
    new THREE.Vector2(0.0, 0.02),
    new THREE.Vector2(0.145, 0.04),
    new THREE.Vector2(0.168, 0.14),
    new THREE.Vector2(0.115, 0.32),
    new THREE.Vector2(0.042, 0.48),
    new THREE.Vector2(0.028, 0.52),
  ];
  const bristleGeo = new THREE.LatheGeometry(bristlePts, 18);
  const bristleMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5c4128'),
    normalMap: textures.woodNormal,
    roughness: 0.9,
  });
  const bristleMesh = new THREE.Mesh(bristleGeo, bristleMat);
  bristleMesh.castShadow = true;
  broomGroup.add(bristleMesh);

  [0.36, 0.46].forEach((ry) => {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(ry < 0.4 ? 0.072 : 0.044, 0.008, 6, 16), houseGoldMat);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = ry;
    broomGroup.add(hoop);
  });
  // Folded brass footrest stirrups & brass handle tail ferrule
  const footRest = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.007, 6, 12, Math.PI), houseGoldMat);
  footRest.rotation.y = Math.PI / 2;
  footRest.position.set(0.03, 0.56, 0);
  broomGroup.add(footRest);
  const tailCap = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), houseGoldMat);
  tailCap.scale.set(1, 1.4, 1);
  tailCap.position.set(0.01, 1.9, 0);
  broomGroup.add(tailCap);
  group.add(broomGroup);

  // ============================================================================
  // MERGE STATIC BATCHES BY MATERIAL
  // ============================================================================
  const mergedBrass = safeMerge(brassGeos);
  if (mergedBrass) {
    const m = new THREE.Mesh(mergedBrass, brassMat);
    m.castShadow = true;
    group.add(m);
  }
  const mergedIron = safeMerge(ironGeos);
  if (mergedIron) {
    const m = new THREE.Mesh(mergedIron, ironMat);
    m.castShadow = true;
    group.add(m);
  }
  const mergedWood = safeMerge(woodGeos);
  if (mergedWood) {
    const m = new THREE.Mesh(mergedWood, darkWoodMat);
    m.castShadow = true;
    group.add(m);
  }
  const mergedGold = safeMerge(goldGeos);
  if (mergedGold) {
    const m = new THREE.Mesh(mergedGold, houseGoldMat);
    m.castShadow = true;
    group.add(m);
  }
  const mergedVelvet = safeMerge(crimsonVelvetGeos);
  if (mergedVelvet) group.add(new THREE.Mesh(mergedVelvet, crimsonVelvetMat));
  const mergedLeaves = safeMerge(leafGeos);
  if (mergedLeaves) {
    const m = new THREE.Mesh(mergedLeaves, ivyMat);
    m.castShadow = true;
    group.add(m);
  }

  return {
    group,
    haloPoints,
    update: (elapsed: number, nightFactor: number) => {
      emberMat.emissiveIntensity = 1.15 + nightFactor * 1.45 + Math.sin(elapsed * 5.2) * 0.25;
      potionMat.emissiveIntensity = 0.65 + nightFactor * 0.8 + Math.sin(elapsed * 2.4) * 0.14;
      lumosMat.emissiveIntensity = 0.8 + nightFactor * 1.4 + Math.sin(elapsed * 3.1) * 0.2;
      remSmokeMat.emissiveIntensity = 0.85 + nightFactor * 0.85 + Math.sin(elapsed * 2.8) * 0.32;

      for (let i = 0; i < potionBubbles.length; i++) {
        const b = potionBubbles[i];
        const cyc = (elapsed * b.speed + b.phase) % 1;
        b.mesh.position.y = 0.365 + cyc * 0.14;
        b.mesh.position.x = b.baseX + Math.sin(elapsed * 2.1 + b.phase) * 0.01;
        b.mesh.position.z = b.baseZ + Math.cos(elapsed * 1.7 + b.phase) * 0.01;
        b.mesh.scale.setScalar(Math.sin(cyc * Math.PI) * 0.95 + 0.15);
      }

      // Gentle curious owl head turn
      owlHeadPivot.rotation.y = Math.sin(elapsed * 0.52) * 0.32;
      owlHeadPivot.rotation.z = Math.sin(elapsed * 0.38) * 0.08;
    },
  };
}
