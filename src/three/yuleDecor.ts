import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundOuterY, TARN_CENTER_X, TARN_CENTER_Z } from './outerSanctuary';
import type { ProceduralTextureSet } from './textures';

export interface YuleDecorAssembly {
  group: THREE.Group;
  haloPoints: { pos: [number, number, number]; size: number; phase: number }[];
  setPixelRatio: (pixelRatio: number) => void;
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

function createTartanRunnerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5e1419';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle woven linen threads
  for (let i = 0; i < 256; i += 2) {
    ctx.fillStyle = i % 4 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.03)';
    ctx.fillRect(i, 0, 1, 256);
    ctx.fillRect(0, i, 256, 1);
  }

  // Deep forest-green & midnight tartan checks
  ctx.fillStyle = 'rgba(18, 56, 36, 0.72)';
  [24, 152].forEach((p) => {
    ctx.fillRect(p, 0, 44, 256);
    ctx.fillRect(0, p, 256, 44);
  });

  // Thin brushed-gold pinstripe threads
  ctx.fillStyle = 'rgba(218, 178, 92, 0.8)';
  [20, 72, 148, 200].forEach((p) => {
    ctx.fillRect(p, 0, 3, 256);
    ctx.fillRect(0, p, 256, 3);
  });

  ctx.fillStyle = 'rgba(255, 240, 210, 0.25)';
  [120, 248].forEach((p) => {
    ctx.fillRect(p, 0, 2, 256);
    ctx.fillRect(0, p, 256, 2);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 4;
  return tex;
}

function createRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Builds a single drooping sculpted Nordmann fir bough spray with feathered scalloped needle volume,
 * underside blue-green depth, and natural snow-frosted tip highlights.
 */
function buildFirBoughSpray(
  length: number,
  width: number,
  droop: number,
  yaw: number,
  liftAngle: number,
  originX: number,
  originY: number,
  originZ: number,
  frosted: boolean,
  seed: number,
): THREE.BufferGeometry {
  const rand = createRng(seed);
  const segs = 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cShadow = new THREE.Color('#0a1b10');
  const cMid = new THREE.Color('#163b24');
  const cBright = new THREE.Color('#214f31');
  const cFrost = new THREE.Color('#d2e2ec');
  const tmpCol = new THREE.Color();

  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const rx = -sinY;
  const rz = cosY;

  for (let s = 0; s <= segs; s++) {
    const t = s / segs;
    const reach = t * length;
    const archY =
      originY +
      Math.sin(liftAngle) * reach -
      droop * Math.pow(t, 1.58) +
      Math.pow(t, 3.1) * droop * 0.28;
    const scallop = 1.0 + Math.sin(t * Math.PI * 3.5 + seed * 0.37) * 0.2;
    const halfW = width * Math.sin(Math.pow(t, 0.54) * Math.PI * 0.94) * scallop + 0.018 * (1 - t);
    const thickTop = (1 - t * 0.82) * Math.min(0.14, width * 0.32);
    const thickBot = (1 - t * 0.76) * Math.min(0.1, width * 0.24);

    const cx = originX + cosY * reach;
    const cz = originZ + sinY * reach;

    const ringPts: [number, number, number, number][] = [
      [cx, archY + thickTop, cz, 1.0], // top ridge
      [cx + rx * halfW, archY - thickTop * 0.22, cz + rz * halfW, 0.58], // right needle fan
      [cx, archY - thickBot, cz, 0.0], // underside keel
      [cx - rx * halfW, archY - thickTop * 0.22, cz - rz * halfW, 0.58], // left needle fan
    ];

    const frostPatch = frosted
      ? THREE.MathUtils.clamp((rand() * 0.42 + 0.36) * smoothstep(0.32, 0.9, t), 0, 1)
      : 0;

    for (let k = 0; k < 4; k++) {
      const [px, py, pz, topMask] = ringPts[k];
      positions.push(px, py, pz);
      uvs.push(k * 0.35, t * 2.2);

      tmpCol.copy(cShadow).lerp(seed % 2 === 0 ? cMid : cBright, smoothstep(0.0, 0.48, t));
      if (topMask > 0.35 && frostPatch > 0.01) {
        tmpCol.lerp(cFrost, frostPatch * (k === 0 ? 0.72 : 0.4));
      } else if (k === 2) {
        tmpCol.multiplyScalar(0.72);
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

/**
 * Builds an articulated multi-tier Hogwarts Nordmann Fir tree crown with exposed inner branch limbs,
 * radiating scalloped bough sprays, feathered lateral sub-branchlets, and an upright leader tip.
 */
function addSculptedYuleFirCrown(
  foliageGeos: THREE.BufferGeometry[],
  barkGeos: THREE.BufferGeometry[],
  cx: number,
  baseY: number,
  cz: number,
  height: number,
  maxRadius: number,
  tierCount: number,
  frosted: boolean,
  seedOffset = 100,
) {
  const rand = createRng(4821 + seedOffset);

  for (let tier = 0; tier < tierCount; tier++) {
    const frac = tierCount === 1 ? 0 : tier / (tierCount - 1);
    const tierY = baseY + frac * height;
    const boughs = Math.max(5, Math.round(10 - frac * 5.2));
    const baseLen = THREE.MathUtils.lerp(maxRadius, maxRadius * 0.22, Math.pow(frac, 0.84));
    const baseW = THREE.MathUtils.lerp(0.42, 0.14, frac);
    const droop = THREE.MathUtils.lerp(0.38, 0.08, frac);
    const liftAngle = THREE.MathUtils.lerp(-0.04, 0.34, frac);

    for (let b = 0; b < boughs; b++) {
      const yaw = (b / boughs) * Math.PI * 2 + tier * 0.618 + (rand() - 0.5) * 0.22;
      const len = baseLen * (0.88 + rand() * 0.24);
      const w = baseW * (0.9 + rand() * 0.2);

      // Visible woody branch limb tucked inside the needle spray
      if (frac < 0.85) {
        const limbLen = len * 0.62;
        const limbCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(cx, tierY, cz),
          new THREE.Vector3(
            cx + Math.cos(yaw) * limbLen * 0.55,
            tierY + Math.sin(liftAngle) * limbLen * 0.55 - droop * 0.16,
            cz + Math.sin(yaw) * limbLen * 0.55,
          ),
          new THREE.Vector3(
            cx + Math.cos(yaw) * limbLen,
            tierY + Math.sin(liftAngle) * limbLen - droop * 0.38,
            cz + Math.sin(yaw) * limbLen,
          ),
        ]);
        const limbR = THREE.MathUtils.lerp(0.036, 0.012, frac) * (maxRadius / 1.85);
        barkGeos.push(new THREE.TubeGeometry(limbCurve, 4, Math.max(0.008, limbR), 5, false));
      }

      // Primary sculpted bough spray
      foliageGeos.push(
        buildFirBoughSpray(
          len,
          w,
          droop,
          yaw,
          liftAngle,
          cx,
          tierY,
          cz,
          frosted,
          seedOffset + tier * 97 + b * 19,
        ),
      );

      // Feathered lateral sub-branchlets fanning off outer half of larger boughs
      if (len > maxRadius * 0.36) {
        const forkDist = len * 0.42;
        const forkY = tierY + Math.sin(liftAngle) * forkDist - droop * 0.22;
        const fx = cx + Math.cos(yaw) * forkDist;
        const fz = cz + Math.sin(yaw) * forkDist;
        [-0.46, 0.46].forEach((angOff, sideIdx) => {
          foliageGeos.push(
            buildFirBoughSpray(
              len * 0.52,
              w * 0.64,
              droop * 0.58,
              yaw + angOff,
              liftAngle + 0.06,
              fx,
              forkY,
              fz,
              frosted,
              seedOffset + tier * 131 + b * 31 + sideIdx * 7,
            ),
          );
        });
      }

      // Secondary lower-fill spray on bottom 65% of crown for plush depth
      if (frac < 0.65 && b % 2 === 0) {
        foliageGeos.push(
          buildFirBoughSpray(
            len * 0.72,
            w * 0.78,
            droop * 0.84,
            yaw + 0.32,
            liftAngle - 0.11,
            cx,
            tierY - 0.14 * (maxRadius / 1.85),
            cz,
            frosted,
            seedOffset + tier * 173 + b * 23,
          ),
        );
      }
    }
  }

  // Upright leader tuft supporting the Bethlehem star topper
  const topY = baseY + height;
  for (let s = 0; s < 5; s++) {
    foliageGeos.push(
      buildFirBoughSpray(
        maxRadius * 0.22,
        0.095,
        0.02,
        (s / 5) * Math.PI * 2 + 0.2,
        1.14,
        cx,
        topY - 0.06,
        cz,
        frosted,
        seedOffset + 900 + s,
      ),
    );
  }
}

function addPineBoughTiers(
  targetGeos: THREE.BufferGeometry[],
  cx: number,
  baseY: number,
  cz: number,
  height: number,
  maxRadius: number,
  tierCount: number,
  frosted: boolean,
) {
  for (let tier = 0; tier < tierCount; tier++) {
    const frac = tierCount === 1 ? 0 : tier / (tierCount - 1);
    const y = baseY + frac * height;
    const boughs = Math.max(5, Math.round(9 - frac * 4));
    const len = THREE.MathUtils.lerp(maxRadius, maxRadius * 0.24, Math.pow(frac, 0.85));
    const w = THREE.MathUtils.lerp(maxRadius * 0.24, maxRadius * 0.09, frac);
    const droop = THREE.MathUtils.lerp(maxRadius * 0.2, maxRadius * 0.04, frac);
    const lift = THREE.MathUtils.lerp(-0.04, 0.34, frac);

    for (let b = 0; b < boughs; b++) {
      const yaw = (b / boughs) * Math.PI * 2 + tier * 0.58;
      targetGeos.push(buildFirBoughSpray(len, w, droop, yaw, lift, cx, y, cz, frosted, 700 + tier * 53 + b * 11));
    }
  }
}

function buildPleatedTreeSkirt(
  cx: number,
  floorY: number,
  cz: number,
  innerR: number,
  outerR: number,
  centerH: number,
  folds = 14,
): THREE.BufferGeometry {
  const radialSegs = 56;
  const ringSegs = 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r <= ringSegs; r++) {
    const t = r / ringSegs;
    const rad = THREE.MathUtils.lerp(innerR, outerR, t);
    for (let s = 0; s <= radialSegs; s++) {
      const a = (s / radialSegs) * Math.PI * 2;
      const pleat = Math.sin(a * folds) * 0.026 * Math.sin(t * Math.PI * 0.85) + Math.cos(a * 5.0) * 0.01 * t;
      const drapeH = THREE.MathUtils.lerp(centerH, 0.018, Math.pow(t, 0.82)) + Math.max(0, pleat);
      positions.push(cx + Math.cos(a) * rad, floorY + drapeH, cz + Math.sin(a) * rad);
      uvs.push(s / radialSegs, t);
    }
  }

  const stride = radialSegs + 1;
  for (let r = 0; r < ringSegs; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const i0 = r * stride + s;
      const i1 = i0 + 1;
      const i2 = i0 + stride;
      const i3 = i2 + 1;
      indices.push(i0, i2, i3);
      indices.push(i0, i3, i1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function addVelvetBow(
  ribbonGeos: THREE.BufferGeometry[],
  x: number,
  y: number,
  z: number,
  yaw: number,
  scale = 1.0,
) {
  [-0.12 * scale, 0.12 * scale].forEach((side, idx) => {
    const loop = new THREE.TorusGeometry(0.1 * scale, 0.036 * scale, 6, 12);
    loop.scale(1.28, 0.78, 0.56);
    loop.rotateZ(idx === 0 ? 0.24 : -0.24);
    loop.rotateY(yaw);
    loop.translate(x + Math.cos(yaw) * side, y, z - Math.sin(yaw) * side);
    ribbonGeos.push(loop);

    // Draped ribbon tail hanging downward from knot
    const tail = new THREE.BoxGeometry(0.052 * scale, 0.22 * scale, 0.012 * scale);
    tail.rotateZ(idx === 0 ? 0.22 : -0.22);
    tail.rotateX(0.08);
    tail.rotateY(yaw);
    tail.translate(x + Math.cos(yaw) * (side * 0.45), y - 0.11 * scale, z - Math.sin(yaw) * (side * 0.45));
    ribbonGeos.push(tail);
  });
  const knot = new THREE.SphereGeometry(0.056 * scale, 7, 6);
  knot.translate(x, y, z);
  ribbonGeos.push(knot);
}

function addCelestialStar(
  starMat: THREE.MeshStandardMaterial,
  brassGeos: THREE.BufferGeometry[],
  group: THREE.Group,
  x: number,
  y: number,
  z: number,
  scale: number,
) {
  // Primary elongated N-S and E-W faceted spikes
  const rayA = new THREE.OctahedronGeometry(0.24 * scale, 0);
  rayA.scale(0.46, 1.85, 0.24);
  rayA.translate(x, y, z);

  const rayB = new THREE.OctahedronGeometry(0.21 * scale, 0);
  rayB.scale(1.68, 0.46, 0.24);
  rayB.translate(x, y, z);

  // Diagonal 4 secondary star rays
  const rayC = new THREE.OctahedronGeometry(0.16 * scale, 0);
  rayC.scale(1.18, 0.42, 0.22);
  rayC.rotateZ(Math.PI / 4);
  rayC.translate(x, y, z);

  const rayD = new THREE.OctahedronGeometry(0.16 * scale, 0);
  rayD.scale(1.18, 0.42, 0.22);
  rayD.rotateZ(-Math.PI / 4);
  rayD.translate(x, y, z);

  const cabochon = new THREE.OctahedronGeometry(0.085 * scale, 1);
  cabochon.scale(1, 1, 0.58);
  cabochon.translate(x, y, z);

  const merged = safeMerge([rayA, rayB, rayC, rayD, cabochon]);
  if (merged) group.add(new THREE.Mesh(merged, starMat));

  // Double filigree brass aura rings + spiral spire sleeve mount
  const outerRing = new THREE.TorusGeometry(0.185 * scale, 0.013 * scale, 6, 20);
  outerRing.translate(x, y, z);
  brassGeos.push(outerRing);

  const innerRing = new THREE.TorusGeometry(0.105 * scale, 0.011 * scale, 6, 16);
  innerRing.translate(x, y, z);
  brassGeos.push(innerRing);

  const spireMount = new THREE.CylinderGeometry(0.018 * scale, 0.042 * scale, 0.28 * scale, 8, 1, true);
  spireMount.translate(x, y - 0.24 * scale, z);
  brassGeos.push(spireMount);
}

function addPinecone(
  coneGeos: THREE.BufferGeometry[],
  x: number,
  y: number,
  z: number,
  scale = 1.0,
  tiltX = 0.2,
  rotY = 0,
) {
  const bracts: THREE.BufferGeometry[] = [];
  // 4 stacked overlapping flared pinecone scale whorls
  const tiers = [
    { rTop: 0.024, rBot: 0.046, h: 0.04, oy: 0.036 },
    { rTop: 0.03, rBot: 0.054, h: 0.044, oy: 0.01 },
    { rTop: 0.024, rBot: 0.046, h: 0.044, oy: -0.018 },
    { rTop: 0.012, rBot: 0.032, h: 0.04, oy: -0.044 },
  ];
  tiers.forEach((t, idx) => {
    const tierCone = new THREE.CylinderGeometry(t.rTop * scale, t.rBot * scale, t.h * scale, 7);
    tierCone.rotateY(idx * 0.45);
    tierCone.translate(0, t.oy * scale, 0);
    bracts.push(tierCone);
  });
  const merged = safeMerge(bracts);
  if (merged) {
    merged.rotateX(tiltX);
    merged.rotateY(rotY);
    merged.translate(x, y, z);
    coneGeos.push(merged);
  }
}

export function buildYuleDecor(
  textures: ProceduralTextureSet,
  brassMat: THREE.MeshStandardMaterial,
  darkWoodMat: THREE.MeshStandardMaterial,
  ghRadius: number,
  ghSides: number,
  ghHalfBay: number,
  ghApothem: number,
): YuleDecorAssembly {
  const group = new THREE.Group();
  group.name = 'HogwartsYuleDecor';
  const haloPoints: { pos: [number, number, number]; size: number; phase: number }[] = [];

  const evergreenGeos: THREE.BufferGeometry[] = [];
  const treeFoliageGeos: THREE.BufferGeometry[] = [];
  const treeBarkGeos: THREE.BufferGeometry[] = [];
  const treeSoilGeos: THREE.BufferGeometry[] = [];
  const brassGeos: THREE.BufferGeometry[] = [];
  const woodGeos: THREE.BufferGeometry[] = [];
  const berryGeos: THREE.BufferGeometry[] = [];
  const ribbonGeos: THREE.BufferGeometry[] = [];
  const velvetSkirtGeos: THREE.BufferGeometry[] = [];
  const pineconeGeos: THREE.BufferGeometry[] = [];
  const waxGeos: THREE.BufferGeometry[] = [];
  const flameGeos: THREE.BufferGeometry[] = [];
  const icingGeos: THREE.BufferGeometry[] = [];
  const parcelGeos: THREE.BufferGeometry[] = [];
  const parcelColors: { geo: THREE.BufferGeometry; col: string }[] = [];
  const ceramicGeos: THREE.BufferGeometry[] = [];
  const tagGeos: THREE.BufferGeometry[] = [];
  const fairyBulbs: { pos: [number, number, number]; color: [number, number, number]; size: number; phase: number }[] = [];

  const evergreenMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    normalMap: textures.spruceNeedlesNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.82,
    metalness: 0.0,
    envMapIntensity: 0.24,
  });
  const treeFoliageMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    normalMap: textures.spruceNeedlesNormal,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughness: 0.68,
    metalness: 0.0,
    clearcoat: 0.26,
    clearcoatRoughness: 0.45,
    sheen: 0.34,
    sheenColor: new THREE.Color('#80a894'),
    sheenRoughness: 0.62,
    envMapIntensity: 0.42,
    side: THREE.DoubleSide,
  });
  const treeBarkMat = new THREE.MeshStandardMaterial({
    map: textures.pineBarkAlbedo,
    normalMap: textures.pineBarkNormal,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });
  const treeSoilMat = new THREE.MeshStandardMaterial({
    map: textures.soilAlbedo,
    normalMap: textures.soilNormal,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  const crimsonVelvetMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#7f151b'),
    roughness: 0.86,
    metalness: 0.03,
    sheen: 0.78,
    sheenColor: new THREE.Color('#d9525e'),
    sheenRoughness: 0.58,
    envMapIntensity: 0.26,
    side: THREE.DoubleSide,
  });
  const hollyBerryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#b81d22'),
    emissive: new THREE.Color('#400709'),
    emissiveIntensity: 0.25,
    roughness: 0.28,
    metalness: 0.05,
  });
  const warmStarMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffe08c'),
    emissive: new THREE.Color('#ffae38'),
    emissiveIntensity: 1.6,
    roughness: 0.18,
    metalness: 0.82,
  });
  const treeWaxMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f4e8cf'),
    roughness: 0.56,
    emissive: new THREE.Color('#75471a'),
    emissiveIntensity: 0.32,
  });
  const treeFlameUniforms = {
    uTime: { value: 0 },
    uNight: { value: 0.35 },
  };
  const treeFlameMat = new THREE.ShaderMaterial({
    uniforms: treeFlameUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime;
      uniform float uNight;
      varying float vFlameY;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      varying float vFlicker;
      void main() {
        vec3 pos = position;
        float hNorm = clamp(uv.y, 0.0, 1.0);
        vFlameY = hNorm;
        float phase = pos.x * 3.7 + pos.z * 2.9 + pos.y * 1.4;
        float flick = 0.90 + sin(uTime * 11.2 + phase) * 0.10 + cos(uTime * 16.4 + phase * 1.7) * 0.05;
        vFlicker = flick;
        pos.x += sin(uTime * 10.2 + phase - hNorm * 4.2) * 0.0045 * smoothstep(0.12, 1.0, hNorm);
        pos.z += cos(uTime * 8.6 + phase - hNorm * 3.5) * 0.0035 * smoothstep(0.12, 1.0, hNorm);
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uNight;
      varying float vFlameY;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      varying float vFlicker;
      void main() {
        vec3 N = normalize(vNormalV);
        vec3 V = normalize(vViewPos);
        float fresnel = clamp(abs(dot(N, V)), 0.0, 1.0);
        float edgeSoft = pow(fresnel, 0.85);
        vec3 cRoot = vec3(0.22, 0.45, 1.0);
        vec3 cHeart = vec3(1.0, 0.97, 0.84);
        vec3 cMid = vec3(1.0, 0.65, 0.16);
        vec3 cTip = vec3(0.95, 0.30, 0.06);
        vec3 col = mix(cRoot, cHeart, smoothstep(0.03, 0.26, vFlameY));
        col = mix(col, cMid, smoothstep(0.32, 0.72, vFlameY));
        col = mix(col, cTip, smoothstep(0.74, 1.0, vFlameY));
        float bodyMask = smoothstep(0.0, 0.1, vFlameY) * (1.0 - smoothstep(0.86, 1.0, vFlameY) * 0.4);
        float intensity = (1.28 + uNight * 0.56) * (0.85 + 0.35 * fresnel) * vFlicker;
        float alpha = clamp(edgeSoft * bodyMask * (0.9 + 0.1 * vFlicker), 0.0, 1.0);
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(col * intensity * alpha, alpha);
      }
    `,
  });
  const pineconeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#4c321e'),
    roughness: 0.88,
    metalness: 0.0,
  });
  const icingMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f4efe4'),
    roughness: 0.45,
    metalness: 0.02,
  });

  const tartanTex = createTartanRunnerTexture();
  const tartanMat = new THREE.MeshStandardMaterial({
    map: tartanTex,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.12,
  });

  const cTmp = new THREE.Color();
  const dummy = new THREE.Object3D();

  // Shared teardrop flame profile for tree candles (UV.y 0 -> 1 matches convection shader)
  const treeFlamePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.014, 0.014),
    new THREE.Vector2(0.015, 0.032),
    new THREE.Vector2(0.0085, 0.056),
    new THREE.Vector2(0.0, 0.078),
  ];

  // ============================================================================
  // 1. GRAND HOGWARTS CONSERVATORY CHRISTMAS TREE (-9.8, -3.6, -15.6)
  // ============================================================================
  const treeX = -9.8;
  const treeY = -3.6;
  const treeZ = -15.6;

  // Coopered oak barrel planter tub (LatheGeometry with foot rim, bowed staves, rolled lip)
  const tubPts = [
    new THREE.Vector2(0.0, 0.03),
    new THREE.Vector2(0.84, 0.03),
    new THREE.Vector2(0.85, 0.135),
    new THREE.Vector2(0.82, 0.195),
    new THREE.Vector2(0.93, 0.54),
    new THREE.Vector2(1.02, 0.975),
    new THREE.Vector2(1.095, 1.08),
    new THREE.Vector2(1.08, 1.14),
    new THREE.Vector2(0.96, 1.14),
    new THREE.Vector2(0.93, 0.96),
  ];
  const tubGeo = new THREE.LatheGeometry(tubPts, 24);
  tubGeo.translate(treeX, treeY, treeZ);
  woodGeos.push(tubGeo);

  // Dark rich potting soil mound inside planter tub
  const soilDisk = new THREE.SphereGeometry(0.93, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.42);
  soilDisk.scale(1, 0.22, 1);
  soilDisk.translate(treeX, treeY + 0.96, treeZ);
  treeSoilGeos.push(soilDisk);

  // Pleated undulating crimson velvet tree skirt + gilded braided fringe edge
  velvetSkirtGeos.push(buildPleatedTreeSkirt(treeX, treeY, treeZ, 0.78, 2.55, 0.24, 16));
  const skirtGoldFringe = new THREE.TorusGeometry(2.54, 0.026, 6, 56);
  skirtGoldFringe.rotateX(Math.PI / 2);
  skirtGoldFringe.translate(treeX, treeY + 0.032, treeZ);
  brassGeos.push(skirtGoldFringe);

  // 3 Riveted brass barrel hoops around oak planter
  [
    { hy: treeY + 0.24, r: 0.85 },
    { hy: treeY + 0.63, r: 0.955 },
    { hy: treeY + 0.99, r: 1.038 },
  ].forEach(({ hy, r }) => {
    const hoop = new THREE.TorusGeometry(r, 0.028, 7, 24);
    hoop.rotateX(Math.PI / 2);
    hoop.translate(treeX, hy, treeZ);
    brassGeos.push(hoop);
  });

  // Tapered plated-pine bark trunk + flared root buttresses
  const trunkPts = [
    new THREE.Vector2(0.36, 0.82),
    new THREE.Vector2(0.27, 1.28),
    new THREE.Vector2(0.21, 2.85),
    new THREE.Vector2(0.15, 5.4),
    new THREE.Vector2(0.085, 7.7),
    new THREE.Vector2(0.034, 8.95),
  ];
  const treeTrunk = new THREE.LatheGeometry(trunkPts, 12);
  treeTrunk.translate(treeX, treeY, treeZ);
  treeBarkGeos.push(treeTrunk);

  // Sculpted 16-tier Nordmann fir bough crown with lateral feathered branchlets & exposed inner limbs
  addSculptedYuleFirCrown(treeFoliageGeos, treeBarkGeos, treeX, treeY + 1.44, treeZ, 7.4, 2.85, 16, true, 100);

  // Spiral golden brass garland + 145 nested warm fairy lights
  const treeSpiralPts: THREE.Vector3[] = [];
  const spiralSteps = 145;
  for (let s = 0; s <= spiralSteps; s++) {
    const t = s / spiralSteps;
    const ang = t * Math.PI * 14.0;
    const rad = THREE.MathUtils.lerp(2.62, 0.26, Math.pow(t, 0.88));
    const py = treeY + 1.52 + t * 7.3;
    const pt = new THREE.Vector3(treeX + Math.cos(ang) * rad, py, treeZ + Math.sin(ang) * rad);
    treeSpiralPts.push(pt);

    const colChoice: [number, number, number] =
      s % 9 === 0 ? [1.0, 0.36, 0.3] : s % 11 === 0 ? [0.44, 0.96, 0.64] : [1.0, 0.85, 0.5];
    fairyBulbs.push({ pos: [pt.x, pt.y, pt.z], color: colChoice, size: 1.45, phase: s * 0.43 });
  }
  brassGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(treeSpiralPts), 96, 0.026, 5, false));

  // Inner warm-amber glow fairy lights tucked deep inside branches for volumetric depth
  for (let d = 0; d < 36; d++) {
    const t = (d + 0.5) / 36;
    const ang = d * 2.39996 + 0.7;
    const rad = THREE.MathUtils.lerp(1.68, 0.22, Math.pow(t, 0.85));
    fairyBulbs.push({
      pos: [treeX + Math.cos(ang) * rad, treeY + 1.7 + t * 6.8, treeZ + Math.sin(ang) * rad],
      color: [1.0, 0.78, 0.38],
      size: 1.65,
      phase: d * 0.91,
    });
  }

  // Draped Beaded Pearl & Gold Scallop Garland (InstancedMesh beads in 10 catenary swags)
  const BEAD_SWAGS = 10;
  const BEADS_PER_SWAG = 16;
  const TOTAL_BEADS = BEAD_SWAGS * BEADS_PER_SWAG + 60; // +60 for companion spruce
  const beadGeo = new THREE.SphereGeometry(0.034, 6, 5);
  const beadMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#f5dfb0'),
    roughness: 0.18,
    metalness: 0.65,
    clearcoat: 0.85,
    envMapIntensity: 1.4,
  });
  const beadMesh = new THREE.InstancedMesh(beadGeo, beadMat, TOTAL_BEADS);
  let beadIdx = 0;
  for (let w = 0; w < BEAD_SWAGS; w++) {
    const t0 = w / BEAD_SWAGS;
    const t1 = (w + 0.82) / BEAD_SWAGS;
    const ang0 = w * 2.18 + 0.4;
    const ang1 = ang0 + 1.35;
    const r0 = THREE.MathUtils.lerp(2.56, 0.5, Math.pow(t0, 0.88));
    const r1 = THREE.MathUtils.lerp(2.56, 0.5, Math.pow(t1, 0.88));
    const y0 = treeY + 1.68 + t0 * 6.7;
    const y1 = treeY + 1.68 + t1 * 6.7;
    for (let k = 0; k < BEADS_PER_SWAG; k++) {
      const f = k / (BEADS_PER_SWAG - 1);
      const ang = THREE.MathUtils.lerp(ang0, ang1, f);
      const rad = THREE.MathUtils.lerp(r0, r1, f) + Math.sin(f * Math.PI) * 0.085;
      const py = THREE.MathUtils.lerp(y0, y1, f) - Math.sin(f * Math.PI) * 0.32;
      dummy.position.set(treeX + Math.cos(ang) * rad, py, treeZ + Math.sin(ang) * rad);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.85 + Math.sin(f * Math.PI) * 0.3);
      dummy.updateMatrix();
      beadMesh.setMatrixAt(beadIdx, dummy.matrix);
      cTmp.set(k % 3 === 0 ? '#a81c22' : '#f4dfa6');
      beadMesh.setColorAt(beadIdx, cTmp);
      beadIdx++;
    }
  }

  // Filigree 8-Ray Celestial Gold Bethlehem Star Topper
  const starY = treeY + 9.22;
  addCelestialStar(warmStarMat, brassGeos, group, treeX, starY, treeZ, 1.95);
  haloPoints.push({ pos: [treeX, starY, treeZ], size: 3.9, phase: 0.4 });

  // 30 Enchanted Clip-On Beeswax Tree Candles with Brass Drip Saucers & Volumetric Convection Flames
  for (let c = 0; c < 30; c++) {
    const t = (c + 0.4) / 30;
    const ang = c * 2.28 + 0.35;
    const rad = THREE.MathUtils.lerp(2.58, 0.5, Math.pow(t, 0.87));
    const cy = treeY + 1.7 + t * 6.6;
    const cx = treeX + Math.cos(ang) * rad;
    const cz = treeZ + Math.sin(ang) * rad;

    // Brass leaf-clip & ruffled bobeche drip pan
    const clip = new THREE.CylinderGeometry(0.044, 0.025, 0.024, 8);
    clip.translate(cx, cy, cz);
    brassGeos.push(clip);

    const taper = new THREE.CylinderGeometry(0.02, 0.024, 0.24, 8);
    taper.translate(cx, cy + 0.13, cz);
    waxGeos.push(taper);

    const dripRim = new THREE.TorusGeometry(0.021, 0.006, 5, 8);
    dripRim.rotateX(Math.PI / 2);
    dripRim.translate(cx, cy + 0.248, cz);
    waxGeos.push(dripRim);

    const fl = new THREE.LatheGeometry(treeFlamePts, 8);
    fl.scale(1.35, 1.35, 1.35);
    fl.translate(cx, cy + 0.255, cz);
    flameGeos.push(fl);
    haloPoints.push({ pos: [cx, cy + 0.31, cz], size: 1.1, phase: c * 0.85 });
  }

  // 22 Tailed Velvet Ribbon Bows & Multi-Tier Scaled Pinecones tucked into fir boughs
  for (let b = 0; b < 22; b++) {
    const t = b / 22;
    const ang = b * 2.55 + 1.05;
    const rad = THREE.MathUtils.lerp(2.52, 0.48, Math.pow(t, 0.86));
    const by = treeY + 1.75 + t * 6.45;
    const bx = treeX + Math.cos(ang) * rad;
    const bz = treeZ + Math.sin(ang) * rad;
    if (b % 2 === 0) {
      addVelvetBow(ribbonGeos, bx, by, bz, -ang + Math.PI / 2, 1.05);
    } else {
      addPinecone(pineconeGeos, bx, by - 0.06, bz, 1.75, 0.14, ang);
    }
  }

  // 108 Glistening Metallic Yule Baubles + Brass Ornament Crown Caps + 28 Victorian Drop Finials
  const baubleGeo = new THREE.SphereGeometry(0.128, 12, 10);
  const baubleMat = new THREE.MeshPhysicalMaterial({
    roughness: 0.12,
    metalness: 0.88,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.9,
  });
  const BAUBLE_COUNT = 140; // 108 on Grand Tree + 32 on Companion Spruce
  const baublesMesh = new THREE.InstancedMesh(baubleGeo, baubleMat, BAUBLE_COUNT);
  const capGeo = new THREE.CylinderGeometry(0.028, 0.038, 0.044, 8);
  const baubleCapMesh = new THREE.InstancedMesh(capGeo, brassMat, BAUBLE_COUNT);
  const bPalette = ['#b81e24', '#dfb458', '#1f6c47', '#d88c3a', '#8c2848', '#d9d2c5'];
  for (let i = 0; i < 108; i++) {
    const t = i / 108;
    const ang = i * 2.39996;
    const rad = THREE.MathUtils.lerp(2.56, 0.35, Math.pow(t, 0.85));
    const by = treeY + 1.6 + t * 7.0;
    const sc = 0.78 + (i % 3) * 0.2;
    const bx = treeX + Math.cos(ang) * rad;
    const bz = treeZ + Math.sin(ang) * rad;

    dummy.position.set(bx, by, bz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    baublesMesh.setMatrixAt(i, dummy.matrix);
    cTmp.set(bPalette[i % bPalette.length]);
    baublesMesh.setColorAt(i, cTmp);

    dummy.position.set(bx, by + 0.132 * sc, bz);
    dummy.updateMatrix();
    baubleCapMesh.setMatrixAt(i, dummy.matrix);
  }

  // 28 Sculpted Victorian Fluted Teardrop Finial Ornaments (LatheGeometry)
  const finialPts = [
    new THREE.Vector2(0.0, -0.15),
    new THREE.Vector2(0.012, -0.09),
    new THREE.Vector2(0.048, -0.02),
    new THREE.Vector2(0.068, 0.03),
    new THREE.Vector2(0.042, 0.08),
    new THREE.Vector2(0.018, 0.115),
    new THREE.Vector2(0.0, 0.125),
  ];
  const finialGeo = new THREE.LatheGeometry(finialPts, 10);
  const FINIAL_COUNT = 28;
  const finialsMesh = new THREE.InstancedMesh(finialGeo, baubleMat, FINIAL_COUNT);
  for (let f = 0; f < FINIAL_COUNT; f++) {
    const t = (f + 0.35) / FINIAL_COUNT;
    const ang = f * 2.4 + 1.7;
    const rad = THREE.MathUtils.lerp(2.44, 0.5, Math.pow(t, 0.86));
    const fy = treeY + 1.68 + t * 6.45;
    dummy.position.set(treeX + Math.cos(ang) * rad, fy, treeZ + Math.sin(ang) * rad);
    dummy.rotation.set(0, ang, 0);
    dummy.scale.setScalar(1.25 + (f % 2) * 0.3);
    dummy.updateMatrix();
    finialsMesh.setMatrixAt(f, dummy.matrix);
    cTmp.set(f % 2 === 0 ? '#dfb458' : '#a81c24');
    finialsMesh.setColorAt(f, cTmp);
  }
  finialsMesh.instanceMatrix.needsUpdate = true;
  if (finialsMesh.instanceColor) finialsMesh.instanceColor.needsUpdate = true;
  finialsMesh.computeBoundingSphere();
  group.add(finialsMesh);

  // Stacked Festive Wrapped Yule Gift Parcels with Sculpted Bows & Gift Tags
  const giftSpecs: { x: number; y: number; z: number; w: number; h: number; d: number; rot: number; col: string }[] = [
    { x: treeX - 1.4, y: treeY + 0.3, z: treeZ + 1.05, w: 0.9, h: 0.6, d: 0.82, rot: 0.28, col: '#7e171e' },
    { x: treeX + 1.3, y: treeY + 0.35, z: treeZ + 0.95, w: 0.78, h: 0.7, d: 0.78, rot: -0.35, col: '#1c4d32' },
    { x: treeX + 0.22, y: treeY + 0.26, z: treeZ + 1.55, w: 1.05, h: 0.52, d: 0.7, rot: 0.12, col: '#223659' },
    { x: treeX + 1.3, y: treeY + 0.9, z: treeZ + 0.95, w: 0.52, h: 0.4, d: 0.52, rot: 0.45, col: '#b88c3c' },
    { x: treeX - 0.82, y: treeY + 0.24, z: treeZ + 1.88, w: 0.65, h: 0.48, d: 0.58, rot: -0.18, col: '#692238' },
    // North-East Alcove Yule Hearth Stack
    { x: 8.85, y: treeY + 0.38, z: -14.95, w: 1.1, h: 0.76, d: 0.9, rot: -0.22, col: '#7c1a20' },
    { x: 9.85, y: treeY + 0.3, z: -14.25, w: 0.82, h: 0.58, d: 0.75, rot: 0.4, col: '#1f4e34' },
    { x: 8.85, y: treeY + 1.0, z: -14.95, w: 0.68, h: 0.48, d: 0.64, rot: 0.18, col: '#243a5e' },
  ];
  giftSpecs.forEach((g) => {
    const box = new THREE.BoxGeometry(g.w, g.h, g.d);
    box.rotateY(g.rot);
    box.translate(g.x, g.y, g.z);
    parcelColors.push({ geo: box, col: g.col });

    const ribA = new THREE.BoxGeometry(g.w + 0.035, g.h + 0.035, 0.105);
    ribA.rotateY(g.rot);
    ribA.translate(g.x, g.y, g.z);
    brassGeos.push(ribA);

    const ribB = new THREE.BoxGeometry(0.105, g.h + 0.035, g.d + 0.035);
    ribB.rotateY(g.rot);
    ribB.translate(g.x, g.y, g.z);
    brassGeos.push(ribB);

    // Sculpted bow knot + diagonal loop atop every parcel + parchment tag
    const topY = g.y + g.h * 0.5 + 0.04;
    addVelvetBow(ribbonGeos, g.x, topY, g.z, g.rot, 0.95);
    const tag = new THREE.BoxGeometry(0.21, 0.012, 0.12);
    tag.rotateY(g.rot + 0.55);
    tag.translate(g.x + 0.13, topY - 0.02, g.z + 0.1);
    tagGeos.push(tag);
  });

  // Secondary Frosted Companion Spruce beside North-East Gift Alcove (9.8, -3.6, -16.8)
  const miniX = 9.8;
  const miniZ = -16.8;
  const miniTubPts = [
    new THREE.Vector2(0.0, 0.02),
    new THREE.Vector2(0.48, 0.02),
    new THREE.Vector2(0.5, 0.1),
    new THREE.Vector2(0.56, 0.42),
    new THREE.Vector2(0.64, 0.78),
    new THREE.Vector2(0.68, 0.84),
    new THREE.Vector2(0.58, 0.84),
    new THREE.Vector2(0.54, 0.72),
  ];
  const miniTub = new THREE.LatheGeometry(miniTubPts, 18);
  miniTub.translate(miniX, treeY, miniZ);
  woodGeos.push(miniTub);

  const miniSoil = new THREE.SphereGeometry(0.54, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42);
  miniSoil.scale(1, 0.22, 1);
  miniSoil.translate(miniX, treeY + 0.72, miniZ);
  treeSoilGeos.push(miniSoil);

  velvetSkirtGeos.push(buildPleatedTreeSkirt(miniX, treeY, miniZ, 0.46, 1.38, 0.16, 12));
  [treeY + 0.21, treeY + 0.66].forEach((hy, idx) => {
    const h = new THREE.TorusGeometry(idx === 0 ? 0.5 : 0.6, 0.02, 6, 18);
    h.rotateX(Math.PI / 2);
    h.translate(miniX, hy, miniZ);
    brassGeos.push(h);
  });

  const miniTrunk = new THREE.CylinderGeometry(0.032, 0.125, 4.0, 9);
  miniTrunk.translate(miniX, treeY + 2.45, miniZ);
  treeBarkGeos.push(miniTrunk);

  addSculptedYuleFirCrown(treeFoliageGeos, treeBarkGeos, miniX, treeY + 0.98, miniZ, 3.8, 1.48, 10, true, 520);
  addCelestialStar(warmStarMat, brassGeos, group, miniX, treeY + 4.92, miniZ, 1.15);
  haloPoints.push({ pos: [miniX, treeY + 4.92, miniZ], size: 2.2, phase: 2.1 });

  for (let i = 0; i < 32; i++) {
    const t = i / 32;
    const ang = i * 2.39996 + 0.5;
    const rad = THREE.MathUtils.lerp(1.32, 0.24, Math.pow(t, 0.85));
    const by = treeY + 1.08 + t * 3.45;
    const sc = 0.54 + (i % 3) * 0.1;
    const bx = miniX + Math.cos(ang) * rad;
    const bz = miniZ + Math.sin(ang) * rad;
    dummy.position.set(bx, by, bz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    baublesMesh.setMatrixAt(108 + i, dummy.matrix);
    cTmp.set(bPalette[(i + 2) % bPalette.length]);
    baublesMesh.setColorAt(108 + i, cTmp);

    dummy.position.set(bx, by + 0.132 * sc, bz);
    dummy.updateMatrix();
    baubleCapMesh.setMatrixAt(108 + i, dummy.matrix);
  }
  baublesMesh.instanceMatrix.needsUpdate = true;
  if (baublesMesh.instanceColor) baublesMesh.instanceColor.needsUpdate = true;
  baublesMesh.computeBoundingSphere();
  group.add(baublesMesh);

  baubleCapMesh.instanceMatrix.needsUpdate = true;
  baubleCapMesh.computeBoundingSphere();
  group.add(baubleCapMesh);

  for (let k = 0; k < 60; k++) {
    const t = k / 59;
    const ang = t * Math.PI * 7.5;
    const rad = THREE.MathUtils.lerp(1.36, 0.22, t);
    const py = treeY + 1.08 + t * 3.55 - Math.sin(t * Math.PI * 7.5) * 0.06;
    dummy.position.set(miniX + Math.cos(ang) * rad, py, miniZ + Math.sin(ang) * rad);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(0.74);
    dummy.updateMatrix();
    beadMesh.setMatrixAt(beadIdx, dummy.matrix);
    cTmp.set(k % 4 === 0 ? '#a81c22' : '#f4dfa6');
    beadMesh.setColorAt(beadIdx, cTmp);
    beadIdx++;
  }
  beadMesh.instanceMatrix.needsUpdate = true;
  if (beadMesh.instanceColor) beadMesh.instanceColor.needsUpdate = true;
  beadMesh.computeBoundingSphere();
  group.add(beadMesh);

  for (let b = 0; b < 64; b++) {
    const t = b / 64;
    const ang = t * Math.PI * 9.0;
    const rad = THREE.MathUtils.lerp(1.34, 0.2, t);
    fairyBulbs.push({
      pos: [miniX + Math.cos(ang) * rad, treeY + 1.06 + t * 3.65, miniZ + Math.sin(ang) * rad],
      color: b % 5 === 0 ? [1.0, 0.4, 0.34] : [1.0, 0.84, 0.48],
      size: 1.24,
      phase: b * 0.68,
    });
  }

  // ============================================================================
  // 2. DRAPED EVERGREEN EAVES GARLANDS, SLEIGH BELLS, PINECONES & BUNTING (12 BAYS)
  // ============================================================================
  const garlandR = ghRadius - 0.25;
  for (let i = 0; i < ghSides; i++) {
    const a0 = (i / ghSides) * Math.PI * 2 + ghHalfBay;
    const a1 = ((i + 1) / ghSides) * Math.PI * 2 + ghHalfBay;
    const p0 = new THREE.Vector3(Math.cos(a0) * garlandR, 8.15, Math.sin(a0) * garlandR);
    const p1 = new THREE.Vector3(Math.cos(a1) * garlandR, 8.15, Math.sin(a1) * garlandR);
    const pMid = new THREE.Vector3().lerpVectors(p0, p1, 0.5);
    pMid.y = 7.1;

    const swagCurve = new THREE.CatmullRomCurve3([p0, pMid, p1]);
    const swagGeo = new THREE.TubeGeometry(swagCurve, 14, 0.14, 6, false);
    const pos = swagGeo.attributes.position as THREE.BufferAttribute;
    const cols = new Float32Array(pos.count * 3);
    const cSwag = new THREE.Color('#193a23');
    for (let v = 0; v < pos.count; v++) {
      const n = 0.78 + 0.28 * Math.sin(pos.getX(v) * 6.0 + pos.getZ(v) * 6.0);
      cols[v * 3] = cSwag.r * n;
      cols[v * 3 + 1] = cSwag.g * n;
      cols[v * 3 + 2] = cSwag.b * n;
    }
    swagGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    evergreenGeos.push(swagGeo);

    // Golden brass bell + pinecone pair dangling from swag midpoint
    const bellGeo = new THREE.ConeGeometry(0.115, 0.2, 10, 1, true);
    bellGeo.translate(pMid.x, pMid.y - 0.22, pMid.z);
    brassGeos.push(bellGeo);
    const clapper = new THREE.SphereGeometry(0.038, 6, 5);
    clapper.translate(pMid.x, pMid.y - 0.32, pMid.z);
    brassGeos.push(clapper);
    addPinecone(pineconeGeos, pMid.x + 0.24, pMid.y - 0.12, pMid.z, 1.95, 0.12, i);

    for (let f = 1; f <= 10; f++) {
      const pt = swagCurve.getPoint(f / 11);
      const isWarm = (i + f) % 5 !== 0;
      fairyBulbs.push({
        pos: [pt.x, pt.y - 0.08, pt.z],
        color: isWarm ? [1.0, 0.85, 0.48] : [1.0, 0.4, 0.34],
        size: 1.25,
        phase: i * 1.1 + f * 0.63,
      });
      if (f % 2 === 0) {
        const berry = new THREE.SphereGeometry(0.068, 6, 5);
        berry.translate(pt.x, pt.y - 0.06, pt.z);
        berryGeos.push(berry);
      }
    }

    // Crimson velvet bow knot at every pier capital (y = 8.15)
    addVelvetBow(ribbonGeos, p0.x, 8.15, p0.z, -a0 + Math.PI / 2, 1.65);

    // Fairy light drops trailing down the 4 North vault ribs
    if (i >= 7 && i <= 10) {
      for (let rStep = 0; rStep < 9; rStep++) {
        const frac = 0.1 + rStep * 0.1;
        const rx = THREE.MathUtils.lerp(ghRadius * 0.96, ghRadius * 0.2, frac);
        const ry = THREE.MathUtils.lerp(8.3, 19.1, frac);
        fairyBulbs.push({
          pos: [Math.cos(a0) * rx, ry, Math.sin(a0) * rx],
          color: [1.0, 0.86, 0.55],
          size: 1.2,
          phase: i * 1.9 + rStep * 0.85,
        });
      }
    }
  }

  // ============================================================================
  // 3. TUFTED HOGWARTS YULE WREATH ON NORTH DOUBLE DOORS + HERALDIC BANNERS
  // ============================================================================
  const doorZ = -ghApothem + 0.24;
  const wreathTorus = new THREE.TorusGeometry(1.25, 0.22, 8, 28);
  wreathTorus.translate(0, 1.2, doorZ);
  const wPos = wreathTorus.attributes.position as THREE.BufferAttribute;
  const wCol = new Float32Array(wPos.count * 3);
  const cWreath = new THREE.Color('#1d4428');
  for (let v = 0; v < wPos.count; v++) {
    const shade = 0.8 + 0.25 * Math.sin(wPos.getX(v) * 6.0 + wPos.getY(v) * 6.0);
    wCol[v * 3] = cWreath.r * shade;
    wCol[v * 3 + 1] = cWreath.g * shade;
    wCol[v * 3 + 2] = cWreath.b * shade;
  }
  wreathTorus.setAttribute('color', new THREE.BufferAttribute(wCol, 3));
  evergreenGeos.push(wreathTorus);

  // Tufted pine sprigs radiating around the door wreath
  for (let s = 0; s < 20; s++) {
    const sa = (s / 20) * Math.PI * 2;
    const sprig = new THREE.ConeGeometry(0.18, 0.56, 5);
    sprig.scale(1.0, 1.0, 0.45);
    sprig.rotateZ(sa - Math.PI / 2 + 0.35);
    sprig.translate(Math.cos(sa) * 1.32, 1.2 + Math.sin(sa) * 1.32, doorZ + 0.14);
    const spPos = sprig.attributes.position as THREE.BufferAttribute;
    const spCol = new Float32Array(spPos.count * 3);
    for (let v = 0; v < spPos.count; v++) {
      spCol[v * 3] = 0.12;
      spCol[v * 3 + 1] = 0.28 + (s % 2) * 0.05;
      spCol[v * 3 + 2] = 0.16;
    }
    sprig.setAttribute('color', new THREE.BufferAttribute(spCol, 3));
    evergreenGeos.push(sprig);
  }

  for (let h = 0; h < 20; h++) {
    const ha = (h / 20) * Math.PI * 2;
    const berry = new THREE.SphereGeometry(0.075, 6, 5);
    berry.translate(Math.cos(ha) * 1.25, 1.2 + Math.sin(ha) * 1.25, doorZ + 0.22);
    berryGeos.push(berry);

    fairyBulbs.push({
      pos: [Math.cos(ha + 0.16) * 1.28, 1.2 + Math.sin(ha + 0.16) * 1.28, doorZ + 0.24],
      color: [1.0, 0.86, 0.5],
      size: 1.15,
      phase: h * 0.55,
    });
    if (h % 4 === 0) {
      addPinecone(pineconeGeos, Math.cos(ha) * 1.25, 1.2 + Math.sin(ha) * 1.25, doorZ + 0.26, 2.0, -Math.PI / 2, ha);
    }
  }
  addVelvetBow(ribbonGeos, 0, 0.05, doorZ + 0.24, 0, 1.85);
  [-0.16, 0.16].forEach((tx, idx) => {
    const tail = new THREE.BoxGeometry(0.18, 1.15, 0.045);
    tail.rotateZ(idx === 0 ? 0.16 : -0.16);
    tail.translate(tx, -0.62, doorZ + 0.18);
    ribbonGeos.push(tail);
  });

  // Hanging Brass Sleigh Bell inside the wreath center
  const centerBell = new THREE.ConeGeometry(0.16, 0.28, 10, 1, true);
  centerBell.translate(0, 1.25, doorZ + 0.14);
  brassGeos.push(centerBell);

  // 4 Hogwarts-Inspired Embroidered Velvet Conservatory Banners on the North Framing Piers
  const bannerPiers = [
    { idx: 7, col: '#6d171c' },
    { idx: 8, col: '#18422b' },
    { idx: 10, col: '#1c3052' },
    { idx: 11, col: '#744c18' },
  ];
  bannerPiers.forEach(({ idx, col }) => {
    const a = (idx / ghSides) * Math.PI * 2 + ghHalfBay;
    const r = ghRadius - 1.1;
    const bx = Math.cos(a) * r;
    const bz = Math.sin(a) * r;
    const yaw = -a + Math.PI / 2;

    const rod = new THREE.CylinderGeometry(0.04, 0.04, 1.9, 8);
    rod.rotateZ(Math.PI / 2);
    rod.rotateY(yaw);
    rod.translate(bx, 6.3, bz);
    brassGeos.push(rod);

    const clothShape = new THREE.Shape();
    clothShape.moveTo(-0.76, 0);
    clothShape.lineTo(0.76, 0);
    clothShape.lineTo(0.76, -2.85);
    clothShape.lineTo(0, -3.5);
    clothShape.lineTo(-0.76, -2.85);
    clothShape.closePath();
    const clothGeo = new THREE.ExtrudeGeometry(clothShape, { depth: 0.035, bevelEnabled: false });
    clothGeo.rotateY(yaw);
    clothGeo.translate(bx, 6.26, bz);
    const clothMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(col),
      roughness: 0.86,
      metalness: 0.06,
      envMapIntensity: 0.22,
    });
    group.add(new THREE.Mesh(clothGeo, clothMat));

    // Gold crest emblem & trim bar on each banner
    const crest = new THREE.OctahedronGeometry(0.2, 0);
    crest.scale(0.95, 1.25, 0.3);
    crest.rotateY(yaw);
    crest.translate(bx, 5.05, bz);
    brassGeos.push(crest);

    const trim = new THREE.BoxGeometry(1.34, 0.1, 0.065);
    trim.rotateY(yaw);
    trim.translate(bx, 4.1, bz);
    brassGeos.push(trim);
  });

  // ============================================================================
  // 4. TABLESIDE REFINEMENTS (10x SCULPTED YULE & WIZARDING CURIOSITIES)
  // ============================================================================
  // 4A. Left & Right Fringed Tartan Holiday Table Runners
  const runnerSpecs: { x: number; z: number; w: number; d: number; rot: number }[] = [
    { x: -10.0, z: 2.85, w: 1.95, d: 1.42, rot: 0.14 },
    { x: 9.8, z: -2.2, w: 2.25, d: 1.48, rot: -0.18 },
  ];
  runnerSpecs.forEach(({ x, z, w, d, rot }) => {
    const rGeo = new THREE.BoxGeometry(w, 0.006, d);
    rGeo.rotateY(rot);
    rGeo.translate(x, 0.003, z);
    const rMesh = new THREE.Mesh(rGeo, tartanMat);
    rMesh.receiveShadow = true;
    group.add(rMesh);

    // Woven ivory-gold fringe tassel strips along both short ends
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);
    [-1, 1].forEach((side) => {
      for (let t = -4; t <= 4; t++) {
        const lx = side * (w * 0.5 + 0.025);
        const lz = (t / 4) * (d * 0.44);
        const tassel = new THREE.BoxGeometry(0.052, 0.004, 0.036);
        tassel.rotateY(rot);
        tassel.translate(x + lx * cosR + lz * sinR, 0.002, z - lx * sinR + lz * cosR);
        icingGeos.push(tassel);
      }
    });
  });

  // 4B. Artisanal Spiced Butterbeer / Mulled Cider Mug (-9.4, 0, 2.7)
  const mugX = -9.4;
  const mugZ = 2.7;
  const mugPts = [
    new THREE.Vector2(0.0, 0.006),
    new THREE.Vector2(0.098, 0.006),
    new THREE.Vector2(0.112, 0.035),
    new THREE.Vector2(0.12, 0.115),
    new THREE.Vector2(0.106, 0.24),
    new THREE.Vector2(0.116, 0.264),
    new THREE.Vector2(0.092, 0.264),
    new THREE.Vector2(0.088, 0.22),
    new THREE.Vector2(0.0, 0.22),
  ];
  const mugGeo = new THREE.LatheGeometry(mugPts, 24);
  mugGeo.translate(mugX, 0, mugZ);
  ceramicGeos.push(mugGeo);

  // Brass mug foot, mid-collar hoop & handle anchor brackets
  [0.022, 0.19].forEach((my) => {
    const band = new THREE.TorusGeometry(my < 0.1 ? 0.105 : 0.111, 0.009, 8, 22);
    band.rotateX(Math.PI / 2);
    band.translate(mugX, my, mugZ);
    brassGeos.push(band);
  });

  const mugHandle = new THREE.TorusGeometry(0.076, 0.015, 8, 16, Math.PI);
  mugHandle.rotateZ(-Math.PI / 2);
  mugHandle.translate(mugX - 0.102, 0.132, mugZ);
  brassGeos.push(mugHandle);

  // Layered Whipped Butterbeer Froth Crown + Caramel Drizzle
  const foamMat = new THREE.MeshStandardMaterial({ color: '#f1e1c4', roughness: 0.68 });
  const foamCrownPts: [number, number, number, number][] = [
    [0, 0.226, 0, 0.094],
    [-0.032, 0.242, 0.022, 0.056],
    [0.028, 0.244, -0.024, 0.052],
    [0.012, 0.256, 0.015, 0.042],
  ];
  foamCrownPts.forEach(([fx, fy, fz, fr]) => {
    const puff = new THREE.SphereGeometry(fr, 12, 8);
    puff.scale(1, 0.42, 1);
    puff.translate(mugX + fx, fy, mugZ + fz);
    group.add(new THREE.Mesh(puff, foamMat));
  });

  // Curled hollow-bark Cinnamon Quill + Star Anise Pod + Candied Orange Wheel Slice on Mug Rim
  const cinnamon = new THREE.CylinderGeometry(0.015, 0.017, 0.19, 10, 1, true, 0, Math.PI * 1.65);
  cinnamon.rotateZ(-0.46);
  cinnamon.rotateY(0.4);
  cinnamon.translate(mugX + 0.055, 0.278, mugZ - 0.02);
  const cinnamonMat = new THREE.MeshStandardMaterial({ color: '#70381e', roughness: 0.86, side: THREE.DoubleSide });
  group.add(new THREE.Mesh(cinnamon, cinnamonMat));

  // 8-pointed Star Anise pod resting atop the foam
  for (let p = 0; p < 8; p++) {
    const pa = (p / 8) * Math.PI * 2;
    const pod = new THREE.ConeGeometry(0.008, 0.026, 4);
    pod.rotateZ(-Math.PI / 2);
    pod.rotateY(pa);
    pod.translate(mugX - 0.03 + Math.cos(pa) * 0.016, 0.264, mugZ + 0.024 - Math.sin(pa) * 0.016);
    group.add(new THREE.Mesh(pod, cinnamonMat));
  }

  // Candied Orange Wheel Slice notched onto the mug rim
  const orangeWheel = new THREE.CylinderGeometry(0.048, 0.048, 0.012, 14);
  orangeWheel.rotateZ(0.88);
  orangeWheel.rotateY(0.5);
  orangeWheel.translate(mugX + 0.088, 0.272, mugZ + 0.052);
  group.add(
    new THREE.Mesh(
      orangeWheel,
      new THREE.MeshStandardMaterial({
        color: '#df7420',
        emissive: new THREE.Color('#6a2705'),
        emissiveIntensity: 0.2,
        roughness: 0.42,
      }),
    ),
  );

  // 4C. Gold-Rimmed Scalloped Porcelain Dish with Frosted 5-Point Star Shortbreads & Holly Garnish (-10.4, 0, 2.95)
  const px = -10.4;
  const pz = 2.95;
  const platePts = [
    new THREE.Vector2(0.0, 0.006),
    new THREE.Vector2(0.185, 0.006),
    new THREE.Vector2(0.205, 0.016),
    new THREE.Vector2(0.272, 0.042),
    new THREE.Vector2(0.262, 0.048),
    new THREE.Vector2(0.18, 0.022),
    new THREE.Vector2(0.0, 0.022),
  ];
  const plateGeo = new THREE.LatheGeometry(platePts, 28);
  plateGeo.translate(px, 0, pz);
  ceramicGeos.push(plateGeo);

  const plateRim = new THREE.TorusGeometry(0.266, 0.0065, 6, 28);
  plateRim.rotateX(Math.PI / 2);
  plateRim.translate(px, 0.045, pz);
  brassGeos.push(plateRim);
  const plateInnerRim = new THREE.TorusGeometry(0.182, 0.0035, 6, 24);
  plateInnerRim.rotateX(Math.PI / 2);
  plateInnerRim.translate(px, 0.024, pz);
  brassGeos.push(plateInnerRim);

  const starShape = new THREE.Shape();
  for (let p = 0; p < 10; p++) {
    const a = (p / 10) * Math.PI * 2 - Math.PI / 2;
    const r = p % 2 === 0 ? 0.072 : 0.032;
    if (p === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  starShape.closePath();
  const baseCookieGeo = new THREE.ExtrudeGeometry(starShape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  baseCookieGeo.rotateX(-Math.PI / 2);
  const cookieMat = new THREE.MeshStandardMaterial({ color: '#a6652f', roughness: 0.84 });

  const cookieSpots: [number, number, number, number][] = [
    [-0.08, 0.026, -0.05, 0.2],
    [0.08, 0.026, -0.03, 0.9],
    [-0.02, 0.026, 0.09, 1.5],
    [0.01, 0.046, 0.01, 0.55],
  ];
  cookieSpots.forEach(([ox, oy, oz, rot]) => {
    const cGeo = baseCookieGeo.clone();
    cGeo.rotateY(rot);
    cGeo.translate(px + ox, oy, pz + oz);
    group.add(new THREE.Mesh(cGeo, cookieMat));

    const icing = new THREE.ExtrudeGeometry(starShape, { depth: 0.005, bevelEnabled: false });
    icing.scale(0.72, 0.72, 1.0);
    icing.rotateX(-Math.PI / 2);
    icing.rotateY(rot);
    icing.translate(px + ox, oy + 0.019, pz + oz);
    icingGeos.push(icing);

    const berryDot = new THREE.SphereGeometry(0.012, 8, 6);
    berryDot.translate(px + ox, oy + 0.026, pz + oz);
    berryGeos.push(berryDot);
  });
  baseCookieGeo.dispose();

  // Garnish holly sprig & berries on saucer rim
  for (let hb = 0; hb < 2; hb++) {
    const dot = new THREE.SphereGeometry(0.014, 6, 5);
    dot.translate(px + 0.16 + hb * 0.02, 0.034, pz + 0.09);
    berryGeos.push(dot);
  }

  // 4D. Folded Wax-Sealed Hogwarts Envelope & Curved Feathered Owl-Quill (-12.2, 0, -2.85)
  const letX = -12.2;
  const letZ = -2.85;
  const letRot = 0.32;
  const letterGeo = new THREE.BoxGeometry(0.48, 0.012, 0.34);
  letterGeo.rotateY(letRot);
  letterGeo.translate(letX, 0.007, letZ);
  const letterMat = new THREE.MeshStandardMaterial({ map: textures.parchmentAlbedo, roughness: 0.88 });
  group.add(new THREE.Mesh(letterGeo, letterMat));

  // Beveled triangular envelope sealing flap
  const flapShape = new THREE.Shape();
  flapShape.moveTo(-0.23, 0.165);
  flapShape.lineTo(0.23, 0.165);
  flapShape.lineTo(0.0, -0.02);
  flapShape.closePath();
  const flapGeo = new THREE.ExtrudeGeometry(flapShape, {
    depth: 0.004,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.003,
    bevelSegments: 1,
  });
  flapGeo.rotateX(Math.PI / 2);
  flapGeo.rotateY(letRot);
  flapGeo.translate(letX, 0.016, letZ);
  group.add(new THREE.Mesh(flapGeo, letterMat));

  const waxSeal = new THREE.CylinderGeometry(0.052, 0.058, 0.014, 16);
  waxSeal.translate(letX + 0.03, 0.021, letZ + 0.04);
  berryGeos.push(waxSeal);
  const sealGoldRing = new THREE.TorusGeometry(0.036, 0.006, 6, 14);
  sealGoldRing.rotateX(Math.PI / 2);
  sealGoldRing.translate(letX + 0.03, 0.029, letZ + 0.04);
  brassGeos.push(sealGoldRing);

  // Curved Owl-Quill with sculpted rachis shaft, feather plume & brass calligraphy nib
  const quillCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(letX + 0.08, 0.02, letZ + 0.06),
    new THREE.Vector3(letX + 0.18, 0.032, letZ),
    new THREE.Vector3(letX + 0.31, 0.058, letZ - 0.09),
  ]);
  icingGeos.push(new THREE.TubeGeometry(quillCurve, 12, 0.0045, 6, false));
  const featherShape = new THREE.Shape();
  featherShape.moveTo(0, 0);
  featherShape.quadraticCurveTo(0.11, 0.042, 0.24, 0.012);
  featherShape.quadraticCurveTo(0.14, -0.035, 0, 0);
  const featherGeo = new THREE.ExtrudeGeometry(featherShape, { depth: 0.003, bevelEnabled: false });
  featherGeo.rotateX(Math.PI * 0.42);
  featherGeo.rotateY(-0.52);
  featherGeo.translate(letX + 0.16, 0.036, letZ + 0.01);
  icingGeos.push(featherGeo);
  const quillNib = new THREE.ConeGeometry(0.006, 0.032, 4);
  quillNib.rotateZ(Math.PI / 2);
  quillNib.rotateY(-0.52);
  quillNib.translate(letX + 0.07, 0.019, letZ + 0.066);
  brassGeos.push(quillNib);

  // 4E. Enchanted Floating Golden Winged Botanical Snitch Orb (-9.3, 1.15, 1.95)
  const wingedOrbGroup = new THREE.Group();
  wingedOrbGroup.position.set(-9.3, 1.15, 1.95);
  wingedOrbGroup.userData.dynamicAnim = true;

  const orbCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.074, 20, 14),
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f0c869'),
      emissive: new THREE.Color('#8a5812'),
      emissiveIntensity: 0.48,
      roughness: 0.14,
      metalness: 0.94,
      envMapIntensity: 2.2,
    }),
  );
  wingedOrbGroup.add(orbCore);

  // Equatorial & meridian filigree seam rings on the golden orb
  const orbFiligreeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#b68934'),
    roughness: 0.28,
    metalness: 0.9,
    envMapIntensity: 1.8,
  });
  [0, Math.PI * 0.5].forEach((rotX) => {
    const seam = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.004, 6, 22), orbFiligreeMat);
    seam.rotation.x = rotX;
    wingedOrbGroup.add(seam);
  });

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.quadraticCurveTo(0.14, 0.095, 0.31, 0.056);
  wingShape.quadraticCurveTo(0.24, 0.008, 0.18, -0.012);
  wingShape.quadraticCurveTo(0.11, -0.025, 0.04, -0.028);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.005,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 1,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f2ead4'),
    roughness: 0.22,
    metalness: 0.74,
    envMapIntensity: 1.7,
  });
  const leftWing = new THREE.Mesh(wingGeo, wingMat);
  leftWing.position.set(0.052, 0.01, 0);
  leftWing.userData.dynamicAnim = true;
  const rightWing = new THREE.Mesh(wingGeo, wingMat);
  rightWing.scale.x = -1;
  rightWing.position.set(-0.052, 0.01, 0);
  rightWing.userData.dynamicAnim = true;
  wingedOrbGroup.add(leftWing, rightWing);
  group.add(wingedOrbGroup);

  // 4F. Fluted Pedestal Brass Mistletoe & Crimson Holly Goblet Urn (9.1, 0, 0.65)
  const urnX = 9.1;
  const urnZ = 0.65;
  const urnPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.11, 0.0),
    new THREE.Vector2(0.095, 0.022),
    new THREE.Vector2(0.04, 0.048),
    new THREE.Vector2(0.036, 0.09),
    new THREE.Vector2(0.115, 0.13),
    new THREE.Vector2(0.145, 0.21),
    new THREE.Vector2(0.155, 0.23),
    new THREE.Vector2(0.125, 0.23),
    new THREE.Vector2(0.11, 0.16),
    new THREE.Vector2(0.0, 0.16),
  ];
  const mistUrn = new THREE.LatheGeometry(urnPts, 20);
  mistUrn.translate(urnX, 0, urnZ);
  brassGeos.push(mistUrn);
  addPineBoughTiers(evergreenGeos, urnX, 0.19, urnZ, 0.38, 0.24, 4, true);
  for (let b = 0; b < 12; b++) {
    const ba = (b / 12) * Math.PI * 2;
    const bMesh = new THREE.SphereGeometry(0.022, 8, 6);
    bMesh.translate(urnX + Math.cos(ba) * 0.135, 0.36 + (b % 3) * 0.06, urnZ + Math.sin(ba) * 0.135);
    if (b % 2 === 0) berryGeos.push(bMesh);
    else icingGeos.push(bMesh); // Pearly white mistletoe berries paired with crimson holly
  }

  // 4G. Enchanted Tabletop Crystal Christmas Snowglobe with Tiered Pedestal & Glowing Cottage (9.15, 0, 1.62)
  const sgX = 9.15;
  const sgZ = 1.62;
  const sgBasePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.23, 0.0),
    new THREE.Vector2(0.225, 0.03),
    new THREE.Vector2(0.195, 0.052),
    new THREE.Vector2(0.198, 0.095),
    new THREE.Vector2(0.18, 0.122),
    new THREE.Vector2(0.0, 0.122),
  ];
  const sgBase = new THREE.LatheGeometry(sgBasePts, 24);
  sgBase.translate(sgX, 0, sgZ);
  woodGeos.push(sgBase);

  const sgRing = new THREE.TorusGeometry(0.184, 0.013, 8, 22);
  sgRing.rotateX(Math.PI / 2);
  sgRing.translate(sgX, 0.124, sgZ);
  brassGeos.push(sgRing);

  const sgPlaque = new THREE.BoxGeometry(0.11, 0.038, 0.018);
  sgPlaque.rotateY(-0.55);
  sgPlaque.translate(sgX - 0.105, 0.068, sgZ + 0.155);
  brassGeos.push(sgPlaque);

  // Miniature snowy spire, tiny snowman & glowing cabin windows inside the snowglobe
  const sgSnowFloor = new THREE.CylinderGeometry(0.162, 0.162, 0.02, 16);
  sgSnowFloor.translate(sgX, 0.132, sgZ);
  icingGeos.push(sgSnowFloor);
  addPineBoughTiers(evergreenGeos, sgX - 0.045, 0.14, sgZ + 0.02, 0.19, 0.085, 3, true);
  const sgCabin = new THREE.BoxGeometry(0.075, 0.075, 0.075);
  sgCabin.translate(sgX + 0.052, 0.176, sgZ - 0.03);
  parcelColors.push({ geo: sgCabin, col: '#7c1a20' });
  const sgRoof = new THREE.ConeGeometry(0.065, 0.058, 4);
  sgRoof.rotateY(Math.PI / 4);
  sgRoof.translate(sgX + 0.052, 0.242, sgZ - 0.03);
  icingGeos.push(sgRoof);
  // Warm glowing cottage window pane inside snowglobe
  const sgWin = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.078), warmStarMat);
  sgWin.position.set(sgX + 0.052, 0.178, sgZ - 0.03);
  group.add(sgWin);
  // Miniature snowman beside the spruce
  [
    [0.16, 0.024],
    [0.195, 0.018],
  ].forEach(([sy, sr]) => {
    const sBall = new THREE.SphereGeometry(sr, 8, 6);
    sBall.translate(sgX - 0.01, sy, sgZ + 0.085);
    icingGeos.push(sBall);
  });

  const sgGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.214, 24, 18),
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#e3f2f6'),
      roughness: 0.035,
      metalness: 0.02,
      transparent: true,
      opacity: 0.24,
      ior: 1.52,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 2.4,
      depthWrite: false,
    }),
  );
  sgGlass.position.set(sgX, 0.282, sgZ);
  sgGlass.renderOrder = 9;
  group.add(sgGlass);

  // 4H. Full-Sculpted Hand-Carved Crimson & Gold Yule Nutcracker Guard (12.0, 0, -1.05)
  const ncX = 12.0;
  const ncZ = -1.05;
  const ncYaw = -0.52;
  const cosN = Math.cos(ncYaw);
  const sinN = Math.sin(ncYaw);
  const ncWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
    ncX + lx * cosN + lz * sinN,
    ly,
    ncZ - lx * sinN + lz * cosN,
  ];

  const ncPlinth = new THREE.BoxGeometry(0.22, 0.036, 0.22);
  ncPlinth.rotateY(ncYaw);
  ncPlinth.translate(ncX, 0.018, ncZ);
  woodGeos.push(ncPlinth);

  [-0.044, 0.044].forEach((lx) => {
    // Boots + dark trousers
    const boot = new THREE.BoxGeometry(0.052, 0.075, 0.088);
    boot.rotateY(ncYaw);
    boot.translate(...ncWorld(lx, 0.074, -0.012));
    parcelColors.push({ geo: boot, col: '#16171a' });

    const leg = new THREE.CylinderGeometry(0.025, 0.024, 0.14, 10);
    leg.translate(...ncWorld(lx, 0.16, 0));
    parcelColors.push({ geo: leg, col: '#1a2c4d' });
  });

  // Crimson military coat + brass belt + gold frogs + shoulder epaulettes
  const ncCoat = new THREE.CylinderGeometry(0.078, 0.092, 0.245, 14);
  ncCoat.translate(ncX, 0.34, ncZ);
  parcelColors.push({ geo: ncCoat, col: '#841920' });
  const ncBelt = new THREE.CylinderGeometry(0.088, 0.088, 0.028, 14);
  ncBelt.translate(ncX, 0.275, ncZ);
  brassGeos.push(ncBelt);
  const ncBuckle = new THREE.BoxGeometry(0.042, 0.036, 0.018);
  ncBuckle.rotateY(ncYaw);
  ncBuckle.translate(...ncWorld(0, 0.275, -0.086));
  brassGeos.push(ncBuckle);

  [0.33, 0.375, 0.42].forEach((by) => {
    const frog = new THREE.BoxGeometry(0.082, 0.012, 0.012);
    frog.rotateY(ncYaw);
    frog.translate(...ncWorld(0, by, -0.08));
    brassGeos.push(frog);
  });

  [-0.095, 0.095].forEach((sx, sIdx) => {
    // Shoulder epaulettes + articulated sleeves + hand + scepter on right
    const epaulette = new THREE.SphereGeometry(0.034, 8, 6);
    epaulette.scale(1.15, 0.55, 1.0);
    epaulette.translate(...ncWorld(sx, 0.445, 0));
    brassGeos.push(epaulette);

    const arm = new THREE.CylinderGeometry(0.022, 0.02, 0.18, 8);
    arm.rotateZ(sIdx === 0 ? 0.14 : -0.14);
    arm.rotateY(ncYaw);
    arm.translate(...ncWorld(sx * 1.08, 0.355, -0.01));
    parcelColors.push({ geo: arm, col: '#841920' });

    const hand = new THREE.SphereGeometry(0.022, 8, 6);
    hand.translate(...ncWorld(sx * 1.14, 0.26, -0.02));
    parcelColors.push({ geo: hand, col: '#e8c49e' });
  });
  // Gold-tipped ceremonial scepter in right hand
  const scepter = new THREE.CylinderGeometry(0.008, 0.008, 0.48, 8);
  scepter.translate(...ncWorld(0.118, 0.28, -0.03));
  brassGeos.push(scepter);
  const scepterOrb = new THREE.SphereGeometry(0.024, 8, 6);
  scepterOrb.translate(...ncWorld(0.118, 0.535, -0.03));
  brassGeos.push(scepterOrb);

  // Carved Head, Jaw, Beard, Mustache & Flared Shako Crown
  const ncHead = new THREE.SphereGeometry(0.068, 14, 10);
  ncHead.translate(ncX, 0.515, ncZ);
  parcelColors.push({ geo: ncHead, col: '#e8c49e' });
  const ncBeard = new THREE.ConeGeometry(0.044, 0.105, 7);
  ncBeard.rotateX(Math.PI);
  ncBeard.translate(...ncWorld(0, 0.455, -0.056));
  icingGeos.push(ncBeard);
  const ncMustache = new THREE.BoxGeometry(0.092, 0.016, 0.022);
  ncMustache.rotateY(ncYaw);
  ncMustache.translate(...ncWorld(0, 0.495, -0.068));
  icingGeos.push(ncMustache);

  [-0.024, 0.024].forEach((ex) => {
    const eye = new THREE.SphereGeometry(0.008, 6, 5);
    eye.translate(...ncWorld(ex, 0.53, -0.062));
    parcelColors.push({ geo: eye, col: '#181a1f' });
  });

  // Flared Shako Hat with brim visor, gold band & brass plume orb
  const ncCrown = new THREE.CylinderGeometry(0.082, 0.065, 0.145, 14);
  ncCrown.translate(ncX, 0.625, ncZ);
  parcelColors.push({ geo: ncCrown, col: '#1c1d22' });
  const ncHatBand = new THREE.CylinderGeometry(0.072, 0.068, 0.024, 14);
  ncHatBand.translate(ncX, 0.575, ncZ);
  brassGeos.push(ncHatBand);
  const ncVisor = new THREE.CylinderGeometry(0.072, 0.072, 0.012, 10, 1, false, 0, Math.PI);
  ncVisor.rotateY(ncYaw - Math.PI * 0.5);
  ncVisor.translate(...ncWorld(0, 0.562, -0.028));
  parcelColors.push({ geo: ncVisor, col: '#111215' });
  const ncPlume = new THREE.SphereGeometry(0.026, 8, 6);
  ncPlume.scale(0.8, 1.4, 0.8);
  ncPlume.translate(ncX, 0.715, ncZ);
  brassGeos.push(ncPlume);

  // 4I. Pinched-Glass Brass Botanical Hourglass (12.2, 0, -2.5) & Zodiac Armillary Sphere (11.6, 0, 0.55)
  const hgX = 12.2;
  const hgZ = -2.5;
  [0.022, 0.575].forEach((hy) => {
    const plate = new THREE.CylinderGeometry(0.165, 0.165, 0.036, 20);
    plate.translate(hgX, hy, hgZ);
    brassGeos.push(plate);
  });
  for (let p = 0; p < 3; p++) {
    const pa = (p / 3) * Math.PI * 2;
    const pxP = hgX + Math.cos(pa) * 0.125;
    const pzP = hgZ + Math.sin(pa) * 0.125;
    const rod = new THREE.CylinderGeometry(0.011, 0.011, 0.56, 8);
    rod.translate(pxP, 0.298, pzP);
    brassGeos.push(rod);
    const capFin = new THREE.SphereGeometry(0.018, 8, 6);
    capFin.translate(pxP, 0.605, pzP);
    brassGeos.push(capFin);
  }
  // Pinched-waist Lathe clear glass bulb enclosing golden sand cones
  const hgGlassPts = [
    new THREE.Vector2(0.0, 0.04),
    new THREE.Vector2(0.105, 0.042),
    new THREE.Vector2(0.112, 0.13),
    new THREE.Vector2(0.072, 0.22),
    new THREE.Vector2(0.014, 0.295),
    new THREE.Vector2(0.072, 0.37),
    new THREE.Vector2(0.11, 0.46),
    new THREE.Vector2(0.102, 0.555),
    new THREE.Vector2(0.0, 0.558),
  ];
  const hgGlassMesh = new THREE.Mesh(
    new THREE.LatheGeometry(hgGlassPts, 20).translate(hgX, 0, hgZ),
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#e8f6f2'),
      roughness: 0.04,
      transparent: true,
      opacity: 0.26,
      clearcoat: 1.0,
      envMapIntensity: 2.2,
      depthWrite: false,
    }),
  );
  hgGlassMesh.renderOrder = 9;
  group.add(hgGlassMesh);

  const sandGlow = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.2, 14), warmStarMat);
  sandGlow.position.set(hgX, 0.14, hgZ);
  group.add(sandGlow);
  const sandTop = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.13, 14), warmStarMat);
  sandTop.rotation.x = Math.PI;
  sandTop.position.set(hgX, 0.44, hgZ);
  group.add(sandTop);

  // Brass Celestial Armillary Sphere with Stepped Pedestal & Ecliptic Arrow at (11.6, 0, 0.55)
  const armX = 11.6;
  const armZ = 0.55;
  const armPedPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.145, 0.0),
    new THREE.Vector2(0.132, 0.032),
    new THREE.Vector2(0.085, 0.062),
    new THREE.Vector2(0.032, 0.095),
    new THREE.Vector2(0.02, 0.18),
    new THREE.Vector2(0.0, 0.185),
  ];
  const armBase = new THREE.LatheGeometry(armPedPts, 20);
  armBase.translate(armX, 0, armZ);
  brassGeos.push(armBase);

  // Outer meridian cradle ring + horizon band + 3 nested celestial rings
  const meridianRing = new THREE.TorusGeometry(0.21, 0.011, 8, 28);
  meridianRing.translate(armX, 0.37, armZ);
  brassGeos.push(meridianRing);

  const horizonBand = new THREE.CylinderGeometry(0.215, 0.215, 0.024, 26, 1, true);
  horizonBand.translate(armX, 0.37, armZ);
  brassGeos.push(horizonBand);

  [0.35, 0.95, 1.55].forEach((tilt, rIdx) => {
    const ring = new THREE.TorusGeometry(0.175 - rIdx * 0.022, 0.0085, 6, 24);
    ring.rotateX(tilt);
    ring.rotateY(rIdx * 0.9);
    ring.translate(armX, 0.37, armZ);
    brassGeos.push(ring);
  });

  // Diagonal ecliptic arrow piercing the celestial sphere
  const eclipticShaft = new THREE.CylinderGeometry(0.0055, 0.0055, 0.56, 6);
  eclipticShaft.rotateZ(0.62);
  eclipticShaft.rotateY(0.45);
  eclipticShaft.translate(armX, 0.37, armZ);
  brassGeos.push(eclipticShaft);
  const eclipticHead = new THREE.ConeGeometry(0.018, 0.048, 4);
  eclipticHead.rotateZ(0.62);
  eclipticHead.rotateY(0.45);
  eclipticHead.translate(armX - 0.145, 0.58, armZ + 0.072);
  brassGeos.push(eclipticHead);

  const armOrb = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), warmStarMat);
  armOrb.position.set(armX, 0.37, armZ);
  group.add(armOrb);

  // 4J. Scattered Tableside Festive Pine Sprigs, Pinecones, Holly & Lathe Golden Service Handbell
  addPineBoughTiers(evergreenGeos, -11.8, 0.03, 3.2, 0.16, 0.32, 2, true);
  addPinecone(pineconeGeos, -11.58, 0.055, 3.27, 1.1, 1.35, 0.4);
  addPinecone(pineconeGeos, -11.92, 0.05, 3.07, 0.95, 1.4, -0.6);
  for (let hb = 0; hb < 6; hb++) {
    const b = new THREE.SphereGeometry(0.022, 6, 5);
    b.translate(-11.73 + (hb % 3) * 0.045, 0.05, 3.17 + Math.floor(hb / 3) * 0.04);
    berryGeos.push(b);
  }

  // Lathe-Turned Flared Golden Brass Service Handbell beside Right Dish (9.45, 0, -0.82)
  const hbX = 9.45;
  const hbZ = -0.82;
  const bellPts = [
    new THREE.Vector2(0.078, 0.004),
    new THREE.Vector2(0.072, 0.016),
    new THREE.Vector2(0.054, 0.045),
    new THREE.Vector2(0.044, 0.095),
    new THREE.Vector2(0.024, 0.125),
    new THREE.Vector2(0.016, 0.142),
    new THREE.Vector2(0.0, 0.145),
  ];
  const hBell = new THREE.LatheGeometry(bellPts, 18);
  hBell.translate(hbX, 0, hbZ);
  brassGeos.push(hBell);
  const bellClapper = new THREE.SphereGeometry(0.016, 8, 6);
  bellClapper.translate(hbX, 0.018, hbZ);
  brassGeos.push(bellClapper);

  const handlePts = [
    new THREE.Vector2(0.0, 0.14),
    new THREE.Vector2(0.015, 0.142),
    new THREE.Vector2(0.012, 0.175),
    new THREE.Vector2(0.021, 0.215),
    new THREE.Vector2(0.016, 0.252),
    new THREE.Vector2(0.0, 0.262),
  ];
  const hHandle = new THREE.LatheGeometry(handlePts, 14);
  hHandle.translate(hbX, 0, hbZ);
  woodGeos.push(hHandle);

  // ============================================================================
  // 5. OUTDOOR WINTER SOLSTICE GROUNDS: STAR-TOPPED SPRUCES, VINTAGE SLEIGH & TARN BENCH
  // ============================================================================
  [-9.5, 9.5].forEach((ox, idx) => {
    const oz = -34.5;
    const oy = groundOuterY(ox, oz);
    const trunk = new THREE.CylinderGeometry(0.14, 0.28, 7.4, 8);
    trunk.translate(ox, oy + 3.65, oz);
    woodGeos.push(trunk);

    addPineBoughTiers(evergreenGeos, ox, oy + 1.3, oz, 6.4, 2.45, 12, true);
    addCelestialStar(warmStarMat, brassGeos, group, ox, oy + 7.9, oz, 1.4);
    haloPoints.push({ pos: [ox, oy + 7.9, oz], size: 2.75, phase: 2.1 + idx * 1.4 });

    for (let s = 0; s < 48; s++) {
      const t = s / 48;
      const ang = t * Math.PI * 10.5 + idx * 1.4;
      const rad = THREE.MathUtils.lerp(2.22, 0.34, t);
      fairyBulbs.push({
        pos: [ox + Math.cos(ang) * rad, oy + 1.45 + t * 6.05, oz + Math.sin(ang) * rad],
        color: s % 5 === 0 ? [1.0, 0.42, 0.34] : [1.0, 0.85, 0.48],
        size: 1.55,
        phase: idx * 3.1 + s * 0.48,
      });
    }
  });

  // Curved-Runner Vintage Yule Sleigh beside North Courtyard Avenue (-6.8, -29.0)
  const sX = -6.8;
  const sZ = -29.0;
  const sY = groundOuterY(sX, sZ);
  const sRot = 0.42;
  [-0.54, 0.54].forEach((offZ) => {
    const runnerPts = [
      new THREE.Vector3(-1.24, 0.11, offZ),
      new THREE.Vector3(0.0, 0.11, offZ),
      new THREE.Vector3(1.15, 0.19, offZ),
      new THREE.Vector3(1.43, 0.57, offZ),
      new THREE.Vector3(1.27, 0.76, offZ),
    ];
    const runnerGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(runnerPts), 18, 0.044, 6, false);
    runnerGeo.rotateY(sRot);
    runnerGeo.translate(sX, sY, sZ);
    brassGeos.push(runnerGeo);
  });
  const sleighBed = new THREE.BoxGeometry(2.05, 0.3, 1.18);
  sleighBed.rotateY(sRot);
  sleighBed.translate(sX, sY + 0.46, sZ);
  parcelColors.push({ geo: sleighBed, col: '#69181e' });
  const sleighBack = new THREE.BoxGeometry(0.19, 0.7, 1.18);
  sleighBack.rotateZ(0.24);
  sleighBack.rotateY(sRot);
  sleighBack.translate(sX - Math.cos(sRot) * 0.92, sY + 0.84, sZ + Math.sin(sRot) * 0.92);
  parcelColors.push({ geo: sleighBack, col: '#69181e' });

  addPineBoughTiers(evergreenGeos, sX, sY + 0.65, sZ, 0.62, 0.82, 3, true);
  const sParcel = new THREE.BoxGeometry(0.62, 0.44, 0.56);
  sParcel.rotateY(0.25);
  sParcel.translate(sX + 0.2, sY + 0.89, sZ - 0.08);
  parcelColors.push({ geo: sParcel, col: '#1f4e34' });
  addVelvetBow(ribbonGeos, sX + 0.2, sY + 1.13, sZ - 0.08, 0.25, 0.96);

  // Brass Sleigh Lantern mounted at the front prow
  const prowLX = sX + Math.cos(sRot) * 1.3;
  const prowLZ = sZ - Math.sin(sRot) * 1.3;
  const prowGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), warmStarMat);
  prowGlobe.position.set(prowLX, sY + 0.92, prowLZ);
  group.add(prowGlobe);
  haloPoints.push({ pos: [prowLX, sY + 0.92, prowLZ], size: 2.6, phase: 4.2 });

  // Cozy Timber Viewing Bench + Folded Tartan Blanket beside the East Woodland Tarn
  const tbX = TARN_CENTER_X - 11.2;
  const tbZ = TARN_CENTER_Z + 2.4;
  const tbY = groundOuterY(tbX, tbZ);
  const tbRot = -0.35;
  const benchSeat = new THREE.BoxGeometry(2.28, 0.12, 0.72);
  benchSeat.rotateY(tbRot);
  benchSeat.translate(tbX, tbY + 0.62, tbZ);
  woodGeos.push(benchSeat);
  [-0.88, 0.88].forEach((lx) => {
    const leg = new THREE.BoxGeometry(0.13, 0.62, 0.62);
    leg.rotateY(tbRot);
    leg.translate(tbX + Math.cos(tbRot) * lx, tbY + 0.31, tbZ - Math.sin(tbRot) * lx);
    woodGeos.push(leg);
  });
  const blanketGeo = new THREE.BoxGeometry(0.72, 0.08, 0.74);
  blanketGeo.rotateY(tbRot + 0.08);
  blanketGeo.translate(tbX + 0.26, tbY + 0.7, tbZ - 0.18);
  const blanketMesh = new THREE.Mesh(blanketGeo, tartanMat);
  group.add(blanketMesh);

  // ============================================================================
  // 6. MERGE STATIC YULE GEOMETRIES + GPU PARTICLES (FAIRY LIGHTS, CIDER STEAM, SNOWGLOBE)
  // ============================================================================
  const mergedEvergreen = safeMerge(evergreenGeos, true);
  if (mergedEvergreen) group.add(new THREE.Mesh(mergedEvergreen, evergreenMat));

  const mergedTreeFoliage = safeMerge(treeFoliageGeos, true);
  if (mergedTreeFoliage) {
    const tfm = new THREE.Mesh(mergedTreeFoliage, treeFoliageMat);
    tfm.castShadow = true;
    tfm.receiveShadow = true;
    group.add(tfm);
  }

  const mergedTreeBark = safeMerge(treeBarkGeos);
  if (mergedTreeBark) group.add(new THREE.Mesh(mergedTreeBark, treeBarkMat));

  const mergedTreeSoil = safeMerge(treeSoilGeos);
  if (mergedTreeSoil) group.add(new THREE.Mesh(mergedTreeSoil, treeSoilMat));

  const mergedBrass = safeMerge(brassGeos);
  if (mergedBrass) group.add(new THREE.Mesh(mergedBrass, brassMat));

  const mergedWood = safeMerge(woodGeos);
  if (mergedWood) group.add(new THREE.Mesh(mergedWood, darkWoodMat));

  const mergedBerries = safeMerge(berryGeos);
  if (mergedBerries) group.add(new THREE.Mesh(mergedBerries, hollyBerryMat));

  const mergedRibbons = safeMerge(ribbonGeos);
  if (mergedRibbons) group.add(new THREE.Mesh(mergedRibbons, crimsonVelvetMat));

  const mergedSkirts = safeMerge(velvetSkirtGeos);
  if (mergedSkirts) group.add(new THREE.Mesh(mergedSkirts, crimsonVelvetMat));

  const mergedCones = safeMerge(pineconeGeos);
  if (mergedCones) group.add(new THREE.Mesh(mergedCones, pineconeMat));

  const mergedWax = safeMerge(waxGeos);
  if (mergedWax) group.add(new THREE.Mesh(mergedWax, treeWaxMat));

  const mergedFlames = safeMerge(flameGeos);
  if (mergedFlames) {
    const fm = new THREE.Mesh(mergedFlames, treeFlameMat);
    fm.renderOrder = 11;
    group.add(fm);
  }

  const mergedIcing = safeMerge(icingGeos);
  if (mergedIcing) group.add(new THREE.Mesh(mergedIcing, icingMat));

  const mergedTags = safeMerge(tagGeos);
  if (mergedTags) {
    group.add(new THREE.Mesh(mergedTags, new THREE.MeshStandardMaterial({ map: textures.parchmentAlbedo, roughness: 0.9 })));
  }

  const mergedCeramics = safeMerge(ceramicGeos);
  if (mergedCeramics) {
    group.add(new THREE.Mesh(mergedCeramics, new THREE.MeshStandardMaterial({ color: '#dfd9ca', roughness: 0.32 })));
  }

  parcelColors.forEach(({ geo, col }) => {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const cols = new Float32Array(pos.count * 3);
    cTmp.set(col);
    for (let v = 0; v < pos.count; v++) {
      cols[v * 3] = cTmp.r;
      cols[v * 3 + 1] = cTmp.g;
      cols[v * 3 + 2] = cTmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    parcelGeos.push(geo);
  });
  const mergedParcels = safeMerge(parcelGeos, true);
  if (mergedParcels) {
    group.add(
      new THREE.Mesh(
        mergedParcels,
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.08 }),
      ),
    );
  }

  // 6A. GPU-Animated Sparkling Yule Fairy Lights (1 Draw Call)
  const fairyPos = new Float32Array(fairyBulbs.length * 3);
  const fairyCol = new Float32Array(fairyBulbs.length * 3);
  const fairyParams = new Float32Array(fairyBulbs.length * 2);
  fairyBulbs.forEach((b, idx) => {
    fairyPos[idx * 3] = b.pos[0];
    fairyPos[idx * 3 + 1] = b.pos[1];
    fairyPos[idx * 3 + 2] = b.pos[2];
    fairyCol[idx * 3] = b.color[0];
    fairyCol[idx * 3 + 1] = b.color[1];
    fairyCol[idx * 3 + 2] = b.color[2];
    fairyParams[idx * 2] = b.size;
    fairyParams[idx * 2 + 1] = b.phase;
  });
  const fairyGeo = new THREE.BufferGeometry();
  fairyGeo.setAttribute('position', new THREE.BufferAttribute(fairyPos, 3));
  fairyGeo.setAttribute('aColor', new THREE.BufferAttribute(fairyCol, 3));
  fairyGeo.setAttribute('aParams', new THREE.BufferAttribute(fairyParams, 2));

  const fairyUniforms = {
    uMap: { value: textures.candleGlowSprite },
    uTime: { value: 0 },
    uNight: { value: 0.35 },
    uPixelRatio: { value: 1 },
  };
  const fairyMat = new THREE.ShaderMaterial({
    uniforms: fairyUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 aColor;
      attribute vec2 aParams;
      uniform float uTime;
      uniform float uNight;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vColor = aColor;
        float tw = 0.68 + 0.32 * sin(uTime * 3.1 + aParams.y * 3.7);
        vTwinkle = tw * (0.58 + uNight * 0.64);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aParams.x * uPixelRatio * (150.0 / max(-mv.z, 0.7)), 3.0, 28.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float a = tex.a * vTwinkle;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vColor * tex.rgb * 1.28, clamp(a, 0.0, 1.0));
      }
    `,
  });
  const fairyPoints = new THREE.Points(fairyGeo, fairyMat);
  fairyPoints.name = 'YuleFairyLights';
  fairyPoints.frustumCulled = false;
  fairyPoints.renderOrder = 12;
  group.add(fairyPoints);

  // 6B. GPU-Animated Warm Rising Cider Steam Wisps + Swirling Crystal Snowglobe Sparkles (1 Draw Call)
  const STEAM_COUNT = 12;
  const GLOBE_SNOW_COUNT = 34;
  const TOTAL_FX = STEAM_COUNT + GLOBE_SNOW_COUNT;
  const fxPos = new Float32Array(TOTAL_FX * 3);
  const fxCol = new Float32Array(TOTAL_FX * 3);
  const fxParams = new Float32Array(TOTAL_FX * 3); // (kind: 0=steam / 1=snowglobe, phase, radius)

  for (let i = 0; i < STEAM_COUNT; i++) {
    fxPos[i * 3] = mugX + (Math.random() - 0.5) * 0.07;
    fxPos[i * 3 + 1] = 0.25;
    fxPos[i * 3 + 2] = mugZ + (Math.random() - 0.5) * 0.07;
    fxCol[i * 3] = 1.0;
    fxCol[i * 3 + 1] = 0.94;
    fxCol[i * 3 + 2] = 0.85;
    fxParams[i * 3] = 0;
    fxParams[i * 3 + 1] = i / STEAM_COUNT;
    fxParams[i * 3 + 2] = 0.14 + Math.random() * 0.08;
  }
  for (let j = 0; j < GLOBE_SNOW_COUNT; j++) {
    const idx = STEAM_COUNT + j;
    const ang = Math.random() * Math.PI * 2;
    const r = 0.03 + Math.random() * 0.13;
    fxPos[idx * 3] = sgX;
    fxPos[idx * 3 + 1] = 0.16 + Math.random() * 0.24;
    fxPos[idx * 3 + 2] = sgZ;
    fxCol[idx * 3] = 0.98;
    fxCol[idx * 3 + 1] = j % 3 === 0 ? 0.88 : 0.97;
    fxCol[idx * 3 + 2] = j % 3 === 0 ? 0.62 : 1.0;
    fxParams[idx * 3] = 1;
    fxParams[idx * 3 + 1] = ang;
    fxParams[idx * 3 + 2] = r;
  }
  const fxGeo = new THREE.BufferGeometry();
  fxGeo.setAttribute('position', new THREE.BufferAttribute(fxPos, 3));
  fxGeo.setAttribute('aColor', new THREE.BufferAttribute(fxCol, 3));
  fxGeo.setAttribute('aParams', new THREE.BufferAttribute(fxParams, 3));

  const fxUniforms = {
    uMap: { value: textures.mistSprite },
    uTime: { value: 0 },
    uPixelRatio: { value: 1 },
  };
  const fxMat = new THREE.ShaderMaterial({
    uniforms: fxUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 aColor;
      attribute vec3 aParams;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vColor = aColor;
        vec3 p = position;
        float ptSize = 8.0;
        if (aParams.x < 0.5) {
          float cycle = fract(uTime * 0.26 + aParams.y);
          p.y += cycle * 0.34;
          p.x += sin(uTime * 1.4 + aParams.y * 8.0) * 0.025 * cycle;
          p.z += cos(uTime * 1.1 + aParams.y * 6.0) * 0.02 * cycle;
          vAlpha = sin(cycle * 3.14159) * 0.24;
          ptSize = aParams.z * uPixelRatio * (180.0 + cycle * 120.0);
        } else {
          float ang = aParams.y + uTime * (0.75 + aParams.z * 2.0);
          p.x += cos(ang) * aParams.z;
          p.z += sin(ang) * aParams.z;
          p.y += sin(uTime * 1.3 + aParams.y * 4.0) * 0.035;
          vAlpha = 0.62 + 0.3 * sin(uTime * 3.2 + aParams.y);
          ptSize = 0.022 * uPixelRatio * 260.0;
        }
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(ptSize / max(-mv.z, 0.35), 1.5, 28.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float a = tex.a * vAlpha;
        if (a < 0.008) discard;
        gl_FragColor = vec4(vColor * tex.rgb, a);
      }
    `,
  });
  const tableFxPoints = new THREE.Points(fxGeo, fxMat);
  tableFxPoints.name = 'TablesideMagicFx';
  tableFxPoints.frustumCulled = false;
  tableFxPoints.renderOrder = 10;
  group.add(tableFxPoints);

  return {
    group,
    haloPoints,
    setPixelRatio: (pixelRatio: number) => {
      fairyUniforms.uPixelRatio.value = pixelRatio;
      fxUniforms.uPixelRatio.value = pixelRatio;
    },
    update: (elapsed: number, nightFactor: number) => {
      fairyUniforms.uTime.value = elapsed;
      fairyUniforms.uNight.value = nightFactor;
      fxUniforms.uTime.value = elapsed;
      treeFlameUniforms.uTime.value = elapsed;
      treeFlameUniforms.uNight.value = nightFactor;
      warmStarMat.emissiveIntensity = 1.05 + nightFactor * 1.4 + Math.sin(elapsed * 2.6) * 0.18;
      hollyBerryMat.emissiveIntensity = 0.12 + nightFactor * 0.25;

      // Enchanted winged golden botanical orb hovering & fluttering softly above the desk
      wingedOrbGroup.position.y = 1.15 + Math.sin(elapsed * 2.1) * 0.065;
      wingedOrbGroup.rotation.y = Math.sin(elapsed * 0.85) * 0.45;
      const flutter = Math.sin(elapsed * 14.5) * 0.42;
      leftWing.rotation.z = flutter;
      rightWing.rotation.z = -flutter;
    },
  };
}
