import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SpecimenData } from '../types/terrarium';
import type { ProceduralTextureSet } from './textures';

export interface SpecimenMaterialLibrary {
  fernFrondMat: THREE.MeshPhysicalMaterial;
  fernStemMat: THREE.MeshStandardMaterial;
  crownMat: THREE.MeshStandardMaterial;
  mossMat: THREE.MeshPhysicalMaterial;
  sporeMat: THREE.MeshStandardMaterial;
  stoneMat: THREE.MeshStandardMaterial;
  woodMat: THREE.MeshStandardMaterial;
  shadowMat: THREE.MeshBasicMaterial;
  colliderMat: THREE.MeshBasicMaterial;
  shadowPlaneGeo: THREE.PlaneGeometry;
  update: (windPhase: number, rain: number, wetness: number, windSway?: number) => void;
  dispose: () => void;
}

const _cWhite = new THREE.Color('#ffffff');

function applySwayShader(
  mat: THREE.MeshStandardMaterial,
  uniforms: { uTime: { value: number }; uSway: { value: number } },
) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uSway = uniforms.uSway;
    shader.vertexShader =
      `uniform float uTime;\nuniform float uSway;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float hWeight = clamp(position.y * 2.1, 0.0, 1.0);
         float bend = hWeight * hWeight;
         float phase = position.x * 4.5 + position.z * 3.7;
         transformed.x += sin(uTime * 1.45 + phase) * 0.022 * bend * uSway;
         transformed.z += cos(uTime * 1.15 + phase * 1.3) * 0.016 * bend * uSway;`,
      );
  };
}

export function createSpecimenMaterialLibrary(textures: ProceduralTextureSet): SpecimenMaterialLibrary {
  const swayUniforms = {
    uTime: { value: 0 },
    uSway: { value: 1 },
  };

  const fernFrondMat = new THREE.MeshPhysicalMaterial({
    map: textures.fernAlbedo,
    normalMap: textures.fernNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.02,
    clearcoat: 0.28,
    clearcoatRoughness: 0.42,
    sheen: 0.32,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color('#a6cf7c'),
    envMapIntensity: 0.48,
    side: THREE.DoubleSide,
  });
  applySwayShader(fernFrondMat, swayUniforms);

  const fernStemMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.56,
    metalness: 0.03,
    envMapIntensity: 0.42,
  });
  applySwayShader(fernStemMat, swayUniforms);

  const crownMat = new THREE.MeshStandardMaterial({
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
    envMapIntensity: 0.35,
  });

  const mossMat = new THREE.MeshPhysicalMaterial({
    map: textures.mossAlbedo,
    normalMap: textures.mossNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    vertexColors: true,
    roughness: 0.93,
    metalness: 0.0,
    sheen: 0.82,
    sheenRoughness: 0.84,
    sheenColor: new THREE.Color('#a4cb6a'),
    envMapIntensity: 0.36,
  });

  const sporeMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.32,
    metalness: 0.08,
    envMapIntensity: 0.8,
  });

  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stoneAlbedo,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(1.05, 1.05),
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.05,
    envMapIntensity: 0.48,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodAlbedo,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.02,
    envMapIntensity: 0.38,
  });

  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.52,
  });

  const colliderMat = new THREE.MeshBasicMaterial({
    visible: false,
  });

  const shadowPlaneGeo = new THREE.PlaneGeometry(1, 1);
  shadowPlaneGeo.rotateX(-Math.PI / 2);

  const wetEntries: Array<{
    mat: THREE.MeshStandardMaterial;
    dryRough: number;
    wetRough: number;
    darken: number;
  }> = [
    { mat: fernFrondMat, dryRough: 0.42, wetRough: 0.14, darken: 0.86 },
    { mat: fernStemMat, dryRough: 0.56, wetRough: 0.2, darken: 0.82 },
    { mat: crownMat, dryRough: 0.9, wetRough: 0.58, darken: 0.72 },
    { mat: mossMat, dryRough: 0.93, wetRough: 0.42, darken: 0.8 },
    { mat: sporeMat, dryRough: 0.32, wetRough: 0.14, darken: 0.88 },
    { mat: stoneMat, dryRough: 0.72, wetRough: 0.16, darken: 0.65 },
    { mat: woodMat, dryRough: 0.84, wetRough: 0.3, darken: 0.64 },
  ];

  let lastWet = -1;

  return {
    fernFrondMat,
    fernStemMat,
    crownMat,
    mossMat,
    sporeMat,
    stoneMat,
    woodMat,
    shadowMat,
    colliderMat,
    shadowPlaneGeo,
    update: (windPhase: number, rain: number, wetness: number, windSway = 1) => {
      swayUniforms.uTime.value = windPhase;
      swayUniforms.uSway.value = (1 + rain * 1.45) * windSway;

      if (Math.abs(wetness - lastWet) > 0.004) {
        lastWet = wetness;
        const w = THREE.MathUtils.clamp(wetness, 0, 1);
        for (let i = 0; i < wetEntries.length; i++) {
          const e = wetEntries[i];
          e.mat.roughness = THREE.MathUtils.lerp(e.dryRough, e.wetRough, w);
          const mul = THREE.MathUtils.lerp(1.0, e.darken, w);
          e.mat.color.copy(_cWhite).multiplyScalar(mul);
        }
        fernFrondMat.clearcoat = THREE.MathUtils.lerp(0.28, 0.8, w);
        fernFrondMat.clearcoatRoughness = THREE.MathUtils.lerp(0.42, 0.12, w);
        fernFrondMat.envMapIntensity = THREE.MathUtils.lerp(0.48, 0.86, w);
        stoneMat.envMapIntensity = THREE.MathUtils.lerp(0.48, 0.9, w);
      }
    },
    dispose: () => {
      fernFrondMat.dispose();
      fernStemMat.dispose();
      crownMat.dispose();
      mossMat.dispose();
      sporeMat.dispose();
      stoneMat.dispose();
      woodMat.dispose();
      shadowMat.dispose();
      colliderMat.dispose();
      shadowPlaneGeo.dispose();
    },
  };
}

