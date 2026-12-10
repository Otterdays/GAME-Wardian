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
  mushroomCapMat: THREE.MeshPhysicalMaterial;
  mushroomStemMat: THREE.MeshStandardMaterial;
  crystalMat: THREE.MeshPhysicalMaterial;
  shadowMat: THREE.MeshBasicMaterial;
  colliderMat: THREE.MeshBasicMaterial;
  shadowPlaneGeo: THREE.PlaneGeometry;
  update: (windPhase: number, rain: number, wetness: number, windSway?: number, nightFactor?: number) => void;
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

// Tints the emissive glow by each vertex colour, so one shared material can glow teal, amber or violet.
// Un-patched clones (the placement ghost) fall back to the plain emissive colour.
function applyGlowShader(mat: THREE.MeshStandardMaterial, uTime: { value: number }, shimmer: number) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.uniforms.uShimmer = { value: shimmer };
    shader.vertexShader =
      `varying vec3 vGlowPos;\n` +
      shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vGlowPos = position;`);
    shader.fragmentShader =
      `uniform float uTime;\nuniform float uShimmer;\nvarying vec3 vGlowPos;\n` +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         float glowPower = max(emissive.r, max(emissive.g, emissive.b));
         float wave = 0.5 + 0.5 * sin(vGlowPos.y * 34.0 + vGlowPos.x * 21.0 + vGlowPos.z * 17.0 + uTime * 1.3);
         totalEmissiveRadiance = vColor.rgb * glowPower * (1.0 + uShimmer * (wave * wave * wave - 0.3));`,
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

  const glowTime = { value: 0 };

  const mushroomCapMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    emissive: new THREE.Color('#4cd4b8'),
    emissiveIntensity: 0.45,
    roughness: 0.46,
    metalness: 0.0,
    clearcoat: 0.35,
    clearcoatRoughness: 0.3,
    envMapIntensity: 0.55,
    side: THREE.DoubleSide,
  });
  applyGlowShader(mushroomCapMat, glowTime, 0.25);

  const mushroomStemMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.4,
  });

  const crystalMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    emissive: new THREE.Color('#5fb8c8'),
    emissiveIntensity: 0.16,
    roughness: 0.08,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    iridescence: 0.65,
    iridescenceIOR: 1.32,
    transparent: true,
    opacity: 0.86,
    envMapIntensity: 1.45,
    flatShading: true,
  });
  applyGlowShader(crystalMat, glowTime, 0.9);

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
    { mat: mushroomCapMat, dryRough: 0.46, wetRough: 0.16, darken: 0.9 },
    { mat: mushroomStemMat, dryRough: 0.78, wetRough: 0.4, darken: 0.84 },
    { mat: crystalMat, dryRough: 0.08, wetRough: 0.03, darken: 0.95 },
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
    mushroomCapMat,
    mushroomStemMat,
    crystalMat,
    shadowMat,
    colliderMat,
    shadowPlaneGeo,
    update: (windPhase: number, rain: number, wetness: number, windSway = 1, nightFactor = 0.35) => {
      const night = THREE.MathUtils.clamp(nightFactor, 0, 1);
      const pulse = Math.sin(windPhase * 1.6);
      glowTime.value = windPhase;
      mushroomCapMat.emissiveIntensity = (0.14 + night * night * 0.95 + night * 0.2) * (1 + pulse * 0.14);
      crystalMat.emissiveIntensity = (0.08 + night * 0.34) * (1 + pulse * 0.07);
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
      mushroomCapMat.dispose();
      mushroomStemMat.dispose();
      crystalMat.dispose();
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

function addMergedMesh(
  group: THREE.Group,
  geos: THREE.BufferGeometry[],
  material: THREE.Material,
  castShadow = true,
  receiveShadow = true,
) {
  const merged = safeMerge(geos);
  if (!merged) return;
  const mesh = new THREE.Mesh(merged, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  group.add(mesh);
}

// Layered polypore bracket: a thick scalloped half-disc growing toward +Z, painted in growth bands.
function createShelfFan(
  radius: number,
  thickness: number,
  phase: number,
  inner: THREE.Color,
  outer: THREE.Color,
  rim: THREE.Color,
): THREE.BufferGeometry {
  const arcSegs = 18;
  const radSegs = 6;
  const halfArc = 1.45;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let face = 0; face < 2; face++) {
    for (let v = 0; v <= radSegs; v++) {
      const q = v / radSegs;
      for (let u = 0; u <= arcSegs; u++) {
        const a = -halfArc + (u / arcSegs) * halfArc * 2;
        const r = radius * q * (1 + Math.sin(a * 7 + phase) * 0.07 * q);
        const lift = Math.sin(q * Math.PI * 0.8) * radius * 0.16 - q * q * radius * 0.12;
        const body = thickness * (1 - q * q);
        const ridge = Math.sin(q * 19) * thickness * 0.1;
        const y = face === 0 ? lift + body + ridge : lift - body * 0.35;
        positions.push(Math.sin(a) * r, y, Math.cos(a) * r);
      }
    }
  }

  const stride = arcSegs + 1;
  for (let face = 0; face < 2; face++) {
    const offset = face * stride * (radSegs + 1);
    for (let v = 0; v < radSegs; v++) {
      for (let u = 0; u < arcSegs; u++) {
        const a = offset + v * stride + u;
        const b = a + stride;
        if (face === 0) indices.push(a, b, a + 1, a + 1, b, b + 1);
        else indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }

  const base = new THREE.BufferGeometry();
  base.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  base.setIndex(indices);
  base.computeVertexNormals();
  const geo = bakeForMerge(base, inner);

  const pos = geo.attributes.position;
  const col = geo.attributes.color;
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const q = Math.min(1, Math.hypot(pos.getX(i), pos.getZ(i)) / radius);
    if (q > 0.86) tmp.copy(rim);
    else tmp.copy(inner).lerp(outer, q).multiplyScalar(0.86 + 0.24 * Math.abs(Math.sin(q * 11 + phase)));
    col.setXYZ(i, tmp.r, tmp.g, tmp.b);
  }
  return geo;
}

// Hexagonal prism with a pointed termination, base at the origin.
function createCrystalPrism(radius: number, height: number): THREE.BufferGeometry {
  return new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(radius * 0.84, 0),
      new THREE.Vector2(radius, height * 0.74),
      new THREE.Vector2(0, height),
    ],
    6,
  );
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

  // Coiled fiddlehead croziers unfurling at the crown
  const shootCol = data.variant === 1 ? new THREE.Color('#5c7a34') : new THREE.Color('#6f9a3a');
  const budGeo = new THREE.IcosahedronGeometry(0.008, 0);
  for (let f = 0; f < 4; f++) {
    const angle = (f / 4) * Math.PI * 2 + rand() * 0.9;
    const stalkH = 0.12 + rand() * 0.13;
    const coilR = 0.022 + rand() * 0.012;
    const lean = 0.025 + rand() * 0.025;
    const pts = [
      new THREE.Vector3(0, 0.04, 0.012),
      new THREE.Vector3(0, 0.04 + stalkH * 0.55, lean * 0.7),
    ];
    for (let k = 0; k <= 16; k++) {
      const u = k / 16;
      const theta = Math.PI - u * Math.PI * 3.1;
      const r = coilR * (1 - u * 0.72);
      pts.push(new THREE.Vector3(0, 0.04 + stalkH + Math.sin(theta) * r, lean + coilR + Math.cos(theta) * r));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const shoot = createTaperedTube(curve, 30, 0.0085, 0.0034, 5);
    shoot.rotateY(angle);
    stemGeos.push(bakeForMerge(shoot, stemBaseCol, shootCol, 0.04 + stalkH));

    const bud = budGeo.clone();
    const tip = curve.getPointAt(1);
    bud.translate(tip.x, tip.y, tip.z);
    bud.rotateY(angle);
    stemGeos.push(bakeForMerge(bud, shootCol));
  }
  budGeo.dispose();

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

  // Star-moss tufts bristling from the cushions
  const tuftCount = data.variant === 2 ? 22 : 12;
  const bladeBase = new THREE.ConeGeometry(0.0055, 0.05, 3);
  bladeBase.translate(0, 0.025, 0);
  const tuftLow = new THREE.Color().setHSL(0.27, 0.5, 0.24);
  const tuftHigh = new THREE.Color().setHSL(0.23, 0.6, 0.46);
  for (let t = 0; t < tuftCount; t++) {
    const ang = rand() * Math.PI * 2;
    const rad = 0.04 + rand() * 0.19;
    const baseY = Math.max(0.012, 0.1 * (1 - rad / 0.24));
    for (let b = 0; b < 4; b++) {
      const blade = bakeForMerge(bladeBase.clone(), tuftLow, tuftHigh, 0.05);
      blade.rotateZ(0.2 + rand() * 0.6);
      blade.rotateY((b / 4) * Math.PI * 2 + rand());
      blade.translate(Math.cos(ang) * rad, baseY, Math.sin(ang) * rad);
      cushionGeos.push(blade);
    }
  }
  bladeBase.dispose();

  const mergedCushions = safeMerge(cushionGeos);
  if (mergedCushions) {
    const mesh = new THREE.Mesh(mergedCushions, mats.mossMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  const sporeCount = data.variant === 2 ? 20 : 8;
  const stalkCol = new THREE.Color('#635428');
  const capCol = new THREE.Color('#b67f2c');
  const baseCap = new THREE.SphereGeometry(0.011, 7, 5);
  baseCap.scale(1, 1.45, 1);
  const lidCol = new THREE.Color('#8a3d1e');
  const baseLid = new THREE.ConeGeometry(0.0075, 0.016, 6);
  baseLid.translate(0, 0.02, 0);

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

    const lid = baseLid.clone();
    lid.rotateX(0.45);
    lid.rotateY(ang);
    lid.translate(tip.x, tip.y, tip.z);
    sporeGeos.push(bakeForMerge(lid, lidCol));
  }
  baseCap.dispose();
  baseLid.dispose();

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

    // Quartz facets seeded onto the boulder's upper surface
    const glintGeos: THREE.BufferGeometry[] = [];
    const surface = heroGeo.attributes.position;
    const glintBase = new THREE.OctahedronGeometry(0.014, 0);
    glintBase.scale(0.8, 1.5, 0.8);
    const glintLow = new THREE.Color('#9fb6c4');
    const glintHigh = new THREE.Color('#eef8ff');
    for (let attempt = 0, placed = 0; attempt < 60 && placed < 4; attempt++) {
      const v = Math.floor(rand() * surface.count);
      if (surface.getY(v) < 0.11) continue;
      placed++;
      for (let c = 0; c < 3; c++) {
        const glint = glintBase.clone();
        glint.scale(1 - c * 0.22, 1 - c * 0.22, 1 - c * 0.22);
        glint.rotateZ((rand() - 0.5) * 1.3);
        glint.rotateY(rand() * Math.PI * 2);
        glint.translate(
          surface.getX(v) + (rand() - 0.5) * 0.028,
          surface.getY(v) + 0.002,
          surface.getZ(v) + (rand() - 0.5) * 0.028,
        );
        glintGeos.push(bakeForMerge(glint, glintLow, glintHigh, 0.34));
      }
    }
    glintBase.dispose();
    addMergedMesh(group, glintGeos, mats.crystalMat, false, true);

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

  // Tiny shelf fungi and moss tufts nestled in bark crevices
  const fungiGeos: THREE.BufferGeometry[] = [];
  const tuftGeos: THREE.BufferGeometry[] = [];
  const trunkStart = data.variant === 2 ? 0.11 : 0.078;
  const trunkEnd = data.variant === 2 ? 0.055 : 0.014;
  const spots = [0.18, 0.28, 0.34, 0.58, 0.7];
  for (let i = 0; i < spots.length; i++) {
    const t = spots[i];
    const pt = mainCurve.getPointAt(t);
    const tan = mainCurve.getTangentAt(t);
    const side = new THREE.Vector3(-tan.z, 0, tan.x);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize().multiplyScalar(i % 2 === 0 ? 1 : -1);
    const radius = THREE.MathUtils.lerp(trunkStart, trunkEnd, Math.pow(t, 0.85)) * 0.85;

    if (i < 3) {
      const fan = createShelfFan(
        0.046 - i * 0.008,
        0.011,
        rand() * 6,
        new THREE.Color('#6e3f1c'),
        new THREE.Color('#bd7c34'),
        new THREE.Color('#ead3a0'),
      );
      fan.rotateY(Math.atan2(side.x, side.z));
      fan.translate(pt.x + side.x * radius, pt.y, pt.z + side.z * radius);
      fungiGeos.push(fan);
    } else {
      for (let c = 0; c < 3; c++) {
        const tuft = createSculptedDome(0.026 - c * 0.005, 0.019 - c * 0.003, data.seed + i * 13 + c, 1);
        tuft.translate(
          pt.x + side.x * radius * 0.4 + tan.x * (c - 1) * 0.03,
          pt.y + radius * 0.75 + tan.y * (c - 1) * 0.03,
          pt.z + side.z * radius * 0.4 + tan.z * (c - 1) * 0.03,
        );
        tuftGeos.push(bakeForMerge(tuft, new THREE.Color('#2f5a20'), new THREE.Color('#6a9a38'), 0.45));
      }
    }
  }
  addMergedMesh(group, fungiGeos, mats.sporeMat);
  addMergedMesh(group, tuftGeos, mats.mossMat);

  attachSharedShadowAndCollider(group, mats, data.id, 0.4, 0.36, 0.55);
  return group;
}

function buildChanterelleCluster(
  data: SpecimenData,
  rand: () => number,
  capGeos: THREE.BufferGeometry[],
  stemGeos: THREE.BufferGeometry[],
) {
  const stemLow = new THREE.Color('#c9b58c');
  const stemHigh = new THREE.Color('#f2e3bd');
  // [x, z, stem height, cap radius]
  const layout = [
    [0.0, 0.0, 0.25, 0.15],
    [0.17, 0.06, 0.16, 0.11],
    [-0.15, 0.1, 0.13, 0.1],
    [-0.08, -0.16, 0.18, 0.09],
    [0.1, -0.13, 0.08, 0.065],
    [0.05, 0.19, 0.055, 0.052],
  ];

  layout.forEach(([x, z, h, capR], idx) => {
    const stemH = h * (0.9 + rand() * 0.2);
    const topX = x * 1.22 + (rand() - 0.5) * 0.025;
    const topZ = z * 1.22 + (rand() - 0.5) * 0.025;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x * 0.7, 0, z * 0.7),
      new THREE.Vector3(x * 0.98, stemH * 0.55, z * 0.98),
      new THREE.Vector3(topX, stemH, topZ),
    ]);
    stemGeos.push(
      bakeForMerge(createTaperedTube(curve, 8, capR * 0.2, capR * 0.17, 8), stemLow, stemHigh, stemH),
    );

    const phase = rand() * Math.PI * 2;
    const capH = capR * 0.7;
    const flute = (v: THREE.Vector3) => {
      const a = Math.atan2(v.x, v.z);
      const f = Math.min(1, Math.hypot(v.x, v.z) / capR);
      const wave = 1 + Math.sin(a * 5 + phase) * 0.11 * f;
      v.x *= wave;
      v.z *= wave;
      v.y += Math.sin(a * 7 + phase) * capR * 0.11 * f * f;
      return v;
    };
    const underside = [
      new THREE.Vector2(capR * 0.16, -0.008),
      new THREE.Vector2(capR * 0.34, capH * 0.34),
      new THREE.Vector2(capR * 0.68, capH * 0.68),
      new THREE.Vector2(capR, capH * 0.92),
    ];
    const profile = [
      ...underside,
      new THREE.Vector2(capR * 0.97, capH * 1.06),
      new THREE.Vector2(capR * 0.7, capH * 0.98),
      new THREE.Vector2(capR * 0.32, capH * 0.72),
      new THREE.Vector2(0, capH * 0.56),
    ];
    const lathe = new THREE.LatheGeometry(profile, 35);
    const lp = lathe.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < lp.count; i++) {
      flute(v.fromBufferAttribute(lp, i));
      lp.setXYZ(i, v.x, v.y, v.z);
    }
    lathe.computeVertexNormals();
    const cap = bakeForMerge(
      lathe,
      new THREE.Color('#a8561a'),
      new THREE.Color(idx % 3 === 2 ? '#f6c85a' : '#eda02c'),
      capH,
    );
    cap.translate(topX, stemH, topZ);
    capGeos.push(cap);

    const gillCount = capR > 0.09 ? 18 : 12;
    for (let g = 0; g < gillCount; g++) {
      const a = (g / gillCount) * Math.PI * 2;
      const pts = underside.map((p) =>
        flute(new THREE.Vector3(Math.sin(a) * p.x * 1.015, p.y - 0.003, Math.cos(a) * p.x * 1.015)),
      );
      const ridge = bakeForMerge(
        createTaperedTube(new THREE.CatmullRomCurve3(pts), 6, 0.0045, 0.0022, 3),
        new THREE.Color('#ffd98a'),
      );
      ridge.translate(topX, stemH, topZ);
      capGeos.push(ridge);
    }
  });
}

