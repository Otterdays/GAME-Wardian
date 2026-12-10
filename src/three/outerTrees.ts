import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  GAZEBO_CENTER_X,
  GAZEBO_CENTER_Z,
  gazeboSpurCenterZ,
  PLAZA_CENTER_X,
  PLAZA_CENTER_Z,
  streamCenterX,
  TARN_CENTER_X,
  TARN_CENTER_Z,
  TARN_RADIUS,
  tarnSpurCenterZ,
  walkwayCenterX,
} from './outerSanctuary';
import type { ProceduralTextureSet } from './textures';

export interface OuterTreesAssembly {
  group: THREE.Group;
  pineBarkMat: THREE.MeshStandardMaterial;
  update: (windPhase: number, windSway: number) => void;
}

function createRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function prepGeo(geo: THREE.BufferGeometry, ensureColor = false): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (!g.attributes.normal) g.computeVertexNormals();
  const count = g.attributes.position.count;
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (ensureColor && !g.attributes.color) {
    const arr = new Float32Array(count * 3);
    arr.fill(1);
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  }
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv' && (!ensureColor || attr !== 'color')) {
      g.deleteAttribute(attr);
    }
  }
  return g;
}

function mergeParts(parts: THREE.BufferGeometry[], withColor = false): THREE.BufferGeometry {
  const prepped = parts.map((p) => prepGeo(p, withColor));
  const merged = prepped.length === 1 ? prepped[0] : mergeGeometries(prepped, false);
  if (prepped.length > 1) prepped.forEach((p) => p.dispose());
  return merged;
}

/**
 * Builds a tapered organic trunk or curved limb along a CatmullRomCurve3 with flared root buttresses if flared=true.
 */
function buildTaperedBranchTube(
  curve: THREE.CatmullRomCurve3,
  tubularSegments: number,
  radialSegments: number,
  rStart: number,
  rEnd: number,
  rootFlare = 0,
  uvScaleV = 2.5,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const vertex = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, pt);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const baseR = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.82));
    const flareFactor = rootFlare > 0 ? Math.exp(-t * 9.0) * rootFlare : 0;

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const sin = Math.sin(theta);
      const cos = -Math.cos(theta);

      // 5-lobe buttress root fluting near base
      const lobe = flareFactor * (0.55 + 0.45 * Math.cos(theta * 5.0 + t * 1.8));
      const r = baseR + lobe;

      normal.x = cos * N.x + sin * B.x;
      normal.y = cos * N.y + sin * B.y;
      normal.z = cos * N.z + sin * B.z;
      normal.normalize();

      vertex.x = pt.x + r * normal.x;
      vertex.y = pt.y + r * normal.y;
      vertex.z = pt.z + r * normal.z;

      positions.push(vertex.x, vertex.y, vertex.z);
      normals.push(normal.x, normal.y, normal.z);
      uvs.push(u, t * uvScaleV);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * (radialSegments + 1) + j;
      const b = (i + 1) * (radialSegments + 1) + j;
      const c = (i + 1) * (radialSegments + 1) + (j + 1);
      const d = i * (radialSegments + 1) + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single drooping scalloped evergreen bough spray (with upper ridged spine + flared drooping side needles + tip)
 * and per-vertex colors blending dark core shadow, deep pine green, and natural patchy light frost on top ridges.
 */
