import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';

export const VESSEL_OUTER_RADIUS = 3.25;
export const VESSEL_INNER_RADIUS = 3.02;
export const BASIN_FLOOR_Y = 0.22;
export const SOIL_RIM_Y = 0.56;
export const WATER_LEVEL_Y = 0.49;
const WALL_OUTER_RADIUS = VESSEL_OUTER_RADIUS - 0.03;

export const POOL_CENTER_X = 0.78;
export const POOL_CENTER_Z = 0.82;

export function groundHeightAt(x: number, z: number): number {
  const ang = Math.atan2(z, x);
  const sec = (((ang - Math.PI / 8) % (Math.PI / 4)) + Math.PI / 4) % (Math.PI / 4);
  const octMaxR = (WALL_OUTER_RADIUS * Math.cos(Math.PI / 8)) / Math.cos(sec - Math.PI / 8);
  const rNorm = Math.min(1, Math.hypot(x, z) / octMaxR);

  // TARDIS multi-tiered miniature valley: high mossy bluff, terraced ridge, and sunken forest tarn
  const nwBluff = Math.exp(-((x + 1.05) ** 2 + (z + 0.95) ** 2) * 0.48) * 0.68;
  const neRidge = Math.exp(-((x - 1.15) ** 2 + (z + 0.65) ** 2) * 0.62) * 0.4;
  const swShelf = Math.exp(-((x + 0.95) ** 2 + (z - 0.9) ** 2) * 0.85) * 0.24;
  const undulation =
    Math.sin(x * 2.1 + 0.5) * Math.cos(z * 1.9 - 0.3) * 0.038 +
    Math.sin(x * 4.2 - z * 3.5) * 0.014;

  const edgeFade = Math.max(0, 1 - Math.pow(rNorm, 3.0));
  const baseY = SOIL_RIM_Y + (nwBluff + neRidge + swShelf + undulation) * edgeFade + 0.055 * (1 - rNorm);
  const poolMask = Math.exp(-((x - POOL_CENTER_X) ** 2 + (z - POOL_CENTER_Z) ** 2) * 1.75) * edgeFade;
  return THREE.MathUtils.lerp(baseY, SOIL_RIM_Y - 0.16, poolMask);
}