function seededRand(seed: number) {
  let s = (Math.floor(seed * 999983) ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function bakeForMerge(
  inputGeo: THREE.BufferGeometry,
  baseColor: THREE.Color,
  topColor?: THREE.Color,
  heightScale = 0.35,
): THREE.BufferGeometry {
  const geo = inputGeo.index ? inputGeo.toNonIndexed() : inputGeo.clone();
  if (inputGeo !== geo) inputGeo.dispose();

  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }

  const pos = geo.attributes.position;
  const count = pos.count;

  if (!geo.attributes.uv) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }

  for (const attrName of Object.keys(geo.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      geo.deleteAttribute(attrName);
    }
  }

  const colors = new Float32Array(count * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < count; i++) {
    if (topColor) {
      const t = THREE.MathUtils.clamp(pos.getY(i) / Math.max(0.01, heightScale), 0, 1);
      tmp.copy(baseColor).lerp(topColor, t);
    } else {
      tmp.copy(baseColor);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function safeMerge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  if (geos.length === 1) return geos[0];
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return merged;
}

function createTaperedTube(
  curve: THREE.CatmullRomCurve3,
  tubularSegments: number,
  radiusStart: number,
  radiusEnd: number,
  radialSegments = 7,
): THREE.BufferGeometry {
  const geo = new THREE.TubeGeometry(curve, tubularSegments, 1, radialSegments, false);
  const pos = geo.attributes.position;
  const ringVerts = radialSegments + 1;

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const center = curve.getPointAt(t);
    const radius = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t, 0.85));
    for (let j = 0; j < ringVerts; j++) {
      const idx = i * ringVerts + j;
      const vx = pos.getX(idx) - center.x;
      const vy = pos.getY(idx) - center.y;
      const vz = pos.getZ(idx) - center.z;
      pos.setXYZ(idx, center.x + vx * radius, center.y + vy * radius, center.z + vz * radius);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function createFernBladeGeometry(
  curve: THREE.CatmullRomCurve3,
  lengthSegs: number,
  maxHalfWidth: number,
  pinnateCount: number,
  ruffleAmp = 0,
): THREE.BufferGeometry {
  const cols = 3;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const up = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const pt = curve.getPointAt(t);
    curve.getTangentAt(t, tangent).normalize();
    side.crossVectors(tangent, up);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    else side.normalize();
    normal.crossVectors(side, tangent).normalize();

    const env = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const serration =
      pinnateCount > 0 ? 0.28 + 0.72 * Math.pow(Math.abs(Math.sin(t * Math.PI * pinnateCount)), 0.55) : 1;
    const halfW = maxHalfWidth * env * serration * (t < 0.1 ? t / 0.1 : 1);

    const creaseDip = -halfW * 0.16;
    const ruffle = ruffleAmp * Math.sin(t * 28.0) * env;

    positions.push(
      pt.x - side.x * halfW + normal.x * (halfW * 0.12 + ruffle),
      pt.y - side.y * halfW + normal.y * (halfW * 0.12 + ruffle),
      pt.z - side.z * halfW + normal.z * (halfW * 0.12 + ruffle),
    );
    uvs.push(0, t);

    positions.push(
      pt.x + normal.x * creaseDip,
      pt.y + normal.y * creaseDip,
      pt.z + normal.z * creaseDip,
    );
    uvs.push(0.5, t);

    positions.push(
      pt.x + side.x * halfW + normal.x * (halfW * 0.12 - ruffle),
      pt.y + side.y * halfW + normal.y * (halfW * 0.12 - ruffle),
      pt.z + side.z * halfW + normal.z * (halfW * 0.12 - ruffle),
    );
    uvs.push(1, t);
  }

  for (let i = 0; i < lengthSegs; i++) {
    const row = i * cols;
    const next = (i + 1) * cols;
    indices.push(row, next, row + 1);
    indices.push(row + 1, next, next + 1);
    indices.push(row + 1, next + 1, row + 2);
    indices.push(row + 2, next + 1, next + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function attachSharedShadowAndCollider(
  group: THREE.Group,
  mats: SpecimenMaterialLibrary,
  id: string,
  shadowRadius: number,
  colRadius: number,
  colHeight: number,
) {
  const shadow = new THREE.Mesh(mats.shadowPlaneGeo, mats.shadowMat);
  shadow.scale.set(shadowRadius * 2, 1, shadowRadius * 2);
  shadow.position.y = 0.008;
  shadow.renderOrder = 2;
  shadow.name = 'ContactShadow';
  group.add(shadow);

  const colGeo = new THREE.CylinderGeometry(colRadius, colRadius * 1.08, colHeight, 8);
  colGeo.translate(0, colHeight * 0.5, 0);
  const collider = new THREE.Mesh(colGeo, mats.colliderMat);
  collider.layers.set(2);
  collider.userData.specimenId = id;
  collider.name = 'SelectionCollider';
  group.add(collider);
}

function buildFernGroup(data: SpecimenData, mats: SpecimenMaterialLibrary): THREE.Group {
  const rand = seededRand(data.seed);
  const group = new THREE.Group();

  const crownPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.08, 0.0),
    new THREE.Vector2(0.09, 0.032),
    new THREE.Vector2(0.064, 0.068),
    new THREE.Vector2(0.025, 0.088),
    new THREE.Vector2(0.0, 0.075),
  ];
  const crownGeo = bakeForMerge(
    new THREE.LatheGeometry(crownPts, 12),
    new THREE.Color('#2d2116'),
    new THREE.Color('#4a3927'),
    0.09,
  );
  const crown = new THREE.Mesh(crownGeo, mats.crownMat);
  crown.castShadow = true;
  crown.receiveShadow = true;
  group.add(crown);

  const stemGeos: THREE.BufferGeometry[] = [];
  const bladeGeos: THREE.BufferGeometry[] = [];

  const stemBaseCol = data.variant === 1 ? new THREE.Color('#1c120d') : new THREE.Color('#2f4820');
  const stemTipCol = data.variant === 1 ? new THREE.Color('#322219') : new THREE.Color('#4d6f30');

  for (let f = 0; f < 2; f++) {
    const angle = rand() * Math.PI * 2;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 12; k++) {
      const t = k / 12;
      const h = t * (0.14 + f * 0.05);
      const curl = t > 0.55 ? (t - 0.55) * Math.PI * 5.2 : 0;
      const r = t > 0.55 ? 0.028 * (1 - (t - 0.55) * 1.4) : 0.015 * t;
      pts.push(
        new THREE.Vector3(
          Math.cos(angle) * (0.02 + Math.sin(curl) * r),
          0.04 + h + Math.cos(curl) * r * 0.6,
          Math.sin(angle) * (0.02 + Math.sin(curl) * r),
        ),
      );
    }
    const fg = createTaperedTube(new THREE.CatmullRomCurve3(pts), 12, 0.009, 0.004, 5);
    stemGeos.push(bakeForMerge(fg, stemBaseCol, stemTipCol, 0.25));
  }

  const hueShift = (rand() - 0.5) * 0.03;
  const leafBaseCol =
    data.variant === 0
      ? new THREE.Color().setHSL(0.32 + hueShift, 0.52, 0.19)
      : data.variant === 1
        ? new THREE.Color().setHSL(0.29 + hueShift, 0.54, 0.24)
        : new THREE.Color().setHSL(0.34 + hueShift, 0.58, 0.18);
  const leafTipCol =
    data.variant === 0
      ? new THREE.Color().setHSL(0.28 + hueShift, 0.58, 0.36)
      : data.variant === 1
        ? new THREE.Color().setHSL(0.26 + hueShift, 0.6, 0.42)
        : new THREE.Color().setHSL(0.31 + hueShift, 0.62, 0.34);

  if (data.variant === 1) {
    const leafletShape = new THREE.Shape();
    leafletShape.moveTo(0, 0);
    leafletShape.quadraticCurveTo(0.045, 0.025, 0.04, 0.065);
    leafletShape.quadraticCurveTo(0.015, 0.08, 0, 0.072);
    leafletShape.quadraticCurveTo(-0.015, 0.08, -0.04, 0.065);
    leafletShape.quadraticCurveTo(-0.045, 0.025, 0, 0);
    const baseLeafletGeo = new THREE.ShapeGeometry(leafletShape, 5);

    const frondCount = 9;
    const mat4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const euler = new THREE.Euler();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();

    for (let i = 0; i < frondCount; i++) {
      const angle = (i / frondCount) * Math.PI * 2 + (rand() - 0.5) * 0.32;
      const tier = i % 2;
      const reach = (0.33 + tier * 0.14) * (0.88 + rand() * 0.22);
      const height = (0.35 + (1 - tier) * 0.12) * (0.9 + rand() * 0.2);

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.04, 0),
        new THREE.Vector3(0, height * 0.62, reach * 0.32),
        new THREE.Vector3(0, height, reach * 0.72),
        new THREE.Vector3(0, height * 0.78, reach),
      ]);
      const rGeo = createTaperedTube(curve, 11, 0.007, 0.0025, 5);
      rGeo.rotateY(angle);
      stemGeos.push(bakeForMerge(rGeo, stemBaseCol, stemTipCol, height));

      for (let p = 0; p < 7; p++) {
        const t = 0.32 + (p / 6) * 0.65;
        const pt = curve.getPointAt(t);
        const sideSign = p % 2 === 0 ? 1 : -1;
        const leafClone = baseLeafletGeo.clone();
        pos.copy(pt);
        pos.x += sideSign * 0.012;
        euler.set(-0.35 + rand() * 0.25, sideSign * 0.65, sideSign * 0.4);
        quat.setFromEuler(euler);
        scale.setScalar(0.65 + (1 - Math.abs(t - 0.65)) * 0.55);
        mat4.compose(pos, quat, scale);
        leafClone.applyMatrix4(mat4);
        leafClone.rotateY(angle);
        bladeGeos.push(bakeForMerge(leafClone, leafBaseCol, leafTipCol, height));
      }
    }
    baseLeafletGeo.dispose();
  } else {
    const frondCount = data.variant === 0 ? 10 : 8;
    for (let i = 0; i < frondCount; i++) {
      const angle = (i / frondCount) * Math.PI * 2 + (rand() - 0.5) * 0.26;
      const isInner = i % 3 === 0;
      const reach = (isInner ? 0.29 : 0.46) * (0.9 + rand() * 0.2);
      const peakH = (isInner ? 0.44 : 0.31) * (0.9 + rand() * 0.2);
      const droopH = isInner ? peakH * 0.85 : peakH * 0.46;

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.035, 0),
        new THREE.Vector3(0, peakH * 0.72, reach * 0.28),
        new THREE.Vector3(0, peakH, reach * 0.66),
        new THREE.Vector3(0, droopH, reach),
      ]);

      const sGeo = createTaperedTube(curve, 12, 0.0085, 0.002, 5);
      sGeo.rotateY(angle);
      stemGeos.push(bakeForMerge(sGeo, stemBaseCol, stemTipCol, peakH));

      const bGeo = createFernBladeGeometry(
        curve,
        22,
        data.variant === 0 ? 0.074 : 0.09,
        data.variant === 0 ? 12 : 0,
        data.variant === 2 ? 0.012 : 0.003,
      );
      bGeo.rotateY(angle);
      bladeGeos.push(bakeForMerge(bGeo, leafBaseCol, leafTipCol, peakH));
    }
  }

  const mergedStems = safeMerge(stemGeos);
  if (mergedStems) {
    const stemMesh = new THREE.Mesh(mergedStems, mats.fernStemMat);
    stemMesh.castShadow = true;
    group.add(stemMesh);
  }

  const mergedBlades = safeMerge(bladeGeos);
  if (mergedBlades) {
    const bladeMesh = new THREE.Mesh(mergedBlades, mats.fernFrondMat);
    bladeMesh.castShadow = true;
    bladeMesh.receiveShadow = true;
    group.add(bladeMesh);
  }

  attachSharedShadowAndCollider(group, mats, data.id, 0.33, 0.32, 0.46);
  return group;
}

