import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildAlpineMountainRange } from './mountainRange';
import type { ProceduralTextureSet } from './textures';

export const FLOOR_Y = -3.6;
export const TARN_CENTER_X = 38.0;
export const TARN_CENTER_Z = -28.0;
export const TARN_RADIUS = 9.2;
export const PLAZA_CENTER_X = 0.0;
export const PLAZA_CENTER_Z = -44.0;
export const GAZEBO_CENTER_X = -27.0;
export const GAZEBO_CENTER_Z = -42.0;
export const BRIDGE_CENTER_X = 20.0;
export const BRIDGE_CENTER_Z = -37.0;

/** Winding North avenue centerline passing smoothly through Conservatory gate (0, -24) and Crossroads Plaza (0, -44). */
export function walkwayCenterX(z: number): number {
  return Math.sin((-z - 24.0) * (Math.PI / 20.0)) * 2.6;
}

/** East tarn promenade Z centerline connecting Plaza (5.2, -43.6) -> Bridge (20, -37) -> Tarn pier (30.5, -26.2). */
export function tarnSpurCenterZ(x: number): number {
  const st = THREE.MathUtils.clamp((x - 5.2) / 25.3, 0, 1);
  return (1 - st) * (1 - st) * -43.6 + 2 * (1 - st) * st * -42.3 + st * st * -26.2;
}

/** West gazebo spur Z centerline connecting Plaza (-5.2, -43.8) -> Gazebo steps (-22.6, -42.0). */
export function gazeboSpurCenterZ(x: number): number {
  const wt = THREE.MathUtils.clamp((-x - 5.2) / 17.4, 0, 1);
  return THREE.MathUtils.lerp(-43.8, -42.0, wt * wt * (3 - 2 * wt)) + Math.sin(wt * Math.PI) * 0.85;
}

/** Woodland stream X centerline flowing South from Cascade (21.1, -65) under Bridge (20.0, -37) into Tarn (33, -27.5). */
export function streamCenterX(z: number): number {
  const eastBend = z > -37.0 ? Math.pow((z + 37.0) / 9.5, 1.35) * 11.5 : 0;
  const meander = Math.sin((z + 37.0) * 0.14) * 1.6;
  return 20.0 + meander + eastBend;
}

export function groundOuterY(ox: number, oz: number): number {
  const dist = Math.hypot(ox, oz);
  const hillWave = 0.65 + 0.55 * Math.sin(ox * 0.085) * Math.cos(oz * 0.082);
  const ridgeWave = Math.sin(ox * 0.045 + oz * 0.032) * 0.5 + 0.5;
  const rawY =
    -3.65 +
    Math.min(
      24.0,
      Math.max(0, (dist - 25.5) * 0.085) * hillWave +
        Math.max(0, dist - 55) * 0.062 * ridgeWave +
        Math.max(0, dist - 155) * 0.092 * (0.65 + 0.35 * hillWave),
    );

  // 1. Courtyard apron skirt around 2x conservatory (r = 22.8..25.8)
  const apronMask = 1 - THREE.MathUtils.smoothstep(dist, 24.5, 29.5);

  // 2. Winding North Flagstone Avenue (z = -22.5..-124) & Northern Overlook Terrace (z = -122)
  const pX = walkwayCenterX(oz);
  const pLat = Math.abs(ox - pX);
  const inNorth =
    oz < -22.2 && oz > -126.0
      ? THREE.MathUtils.smoothstep(oz, -126.0, -118.0) * THREE.MathUtils.smoothstep(oz, -22.2, -24.5)
      : 0;
  const walkMask = inNorth * (1 - THREE.MathUtils.smoothstep(pLat, 2.3, 5.6));
  const walkTargetY =
    -3.62 + Math.max(0, (-oz - 60.0) * 0.025) + Math.sin((-oz - 24.0) * 0.065) * 0.22;

  const overlookX = walkwayCenterX(-122.0);
  const dOverlook = Math.hypot(ox - overlookX, oz + 122.0);
  const overlookMask = 1 - THREE.MathUtils.smoothstep(dOverlook, 5.2, 9.2);

  // 3. Circular Crossroads Plaza at (0, -44.0)
  const dPlaza = Math.hypot(ox - PLAZA_CENTER_X, oz - PLAZA_CENTER_Z);
  const plazaMask = 1 - THREE.MathUtils.smoothstep(dPlaza, 6.2, 10.2);

  // 4. West Gazebo Spur & Pavilion Pad at (-27.0, -42.0)
  const gZ = gazeboSpurCenterZ(ox);
  const inWestSpur =
    ox < -4.5 && ox > -24.5
      ? THREE.MathUtils.smoothstep(ox, -24.5, -21.5) * THREE.MathUtils.smoothstep(ox, -4.5, -6.5)
      : 0;
  const westSpurMask = inWestSpur * (1 - THREE.MathUtils.smoothstep(Math.abs(oz - gZ), 1.4, 3.6));
  const dGazebo = Math.hypot(ox - GAZEBO_CENTER_X, oz - GAZEBO_CENTER_Z);
  const gazeboPadMask = 1 - THREE.MathUtils.smoothstep(dGazebo, 4.8, 8.2);

  // 5. East Tarn Spur (Plaza -> Bridge -> Tarn shore)
  const sZ = tarnSpurCenterZ(ox);
  const inEastSpur =
    ox > 4.5 && ox < 32.5
      ? THREE.MathUtils.smoothstep(ox, 4.5, 6.8) * THREE.MathUtils.smoothstep(ox, 32.5, 29.8)
      : 0;
  const eastSpurMask = inEastSpur * (1 - THREE.MathUtils.smoothstep(Math.abs(oz - sZ), 1.4, 3.8));

  // Level mask combines all paved zones cleanly
  const flatTarget = THREE.MathUtils.lerp(
    -3.58,
    walkTargetY,
    THREE.MathUtils.clamp(Math.max(walkMask, overlookMask) * 0.92, 0, 1),
  );
  const levelMask = THREE.MathUtils.clamp(
    Math.max(apronMask, walkMask, overlookMask, plazaMask, westSpurMask, gazeboPadMask, eastSpurMask),
    0,
    1,
  );
  let y = THREE.MathUtils.lerp(rawY, flatTarget, levelMask * 0.92);

  // 6. Woodland Stream Channel (z = -66..-27) dipped below grade
  if (oz < -26.0 && oz > -67.5) {
    const scX = streamCenterX(oz);
    const inStreamZ =
      THREE.MathUtils.smoothstep(oz, -67.5, -64.5) * THREE.MathUtils.smoothstep(oz, -26.0, -29.0);
    const streamMask = inStreamZ * Math.exp(-((ox - scX) ** 2) / 5.2);
    y = THREE.MathUtils.lerp(y, -4.22, streamMask * 0.92);
  }

  // 7. Moonlit Tarn Basin Bowl (r = 9.2)
  const dTarnSq = (ox - TARN_CENTER_X) ** 2 + (oz - TARN_CENTER_Z) ** 2;
  const tarnMask = Math.exp(-dTarnSq / 92.0);
  y = THREE.MathUtils.lerp(y, -4.32, tarnMask);

  return y;
}

export interface OuterSanctuaryAssembly {
  group: THREE.Group;
  haloPoints: { pos: [number, number, number]; size: number; phase: number }[];
  update: (elapsed: number, windPhase: number, windSway: number, nightFactor: number) => void;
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
    const c = new Float32Array(count * 3);
    c.fill(1);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  for (const k of Object.keys(g.attributes)) {
    if (k !== 'position' && k !== 'normal' && k !== 'uv' && (!withColor || k !== 'color')) {
      g.deleteAttribute(k);
    }
  }
  return g;
}

function safeMerge(geos: THREE.BufferGeometry[], withColor = false): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  const prepped = geos.map((g) => normGeo(g, withColor));
  const out = prepped.length === 1 ? prepped[0] : mergeGeometries(prepped, false);
  if (prepped.length > 1) prepped.forEach((g) => g.dispose());
  return out;
}

/**
 * Builds a lush 3D woodland fern/heather shrub rosette with natural green-to-frosted vertex gradient.
 */
function buildFrostedShrubGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const frondCount = 9;
  const cBase = new THREE.Color('#132417');
  const cMid = new THREE.Color('#27482d');
  const cTip = new THREE.Color('#9fb7c2');
  const tmp = new THREE.Color();

  for (let i = 0; i < frondCount; i++) {
    const yaw = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.25;
    const len = 0.56 + (i % 3) * 0.16;
    const tilt = 0.55 + (i % 3) * 0.22;
    const leaf = new THREE.ConeGeometry(0.17, len, 5);
    leaf.scale(1.0, 1.0, 0.35);
    leaf.translate(0, len * 0.5, 0);
    leaf.rotateX(tilt);
    leaf.rotateY(yaw);

    const pos = leaf.attributes.position as THREE.BufferAttribute;
    const cols = new Float32Array(pos.count * 3);
    for (let v = 0; v < pos.count; v++) {
      const y = pos.getY(v);
      const t = THREE.MathUtils.clamp(y / (len * 0.85), 0, 1);
      tmp.copy(cBase).lerp(cMid, THREE.MathUtils.smoothstep(t, 0.0, 0.55));
      if (t > 0.62) tmp.lerp(cTip, (t - 0.62) * 1.4);
      cols[v * 3] = tmp.r;
      cols[v * 3 + 1] = tmp.g;
      cols[v * 3 + 2] = tmp.b;
    }
    leaf.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    parts.push(leaf);
  }
  return safeMerge(parts, true) ?? new THREE.DodecahedronGeometry(0.38, 0);
}

