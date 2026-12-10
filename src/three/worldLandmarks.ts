import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ProceduralTextureSet } from './textures';

export interface WorldLandmarksAssembly {
  group: THREE.Group;
  haloPoints: { pos: [number, number, number]; size: number; phase: number }[];
  setAuroraVisible: (visible: boolean) => void;
  update: (elapsed: number, nightFactor: number, windPhase: number, windSway: number) => void;
  dispose: () => void;
}

function createPrng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function safeMerge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  const prepped = geos.map((geo) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    const count = g.attributes.position.count;
    if (!g.attributes.normal) {
      g.computeVertexNormals();
    }
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') {
        g.deleteAttribute(k);
      }
    }
    return g;
  });
  const out = prepped.length === 1 ? prepped[0] : mergeGeometries(prepped, false);
  if (prepped.length > 1) {
    for (const g of prepped) g.dispose();
  }
  return out;
}

const _mat4 = new THREE.Matrix4();
const _euler = new THREE.Euler();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();

function transformGeo(
  geo: THREE.BufferGeometry,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1,
): THREE.BufferGeometry {
  _pos.set(x, y, z);
  _euler.set(rx, ry, rz);
  _quat.setFromEuler(_euler);
  _scale.set(sx, sy, sz);
  _mat4.compose(_pos, _quat, _scale);
  geo.applyMatrix4(_mat4);
  return geo;
}

function southDriveX(z: number): number {
  return Math.sin((z - 26) * 0.07) * 2.2;
}