function buildFairyRing(
  data: SpecimenData,
  rand: () => number,
  capGeos: THREE.BufferGeometry[],
  stemGeos: THREE.BufferGeometry[],
) {
  const stemLow = new THREE.Color('#bfae92');
  const stemHigh = new THREE.Color('#f4ead2');
  const palette = [
    ['#2f9e9a', '#8ff5dc'],
    ['#6a4cc4', '#c3a6ff'],
    ['#2c86b8', '#9be4ff'],
  ];
  const count = 11;

  for (let i = 0; i < count; i++) {
    const inner = i >= 9;
    const a = (i / 9) * Math.PI * 2 + (rand() - 0.5) * 0.4;
    const dist = inner ? 0.03 + rand() * 0.06 : 0.21 + (rand() - 0.5) * 0.06;
    const x = Math.cos(a) * dist;
    const z = Math.sin(a) * dist;
    const stemH = inner ? 0.2 + rand() * 0.09 : 0.08 + rand() * 0.13;
    const capR = 0.032 + stemH * 0.16 + rand() * 0.012;
    const leanX = (rand() - 0.5) * 0.07;
    const leanZ = (rand() - 0.5) * 0.07;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, 0, z),
      new THREE.Vector3(x - leanX * 0.3, stemH * 0.5, z - leanZ * 0.3),
      new THREE.Vector3(x + leanX, stemH, z + leanZ),
    ]);
    stemGeos.push(bakeForMerge(createTaperedTube(curve, 8, 0.012, 0.0065, 6), stemLow, stemHigh, stemH));

    const collar = new THREE.TorusGeometry(0.0105, 0.0035, 5, 10);
    collar.rotateX(Math.PI / 2);
    const cp = curve.getPointAt(0.72);
    collar.translate(cp.x, cp.y, cp.z);
    stemGeos.push(bakeForMerge(collar, stemHigh));

    // Alternate rounded domes with taller pointed bells
    const capH = capR * (i % 2 === 0 ? 0.72 : 1.15);
    const profile = [
      new THREE.Vector2(capR * 0.96, -capH * 0.05),
      new THREE.Vector2(capR, capH * 0.12),
      new THREE.Vector2(capR * 0.82, capH * 0.56),
      new THREE.Vector2(capR * 0.46, capH * 0.9),
      new THREE.Vector2(0, capH),
    ];
    const [low, high] = palette[i % palette.length];
    const dome = bakeForMerge(new THREE.LatheGeometry(profile, 16), new THREE.Color(low), new THREE.Color(high), capH);

    // Pleated gill disc under the cap
    const disc = new THREE.CircleGeometry(capR * 0.95, 28);
    disc.rotateX(Math.PI / 2);
    const dp = disc.attributes.position;
    for (let k = 1; k < dp.count; k++) dp.setY(k, k % 2 === 0 ? 0.0045 : -0.002);
    dp.setY(0, capH * 0.28);
    disc.computeVertexNormals();
    const gills = bakeForMerge(disc, new THREE.Color(high));

    for (const part of [dome, gills]) {
      part.rotateX(leanZ * 3);
      part.rotateZ(-leanX * 3);
      part.translate(x + leanX, stemH - capH * 0.12, z + leanZ);
      capGeos.push(part);
    }
  }
}

