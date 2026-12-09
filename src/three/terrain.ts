import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';

export const VESSEL_OUTER_RADIUS = 2.08;
export const VESSEL_INNER_RADIUS = 1.92;
export const BASIN_FLOOR_Y = 0.22;
export const SOIL_RIM_Y = 0.52;
export const WATER_LEVEL_Y = 0.508;

/**
 * Sculpted micro-terrain inside the Wardian case:
 * - Lush elevated mossy bank toward (-0.55, -0.55)
 * - Secondary ridge at (0.65, -0.2)
 * - Shallow forest dew pool hollow at (0.50, 0.62) dipping beneath WATER_LEVEL_Y
 */
export function groundHeightAt(x: number, z: number): number {
  const r2 = x * x + z * z;
  const rNorm = Math.min(1, Math.sqrt(r2) / VESSEL_INNER_RADIUS);

  const bank = Math.exp(-((x + 0.55) ** 2 + (z + 0.55) ** 2) * 0.55) * 0.27;
  const ridge = Math.exp(-((x - 0.65) ** 2 + (z + 0.22) ** 2) * 0.9) * 0.12;
  const poolDip = Math.exp(-((x - 0.5) ** 2 + (z - 0.62) ** 2) * 2.2) * -0.135;

  const undulation =
    Math.sin(x * 2.8 + 0.5) * Math.cos(z * 2.4 - 0.3) * 0.022 +
    Math.sin(x * 5.1 - z * 4.2) * 0.009;

  const edgeFade = Math.max(0, 1 - Math.pow(rNorm, 3.2));
  return SOIL_RIM_Y + (bank + ridge + poolDip + undulation) * edgeFade + 0.04 * (1 - rNorm);
}

export function clampToVessel(x: number, z: number, margin = 0.28): { x: number; z: number } {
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
  updateWater: (elapsed: number, rain: number) => void;
}