function createSculptedDome(radius: number, height: number, seed: number, detail = 2): THREE.BufferGeometry {
  const rand = seededRand(seed);
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  const p1 = rand() * 10;
  const p2 = rand() * 10;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const n =
      Math.sin(x * 7.2 + p1) * Math.cos(z * 6.8 + p2) * 0.14 +
      Math.sin((x + z) * 12.0 + p1) * 0.06;

    if (y < 0) {
      y *= 0.18;
    } else {
      y *= height / radius;
      x *= 1 + n;
      z *= 1 + n;
      y *= 1 + n * 0.65;
    }
    pos.setXYZ(i, x, Math.max(0, y), z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildMossGroup(data: SpecimenData, mats: SpecimenMaterialLibrary): THREE.Group {
  const rand = seededRand(data.seed);
  const group = new THREE.Group();
  const cushionGeos: THREE.BufferGeometry[] = [];
  const sporeGeos: THREE.BufferGeometry[] = [];

  const cushionCount = data.variant === 1 ? 7 : data.variant === 2 ? 4 : 5;
  const baseHues = [0.28, 0.3, 0.25];

  for (let i = 0; i < cushionCount; i++) {
    const isHero = i === 0;
    const radius = isHero ? 0.185 + rand() * 0.05 : 0.095 + rand() * 0.08;
    const height = radius * (0.56 + rand() * 0.25);
    const geo = createSculptedDome(radius, height, data.seed + i * 31, 2);
    geo.rotateY(rand() * Math.PI * 2);

    if (!isHero) {
      const ang = (i / (cushionCount - 1)) * Math.PI * 2 + rand() * 0.4;
      const dist = 0.11 + rand() * 0.12;
      geo.translate(Math.cos(ang) * dist, 0, Math.sin(ang) * dist);
    }

    const h = baseHues[i % baseHues.length] + (rand() - 0.5) * 0.03;
    const lowCol = new THREE.Color().setHSL(h, 0.48, 0.16);
    const highCol = new THREE.Color().setHSL(h - 0.02, 0.52, 0.32);
    cushionGeos.push(bakeForMerge(geo, lowCol, highCol, height));
  }

  const mergedCushions = safeMerge(cushionGeos);
  if (mergedCushions) {
    const mesh = new THREE.Mesh(mergedCushions, mats.mossMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  const sporeCount = data.variant === 2 ? 12 : 4;
  const stalkCol = new THREE.Color('#635428');
  const capCol = new THREE.Color('#b67f2c');
  const baseCap = new THREE.SphereGeometry(0.011, 7, 5);
  baseCap.scale(1, 1.45, 1);

  for (let s = 0; s < sporeCount; s++) {
    const ang = rand() * Math.PI * 2;
    const rad = rand() * 0.18;
    const sx = Math.cos(ang) * rad;
    const sz = Math.sin(ang) * rad;
    const stalkH = 0.11 + rand() * 0.08;

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 0.04, sz),
      new THREE.Vector3(sx + (rand() - 0.5) * 0.025, 0.04 + stalkH * 0.6, sz + (rand() - 0.5) * 0.025),
      new THREE.Vector3(sx + (rand() - 0.5) * 0.04, 0.04 + stalkH, sz + (rand() - 0.5) * 0.04),
    ]);
    sporeGeos.push(bakeForMerge(createTaperedTube(curve, 6, 0.0028, 0.0018, 4), stalkCol));

    const tip = curve.getPointAt(1);
    const capClone = baseCap.clone();
    capClone.rotateX(0.45);
    capClone.rotateY(ang);
    capClone.translate(tip.x, tip.y, tip.z);
    sporeGeos.push(bakeForMerge(capClone, capCol));
  }
  baseCap.dispose();

  const mergedSpores = safeMerge(sporeGeos);
  if (mergedSpores) {
    const sporeMesh = new THREE.Mesh(mergedSpores, mats.sporeMat);
    group.add(sporeMesh);
  }

  attachSharedShadowAndCollider(group, mats, data.id, 0.34, 0.3, 0.22);
  return group;
}

function createSculptedRock(
  radius: number,
  squashY: number,
  cragginess: number,
  seed: number,
  detail = 2,
): THREE.BufferGeometry {
  const rand = seededRand(seed);
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  const ox = rand() * 20;
  const oy = rand() * 20;
  const oz = rand() * 20;

  let minY = Infinity;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i) * squashY;
    let z = pos.getZ(i);

    const n1 = Math.sin(x * 4.5 + ox) * Math.cos(y * 5.2 + oy) * Math.sin(z * 4.1 + oz);
    const n2 = Math.sin((x - z) * 9.0 + oy) * 0.35;
    const disp = 1 + (n1 + n2) * cragginess;

    x *= disp;
    y *= disp;
    z *= disp;

    if (y < -radius * squashY * 0.45) {
      y = -radius * squashY * 0.45 + (y + radius * squashY * 0.45) * 0.25;
    }
    if (y < minY) minY = y;
    pos.setXYZ(i, x, y, z);
  }

  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, pos.getY(i) - minY);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildStoneGroup(data: SpecimenData, mats: SpecimenMaterialLibrary): THREE.Group {
  const rand = seededRand(data.seed);
  const group = new THREE.Group();
  const stoneGeos: THREE.BufferGeometry[] = [];

  if (data.variant === 1) {
    const baseSlate = new THREE.Color('#343a3d');
    const topSlate = new THREE.Color('#586064');
    for (let i = 0; i < 4; i++) {
      const shape = new THREE.Shape();
      const pts = 6;
      const baseR = 0.22 - i * 0.035;
      for (let p = 0; p < pts; p++) {
        const a = (p / pts) * Math.PI * 2;
        const r = baseR * (0.72 + rand() * 0.45);
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r * 0.75;
        if (p === 0) shape.moveTo(px, py);
        else shape.lineTo(px, py);
      }
      shape.closePath();

      const slabGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.048 - i * 0.005,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.014,
        bevelSegments: 2,
      });
      slabGeo.rotateX(-Math.PI / 2 + 0.18 + rand() * 0.14);
      slabGeo.rotateY(rand() * Math.PI * 2);
      slabGeo.translate((rand() - 0.5) * 0.1, i * 0.042, (rand() - 0.5) * 0.08);
      stoneGeos.push(bakeForMerge(slabGeo, baseSlate, topSlate, 0.22));
    }
  } else {
    const isBoulder = data.variant === 2;
    const baseRockCol = isBoulder ? new THREE.Color('#333733') : new THREE.Color('#47453f');
    const topRockCol = isBoulder ? new THREE.Color('#5a5f58') : new THREE.Color('#706c62');

    const heroGeo = createSculptedRock(
      isBoulder ? 0.24 : 0.21,
      isBoulder ? 0.82 : 0.62,
      isBoulder ? 0.28 : 0.14,
      data.seed,
      2,
    );
    stoneGeos.push(bakeForMerge(heroGeo, baseRockCol, topRockCol, 0.34));

    for (let s = 0; s < 3; s++) {
      const ang = (s / 3) * Math.PI * 2 + rand() * 0.6;
      const dist = 0.17 + rand() * 0.08;
      const subGeo = createSculptedRock(0.08 + rand() * 0.05, 0.65, 0.18, data.seed + s * 17, 1);
      subGeo.rotateY(rand() * Math.PI * 2);
      subGeo.translate(Math.cos(ang) * dist, 0, Math.sin(ang) * dist);
      stoneGeos.push(bakeForMerge(subGeo, baseRockCol, topRockCol, 0.15));
    }

    if (isBoulder) {
      const patchGeo = createSculptedDome(0.125, 0.068, data.seed + 99, 2);
      patchGeo.rotateX(0.25);
      patchGeo.rotateY(rand() * Math.PI);
      patchGeo.translate(0.03, 0.22, -0.02);
      const mossPatch = new THREE.Mesh(
        bakeForMerge(patchGeo, new THREE.Color('#254d1e'), new THREE.Color('#477531'), 0.28),
        mats.mossMat,
      );
      mossPatch.castShadow = true;
      mossPatch.receiveShadow = true;
      group.add(mossPatch);
    }
  }

  const mergedStones = safeMerge(stoneGeos);
  if (mergedStones) {
    const stoneMesh = new THREE.Mesh(mergedStones, mats.stoneMat);
    stoneMesh.castShadow = true;
    stoneMesh.receiveShadow = true;
    group.add(stoneMesh);
  }

  attachSharedShadowAndCollider(group, mats, data.id, 0.34, 0.3, 0.32);
  return group;
}