function buildDroopingSpruceBough(
  length: number,
  width: number,
  droop: number,
  yaw: number,
  liftAngle: number,
  originY: number,
  seed: number,
): THREE.BufferGeometry {
  const rand = createRng(seed);
  const segs = 5;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cShadow = new THREE.Color('#0c1710');
  const cPine = new THREE.Color('#1a3422');
  const cSpruce = new THREE.Color('#23422f');
  const cFrost = new THREE.Color('#c6d8e3');
  const tmpCol = new THREE.Color();

  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  // Each longitudinal ring has 4 verts around the cross-section: top-ridge, right-spray, bottom-keel, left-spray
  for (let s = 0; s <= segs; s++) {
    const t = s / segs;
    const reach = t * length;
    const archY = originY + Math.sin(liftAngle) * reach - droop * Math.pow(t, 1.65) + Math.pow(t, 3.2) * 0.14;
    const scallop = 1.0 + Math.sin(t * Math.PI * 3.0 + seed) * 0.18;
    const halfW = width * Math.sin(Math.pow(t, 0.58) * Math.PI * 0.92) * scallop + 0.02 * (1 - t);
    const thicknessTop = (1 - t * 0.85) * 0.16;
    const thicknessBot = (1 - t * 0.78) * 0.12;

    const cx = cosY * reach;
    const cz = sinY * reach;
    const rx = -sinY;
    const rz = cosY;

    const ringPts: [number, number, number, number][] = [
      [cx, archY + thicknessTop, cz, 1.0],
      [cx + rx * halfW, archY - thicknessTop * 0.25, cz + rz * halfW, 0.55],
      [cx, archY - thicknessBot, cz, 0.0],
      [cx - rx * halfW, archY - thicknessTop * 0.25, cz - rz * halfW, 0.55],
    ];

    const snowPatch = THREE.MathUtils.clamp((rand() * 0.45 + 0.35) * smoothstep(0.18, 0.85, t), 0, 1);

    for (let k = 0; k < 4; k++) {
      const [px, py, pz, topMask] = ringPts[k];
      positions.push(px, py, pz);
      uvs.push(k * 0.25, t);

      tmpCol.copy(cShadow).lerp(seed % 2 === 0 ? cPine : cSpruce, smoothstep(0.0, 0.42, t));
      if (topMask > 0.4) {
        const frostAmt = topMask * snowPatch * (k === 0 ? 0.88 : 0.48);
        tmpCol.lerp(cFrost, frostAmt);
      } else {
        tmpCol.multiplyScalar(0.75);
      }
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
  }

  for (let s = 0; s < segs; s++) {
    const row = s * 4;
    const next = (s + 1) * 4;
    for (let k = 0; k < 4; k++) {
      const kn = (k + 1) % 4;
      indices.push(row + k, next + k, next + kn);
      indices.push(row + k, next + kn, row + kn);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Builds an organic layered Highland Norway Spruce crown (8 radiating bough whorls + spire tip, zero geometric cones).
 */
function buildSpruceCrownGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rand = createRng(9041);

  const tierCount = 8;
  for (let tier = 0; tier < tierCount; tier++) {
    const frac = tier / (tierCount - 1);
    const originY = 1.45 + frac * 5.7;
    const boughCount = Math.max(4, Math.round(8 - frac * 3.8));
    const baseLen = THREE.MathUtils.lerp(2.15, 0.56, Math.pow(frac, 0.82));
    const baseWidth = THREE.MathUtils.lerp(0.68, 0.24, frac);
    const droop = THREE.MathUtils.lerp(0.68, 0.12, frac);
    const liftAngle = THREE.MathUtils.lerp(-0.08, 0.34, frac);

    for (let b = 0; b < boughCount; b++) {
      const yaw = (b / boughCount) * Math.PI * 2 + tier * 0.61 + (rand() - 0.5) * 0.28;
      const len = baseLen * (0.86 + rand() * 0.28);
      const w = baseWidth * (0.88 + rand() * 0.24);
      parts.push(buildDroopingSpruceBough(len, w, droop, yaw, liftAngle, originY, tier * 97 + b * 17));

      if (tier < 5 && b % 2 === 0) {
        parts.push(
          buildDroopingSpruceBough(
            len * 0.72,
            w * 0.78,
            droop * 0.85,
            yaw + 0.34,
            liftAngle - 0.1,
            originY - 0.28,
            tier * 131 + b * 29,
          ),
        );
      }
    }
  }

  for (let s = 0; s < 4; s++) {
    parts.push(
      buildDroopingSpruceBough(0.55, 0.16, 0.04, (s / 4) * Math.PI * 2, 1.05, 7.15, 800 + s),
    );
  }

  return mergeParts(parts, true);
}

/**
 * Builds an asymmetric wind-swept Scots Pine foliage pad (organic layered flattened needle cushions with frosty upper crest).
 */
function buildPineNeedleCluster(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, seed: number): THREE.BufferGeometry {
  const rand = createRng(seed);
  const clusterParts: THREE.BufferGeometry[] = [];
  const subPuffs = 4;

  for (let p = 0; p < subPuffs; p++) {
    const puff = new THREE.DodecahedronGeometry(1, 1);
    const ox = (rand() - 0.5) * rx * 0.75;
    const oz = (rand() - 0.5) * rz * 0.75;
    const oy = (p === 0 ? 0.18 : -0.05) * ry;
    const sx = rx * (0.58 + rand() * 0.36);
    const sy = ry * (0.52 + rand() * 0.28);
    const sz = rz * (0.58 + rand() * 0.36);

    const pos = puff.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const cDeep = new THREE.Color('#0f2015');
    const cMid = new THREE.Color('#1d3b27');
    const cFrost = new THREE.Color('#bdd1dc');
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      let vx = pos.getX(i);
      let vy = pos.getY(i);
      let vz = pos.getZ(i);
      const jitter = 0.88 + 0.24 * Math.sin(vx * 5.2 + seed) * Math.cos(vz * 4.8 + p);
      vx = cx + ox + vx * sx * jitter;
      vy = cy + oy + vy * sy * (vy < 0 ? 0.55 : 1.05);
      vz = cz + oz + vz * sz * jitter;
      pos.setXYZ(i, vx, vy, vz);

      const heightNorm = smoothstep(cy + oy - sy * 0.35, cy + oy + sy * 0.85, vy);
      tmp.copy(cDeep).lerp(cMid, heightNorm);
      if (heightNorm > 0.58) {
        tmp.lerp(cFrost, (heightNorm - 0.58) * 1.45);
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    puff.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    puff.computeVertexNormals();
    clusterParts.push(puff);
  }

  return mergeParts(clusterParts, true);
}

/**
 * Builds a complete wind-swept Scots Pine variant (sinuous forked trunk + 4 layered needle pads).
 */
function buildScotsPineVariant(variantSeed: number): {
  trunkGeo: THREE.BufferGeometry;
  crownGeo: THREE.BufferGeometry;
} {
  const rand = createRng(variantSeed);
  const leanX = (rand() - 0.5) * 1.1;
  const leanZ = (rand() - 0.5) * 1.1;

  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.25, 1.8, leanZ * 0.2),
    new THREE.Vector3(leanX * 0.62, 3.8, leanZ * 0.55),
    new THREE.Vector3(leanX * 0.95, 5.7, leanZ * 0.82),
    new THREE.Vector3(leanX * 1.15, 6.85, leanZ * 0.96),
  ]);
  const trunkParts: THREE.BufferGeometry[] = [
    buildTaperedBranchTube(trunkCurve, 12, 8, 0.26, 0.055, 0.18, 4.0),
  ];

  const crownParts: THREE.BufferGeometry[] = [];
  crownParts.push(
    buildPineNeedleCluster(leanX * 1.15, 7.05, leanZ * 0.96, 1.65, 0.72, 1.55, variantSeed + 11),
  );

  for (let b = 0; b < 3; b++) {
    const startT = 0.54 + b * 0.14;
    const basePt = trunkCurve.getPointAt(startT);
    const ang = b * 2.15 + rand() * 0.5;
    const reach = 1.45 + rand() * 0.75;
    const tipX = basePt.x + Math.cos(ang) * reach;
    const tipZ = basePt.z + Math.sin(ang) * reach;
    const tipY = basePt.y + 0.85 + rand() * 0.45;

    const limbCurve = new THREE.CatmullRomCurve3([
      basePt.clone(),
      new THREE.Vector3(
        THREE.MathUtils.lerp(basePt.x, tipX, 0.52),
        basePt.y + 0.25,
        THREE.MathUtils.lerp(basePt.z, tipZ, 0.52),
      ),
      new THREE.Vector3(tipX, tipY, tipZ),
    ]);
    trunkParts.push(buildTaperedBranchTube(limbCurve, 6, 6, 0.095, 0.025, 0, 1.5));
    crownParts.push(buildPineNeedleCluster(tipX, tipY + 0.18, tipZ, 1.15, 0.52, 1.05, variantSeed + 40 + b * 19));
  }

  return {
    trunkGeo: mergeParts(trunkParts, false),
    crownGeo: mergeParts(crownParts, true),
  };
}

/**
 * Builds an expressive sinuous Winter Silver Birch skeleton (curved trunk + primary/secondary forked twigs)
 * plus delicate frosted winter twig/catkin tufts on upper branch tips.
 */
function buildBirchVariant(variantSeed: number): {
  barkGeo: THREE.BufferGeometry;
  twigTuftGeo: THREE.BufferGeometry;
} {
  const rand = createRng(variantSeed);
  const barkParts: THREE.BufferGeometry[] = [];
  const tuftParts: THREE.BufferGeometry[] = [];

  const bendX = (rand() - 0.5) * 0.85;
  const bendZ = (rand() - 0.5) * 0.85;
  const mainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(bendX * 0.28, 1.45, bendZ * 0.25),
    new THREE.Vector3(bendX * 0.72, 3.1, bendZ * 0.62),
    new THREE.Vector3(bendX * 1.05, 4.7, bendZ * 0.95),
    new THREE.Vector3(bendX * 1.18, 5.95, bendZ * 1.1),
  ]);
  barkParts.push(buildTaperedBranchTube(mainCurve, 12, 8, 0.15, 0.028, 0.1, 4.5));

  if (variantSeed % 2 === 0) {
    const twinAng = rand() * Math.PI * 2;
    const tx = Math.cos(twinAng) * 0.65;
    const tz = Math.sin(twinAng) * 0.65;
    const twinCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(twinAng) * 0.08, 0, Math.sin(twinAng) * 0.08),
      new THREE.Vector3(tx * 0.45, 1.6, tz * 0.45),
      new THREE.Vector3(tx * 0.9, 3.3, tz * 0.9),
      new THREE.Vector3(tx * 1.15, 4.75, tz * 1.15),
    ]);
    barkParts.push(buildTaperedBranchTube(twinCurve, 9, 6, 0.09, 0.018, 0.04, 3.5));
  }

  for (let b = 0; b < 5; b++) {
    const t = 0.42 + (b / 5) * 0.44;
    const startPt = mainCurve.getPointAt(t);
    const yaw = b * 2.25 + rand() * 0.45;
    const reach = 0.95 + rand() * 0.65;
    const midX = startPt.x + Math.cos(yaw) * reach * 0.55;
    const midZ = startPt.z + Math.sin(yaw) * reach * 0.55;
    const tipX = startPt.x + Math.cos(yaw) * reach;
    const tipZ = startPt.z + Math.sin(yaw) * reach;
    const tipY = startPt.y + 0.95 + rand() * 0.45;

    const limbCurve = new THREE.CatmullRomCurve3([
      startPt.clone(),
      new THREE.Vector3(midX, startPt.y + 0.58, midZ),
      new THREE.Vector3(tipX, tipY, tipZ),
    ]);
    barkParts.push(buildTaperedBranchTube(limbCurve, 6, 5, 0.048, 0.012, 0, 1.5));

    for (let tw = 0; tw < 2; tw++) {
      const subOrigin = limbCurve.getPointAt(0.55 + tw * 0.42);
      const sYaw = yaw + (tw === 0 ? -0.55 : 0.55);
      const sx = subOrigin.x + Math.cos(sYaw) * 0.58;
      const sz = subOrigin.z + Math.sin(sYaw) * 0.58;
      const sy = subOrigin.y + 0.12 - tw * 0.16;
      const twigCurve = new THREE.CatmullRomCurve3([
        subOrigin.clone(),
        new THREE.Vector3((subOrigin.x + sx) * 0.5, subOrigin.y + 0.18, (subOrigin.z + sz) * 0.5),
        new THREE.Vector3(sx, sy, sz),
      ]);
      barkParts.push(buildTaperedBranchTube(twigCurve, 4, 4, 0.018, 0.006, 0, 1.0));

      const puff = new THREE.DodecahedronGeometry(0.28 + rand() * 0.12, 0);
      const pos = puff.attributes.position as THREE.BufferAttribute;
      const col = new Float32Array(pos.count * 3);
      const cTwig = new THREE.Color('#5c5349');
      const cHoarfrost = new THREE.Color('#c3d3de');
      const tmp = new THREE.Color();
      for (let i = 0; i < pos.count; i++) {
        const vx = sx + pos.getX(i) * 1.15;
        const vy = sy + pos.getY(i) * 0.72;
        const vz = sz + pos.getZ(i) * 1.15;
        pos.setXYZ(i, vx, vy, vz);
        const topFactor = smoothstep(sy - 0.12, sy + 0.2, vy);
        tmp.copy(cTwig).lerp(cHoarfrost, topFactor * 0.75);
        col[i * 3] = tmp.r;
        col[i * 3 + 1] = tmp.g;
        col[i * 3 + 2] = tmp.b;
      }
      puff.setAttribute('color', new THREE.BufferAttribute(col, 3));
      puff.computeVertexNormals();
      tuftParts.push(puff);
    }
  }

  return {
    barkGeo: mergeParts(barkParts, false),
    twigTuftGeo: mergeParts(tuftParts, true),
  };
}

