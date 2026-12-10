import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';

export const VESSEL_OUTER_RADIUS = 8.125;
export const VESSEL_INNER_RADIUS = 7.55;
export const BASIN_FLOOR_Y = 0.22;
export const SOIL_RIM_Y = 0.62;
export const WATER_LEVEL_Y = 0.50;
const WALL_OUTER_RADIUS = VESSEL_OUTER_RADIUS - 0.05;

export const POOL_CENTER_X = 1.95;
export const POOL_CENTER_Z = 2.05;

export function groundHeightAt(x: number, z: number): number {
  const ang = Math.atan2(z, x);
  const sec = (((ang - Math.PI / 8) % (Math.PI / 4)) + Math.PI / 4) % (Math.PI / 4);
  const octMaxR = (WALL_OUTER_RADIUS * Math.cos(Math.PI / 8)) / Math.cos(sec - Math.PI / 8);
  const rNorm = Math.min(1, Math.hypot(x, z) / octMaxR);

  // 2.5x expanded multi-tiered miniature valley: moss-covered high bluffs, terraced ridge, and sunken forest tarn
  const nwBluff = Math.exp(-((x + 2.65) ** 2 + (z + 2.4) ** 2) * 0.082) * 1.24;
  const neRidge = Math.exp(-((x - 2.9) ** 2 + (z + 1.65) ** 2) * 0.105) * 0.78;
  const swShelf = Math.exp(-((x + 2.4) ** 2 + (z - 2.25) ** 2) * 0.135) * 0.48;
  const seKnoll = Math.exp(-((x - 3.6) ** 2 + (z + 3.4) ** 2) * 0.14) * 0.58;
  const undulation =
    Math.sin(x * 0.85 + 0.5) * Math.cos(z * 0.76 - 0.3) * 0.085 +
    Math.sin(x * 1.7 - z * 1.4) * 0.032;

  // Shallow feeder creek depression winding from NW highland toward the sunken tarn
  const creekT = THREE.MathUtils.clamp((x + 1.8) / 3.8, 0, 1);
  const creekZ = -1.6 + creekT * 3.6 + Math.sin(creekT * Math.PI) * 0.85;
  const creekDist = Math.abs(z - creekZ);
  const creekBed = x > -2.1 && x < 2.2 ? Math.exp(-(creekDist * creekDist) * 1.4) * 0.14 : 0;

  const edgeFade = Math.max(0, 1 - Math.pow(rNorm, 3.2));
  const baseY = SOIL_RIM_Y + (nwBluff + neRidge + swShelf + seKnoll + undulation - creekBed) * edgeFade + 0.11 * (1 - rNorm);
  const poolMask = Math.exp(-((x - POOL_CENTER_X) ** 2 + (z - POOL_CENTER_Z) ** 2) * 0.28) * edgeFade;
  return THREE.MathUtils.lerp(baseY, SOIL_RIM_Y - 0.24, poolMask);
}

export function clampToVessel(x: number, z: number, margin = 0.55): { x: number; z: number } {
  const maxR = VESSEL_INNER_RADIUS * 0.94 - margin;
  const dist = Math.hypot(x, z);
  if (dist > maxR && dist > 1e-5) {
    const s = maxR / dist;
    return { x: x * s, z: z * s };
  }
  return { x, z };
}

export interface TerrainAssembly {
  group: THREE.Group;
  soilCollider: THREE.Mesh;
  soilMaterial: THREE.MeshStandardMaterial;
  updateWater: (elapsed: number, rain: number, nightFactor: number) => void;
}