function buildShelfFungi(
  data: SpecimenData,
  mats: SpecimenMaterialLibrary,
  group: THREE.Group,
  rand: () => number,
  capGeos: THREE.BufferGeometry[],
) {
  const nubCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.02, 0),
    new THREE.Vector3(0.015, 0.15, -0.01),
    new THREE.Vector3(-0.01, 0.34, 0.01),
  ]);
  const barkLow = new THREE.Color('#2a1e15');
  const barkHigh = new THREE.Color('#58432f');
  const woodGeos = [bakeForMerge(createTaperedTube(nubCurve, 12, 0.12, 0.072, 10), barkLow, barkHigh, 0.34)];
  for (let r = 0; r < 3; r++) {
    const a = (r / 3) * Math.PI * 2 + rand();
    const root = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.09, 0),
      new THREE.Vector3(Math.cos(a) * 0.13, 0.035, Math.sin(a) * 0.13),
      new THREE.Vector3(Math.cos(a) * 0.23, 0.002, Math.sin(a) * 0.23),
    ]);
    woodGeos.push(bakeForMerge(createTaperedTube(root, 8, 0.045, 0.01, 6), barkLow, barkHigh, 0.2));
  }
  addMergedMesh(group, woodGeos, mats.woodMat);

  // [height, facing angle, radius]
  const shelves = [
    [0.07, 0.25, 0.17],
    [0.14, -0.35, 0.145],
    [0.215, 0.45, 0.12],
    [0.275, -0.1, 0.095],
    [0.11, 2.4, 0.11],
    [0.2, 2.9, 0.085],
    [0.09, -2.0, 0.08],
  ];
  shelves.forEach(([y, facing, radius]) => {
    const a = facing + (rand() - 0.5) * 0.25;
    const fan = createShelfFan(
      radius,
      radius * 0.17,
      rand() * 6,
      new THREE.Color('#7a3208'),
      new THREE.Color('#e08a1e'),
      new THREE.Color('#ffd27a'),
    );
    fan.rotateY(a);
    const trunk = nubCurve.getPointAt(THREE.MathUtils.clamp(y / 0.36, 0, 1));
    fan.translate(trunk.x + Math.sin(a) * 0.07, y, trunk.z + Math.cos(a) * 0.07);
    capGeos.push(fan);
  });

  const top = nubCurve.getPointAt(1);
  const moss = createSculptedDome(0.085, 0.05, data.seed + 41, 2);
  moss.translate(top.x, top.y - 0.008, top.z);
  addMergedMesh(
    group,
    [bakeForMerge(moss, new THREE.Color('#254d1e'), new THREE.Color('#548537'), 0.4)],
    mats.mossMat,
  );
}