function buildAuroraRibbonGeometry(
  radiusBase: number,
  angleCenter: number,
  angleSpan: number,
  yBottom: number,
  yTop: number,
  waveFreq: number,
  waveAmp: number,
  phase: number,
): THREE.BufferGeometry {
  const segsU = 96;
  const segsV = 10;
  const vertCount = (segsU + 1) * (segsV + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  let ptr = 0;
  let uvPtr = 0;
  for (let iu = 0; iu <= segsU; iu++) {
    const u = iu / segsU;
    const ang = angleCenter + (u - 0.5) * angleSpan;
    const rWave =
      Math.sin(u * Math.PI * waveFreq + phase) * waveAmp +
      Math.cos(u * Math.PI * (waveFreq * 1.9) - phase * 0.7) * (waveAmp * 0.45);
    const r = radiusBase + rWave;
    const baseHeightShift = Math.sin(u * Math.PI * 2.5 + phase) * 10.0;

    for (let iv = 0; iv <= segsV; iv++) {
      const v = iv / segsV;
      const sway = Math.sin(v * Math.PI * 1.5 + u * 6.0 + phase) * (4.5 * v);
      const rx = r + sway;
      const x = Math.cos(ang) * rx;
      const z = Math.sin(ang) * rx;
      const y = THREE.MathUtils.lerp(yBottom + baseHeightShift, yTop + baseHeightShift * 0.6, v);

      positions[ptr++] = x;
      positions[ptr++] = y;
      positions[ptr++] = z;
      uvs[uvPtr++] = u;
      uvs[uvPtr++] = v;
    }
  }

  for (let iu = 0; iu < segsU; iu++) {
    for (let iv = 0; iv < segsV; iv++) {
      const a = iu * (segsV + 1) + iv;
      const b = (iu + 1) * (segsV + 1) + iv;
      const c = (iu + 1) * (segsV + 1) + (iv + 1);
      const d = iu * (segsV + 1) + (iv + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildWorldLandmarks(
  textures: ProceduralTextureSet,
  stoneWallMat: THREE.MeshStandardMaterial,
  ironMat: THREE.MeshStandardMaterial,
  brassMat: THREE.MeshStandardMaterial,
  lanternGlowMat: THREE.MeshStandardMaterial,
  lightSnowMat: THREE.MeshStandardMaterial,
  pineBarkMat: THREE.MeshStandardMaterial,
  groundOuterY: (x: number, z: number) => number,
): WorldLandmarksAssembly {
  const group = new THREE.Group();
  group.name = 'WorldLandmarks';

  const haloPoints: { pos: [number, number, number]; size: number; phase: number }[] = [];
  const localGeos: THREE.BufferGeometry[] = [];
  const localMats: THREE.Material[] = [];

  const stoneGeos: THREE.BufferGeometry[] = [];
  const ironGeos: THREE.BufferGeometry[] = [];
  const brassGeos: THREE.BufferGeometry[] = [];
  const glowGeos: THREE.BufferGeometry[] = [];
  const snowGeos: THREE.BufferGeometry[] = [];
  const timberGeos: THREE.BufferGeometry[] = [];
  const pavingGeos: THREE.BufferGeometry[] = [];
  const graniteGeos: THREE.BufferGeometry[] = [];
  const darkVoidGeos: THREE.BufferGeometry[] = [];

  // Local materials for paving, dressed granite, dark window recesses, and glowing runes
  const pavingMat = new THREE.MeshStandardMaterial({
    map: textures.outerPavingAlbedo,
    normalMap: textures.outerPavingNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures.outerPavingRoughness,
    roughness: 0.88,
    metalness: 0.04,
  });
  localMats.push(pavingMat);

  const graniteMat = new THREE.MeshStandardMaterial({
    color: '#6d757e',
    map: textures.stoneAlbedo,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.86,
    metalness: 0.06,
  });
  localMats.push(graniteMat);

  const darkRecessMat = new THREE.MeshStandardMaterial({
    color: '#090d12',
    roughness: 0.96,
    metalness: 0.02,
  });
  localMats.push(darkRecessMat);

  const runeMat = new THREE.MeshStandardMaterial({
    color: '#194f4a',
    emissive: new THREE.Color('#28f0c8'),
    emissiveIntensity: 0.35,
    roughness: 0.45,
    metalness: 0.1,
  });
  localMats.push(runeMat);
  const runeGeos: THREE.BufferGeometry[] = [];

  const rng = createPrng(94721);

  // ============================================================================
  // 1. RUINED STONE ASTRONOMY WATCHTOWER SPIRE (-64, -78)
  // ============================================================================
  {
    const tx = -64.0;
    const tz = -78.0;
    const ty = groundOuterY(tx, tz);

    // Stepped octagonal stone plinth seated solidly into hillside
    stoneGeos.push(transformGeo(new THREE.CylinderGeometry(6.3, 6.9, 2.4, 8), tx, ty + 0.1, tz, 0, Math.PI / 8, 0));
    stoneGeos.push(transformGeo(new THREE.CylinderGeometry(5.35, 5.85, 1.15, 8), tx, ty + 1.85, tz, 0, Math.PI / 8, 0));
    stoneGeos.push(transformGeo(new THREE.CylinderGeometry(4.65, 5.05, 0.85, 8), tx, ty + 2.8, tz, 0, Math.PI / 8, 0));

    // Plinth snow collar
    snowGeos.push(transformGeo(new THREE.CylinderGeometry(5.32, 5.42, 0.14, 8), tx, ty + 2.46, tz, 0, Math.PI / 8, 0));

    // Battered tapered stone tower drum (h ≈ 19m)
    stoneGeos.push(transformGeo(new THREE.CylinderGeometry(3.85, 4.38, 9.6, 12), tx, ty + 7.9, tz));
    stoneGeos.push(transformGeo(new THREE.CylinderGeometry(3.38, 3.85, 9.4, 12), tx, ty + 17.4, tz));

    // Stone stringcourse belt rings
    graniteGeos.push(transformGeo(new THREE.CylinderGeometry(4.06, 4.14, 0.44, 12), tx, ty + 12.7, tz));
    graniteGeos.push(transformGeo(new THREE.CylinderGeometry(3.62, 3.72, 0.48, 12), tx, ty + 21.85, tz));

    // 4 stone buttress pilasters around the drum
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const bx = tx + Math.cos(ang) * 4.15;
      const bz = tz + Math.sin(ang) * 4.15;
      stoneGeos.push(transformGeo(new THREE.BoxGeometry(0.95, 13.8, 1.15), bx, ty + 9.6, bz, 0, -ang + Math.PI / 2, 0));
      stoneGeos.push(
        transformGeo(
          new THREE.BoxGeometry(1.15, 5.2, 1.45),
          tx + Math.cos(ang) * 4.35,
          ty + 5.2,
          tz + Math.sin(ang) * 4.35,
          0,
          -ang + Math.PI / 2,
          0,
        ),
      );
      snowGeos.push(
        transformGeo(
          new THREE.BoxGeometry(0.96, 0.16, 1.16),
          bx,
          ty + 16.56,
          bz,
          0,
          -ang + Math.PI / 2,
          0,
        ),
      );
    }

    // Recessed arched doorway at base facing SE
    const doorAng = Math.PI * 0.28;
    const dx = tx + Math.cos(doorAng) * 4.25;
    const dz = tz + Math.sin(doorAng) * 4.25;
    darkVoidGeos.push(transformGeo(new THREE.BoxGeometry(1.35, 2.75, 0.55), dx, ty + 4.45, dz, 0, -doorAng + Math.PI / 2, 0));
    graniteGeos.push(
      transformGeo(
        new THREE.BoxGeometry(1.75, 3.05, 0.36),
        tx + Math.cos(doorAng) * 4.35,
        ty + 4.5,
        tz + Math.sin(doorAng) * 4.35,
        0,
        -doorAng + Math.PI / 2,
        0,
      ),
    );
    // Timber oak door frame lintel
    timberGeos.push(
      transformGeo(
        new THREE.BoxGeometry(1.52, 0.24, 0.48),
        tx + Math.cos(doorAng) * 4.38,
        ty + 5.9,
        tz + Math.sin(doorAng) * 4.38,
        0,
        -doorAng + Math.PI / 2,
        0,
      ),
    );

    // Dark recessed lancet window slits at 2 elevations
    for (let tier = 0; tier < 2; tier++) {
      const wy = ty + (tier === 0 ? 10.2 : 16.8);
      const wr = tier === 0 ? 3.92 : 3.48;
      for (let w = 0; w < 4; w++) {
        const wang = (w * Math.PI) / 2 + tier * 0.35;
        const wx = tx + Math.cos(wang) * wr;
        const wz = tz + Math.sin(wang) * wr;
        darkVoidGeos.push(transformGeo(new THREE.BoxGeometry(0.42, 1.85, 0.38), wx, wy, wz, 0, -wang + Math.PI / 2, 0));
        graniteGeos.push(
          transformGeo(
            new THREE.BoxGeometry(0.72, 0.22, 0.45),
            tx + Math.cos(wang) * (wr + 0.08),
            wy - 0.98,
            tz + Math.sin(wang) * (wr + 0.08),
            0,
            -wang + Math.PI / 2,
            0,
          ),
        );
      }
    }

    // Crumbled crenellation crown (12 merlon slots, 4 broken/missing on NE ruined arc)
    for (let m = 0; m < 12; m++) {
      if (m === 2 || m === 3 || m === 10) continue; // breached ruin gap
      const mang = (m / 12) * Math.PI * 2;
      const broken = m === 1 || m === 4 || m === 9;
      const mh = broken ? 0.55 + (m % 2) * 0.25 : 1.18;
      const mx = tx + Math.cos(mang) * 3.38;
      const mz = tz + Math.sin(mang) * 3.38;
      stoneGeos.push(
        transformGeo(
          new THREE.BoxGeometry(0.95, mh, 0.62),
          mx,
          ty + 22.05 + mh * 0.5,
          mz,
          0,
          -mang + Math.PI / 2,
          broken ? (rng() - 0.5) * 0.14 : 0,
        ),
      );
      if (!broken) {
        snowGeos.push(
          transformGeo(new THREE.BoxGeometry(0.96, 0.14, 0.64), mx, ty + 22.1 + mh, mz, 0, -mang + Math.PI / 2, 0),
        );
      }
    }

    // Fallen rubble stones around the plinth base
    for (let r = 0; r < 9; r++) {
      const rang = (r / 9) * Math.PI * 2 + 0.2;
      const rdist = 5.9 + rng() * 2.4;
      const rx = tx + Math.cos(rang) * rdist;
      const rz = tz + Math.sin(rang) * rdist;
      const ry = groundOuterY(rx, rz);
      const sz = 0.55 + rng() * 0.7;
      stoneGeos.push(
        transformGeo(
          new THREE.DodecahedronGeometry(sz, 0),
          rx,
          ry + sz * 0.35,
          rz,
          rng() * 1.4,
          rng() * 3.1,
          rng() * 1.4,
          1.2,
          0.72,
          1.0,
        ),
      );
    }

    // Tilted weathered brass observatory dome ribs + brass spyglass telescope silhouette
    const domeCenterY = ty + 22.25;
    const domeTiltX = 0.22;
    const domeTiltZ = -0.17;
    const domeBaseRing = new THREE.TorusGeometry(3.15, 0.12, 8, 28);
    brassGeos.push(transformGeo(domeBaseRing, tx, domeCenterY, tz, Math.PI / 2 + domeTiltX, 0, domeTiltZ));

    for (let rib = 0; rib < 5; rib++) {
      if (rib === 2) continue; // shattered gap where telescope pokes out
      const ribAng = (rib / 5) * Math.PI;
      const arch = new THREE.TorusGeometry(3.1, 0.085, 7, 18, Math.PI * 0.86);
      brassGeos.push(transformGeo(arch, tx, domeCenterY, tz, domeTiltX, ribAng, domeTiltZ));
    }

    // Brass spyglass telescope poking out through broken roof toward northern sky
    const scopeYaw = -Math.PI * 0.35;
    const scopePitch = 0.58;
    const scopeOriginX = tx + 0.35;
    const scopeOriginY = domeCenterY + 1.35;
    const scopeOriginZ = tz - 0.25;
    brassGeos.push(
      transformGeo(
        new THREE.CylinderGeometry(0.22, 0.34, 6.4, 12),
        scopeOriginX + Math.sin(scopeYaw) * 1.1,
        scopeOriginY + 1.25,
        scopeOriginZ - Math.cos(scopeYaw) * 1.1,
        scopePitch,
        scopeYaw,
        0,
      ),
    );
    brassGeos.push(
      transformGeo(
        new THREE.CylinderGeometry(0.38, 0.38, 0.42, 12),
        scopeOriginX + Math.sin(scopeYaw) * 2.55,
        scopeOriginY + 2.45,
        scopeOriginZ - Math.cos(scopeYaw) * 2.55,
        scopePitch,
        scopeYaw,
        0,
      ),
    );
    ironGeos.push(
      transformGeo(new THREE.CylinderGeometry(0.14, 0.24, 1.9, 8), scopeOriginX, domeCenterY + 0.75, scopeOriginZ),
    );

    // Summit beacon brazier on intact SE parapet
    const bAng = Math.PI * 0.65;
    const bx = tx + Math.cos(bAng) * 3.35;
    const bz = tz + Math.sin(bAng) * 3.35;
    const by = ty + 23.35;
    ironGeos.push(transformGeo(new THREE.CylinderGeometry(0.55, 0.24, 0.48, 8), bx, by, bz));
    ironGeos.push(transformGeo(new THREE.CylinderGeometry(0.1, 0.14, 0.72, 6), bx, by - 0.45, bz));
    glowGeos.push(transformGeo(new THREE.SphereGeometry(0.38, 10, 8), bx, by + 0.24, bz));
    haloPoints.push({ pos: [bx, by + 0.42, bz], size: 3.6, phase: 0.85 });
  }

  // ============================================================================
  // 2. WHISPERING RUNE STONE CIRCLE & SUNKEN FAIRY SPRING (-56, 36)
  // ============================================================================
  let springMat: THREE.ShaderMaterial;
  let wispMat: THREE.ShaderMaterial;
  {
    const cx = -56.0;
    const cz = 36.0;
    const cy = groundOuterY(cx, cz);

    // Sunken basin rim stones (16 mossy stones encircling r ≈ 5.5m)
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const rx = cx + Math.cos(ang) * 5.55;
      const rz = cz + Math.sin(ang) * 5.55;
      const ry = groundOuterY(rx, rz);
      stoneGeos.push(
        transformGeo(
          new THREE.BoxGeometry(1.85, 0.55, 0.95),
          rx,
          ry + 0.08,
          rz,
          (rng() - 0.5) * 0.08,
          -ang + Math.PI / 2,
          (rng() - 0.5) * 0.08,
        ),
      );
    }

    // Glowing teal mirror spring disc
    const springGeo = new THREE.CircleGeometry(5.35, 48);
    springGeo.rotateX(-Math.PI / 2);
    springGeo.translate(cx, cy + 0.08, cz);
    localGeos.push(springGeo);

    springMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uNight: { value: 0.35 },
      },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uNight;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;
          float rippleA = sin(r * 24.0 - uTime * 1.45) * 0.5 + 0.5;
          float rippleB = sin(r * 13.0 + atan(p.y, p.x) * 3.0 + uTime * 0.9) * 0.5 + 0.5;
          float shimmer = mix(rippleA, rippleB, 0.45);
          float rimGlow = smoothstep(0.45, 0.96, r) * (1.0 - smoothstep(0.92, 1.0, r));
          vec3 deepCol = mix(vec3(0.05, 0.24, 0.28), vec3(0.03, 0.16, 0.24), uNight);
          vec3 glowCol = mix(vec3(0.14, 0.68, 0.65), vec3(0.22, 0.95, 0.82), uNight);
          vec3 col = mix(deepCol, glowCol, shimmer * 0.42 + rimGlow * 0.55);
          float alpha = (1.0 - smoothstep(0.88, 1.0, r)) * (0.82 + 0.14 * shimmer);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    localMats.push(springMat);

    const springMesh = new THREE.Mesh(springGeo, springMat);
    springMesh.name = 'FairySpringWater';
    springMesh.matrixAutoUpdate = false;
    springMesh.updateMatrix();
    group.add(springMesh);

    // 9 mossy tilted standing-stone obelisks encircling the spring
    const obeliskCount = 9;
    for (let i = 0; i < obeliskCount; i++) {
      const ang = (i / obeliskCount) * Math.PI * 2 + 0.18;
      const rad = 7.4 + (i % 3) * 0.45;
      const ox = cx + Math.cos(ang) * rad;
      const oz = cz + Math.sin(ang) * rad;
      const oy = groundOuterY(ox, oz);
      const h = 3.25 + (i % 4) * 0.55;
      const tiltOut = (i % 2 === 0 ? 1 : -1) * (0.06 + (i % 3) * 0.035);
      const faceYaw = -ang + Math.PI / 2;

      stoneGeos.push(
        transformGeo(
          new THREE.CylinderGeometry(0.38, 0.68, h, 5),
          ox,
          oy + h * 0.5 - 0.45,
          oz,
          tiltOut * Math.sin(ang),
          faceYaw,
          tiltOut * Math.cos(ang),
        ),
      );
      snowGeos.push(
        transformGeo(
          new THREE.CylinderGeometry(0.34, 0.4, 0.14, 5),
          ox,
          oy + h - 0.42,
          oz,
          tiltOut * Math.sin(ang),
          faceYaw,
          tiltOut * Math.cos(ang),
        ),
      );

      // Glowing carved rune strip on inner face facing the spring
      const ix = ox - Math.cos(ang) * 0.46;
      const iz = oz - Math.sin(ang) * 0.46;
      runeGeos.push(
        transformGeo(
          new THREE.BoxGeometry(0.18, h * 0.48, 0.08),
          ix,
          oy + h * 0.48 - 0.35,
          iz,
          0,
          faceYaw,
          0,
        ),
      );
    }

    // 90 GPU-animated floating emerald/cyan spore wisps (zero CPU loop)
    const wispCount = 90;
    const wispPos = new Float32Array(wispCount * 3);
    const wispPhase = new Float32Array(wispCount);
    const wispRadius = new Float32Array(wispCount);
    const wispSpeed = new Float32Array(wispCount);
    const wispColorMix = new Float32Array(wispCount);
    const wispSize = new Float32Array(wispCount);

    for (let i = 0; i < wispCount; i++) {
      const ang = rng() * Math.PI * 2;
      const r = 1.2 + rng() * 6.8;
      wispPos[i * 3] = cx + Math.cos(ang) * r;
      wispPos[i * 3 + 1] = cy + 0.55 + rng() * 3.8;
      wispPos[i * 3 + 2] = cz + Math.sin(ang) * r;
      wispPhase[i] = rng() * Math.PI * 2;
      wispRadius[i] = 0.25 + rng() * 0.85;
      wispSpeed[i] = 0.45 + rng() * 0.75;
      wispColorMix[i] = rng();
      wispSize[i] = 16.0 + rng() * 20.0;
    }

    const wispGeo = new THREE.BufferGeometry();
    wispGeo.setAttribute('position', new THREE.BufferAttribute(wispPos, 3));
    wispGeo.setAttribute('aPhase', new THREE.BufferAttribute(wispPhase, 1));
    wispGeo.setAttribute('aRadius', new THREE.BufferAttribute(wispRadius, 1));
    wispGeo.setAttribute('aSpeed', new THREE.BufferAttribute(wispSpeed, 1));
    wispGeo.setAttribute('aColorMix', new THREE.BufferAttribute(wispColorMix, 1));
    wispGeo.setAttribute('aSize', new THREE.BufferAttribute(wispSize, 1));
    localGeos.push(wispGeo);

    wispMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uNight: { value: 0.35 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aPhase;
        attribute float aRadius;
        attribute float aSpeed;
        attribute float aColorMix;
        attribute float aSize;
        uniform float uTime;
        varying float vColorMix;
        varying float vPulse;
        void main() {
          vColorMix = aColorMix;
          float t = uTime * aSpeed + aPhase;
          vec3 p = position;
          p.x += cos(t * 0.85) * aRadius;
          p.z += sin(t * 0.75) * aRadius;
          p.y += sin(t * 1.25 + aPhase) * 0.55;
          vPulse = 0.65 + 0.35 * sin(t * 2.1 + aPhase);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(aSize * (60.0 / max(1.0, -mv.z)), 2.5, 22.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uNight;
        varying float vColorMix;
        varying float vPulse;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = dot(c, c);
          if (d > 0.25) discard;
          float glow = exp(-d * 18.0);
          vec3 emerald = vec3(0.18, 0.96, 0.58);
          vec3 cyan = vec3(0.16, 0.88, 0.98);
          vec3 col = mix(emerald, cyan, vColorMix);
          float alpha = glow * vPulse * (0.42 + uNight * 0.55);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    localMats.push(wispMat);

    const wispPoints = new THREE.Points(wispGeo, wispMat);
    wispPoints.name = 'FairySpringWisps';
    wispPoints.frustumCulled = false;
    wispPoints.matrixAutoUpdate = false;
    wispPoints.updateMatrix();
    group.add(wispPoints);
  }

  // ============================================================================
  // 3. SOUTHERN CARRIAGE APPROACH & ESTATE IRON GATE (z = +26..+86)
  // ============================================================================
  {
    // Winding mossy flagstone south drive & dressed granite kerb-stones
    for (let z = 26.5; z <= 86.0; z += 1.45) {
      const cx = southDriveX(z);
      const cy = groundOuterY(cx, z);
      const nextX = southDriveX(z + 0.6);
      const nextY = groundOuterY(nextX, z + 0.6);
      const yaw = Math.atan2(nextX - cx, 0.6);
      const pitch = -Math.atan2(nextY - cy, 0.6);

      // Two staggered beveled flagstones across drive width
      for (let side = -1; side <= 1; side += 2) {
        const sx = cx + side * 1.02 + (rng() - 0.5) * 0.14;
        const sz = z + (side > 0 ? 0.35 : -0.2);
        const sy = groundOuterY(sx, sz);
        pavingGeos.push(
          transformGeo(
            new THREE.BoxGeometry(1.92, 0.14, 1.28),
            sx,
            sy + 0.04,
            sz,
            pitch,
            yaw + (rng() - 0.5) * 0.05,
            0,
          ),
        );
      }

      // Dressed granite kerb-stones flanking both sides
      for (let side = -1; side <= 1; side += 2) {
        const kx = cx + side * 2.38;
        const ky = groundOuterY(kx, z);
        graniteGeos.push(
          transformGeo(new THREE.BoxGeometry(0.32, 0.34, 1.32), kx, ky + 0.09, z, pitch, yaw, 0),
        );
      }
    }

    // Ornate Wrought-Iron Estate Gate Archway at z = +46
    const gateZ = 46.0;
    const gateX = southDriveX(gateZ);
    const gateY = groundOuterY(gateX, gateZ);

    for (let side = -1; side <= 1; side += 2) {
      const px = gateX + side * 3.05;
      const py = groundOuterY(px, gateZ);

      // Main stone boundary pier
      stoneGeos.push(transformGeo(new THREE.BoxGeometry(1.25, 0.75, 1.25), px, py + 0.25, gateZ));
      stoneGeos.push(transformGeo(new THREE.BoxGeometry(0.98, 3.65, 0.98), px, py + 2.4, gateZ));
      graniteGeos.push(transformGeo(new THREE.BoxGeometry(1.28, 0.32, 1.28), px, py + 4.35, gateZ));
      snowGeos.push(transformGeo(new THREE.BoxGeometry(1.26, 0.12, 1.26), px, py + 4.55, gateZ));

      // Sculpted stone finial + pier lantern
      stoneGeos.push(transformGeo(new THREE.SphereGeometry(0.34, 10, 8), px, py + 4.82, gateZ));
      ironGeos.push(transformGeo(new THREE.CylinderGeometry(0.24, 0.18, 0.45, 6), px, py + 5.22, gateZ));
      glowGeos.push(transformGeo(new THREE.SphereGeometry(0.16, 8, 6), px, py + 5.22, gateZ));
      haloPoints.push({ pos: [px, py + 5.26, gateZ], size: 2.5, phase: 1.4 + side * 0.9 });

      // Wing wall + outer secondary pier
      const wx = gateX + side * 5.85;
      const wy = groundOuterY(wx, gateZ);
      stoneGeos.push(transformGeo(new THREE.BoxGeometry(4.4, 1.35, 0.62), gateX + side * 4.65, (py + wy) * 0.5 + 0.55, gateZ));
      graniteGeos.push(transformGeo(new THREE.BoxGeometry(4.5, 0.18, 0.74), gateX + side * 4.65, (py + wy) * 0.5 + 1.28, gateZ));
      stoneGeos.push(transformGeo(new THREE.BoxGeometry(0.85, 2.35, 0.85), wx, wy + 1.05, gateZ));
      stoneGeos.push(transformGeo(new THREE.ConeGeometry(0.45, 0.65, 4), wx, wy + 2.55, gateZ, 0, Math.PI / 4, 0));

      // Iron railing bars atop wing wall
      for (let b = 0; b < 7; b++) {
        const bx = gateX + side * (3.75 + b * 0.32);
        const by = groundOuterY(bx, gateZ);
        ironGeos.push(transformGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.85, 6), bx, by + 1.72, gateZ));
      }

      // Partially ajar wrought-iron gate leaf
      const leafYaw = side * (side < 0 ? 0.38 : -0.28);
      const leafPivotX = gateX + side * 2.52;
      const leafLen = 2.42;
      for (let p = 0; p < 8; p++) {
        const t = (p + 0.5) / 8;
        const dist = t * leafLen;
        const lx = leafPivotX - side * Math.cos(leafYaw) * dist;
        const lz = gateZ + Math.sin(leafYaw) * dist * (side < 0 ? -1 : 1);
        const barH = 2.35 + (1 - t) * 0.45;
        ironGeos.push(transformGeo(new THREE.CylinderGeometry(0.032, 0.032, barH, 6), lx, gateY + barH * 0.5 + 0.18, lz));
        ironGeos.push(transformGeo(new THREE.ConeGeometry(0.055, 0.18, 4), lx, gateY + barH + 0.25, lz));
      }
      // Horizontal gate rails
      const midX = leafPivotX - side * Math.cos(leafYaw) * (leafLen * 0.5);
      const midZ = gateZ + Math.sin(leafYaw) * (leafLen * 0.5) * (side < 0 ? -1 : 1);
      ironGeos.push(transformGeo(new THREE.BoxGeometry(leafLen, 0.08, 0.06), midX, gateY + 0.45, midZ, 0, leafYaw, 0));
      ironGeos.push(transformGeo(new THREE.BoxGeometry(leafLen, 0.08, 0.06), midX, gateY + 1.85, midZ, 0, leafYaw, 0));
    }

    // Overhead wrought-iron estate archway span
    ironGeos.push(
      transformGeo(new THREE.TorusGeometry(3.05, 0.085, 8, 28, Math.PI), gateX, gateY + 4.15, gateZ),
    );
    ironGeos.push(
      transformGeo(new THREE.TorusGeometry(2.65, 0.055, 6, 24, Math.PI), gateX, gateY + 4.15, gateZ),
    );
    ironGeos.push(transformGeo(new THREE.TorusGeometry(0.42, 0.05, 6, 16), gateX, gateY + 7.25, gateZ));

    // 6 gooseneck carriage lamps along the southern approach drive
    const lampZs = [31.0, 41.0, 53.0, 63.0, 73.0, 83.0];
    for (let i = 0; i < lampZs.length; i++) {
      const lz = lampZs[i];
      const side = i % 2 === 0 ? 1 : -1;
      const lx = southDriveX(lz) + side * 2.75;
      const ly = groundOuterY(lx, lz);

      // Cast-iron fluted post + plinth
      ironGeos.push(transformGeo(new THREE.CylinderGeometry(0.18, 0.25, 0.55, 8), lx, ly + 0.22, lz));
      ironGeos.push(transformGeo(new THREE.CylinderGeometry(0.065, 0.105, 3.05, 8), lx, ly + 1.95, lz));
      // Gooseneck curved arm pointing inward toward drive
      const armX = lx - side * 0.45;
      ironGeos.push(
        transformGeo(
          new THREE.TorusGeometry(0.42, 0.042, 6, 12, Math.PI * 0.85),
          lx - side * 0.42,
          ly + 3.45,
          lz,
          0,
          side > 0 ? 0 : Math.PI,
          0,
        ),
      );
      // Lantern head + glowing bulb
      const bulbX = armX - side * 0.36;
      const bulbY = ly + 3.22;
      ironGeos.push(transformGeo(new THREE.ConeGeometry(0.24, 0.22, 6), bulbX, bulbY + 0.24, lz));
      glowGeos.push(transformGeo(new THREE.CylinderGeometry(0.11, 0.08, 0.28, 6), bulbX, bulbY, lz));
      haloPoints.push({ pos: [bulbX, bulbY, lz], size: 2.35, phase: 2.2 + i * 1.15 });
    }
  }

  // ============================================================================
  // 4. 3D SHIMMERING NORTHERN AURORA CURTAINS (auroraGroup)
  // ============================================================================
  const auroraGroup = new THREE.Group();
  auroraGroup.name = 'NorthernAuroraCurtains';
  const auroraUniforms = {
    uTime: { value: 0 },
    uNight: { value: 0.35 },
  };
  const auroraMat = new THREE.ShaderMaterial({
    uniforms: auroraUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float wave = sin(uv.x * 16.0 + uTime * 0.42) * 5.5 * uv.y;
        p.x += wave * 0.6;
        p.z += cos(uv.x * 11.0 - uTime * 0.34) * 5.0 * uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uNight;
      varying vec2 vUv;

      float hash12(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x),
          mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        float nightVis = smoothstep(0.12, 0.85, uNight);
        if (nightVis < 0.005) discard;

        float raysA = noise2(vec2(vUv.x * 26.0 + uTime * 0.14, vUv.y * 1.4 - uTime * 0.08));
        float raysB = noise2(vec2(vUv.x * 54.0 - uTime * 0.22, vUv.y * 2.2 + uTime * 0.06));
        float curtain = smoothstep(0.24, 0.86, raysA * 0.62 + raysB * 0.38);

        float vFade = smoothstep(0.0, 0.18, vUv.y) * pow(1.0 - vUv.y, 1.45);
        float uFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);

        vec3 emerald = vec3(0.08, 0.96, 0.56);
        vec3 cyan = vec3(0.12, 0.84, 0.96);
        vec3 violet = vec3(0.58, 0.28, 0.95);
        vec3 col = mix(emerald, cyan, smoothstep(0.12, 0.52, vUv.y));
        col = mix(col, violet, smoothstep(0.45, 0.92, vUv.y));

        float alpha = curtain * vFade * uFade * nightVis * 0.72;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col * (0.9 + raysB * 0.5), alpha);
      }
    `,
  });
  localMats.push(auroraMat);

  const ribbonSpecs = [
    { r: 268.0, angC: -Math.PI * 0.5, span: 1.35, yb: 78.0, yt: 192.0, freq: 3.0, amp: 24.0, phase: 0.4 },
    { r: 318.0, angC: -Math.PI * 0.5 + 0.14, span: 1.55, yb: 88.0, yt: 208.0, freq: 4.0, amp: 28.0, phase: 2.1 },
    { r: 365.0, angC: -Math.PI * 0.5 - 0.12, span: 1.42, yb: 82.0, yt: 198.0, freq: 3.5, amp: 22.0, phase: 4.0 },
  ];
  for (let i = 0; i < ribbonSpecs.length; i++) {
    const s = ribbonSpecs[i];
    const rGeo = buildAuroraRibbonGeometry(s.r, s.angC, s.span, s.yb, s.yt, s.freq, s.amp, s.phase);
    localGeos.push(rGeo);
    const rMesh = new THREE.Mesh(rGeo, auroraMat);
    rMesh.name = `AuroraCurtain_${i}`;
    rMesh.frustumCulled = false;
    rMesh.matrixAutoUpdate = false;
    rMesh.updateMatrix();
    auroraGroup.add(rMesh);
  }
  group.add(auroraGroup);

  // ============================================================================
  // 5. DRIFTING SPECTRAL WOODLAND & VALLEY GROUND MIST SHEETS (14 sheets)
  // ============================================================================
  const mistUniforms = {
    uTime: { value: 0 },
    uNight: { value: 0.35 },
    uWindPhase: { value: 0 },
    uWindSway: { value: 0 },
  };
  const mistMat = new THREE.ShaderMaterial({
    uniforms: mistUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      uniform float uWindPhase;
      uniform float uWindSway;
      varying vec2 vUv;
      varying vec3 vWPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float billow = sin(wp.x * 0.11 + uWindPhase) * cos(wp.z * 0.11 - uWindPhase * 0.7);
        wp.y += billow * (0.28 + abs(uWindSway) * 0.65);
        vWPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uNight;
      varying vec2 vUv;
      varying vec3 vWPos;

      float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
          mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec2 centered = (vUv - 0.5) * 2.0;
        float edgeMask = 1.0 - smoothstep(0.32, 0.98, length(centered));
        if (edgeMask < 0.005) discard;

        float nA = n2(vWPos.xz * 0.065 + vec2(uTime * 0.045, uTime * 0.022));
        float nB = n2(vWPos.xz * 0.135 - vec2(uTime * 0.062, -uTime * 0.031));
        float wisps = smoothstep(0.24, 0.82, nA * 0.58 + nB * 0.42);

        vec3 dayCol = vec3(0.46, 0.54, 0.62);
        vec3 nightCol = vec3(0.18, 0.30, 0.48);
        vec3 col = mix(dayCol, nightCol, uNight);

        float alpha = edgeMask * wisps * (0.07 + uNight * 0.22);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  localMats.push(mistMat);

  const mistSpecs: { x: number; z: number; w: number; h: number; yOff: number; rotY: number; waterY?: number }[] = [
    // Tarn (38, -28)
    { x: 38.0, z: -28.0, w: 22.0, h: 19.0, yOff: 0.45, rotY: 0.2, waterY: -3.92 },
    { x: 34.5, z: -31.5, w: 18.0, h: 16.0, yOff: 0.85, rotY: 1.1, waterY: -3.92 },
    // Stream (20, -48) & (20, -37)
    { x: 20.0, z: -48.0, w: 15.0, h: 20.0, yOff: 0.75, rotY: 0.15 },
    { x: 20.0, z: -37.0, w: 14.0, h: 16.0, yOff: 0.68, rotY: -0.35 },
    // Ruin arches / Plaza flanks
    { x: -24.0, z: -42.0, w: 18.0, h: 16.0, yOff: 0.72, rotY: 0.55 },
    { x: 8.0, z: -56.0, w: 19.0, h: 17.0, yOff: 0.78, rotY: -0.45 },
    // Watchtower base (-64, -78)
    { x: -64.0, z: -78.0, w: 28.0, h: 26.0, yOff: 1.15, rotY: 0.4 },
    { x: -58.0, z: -72.0, w: 22.0, h: 20.0, yOff: 1.55, rotY: 1.25 },
    // Rune Circle (-56, 36)
    { x: -56.0, z: 36.0, w: 22.0, h: 22.0, yOff: 0.58, rotY: 0.3 },
    { x: -51.0, z: 39.0, w: 16.0, h: 16.0, yOff: 1.12, rotY: -0.8 },
    // Northern foothills (z ≈ -135)
    { x: -28.0, z: -135.0, w: 42.0, h: 28.0, yOff: 1.45, rotY: 0.18 },
    { x: 28.0, z: -135.0, w: 42.0, h: 28.0, yOff: 1.45, rotY: -0.22 },
    // Southern woodland flanks
    { x: -18.0, z: 56.0, w: 24.0, h: 20.0, yOff: 0.88, rotY: 0.65 },
    { x: 22.0, z: 62.0, w: 24.0, h: 20.0, yOff: 0.92, rotY: -0.5 },
  ];

  for (let i = 0; i < mistSpecs.length; i++) {
    const ms = mistSpecs[i];
    const mGeo = new THREE.PlaneGeometry(ms.w, ms.h, 8, 8);
    mGeo.rotateX(-Math.PI / 2);
    const baseY = ms.waterY !== undefined ? ms.waterY : groundOuterY(ms.x, ms.z);
    mGeo.rotateY(ms.rotY);
    mGeo.translate(ms.x, baseY + ms.yOff, ms.z);
    localGeos.push(mGeo);

    const mMesh = new THREE.Mesh(mGeo, mistMat);
    mMesh.name = `SpectralMistSheet_${i}`;
    mMesh.matrixAutoUpdate = false;
    mMesh.updateMatrix();
    group.add(mMesh);
  }

  // ============================================================================
  // BATCH STATIC GEOMETRIES BY MATERIAL
  // ============================================================================
  const addBatchedMesh = (
    name: string,
    geos: THREE.BufferGeometry[],
    mat: THREE.Material,
    castShadow: boolean,
    receiveShadow: boolean,
  ) => {
    const merged = safeMerge(geos);
    if (!merged) return;
    localGeos.push(merged);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    group.add(mesh);
  };

  addBatchedMesh('LandmarksStone', stoneGeos, stoneWallMat, true, true);
  addBatchedMesh('LandmarksIron', ironGeos, ironMat, true, true);
  addBatchedMesh('LandmarksBrass', brassGeos, brassMat, true, true);
  addBatchedMesh('LandmarksGlow', glowGeos, lanternGlowMat, false, false);
  addBatchedMesh('LandmarksSnow', snowGeos, lightSnowMat, false, true);
  addBatchedMesh('LandmarksTimber', timberGeos, pineBarkMat, true, true);
  addBatchedMesh('LandmarksPaving', pavingGeos, pavingMat, true, true);
  addBatchedMesh('LandmarksGranite', graniteGeos, graniteMat, true, true);
  addBatchedMesh('LandmarksDarkRecess', darkVoidGeos, darkRecessMat, false, false);
  addBatchedMesh('LandmarksRunes', runeGeos, runeMat, false, false);

  return {
    group,
    haloPoints,
    setAuroraVisible: (visible: boolean) => {
      auroraGroup.visible = visible;
    },
    update: (elapsed: number, nightFactor: number, windPhase: number, windSway: number) => {
      springMat.uniforms.uTime.value = elapsed;
      springMat.uniforms.uNight.value = nightFactor;
      wispMat.uniforms.uTime.value = elapsed;
      wispMat.uniforms.uNight.value = nightFactor;
      auroraUniforms.uTime.value = elapsed;
      auroraUniforms.uNight.value = nightFactor;
      mistUniforms.uTime.value = elapsed;
      mistUniforms.uNight.value = nightFactor;
      mistUniforms.uWindPhase.value = windPhase;
      mistUniforms.uWindSway.value = windSway;
      runeMat.emissiveIntensity = 0.18 + nightFactor * 0.92 + Math.sin(elapsed * 1.45) * 0.08;
    },
    dispose: () => {
      for (const g of localGeos) {
        g.dispose();
      }
      for (const m of localMats) {
        m.dispose();
      }
    },
  };
}