export function buildTerrainAssembly(textures: ProceduralTextureSet): TerrainAssembly {
  const group = new THREE.Group();
  group.name = 'TerrariumSubstrate';

  const radialSegs = 80;
  const ringSegs = 52;

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cPeak = new THREE.Color('#cfc0aa');
  const cMid = new THREE.Color('#9e8f7b');
  const cWetPool = new THREE.Color('#42382f');
  const tmpColor = new THREE.Color();

  const pushVertex = (x: number, z: number) => {
    const y = groundHeightAt(x, z);
    positions.push(x, y, z);
    uvs.push((x / (WALL_OUTER_RADIUS * 2) + 0.5) * 2.5, (z / (WALL_OUTER_RADIUS * 2) + 0.5) * 2.5);

    const wetFactor = THREE.MathUtils.clamp((WATER_LEVEL_Y + 0.065 - y) / 0.13, 0, 1);
    const highFactor = THREE.MathUtils.clamp((y - SOIL_RIM_Y) / 0.92, 0, 1);
    tmpColor.copy(cMid).lerp(cPeak, highFactor).lerp(cWetPool, wetFactor);
    colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
  };

  // Vertex 0: clean single center vertex so there are zero degenerate triangles at r = 0
  pushVertex(0, 0);

  for (let rIdx = 1; rIdx <= ringSegs; rIdx++) {
    const t = rIdx / ringSegs;
    for (let aIdx = 0; aIdx <= radialSegs; aIdx++) {
      const angle = (aIdx / radialSegs) * Math.PI * 2;
      const sector = (((angle - Math.PI / 8) % (Math.PI / 4)) + Math.PI / 4) % (Math.PI / 4);
      const octCos = Math.cos(sector - Math.PI / 8);
      const octEdge = (WALL_OUTER_RADIUS * Math.cos(Math.PI / 8)) / octCos;
      const rad = THREE.MathUtils.lerp(t * WALL_OUTER_RADIUS * 0.92, t * octEdge, Math.pow(t, 1.5));
      pushVertex(Math.cos(angle) * rad, Math.sin(angle) * rad);
    }
  }

  // Center triangle fan (counter-clockwise from +Y -> +Y normals)
  const stride = radialSegs + 1;
  for (let aIdx = 0; aIdx < radialSegs; aIdx++) {
    indices.push(0, 1 + aIdx + 1, 1 + aIdx);
  }

  // Outer rings (counter-clockwise from +Y -> +Y normals)
  for (let rIdx = 0; rIdx < ringSegs - 1; rIdx++) {
    const rowStart = 1 + rIdx * stride;
    for (let aIdx = 0; aIdx < radialSegs; aIdx++) {
      const a = rowStart + aIdx;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const terrainGeo = new THREE.BufferGeometry();
  terrainGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  terrainGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  terrainGeo.setIndex(indices);
  terrainGeo.computeVertexNormals();
  terrainGeo.computeTangents();

  const soilMaterial = new THREE.MeshStandardMaterial({
    map: textures.soilAlbedo,
    normalMap: textures.soilNormal,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughnessMap: textures.soilRoughness,
    vertexColors: true,
    roughness: 1.0,
    metalness: 0.02,
    envMapIntensity: 0.42,
  });

  const soilMesh = new THREE.Mesh(terrainGeo, soilMaterial);
  soilMesh.receiveShadow = true;
  soilMesh.castShadow = false;
  soilMesh.name = 'TerrariumSoil';
  soilMesh.layers.enable(1);
  group.add(soilMesh);

  // 2. Glistening Shallow Forest Tarn (2.5x Expanded Sunken Pond)
  const waterGeo = new THREE.CircleGeometry(2.35, 64);
  waterGeo.rotateX(-Math.PI / 2);
  const waterUniforms = {
    uTime: { value: 0 },
    uRain: { value: 0.22 },
    uNight: { value: 0.35 },
  };
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#163834'),
    emissive: new THREE.Color('#0c3832'),
    emissiveIntensity: 0.24,
    roughness: 0.035,
    metalness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.025,
    reflectivity: 1.0,
    envMapIntensity: 2.3,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
  });
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.uniforms.uRain = waterUniforms.uRain;
    shader.uniforms.uNight = waterUniforms.uNight;
    shader.vertexShader =
      `uniform float uTime;\nuniform float uRain;\nvarying vec2 vPoolPos;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vPoolPos = position.xz;
         float rDist = length(position.xz);
         float ripple = sin(rDist * 22.0 - uTime * 3.4) * 0.0020 * (0.3 + uRain);
         float crossCap = cos(position.x * 18.0 + uTime * 2.1) * sin(position.z * 16.0 - uTime * 1.9) * 0.0012;
         transformed.y += ripple + crossCap;`,
      );
    shader.fragmentShader =
      `uniform float uTime;\nuniform float uRain;\nuniform float uNight;\nvarying vec2 vPoolPos;\n` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           float c1 = sin(vPoolPos.x * 16.0 + uTime * 1.8) * cos(vPoolPos.y * 15.0 - uTime * 1.5);
           float c2 = sin((vPoolPos.x + vPoolPos.y) * 19.0 - uTime * 2.1);
           float caustic = pow(clamp((c1 + c2) * 0.36 + 0.52, 0.0, 1.0), 3.0);
           float edgeFade = smoothstep(2.35, 0.78, length(vPoolPos));
           diffuseColor.rgb += vec3(0.08, 0.16, 0.13) * caustic * edgeFade;
           diffuseColor.a = clamp(0.68 + edgeFade * 0.22, 0.55, 0.90);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           float wRing = sin(length(vPoolPos) * 18.0 - uTime * 3.8) * 0.5 + 0.5;
           float wMicro = sin(vPoolPos.x * 22.0 + uTime * 2.7) * cos(vPoolPos.y * 20.0 - uTime * 2.2) * 0.5 + 0.5;
           roughnessFactor = clamp(roughnessFactor + (wRing * 0.65 + wMicro * 0.35) * 0.032 * (0.25 + uRain), 0.015, 0.2);`,
        );
  };
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(POOL_CENTER_X, WATER_LEVEL_Y, POOL_CENTER_Z);
  waterMesh.renderOrder = 3;
  waterMesh.receiveShadow = true;
  waterMesh.name = 'TerrariumDewPool';
  group.add(waterMesh);

  // 3. Stratified Substrate Side Walls flush inside octagonal glass panes
  const wallCircumRadius = WALL_OUTER_RADIUS;
  const soilWallHeight = SOIL_RIM_Y - (BASIN_FLOOR_Y + 0.16);
  const soilWallGeo = new THREE.CylinderGeometry(
    wallCircumRadius,
    wallCircumRadius,
    soilWallHeight,
    8,
    1,
    true,
  );
  soilWallGeo.rotateY(Math.PI / 8);
  const sideUv = soilWallGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < sideUv.count; i++) {
    sideUv.setXY(i, sideUv.getX(i) * 6.5, sideUv.getY(i) * 0.28);
  }
  const soilWallMat = new THREE.MeshStandardMaterial({
    map: textures.soilAlbedo,
    normalMap: textures.soilNormal,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: textures.soilRoughness,
    roughness: 1.0,
    color: new THREE.Color('#96806a'),
    envMapIntensity: 0.35,
    side: THREE.DoubleSide,
  });
  const soilWall = new THREE.Mesh(soilWallGeo, soilWallMat);
  soilWall.position.y = (SOIL_RIM_Y + BASIN_FLOOR_Y + 0.16) * 0.5;
  group.add(soilWall);

  const charcoalGeo = new THREE.CylinderGeometry(
    wallCircumRadius - 0.004,
    wallCircumRadius - 0.004,
    0.068,
    8,
    1,
    true,
  );
  charcoalGeo.rotateY(Math.PI / 8);
  const charcoalMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#181a1c'),
    roughness: 0.88,
    metalness: 0.08,
    envMapIntensity: 0.32,
    side: THREE.DoubleSide,
  });
  const charcoalBand = new THREE.Mesh(charcoalGeo, charcoalMat);
  charcoalBand.position.y = BASIN_FLOOR_Y + 0.132;
  group.add(charcoalBand);

  // 4. Instanced Drainage Pebbles tucked tightly inside 2.5x glass rim
  const pebbleGeo = new THREE.DodecahedronGeometry(0.115, 1);
  const pebbleMat = new THREE.MeshStandardMaterial({
    map: textures.stoneAlbedo,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.52,
    metalness: 0.05,
    envMapIntensity: 0.55,
  });
  const pebbleCount = 340;
  const pebbles = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const pebblePalette = ['#68655e', '#4c5150', '#837b6c', '#57534c', '#3c403e'];

  for (let i = 0; i < pebbleCount; i++) {
    const angle = (i / pebbleCount) * Math.PI * 2 + (i % 2) * 0.015;
    const sector = (((angle - Math.PI / 8) % (Math.PI / 4)) + Math.PI / 4) % (Math.PI / 4);
    const octScale = Math.cos(Math.PI / 8) / Math.cos(sector - Math.PI / 8);
    const r = (wallCircumRadius - 0.16 - (i % 2) * 0.085) * octScale;
    const py = BASIN_FLOOR_Y + 0.055 + ((i * 17) % 5) * 0.015;

    dummy.position.set(Math.cos(angle) * r, py, Math.sin(angle) * r);
    dummy.rotation.set(i * 0.7, i * 1.3, i * 0.4);
    dummy.scale.set(1 + (i % 3) * 0.25, 0.65 + (i % 2) * 0.2, 0.9 + (i % 4) * 0.15);
    dummy.updateMatrix();
    pebbles.setMatrixAt(i, dummy.matrix);

    color.set(pebblePalette[i % pebblePalette.length]);
    pebbles.setColorAt(i, color);
  }
  pebbles.instanceMatrix.needsUpdate = true;
  if (pebbles.instanceColor) pebbles.instanceColor.needsUpdate = true;
  pebbles.computeBoundingSphere();
  group.add(pebbles);

  // 5. Instanced Forest Floor Micro-Detail (bark chips, fallen leaves, shoreline cobbles across 2.5x basin)
  const litterGeo = new THREE.IcosahedronGeometry(0.052, 0);
  const litterMat = new THREE.MeshStandardMaterial({
    roughness: 0.78,
    metalness: 0.04,
    envMapIntensity: 0.4,
  });
  const litterCount = 520;
  const litter = new THREE.InstancedMesh(litterGeo, litterMat, litterCount);
  const litterColors = ['#4a321e', '#614328', '#334427', '#5a554e', '#3e4340'];

  for (let i = 0; i < litterCount; i++) {
    const t = ((i * 137) % 519) / 519;
    const ang = i * 2.39996;
    const rad = Math.sqrt(t) * (VESSEL_INNER_RADIUS * 0.91);
    const lx = Math.cos(ang) * rad;
    const lz = Math.sin(ang) * rad;
    const ly = groundHeightAt(lx, lz);
    const isPoolRim = Math.hypot(lx - POOL_CENTER_X, lz - POOL_CENTER_Z) < 2.65;

    dummy.position.set(lx, ly + 0.014, lz);
    dummy.rotation.set(i * 0.5, ang, i * 0.9);
    dummy.scale.set(
      isPoolRim ? 1.65 : 1.15 + (i % 3) * 0.35,
      isPoolRim ? 0.58 : 0.24,
      isPoolRim ? 1.35 : 0.78 + (i % 2) * 0.35,
    );
    dummy.updateMatrix();
    litter.setMatrixAt(i, dummy.matrix);
    color.set(isPoolRim ? litterColors[3 + (i % 2)] : litterColors[i % 3]);
    litter.setColorAt(i, color);
  }
  litter.instanceMatrix.needsUpdate = true;
  if (litter.instanceColor) litter.instanceColor.needsUpdate = true;
  litter.computeBoundingSphere();
  litter.receiveShadow = true;
  group.add(litter);

  // 6. Enchanted Glowing Fairy-Cap Mushrooms (2.5x pocket-forest bioluminescence)
  const shroomCount = 72;
  const shroomStemGeo = new THREE.CylinderGeometry(0.011, 0.018, 0.13, 6);
  shroomStemGeo.translate(0, 0.065, 0);
  const shroomStemMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#cfc4a8'),
    roughness: 0.72,
  });
  const shroomCapGeo = new THREE.SphereGeometry(0.046, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58);
  shroomCapGeo.translate(0, 0.125, 0);
  const shroomCapMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#4aa38b'),
    emissive: new THREE.Color('#5eead4'),
    emissiveIntensity: 0.65,
    roughness: 0.32,
  });

  const shroomStems = new THREE.InstancedMesh(shroomStemGeo, shroomStemMat, shroomCount);
  const shroomCaps = new THREE.InstancedMesh(shroomCapGeo, shroomCapMat, shroomCount);
  const capPalette = ['#68d4b8', '#e3b564', '#7ad1df', '#96d97e'];

  const shroomClusters = [
    [-2.4, -1.35],
    [-3.2, -2.05],
    [-1.05, 1.6],
    [0.32, 2.3],
    [3.4, -0.88],
    [-2.15, 2.85],
    [0.88, -2.65],
    [-4.35, 0.45],
    [4.45, 0.95],
    [2.1, -4.1],
    [-3.6, 3.3],
    [4.1, -3.2],
  ];

  for (let i = 0; i < shroomCount; i++) {
    const cluster = shroomClusters[i % shroomClusters.length];
    const ang = i * 2.2 + (i % 3);
    const offR = 0.08 + (i % 5) * 0.095;
    const sx = cluster[0] + Math.cos(ang) * offR;
    const sz = cluster[1] + Math.sin(ang) * offR;
    const sy = groundHeightAt(sx, sz);
    const sc = 0.8 + ((i * 19) % 10) * 0.09;

    dummy.position.set(sx, sy - 0.008, sz);
    dummy.rotation.set(((i % 3) - 1) * 0.14, ang, (((i + 1) % 3) - 1) * 0.12);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    shroomStems.setMatrixAt(i, dummy.matrix);
    shroomCaps.setMatrixAt(i, dummy.matrix);

    color.set(capPalette[i % capPalette.length]);
    shroomCaps.setColorAt(i, color);
  }
  shroomStems.instanceMatrix.needsUpdate = true;
  shroomCaps.instanceMatrix.needsUpdate = true;
  if (shroomCaps.instanceColor) shroomCaps.instanceColor.needsUpdate = true;
  shroomStems.computeBoundingSphere();
  shroomCaps.computeBoundingSphere();
  group.add(shroomStems);
  group.add(shroomCaps);

  return {
    group,
    soilCollider: soilMesh,
    soilMaterial,
    updateWater: (elapsed: number, rain: number, nightFactor: number) => {
      waterUniforms.uTime.value = elapsed;
      waterUniforms.uRain.value = rain;
      waterUniforms.uNight.value = nightFactor;
      waterMat.emissiveIntensity = 0.12 + nightFactor * 0.42 + Math.sin(elapsed * 1.4) * 0.04;
      shroomCapMat.emissiveIntensity = 0.35 + nightFactor * 1.15 + Math.sin(elapsed * 1.8) * 0.08;
    },
  };
}