export function buildOuterSanctuary(
  textures: ProceduralTextureSet,
  stoneWallMat: THREE.MeshStandardMaterial,
  ironMat: THREE.MeshStandardMaterial,
  brassMat: THREE.MeshStandardMaterial,
  lanternGlowMat: THREE.MeshStandardMaterial,
  lightSnowMat: THREE.MeshStandardMaterial,
  pineBarkMat: THREE.MeshStandardMaterial,
  glassMat?: THREE.Material,
): OuterSanctuaryAssembly {
  const group = new THREE.Group();
  group.name = 'OuterTwilightSanctuary';
  const haloPoints: { pos: [number, number, number]; size: number; phase: number }[] = [];

  const stoneGeos: THREE.BufferGeometry[] = [];
  const pavingGeos: THREE.BufferGeometry[] = [];
  const ironGeos: THREE.BufferGeometry[] = [];
  const brassGeos: THREE.BufferGeometry[] = [];
  const timberGeos: THREE.BufferGeometry[] = [];
  const copperGeos: THREE.BufferGeometry[] = [];
  const iceGeos: THREE.BufferGeometry[] = [];
  const glassGeos: THREE.BufferGeometry[] = [];
  const glowGeos: THREE.BufferGeometry[] = [];
  const snowGeos: THREE.BufferGeometry[] = [];

  const outerPavingMat = new THREE.MeshStandardMaterial({
    map: textures.outerPavingAlbedo,
    normalMap: textures.outerPavingNormal,
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughnessMap: textures.outerPavingRoughness,
    color: new THREE.Color('#aab2ac'),
    roughness: 0.92,
    metalness: 0.04,
    envMapIntensity: 0.36,
  });
  outerPavingMat.customProgramCacheKey = () => 'outer_paving_frost_stone';
  outerPavingMat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      `varying vec3 vPaveWPos;\nvarying vec3 vPaveWNorm;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 pvW = vec4(transformed, 1.0);
         #ifdef USE_INSTANCING
           pvW = instanceMatrix * pvW;
         #endif
         vPaveWPos = (modelMatrix * pvW).xyz;
         vPaveWNorm = normalize(mat3(modelMatrix) * objectNormal);`,
      );
    shader.fragmentShader =
      `varying vec3 vPaveWPos;\nvarying vec3 vPaveWNorm;\n
       float pvHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
       float pvNoise(vec2 p) {
         vec2 i = floor(p);
         vec2 f = fract(p);
         vec2 u = f * f * (3.0 - 2.0 * f);
         return mix(
           mix(pvHash(i), pvHash(i + vec2(1.0, 0.0)), u.x),
           mix(pvHash(i + vec2(0.0, 1.0)), pvHash(i + vec2(1.0, 1.0)), u.x),
           u.y
         );
       }\n` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float pvGrain = pvNoise(vPaveWPos.xz * 4.2);
         float pvFrostPatch = smoothstep(0.56, 0.84, pvNoise(vPaveWPos.xz * 1.15) + (1.0 - abs(vPaveWNorm.y)) * 0.25);
         diffuseColor.rgb *= (0.86 + 0.26 * pvGrain);
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.83, 0.89), pvFrostPatch * 0.42);`,
      );
  };

  const beddingMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2c302d'),
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.96,
    metalness: 0.02,
    envMapIntensity: 0.16,
  });

  const verdigrisCopperMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#3b695a'),
    normalMap: textures.metalNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.metalRoughness,
    roughness: 0.68,
    metalness: 0.45,
    envMapIntensity: 0.72,
  });

  const iceMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#b6dce8'),
    roughness: 0.08,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.78,
    envMapIntensity: 1.85,
  });

  const makeBeveledFlagstone = (w: number, d: number, h: number, seed: number): THREE.BufferGeometry => {
    const hw = w * 0.5;
    const hd = d * 0.5;
    const j1 = Math.sin(seed * 3.1) * 0.045;
    const j2 = Math.cos(seed * 4.7) * 0.045;
    const ch = Math.min(w, d) * 0.16;
    const s = new THREE.Shape();
    s.moveTo(-hw + ch + j1, -hd);
    s.lineTo(hw - ch + j2, -hd);
    s.lineTo(hw, -hd + ch);
    s.lineTo(hw, hd - ch + j1 * 0.6);
    s.lineTo(hw - ch, hd);
    s.lineTo(-hw + ch - j2 * 0.6, hd);
    s.lineTo(-hw, hd - ch);
    s.lineTo(-hw, -hd + ch);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: h,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.032,
      bevelSegments: 2,
    });
    g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) * 0.46 + seed * 0.17, pos.getZ(i) * 0.46 + seed * 0.23);
    }
    return g;
  };

  const innerFlamePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.036, 0.032),
    new THREE.Vector2(0.032, 0.088),
    new THREE.Vector2(0.014, 0.145),
    new THREE.Vector2(0.0, 0.185),
  ];

  const addCagedLantern = (cx: number, cy: number, cz: number, sc: number) => {
    const baseTray = new THREE.CylinderGeometry(0.145 * sc, 0.105 * sc, 0.055 * sc, 6);
    baseTray.translate(cx, cy - 0.17 * sc, cz);
    brassGeos.push(baseTray);

    const dropFinial = new THREE.ConeGeometry(0.052 * sc, 0.115 * sc, 6);
    dropFinial.rotateX(Math.PI);
    dropFinial.translate(cx, cy - 0.25 * sc, cz);
    brassGeos.push(dropFinial);

    const lowerRing = new THREE.TorusGeometry(0.125 * sc, 0.013 * sc, 5, 6);
    lowerRing.rotateX(Math.PI / 2);
    lowerRing.rotateY(Math.PI / 6);
    lowerRing.translate(cx, cy - 0.14 * sc, cz);
    ironGeos.push(lowerRing);

    const upperRing = new THREE.TorusGeometry(0.172 * sc, 0.015 * sc, 5, 6);
    upperRing.rotateX(Math.PI / 2);
    upperRing.rotateY(Math.PI / 6);
    upperRing.translate(cx, cy + 0.165 * sc, cz);
    ironGeos.push(upperRing);

    for (let r = 0; r < 6; r++) {
      const ra = (r / 6) * Math.PI * 2 + Math.PI / 6;
      const ribCurve = new THREE.LineCurve3(
        new THREE.Vector3(cx + Math.cos(ra) * 0.122 * sc, cy - 0.145 * sc, cz + Math.sin(ra) * 0.122 * sc),
        new THREE.Vector3(cx + Math.cos(ra) * 0.172 * sc, cy + 0.17 * sc, cz + Math.sin(ra) * 0.172 * sc),
      );
      ironGeos.push(new THREE.TubeGeometry(ribCurve, 1, 0.011 * sc, 5, false));
    }

    const hoodLower = new THREE.ConeGeometry(0.245 * sc, 0.145 * sc, 6);
    hoodLower.translate(cx, cy + 0.238 * sc, cz);
    brassGeos.push(hoodLower);

    const hoodUpper = new THREE.ConeGeometry(0.115 * sc, 0.095 * sc, 6);
    hoodUpper.translate(cx, cy + 0.33 * sc, cz);
    brassGeos.push(hoodUpper);

    const finialOrb = new THREE.SphereGeometry(0.036 * sc, 7, 5);
    finialOrb.translate(cx, cy + 0.39 * sc, cz);
    brassGeos.push(finialOrb);

    const glassPane = new THREE.CylinderGeometry(0.162 * sc, 0.114 * sc, 0.31 * sc, 6);
    glassPane.translate(cx, cy + 0.01 * sc, cz);
    glassGeos.push(glassPane);

    const flameCore = new THREE.LatheGeometry(innerFlamePts, 8);
    flameCore.scale(sc * 1.15, sc * 1.15, sc * 1.15);
    flameCore.translate(cx, cy - 0.09 * sc, cz);
    glowGeos.push(flameCore);
  };

  // ============================================================================
  // 1. EXTERIOR CONSERVATORY APRON SKIRT (r = 22.85..25.4) & 4-STEP NORTH PORTICO
  // ============================================================================
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2 + Math.PI / 36;
    const northDist = Math.abs(Math.atan2(Math.sin(a - Math.PI * 1.5), Math.cos(a - Math.PI * 1.5)));
    if (northDist < 0.21) continue;
    const ax = Math.cos(a) * 24.0;
    const az = Math.sin(a) * 24.0;
    const ay = groundOuterY(ax, az);
    const apronFlag = makeBeveledFlagstone(2.15, 1.85, 0.11, i * 1.73);
    apronFlag.rotateY(-a + Math.PI / 2);
    apronFlag.translate(ax, ay - 0.02, az);
    pavingGeos.push(apronFlag);

    if (i % 2 === 0) {
      const sx = Math.cos(a) * 25.15;
      const sz = Math.sin(a) * 25.15;
      const sy = groundOuterY(sx, sz);
      const drift = new THREE.SphereGeometry(0.92, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.55);
      drift.scale(1.55, 0.28, 0.85);
      drift.rotateY(-a + Math.PI / 2);
      drift.translate(sx, sy - 0.02, sz);
      snowGeos.push(drift);
    }
  }

  // Grand Semi-Circular 4-Step Dressed Stone Portico Landing (z = -22.02..-26.8)
  const porticoSteps = [
    { r: 2.95, y: -3.52, h: 0.18, z: -22.04 },
    { r: 3.6, y: -3.58, h: 0.15, z: -22.08 },
    { r: 4.25, y: -3.63, h: 0.13, z: -22.12 },
    { r: 4.9, y: -3.68, h: 0.12, z: -22.16 },
  ];
  porticoSteps.forEach((st, idx) => {
    const stepGeo = new THREE.CylinderGeometry(st.r, st.r + 0.09, st.h, 28, 1, false, Math.PI * 0.5, Math.PI);
    stepGeo.translate(0, st.y, st.z);
    const uv = stepGeo.attributes.uv as THREE.BufferAttribute;
    const pos = stepGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) * 0.35 + 0.5, pos.getZ(i) * 0.35 + 0.5);
    }
    if (idx === 0) stoneGeos.push(stepGeo);
    else pavingGeos.push(stepGeo);
  });
  [-3.85, 3.85].forEach((cx, idx) => {
    const cheek = makeBeveledFlagstone(0.85, 2.25, 0.42, 11 + idx * 3);
    cheek.translate(cx, -3.55, -23.1);
    stoneGeos.push(cheek);

    const cheekSnow = new THREE.SphereGeometry(0.45, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.58);
    cheekSnow.scale(0.95, 0.3, 1.85);
    cheekSnow.translate(cx, -3.14, -23.1);
    snowGeos.push(cheekSnow);
  });

  // ============================================================================
  // 2. GRAND WINDING YORKSTONE NORTH AVENUE (z = -24.5..-108) & CROSSROADS PLAZA
  // ============================================================================
  const buildRibbonBed = (
    count: number,
    getPoint: (t: number) => { x: number; z: number; hw: number; dirX: number; dirZ: number },
  ) => {
    const bedPos: number[] = [];
    const bedIdx: number[] = [];
    for (let i = 0; i <= count; i++) {
      const p = getPoint(i / count);
      const nx = -p.dirZ;
      const nz = p.dirX;
      const lx = p.x + nx * p.hw;
      const lz = p.z + nz * p.hw;
      const rx = p.x - nx * p.hw;
      const rz = p.z - nz * p.hw;
      bedPos.push(lx, groundOuterY(lx, lz) + 0.018, lz, rx, groundOuterY(rx, rz) + 0.018, rz);
      if (i < count) {
        const b = i * 2;
        bedIdx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(bedPos, 3));
    geo.setIndex(bedIdx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, beddingMat);
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  // North Avenue Bedding & 136 Staggered Beveled Flagstones + Dressed Kerb Edging (z = -24.5..-120)
  buildRibbonBed(112, (t) => {
    const z = THREE.MathUtils.lerp(-24.4, -120.0, t);
    const x = walkwayCenterX(z);
    const dx = (walkwayCenterX(z - 0.5) - x) / 0.5;
    const len = Math.hypot(dx, -1);
    return { x, z, hw: 2.08 + Math.sin(t * 28) * 0.1, dirX: dx / len, dirZ: -1 / len };
  });

  const slabCount = 136;
  for (let i = 0; i < slabCount; i++) {
    const t = i / (slabCount - 1);
    const z = THREE.MathUtils.lerp(-24.6, -118.2, t);
    if (Math.abs(z - PLAZA_CENTER_Z) < 6.1) continue; // Plaza mosaic handles center
    const pathX = walkwayCenterX(z);
    const colPattern = i % 3;
    const lateral = colPattern === 0 ? ((i % 2) - 0.5) * 0.24 : colPattern === 1 ? -0.84 : 0.84;
    const x = pathX + lateral;
    const y = groundOuterY(x, z);
    const yAhead = groundOuterY(x, z - 0.5);
    const slopeX = Math.atan2(y - yAhead, 0.5);
    const slopeAng = Math.atan2(walkwayCenterX(z - 0.5) - pathX, -0.5);
    const w = colPattern === 0 ? 1.68 + (i % 2) * 0.28 : 1.24 + (i % 3) * 0.18;
    const d = colPattern === 0 ? 1.12 + (i % 3) * 0.14 : 0.98 + (i % 2) * 0.16;
    const slab = makeBeveledFlagstone(w, d, 0.11, i * 2.17 + 3.4);
    slab.rotateX(slopeX * 0.85);
    slab.rotateY(slopeAng + ((i % 5) - 2) * 0.04);
    slab.translate(x, y + 0.025, z);
    pavingGeos.push(slab);

    // Dressed granite kerb-stones running neatly along both edges of the avenue
    if (i % 2 === 0) {
      [-1.98, 1.98].forEach((sideOff, sIdx) => {
        const kx = pathX + sideOff;
        const ky = groundOuterY(kx, z);
        const kerb = makeBeveledFlagstone(0.38, 1.26, 0.22, 500 + i * 3 + sIdx);
        kerb.rotateX(slopeX * 0.85);
        kerb.rotateY(slopeAng);
        kerb.translate(kx, ky + 0.06, z);
        stoneGeos.push(kerb);
      });
    }
  }

  // Carved Stone Trail Milestones along the North Avenue
  [-58.0, -78.0, -98.0].forEach((mz, mIdx) => {
    const side = mIdx % 2 === 0 ? -2.75 : 2.75;
    const mx = walkwayCenterX(mz) + side;
    const my = groundOuterY(mx, mz);
    const msBase = new THREE.BoxGeometry(0.68, 0.26, 0.54);
    msBase.translate(mx, my + 0.12, mz);
    stoneGeos.push(msBase);
    const msBody = new THREE.BoxGeometry(0.46, 1.05, 0.34);
    msBody.translate(mx, my + 0.68, mz);
    stoneGeos.push(msBody);
    const msCrown = new THREE.CylinderGeometry(0.23, 0.23, 0.34, 10, 1, false, 0, Math.PI);
    msCrown.rotateZ(Math.PI / 2);
    msCrown.rotateY(Math.PI / 2);
    msCrown.translate(mx, my + 1.2, mz);
    stoneGeos.push(msCrown);
    const msSnow = new THREE.SphereGeometry(0.24, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.55);
    msSnow.scale(1.05, 0.42, 0.85);
    msSnow.translate(mx, my + 1.4, mz);
    snowGeos.push(msSnow);
  });

  // Circular Crossroads Plaza at (0, -44.0, r = 7.2) with Dressed Curb Ring & Stone Garden Benches
  const plazaY = groundOuterY(PLAZA_CENTER_X, PLAZA_CENTER_Z);
  const plazaBed = new THREE.CylinderGeometry(7.25, 7.45, 0.08, 40);
  plazaBed.translate(PLAZA_CENTER_X, plazaY - 0.01, PLAZA_CENTER_Z);
  const plazaBedMesh = new THREE.Mesh(plazaBed, beddingMat);
  plazaBedMesh.receiveShadow = true;
  group.add(plazaBedMesh);

  for (let ring = 0; ring < 3; ring++) {
    const count = ring === 0 ? 12 : ring === 1 ? 18 : 24;
    const rad = ring === 0 ? 3.25 : ring === 1 ? 4.85 : 6.3;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + ring * 0.15;
      const sx = PLAZA_CENTER_X + Math.cos(a) * rad;
      const sz = PLAZA_CENTER_Z + Math.sin(a) * rad;
      const flag = makeBeveledFlagstone(ring === 0 ? 1.42 : 1.56, 1.38, 0.1, 200 + ring * 30 + i * 1.4);
      flag.rotateY(-a + Math.PI / 2);
      flag.translate(sx, groundOuterY(sx, sz) + 0.028, sz);
      pavingGeos.push(flag);
    }
  }
  // Outer dressed stone curb blocks around Crossroads Plaza (skipping 4 cardinal walkway entries)
  for (let c = 0; c < 32; c++) {
    const a = (c / 32) * Math.PI * 2;
    const isEntry =
      Math.abs(Math.sin(a)) < 0.34 || Math.abs(Math.cos(a)) < 0.34;
    if (isEntry) continue;
    const cx = PLAZA_CENTER_X + Math.cos(a) * 7.15;
    const cz = PLAZA_CENTER_Z + Math.sin(a) * 7.15;
    const pCurb = makeBeveledFlagstone(1.18, 0.42, 0.24, 620 + c);
    pCurb.rotateY(-a + Math.PI / 2);
    pCurb.translate(cx, groundOuterY(cx, cz) + 0.08, cz);
    stoneGeos.push(pCurb);
  }
  // 3 Carved Mossy Stone Garden Benches encircling the Crossroads Plaza
  [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.75].forEach((ba, bIdx) => {
    const bx = PLAZA_CENTER_X + Math.cos(ba) * 6.05;
    const bz = PLAZA_CENTER_Z + Math.sin(ba) * 6.05;
    const by = groundOuterY(bx, bz);
    const yaw = -ba + Math.PI / 2;
    const seat = makeBeveledFlagstone(2.15, 0.66, 0.15, 700 + bIdx);
    seat.rotateY(yaw);
    seat.translate(bx, by + 0.52, bz);
    stoneGeos.push(seat);
    [-0.74, 0.74].forEach((lx) => {
      const leg = new THREE.BoxGeometry(0.24, 0.5, 0.54);
      leg.translate(lx, 0.25, 0);
      leg.rotateY(yaw);
      leg.translate(bx, by, bz);
      stoneGeos.push(leg);
    });
    const bSnow = new THREE.SphereGeometry(0.32, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.52);
    bSnow.scale(2.4, 0.22, 0.78);
    bSnow.rotateY(yaw);
    bSnow.translate(bx, by + 0.68, bz);
    snowGeos.push(bSnow);
  });

  // Crafted Centerpiece: Frozen Tiered Stone Herbology Fountain & Celestial Brass Sundial
  const fBase = new THREE.CylinderGeometry(2.35, 2.55, 0.42, 8);
  fBase.rotateY(Math.PI / 8);
  fBase.translate(PLAZA_CENTER_X, plazaY + 0.21, PLAZA_CENTER_Z);
  stoneGeos.push(fBase);

  const fRimPts = [
    new THREE.Vector2(1.92, 0.42),
    new THREE.Vector2(2.42, 0.42),
    new THREE.Vector2(2.48, 0.64),
    new THREE.Vector2(2.36, 0.72),
    new THREE.Vector2(1.95, 0.72),
    new THREE.Vector2(1.9, 0.44),
  ];
  const fBasinWall = new THREE.LatheGeometry(fRimPts, 8);
  fBasinWall.rotateY(Math.PI / 8);
  fBasinWall.translate(PLAZA_CENTER_X, plazaY, PLAZA_CENTER_Z);
  stoneGeos.push(fBasinWall);

  // Frozen shimmering blue-ice water disc inside octagonal fountain basin
  const fIce = new THREE.CylinderGeometry(1.92, 1.92, 0.06, 16);
  fIce.translate(PLAZA_CENTER_X, plazaY + 0.56, PLAZA_CENTER_Z);
  iceGeos.push(fIce);

  const fPedestalPts = [
    new THREE.Vector2(0.0, 0.42),
    new THREE.Vector2(0.55, 0.42),
    new THREE.Vector2(0.32, 0.78),
    new THREE.Vector2(0.24, 1.38),
    new THREE.Vector2(0.88, 1.56),
    new THREE.Vector2(0.95, 1.66),
    new THREE.Vector2(0.32, 1.66),
    new THREE.Vector2(0.22, 2.28),
    new THREE.Vector2(0.46, 2.38),
    new THREE.Vector2(0.0, 2.42),
  ];
  const fPedestal = new THREE.LatheGeometry(fPedestalPts, 16);
  fPedestal.translate(PLAZA_CENTER_X, plazaY, PLAZA_CENTER_Z);
  stoneGeos.push(fPedestal);

  // Frozen upper tier ice & delicate icicles hanging off fountain rim
  const fUpperIce = new THREE.CylinderGeometry(0.86, 0.86, 0.05, 14);
  fUpperIce.translate(PLAZA_CENTER_X, plazaY + 1.66, PLAZA_CENTER_Z);
  iceGeos.push(fUpperIce);
  for (let ic = 0; ic < 12; ic++) {
    const ia = (ic / 12) * Math.PI * 2;
    const icicle = new THREE.ConeGeometry(0.045, 0.28 + (ic % 3) * 0.1, 5);
    icicle.rotateX(Math.PI);
    icicle.translate(
      PLAZA_CENTER_X + Math.cos(ia) * 0.88,
      plazaY + 1.44,
      PLAZA_CENTER_Z + Math.sin(ia) * 0.88,
    );
    iceGeos.push(icicle);
  }

  // Brass Celestial Armillary Sundial crowning the frozen fountain
  const sdRingA = new THREE.TorusGeometry(0.48, 0.022, 6, 24);
  sdRingA.translate(PLAZA_CENTER_X, plazaY + 2.88, PLAZA_CENTER_Z);
  brassGeos.push(sdRingA);
  const sdRingB = new THREE.TorusGeometry(0.42, 0.018, 6, 20);
  sdRingB.rotateX(0.72);
  sdRingB.rotateY(0.55);
  sdRingB.translate(PLAZA_CENTER_X, plazaY + 2.88, PLAZA_CENTER_Z);
  brassGeos.push(sdRingB);
  const gnomon = new THREE.CylinderGeometry(0.012, 0.016, 1.15, 6);
  gnomon.rotateZ(0.56);
  gnomon.translate(PLAZA_CENTER_X, plazaY + 2.92, PLAZA_CENTER_Z);
  brassGeos.push(gnomon);

  // Snow cushions on fountain coping ledges
  for (let sc = 0; sc < 8; sc++) {
    const sa = (sc / 8) * Math.PI * 2 + Math.PI / 8;
    const sPill = new THREE.SphereGeometry(0.36, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.55);
    sPill.scale(1.65, 0.25, 0.72);
    sPill.rotateY(-sa);
    sPill.translate(
      PLAZA_CENTER_X + Math.cos(sa) * 2.18,
      plazaY + 0.71,
      PLAZA_CENTER_Z + Math.sin(sa) * 2.18,
    );
    snowGeos.push(sPill);
  }

  // Timber & Forged-Brass Wayfinder Signpost at Plaza Edge (-4.6, -40.2)
  const wfX = -4.6;
  const wfZ = -40.2;
  const wfY = groundOuterY(wfX, wfZ);
  const wfPlinth = new THREE.CylinderGeometry(0.24, 0.3, 0.35, 8);
  wfPlinth.translate(wfX, wfY + 0.17, wfZ);
  stoneGeos.push(wfPlinth);
  const wfPost = new THREE.CylinderGeometry(0.085, 0.105, 3.15, 8);
  wfPost.translate(wfX, wfY + 1.65, wfZ);
  timberGeos.push(wfPost);
  [
    { py: 2.82, yaw: -Math.PI / 2, colLen: 1.05 }, // Conservatory
    { py: 2.52, yaw: 0.42, colLen: 1.15 }, // Moonlit Tarn
    { py: 2.22, yaw: Math.PI - 0.12, colLen: 1.1 }, // Winter Gazebo
  ].forEach(({ py, yaw, colLen }) => {
    const blade = new THREE.BoxGeometry(colLen, 0.2, 0.055);
    blade.translate(colLen * 0.42, 0, 0);
    blade.rotateY(yaw);
    blade.translate(wfX, wfY + py, wfZ);
    timberGeos.push(blade);

    const pointer = new THREE.ConeGeometry(0.11, 0.2, 4);
    pointer.rotateZ(-Math.PI / 2);
    pointer.rotateX(Math.PI / 4);
    pointer.translate(colLen * 0.94, 0, 0);
    pointer.rotateY(yaw);
    pointer.translate(wfX, wfY + py, wfZ);
    brassGeos.push(pointer);
  });
  addCagedLantern(wfX, wfY + 3.45, wfZ, 0.85);
  haloPoints.push({ pos: [wfX, wfY + 3.45, wfZ], size: 1.85, phase: 1.1 });

  // ============================================================================
  // 3. WEST SPUR & CRAFTED HEXAGONAL WINTER GARDEN GAZEBO (-27.0, -42.0)
  // ============================================================================
  buildRibbonBed(22, (t) => {
    const x = THREE.MathUtils.lerp(-5.4, -22.2, t);
    const z = gazeboSpurCenterZ(x);
    const dz = (gazeboSpurCenterZ(x - 0.5) - z) / 0.5;
    const len = Math.hypot(-1, dz);
    return { x, z, hw: 1.32, dirX: -1 / len, dirZ: dz / len };
  });
  for (let i = 0; i < 20; i++) {
    const t = (i + 0.3) / 20;
    const sx = THREE.MathUtils.lerp(-5.6, -21.9, t);
    const sz = gazeboSpurCenterZ(sx) + ((i % 2) - 0.5) * 0.36;
    const slab = makeBeveledFlagstone(1.18 + (i % 3) * 0.18, 0.96 + (i % 2) * 0.14, 0.1, 310 + i * 1.7);
    slab.rotateY(0.15 + ((i % 4) - 1.5) * 0.08);
    slab.translate(sx, groundOuterY(sx, sz) + 0.02, sz);
    pavingGeos.push(slab);
  }

  // Hexagonal Timber, Ashlar & Verdigris-Copper Winter Gazebo at (-27, -42)
  const gzY = groundOuterY(GAZEBO_CENTER_X, GAZEBO_CENTER_Z);
  const gzPlinthA = new THREE.CylinderGeometry(4.65, 4.85, 0.26, 6);
  gzPlinthA.translate(GAZEBO_CENTER_X, gzY + 0.13, GAZEBO_CENTER_Z);
  stoneGeos.push(gzPlinthA);
  const gzPlinthB = new THREE.CylinderGeometry(4.2, 4.3, 0.24, 6);
  gzPlinthB.translate(GAZEBO_CENTER_X, gzY + 0.38, GAZEBO_CENTER_Z);
  pavingGeos.push(gzPlinthB);

  const gzR = 3.75;
  const gzTopY = gzY + 3.45;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const nextA = ((i + 1) / 6) * Math.PI * 2 + Math.PI / 6;
    const px = GAZEBO_CENTER_X + Math.cos(a) * gzR;
    const pz = GAZEBO_CENTER_Z + Math.sin(a) * gzR;
    const nx = GAZEBO_CENTER_X + Math.cos(nextA) * gzR;
    const nz = GAZEBO_CENTER_Z + Math.sin(nextA) * gzR;
    const midX = (px + nx) * 0.5;
    const midZ = (pz + nz) * 0.5;
    const bayLen = Math.hypot(nx - px, nz - pz);
    const bayYaw = Math.atan2(nx - px, nz - pz);

    // Stone column pier & oak pillar
    const colBase = new THREE.BoxGeometry(0.42, 0.52, 0.42);
    colBase.rotateY(-a);
    colBase.translate(px, gzY + 0.72, pz);
    stoneGeos.push(colBase);

    const post = new THREE.CylinderGeometry(0.11, 0.13, 2.55, 8);
    post.translate(px, gzY + 2.2, pz);
    timberGeos.push(post);

    // Eave tie beam
    const eaveBeam = new THREE.BoxGeometry(0.18, 0.22, bayLen);
    eaveBeam.rotateY(bayYaw);
    eaveBeam.translate(midX, gzTopY, midZ);
    timberGeos.push(eaveBeam);

    // Roof hip rib
    const hipCurve = new THREE.LineCurve3(
      new THREE.Vector3(px, gzTopY + 0.08, pz),
      new THREE.Vector3(GAZEBO_CENTER_X, gzTopY + 2.15, GAZEBO_CENTER_Z),
    );
    copperGeos.push(new THREE.TubeGeometry(hipCurve, 1, 0.048, 5, false));

    // Keep bay 5 (centered near angle 0 = +East facing spur) open for entrance!
    if (i !== 5) {
      const topRail = new THREE.BoxGeometry(0.14, 0.09, bayLen - 0.16);
      topRail.rotateY(bayYaw);
      topRail.translate(midX, gzY + 1.42, midZ);
      timberGeos.push(topRail);

      const botRail = new THREE.BoxGeometry(0.12, 0.08, bayLen - 0.16);
      botRail.rotateY(bayYaw);
      botRail.translate(midX, gzY + 0.65, midZ);
      timberGeos.push(botRail);

      for (let b = -2; b <= 2; b++) {
        const bf = b / 3.2;
        const bx = THREE.MathUtils.lerp(px, nx, 0.5 + bf);
        const bz = THREE.MathUtils.lerp(pz, nz, 0.5 + bf);
        const bal = new THREE.CylinderGeometry(0.032, 0.036, 0.76, 6);
        bal.translate(bx, gzY + 1.04, bz);
        timberGeos.push(bal);
      }
    }
  }

  // Tiered Hexagonal Verdigris Copper & Snow-Mantled Roof + Brass Spire Finial
  const gzRoofBase = new THREE.ConeGeometry(4.45, 1.55, 6);
  gzRoofBase.translate(GAZEBO_CENTER_X, gzTopY + 0.85, GAZEBO_CENTER_Z);
  copperGeos.push(gzRoofBase);

  const gzRoofCupola = new THREE.ConeGeometry(1.75, 1.05, 6);
  gzRoofCupola.translate(GAZEBO_CENTER_X, gzTopY + 1.72, GAZEBO_CENTER_Z);
  copperGeos.push(gzRoofCupola);

  const gzRoofSnow = new THREE.ConeGeometry(4.25, 0.92, 6, 1, true);
  gzRoofSnow.translate(GAZEBO_CENTER_X, gzTopY + 0.92, GAZEBO_CENTER_Z);
  snowGeos.push(gzRoofSnow);

  const gzFinial = new THREE.ConeGeometry(0.12, 0.65, 8);
  gzFinial.translate(GAZEBO_CENTER_X, gzTopY + 2.48, GAZEBO_CENTER_Z);
  brassGeos.push(gzFinial);
  const gzOrb = new THREE.SphereGeometry(0.12, 8, 6);
  gzOrb.translate(GAZEBO_CENTER_X, gzTopY + 2.22, GAZEBO_CENTER_Z);
  brassGeos.push(gzOrb);

  // Gazebo interior timber potting bench & central hanging octagonal lantern
  const gzBench = new THREE.BoxGeometry(0.68, 0.1, 2.35);
  gzBench.translate(GAZEBO_CENTER_X - 2.35, gzY + 0.95, GAZEBO_CENTER_Z);
  timberGeos.push(gzBench);
  [-0.95, 0.95].forEach((bz) => {
    const leg = new THREE.BoxGeometry(0.48, 0.45, 0.12);
    leg.translate(GAZEBO_CENTER_X - 2.35, gzY + 0.72, GAZEBO_CENTER_Z + bz);
    timberGeos.push(leg);
  });
  const gzChain = new THREE.CylinderGeometry(0.015, 0.015, 1.35, 5);
  gzChain.translate(GAZEBO_CENTER_X, gzTopY - 0.1, GAZEBO_CENTER_Z);
  ironGeos.push(gzChain);
  addCagedLantern(GAZEBO_CENTER_X, gzTopY - 0.85, GAZEBO_CENTER_Z, 1.25);
  haloPoints.push({ pos: [GAZEBO_CENTER_X, gzTopY - 0.85, GAZEBO_CENTER_Z], size: 2.8, phase: 2.9 });

  // ============================================================================
  // 4. EAST TARN SPUR, MOONLIT STREAM, WATERFALL & HUMPBACK FOOTBRIDGE
  // ============================================================================
  buildRibbonBed(36, (t) => {
    const x = THREE.MathUtils.lerp(5.4, 30.6, t);
    const z = tarnSpurCenterZ(x);
    const dz = (tarnSpurCenterZ(x + 0.5) - z) / 0.5;
    const len = Math.hypot(1, dz);
    return { x, z, hw: 1.32, dirX: 1 / len, dirZ: dz / len };
  });
  for (let i = 0; i < 30; i++) {
    const t = (i + 0.3) / 30;
    const sx = THREE.MathUtils.lerp(5.8, 30.2, t);
    if (Math.abs(sx - BRIDGE_CENTER_X) < 3.6) continue; // Arch bridge spans stream directly!
    const sz = tarnSpurCenterZ(sx) + ((i % 2) - 0.5) * 0.34;
    const sy = groundOuterY(sx, sz);
    const slab = makeBeveledFlagstone(1.15 + (i % 3) * 0.18, 0.92 + (i % 2) * 0.16, 0.1, 40 + i * 1.91);
    slab.rotateY(-0.52 + ((i % 4) - 1.5) * 0.08);
    slab.translate(sx, sy + 0.02, sz);
    pavingGeos.push(slab);
  }

  // Animated Moonlit Woodland Stream Ribbon (z = -65.5..-27.5)
  const streamUniforms = { uTime: { value: 0 }, uNight: { value: 0.35 } };
  const streamMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#13303c'),
    emissive: new THREE.Color('#0c2734'),
    emissiveIntensity: 0.24,
    roughness: 0.05,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 2.2,
    transparent: true,
    opacity: 0.9,
  });
  streamMat.customProgramCacheKey = () => 'woodland_stream_flow';
  streamMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = streamUniforms.uTime;
    shader.vertexShader =
      `uniform float uTime;\nvarying vec2 vStreamUv;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vStreamUv = uv;
         transformed.y += sin(uv.y * 28.0 - uTime * 3.1 + uv.x * 5.0) * 0.012;`,
      );
    shader.fragmentShader =
      `uniform float uTime;\nvarying vec2 vStreamUv;\n` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float flowA = sin(vStreamUv.y * 42.0 - uTime * 3.8 + sin(vStreamUv.x * 8.0));
         float flowB = sin(vStreamUv.y * 65.0 - uTime * 5.2 - vStreamUv.x * 9.0);
         float foam = smoothstep(0.55, 0.96, (flowA + flowB) * 0.35 + 0.4) * (1.0 - abs(vStreamUv.x - 0.5) * 1.3);
         diffuseColor.rgb += vec3(0.24, 0.38, 0.44) * foam * 0.45;`,
      );
  };

  const stSegs = 44;
  const stPos: number[] = [];
  const stUv: number[] = [];
  const stIdx: number[] = [];
  for (let i = 0; i <= stSegs; i++) {
    const t = i / stSegs;
    const z = THREE.MathUtils.lerp(-65.0, -27.2, t);
    const cx = streamCenterX(z);
    const hw = 1.45 + Math.sin(t * 14.0) * 0.25 + (t > 0.78 ? (t - 0.78) * 6.5 : 0);
    const wy = -3.32 + Math.max(0, (-z - 52.0) * 0.06);
    stPos.push(cx - hw, wy, z, cx + hw, wy, z);
    stUv.push(0, t, 1, t);
    if (i < stSegs) {
      const b = i * 2;
      stIdx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
  }
  const streamGeo = new THREE.BufferGeometry();
  streamGeo.setAttribute('position', new THREE.Float32BufferAttribute(stPos, 3));
  streamGeo.setAttribute('uv', new THREE.Float32BufferAttribute(stUv, 2));
  streamGeo.setIndex(stIdx);
  streamGeo.computeVertexNormals();
  group.add(new THREE.Mesh(streamGeo, streamMat));

  // Rocky Moss-Capped Waterfall Cascade Outcrop at Stream Head (21.1, -65.0)
  const cascX = streamCenterX(-65.0);
  const cascZ = -65.0;
  const cascY = groundOuterY(cascX, cascZ);
  [
    [-1.4, 0.5, 0, 1.5],
    [1.45, 0.6, 0.1, 1.4],
    [0.0, 1.35, -1.15, 1.9],
    [-0.95, 1.15, -0.8, 1.35],
    [0.95, 1.18, -0.85, 1.35],
  ].forEach(([ox, oy, oz, rad], rIdx) => {
    const rock = new THREE.DodecahedronGeometry(rad, 1);
    rock.scale(1.2, 0.88, 1.05);
    rock.rotateY(rIdx * 1.1);
    rock.translate(cascX + ox, cascY + oy, cascZ + oz);
    stoneGeos.push(rock);

    const rSnow = new THREE.SphereGeometry(rad * 0.72, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.55);
    rSnow.scale(1.25, 0.28, 1.0);
    rSnow.translate(cascX + ox, cascY + oy + rad * 0.62, cascZ + oz);
    snowGeos.push(rSnow);
  });
  const cascFall = new THREE.CylinderGeometry(0.95, 1.25, 1.95, 10, 1, true, -Math.PI * 0.35, Math.PI * 0.7);
  cascFall.translate(cascX, cascY + 0.75, cascZ - 0.15);
  group.add(new THREE.Mesh(cascFall, streamMat));

  // Crafted Arched Ashlar Stone & Timber Humpback Bridge spanning Stream at (20.0, -37.0)
  const brSlopeDz = (tarnSpurCenterZ(BRIDGE_CENTER_X + 0.5) - tarnSpurCenterZ(BRIDGE_CENTER_X - 0.5)) / 1.0;
  const brYaw = -Math.atan(brSlopeDz);
  const cosBr = Math.cos(brYaw);
  const sinBr = Math.sin(brYaw);
  const brY = -3.32;
  const brWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
    BRIDGE_CENTER_X + lx * cosBr + lz * sinBr,
    brY + ly,
    BRIDGE_CENTER_Z - lx * sinBr + lz * cosBr,
  ];

  // Bridge stone abutments, wing walls & arched masonry rib parapets
  [-3.35, 3.35].forEach((ax, aIdx) => {
    const abut = new THREE.BoxGeometry(1.65, 1.55, 2.95);
    abut.rotateY(brYaw);
    abut.translate(...brWorld(ax, 0.05, 0));
    stoneGeos.push(abut);

    [-1.48, 1.48].forEach((sz, sIdx) => {
      const bollardPier = new THREE.BoxGeometry(0.56, 1.15, 0.56);
      bollardPier.rotateY(brYaw);
      bollardPier.translate(...brWorld(ax + (aIdx === 0 ? -0.62 : 0.62), 0.42, sz));
      stoneGeos.push(bollardPier);

      const bollardCap = new THREE.BoxGeometry(0.68, 0.16, 0.68);
      bollardCap.rotateY(brYaw);
      bollardCap.translate(...brWorld(ax + (aIdx === 0 ? -0.62 : 0.62), 1.04, sz));
      stoneGeos.push(bollardCap);

      const bSnow = new THREE.SphereGeometry(0.32, 6, 4, 0, Math.PI * 2, 0, Math.PI * 0.55);
      bSnow.scale(1.0, 0.3, 1.0);
      bSnow.translate(...brWorld(ax + (aIdx === 0 ? -0.62 : 0.62), 1.13, sz));
      snowGeos.push(bSnow);
      void sIdx;
    });
  });

  const archSegs = 12;
  const bridgeSpan = 7.2;
  const bridgeHW = 1.28;
  for (let i = 0; i < archSegs; i++) {
    const t0 = i / archSegs - 0.5;
    const t1 = (i + 1) / archSegs - 0.5;
    const tm = (t0 + t1) * 0.5;
    const lx = tm * bridgeSpan;
    const archH = Math.cos(tm * Math.PI) * 1.15 + 0.18;
    const tiltZ = -Math.sin(tm * Math.PI) * 0.42;

    const plank = new THREE.BoxGeometry(bridgeSpan / archSegs + 0.04, 0.12, bridgeHW * 2);
    plank.rotateZ(tiltZ);
    plank.rotateY(brYaw);
    plank.translate(...brWorld(lx, archH, 0));
    timberGeos.push(plank);

    // Side ashlar arch voussoir curbs & snow dustings
    [-bridgeHW, bridgeHW].forEach((sz) => {
      const stoneArch = new THREE.BoxGeometry(bridgeSpan / archSegs + 0.05, 0.36, 0.24);
      stoneArch.rotateZ(tiltZ);
      stoneArch.rotateY(brYaw);
      stoneArch.translate(...brWorld(lx, archH - 0.05, sz));
      stoneGeos.push(stoneArch);

      if (i % 2 === 0) {
        const post = new THREE.CylinderGeometry(0.068, 0.078, 0.88, 6);
        post.translate(...brWorld(lx, archH + 0.45, sz));
        timberGeos.push(post);
      }
    });
  }
  // Curved bridge handrail cords & 4 brass bridge-approach post lanterns
  [-bridgeHW, bridgeHW].forEach((sz, sIdx) => {
    const railPts: THREE.Vector3[] = [];
    for (let k = 0; k <= 8; k++) {
      const tm = k / 8 - 0.5;
      const archH = Math.cos(tm * Math.PI) * 1.15 + 1.06;
      railPts.push(new THREE.Vector3(...brWorld(tm * bridgeSpan, archH, sz)));
    }
    timberGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts), 14, 0.048, 6, false));

    const endPostPos = brWorld(-bridgeSpan * 0.52, 0.92, sz);
    addCagedLantern(endPostPos[0], endPostPos[1] + 0.28, endPostPos[2], 0.88);
    haloPoints.push({ pos: [endPostPos[0], endPostPos[1] + 0.28, endPostPos[2]], size: 1.9, phase: 0.5 + sIdx });
  });

  // ============================================================================
  // 5. GRANITE CURB COBBLES & COURTYARD GATEWAY ARCHWAY & PATH LAMPS
  // ============================================================================
  const curbGeo = new THREE.DodecahedronGeometry(0.22, 1);
  const curbCount = 210;
  const curbMesh = new THREE.InstancedMesh(curbGeo, outerPavingMat, curbCount);
  const curbPalette = ['#7d827e', '#656b68', '#8d928e', '#565b59', '#949c9f'];
  const curbCol = new THREE.Color();
  const dummy = new THREE.Object3D();
  for (let i = 0; i < curbCount; i++) {
    let cx = 0;
    let cz = 0;
    if (i < 130) {
      const pairIdx = Math.floor(i / 2);
      const side = i % 2 === 0 ? -1 : 1;
      cz = -24.6 - (pairIdx / 64) * 82.8;
      if (Math.abs(cz - PLAZA_CENTER_Z) < 6.4) cz -= 12.8;
      cx = walkwayCenterX(cz) + side * (1.85 + (pairIdx % 3) * 0.06);
    } else if (i < 176) {
      const si = i - 130;
      const pairIdx = Math.floor(si / 2);
      const side = si % 2 === 0 ? -1 : 1;
      const st = (pairIdx + 0.2) / 23;
      cx = THREE.MathUtils.lerp(6.4, 29.8, st);
      if (Math.abs(cx - BRIDGE_CENTER_X) < 4.0) cx += 8.2;
      cz = tarnSpurCenterZ(cx) + side * 1.24;
    } else {
      const wi = i - 176;
      const pairIdx = Math.floor(wi / 2);
      const side = wi % 2 === 0 ? -1 : 1;
      const wt = (pairIdx + 0.2) / 17;
      cx = THREE.MathUtils.lerp(-6.2, -21.8, wt);
      cz = gazeboSpurCenterZ(cx) + side * 1.22;
    }
    const cy = groundOuterY(cx, cz);
    dummy.position.set(cx, cy + 0.06, cz);
    dummy.rotation.set(i * 0.4, i * 1.15, i * 0.3);
    dummy.scale.set(1.1 + (i % 3) * 0.18, 0.62 + (i % 2) * 0.14, 0.95 + (i % 4) * 0.12);
    dummy.updateMatrix();
    curbMesh.setMatrixAt(i, dummy.matrix);
    curbCol.set(curbPalette[i % curbPalette.length]);
    curbMesh.setColorAt(i, curbCol);
  }
  curbMesh.instanceMatrix.needsUpdate = true;
  if (curbMesh.instanceColor) curbMesh.instanceColor.needsUpdate = true;
  curbMesh.computeBoundingSphere();
  curbMesh.castShadow = true;
  curbMesh.receiveShadow = true;
  group.add(curbMesh);

  // Low Mossy Dry-Stone Courtyard Wall (wallR = 31.5) with Stepped Buttress Piers & Gate Gaps
  const wallR = 31.5;
  const segCount = 64;
  for (let i = 0; i < segCount; i++) {
    const a0 = (i / segCount) * Math.PI * 2;
    const a1 = ((i + 1) / segCount) * Math.PI * 2;
    const midA = (a0 + a1) * 0.5;
    const mx = Math.cos(midA) * wallR;
    const mz = Math.sin(midA) * wallR;

    const northDist = Math.abs(Math.atan2(Math.sin(midA - Math.PI * 1.5), Math.cos(midA - Math.PI * 1.5)));
    const tarnDist = Math.abs(Math.atan2(Math.sin(midA - 5.65), Math.cos(midA - 5.65)));
    const westDist = Math.abs(Math.atan2(Math.sin(midA - Math.PI * 1.22), Math.cos(midA - Math.PI * 1.22)));
    if (northDist < 0.19 || tarnDist < 0.16 || westDist < 0.15) continue;

    const p0x = Math.cos(a0) * wallR;
    const p0z = Math.sin(a0) * wallR;
    const p1x = Math.cos(a1) * wallR;
    const p1z = Math.sin(a1) * wallR;
    const segLen = Math.hypot(p1x - p0x, p1z - p0z);
    const yaw = Math.atan2(p1x - p0x, p1z - p0z);
    const wy = groundOuterY(mx, mz);

    const wallBlock = new THREE.BoxGeometry(0.72, 1.06, segLen + 0.1);
    wallBlock.rotateY(yaw);
    wallBlock.translate(mx, wy + 0.42, mz);
    stoneGeos.push(wallBlock);

    const coping = new THREE.BoxGeometry(0.88, 0.2, segLen + 0.14);
    coping.rotateY(yaw);
    coping.translate(mx, wy + 0.98, mz);
    stoneGeos.push(coping);

    // Periodic stepped ashlar buttress piers reinforcing the perimeter wall
    if (i % 8 === 0) {
      const pier = new THREE.BoxGeometry(1.12, 1.52, 1.12);
      pier.rotateY(yaw);
      pier.translate(mx, wy + 0.68, mz);
      stoneGeos.push(pier);

      const pierCap = new THREE.BoxGeometry(1.28, 0.2, 1.28);
      pierCap.rotateY(yaw);
      pierCap.translate(mx, wy + 1.5, mz);
      stoneGeos.push(pierCap);

      const pierSnow = new THREE.SphereGeometry(0.62, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.54);
      pierSnow.scale(1.05, 0.26, 1.05);
      pierSnow.translate(mx, wy + 1.6, mz);
      snowGeos.push(pierSnow);
    }

    if (i % 2 === 0) {
      const sCap = new THREE.SphereGeometry(0.46, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.56);
      sCap.scale(0.86, 0.28, (segLen * 0.88) / 0.92);
      sCap.rotateY(yaw);
      sCap.translate(mx, wy + 1.0, mz);
      snowGeos.push(sCap);
    }
    if (i % 3 === 0) {
      const bx = Math.cos(midA) * (wallR + 0.85);
      const bz = Math.sin(midA) * (wallR + 0.85);
      const by = groundOuterY(bx, bz);
      const wallDrift = new THREE.SphereGeometry(0.95, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.55);
      wallDrift.scale(0.92, 0.34, 1.65);
      wallDrift.rotateY(yaw);
      wallDrift.translate(bx, by - 0.04, bz);
      snowGeos.push(wallDrift);
    }
  }

  // Twin Ashlar Gate Pillars & Ornate Wrought-Iron Courtyard Entrance Archway (z = -31.2)
  const gateZ = -31.2;
  const gateY = groundOuterY(-3.7, gateZ);
  [-3.7, 3.7].forEach((gx, idx) => {
    const gy = groundOuterY(gx, gateZ);

    const base = new THREE.BoxGeometry(1.36, 0.42, 1.36);
    base.translate(gx, gy + 0.2, gateZ);
    stoneGeos.push(base);

    const shaft = new THREE.BoxGeometry(1.06, 2.75, 1.06);
    shaft.translate(gx, gy + 1.45, gateZ);
    stoneGeos.push(shaft);

    const cap = new THREE.BoxGeometry(1.28, 0.24, 1.28);
    cap.translate(gx, gy + 2.88, gateZ);
    stoneGeos.push(cap);

    const sDust = new THREE.SphereGeometry(0.68, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
    sDust.scale(1.08, 0.24, 1.08);
    sDust.translate(gx, gy + 2.98, gateZ);
    snowGeos.push(sDust);

    const gateDrift = new THREE.SphereGeometry(0.98, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.56);
    gateDrift.scale(1.25, 0.34, 1.05);
    gateDrift.translate(gx + (idx === 0 ? -0.95 : 0.95), gy - 0.03, gateZ - 0.16);
    snowGeos.push(gateDrift);

    const baseFlange = new THREE.CylinderGeometry(0.14, 0.2, 0.16, 6);
    baseFlange.translate(gx, gy + 3.08, gateZ);
    ironGeos.push(baseFlange);

    const neck = new THREE.CylinderGeometry(0.065, 0.095, 0.44, 6);
    neck.translate(gx, gy + 3.3, gateZ);
    ironGeos.push(neck);

    addCagedLantern(gx, gy + 3.68, gateZ, 1.25);
    haloPoints.push({ pos: [gx, gy + 3.68, gateZ], size: 2.75, phase: 0.7 + idx * 1.8 });
  });

  // Ornate Wrought-Iron & Brass Courtyard Entrance Archway spanning above Gate Pillars
  const archOuter = new THREE.TorusGeometry(3.7, 0.065, 6, 24, Math.PI);
  archOuter.translate(0, gateY + 2.9, gateZ);
  ironGeos.push(archOuter);
  const archInner = new THREE.TorusGeometry(3.25, 0.048, 6, 24, Math.PI);
  archInner.translate(0, gateY + 2.9, gateZ);
  ironGeos.push(archInner);
  for (let s = 1; s < 12; s++) {
    const a = (s / 12) * Math.PI;
    const spoke = new THREE.LineCurve3(
      new THREE.Vector3(Math.cos(a) * 3.25, gateY + 2.9 + Math.sin(a) * 3.25, gateZ),
      new THREE.Vector3(Math.cos(a) * 3.7, gateY + 2.9 + Math.sin(a) * 3.7, gateZ),
    );
    ironGeos.push(new THREE.TubeGeometry(spoke, 1, 0.028, 5, false));
  }
  const crestFinial = new THREE.OctahedronGeometry(0.28, 0);
  crestFinial.scale(0.85, 1.45, 0.4);
  crestFinial.translate(0, gateY + 6.85, gateZ);
  brassGeos.push(crestFinial);
  addCagedLantern(0, gateY + 5.72, gateZ, 1.18);
  haloPoints.push({ pos: [0, gateY + 5.72, gateZ], size: 2.65, phase: 3.1 });

  // 12 Wrought-Iron Gooseneck Shepherd's-Hook Path Lanterns along North Avenue & Tarn/Gazebo Spurs
  const walkLamps: [number, number][] = [
    [-2.4, -34.5],
    [4.4, -37.2],
    [-4.8, -46.5],
    [3.8, -50.2],
    [-4.9, -56.5],
    [2.4, -63.5],
    [-2.2, -73.0],
    [4.5, -83.5],
    [-4.6, -94.0],
    [2.5, -104.0],
    [13.8, -41.5],
    [-14.5, -44.2],
  ];
  walkLamps.forEach(([lx, lz], idx) => {
    const ly = groundOuterY(lx, lz);
    const plinth = new THREE.CylinderGeometry(0.11, 0.16, 0.3, 6);
    plinth.translate(lx, ly + 0.15, lz);
    ironGeos.push(plinth);

    const post = new THREE.CylinderGeometry(0.052, 0.082, 2.85, 6);
    post.translate(lx, ly + 1.56, lz);
    ironGeos.push(post);

    const dir = lx < 0 ? 1 : -1;
    const armX = lx + dir * 0.52;
    const hookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(lx, ly + 2.95, lz),
      new THREE.Vector3(lx + dir * 0.09, ly + 3.35, lz),
      new THREE.Vector3(lx + dir * 0.35, ly + 3.42, lz),
      new THREE.Vector3(armX, ly + 3.22, lz),
      new THREE.Vector3(armX, ly + 3.08, lz),
    ]);
    ironGeos.push(new THREE.TubeGeometry(hookCurve, 12, 0.028, 6, false));

    addCagedLantern(armX, ly + 2.75, lz, 1.02);
    haloPoints.push({ pos: [armX, ly + 2.75, lz], size: 2.35, phase: 2.1 + idx * 1.15 });
  });

  // ============================================================================
  // 6. EXPANDED MOONLIT WOODLAND TARN (38, -28, r=9.2) + PIER + ROWBOAT + FIREPIT
  // ============================================================================
  const tarnWaterY = -3.32;
  const tarnGeo = new THREE.CircleGeometry(TARN_RADIUS, 48);
  tarnGeo.rotateX(-Math.PI / 2);
  const tarnUniforms = {
    uTime: { value: 0 },
    uNight: { value: 0.35 },
  };
  const tarnMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#112933'),
    emissive: new THREE.Color('#0c2836'),
    emissiveIntensity: 0.26,
    roughness: 0.04,
    metalness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.025,
    reflectivity: 1.0,
    envMapIntensity: 2.4,
    transparent: true,
    opacity: 0.9,
  });
  tarnMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = tarnUniforms.uTime;
    shader.uniforms.uNight = tarnUniforms.uNight;
    shader.vertexShader =
      `uniform float uTime;\nvarying vec2 vTarnUv;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vTarnUv = position.xz;
         transformed.y += (sin(position.x * 2.1 + uTime * 1.4) * cos(position.z * 1.9 - uTime * 1.1) + sin((position.x - position.z) * 3.8 + uTime * 1.8) * 0.45) * 0.011;`,
      );
    shader.fragmentShader =
      `uniform float uTime;\nuniform float uNight;\nvarying vec2 vTarnUv;\n` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           float t1 = sin(vTarnUv.x * 3.4 + uTime * 1.2) * cos(vTarnUv.y * 3.2 - uTime * 1.0);
           float t2 = sin((vTarnUv.x + vTarnUv.y) * 5.2 - uTime * 1.6);
           float tarnCaustic = pow(clamp((t1 + t2) * 0.34 + 0.5, 0.0, 1.0), 3.0);
           float centerDepth = smoothstep(9.2, 2.2, length(vTarnUv));
           diffuseColor.rgb += vec3(0.06, 0.13, 0.18) * tarnCaustic * centerDepth;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           float rWave = sin(length(vTarnUv) * 8.0 - uTime * 2.1) * 0.5 + 0.5;
           float rCross = sin(vTarnUv.x * 12.0 + uTime * 1.7) * cos(vTarnUv.y * 11.0 - uTime * 1.5) * 0.5 + 0.5;
           roughnessFactor = clamp(roughnessFactor + (rWave * 0.6 + rCross * 0.4) * 0.032, 0.018, 0.18);`,
        );
  };
  const tarnMesh = new THREE.Mesh(tarnGeo, tarnMat);
  tarnMesh.position.set(TARN_CENTER_X, tarnWaterY, TARN_CENTER_Z);
  group.add(tarnMesh);

  // 44 Frosted Shoreline Boulders hugging the expanded Tarn
  const rimStoneGeo = new THREE.DodecahedronGeometry(0.62, 1);
  const rimStoneCount = 44;
  const rimStones = new THREE.InstancedMesh(rimStoneGeo, stoneWallMat, rimStoneCount);
  const rimSnow = new THREE.InstancedMesh(rimStoneGeo, lightSnowMat, rimStoneCount);
  for (let i = 0; i < rimStoneCount; i++) {
    const a = (i / rimStoneCount) * Math.PI * 2 + (i % 2) * 0.08;
    const rad = TARN_RADIUS - 0.15 + (i % 4) * 0.55;
    const rx = TARN_CENTER_X + Math.cos(a) * rad;
    const rz = TARN_CENTER_Z + Math.sin(a) * rad;
    const ry = groundOuterY(rx, rz);
    const sx = 0.8 + (i % 4) * 0.28;
    const sy = 0.5 + (i % 3) * 0.2;

    dummy.position.set(rx, ry + sy * 0.25, rz);
    dummy.rotation.set(i * 0.4, i * 1.2, 0);
    dummy.scale.set(sx, sy, sx * 0.85);
    dummy.updateMatrix();
    rimStones.setMatrixAt(i, dummy.matrix);

    dummy.position.set(rx, ry + sy * 0.46, rz);
    dummy.scale.set(sx * 0.82, sy * 0.48, sx * 0.72);
    dummy.updateMatrix();
    rimSnow.setMatrixAt(i, dummy.matrix);
  }
  rimStones.instanceMatrix.needsUpdate = true;
  rimStones.computeBoundingSphere();
  rimStones.castShadow = true;
  rimStones.receiveShadow = true;
  rimSnow.instanceMatrix.needsUpdate = true;
  rimSnow.computeBoundingSphere();
  rimSnow.receiveShadow = true;
  group.add(rimStones);
  group.add(rimSnow);

  // Crafted Timber Boat Pier / Jetty projecting onto Tarn SW Shore ((30.0, -25.4) -> (34.4, -26.6))
  const pierX = 32.0;
  const pierZ = -25.95;
  const pierYaw = 0.26;
  const pierY = tarnWaterY + 0.34;
  const cosP = Math.cos(pierYaw);
  const sinP = Math.sin(pierYaw);
  const pierWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
    pierX + lx * cosP + lz * sinP,
    pierY + ly,
    pierZ - lx * sinP + lz * cosP,
  ];
  [-2.2, 0.0, 2.2].forEach((px) => {
    [-0.78, 0.78].forEach((pz) => {
      const piling = new THREE.CylinderGeometry(0.11, 0.13, 1.55, 8);
      piling.translate(...pierWorld(px, -0.32, pz));
      timberGeos.push(piling);
    });
    const crossTie = new THREE.BoxGeometry(0.16, 0.14, 1.72);
    crossTie.rotateY(pierYaw);
    crossTie.translate(...pierWorld(px, -0.06, 0));
    timberGeos.push(crossTie);
  });
  for (let pl = 0; pl < 13; pl++) {
    const lx = THREE.MathUtils.lerp(-2.5, 2.5, pl / 12);
    const plank = new THREE.BoxGeometry(0.35, 0.075, 1.78);
    plank.rotateY(pierYaw);
    plank.translate(...pierWorld(lx, 0.04, 0));
    timberGeos.push(plank);
  }
  // Pier mooring bollard & dock lantern post
  const bollard = new THREE.CylinderGeometry(0.085, 0.105, 0.36, 8);
  bollard.translate(...pierWorld(2.2, 0.24, -0.68));
  brassGeos.push(bollard);
  const dockPost = new THREE.CylinderGeometry(0.065, 0.08, 2.15, 7);
  dockPost.translate(...pierWorld(2.2, 1.05, 0.68));
  timberGeos.push(dockPost);
  const dockLanternPos = pierWorld(2.2, 2.24, 0.68);
  addCagedLantern(dockLanternPos[0], dockLanternPos[1], dockLanternPos[2], 0.96);
  haloPoints.push({ pos: dockLanternPos, size: 2.35, phase: 4.1 });

  // Crafted Moored Clinker Wooden Rowboat / Skiff floating gently beside Pier
  const boatGroup = new THREE.Group();
  boatGroup.name = 'MooredWoodSkiff';
  boatGroup.position.set(35.4, tarnWaterY + 0.05, -24.8);
  boatGroup.rotation.y = 0.58;
  boatGroup.userData.dynamicAnim = true;

  const boatHullPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.55, 0.12),
    new THREE.Vector2(0.76, 0.42),
    new THREE.Vector2(0.68, 0.44),
    new THREE.Vector2(0.48, 0.16),
    new THREE.Vector2(0.0, 0.08),
  ];
  const boatHull = new THREE.LatheGeometry(boatHullPts, 16);
  boatHull.scale(0.85, 0.85, 2.15);
  boatGroup.add(new THREE.Mesh(boatHull, pineBarkMat));

  [-0.38, 0.38].forEach((tz) => {
    const thwart = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.065, 0.28), pineBarkMat);
    thwart.position.set(0, 0.3, tz);
    boatGroup.add(thwart);
  });
  [-1, 1].forEach((side) => {
    const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 1.85, 6), pineBarkMat);
    oar.rotation.x = Math.PI / 2;
    oar.rotation.z = side * 0.14;
    oar.position.set(side * 0.28, 0.36, 0.15);
    boatGroup.add(oar);
  });
  const prowSnow = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.5),
    lightSnowMat,
  );
  prowSnow.scale.set(0.95, 0.24, 1.45);
  prowSnow.position.set(0, 0.36, 1.05);
  boatGroup.add(prowSnow);
  group.add(boatGroup);

  // Crafted Stone Ember Brazier Firepit beside Tarn Bench (33.0, -21.8)
  const fpX = 33.0;
  const fpZ = -21.8;
  const fpY = groundOuterY(fpX, fpZ);
  for (let s = 0; s < 10; s++) {
    const sa = (s / 10) * Math.PI * 2;
    const fRock = new THREE.DodecahedronGeometry(0.24, 0);
    fRock.scale(1.15, 0.72, 0.95);
    fRock.translate(fpX + Math.cos(sa) * 0.74, fpY + 0.16, fpZ + Math.sin(sa) * 0.74);
    stoneGeos.push(fRock);
  }
  const brazierBowl = new THREE.CylinderGeometry(0.56, 0.34, 0.24, 10);
  brazierBowl.translate(fpX, fpY + 0.32, fpZ);
  ironGeos.push(brazierBowl);
  const emberBed = new THREE.Mesh(
    new THREE.SphereGeometry(0.48, 10, 6),
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ff6a1a'),
      emissive: new THREE.Color('#ff4d08'),
      emissiveIntensity: 1.9,
      roughness: 0.45,
    }),
  );
  emberBed.scale.set(1, 0.28, 1);
  emberBed.position.set(fpX, fpY + 0.42, fpZ);
  group.add(emberBed);
  haloPoints.push({ pos: [fpX, fpY + 0.65, fpZ], size: 2.95, phase: 1.75 });

  // ============================================================================
  // 7. SNOW-DUSTED ANCIENT WOODLAND STONE RUIN ARCHES & NORTHERN MONOLITH OVERLOOK
  // ============================================================================
  [
    { x: 18.0, z: -74.0, yaw: -0.45 },
    { x: -24.0, z: -76.0, yaw: 0.52 },
  ].forEach(({ x, z, yaw }, archIdx) => {
    const ry = groundOuterY(x, z);
    const cosR = Math.cos(yaw);
    const sinR = Math.sin(yaw);
    const rw = (lx: number, ly: number, lz: number): [number, number, number] => [
      x + lx * cosR + lz * sinR,
      ry + ly,
      z - lx * sinR + lz * cosR,
    ];
    [-1.85, 1.85].forEach((px) => {
      const plinth = new THREE.BoxGeometry(1.38, 0.56, 1.38);
      plinth.rotateY(yaw);
      plinth.translate(...rw(px, 0.24, 0));
      stoneGeos.push(plinth);

      const col = new THREE.BoxGeometry(0.98, 4.35, 0.98);
      col.rotateY(yaw);
      col.translate(...rw(px, 2.32, 0));
      stoneGeos.push(col);

      const capital = new THREE.BoxGeometry(1.28, 0.34, 1.28);
      capital.rotateY(yaw);
      capital.translate(...rw(px, 4.35, 0));
      stoneGeos.push(capital);
    });
    const rArch = new THREE.TorusGeometry(1.85, 0.36, 7, 18, Math.PI);
    rArch.rotateY(yaw);
    rArch.translate(...rw(0, 4.35, 0));
    stoneGeos.push(rArch);

    // Carved keystone block crowning the ruin arch
    const keystone = new THREE.BoxGeometry(0.54, 0.95, 0.86);
    keystone.rotateY(yaw);
    keystone.translate(...rw(0, 6.24, 0));
    stoneGeos.push(keystone);

    // Fallen mossy ashlar rubble blocks around base of ruins
    for (let rb = 0; rb < 5; rb++) {
      const rAng = rb * 1.25 + archIdx * 0.9;
      const rDist = 2.6 + (rb % 3) * 0.85;
      const rub = new THREE.BoxGeometry(0.65 + (rb % 2) * 0.3, 0.42, 0.52);
      rub.rotateY(rAng);
      rub.rotateZ((rb % 2 === 0 ? 1 : -1) * 0.14);
      rub.translate(...rw(Math.cos(rAng) * rDist, 0.18, Math.sin(rAng) * rDist));
      stoneGeos.push(rub);
    }

    const archSnow = new THREE.SphereGeometry(1.08, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.52);
    archSnow.scale(1.68, 0.28, 0.68);
    archSnow.rotateY(yaw);
    archSnow.translate(...rw(0, 6.32, 0));
    snowGeos.push(archSnow);
  });

  // Northern Standing-Stone Overlook Dais & Monolith Circle at North Avenue Terminus (z = -122)
  const ovX = walkwayCenterX(-122.0);
  const ovZ = -122.0;
  const ovY = groundOuterY(ovX, ovZ);
  const ovDaisA = new THREE.CylinderGeometry(5.1, 5.45, 0.24, 16);
  ovDaisA.translate(ovX, ovY + 0.08, ovZ);
  stoneGeos.push(ovDaisA);
  const ovDaisB = new THREE.CylinderGeometry(4.4, 4.55, 0.14, 16);
  ovDaisB.translate(ovX, ovY + 0.24, ovZ);
  pavingGeos.push(ovDaisB);

  for (let m = 0; m < 7; m++) {
    // Open southern arc so the North Avenue enters cleanly
    const a = THREE.MathUtils.lerp(Math.PI * 0.78, Math.PI * 2.22, m / 6);
    const mx = ovX + Math.cos(a) * 4.55;
    const mz = ovZ + Math.sin(a) * 4.55;
    const mh = 2.6 + (m % 3) * 0.95;
    const mono = new THREE.CylinderGeometry(0.32, 0.56, mh, 6);
    mono.scale(1.25, 1.0, 0.72);
    mono.rotateY(-a + Math.PI / 2);
    mono.rotateZ(((m % 2) - 0.5) * 0.09);
    mono.translate(mx, ovY + mh * 0.48, mz);
    stoneGeos.push(mono);

    const mSnow = new THREE.SphereGeometry(0.36, 6, 4, 0, Math.PI * 2, 0, Math.PI * 0.55);
    mSnow.scale(1.15, 0.36, 0.72);
    mSnow.rotateY(-a + Math.PI / 2);
    mSnow.translate(mx, ovY + mh * 0.96, mz);
    snowGeos.push(mSnow);
  }
  // Twin flanking overlook lantern plinths welcoming travelers to the mountain vista
  [-2.6, 2.6].forEach((ox, oIdx) => {
    const lx = ovX + ox;
    const lz = ovZ + 4.35;
    const ly = groundOuterY(lx, lz);
    const plinth = new THREE.BoxGeometry(0.76, 1.25, 0.76);
    plinth.translate(lx, ly + 0.62, lz);
    stoneGeos.push(plinth);
    addCagedLantern(lx, ly + 1.56, lz, 1.12);
    haloPoints.push({ pos: [lx, ly + 1.56, lz], size: 2.55, phase: 1.9 + oIdx * 2.1 });
  });

  // Merge static batches by material (with shadow casting on exterior stonework & metalwork)
  const mergedStone = safeMerge(stoneGeos);
  if (mergedStone) {
    const m = new THREE.Mesh(mergedStone, stoneWallMat);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  const mergedPaving = safeMerge(pavingGeos);
  if (mergedPaving) {
    const pm = new THREE.Mesh(mergedPaving, outerPavingMat);
    pm.castShadow = true;
    pm.receiveShadow = true;
    group.add(pm);
  }
  const mergedTimber = safeMerge(timberGeos);
  if (mergedTimber) {
    const tm = new THREE.Mesh(mergedTimber, pineBarkMat);
    tm.castShadow = true;
    tm.receiveShadow = true;
    group.add(tm);
  }
  const mergedCopper = safeMerge(copperGeos);
  if (mergedCopper) {
    const cm = new THREE.Mesh(mergedCopper, verdigrisCopperMat);
    cm.castShadow = true;
    cm.receiveShadow = true;
    group.add(cm);
  }
  const mergedIce = safeMerge(iceGeos);
  if (mergedIce) group.add(new THREE.Mesh(mergedIce, iceMat));
  const mergedIron = safeMerge(ironGeos);
  if (mergedIron) {
    const im = new THREE.Mesh(mergedIron, ironMat);
    im.castShadow = true;
    im.receiveShadow = true;
    group.add(im);
  }
  const mergedBrass = safeMerge(brassGeos);
  if (mergedBrass) group.add(new THREE.Mesh(mergedBrass, brassMat));
  const mergedGlow = safeMerge(glowGeos);
  if (mergedGlow) group.add(new THREE.Mesh(mergedGlow, lanternGlowMat));
  const mergedGlass = safeMerge(glassGeos);
  if (mergedGlass) {
    const resolvedGlassMat =
      glassMat ??
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#ffe8bf'),
        roughness: 0.08,
        metalness: 0.02,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      });
    const gm = new THREE.Mesh(mergedGlass, resolvedGlassMat);
    gm.renderOrder = 8;
    group.add(gm);
  }
  const mergedSnow = safeMerge(snowGeos);
  if (mergedSnow) group.add(new THREE.Mesh(mergedSnow, lightSnowMat));

  // ============================================================================
  // 8. EXPANDED FROSTED WOODLAND SHRUBS (180), MOSSY LOGS (60), MUSHROOMS (160)
  // ============================================================================
  const clearFeature = (x: number, z: number): [number, number] => {
    let fx = x;
    let fz = z;
    if (fz < -22 && fz > -112 && Math.abs(fx - walkwayCenterX(fz)) < 3.6) {
      fx += fx >= walkwayCenterX(fz) ? 3.8 : -3.8;
    }
    if (Math.hypot(fx - PLAZA_CENTER_X, fz - PLAZA_CENTER_Z) < 8.6) {
      fx += fx >= 0 ? 8.8 : -8.8;
    }
    if (Math.hypot(fx - GAZEBO_CENTER_X, fz - GAZEBO_CENTER_Z) < 6.4) {
      fz -= 6.8;
    }
    if (Math.hypot(fx - TARN_CENTER_X, fz - TARN_CENTER_Z) < TARN_RADIUS + 1.2) {
      fx -= TARN_RADIUS + 1.8;
    }
    if (fz < -26 && fz > -67 && Math.abs(fx - streamCenterX(fz)) < 2.8) {
      fx -= 3.4;
    }
    return [fx, fz];
  };

  const shrubGeo = buildFrostedShrubGeometry();
  const shrubUniforms = { uTime: { value: 0 }, uAmp: { value: 1 } };
  const shrubMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });
  shrubMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shrubUniforms.uTime;
    shader.uniforms.uAmp = shrubUniforms.uAmp;
    shader.vertexShader =
      `uniform float uTime;\nuniform float uAmp;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec3 iOrig = vec3(0.0);
         #ifdef USE_INSTANCING
           iOrig = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
         #endif
         float h = clamp(position.y, 0.0, 0.7);
         transformed.x += sin(uTime * 1.4 + iOrig.x * 0.5 + iOrig.z * 0.4) * 0.045 * uAmp * h;`,
      );
  };
  const shrubCount = 180;
  const shrubMesh = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubCount);
  const shrubColors = ['#ffffff', '#dcebe2', '#e9f2ee', '#cde0d6'];
  const cTmp = new THREE.Color();
  for (let i = 0; i < shrubCount; i++) {
    const a = ((i * 1.6180339) % 1) * Math.PI * 2;
    const rad = 26.5 + ((i * 37) % 150) * 0.56;
    const [sx, sz] = clearFeature(Math.cos(a) * rad, Math.sin(a) * rad);
    const sy = groundOuterY(sx, sz);
    const sc = 0.85 + (i % 5) * 0.18;

    dummy.position.set(sx, sy - 0.04, sz);
    dummy.rotation.set(0, i * 1.37, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    shrubMesh.setMatrixAt(i, dummy.matrix);
    cTmp.set(shrubColors[i % shrubColors.length]);
    shrubMesh.setColorAt(i, cTmp);
  }
  shrubMesh.instanceMatrix.needsUpdate = true;
  if (shrubMesh.instanceColor) shrubMesh.instanceColor.needsUpdate = true;
  shrubMesh.computeBoundingSphere();
  group.add(shrubMesh);

  // 60 Fallen Mossy Forest Logs
  const logGeo = new THREE.CylinderGeometry(0.22, 0.28, 2.4, 8);
  logGeo.rotateZ(Math.PI / 2);
  const logCount = 60;
  const logsMesh = new THREE.InstancedMesh(logGeo, pineBarkMat, logCount);
  const logSnowGeo = new THREE.CylinderGeometry(0.15, 0.17, 1.95, 6);
  logSnowGeo.scale(1, 1, 0.4);
  logSnowGeo.rotateZ(Math.PI / 2);
  const logSnowMesh = new THREE.InstancedMesh(logSnowGeo, lightSnowMat, logCount);

  for (let i = 0; i < logCount; i++) {
    const a = (i / logCount) * Math.PI * 2 + 0.22;
    const rad = 28.5 + (i % 7) * 11.5;
    const [lx, lz] = clearFeature(Math.cos(a) * rad, Math.sin(a) * rad);
    const ly = groundOuterY(lx, lz);
    const yaw = i * 1.13;
    const sc = 0.85 + (i % 3) * 0.3;

    dummy.position.set(lx, ly + 0.14 * sc, lz);
    dummy.rotation.set(0, yaw, ((i % 2) - 0.5) * 0.08);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    logsMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx, ly + 0.28 * sc, lz);
    dummy.updateMatrix();
    logSnowMesh.setMatrixAt(i, dummy.matrix);
  }
  logsMesh.instanceMatrix.needsUpdate = true;
  logsMesh.computeBoundingSphere();
  logSnowMesh.instanceMatrix.needsUpdate = true;
  logSnowMesh.computeBoundingSphere();
  group.add(logsMesh);
  group.add(logSnowMesh);

  // 160 Bioluminescent Twilight Woodland Mushrooms across Extended Grounds
  const outShroomStemGeo = new THREE.CylinderGeometry(0.03, 0.045, 0.22, 6);
  outShroomStemGeo.translate(0, 0.11, 0);
  const outShroomStemMat = new THREE.MeshStandardMaterial({ color: '#d8ceb2', roughness: 0.78 });

  const outShroomCapGeo = new THREE.SphereGeometry(0.105, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.6);
  outShroomCapGeo.translate(0, 0.21, 0);
  const outShroomCapMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#66cfb8'),
    emissive: new THREE.Color('#4fd8be'),
    emissiveIntensity: 0.75,
    roughness: 0.35,
  });

  const outShroomCount = 160;
  const outShroomStems = new THREE.InstancedMesh(outShroomStemGeo, outShroomStemMat, outShroomCount);
  const outShroomCaps = new THREE.InstancedMesh(outShroomCapGeo, outShroomCapMat, outShroomCount);
  const outCapPalette = ['#72e3c8', '#f0b65e', '#76c5ee', '#b2df7a'];

  for (let i = 0; i < outShroomCount; i++) {
    const clusterIdx = Math.floor(i / 4);
    const clusterAngle = (clusterIdx / 40) * Math.PI * 2 + 0.15;
    const clusterR = 27.5 + (clusterIdx % 6) * 11.2;
    let cx = Math.cos(clusterAngle) * clusterR;
    let cz = Math.sin(clusterAngle) * clusterR;
    if (clusterIdx < 6) {
      cx = TARN_CENTER_X + Math.cos(i * 0.9) * (TARN_RADIUS + 0.85);
      cz = TARN_CENTER_Z + Math.sin(i * 0.9) * (TARN_RADIUS + 0.85);
    } else {
      [cx, cz] = clearFeature(cx, cz);
    }
    const localA = (i % 4) * 1.65 + clusterIdx;
    const localR = 0.24 + (i % 3) * 0.18;
    const mx = cx + Math.cos(localA) * localR;
    const mz = cz + Math.sin(localA) * localR;
    const my = groundOuterY(mx, mz);
    const sc = 0.8 + (i % 4) * 0.26;

    dummy.position.set(mx, my - 0.01, mz);
    dummy.rotation.set(((i % 3) - 1) * 0.12, localA, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    outShroomStems.setMatrixAt(i, dummy.matrix);
    outShroomCaps.setMatrixAt(i, dummy.matrix);

    cTmp.set(outCapPalette[i % outCapPalette.length]);
    outShroomCaps.setColorAt(i, cTmp);
  }
  outShroomStems.instanceMatrix.needsUpdate = true;
  outShroomStems.computeBoundingSphere();
  outShroomCaps.instanceMatrix.needsUpdate = true;
  if (outShroomCaps.instanceColor) outShroomCaps.instanceColor.needsUpdate = true;
  outShroomCaps.computeBoundingSphere();
  group.add(outShroomStems);
  group.add(outShroomCaps);

  // ============================================================================
  // 9. DISTANT EERIE PROCEDURAL ALPINE MOUNTAIN RANGE RING (r = 188..535)
  // ============================================================================
  const mountainRange = buildAlpineMountainRange(textures, groundOuterY);
  group.add(mountainRange.group);

  group.traverse((obj) => {
    if (obj.userData.dynamicAnim) return;
    obj.updateMatrix();
    obj.matrixAutoUpdate = false;
  });

  return {
    group,
    haloPoints,
    update: (elapsed: number, windPhase: number, windSway: number, nightFactor: number) => {
      shrubUniforms.uTime.value = windPhase;
      shrubUniforms.uAmp.value = windSway;
      tarnUniforms.uTime.value = elapsed;
      tarnUniforms.uNight.value = nightFactor;
      streamUniforms.uTime.value = elapsed;
      streamUniforms.uNight.value = nightFactor;
      mountainRange.update(elapsed, nightFactor);
      tarnMat.emissiveIntensity = 0.08 + nightFactor * 0.34;
      streamMat.emissiveIntensity = 0.08 + nightFactor * 0.3;
      outShroomCapMat.emissiveIntensity = 0.25 + nightFactor * 1.15 + Math.sin(elapsed * 1.65) * 0.09;

      // Subtle moored rowboat water-bobbing animation
      boatGroup.position.y = tarnWaterY + 0.05 + Math.sin(elapsed * 1.35) * 0.032;
      boatGroup.rotation.z = Math.sin(elapsed * 1.05 + 0.4) * 0.028;
      boatGroup.rotation.x = Math.cos(elapsed * 0.92) * 0.018;
    },
  };
}