export function buildTerrainAssembly(textures: ProceduralTextureSet): TerrainAssembly {
  const group = new THREE.Group();
  group.name = 'TerrariumSubstrate';

  const radialSegs = 48;
  const ringSegs = 30;
  const radius = VESSEL_INNER_RADIUS * 0.98;

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cBank = new THREE.Color('#3a3022');
  const cMid = new THREE.Color('#2d2319');
  const cWetPool = new THREE.Color('#181410');
  const tmpColor = new THREE.Color();

  for (let rIdx = 0; rIdx <= ringSegs; rIdx++) {
    const t = rIdx / ringSegs;
    const rad = t * radius;
    for (let aIdx = 0; aIdx <= radialSegs; aIdx++) {
      const angle = (aIdx / radialSegs) * Math.PI * 2;
      const octFactor =
        1 / Math.cos((((angle % (Math.PI / 4)) + Math.PI / 4) % (Math.PI / 4)) - Math.PI / 8);
      const shapedRad = rad * THREE.MathUtils.lerp(1, octFactor * 0.94, Math.pow(t, 2));
      const x = Math.cos(angle) * shapedRad;
      const z = Math.sin(angle) * shapedRad;
      const y = groundHeightAt(x, z);
      positions.push(x, y, z);
      uvs.push(x / (radius * 2) + 0.5, z / (radius * 2) + 0.5);

      // Vertex color shading: wet dark basin around dew pool, warm rich humus on bank
      const wetFactor = THREE.MathUtils.clamp((WATER_LEVEL_Y + 0.03 - y) / 0.08, 0, 1);
      const highFactor = THREE.MathUtils.clamp((y - SOIL_RIM_Y) / 0.25, 0, 1);
      tmpColor.copy(cMid).lerp(cBank, highFactor).lerp(cWetPool, wetFactor);
      colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
    }
  }

  for (let rIdx = 0; rIdx < ringSegs; rIdx++) {
    for (let aIdx = 0; aIdx < radialSegs; aIdx++) {
      const a = rIdx * (radialSegs + 1) + aIdx;
      const b = a + radialSegs + 1;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const terrainGeo = new THREE.BufferGeometry();
  terrainGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  terrainGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  terrainGeo.setIndex(indices);
  terrainGeo.computeVertexNormals();

  const soilMaterial = new THREE.MeshStandardMaterial({
    map: textures.soilAlbedo,
    bumpMap: textures.soilBump,
    bumpScale: 0.028,
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.03,
  });

  const soilMesh = new THREE.Mesh(terrainGeo, soilMaterial);
  soilMesh.receiveShadow = true;
  soilMesh.castShadow = false;
  soilMesh.name = 'TerrariumSoil';
  soilMesh.layers.enable(1);
  group.add(soilMesh);

  // 2. Glistening Forest Dew Pool nestled in the hollow (0.50, 0.62)
  const waterGeo = new THREE.CircleGeometry(0.68, 36);
  waterGeo.rotateX(-Math.PI / 2);
  const waterUniforms = {
    uTime: { value: 0 },
    uRain: { value: 0.22 },
  };
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#27413c'),
    roughness: 0.05,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    envMapIntensity: 1.9,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
  });
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.uniforms.uRain = waterUniforms.uRain;
    shader.vertexShader =
      `uniform float uTime;\nuniform float uRain;\nvarying vec2 vPoolPos;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vPoolPos = position.xz;
         float rDist = length(position.xz);
         float ripple = sin(rDist * 26.0 - uTime * 3.8) * 0.0018 * (0.3 + uRain);
         transformed.y += ripple;`,
      );
    shader.fragmentShader =
      `uniform float uTime;\nuniform float uRain;\nvarying vec2 vPoolPos;\n` +
      shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         float wRing = sin(length(vPoolPos) * 32.0 - uTime * 4.0) * 0.5 + 0.5;
         roughnessFactor = clamp(roughnessFactor + wRing * 0.03 * (0.2 + uRain), 0.02, 0.25);`,
      );
  };
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(0.5, WATER_LEVEL_Y, 0.62);
  waterMesh.renderOrder = 3;
  waterMesh.receiveShadow = true;
  waterMesh.name = 'TerrariumDewPool';
  group.add(waterMesh);

  // 3. Stratified substrate side walls visible through lower glass rim
  const soilWallGeo = new THREE.CylinderGeometry(
    VESSEL_INNER_RADIUS * 0.945,
    VESSEL_INNER_RADIUS * 0.945,
    SOIL_RIM_Y - (BASIN_FLOOR_Y + 0.14),
    8,
    1,
    true,
  );
  soilWallGeo.rotateY(Math.PI / 8);
  const soilWallMat = new THREE.MeshStandardMaterial({
    map: textures.soilAlbedo,
    bumpMap: textures.soilBump,
    bumpScale: 0.02,
    roughness: 0.95,
    color: new THREE.Color('#2c2017'),
    side: THREE.DoubleSide,
  });
  const soilWall = new THREE.Mesh(soilWallGeo, soilWallMat);
  soilWall.position.y = (SOIL_RIM_Y + BASIN_FLOOR_Y + 0.14) * 0.5;
  group.add(soilWall);

  const charcoalGeo = new THREE.CylinderGeometry(
    VESSEL_INNER_RADIUS * 0.943,
    VESSEL_INNER_RADIUS * 0.943,
    0.045,
    8,
    1,
    true,
  );
  charcoalGeo.rotateY(Math.PI / 8);
  const charcoalMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#181a1c'),
    roughness: 0.88,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const charcoalBand = new THREE.Mesh(charcoalGeo, charcoalMat);
  charcoalBand.position.y = BASIN_FLOOR_Y + 0.118;
  group.add(charcoalBand);

  // 4. Instanced Drainage Pebble Rim (1 draw call)
  const pebbleGeo = new THREE.DodecahedronGeometry(0.056, 1);
  const pebbleMat = new THREE.MeshStandardMaterial({
    map: textures.stoneAlbedo,
    roughness: 0.54,
    metalness: 0.05,
  });
  const pebbleCount = 76;
  const pebbles = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const pebblePalette = ['#68655e', '#4c5150', '#837b6c', '#57534c', '#3c403e'];

  for (let i = 0; i < pebbleCount; i++) {
    const angle = (i / pebbleCount) * Math.PI * 2 + (i % 2) * 0.03;
    const octScale = 1 / Math.cos((((angle % (Math.PI / 4)) + Math.PI / 4) % (Math.PI / 4)) - Math.PI / 8);
    const r = (VESSEL_INNER_RADIUS * 0.91 - (i % 2) * 0.04) * Math.min(octScale * 0.95, 1.03);
    const py = BASIN_FLOOR_Y + 0.038 + ((i * 17) % 5) * 0.011;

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

  // 5. Instanced Forest Floor Micro-Detail (fallen leaf litter, bark chips, pool pebbles - 1 draw call!)
  const litterGeo = new THREE.IcosahedronGeometry(0.026, 0);
  const litterMat = new THREE.MeshStandardMaterial({
    roughness: 0.72,
    metalness: 0.04,
  });
  const litterCount = 96;
  const litter = new THREE.InstancedMesh(litterGeo, litterMat, litterCount);
  const litterColors = ['#543a24', '#6d4b2d', '#3e4f2f', '#726b62', '#4c514d'];

  for (let i = 0; i < litterCount; i++) {
    const t = ((i * 73) % 97) / 97;
    const ang = i * 2.39996; // Golden angle distribution
    const rad = Math.sqrt(t) * (VESSEL_INNER_RADIUS * 0.85);
    const lx = Math.cos(ang) * rad;
    const lz = Math.sin(ang) * rad;
    const ly = groundHeightAt(lx, lz);
    const isPoolRim = Math.hypot(lx - 0.5, lz - 0.62) < 0.72;

    dummy.position.set(lx, ly + 0.008, lz);
    dummy.rotation.set(i * 0.5, ang, i * 0.9);
    dummy.scale.set(
      isPoolRim ? 1.4 : 1.1 + (i % 3) * 0.35,
      isPoolRim ? 0.55 : 0.22,
      isPoolRim ? 1.2 : 0.75 + (i % 2) * 0.35,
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

  return {
    group,
    soilCollider: soilMesh,
    soilMaterial,
    updateWater: (elapsed: number, rain: number) => {
      waterUniforms.uTime.value = elapsed;
      waterUniforms.uRain.value = rain;
    },
  };
}