function attachWindSwayShader(
  mat: THREE.MeshStandardMaterial,
  windTimeUniform: { value: number },
  windAmpUniform: { value: number },
  amplitude = 0.065,
) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windTimeUniform;
    shader.uniforms.uWindAmp = windAmpUniform;
    shader.vertexShader =
      `uniform float uWindTime;\nuniform float uWindAmp;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec3 instOrigin = vec3(0.0);
         #ifdef USE_INSTANCING
           instOrigin = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
         #endif
         float hFactor = clamp(position.y * 0.14, 0.0, 1.2);
         float phase = instOrigin.x * 0.45 + instOrigin.z * 0.37;
         transformed.x += sin(uWindTime * 0.95 + phase + position.y * 0.35) * ${amplitude.toFixed(4)} * uWindAmp * hFactor * hFactor;
         transformed.z += cos(uWindTime * 0.78 + phase * 1.2) * ${(amplitude * 0.72).toFixed(4)} * uWindAmp * hFactor * hFactor;`,
      );
  };
}

function isClearedForTree(x: number, z: number): boolean {
  // 1. Inside courtyard stone wall (r = 31.5)
  if (Math.hypot(x, z) < 34.0) return true;
  // 2. North Flagstone Avenue & Northern Overlook (z = -22..-130)
  if (z < -22.0 && z > -130.0 && Math.abs(x - walkwayCenterX(z)) < 5.8) return true;
  if (Math.hypot(x - walkwayCenterX(-122.0), z + 122.0) < 10.5) return true;
  // 3. Crossroads Plaza (0, -44)
  if (Math.hypot(x - PLAZA_CENTER_X, z - PLAZA_CENTER_Z) < 10.6) return true;
  // 4. West Gazebo Spur & Pavilion (-27, -42)
  if (x < -4.0 && x > -35.5 && Math.abs(z - gazeboSpurCenterZ(x)) < 4.5) return true;
  if (Math.hypot(x - GAZEBO_CENTER_X, z - GAZEBO_CENTER_Z) < 8.8) return true;
  // 5. East Tarn Spur (x = 4..33)
  if (x > 4.0 && x < 33.5 && Math.abs(z - tarnSpurCenterZ(x)) < 4.6) return true;
  // 6. Woodland Stream channel (z = -69..-25)
  if (z < -25.0 && z > -69.5 && Math.abs(x - streamCenterX(z)) < 4.8) return true;
  // 7. Moonlit Tarn basin & pier bank (38, -28, r = 9.2)
  if (Math.hypot(x - TARN_CENTER_X, z - TARN_CENTER_Z) < TARN_RADIUS + 4.2) return true;
  return false;
}