export function clampToVessel(x: number, z: number, margin = 0.32): { x: number; z: number } {
  const maxR = VESSEL_INNER_RADIUS * 0.92 - margin;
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

  const radialSegs = 56;
  const ringSegs = 34;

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
    uvs.push(x / (WALL_OUTER_RADIUS * 2) + 0.5, z / (WALL_OUTER_RADIUS * 2) + 0.5);

    const wetFactor = THREE.MathUtils.clamp((WATER_LEVEL_Y + 0.045 - y) / 0.095, 0, 1);
    const highFactor = THREE.MathUtils.clamp((y - SOIL_RIM_Y) / 0.45, 0, 1);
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
    normalScale: new THREE.Vector2(1.15, 1.15),
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
    envMapIntensity: 0.36,
  });

  const soilMesh = new THREE.Mesh(terrainGeo, soilMaterial);
  soilMesh.receiveShadow = true;
  soilMesh.castShadow = false;
  soilMesh.name = 'TerrariumSoil';
  soilMesh.layers.enable(1);
  group.add(soilMesh);

  // 2. Glistening Shallow Forest Tarn (Sunken Pond)
  const waterGeo = new THREE.CircleGeometry(0.92, 48);
  waterGeo.rotateX(-Math.PI / 2);
  const waterUniforms = {
    uTime: { value: 0 },
    uRain: { value: 0.22 },
    uNight: { value: 0.35 },
  };
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#193a35'),
    emissive: new THREE.Color('#0c3832'),
    emissiveIntensity: 0.22,
    roughness: 0.04,
    metalness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    reflectivity: 1.0,
    envMapIntensity: 2.1,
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
         float ripple = sin(rDist * 22.0 - uTime * 3.4) * 0.0022 * (0.3 + uRain);
         transformed.y += ripple;`,
      );
    shader.fragmentShader =
      `uniform float uTime;\nuniform float uRain;\nuniform float uNight;\nvarying vec2 vPoolPos;\n` +
      shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         float wRing = sin(length(vPoolPos) * 28.0 - uTime * 3.8) * 0.5 + 0.5;
         roughnessFactor = clamp(roughnessFactor + wRing * 0.03 * (0.2 + uRain), 0.02, 0.22);`,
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
    sideUv.setXY(i, sideUv.getX(i) * 3.2, sideUv.getY(i) * 0.24);
  }
  const soilWallMat = new THREE.MeshStandardMaterial({
    map: textures.soilAlbedo,
    bumpMap: textures.soilBump,
    bumpScale: 0.025,
    roughness: 0.94,
    color: new THREE.Color('#96806a'),
    envMapIntensity: 0.35,
    side: THREE.DoubleSide,
  });
  const soilWall = new THREE.Mesh(soilWallGeo, soilWallMat);
  soilWall.position.y = (SOIL_RIM_Y + BASIN_FLOOR_Y + 0.16) * 0.5;
  group.add(soilWall);

  const charcoalGeo = new THREE.CylinderGeometry(
    wallCircumRadius - 0.003,
    wallCircumRadius - 0.003,
    0.056,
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

  // 4. Instanced Drainage Pebbles tucked tightly inside glass rim
  const pebbleGeo = new THREE.DodecahedronGeometry(0.068, 1);
  const pebbleMat = new THREE.MeshStandardMaterial({
    map: textures.stoneAlbedo,
    roughness: 0.55,
    metalness: 0.05,
    envMapIntensity: 0.5,
  });
  const pebbleCount = 136;
  const pebbles = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const pebblePalette = ['#68655e', '#4c5150', '#837b6c', '#57534c', '#3c403e'];

  for (let i = 0; i < pebbleCount; i++) {
    const angle = (i / pebbleCount) * Math.PI * 2 + (i % 2) * 0.025;
    const sector = (((angle - Math.PI / 8) % (Math.PI / 4)) + Math.PI / 4) % (Math.PI / 4);
    const octScale = Math.cos(Math.PI / 8) / Math.cos(sector - Math.PI / 8);
    const r = (wallCircumRadius - 0.095 - (i % 2) * 0.05) * octScale;
    const py = BASIN_FLOOR_Y + 0.048 + ((i * 17) % 5) * 0.013;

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

  // 5. Instanced Forest Floor Micro-Detail (bark chips, fallen leaves, shoreline cobbles)
  const litterGeo = new THREE.IcosahedronGeometry(0.03, 0);
  const litterMat = new THREE.MeshStandardMaterial({
    roughness: 0.78,
    metalness: 0.04,
    envMapIntensity: 0.4,
  });
  const litterCount = 200;
  const litter = new THREE.InstancedMesh(litterGeo, litterMat, litterCount);
  const litterColors = ['#4a321e', '#614328', '#334427', '#5a554e', '#3e4340'];

  for (let i = 0; i < litterCount; i++) {
    const t = ((i * 73) % 199) / 199;
    const ang = i * 2.39996;
    const rad = Math.sqrt(t) * (VESSEL_INNER_RADIUS * 0.9);
    const lx = Math.cos(ang) * rad;
    const lz = Math.sin(ang) * rad;
    const ly = groundHeightAt(lx, lz);
    const isPoolRim = Math.hypot(lx - POOL_CENTER_X, lz - POOL_CENTER_Z) < 1.05;

    dummy.position.set(lx, ly + 0.008, lz);
    dummy.rotation.set(i * 0.5, ang, i * 0.9);
    dummy.scale.set(
      isPoolRim ? 1.55 : 1.1 + (i % 3) * 0.35,
      isPoolRim ? 0.55 : 0.22,
      isPoolRim ? 1.3 : 0.75 + (i % 2) * 0.35,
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

  // 6. Enchanted Glowing Fairy-Cap Mushrooms (TARDIS pocket-forest bioluminescence)
  const shroomCount = 28;
  const shroomStemGeo = new THREE.CylinderGeometry(0.006, 0.011, 0.075, 6);
  shroomStemGeo.translate(0, 0.0375, 0);
  const shroomStemMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#cfc4a8'),
    roughness: 0.72,
  });
  const shroomCapGeo = new THREE.SphereGeometry(0.026, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58);
  shroomCapGeo.translate(0, 0.07, 0);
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
    [-0.95, -0.55],
    [-1.25, -0.82],
    [-0.42, 0.65],
    [0.12, 0.92],
    [1.35, -0.35],
    [-0.85, 1.15],
    [0.35, -1.05],
  ];

  for (let i = 0; i < shroomCount; i++) {
    const cluster = shroomClusters[i % shroomClusters.length];
    const ang = i * 2.2 + (i % 3);
    const offR = 0.05 + (i % 4) * 0.055;
    const sx = cluster[0] + Math.cos(ang) * offR;
    const sz = cluster[1] + Math.sin(ang) * offR;
    const sy = groundHeightAt(sx, sz);
    const sc = 0.72 + ((i * 19) % 10) * 0.08;

    dummy.position.set(sx, sy - 0.005, sz);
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