function buildDriftwoodGroup(data: SpecimenData, mats: SpecimenMaterialLibrary): THREE.Group {
  const rand = seededRand(data.seed);
  const group = new THREE.Group();
  const woodGeos: THREE.BufferGeometry[] = [];

  const barkBase =
    data.variant === 0
      ? new THREE.Color('#49392c')
      : data.variant === 1
        ? new THREE.Color('#423124')
        : new THREE.Color('#382c22');
  const barkTop =
    data.variant === 0
      ? new THREE.Color('#806e5b')
      : data.variant === 1
        ? new THREE.Color('#755f4a')
        : new THREE.Color('#665545');

  let mainPts: THREE.Vector3[];
  if (data.variant === 0) {
    mainPts = [
      new THREE.Vector3(-0.34, 0.02, 0.14),
      new THREE.Vector3(-0.14, 0.18, 0.04),
      new THREE.Vector3(0.08, 0.34, -0.06),
      new THREE.Vector3(0.32, 0.48, -0.14),
      new THREE.Vector3(0.46, 0.56, -0.05),
    ];
  } else if (data.variant === 1) {
    mainPts = [
      new THREE.Vector3(-0.26, 0.02, -0.1),
      new THREE.Vector3(-0.06, 0.16, 0.08),
      new THREE.Vector3(0.12, 0.32, 0.02),
      new THREE.Vector3(0.28, 0.45, -0.12),
      new THREE.Vector3(0.36, 0.58, -0.02),
    ];
  } else {
    mainPts = [
      new THREE.Vector3(-0.08, 0.0, 0.04),
      new THREE.Vector3(-0.03, 0.14, 0.02),
      new THREE.Vector3(0.04, 0.28, -0.02),
      new THREE.Vector3(0.1, 0.38, -0.05),
    ];
  }

  const mainCurve = new THREE.CatmullRomCurve3(mainPts);
  woodGeos.push(
    bakeForMerge(
      createTaperedTube(mainCurve, 22, data.variant === 2 ? 0.11 : 0.078, data.variant === 2 ? 0.055 : 0.014, 9),
      barkBase,
      barkTop,
      0.56,
    ),
  );

  const branchConfigs =
    data.variant === 2
      ? [
          [new THREE.Vector3(-0.04, 0.12, 0.02), new THREE.Vector3(-0.18, 0.06, 0.14), new THREE.Vector3(-0.28, 0.01, 0.22)],
          [new THREE.Vector3(0.0, 0.11, 0.01), new THREE.Vector3(0.16, 0.05, 0.12), new THREE.Vector3(0.26, 0.01, 0.18)],
          [new THREE.Vector3(0.02, 0.13, -0.01), new THREE.Vector3(-0.06, 0.06, -0.18), new THREE.Vector3(-0.12, 0.01, -0.28)],
          [new THREE.Vector3(0.05, 0.28, -0.02), new THREE.Vector3(0.18, 0.36, 0.08), new THREE.Vector3(0.25, 0.44, 0.12)],
        ]
      : [
          [mainCurve.getPointAt(0.25), new THREE.Vector3(-0.12, 0.08, 0.22), new THREE.Vector3(-0.22, 0.01, 0.32)],
          [mainCurve.getPointAt(0.5), new THREE.Vector3(0.05, 0.39, 0.14), new THREE.Vector3(0.12, 0.49, 0.22)],
          [mainCurve.getPointAt(0.68), new THREE.Vector3(0.25, 0.38, -0.22), new THREE.Vector3(0.36, 0.44, -0.28)],
        ];

  branchConfigs.forEach((pts, idx) => {
    const bGeo = createTaperedTube(new THREE.CatmullRomCurve3(pts), 12, 0.042 - idx * 0.005, 0.008, 6);
    woodGeos.push(bakeForMerge(bGeo, barkBase, barkTop, 0.5));
  });

  const mergedWood = safeMerge(woodGeos);
  if (mergedWood) {
    const woodMesh = new THREE.Mesh(mergedWood, mats.woodMat);
    woodMesh.castShadow = true;
    woodMesh.receiveShadow = true;
    group.add(woodMesh);
  }

  const patchPos = mainCurve.getPointAt(data.variant === 2 ? 0.55 : 0.42);
  const patchGeo = createSculptedDome(0.08, 0.044, data.seed + 71, 2);
  patchGeo.rotateX(0.2);
  patchGeo.rotateY(rand() * Math.PI);
  patchGeo.translate(patchPos.x, patchPos.y + 0.03, patchPos.z);
  const mossPatch = new THREE.Mesh(
    bakeForMerge(patchGeo, new THREE.Color('#254d1e'), new THREE.Color('#477531'), 0.45),
    mats.mossMat,
  );
  mossPatch.castShadow = true;
  mossPatch.receiveShadow = true;
  group.add(mossPatch);

  attachSharedShadowAndCollider(group, mats, data.id, 0.4, 0.36, 0.55);
  return group;
}

export function createSpecimenGroup(data: SpecimenData, mats: SpecimenMaterialLibrary): THREE.Group {
  let group: THREE.Group;
  switch (data.type) {
    case 'fern':
      group = buildFernGroup(data, mats);
      break;
    case 'moss':
      group = buildMossGroup(data, mats);
      break;
    case 'stone':
      group = buildStoneGroup(data, mats);
      break;
    case 'driftwood':
      group = buildDriftwoodGroup(data, mats);
      break;
  }
  group.name = `Specimen_${data.type}_${data.id}`;
  group.userData.specimenId = data.id;
  group.userData.specimenType = data.type;
  return group;
}

export function disposeSpecimenGroup(group: THREE.Group, mats: SpecimenMaterialLibrary) {
  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      if (m.geometry && m.geometry !== mats.shadowPlaneGeo) {
        m.geometry.dispose();
      }
    }
  });
}