function buildMushroomGroup(data: SpecimenData, mats: SpecimenMaterialLibrary): THREE.Group {
  const rand = seededRand(data.seed);
  const group = new THREE.Group();
  const capGeos: THREE.BufferGeometry[] = [];
  const stemGeos: THREE.BufferGeometry[] = [];

  if (data.variant === 1) buildFairyRing(data, rand, capGeos, stemGeos);
  else if (data.variant === 2) buildShelfFungi(data, mats, group, rand, capGeos);
  else buildChanterelleCluster(data, rand, capGeos, stemGeos);

  addMergedMesh(group, stemGeos, mats.mushroomStemMat);
  addMergedMesh(group, capGeos, mats.mushroomCapMat);

  if (data.variant !== 2) {
    const mound = createSculptedDome(data.variant === 1 ? 0.2 : 0.17, 0.042, data.seed + 23, 2);
    addMergedMesh(
      group,
      [bakeForMerge(mound, new THREE.Color('#1d3818'), new THREE.Color('#3d6429'), 0.05)],
      mats.mossMat,
    );
  }

  attachSharedShadowAndCollider(group, mats, data.id, 0.33, 0.29, data.variant === 1 ? 0.34 : 0.38);
  return group;
}

function buildQuartzCluster(
  data: SpecimenData,
  rand: () => number,
  crystalGeos: THREE.BufferGeometry[],
  rockGeos: THREE.BufferGeometry[],
) {
  const matrix = createSculptedRock(0.2, 0.46, 0.22, data.seed, 1);
  rockGeos.push(bakeForMerge(matrix, new THREE.Color('#3b3a40'), new THREE.Color('#6d6a74'), 0.16));

  const low = new THREE.Color('#8d82c0');
  const high = new THREE.Color('#e9f4ff');
  const count = 13;
  for (let i = 0; i < count; i++) {
    const hero = i === 0;
    const outer = i > 6;
    const a = i * 2.39996 + rand() * 0.4;
    const dist = hero ? 0 : outer ? 0.12 + rand() * 0.05 : 0.065 + rand() * 0.04;
    const height = hero ? 0.46 : outer ? 0.11 + rand() * 0.09 : 0.22 + rand() * 0.13;
    const radius = hero ? 0.062 : outer ? 0.022 + rand() * 0.012 : 0.032 + rand() * 0.016;
    const tilt = hero ? 0.05 : outer ? 0.65 + rand() * 0.35 : 0.28 + rand() * 0.28;
    const prism = bakeForMerge(createCrystalPrism(radius, height), low, high, height);
    prism.rotateY(rand() * Math.PI);
    prism.rotateZ(-tilt);
    prism.rotateY(a);
    prism.translate(Math.cos(a) * dist, outer ? 0.055 : 0.085, -Math.sin(a) * dist);
    crystalGeos.push(prism);
  }
}