function sampleForestCoord(
  rng: () => number,
  minR: number,
  maxR: number,
): [number, number] {
  for (let attempt = 0; attempt < 24; attempt++) {
    const a = rng() * Math.PI * 2;
    const u = rng();
    const r = minR + Math.sqrt(u) * (maxR - minR);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (!isClearedForTree(x, z)) return [x, z];
  }
  const fallbackAng = rng() * Math.PI * 2;
  const fallbackR = Math.max(minR, 42) + rng() * (maxR - minR);
  return [Math.cos(fallbackAng) * fallbackR, Math.sin(fallbackAng) * fallbackR];
}

export function buildOuterWoodlandTrees(
  textures: ProceduralTextureSet,
  groundOuterY: (x: number, z: number) => number,
): OuterTreesAssembly {
  const group = new THREE.Group();
  group.name = 'OuterWoodlandTrees';

  const windTimeUniform = { value: 0 };
  const windAmpUniform = { value: 1 };
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const rng = createRng(84217);

  // 1. Sculpted Multi-Whorl Drooping Norway Spruces (340 trees across r=34..202m into mountain foothills)
  const spruceCount = 340;
  const spruceTrunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.04, 2.4, -0.03),
    new THREE.Vector3(-0.02, 5.2, 0.04),
    new THREE.Vector3(0, 7.6, 0),
  ]);
  const spruceTrunkGeo = buildTaperedBranchTube(spruceTrunkCurve, 10, 8, 0.24, 0.035, 0.16, 4.5);
  const spruceCrownGeo = buildSpruceCrownGeometry();

  const pineBarkMat = new THREE.MeshStandardMaterial({
    map: textures.pineBarkAlbedo,
    normalMap: textures.pineBarkNormal,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughness: 0.93,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });

  const spruceFoliageMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    normalMap: textures.spruceNeedlesNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.84,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });
  attachWindSwayShader(spruceFoliageMat, windTimeUniform, windAmpUniform, 0.075);

  const spruceTrunks = new THREE.InstancedMesh(spruceTrunkGeo, pineBarkMat, spruceCount);
  const spruceCrowns = new THREE.InstancedMesh(spruceCrownGeo, spruceFoliageMat, spruceCount);
  const spruceTints = ['#ffffff', '#eaf3ec', '#dcebe6', '#f4f7f2'];

  const spruceBands: [number, number, number][] = [
    [34.2, 54.0, 1.05],
    [54.0, 88.0, 1.35],
    [88.0, 128.0, 1.68],
    [128.0, 166.0, 2.05],
    [166.0, 202.0, 2.45],
  ];

  for (let i = 0; i < spruceCount; i++) {
    const band = spruceBands[i % spruceBands.length];
    const [tx, tz] = sampleForestCoord(rng, band[0], band[1]);
    const sc = band[2] + rng() * 0.42;
    const baseY = groundOuterY(tx, tz) - 0.18;

    dummy.position.set(tx, baseY, tz);
    dummy.rotation.set(((i % 3) - 1) * 0.025, rng() * Math.PI * 2, ((i % 2) - 0.5) * 0.03);
    dummy.scale.set(sc * (0.94 + (i % 3) * 0.06), sc, sc * (0.94 + ((i + 1) % 3) * 0.06));
    dummy.updateMatrix();
    spruceTrunks.setMatrixAt(i, dummy.matrix);
    spruceCrowns.setMatrixAt(i, dummy.matrix);
    cTmp.set(spruceTints[i % spruceTints.length]);
    spruceCrowns.setColorAt(i, cTmp);
  }
  spruceTrunks.instanceMatrix.needsUpdate = true;
  spruceTrunks.computeBoundingSphere();
  spruceTrunks.castShadow = true;
  spruceTrunks.receiveShadow = true;
  spruceCrowns.instanceMatrix.needsUpdate = true;
  if (spruceCrowns.instanceColor) spruceCrowns.instanceColor.needsUpdate = true;
  spruceCrowns.computeBoundingSphere();
  spruceCrowns.castShadow = true;
  spruceCrowns.receiveShadow = true;
  group.add(spruceTrunks);
  group.add(spruceCrowns);

  // 2. Wind-Swept Ancient Scots Pines (56 sculptural asymmetric specimen trees framing avenues & ridges)
  const pineCount = 56;
  const pineA = buildScotsPineVariant(2101);
  const pineB = buildScotsPineVariant(3809);
  const pineTrunksA = new THREE.InstancedMesh(pineA.trunkGeo, pineBarkMat, Math.ceil(pineCount / 2));
  const pineCrownsA = new THREE.InstancedMesh(pineA.crownGeo, spruceFoliageMat, Math.ceil(pineCount / 2));
  const pineTrunksB = new THREE.InstancedMesh(pineB.trunkGeo, pineBarkMat, Math.floor(pineCount / 2));
  const pineCrownsB = new THREE.InstancedMesh(pineB.crownGeo, spruceFoliageMat, Math.floor(pineCount / 2));

  let idxA = 0;
  let idxB = 0;
  for (let i = 0; i < pineCount; i++) {
    const minR = 35.5 + (i % 3) * 26.0;
    const maxR = minR + 34.0;
    const [px, pz] = sampleForestCoord(rng, minR, maxR);
    const py = groundOuterY(px, pz) - 0.16;
    const sc = 1.12 + rng() * 0.65;

    dummy.position.set(px, py, pz);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    if (i % 2 === 0) {
      pineTrunksA.setMatrixAt(idxA, dummy.matrix);
      pineCrownsA.setMatrixAt(idxA, dummy.matrix);
      idxA++;
    } else {
      pineTrunksB.setMatrixAt(idxB, dummy.matrix);
      pineCrownsB.setMatrixAt(idxB, dummy.matrix);
      idxB++;
    }
  }
  [pineTrunksA, pineCrownsA, pineTrunksB, pineCrownsB].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  });

  // 3. Expressive Winter Silver Birches (84 sinuous multi-forked trees with frosted twig clouds)
  const birchCount = 84;
  const birchA = buildBirchVariant(5202);
  const birchB = buildBirchVariant(7715);
  const birchBarkMat = new THREE.MeshStandardMaterial({
    map: textures.birchBarkAlbedo,
    normalMap: textures.birchBarkNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.85,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });
  const birchTuftMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });
  attachWindSwayShader(birchTuftMat, windTimeUniform, windAmpUniform, 0.085);

  const birchTrunksA = new THREE.InstancedMesh(birchA.barkGeo, birchBarkMat, Math.ceil(birchCount / 2));
  const birchTuftsA = new THREE.InstancedMesh(birchA.twigTuftGeo, birchTuftMat, Math.ceil(birchCount / 2));
  const birchTrunksB = new THREE.InstancedMesh(birchB.barkGeo, birchBarkMat, Math.floor(birchCount / 2));
  const birchTuftsB = new THREE.InstancedMesh(birchB.twigTuftGeo, birchTuftMat, Math.floor(birchCount / 2));

  let bIdxA = 0;
  let bIdxB = 0;
  for (let i = 0; i < birchCount; i++) {
    const minR = 34.8 + (i % 3) * 21.0;
    const maxR = minR + 28.0;
    const [bx, bz] = sampleForestCoord(rng, minR, maxR);
    const by = groundOuterY(bx, bz) - 0.14;
    const sc = 1.0 + rng() * 0.55;

    dummy.position.set(bx, by, bz);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    if (i % 2 === 0) {
      birchTrunksA.setMatrixAt(bIdxA, dummy.matrix);
      birchTuftsA.setMatrixAt(bIdxA, dummy.matrix);
      bIdxA++;
    } else {
      birchTrunksB.setMatrixAt(bIdxB, dummy.matrix);
      birchTuftsB.setMatrixAt(bIdxB, dummy.matrix);
      bIdxB++;
    }
  }
  [birchTrunksA, birchTuftsA, birchTrunksB, birchTuftsB].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  });

  group.traverse((obj) => {
    obj.updateMatrix();
    obj.matrixAutoUpdate = false;
  });

  return {
    group,
    pineBarkMat,
    update: (windPhase: number, windSway: number) => {
      windTimeUniform.value = windPhase;
      windAmpUniform.value = windSway;
    },
  };
}