function buildEmeraldGeode(
  data: SpecimenData,
  rand: () => number,
  crystalGeos: THREE.BufferGeometry[],
  rockGeos: THREE.BufferGeometry[],
) {
  const low = new THREE.Color('#0b6b45');
  const high = new THREE.Color('#7dffc0');
  const up = new THREE.Vector3(0, 1, 0);

  // Two cupped halves of one split nodule: [radius, x, z, tilt, facing, teeth]
  const halves = [
    [0.23, -0.05, -0.03, 0.55, 0.15, 56],
    [0.135, 0.2, 0.11, 0.4, 1.05, 24],
  ];

  halves.forEach(([R, x, z, tilt, facing, teeth], h) => {
    const phase = rand() * Math.PI * 2;
    const deform = (v: THREE.Vector3) => {
      const a = Math.atan2(v.x, v.z);
      const wobble = 1 + Math.sin(a * 3 + phase) * 0.09 + Math.sin(a * 7 + phase * 2) * 0.045;
      v.x *= wobble;
      v.z *= wobble;
      // Back wall rises higher than the front lip
      v.y *= 1 + Math.max(0, -Math.cos(a)) * 0.35 + Math.sin(a * 5 + phase) * 0.07;
      return v;
    };
    const place = (geo: THREE.BufferGeometry) => {
      geo.rotateX(tilt);
      geo.rotateY(facing);
      geo.translate(x, R * 0.3, z);
      return geo;
    };

    const profile = [
      [0, -0.12],
      [0.62, -0.06],
      [0.98, 0.3],
      [1.0, 0.62],
      [0.9, 0.7],
      [0.78, 0.64],
      [0.62, 0.36],
      [0.34, 0.24],
      [0, 0.2],
    ].map(([r, y]) => new THREE.Vector2(r * R, y * R));
    const shell = new THREE.LatheGeometry(profile, 22);
    const sp = shell.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < sp.count; i++) {
      deform(v.fromBufferAttribute(sp, i));
      sp.setXYZ(i, v.x, v.y, v.z);
    }
    const faceted = shell.toNonIndexed();
    shell.dispose();
    faceted.computeVertexNormals();
    rockGeos.push(place(bakeForMerge(faceted, new THREE.Color('#1d2022'), new THREE.Color('#454b4d'), R * 0.7)));

    for (let i = 0; i < teeth; i++) {
      const q = Math.sqrt((i + 0.5) / teeth);
      const a = i * 2.39996 + h;
      const r = q * R * 0.72;
      const y = R * (0.2 + 0.36 * Math.pow(q, 3));
      const base = deform(new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r));
      const dir = new THREE.Vector3(0, R * 1.15, 0).sub(base).normalize();
      dir.x += (rand() - 0.5) * 0.35;
      dir.z += (rand() - 0.5) * 0.35;
      const length = R * (0.17 + rand() * 0.2) * (1.2 - q * 0.45);
      const tooth = bakeForMerge(createCrystalPrism(length * 0.27, length), low, high, length);
      tooth.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.normalize()));
      tooth.translate(base.x, base.y - 0.004, base.z);
      crystalGeos.push(place(tooth));
    }
  });
}

function buildMoonstoneSpire(
  data: SpecimenData,
  rand: () => number,
  crystalGeos: THREE.BufferGeometry[],
  rockGeos: THREE.BufferGeometry[],
) {
  const slateLow = new THREE.Color('#2c3238');
  const slateHigh = new THREE.Color('#525b63');
  const base = createSculptedRock(0.2, 0.34, 0.16, data.seed, 1);
  rockGeos.push(bakeForMerge(base, slateLow, slateHigh, 0.12));
  const chip = createSculptedRock(0.095, 0.42, 0.2, data.seed + 5, 1);
  chip.translate(0.16, 0, 0.08);
  rockGeos.push(bakeForMerge(chip, slateLow, slateHigh, 0.08));

  const low = new THREE.Color('#6f86c9');
  const high = new THREE.Color('#e6fbff');
  // [x, z, height, radius, lean]
  const spires = [
    [-0.05, 0.0, 0.62, 0.062, 0.07],
    [0.075, -0.02, 0.46, 0.048, -0.17],
    [-0.12, 0.08, 0.19, 0.028, 0.5],
    [0.03, 0.11, 0.15, 0.024, -0.2],
    [0.13, 0.05, 0.13, 0.022, -0.65],
  ];
  for (const [x, z, height, radius, lean] of spires) {
    const prism = bakeForMerge(createCrystalPrism(radius, height), low, high, height);
    prism.rotateY(rand() * Math.PI);
    prism.rotateZ(lean);
    prism.translate(x, 0.065, z);
    crystalGeos.push(prism);
  }

  const shardBase = new THREE.OctahedronGeometry(0.019, 0);
  shardBase.scale(0.75, 1.9, 0.75);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rand() * 0.5;
    const dist = 0.17 + rand() * 0.07;
    const size = 0.6 + rand() * 0.6;
    const shard = bakeForMerge(shardBase.clone(), high);
    shard.scale(size, size, size);
    shard.rotateZ((rand() - 0.5) * 0.8);
    shard.rotateY(a);
    shard.translate(Math.cos(a) * dist, 0.2 + rand() * 0.34, Math.sin(a) * dist);
    crystalGeos.push(shard);
  }
  shardBase.dispose();
}

function buildCrystalGroup(data: SpecimenData, mats: SpecimenMaterialLibrary): THREE.Group {
  const rand = seededRand(data.seed);
  const group = new THREE.Group();
  const crystalGeos: THREE.BufferGeometry[] = [];
  const rockGeos: THREE.BufferGeometry[] = [];

  if (data.variant === 1) buildEmeraldGeode(data, rand, crystalGeos, rockGeos);
  else if (data.variant === 2) buildMoonstoneSpire(data, rand, crystalGeos, rockGeos);
  else buildQuartzCluster(data, rand, crystalGeos, rockGeos);

  addMergedMesh(group, rockGeos, mats.stoneMat);
  addMergedMesh(group, crystalGeos, mats.crystalMat);

  const colHeight = data.variant === 1 ? 0.28 : data.variant === 2 ? 0.66 : 0.52;
  attachSharedShadowAndCollider(group, mats, data.id, 0.33, 0.29, colHeight);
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
    case 'mushroom':
      group = buildMushroomGroup(data, mats);
      break;
    case 'crystal':
      group = buildCrystalGroup(data, mats);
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
