import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  buildOuterSanctuary,
  GAZEBO_CENTER_X,
  GAZEBO_CENTER_Z,
  gazeboSpurCenterZ,
  groundOuterY,
  PLAZA_CENTER_X,
  PLAZA_CENTER_Z,
  streamCenterX,
  TARN_CENTER_X,
  TARN_CENTER_Z,
  TARN_RADIUS,
  tarnSpurCenterZ,
  walkwayCenterX,
} from './outerSanctuary';
import { buildOuterWoodlandTrees } from './outerTrees';
import { BASIN_FLOOR_Y, VESSEL_OUTER_RADIUS } from './terrain';
import type { ProceduralTextureSet } from './textures';
import { buildHogwartsAssets } from './hogwartsAssets';
import { buildSanctuaryWildlife } from './wildlife';
import { buildWorldLandmarks } from './worldLandmarks';
import { buildYuleDecor } from './yuleDecor';

export interface VesselAssembly {
  root: THREE.Group;
  glassDomeGroup: THREE.Group;
  glassMaterial: THREE.MeshPhysicalMaterial;
  setGlassCondensation: (mist: number, rain: number) => void;
  setGlassSheen: (sheen: number) => void;
  setInsideView: (inside: boolean) => void;
  setPixelRatio: (pixelRatio: number) => void;
  setAuroraVisible: (visible: boolean) => void;
  setWildlifeVisible: (visible: boolean) => void;
  updateConservatory: (elapsed: number, dt: number, windPhase: number, windSway: number, nightFactor: number) => void;
  dispose: () => void;
}

function normalizeForMerge(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (g !== geo) geo.dispose();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  }
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
      g.deleteAttribute(attr);
    }
  }
  return g;
}

function safeMerge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  if (geos.length === 1) return geos[0];
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return merged;
}

function attachPropShadow(
  parent: THREE.Group,
  textures: ProceduralTextureSet,
  x: number,
  z: number,
  radius: number,
  opacity = 0.45,
) {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, 0.005, z);
  m.renderOrder = 1;
  parent.add(m);
}

export function buildWardianVessel(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): VesselAssembly {
  const root = new THREE.Group();
  root.name = 'WardianWorld';

  // 1. Grand Oiled Walnut & Aged Oak Herbology Workbench + Flagstone Floor
  const benchW = 28.0;
  const benchD = 20.6;
  const benchH = 0.42;

  const walnutMat = new THREE.MeshStandardMaterial({
    map: textures.tableAlbedo,
    roughnessMap: textures.tableRoughness,
    normalMap: textures.tableNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });

  const benchGeo = new THREE.BoxGeometry(benchW, benchH, benchD);
  const bench = new THREE.Mesh(benchGeo, walnutMat);
  bench.position.set(0, -benchH * 0.5, 0);
  bench.receiveShadow = true;
  bench.castShadow = true;
  bench.name = 'WalnutWorkbench';
  root.add(bench);

  const ironMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1c201f'),
    roughnessMap: textures.metalRoughness,
    normalMap: textures.metalNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 1.0,
    metalness: 0.62,
    envMapIntensity: 0.58,
  });

  const darkTrimWoodMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#271c13'),
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });

  // Recessed chamfered oak edge molding & heavy iron corner braces on workbench
  const trimGeos: THREE.BufferGeometry[] = [];
  const frontBackRail = new THREE.BoxGeometry(benchW + 0.24, 0.14, 0.18);
  [benchD * 0.5 + 0.03, -benchD * 0.5 - 0.03].forEach((zPos) => {
    const rail = frontBackRail.clone();
    rail.translate(0, -0.085, zPos);
    trimGeos.push(normalizeForMerge(rail));
  });
  frontBackRail.dispose();
  const sideRail = new THREE.BoxGeometry(0.18, 0.14, benchD + 0.24);
  [benchW * 0.5 + 0.03, -benchW * 0.5 - 0.03].forEach((xPos) => {
    const rail = sideRail.clone();
    rail.translate(xPos, -0.085, 0);
    trimGeos.push(normalizeForMerge(rail));
  });
  sideRail.dispose();
  const mergedBenchTrim = safeMerge(trimGeos);
  if (mergedBenchTrim) {
    const trimMesh = new THREE.Mesh(mergedBenchTrim, darkTrimWoodMat);
    trimMesh.receiveShadow = true;
    root.add(trimMesh);
  }

  const benchFrameGeos: THREE.BufferGeometry[] = [];
  const apron = new THREE.BoxGeometry(benchW - 0.8, 0.36, benchD - 0.8);
  apron.translate(0, -benchH - 0.18, 0);
  benchFrameGeos.push(normalizeForMerge(apron));

  // Corner iron brackets, stretchers & sturdy legs reaching FLOOR_Y = -3.6
  const legOffsets = [
    [-benchW * 0.44, -benchD * 0.42],
    [benchW * 0.44, -benchD * 0.42],
    [-benchW * 0.44, benchD * 0.42],
    [benchW * 0.44, benchD * 0.42],
  ];
  legOffsets.forEach(([lx, lz]) => {
    const leg = new THREE.BoxGeometry(0.42, 3.12, 0.42);
    leg.translate(lx, -benchH - 1.56, lz);
    benchFrameGeos.push(normalizeForMerge(leg));

    const footPad = new THREE.BoxGeometry(0.62, 0.14, 0.62);
    footPad.translate(lx, -3.53, lz);
    benchFrameGeos.push(normalizeForMerge(footPad));
  });
  // Lower H-stretcher tie beams
  const longStretcher = new THREE.BoxGeometry(benchW * 0.88, 0.18, 0.18);
  longStretcher.translate(0, -2.65, 0);
  benchFrameGeos.push(normalizeForMerge(longStretcher));
  [-benchW * 0.44, benchW * 0.44].forEach((lx) => {
    const sideStretcher = new THREE.BoxGeometry(0.18, 0.18, benchD * 0.84);
    sideStretcher.translate(lx, -2.65, 0);
    benchFrameGeos.push(normalizeForMerge(sideStretcher));
  });
  const mergedBenchFrame = safeMerge(benchFrameGeos);
  if (mergedBenchFrame) root.add(new THREE.Mesh(mergedBenchFrame, ironMat));

  // Greenhouse Flagstone Floor + Architectural Slate & Brass Compass Pavement + Outer Snow Terrain
  const snowUniforms = {
    uTime: { value: 0 },
    uNight: { value: 0.35 },
  };

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.conservatoryFloorAlbedo,
    normalMap: textures.conservatoryFloorNormal,
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughnessMap: textures.conservatoryFloorRoughness,
    color: new THREE.Color('#9ea498'),
    roughness: 0.96,
    metalness: 0.05,
    envMapIntensity: 0.48,
  });
  floorMat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      `varying vec3 vFloorLocalPos;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n vFloorLocalPos = position;`,
      );
    shader.fragmentShader =
      `varying vec3 vFloorLocalPos;\n` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float fRad = length(vFloorLocalPos.xz);
         float edgeAo = smoothstep(23.1, 19.6, fRad);
         float benchBounce = exp(-fRad * fRad * 0.008) * 0.14;
         diffuseColor.rgb *= (0.78 + 0.22 * edgeAo);
         diffuseColor.rgb += vec3(0.08, 0.055, 0.03) * benchBounce;`,
      );
  };
  const studioFloorGeo = new THREE.CircleGeometry(23.2, 64);
  studioFloorGeo.rotateX(-Math.PI / 2);
  const studioFloor = new THREE.Mesh(studioFloorGeo, floorMat);
  studioFloor.position.y = -3.6;
  studioFloor.receiveShadow = true;
  root.add(studioFloor);

  // Sculpted Honed Slate Floor Borders, North Hearth Threshold Apron & Brass Compass Medallion around Terrarium Bench
  const floorSlateMat = new THREE.MeshStandardMaterial({
    map: textures.conservatoryFloorAlbedo,
    normalMap: textures.conservatoryFloorNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: textures.conservatoryFloorRoughness,
    color: new THREE.Color('#646d66'),
    roughness: 0.78,
    metalness: 0.08,
    envMapIntensity: 0.56,
  });
  const floorSlateGeos: THREE.BufferGeometry[] = [];
  const floorBrassGeos: THREE.BufferGeometry[] = [];

  const innerCurbRing = new THREE.RingGeometry(8.8, 9.25, 32);
  innerCurbRing.rotateX(-Math.PI / 2);
  innerCurbRing.translate(0, -3.588, 0);
  floorSlateGeos.push(normalizeForMerge(innerCurbRing));

  const outerMedallionSlab = new THREE.RingGeometry(12.2, 12.85, 32);
  outerMedallionSlab.rotateX(-Math.PI / 2);
  outerMedallionSlab.translate(0, -3.588, 0);
  floorSlateGeos.push(normalizeForMerge(outerMedallionSlab));

  const wallSkirtApron = new THREE.RingGeometry(20.2, 22.85, 32);
  wallSkirtApron.rotateX(-Math.PI / 2);
  wallSkirtApron.rotateY(Math.PI / 12);
  wallSkirtApron.translate(0, -3.592, 0);
  floorSlateGeos.push(normalizeForMerge(wallSkirtApron));

  // Staggered beveled limestone/slate threshold apron leading to the North Oak Double Doors
  const apronSlabShape = (w: number, d: number) => {
    const s = new THREE.Shape();
    const hw = w * 0.5;
    const hd = d * 0.5;
    s.moveTo(-hw, -hd);
    s.lineTo(hw, -hd);
    s.lineTo(hw, hd);
    s.lineTo(-hw, hd);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    g.rotateX(-Math.PI / 2);
    return g;
  };
  for (let row = 0; row < 4; row++) {
    const rowZ = -13.8 - row * 2.15;
    const cols = row % 2 === 0 ? [-2.05, 0.0, 2.05] : [-2.8, -0.95, 0.95, 2.8];
    const slabW = row % 2 === 0 ? 1.88 : 1.68;
    cols.forEach((sx) => {
      const slab = apronSlabShape(slabW, 1.92);
      slab.translate(sx, -3.605, rowZ);
      floorSlateGeos.push(normalizeForMerge(slab));
    });
  }

  // Concentric aged-brass compass rings, 12 radial alignment rays & bay diamond rosettes
  [9.02, 12.52].forEach((rVal) => {
    const ring = new THREE.RingGeometry(rVal - 0.14, rVal + 0.14, 64);
    ring.rotateX(-Math.PI / 2);
    ring.translate(0, -3.58, 0);
    floorBrassGeos.push(normalizeForMerge(ring));
  });
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2 + Math.PI / 12;
    const ray = new THREE.BoxGeometry(0.1, 0.022, 10.6);
    ray.rotateY(-ang + Math.PI / 2);
    ray.translate(Math.cos(ang) * 14.4, -3.584, Math.sin(ang) * 14.4);
    floorBrassGeos.push(normalizeForMerge(ray));

    const midAng = ang + Math.PI / 12;
    const diamond = new THREE.BoxGeometry(0.44, 0.026, 0.44);
    diamond.rotateY(-midAng + Math.PI / 4);
    diamond.translate(Math.cos(midAng) * 10.8, -3.582, Math.sin(midAng) * 10.8);
    floorBrassGeos.push(normalizeForMerge(diamond));

    const curbBlock = apronSlabShape(2.75, 1.05);
    curbBlock.rotateY(-midAng + Math.PI / 2);
    curbBlock.translate(Math.cos(midAng) * 21.1, -3.592, Math.sin(midAng) * 21.1);
    floorSlateGeos.push(normalizeForMerge(curbBlock));
  }

  const mergedFloorSlate = safeMerge(floorSlateGeos);
  if (mergedFloorSlate) {
    const fsm = new THREE.Mesh(mergedFloorSlate, floorSlateMat);
    fsm.receiveShadow = true;
    root.add(fsm);
  }
  const floorRingMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#8e7242'),
    normalMap: textures.metalNormal,
    normalScale: new THREE.Vector2(0.3, 0.3),
    roughnessMap: textures.metalRoughness,
    roughness: 0.44,
    metalness: 0.84,
    envMapIntensity: 0.95,
  });
  const mergedFloorBrass = safeMerge(floorBrassGeos);
  if (mergedFloorBrass) {
    const fbm = new THREE.Mesh(mergedFloorBrass, floorRingMat);
    fbm.receiveShadow = true;
    root.add(fbm);
  }

  // High-Resolution Non-Linear Concentric Winter Terrain & Multi-Biome Ground Shader (extends to r = 285)
  const ogSegsA = 160;
  const ogSegsR = 76;
  const ogPositions: number[] = [];
  const ogUvs: number[] = [];
  const ogColors: number[] = [];
  const ogSnowMask: number[] = [];
  const ogPathMask: number[] = [];
  const ogIndices: number[] = [];

  const _ogColLoam = new THREE.Color('#232e22');
  const _ogColMoss = new THREE.Color('#2f412b');
  const _ogColHeather = new THREE.Color('#3b3932');
  const _ogColSnow = new THREE.Color('#cfdce8');
  const _ogColPath = new THREE.Color('#4d534f');
  const _ogTmp = new THREE.Color();

  for (let rIdx = 0; rIdx <= ogSegsR; rIdx++) {
    const t = rIdx / ogSegsR;
    // Dense near conservatory, walkways & woodlands; broadens cleanly out to foothills (r = 285)
    const rad = 22.4 + Math.pow(t, 1.92) * 262.6;
    for (let aIdx = 0; aIdx <= ogSegsA; aIdx++) {
      const ang = (aIdx / ogSegsA) * Math.PI * 2;
      const ox = Math.cos(ang) * rad;
      const oz = Math.sin(ang) * rad;
      const dist = Math.hypot(ox, oz);

      // Synced path, plaza, gazebo, stream & tarn clearings matching outerSanctuary.ts exactly
      const walkX = walkwayCenterX(oz);
      const isWalk =
        oz < -22.2 && oz > -126.0
          ? THREE.MathUtils.smoothstep(oz, -126.0, -120.0) *
            THREE.MathUtils.smoothstep(oz, -22.2, -24.5) *
            (1 - THREE.MathUtils.smoothstep(Math.abs(ox - walkX), 2.1, 4.6))
          : 0;
      const dPlaza = Math.hypot(ox - PLAZA_CENTER_X, oz - PLAZA_CENTER_Z);
      const isPlaza = 1 - THREE.MathUtils.smoothstep(dPlaza, 6.8, 10.2);

      const gZ = gazeboSpurCenterZ(ox);
      const isWestSpur =
        ox < -4.5 && ox > -24.5
          ? THREE.MathUtils.smoothstep(ox, -24.5, -21.5) *
            THREE.MathUtils.smoothstep(ox, -4.5, -6.5) *
            (1 - THREE.MathUtils.smoothstep(Math.abs(oz - gZ), 1.4, 3.4))
          : 0;
      const isGazebo = 1 - THREE.MathUtils.smoothstep(Math.hypot(ox - GAZEBO_CENTER_X, oz - GAZEBO_CENTER_Z), 4.8, 8.2);

      const sZ = tarnSpurCenterZ(ox);
      const isEastSpur =
        ox > 4.5 && ox < 32.5
          ? THREE.MathUtils.smoothstep(ox, 4.5, 6.8) *
            THREE.MathUtils.smoothstep(ox, 32.5, 29.8) *
            (1 - THREE.MathUtils.smoothstep(Math.abs(oz - sZ), 1.4, 3.5))
          : 0;

      const isStream =
        oz < -26.0 && oz > -67.5
          ? THREE.MathUtils.smoothstep(oz, -67.5, -64.5) *
            THREE.MathUtils.smoothstep(oz, -26.0, -29.0) *
            Math.exp(-((ox - streamCenterX(oz)) ** 2) / 6.5)
          : 0;
      const isOverlook = 1 - THREE.MathUtils.smoothstep(Math.hypot(ox - walkwayCenterX(-122.0), oz + 122.0), 5.2, 8.8);
      const isSleigh = Math.exp(-((ox + 6.8) ** 2 + (oz + 29.0) ** 2) / 6.5);
      const tarnRim = Math.exp(-((ox - TARN_CENTER_X) ** 2 + (oz - TARN_CENTER_Z) ** 2) / ((TARN_RADIUS + 2.4) ** 2));

      const pavedMask = THREE.MathUtils.clamp(
        Math.max(isWalk, isPlaza, isWestSpur, isGazebo, isEastSpur, isOverlook),
        0,
        1,
      );
      const clearMask = THREE.MathUtils.clamp(Math.max(pavedMask, isStream, isSleigh, tarnRim), 0, 1);

      // Rolling micro-undulations & snowdrift relief outside cleared paths
      const driftRelief =
        (Math.sin(ox * 0.21 + 0.6) * Math.cos(oz * 0.19 - 0.5) * 0.18 +
          Math.sin((ox - oz) * 0.11) * 0.14 +
          Math.cos(ox * 0.055 - oz * 0.062) * 0.32 * THREE.MathUtils.smoothstep(dist, 55.0, 145.0)) *
        (1 - clearMask * 0.94) *
        THREE.MathUtils.smoothstep(dist, 23.0, 29.0);
      const oy = groundOuterY(ox, oz) + driftRelief;

      ogPositions.push(ox, oy, oz);
      ogUvs.push(ox * 0.075, oz * 0.075);

      const patchNoise =
        Math.sin(ox * 0.19 + 1.1) * Math.cos(oz * 0.17 - 0.7) * 0.45 +
        Math.sin((ox + oz) * 0.095) * 0.35 +
        Math.cos((ox - oz) * 0.045) * 0.2;
      const elevationSnowBoost = THREE.MathUtils.smoothstep(oy, 2.0, 14.0) * 0.28;
      const baseSnow = THREE.MathUtils.clamp(
        (patchNoise * 0.34 + 0.58 + elevationSnowBoost) * THREE.MathUtils.smoothstep(dist, 22.8, 31.0),
        0.16,
        0.96,
      );
      const snowAmount = baseSnow * (1 - clearMask * 0.84);
      ogSnowMask.push(snowAmount);
      ogPathMask.push(pavedMask);

      const biomeMix = 0.5 + 0.5 * Math.sin(ox * 0.09 + oz * 0.07);
      _ogTmp
        .copy(_ogColLoam)
        .lerp(_ogColMoss, 0.45 + 0.35 * Math.sin(ox * 0.16 - oz * 0.12))
        .lerp(_ogColHeather, biomeMix * 0.34)
        .lerp(_ogColSnow, snowAmount * 0.88);
      if (pavedMask > 0.01) {
        _ogTmp.lerp(_ogColPath, pavedMask * 0.68);
      }
      ogColors.push(_ogTmp.r, _ogTmp.g, _ogTmp.b);
    }
  }
  const ogStride = ogSegsA + 1;
  for (let rIdx = 0; rIdx < ogSegsR; rIdx++) {
    for (let aIdx = 0; aIdx < ogSegsA; aIdx++) {
      const a = rIdx * ogStride + aIdx;
      const b = a + ogStride;
      const c = b + 1;
      const d = a + 1;
      // Counter-clockwise when viewed from +Y so terrain normals point UP (+Y) and never backface-cull!
      ogIndices.push(a, d, b);
      ogIndices.push(b, d, c);
    }
  }
  const outerGroundGeo = new THREE.BufferGeometry();
  outerGroundGeo.setAttribute('position', new THREE.Float32BufferAttribute(ogPositions, 3));
  outerGroundGeo.setAttribute('uv', new THREE.Float32BufferAttribute(ogUvs, 2));
  outerGroundGeo.setAttribute('color', new THREE.Float32BufferAttribute(ogColors, 3));
  outerGroundGeo.setAttribute('aSnowAmount', new THREE.Float32BufferAttribute(ogSnowMask, 1));
  outerGroundGeo.setAttribute('aPathMask', new THREE.Float32BufferAttribute(ogPathMask, 1));
  outerGroundGeo.setIndex(ogIndices);
  outerGroundGeo.computeVertexNormals();

  const outerGroundMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    normalMap: textures.soilNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.34,
  });
  outerGroundMat.customProgramCacheKey = () => 'outer_winter_terrain_v2';
  outerGroundMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = snowUniforms.uTime;
    shader.uniforms.uNight = snowUniforms.uNight;
    shader.vertexShader =
      `attribute float aSnowAmount;\nattribute float aPathMask;\nvarying vec3 vOgWorldPos;\nvarying vec3 vOgWorldNorm;\nvarying float vSnowMask;\nvarying float vPathMask;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vOgWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
         vOgWorldNorm = normalize(mat3(modelMatrix) * objectNormal);
         vSnowMask = aSnowAmount;
         vPathMask = aPathMask;`,
      );
    shader.fragmentShader =
      `uniform float uTime;\nuniform float uNight;\nvarying vec3 vOgWorldPos;\nvarying vec3 vOgWorldNorm;\nvarying float vSnowMask;\nvarying float vPathMask;\n
       float ogHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
       float ogNoise(vec2 p) {
         vec2 i = floor(p);
         vec2 f = fract(p);
         vec2 u = f * f * (3.0 - 2.0 * f);
         return mix(
           mix(ogHash(i), ogHash(i + vec2(1.0, 0.0)), u.x),
           mix(ogHash(i + vec2(0.0, 1.0)), ogHash(i + vec2(1.0, 1.0)), u.x),
           u.y
         );
       }\n` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           float ogDist = length(vOgWorldPos.xz);
           float macroField = ogNoise(vOgWorldPos.xz * 0.045);
           float sastrugi = ogNoise(vOgWorldPos.xz * vec2(0.55, 0.24) + vec2(0.42 * sin(vOgWorldPos.z * 0.14), 0.0));
           float powderGrain = ogNoise(vOgWorldPos.xz * 3.8);
           float fineFrost = ogNoise(vOgWorldPos.xz * 14.0);
           float slopeSteep = 1.0 - clamp(vOgWorldNorm.y, 0.0, 1.0);

           // Exposed slate/granite scree on steeper hillside slopes
           float rockExposure = smoothstep(0.09, 0.26, slopeSteep + (macroField - 0.5) * 0.08);
           vec3 screeCol = mix(vec3(0.22, 0.25, 0.27), vec3(0.38, 0.41, 0.43), powderGrain);

           // Multi-tone forest floor & frosted moss/heather underlayer
           vec3 forestLoam = mix(diffuseColor.rgb * 0.82, diffuseColor.rgb * 1.24, powderGrain);
           vec3 gravelShoulder = mix(vec3(0.28, 0.30, 0.29), vec3(0.45, 0.48, 0.46), fineFrost);
           vec3 bareFloor = mix(forestLoam, gravelShoulder, smoothstep(0.15, 0.8, vPathMask) * 0.72);
           bareFloor = mix(bareFloor, screeCol, rockExposure * 0.78);

           // Wind-sculpted sastrugi snow blanket with blue shadow hollows & warm hearth bounce
           float snowCov = smoothstep(0.18, 0.64, vSnowMask - rockExposure * 0.45 + (sastrugi - 0.5) * 0.28 + (powderGrain - 0.5) * 0.1);
           vec3 snowHollow = mix(vec3(0.48, 0.59, 0.72), vec3(0.28, 0.37, 0.52), uNight * 0.65);
           vec3 snowCrest = mix(vec3(0.88, 0.93, 0.98), vec3(0.68, 0.78, 0.90), uNight * 0.48);
           vec3 snowCol = mix(snowHollow, snowCrest, clamp(sastrugi * 0.58 + powderGrain * 0.24 + 0.2, 0.0, 1.0));
           float hearthBounce = exp(-max(0.0, ogDist - 22.8) * 0.14);
           snowCol += vec3(0.14, 0.09, 0.04) * hearthBounce * (0.45 + uNight * 0.55);

           // Frosted hoarfrost fringe where snow meets bare forest loam
           bareFloor = mix(bareFloor, vec3(0.56, 0.66, 0.75), smoothstep(0.12, 0.36, snowCov) * 0.42 * fineFrost);
           vec3 finalGround = mix(bareFloor, snowCol, snowCov);

           // Subtle eerie distant foothill darkening toward the mountain base at night
           float farShadow = smoothstep(135.0, 265.0, ogDist);
           finalGround = mix(finalGround, mix(vec3(0.16, 0.22, 0.28), vec3(0.06, 0.09, 0.15), uNight), farShadow * 0.45);
           diffuseColor.rgb = finalGround;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           float ogR = ogNoise(vOgWorldPos.xz * 2.8);
           float ogSnowR = smoothstep(0.2, 0.68, vSnowMask);
           roughnessFactor = mix(0.93, clamp(0.48 + ogR * 0.26, 0.42, 0.80), ogSnowR);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           float spCell = ogHash(floor(vOgWorldPos.xz * 22.0));
           vec3 vDir = normalize(vViewPosition);
           float spGlint = pow(max(0.0, sin(spCell * 62.83 + dot(vDir.xz, vec2(9.5, 11.5)) + uTime * 0.35)), 18.0);
           float ogScov = smoothstep(0.24, 0.72, vSnowMask);
           float spCrystal = step(0.915, spCell) * spGlint * ogScov;
           totalEmissiveRadiance += vec3(0.76, 0.88, 1.0) * spCrystal * 0.82;
           // Gentle moonlit sky bounce on snow & frost so outer ground is never pitch black at night
           totalEmissiveRadiance += vec3(0.042, 0.062, 0.094) * (0.28 + ogScov * 0.72) * (0.65 + uNight * 0.45);`,
        );
  };
  const outerGroundMesh = new THREE.Mesh(outerGroundGeo, outerGroundMat);
  outerGroundMesh.receiveShadow = true;
  root.add(outerGroundMesh);

  attachPropShadow(root, textures, 0, 0, VESSEL_OUTER_RADIUS + 2.0, 0.62);

  // 2. Grand Octagonal Pedestal Plinth + Aged Antique Brass & Bronze Wardian Frame (5x Expanded)
  const plinthMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1d211f'),
    roughness: 0.78,
    metalness: 0.1,
    envMapIntensity: 0.4,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#8c7142'),
    roughnessMap: textures.metalRoughness,
    normalMap: textures.metalNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.9,
    metalness: 0.88,
    envMapIntensity: 1.65,
  });
  const darkBronzeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#27221c'),
    roughnessMap: textures.metalRoughness,
    normalMap: textures.metalNormal,
    normalScale: new THREE.Vector2(0.3, 0.3),
    roughness: 0.98,
    metalness: 0.82,
    envMapIntensity: 1.28,
  });

  const plinthGeo = new THREE.CylinderGeometry(VESSEL_OUTER_RADIUS + 0.18, VESSEL_OUTER_RADIUS + 0.34, 0.32, 8);
  plinthGeo.rotateY(Math.PI / 8);
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.y = 0.16;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  root.add(plinth);

  const collarGeo = new THREE.CylinderGeometry(VESSEL_OUTER_RADIUS + 0.04, VESSEL_OUTER_RADIUS + 0.11, 0.09, 8);
  collarGeo.rotateY(Math.PI / 8);
  const collar = new THREE.Mesh(collarGeo, brassMat);
  collar.position.y = 0.35;
  collar.castShadow = true;
  collar.receiveShadow = true;
  root.add(collar);

  const basinFloorGeo = new THREE.CylinderGeometry(VESSEL_OUTER_RADIUS - 0.05, VESSEL_OUTER_RADIUS - 0.05, 0.04, 8);
  basinFloorGeo.rotateY(Math.PI / 8);
  const basinFloor = new THREE.Mesh(basinFloorGeo, darkBronzeMat);
  basinFloor.position.y = BASIN_FLOOR_Y + 0.015;
  basinFloor.receiveShadow = true;
  root.add(basinFloor);

  // 3. Crystal-Clear Optical Architectural Glass (Camera-Aware Inside/Outside Fresnel)
  const glassUniforms = {
    uMoisture: { value: 0.3 },
    uInsideFade: { value: 0.0 },
    uSheen: { value: 1.0 },
  };
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e2f2eb'),
    metalness: 0.04,
    roughness: 0.028,
    transparent: true,
    opacity: isSoftwareGl ? 0.14 : 0.085,
    ior: 1.52,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.022,
    specularIntensity: 1.0,
    specularColor: new THREE.Color('#ffffff'),
    envMapIntensity: 2.75,
    normalMap: textures.glassCondensationNormal,
    normalScale: new THREE.Vector2(0.075, 0.075),
    roughnessMap: textures.glassCondensationRoughness,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  glassMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uMoisture = glassUniforms.uMoisture;
    shader.uniforms.uInsideFade = glassUniforms.uInsideFade;
    shader.uniforms.uSheen = glassUniforms.uSheen;
    shader.vertexShader =
      `varying vec3 vGlassNormal;\nvarying vec3 vGlassViewPos;\nvarying float vGlassWorldY;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vGlassNormal = normalize(normalMatrix * normal);
         vGlassViewPos = (modelViewMatrix * vec4(transformed, 1.0)).xyz;
         vGlassWorldY = (modelMatrix * vec4(transformed, 1.0)).y;`,
      );
    shader.fragmentShader =
      `uniform float uMoisture;\nuniform float uInsideFade;\nuniform float uSheen;\nvarying vec3 vGlassNormal;\nvarying vec3 vGlassViewPos;\nvarying float vGlassWorldY;\n` +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `vec3 gViewDir = normalize(-vGlassViewPos);
         float gFresnel = pow(1.0 - abs(dot(normalize(vGlassNormal), gViewDir)), 3.0);
         float sillDew = smoothstep(2.2, 0.42, vGlassWorldY) * uMoisture;
         vec3 sodaLimeRim = vec3(0.55, 0.82, 0.70);
         vec3 dewFrostTint = vec3(0.78, 0.88, 0.84);
         gl_FragColor.rgb = mix(gl_FragColor.rgb, sodaLimeRim, gFresnel * 0.44 * uSheen);
         gl_FragColor.rgb = mix(gl_FragColor.rgb, dewFrostTint, sillDew * 0.34);
         float baseAlpha = clamp(gl_FragColor.a + gFresnel * 0.34 * uSheen + uMoisture * 0.055 + sillDew * 0.14, 0.04, 0.58);
         gl_FragColor.a = mix(baseAlpha, baseAlpha * 0.4, uInsideFade);
         #include <dithering_fragment>`,
      );
  };

  // 4. Grand Wardian Enclosure, Gothic Arch Tracery & Spire Finial (2x Scale)
  const wallBottom = 0.39;
  const wallTop = 4.45;
  const wallHeight = wallTop - wallBottom;
  const sideCount = 8;
  const wallRadius = VESSEL_OUTER_RADIUS;
  const roofTopRadius = 1.25;
  const roofTopY = 8.35;

  const glassDomeGroup = new THREE.Group();
  glassDomeGroup.name = 'WardianGlassCanopy';
  root.add(glassDomeGroup);

  const lowerWallGeo = new THREE.CylinderGeometry(wallRadius, wallRadius, wallHeight, sideCount, 1, true);
  lowerWallGeo.rotateY(Math.PI / 8);
  lowerWallGeo.translate(0, wallBottom + wallHeight * 0.5, 0);

  const roofHeight = roofTopY - wallTop;
  const roofGlassGeo = new THREE.CylinderGeometry(roofTopRadius, wallRadius, roofHeight, sideCount, 1, true);
  roofGlassGeo.rotateY(Math.PI / 8);
  roofGlassGeo.translate(0, wallTop + roofHeight * 0.5, 0);

  const capGlassGeo = new THREE.CylinderGeometry(roofTopRadius * 0.96, roofTopRadius * 0.96, 0.032, sideCount);
  capGlassGeo.rotateY(Math.PI / 8);
  capGlassGeo.translate(0, roofTopY + 0.016, 0);

  const mergedGlass = safeMerge([
    normalizeForMerge(lowerWallGeo),
    normalizeForMerge(roofGlassGeo),
    normalizeForMerge(capGlassGeo),
  ]);
  if (mergedGlass) {
    const glassMesh = new THREE.Mesh(mergedGlass, glassMaterial);
    glassMesh.renderOrder = 10;
    glassDomeGroup.add(glassMesh);
  }

  const bronzeGeos: THREE.BufferGeometry[] = [];
  const brassGeos: THREE.BufferGeometry[] = [];
  const cornerVerts: THREE.Vector3[] = [];
  const topCornerVerts: THREE.Vector3[] = [];
  const midSlopeVerts: THREE.Vector3[] = [];

  for (let i = 0; i < sideCount; i++) {
    const angle = (i / sideCount) * Math.PI * 2 + Math.PI / 8;
    const vx = Math.cos(angle) * wallRadius;
    const vz = Math.sin(angle) * wallRadius;
    const tx = Math.cos(angle) * roofTopRadius;
    const tz = Math.sin(angle) * roofTopRadius;
    const eavePt = new THREE.Vector3(vx, wallTop, vz);
    const crownPt = new THREE.Vector3(tx, roofTopY, tz);
    cornerVerts.push(eavePt);
    topCornerVerts.push(crownPt);
    midSlopeVerts.push(new THREE.Vector3().lerpVectors(eavePt, crownPt, 0.48));

    // Flush corner post seated directly into brass collar (y = 0.36..wallTop)
    const postH = wallTop - (wallBottom - 0.03);
    const postGeo = new THREE.CylinderGeometry(0.045, 0.048, postH, 8);
    postGeo.translate(vx, wallBottom - 0.03 + postH * 0.5, vz);
    bronzeGeos.push(normalizeForMerge(postGeo));

    // Brass eaves collar & tiny Victorian ball finial on every corner joint
    const eaveCollar = new THREE.CylinderGeometry(0.068, 0.068, 0.09, 8);
    eaveCollar.translate(vx, wallTop, vz);
    brassGeos.push(normalizeForMerge(eaveCollar));

    const eaveBall = new THREE.SphereGeometry(0.062, 8, 6);
    eaveBall.translate(vx, wallTop + 0.08, vz);
    brassGeos.push(normalizeForMerge(eaveBall));

    const ribCurve = new THREE.LineCurve3(eavePt, crownPt);
    bronzeGeos.push(normalizeForMerge(new THREE.TubeGeometry(ribCurve, 1, 0.042, 6, false)));

    const crownKnob = new THREE.SphereGeometry(0.054, 8, 6);
    crownKnob.translate(tx, roofTopY + 0.052, tz);
    brassGeos.push(normalizeForMerge(crownKnob));
  }

  for (let i = 0; i < sideCount; i++) {
    const a = cornerVerts[i];
    const b = cornerVerts[(i + 1) % sideCount];
    brassGeos.push(normalizeForMerge(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, 0.044, 6, false)));

    // Gothic pointed-arch botanical tracery across upper face of each vertical glass panel
    const midXZ = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(a.x, wallTop - 0.82, a.z),
      new THREE.Vector3(THREE.MathUtils.lerp(a.x, midXZ.x, 0.45), wallTop - 0.2, THREE.MathUtils.lerp(a.z, midXZ.z, 0.45)),
      new THREE.Vector3(midXZ.x, wallTop - 0.05, midXZ.z),
      new THREE.Vector3(THREE.MathUtils.lerp(b.x, midXZ.x, 0.45), wallTop - 0.2, THREE.MathUtils.lerp(b.z, midXZ.z, 0.45)),
      new THREE.Vector3(b.x, wallTop - 0.82, b.z),
    ]);
    bronzeGeos.push(normalizeForMerge(new THREE.TubeGeometry(archCurve, 10, 0.018, 5, false)));

    // Mid-slope roof purlin collar bar & central slanted pane glazing muntin (100% flush with trapezoidal pane)
    const ma = midSlopeVerts[i];
    const mb = midSlopeVerts[(i + 1) % sideCount];
    bronzeGeos.push(normalizeForMerge(new THREE.TubeGeometry(new THREE.LineCurve3(ma, mb), 1, 0.022, 5, false)));

    const ta = topCornerVerts[i];
    const tb = topCornerVerts[(i + 1) % sideCount];
    const roofTopMid = new THREE.Vector3().addVectors(ta, tb).multiplyScalar(0.5);
    bronzeGeos.push(normalizeForMerge(new THREE.TubeGeometry(new THREE.LineCurve3(midXZ, roofTopMid), 1, 0.018, 5, false)));

    brassGeos.push(normalizeForMerge(new THREE.TubeGeometry(new THREE.LineCurve3(ta, tb), 1, 0.04, 6, false)));
  }

  const finialPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.3, 0.0),
    new THREE.Vector2(0.24, 0.085),
    new THREE.Vector2(0.095, 0.18),
    new THREE.Vector2(0.15, 0.31),
    new THREE.Vector2(0.06, 0.48),
    new THREE.Vector2(0.0, 0.65),
  ];
  const finialGeo = new THREE.LatheGeometry(finialPts, 16);
  finialGeo.translate(0, roofTopY + 0.032, 0);
  brassGeos.push(normalizeForMerge(finialGeo));

  const mergedBronze = safeMerge(bronzeGeos);
  if (mergedBronze) {
    const bronzeMesh = new THREE.Mesh(mergedBronze, darkBronzeMat);
    bronzeMesh.castShadow = true;
    glassDomeGroup.add(bronzeMesh);
  }

  const mergedBrass = safeMerge(brassGeos);
  if (mergedBrass) {
    const brassMesh = new THREE.Mesh(mergedBrass, brassMat);
    brassMesh.castShadow = true;
    glassDomeGroup.add(brassMesh);
  }

  // 5. Mystical Victorian / Hogwarts Botanical Conservatory (Precision-Aligned Bars & Bays)
  const stoneWallMat = new THREE.MeshStandardMaterial({
    map: textures.conservatoryStoneAlbedo,
    normalMap: textures.conservatoryStoneNormal,
    normalScale: new THREE.Vector2(1.35, 1.35),
    color: new THREE.Color('#83887d'),
    roughness: 0.89,
    metalness: 0.04,
    envMapIntensity: 0.32,
  });

  const stoneGeos: THREE.BufferGeometry[] = [];
  const ghRadius = 22.8;
  const ghSides = 12;
  const ghHalfBay = Math.PI / ghSides; // Rotate by half a bay so bay 8 sits centered cleanly at z = -R for the North Doors
  const ghApothem = ghRadius * Math.cos(ghHalfBay);

  // Shared canonical conservatory roof profile aligned with Yule garlands (eaves 8.15) & vault ribs (to 18.25)
  const ghRoofProfile = new THREE.CatmullRomCurve3([
    new THREE.Vector3(ghRadius - 0.06, 8.15, 0),
    new THREE.Vector3(ghRadius * 0.87, 11.15, 0),
    new THREE.Vector3(ghRadius * 0.62, 14.95, 0),
    new THREE.Vector3(ghRadius * 0.18, 18.25, 0),
  ]);
  const roofCurvePts = ghRoofProfile.getPoints(10);

  // Low ashlar stone conservatory parapet wall around perimeter seated on FLOOR_Y = -3.6
  const ghIronGeos: THREE.BufferGeometry[] = [];
  const lanternAmberGeos: THREE.BufferGeometry[] = [];
  const lanternBrassGeos: THREE.BufferGeometry[] = [];
  const haloPointsData: { pos: [number, number, number]; size: number; phase: number }[] = [];

  for (let i = 0; i < ghSides; i++) {
    const ang = (i / ghSides) * Math.PI * 2 + ghHalfBay;
    const nextAng = ((i + 1) / ghSides) * Math.PI * 2 + ghHalfBay;
    const midAng = (ang + nextAng) * 0.5;
    const isNorthDoorBay = i === 8; // Centered at 270 deg = -Z

    const px = Math.cos(ang) * ghRadius;
    const pz = Math.sin(ang) * ghRadius;
    const nx = Math.cos(nextAng) * ghRadius;
    const nz = Math.sin(nextAng) * ghRadius;
    const midX = (px + nx) * 0.5;
    const midZ = (pz + nz) * 0.5;
    const spanLen = Math.hypot(nx - px, nz - pz);
    const bayYaw = Math.atan2(nx - px, nz - pz);

    if (!isNorthDoorBay) {
      // Solid ashlar parapet wall segment (-3.6..+0.56) + molded stone coping sill along each non-door bay
      const wallSeg = new THREE.BoxGeometry(0.72, 4.16, spanLen + 0.12);
      wallSeg.rotateY(bayYaw);
      wallSeg.translate(midX, -1.52, midZ);
      stoneGeos.push(normalizeForMerge(wallSeg));

      const coping = new THREE.BoxGeometry(0.86, 0.24, spanLen + 0.26);
      coping.rotateY(bayYaw);
      coping.translate(midX, 0.64, midZ);
      stoneGeos.push(normalizeForMerge(coping));
    }

    // Stepped ashlar stone buttress piers (-3.6..+2.0) + base plinth + capital at each bay corner
    const pier = new THREE.BoxGeometry(1.16, 5.6, 1.16);
    pier.rotateY(-ang);
    pier.translate(px, -0.8, pz);
    stoneGeos.push(normalizeForMerge(pier));

    const pierBase = new THREE.BoxGeometry(1.56, 0.72, 1.56);
    pierBase.rotateY(-ang);
    pierBase.translate(px, -3.24, pz);
    stoneGeos.push(normalizeForMerge(pierBase));

    const pierCap = new THREE.BoxGeometry(1.46, 0.34, 1.46);
    pierCap.rotateY(-ang);
    pierCap.translate(px, 2.02, pz);
    stoneGeos.push(normalizeForMerge(pierCap));

    // Vertical main corner iron post (y = 0.66..8.15) + curved Gothic conservatory vault rib (y = 8.15..18.25)
    const wallRib = new THREE.LineCurve3(
      new THREE.Vector3(Math.cos(ang) * (ghRadius - 0.06), 0.66, Math.sin(ang) * (ghRadius - 0.06)),
      new THREE.Vector3(Math.cos(ang) * (ghRadius - 0.06), 8.15, Math.sin(ang) * (ghRadius - 0.06)),
    );
    ghIronGeos.push(normalizeForMerge(new THREE.TubeGeometry(wallRib, 1, 0.18, 6, false)));

    const ribPts3D = roofCurvePts.map((pt) => new THREE.Vector3(Math.cos(ang) * pt.x, pt.y, Math.sin(ang) * pt.x));
    const ribCurve = new THREE.CatmullRomCurve3(ribPts3D);
    ghIronGeos.push(normalizeForMerge(new THREE.TubeGeometry(ribCurve, 14, 0.18, 6, false)));

    // Precision flat-chord wall muntin bars (3 per wide 2x bay, ending cleanly at y = 8.15 eaves ring)
    for (let m = 1; m <= 3; m++) {
      const mx = THREE.MathUtils.lerp(px, nx, m / 4) * 0.995;
      const mz = THREE.MathUtils.lerp(pz, nz, m / 4) * 0.995;
      const mBottom = isNorthDoorBay ? 5.55 : 0.68;
      const mH = 8.15 - mBottom;
      const muntin = new THREE.CylinderGeometry(0.048, 0.048, mH, 6);
      muntin.translate(mx, mBottom + mH * 0.5, mz);
      ghIronGeos.push(normalizeForMerge(muntin));
    }

    // Center glazing rib rising cleanly along each flat sloped roof facet (y = 8.15..18.25)
    const midRoofPts3D = roofCurvePts.map((pt) => {
      const ax = Math.cos(ang) * pt.x;
      const az = Math.sin(ang) * pt.x;
      const bx = Math.cos(nextAng) * pt.x;
      const bz = Math.sin(nextAng) * pt.x;
      return new THREE.Vector3((ax + bx) * 0.5, pt.y, (az + bz) * 0.5);
    });
    ghIronGeos.push(normalizeForMerge(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(midRoofPts3D), 12, 0.056, 5, false)));

    // Decorative wrought-iron oculus ring seated cleanly inside the stained-glass upper frieze chord (y = 6.85)
    const oculusTorus = new THREE.TorusGeometry(0.86, 0.058, 6, 18);
    oculusTorus.rotateY(Math.PI / 2 - midAng);
    oculusTorus.translate(midX * 0.993, 6.85, midZ * 0.993);
    ghIronGeos.push(normalizeForMerge(oculusTorus));

    // Straight flat-chord horizontal purlin bars matching flat glass wall & flat sloped roof facets
    [0.68, 3.1, 5.55, 8.15].forEach((py) => {
      if (isNorthDoorBay && py < 5.54) return;
      const rChord = ghRadius - 0.06;
      const bar = new THREE.LineCurve3(
        new THREE.Vector3(Math.cos(ang) * rChord, py, Math.sin(ang) * rChord),
        new THREE.Vector3(Math.cos(nextAng) * rChord, py, Math.sin(nextAng) * rChord),
      );
      ghIronGeos.push(normalizeForMerge(new THREE.TubeGeometry(bar, 1, 0.095, 5, false)));
    });

    [0.32, 0.66, 1.0].forEach((rt) => {
      const rp = ghRoofProfile.getPoint(rt);
      const bar = new THREE.LineCurve3(
        new THREE.Vector3(Math.cos(ang) * rp.x, rp.y, Math.sin(ang) * rp.x),
        new THREE.Vector3(Math.cos(nextAng) * rp.x, rp.y, Math.sin(nextAng) * rp.x),
      );
      ghIronGeos.push(normalizeForMerge(new THREE.TubeGeometry(bar, 1, 0.092, 5, false)));
    });

    const cupolaR = ghRadius * 0.18;
    const cupolaRingBar = new THREE.LineCurve3(
      new THREE.Vector3(Math.cos(ang) * cupolaR, 19.75, Math.sin(ang) * cupolaR),
      new THREE.Vector3(Math.cos(nextAng) * cupolaR, 19.75, Math.sin(nextAng) * cupolaR),
    );
    ghIronGeos.push(normalizeForMerge(new THREE.TubeGeometry(cupolaRingBar, 1, 0.088, 5, false)));
  }

  // Grand Arched Oak & Iron Conservatory Double Doors in centered North Bay (z = -ghApothem)
  const doorZ = -ghApothem;
  const doorArch = new THREE.TorusGeometry(3.4, 0.38, 8, 22, Math.PI);
  doorArch.translate(0, 2.35, doorZ);
  stoneGeos.push(normalizeForMerge(doorArch));

  [-3.4, 3.4].forEach((dx) => {
    const jamb = new THREE.BoxGeometry(0.82, 6.0, 0.96);
    jamb.translate(dx, -0.6, doorZ);
    stoneGeos.push(normalizeForMerge(jamb));
  });

  const doorLeavesGeo = new THREE.BoxGeometry(6.0, 5.95, 0.28);
  doorLeavesGeo.translate(0, -0.62, doorZ + 0.06);
  const doorHeadGeo = new THREE.CylinderGeometry(3.15, 3.15, 0.28, 20, 1, false, -Math.PI / 2, Math.PI);
  doorHeadGeo.rotateX(-Math.PI / 2);
  doorHeadGeo.translate(0, 2.35, doorZ + 0.06);
  const mergedDoors = safeMerge([normalizeForMerge(doorLeavesGeo), normalizeForMerge(doorHeadGeo)]);
  if (mergedDoors) {
    const doorMesh = new THREE.Mesh(mergedDoors, darkTrimWoodMat);
    doorMesh.receiveShadow = true;
    root.add(doorMesh);
  }

  // Brass door handles, center astragal & flanking sconce lanterns
  const centerAstragal = new THREE.BoxGeometry(0.18, 5.9, 0.38);
  centerAstragal.translate(0, -0.62, doorZ + 0.08);
  ghIronGeos.push(normalizeForMerge(centerAstragal));
  [-0.44, 0.44].forEach((hx) => {
    const ringHandle = new THREE.TorusGeometry(0.18, 0.034, 6, 14);
    ringHandle.translate(hx, -1.45, doorZ + 0.28);
    lanternBrassGeos.push(normalizeForMerge(ringHandle));
  });
  const lanternGlassGeos: THREE.BufferGeometry[] = [];
  const lanternGlassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffe8bf'),
    emissive: new THREE.Color('#ffaa46'),
    emissiveIntensity: 0.14,
    roughness: 0.06,
    metalness: 0.02,
    ior: 1.5,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });

  const lanternFlamePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.036, 0.032),
    new THREE.Vector2(0.032, 0.092),
    new THREE.Vector2(0.015, 0.15),
    new THREE.Vector2(0.0, 0.195),
  ];

  const addConservatoryCagedLantern = (cx: number, cy: number, cz: number, sc: number) => {
    const baseTray = new THREE.CylinderGeometry(0.155 * sc, 0.11 * sc, 0.058 * sc, 6);
    baseTray.translate(cx, cy - 0.18 * sc, cz);
    lanternBrassGeos.push(normalizeForMerge(baseTray));

    const dropFinial = new THREE.ConeGeometry(0.054 * sc, 0.125 * sc, 6);
    dropFinial.rotateX(Math.PI);
    dropFinial.translate(cx, cy - 0.26 * sc, cz);
    lanternBrassGeos.push(normalizeForMerge(dropFinial));

    const lowerRing = new THREE.TorusGeometry(0.132 * sc, 0.014 * sc, 5, 6);
    lowerRing.rotateX(Math.PI / 2);
    lowerRing.rotateY(Math.PI / 6);
    lowerRing.translate(cx, cy - 0.15 * sc, cz);
    ghIronGeos.push(normalizeForMerge(lowerRing));

    const upperRing = new THREE.TorusGeometry(0.182 * sc, 0.016 * sc, 5, 6);
    upperRing.rotateX(Math.PI / 2);
    upperRing.rotateY(Math.PI / 6);
    upperRing.translate(cx, cy + 0.175 * sc, cz);
    ghIronGeos.push(normalizeForMerge(upperRing));

    for (let r = 0; r < 6; r++) {
      const ra = (r / 6) * Math.PI * 2 + Math.PI / 6;
      const ribCurve = new THREE.LineCurve3(
        new THREE.Vector3(cx + Math.cos(ra) * 0.128 * sc, cy - 0.152 * sc, cz + Math.sin(ra) * 0.128 * sc),
        new THREE.Vector3(cx + Math.cos(ra) * 0.182 * sc, cy + 0.18 * sc, cz + Math.sin(ra) * 0.182 * sc),
      );
      ghIronGeos.push(normalizeForMerge(new THREE.TubeGeometry(ribCurve, 1, 0.012 * sc, 5, false)));
    }

    const hoodLower = new THREE.ConeGeometry(0.255 * sc, 0.15 * sc, 6);
    hoodLower.translate(cx, cy + 0.25 * sc, cz);
    lanternBrassGeos.push(normalizeForMerge(hoodLower));

    const hoodUpper = new THREE.ConeGeometry(0.12 * sc, 0.1 * sc, 6);
    hoodUpper.translate(cx, cy + 0.345 * sc, cz);
    lanternBrassGeos.push(normalizeForMerge(hoodUpper));

    const topOrb = new THREE.SphereGeometry(0.036 * sc, 7, 5);
    topOrb.translate(cx, cy + 0.405 * sc, cz);
    lanternBrassGeos.push(normalizeForMerge(topOrb));

    const glassBody = new THREE.CylinderGeometry(0.172 * sc, 0.12 * sc, 0.33 * sc, 6);
    glassBody.translate(cx, cy + 0.01 * sc, cz);
    lanternGlassGeos.push(normalizeForMerge(glassBody));

    const flameCore = new THREE.LatheGeometry(lanternFlamePts, 8);
    flameCore.scale(sc * 1.18, sc * 1.18, sc * 1.18);
    flameCore.translate(cx, cy - 0.095 * sc, cz);
    lanternAmberGeos.push(normalizeForMerge(flameCore));
  };

  [-4.35, 4.35].forEach((sx, sIdx) => {
    const wallPlate = new THREE.CylinderGeometry(0.2, 0.2, 0.07, 10);
    wallPlate.rotateX(Math.PI / 2);
    wallPlate.translate(sx, 1.55, doorZ + 0.18);
    ghIronGeos.push(normalizeForMerge(wallPlate));

    const bracketCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 1.55, doorZ + 0.22),
      new THREE.Vector3(sx, 1.5, doorZ + 0.56),
      new THREE.Vector3(sx, 1.68, doorZ + 0.78),
    ]);
    ghIronGeos.push(normalizeForMerge(new THREE.TubeGeometry(bracketCurve, 8, 0.046, 6, false)));

    addConservatoryCagedLantern(sx, 2.08, doorZ + 0.78, 1.48);
    haloPointsData.push({ pos: [sx, 2.08, doorZ + 0.78], size: 2.65, phase: 1.2 + sIdx * 1.9 });
  });

  // Raised Cupola Lantern Apex Struts & Crown Ribs (y = 18.25..21.35)
  for (let i = 0; i < ghSides; i++) {
    const a = (i / ghSides) * Math.PI * 2 + ghHalfBay;
    const rOuter = ghRadius * 0.18;
    const strut = new THREE.CylinderGeometry(0.058, 0.058, 1.52, 6);
    strut.translate(Math.cos(a) * rOuter, 19.01, Math.sin(a) * rOuter);
    ghIronGeos.push(normalizeForMerge(strut));

    const crownRib = new THREE.LineCurve3(
      new THREE.Vector3(Math.cos(a) * rOuter, 19.75, Math.sin(a) * rOuter),
      new THREE.Vector3(0, 21.35, 0),
    );
    ghIronGeos.push(normalizeForMerge(new THREE.TubeGeometry(crownRib, 1, 0.072, 5, false)));
  }

  // 4 Hanging Wrought-Iron & Brass Greenhouse Caged Lanterns suspended above expanded workbench
  const lanternCoords: [number, number, number][] = [
    [-10.4, 9.8, -7.2],
    [10.4, 9.8, -7.2],
    [-10.8, 9.8, 7.6],
    [10.8, 9.8, 7.6],
  ];
  lanternCoords.forEach(([lx, ly, lz], idx) => {
    const chain = new THREE.CylinderGeometry(0.03, 0.03, 4.1, 6);
    chain.translate(lx, ly + 2.85, lz);
    ghIronGeos.push(normalizeForMerge(chain));

    const bailRing = new THREE.TorusGeometry(0.115, 0.022, 5, 10);
    bailRing.translate(lx, ly + 0.85, lz);
    lanternBrassGeos.push(normalizeForMerge(bailRing));

    addConservatoryCagedLantern(lx, ly - 0.04, lz, 1.88);
    haloPointsData.push({ pos: [lx, ly - 0.04, lz], size: 3.85, phase: idx * 1.47 });
  });

  // 4 Floor-Standing Vintage Cast-Iron Conservatory Gas Lamps seated at FLOOR_Y = -3.6
  const floorLampAngles = [0.36, 2.78, 3.55, 5.88];
  const lampPedPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.45, 0.0),
    new THREE.Vector2(0.4, 0.2),
    new THREE.Vector2(0.28, 0.42),
    new THREE.Vector2(0.23, 0.96),
    new THREE.Vector2(0.14, 1.12),
    new THREE.Vector2(0.115, 2.45),
    new THREE.Vector2(0.092, 7.85),
    new THREE.Vector2(0.2, 7.98),
    new THREE.Vector2(0.0, 7.98),
  ];
  floorLampAngles.forEach((a, idx) => {
    const lx = Math.cos(a) * 17.6;
    const lz = Math.sin(a) * 17.6;
    const lampColumn = new THREE.LatheGeometry(lampPedPts, 10);
    lampColumn.translate(lx, -3.6, lz);
    ghIronGeos.push(normalizeForMerge(lampColumn));

    const collarRing = new THREE.TorusGeometry(0.22, 0.036, 6, 12);
    collarRing.rotateX(Math.PI / 2);
    collarRing.translate(lx, 4.4, lz);
    lanternBrassGeos.push(normalizeForMerge(collarRing));

    addConservatoryCagedLantern(lx, 4.92, lz, 1.72);
    haloPointsData.push({ pos: [lx, 4.92, lz], size: 3.65, phase: 2.8 + idx * 1.31 });
  });

  const mergedStone = safeMerge(stoneGeos);
  if (mergedStone) {
    const stoneWallMesh = new THREE.Mesh(mergedStone, stoneWallMat);
    stoneWallMesh.receiveShadow = true;
    root.add(stoneWallMesh);
  }

  const mergedGhIron = safeMerge(ghIronGeos);
  if (mergedGhIron) {
    root.add(new THREE.Mesh(mergedGhIron, ironMat));
  }

  const mergedLanternBrass = safeMerge(lanternBrassGeos);
  if (mergedLanternBrass) {
    root.add(new THREE.Mesh(mergedLanternBrass, brassMat));
  }

  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fff4cf'),
    emissive: new THREE.Color('#ffaa3b'),
    emissiveIntensity: 2.15,
    roughness: 0.16,
  });
  const mergedLanternGlow = safeMerge(lanternAmberGeos);
  if (mergedLanternGlow) {
    root.add(new THREE.Mesh(mergedLanternGlow, lanternGlowMat));
  }
  const mergedLanternGlass = safeMerge(lanternGlassGeos);
  if (mergedLanternGlass) {
    const lgm = new THREE.Mesh(mergedLanternGlass, lanternGlassMat);
    lgm.renderOrder = 8;
    root.add(lgm);
  }

  // Translucent Conservatory Glass Walls, Vaulted Roof Dome & Glowing Stained-Glass Upper Frieze
  const ghPaneGeo = new THREE.CylinderGeometry(ghRadius - 0.08, ghRadius - 0.08, 7.45, ghSides, 1, true);
  ghPaneGeo.rotateY(ghHalfBay);
  ghPaneGeo.translate(0, 4.4, 0);
  const ghPaneMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#2c443d'),
    roughness: 0.22,
    metalness: 0.05,
    envMapIntensity: 1.25,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  root.add(new THREE.Mesh(ghPaneGeo, ghPaneMat));

  // Vaulted upper glass roof panels matching exact roofCurvePts profile & ghHalfBay orientation
  const roofGlazePts = roofCurvePts.map((pt) => new THREE.Vector2(pt.x - 0.05, pt.y));
  const ghRoofPaneGeo = new THREE.LatheGeometry(roofGlazePts, ghSides);
  ghRoofPaneGeo.rotateY(ghHalfBay);
  const ghRoofMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#304b43'),
    roughness: 0.18,
    metalness: 0.06,
    envMapIntensity: 1.4,
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  root.add(new THREE.Mesh(ghRoofPaneGeo, ghRoofMat));

  // Leaded stained-glass upper frieze neatly filling the bay band between y = 5.55 and y = 8.15 eaves
  const transomGeo = new THREE.CylinderGeometry(ghRadius - 0.12, ghRadius - 0.12, 2.6, ghSides, 1, true);
  transomGeo.rotateY(ghHalfBay);
  transomGeo.translate(0, 6.85, 0);
  const transomMat = new THREE.MeshStandardMaterial({
    map: textures.leadedGlassAlbedo,
    emissiveMap: textures.leadedGlassAlbedo,
    emissive: new THREE.Color('#e0a64b'),
    emissiveIntensity: 0.42,
    transparent: true,
    opacity: 0.62,
    roughness: 0.3,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  root.add(new THREE.Mesh(transomGeo, transomMat));

  // Physically-Based Crystalline Powder Snow Material for 3D Snowbanks, Caps & Drift Cushions
  const lightSnowMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dde8f2'),
    roughness: 0.64,
    metalness: 0.0,
    sheen: 0.55,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color('#cfe4ff'),
    clearcoat: 0.14,
    clearcoatRoughness: 0.46,
    envMapIntensity: 0.38,
  });
  lightSnowMat.customProgramCacheKey = () => 'crystalline_snow_cushion';
  lightSnowMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = snowUniforms.uTime;
    shader.uniforms.uNight = snowUniforms.uNight;
    shader.vertexShader =
      `varying vec3 vSnowWPos;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 snWorld = vec4(transformed, 1.0);
         #ifdef USE_INSTANCING
           snWorld = instanceMatrix * snWorld;
         #endif
         vSnowWPos = (modelMatrix * snWorld).xyz;`,
      );
    shader.fragmentShader =
      `uniform float uTime;\nuniform float uNight;\nvarying vec3 vSnowWPos;\n
       float snHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
       float snNoise(vec2 p) {
         vec2 i = floor(p);
         vec2 f = fract(p);
         vec2 u = f * f * (3.0 - 2.0 * f);
         return mix(
           mix(snHash(i), snHash(i + vec2(1.0, 0.0)), u.x),
           mix(snHash(i + vec2(0.0, 1.0)), snHash(i + vec2(1.0, 1.0)), u.x),
           u.y
         );
       }\n` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           float snRip = snNoise(vSnowWPos.xz * vec2(1.4, 0.65));
           float snGrain = snNoise(vSnowWPos.xz * 9.0);
           vec3 snHollow = vec3(0.58, 0.68, 0.80);
           vec3 snPeak = vec3(0.92, 0.96, 0.99);
           diffuseColor.rgb *= mix(snHollow, snPeak, clamp(snRip * 0.65 + snGrain * 0.35, 0.0, 1.0));`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           float snCell = snHash(floor(vSnowWPos.xz * 34.0));
           vec3 snVDir = normalize(vViewPosition);
           float snGlint = pow(max(0.0, sin(snCell * 62.83 + dot(snVDir.xz, vec2(8.5, 12.0)) + uTime * 0.38)), 18.0);
           float snSpark = step(0.91, snCell) * snGlint;
           totalEmissiveRadiance += vec3(0.80, 0.90, 1.0) * snSpark * 0.88;
           totalEmissiveRadiance += vec3(0.042, 0.06, 0.088) * (1.0 - uNight * 0.42);`,
        );
  };
  const dummy = new THREE.Object3D();

  const outerTrees = buildOuterWoodlandTrees(textures, groundOuterY);
  root.add(outerTrees.group);

  const outerSanctuary = buildOuterSanctuary(
    textures,
    stoneWallMat,
    ironMat,
    brassMat,
    lanternGlowMat,
    lightSnowMat,
    outerTrees.pineBarkMat,
    lanternGlassMat,
  );
  root.add(outerSanctuary.group);
  haloPointsData.push(...outerSanctuary.haloPoints);

  const worldLandmarks = buildWorldLandmarks(
    textures,
    stoneWallMat,
    ironMat,
    brassMat,
    lanternGlowMat,
    lightSnowMat,
    outerTrees.pineBarkMat,
    groundOuterY,
  );
  haloPointsData.push(...worldLandmarks.haloPoints);

  const wildlife = buildSanctuaryWildlife(textures, groundOuterY);

  const yuleDecor = buildYuleDecor(
    textures,
    brassMat,
    darkTrimWoodMat,
    ghRadius,
    ghSides,
    ghHalfBay,
    ghApothem,
  );
  yuleDecor.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
  root.add(yuleDecor.group);
  haloPointsData.push(...yuleDecor.haloPoints);

  // Outer Forest Mossy Boulders with Light Snow Caps + Exterior Sill Dusting along 2x Conservatory Buttresses
  const outerRockGeo = new THREE.DodecahedronGeometry(1.45, 1);
  const OUTER_ROCK_COUNT = 42;
  const outerRockMesh = new THREE.InstancedMesh(outerRockGeo, stoneWallMat, OUTER_ROCK_COUNT);
  const outerRockSnowMesh = new THREE.InstancedMesh(outerRockGeo, lightSnowMat, OUTER_ROCK_COUNT);
  for (let i = 0; i < OUTER_ROCK_COUNT; i++) {
    const a = (i / OUTER_ROCK_COUNT) * Math.PI * 2 + 0.14;
    const r = 25.4 + (i % 4) * 3.1 + (i >= 24 ? 12.0 : 0.0);
    let rx = Math.cos(a) * r;
    const rz = Math.sin(a) * r;
    // Keep clear of North Avenue, Crossroads Plaza, Gazebo Spur, East Spur & Tarn
    if (Math.abs(rx) < 5.6 && rz < -22.0 && rz > -68.0) rx += rx >= 0 ? 5.8 : -5.8;
    if (Math.hypot(rx, rz + 44.0) < 9.5) rx += rx >= 0 ? 9.6 : -9.6;
    if (Math.hypot(rx - TARN_CENTER_X, rz - TARN_CENTER_Z) < 12.5) rx -= 13.0;
    const ry = groundOuterY(rx, rz);
    const sx = 0.88 + (i % 4) * 0.36;
    const sy = 0.58 + (i % 3) * 0.28;
    dummy.position.set(rx, ry + sy * 0.35, rz);
    dummy.rotation.set(i * 0.5, i * 1.1, 0);
    dummy.scale.set(sx, sy, sx * 0.9);
    dummy.updateMatrix();
    outerRockMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(rx, ry + sy * 0.55, rz);
    dummy.scale.set(sx * 0.86, sy * 0.54, sx * 0.78);
    dummy.updateMatrix();
    outerRockSnowMesh.setMatrixAt(i, dummy.matrix);
  }
  outerRockMesh.instanceMatrix.needsUpdate = true;
  outerRockMesh.computeBoundingSphere();
  outerRockMesh.castShadow = true;
  outerRockMesh.receiveShadow = true;
  outerRockSnowMesh.instanceMatrix.needsUpdate = true;
  outerRockSnowMesh.computeBoundingSphere();
  outerRockSnowMesh.receiveShadow = true;
  root.add(outerRockMesh);
  root.add(outerRockSnowMesh);

  // Sculpted rounded snow cushions perched squarely atop all 12 exterior stone buttress capitals
  const sillSnowGeos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < ghSides; i++) {
    const ang = (i / ghSides) * Math.PI * 2 + ghHalfBay;
    const px = Math.cos(ang) * (ghRadius + 0.14);
    const pz = Math.sin(ang) * (ghRadius + 0.14);
    const capSnow = new THREE.SphereGeometry(0.76, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.56);
    capSnow.scale(1.04, 0.28, 1.04);
    capSnow.rotateY(-ang);
    capSnow.translate(px, 2.18, pz);
    sillSnowGeos.push(normalizeForMerge(capSnow));
  }
  const mergedSillSnow = safeMerge(sillSnowGeos);
  if (mergedSillSnow) {
    root.add(new THREE.Mesh(mergedSillSnow, lightSnowMat));
  }

  // 6 Vintage Cast-Iron Caged Garden Path Lantern Posts circling the 2x glasshouse grounds
  const gardenLampAngles = [0.22, 1.25, 2.25, 3.25, 4.18, 5.25];
  const gardenIronGeos: THREE.BufferGeometry[] = [];
  const gardenGlowGeos: THREE.BufferGeometry[] = [];
  const gardenGlassGeos: THREE.BufferGeometry[] = [];
  const gardenBrassGeos: THREE.BufferGeometry[] = [];
  const gardenPostPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.32, 0.0),
    new THREE.Vector2(0.27, 0.2),
    new THREE.Vector2(0.18, 0.42),
    new THREE.Vector2(0.14, 1.05),
    new THREE.Vector2(0.095, 1.28),
    new THREE.Vector2(0.082, 5.15),
    new THREE.Vector2(0.17, 5.26),
    new THREE.Vector2(0.0, 5.26),
  ];
  gardenLampAngles.forEach((a, idx) => {
    const lx = Math.cos(a) * 26.8;
    const lz = Math.sin(a) * 26.8;
    const ly = groundOuterY(lx, lz);
    const post = new THREE.LatheGeometry(gardenPostPts, 8);
    post.translate(lx, ly, lz);
    gardenIronGeos.push(normalizeForMerge(post));

    const collar = new THREE.TorusGeometry(0.18, 0.03, 5, 10);
    collar.rotateX(Math.PI / 2);
    collar.translate(lx, ly + 5.26, lz);
    gardenBrassGeos.push(normalizeForMerge(collar));

    const baseTray = new THREE.CylinderGeometry(0.24, 0.17, 0.09, 6);
    baseTray.translate(lx, ly + 5.32, lz);
    gardenBrassGeos.push(normalizeForMerge(baseTray));

    const upperRing = new THREE.TorusGeometry(0.28, 0.024, 5, 6);
    upperRing.rotateX(Math.PI / 2);
    upperRing.rotateY(Math.PI / 6);
    upperRing.translate(lx, ly + 5.84, lz);
    gardenIronGeos.push(normalizeForMerge(upperRing));

    for (let r = 0; r < 6; r++) {
      const ra = (r / 6) * Math.PI * 2 + Math.PI / 6;
      const rib = new THREE.LineCurve3(
        new THREE.Vector3(lx + Math.cos(ra) * 0.2, ly + 5.35, lz + Math.sin(ra) * 0.2),
        new THREE.Vector3(lx + Math.cos(ra) * 0.28, ly + 5.84, lz + Math.sin(ra) * 0.28),
      );
      gardenIronGeos.push(normalizeForMerge(new THREE.TubeGeometry(rib, 1, 0.018, 5, false)));
    }

    const glassBody = new THREE.CylinderGeometry(0.26, 0.19, 0.5, 6);
    glassBody.translate(lx, ly + 5.6, lz);
    gardenGlassGeos.push(normalizeForMerge(glassBody));

    const innerFlame = new THREE.LatheGeometry(lanternFlamePts, 8);
    innerFlame.scale(1.75, 1.75, 1.75);
    innerFlame.translate(lx, ly + 5.42, lz);
    gardenGlowGeos.push(normalizeForMerge(innerFlame));

    const cap = new THREE.ConeGeometry(0.39, 0.24, 6);
    cap.translate(lx, ly + 5.96, lz);
    gardenBrassGeos.push(normalizeForMerge(cap));

    const topCap = new THREE.ConeGeometry(0.18, 0.15, 6);
    topCap.translate(lx, ly + 6.1, lz);
    gardenBrassGeos.push(normalizeForMerge(topCap));

    haloPointsData.push({ pos: [lx, ly + 5.6, lz], size: 3.45, phase: 4.1 + idx * 1.15 });
  });
  const mergedGardenIron = safeMerge(gardenIronGeos);
  if (mergedGardenIron) root.add(new THREE.Mesh(mergedGardenIron, ironMat));
  const mergedGardenGlow = safeMerge(gardenGlowGeos);
  if (mergedGardenGlow) root.add(new THREE.Mesh(mergedGardenGlow, lanternGlowMat));
  const mergedGardenGlass = safeMerge(gardenGlassGeos);
  if (mergedGardenGlass) {
    const ggm = new THREE.Mesh(mergedGardenGlass, lanternGlassMat);
    ggm.renderOrder = 8;
    root.add(ggm);
  }
  const mergedGardenBrass = safeMerge(gardenBrassGeos);
  if (mergedGardenBrass) root.add(new THREE.Mesh(mergedGardenBrass, brassMat));

  // Climbing Conservatory Ivy Leaves along 2x Stone Buttress Piers & Arches (aligned to ghHalfBay!)
  const ivyGeo = new THREE.CircleGeometry(0.38, 5);
  const ivyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#264724'),
    normalMap: textures.fernNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.68,
    envMapIntensity: 0.36,
    side: THREE.DoubleSide,
  });
  const ivyCount = 384;
  const ivyMesh = new THREE.InstancedMesh(ivyGeo, ivyMat, ivyCount);
  const colTmp = new THREE.Color();
  const ivyPalette = ['#1f3e1e', '#2d5228', '#385d2d', '#1c351a'];
  for (let i = 0; i < ivyCount; i++) {
    const pillar = i % ghSides;
    const step = Math.floor(i / ghSides);
    const a = (pillar / ghSides) * Math.PI * 2 + ghHalfBay + Math.sin(step * 1.1) * 0.032;
    const y = -2.85 + step * 0.34;
    const r = ghRadius - 0.64 - Math.max(0, y - 3.0) * 0.06;
    dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    dummy.rotation.set(step * 0.7, -a + Math.PI / 2, step * 0.9);
    dummy.scale.setScalar(0.68 + (i % 4) * 0.22);
    dummy.updateMatrix();
    ivyMesh.setMatrixAt(i, dummy.matrix);
    colTmp.set(ivyPalette[i % ivyPalette.length]);
    ivyMesh.setColorAt(i, colTmp);
  }
  ivyMesh.instanceMatrix.needsUpdate = true;
  if (ivyMesh.instanceColor) ivyMesh.instanceColor.needsUpdate = true;
  ivyMesh.computeBoundingSphere();
  root.add(ivyMesh);

  // Corner Conservatory Potted Trees, Grounded Multi-Tier Specimen Racks, Cloches & Hanging Baskets
  const terraMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#864c34'),
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.38, 0.38),
    roughness: 0.82,
    envMapIntensity: 0.34,
  });
  const ghPotGeos: THREE.BufferGeometry[] = [];
  const ghFoliageGeos: THREE.BufferGeometry[] = [];
  const shelfWoodGeos: THREE.BufferGeometry[] = [];
  const rackIronGeos: THREE.BufferGeometry[] = [];
  const clocheGlassGeos: THREE.BufferGeometry[] = [];

  const urnPotPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.42, 0.0),
    new THREE.Vector2(0.43, 0.08),
    new THREE.Vector2(0.39, 0.12),
    new THREE.Vector2(0.45, 0.45),
    new THREE.Vector2(0.54, 0.78),
    new THREE.Vector2(0.6, 0.84),
    new THREE.Vector2(0.58, 0.9),
    new THREE.Vector2(0.5, 0.9),
    new THREE.Vector2(0.48, 0.78),
  ];

  const buildArchingBotanicalFrond = (
    length: number,
    width: number,
    archRise: number,
    droop: number,
    yaw: number,
    ox: number,
    oy: number,
    oz: number,
  ): THREE.BufferGeometry => {
    const segs = 6;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const rx = -sinY;
    const rz = cosY;

    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const reach = t * length;
      const py = oy + Math.sin(t * Math.PI * 0.72) * archRise - Math.pow(t, 1.85) * droop;
      const cx = ox + cosY * reach;
      const cz = oz + sinY * reach;
      const halfW = width * Math.sin(Math.pow(t, 0.62) * Math.PI) * (0.85 + 0.15 * Math.sin(t * 14));
      const keelDrop = Math.min(0.06, width * 0.25) * (1 - t * 0.6);

      // Left edge, center midrib crest, right edge
      positions.push(cx - rx * halfW, py - keelDrop, cz - rz * halfW);
      positions.push(cx, py + keelDrop * 0.45, cz);
      positions.push(cx + rx * halfW, py - keelDrop, cz + rz * halfW);
      uvs.push(0, t, 0.5, t, 1, t);
    }

    for (let s = 0; s < segs; s++) {
      const r0 = s * 3;
      const r1 = (s + 1) * 3;
      indices.push(r0, r1, r1 + 1, r0, r1 + 1, r0 + 1);
      indices.push(r0 + 1, r1 + 1, r1 + 2, r0 + 1, r1 + 2, r0 + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  const potAngles = [0.52, 1.28, 1.98, 2.68, 3.68, 5.75];
  const pScale = 1.8;
  potAngles.forEach((a, idx) => {
    const px = Math.cos(a) * 18.6;
    const pz = Math.sin(a) * 18.6;
    const pot = new THREE.LatheGeometry(urnPotPts, 16);
    pot.scale(pScale, pScale, pScale);
    pot.translate(px, -3.6, pz);
    ghPotGeos.push(normalizeForMerge(pot));

    // Dark soil mound inside terracotta urn
    const potSoil = new THREE.SphereGeometry(0.47 * pScale, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.4);
    potSoil.scale(1, 0.24, 1);
    potSoil.translate(px, -3.6 + 0.78 * pScale, pz);
    shelfWoodGeos.push(normalizeForMerge(potSoil));

    if (idx % 2 === 0) {
      // Sculpted Multi-Branch Conservatory Bay Laurel / Citrus Specimen Tree
      const trunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(px, -3.6 + 0.8 * pScale, pz),
        new THREE.Vector3(px + Math.cos(idx) * 0.14, -3.6 + 1.45 * pScale, pz + Math.sin(idx) * 0.14),
        new THREE.Vector3(px - Math.cos(idx) * 0.08, -3.6 + 2.1 * pScale, pz + Math.sin(idx) * 0.09),
      ]);
      shelfWoodGeos.push(normalizeForMerge(new THREE.TubeGeometry(trunkCurve, 6, 0.075 * pScale, 7, false)));

      for (let b = 0; b < 5; b++) {
        const ba = (b / 5) * Math.PI * 2 + idx * 0.7;
        const limbEndX = px + Math.cos(ba) * (0.42 + (b % 2) * 0.14) * pScale;
        const limbEndY = -3.6 + (2.0 + (b % 3) * 0.28) * pScale;
        const limbEndZ = pz + Math.sin(ba) * (0.42 + (b % 2) * 0.14) * pScale;
        const branchCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(px, -3.6 + (1.62 + (b % 2) * 0.16) * pScale, pz),
          new THREE.Vector3(limbEndX, limbEndY, limbEndZ),
        ]);
        shelfWoodGeos.push(normalizeForMerge(new THREE.TubeGeometry(branchCurve, 3, 0.032 * pScale, 6, false)));

        // Layered botanical leaf clusters around each branch crown
        for (let l = 0; l < 4; l++) {
          const la = ba + l * 1.55;
          const leafCluster = new THREE.IcosahedronGeometry((0.24 + ((b + l) % 2) * 0.07) * pScale, 1);
          leafCluster.scale(1.18, 0.72, 1.05);
          leafCluster.rotateY(la);
          leafCluster.translate(
            limbEndX + Math.cos(la) * 0.16 * pScale,
            limbEndY + (0.12 + (l % 2) * 0.1) * pScale,
            limbEndZ + Math.sin(la) * 0.16 * pScale,
          );
          ghFoliageGeos.push(normalizeForMerge(leafCluster));
        }
      }
      // Crown apex foliage cluster
      const apexCrown = new THREE.IcosahedronGeometry(0.32 * pScale, 1);
      apexCrown.scale(1.1, 0.82, 1.1);
      apexCrown.translate(px, -3.6 + 2.45 * pScale, pz);
      ghFoliageGeos.push(normalizeForMerge(apexCrown));
    } else {
      // Conservatory Arched Parlour Palm / Tree-Fern with Ringed Woody Caudex & 11 Pinnate Fronds
      const stem = new THREE.CylinderGeometry(0.085 * pScale, 0.14 * pScale, 0.82 * pScale, 9);
      stem.translate(px, -3.6 + 1.18 * pScale, pz);
      shelfWoodGeos.push(normalizeForMerge(stem));

      for (let f = 0; f < 11; f++) {
        const tier = f < 5 ? 0 : 1;
        const fa = (f / (tier === 0 ? 5 : 6)) * Math.PI * 2 + idx * 0.5 + tier * 0.42;
        const len = (tier === 0 ? 1.48 : 1.16) * pScale;
        const arch = (tier === 0 ? 0.52 : 0.72) * pScale;
        const droop = (tier === 0 ? 0.84 : 0.56) * pScale;
        const frond = buildArchingBotanicalFrond(
          len,
          (0.28 - tier * 0.05) * pScale,
          arch,
          droop,
          fa,
          px,
          -3.6 + (1.52 + tier * 0.12) * pScale,
          pz,
        );
        ghFoliageGeos.push(normalizeForMerge(frond));
      }
    }
  });

  // 4 Tall Multi-Tiered Grounded Timber Specimen Racks along 2x conservatory perimeter (y = -3.6..+2.9)
  const rackBays = [Math.PI * 0.3, Math.PI * 0.72, Math.PI * 1.1, Math.PI * 1.9];
  rackBays.forEach((ang, rIdx) => {
    const rx = Math.cos(ang) * 19.6;
    const rz = Math.sin(ang) * 19.6;
    const yaw = -ang + Math.PI / 2;
    const tx = Math.cos(yaw);
    const tz = -Math.sin(yaw);

    // Two tall vertical posts anchored flush on stone floor (y = -3.6)
    [-1.85, 1.85].forEach((sideOffset) => {
      const post = new THREE.BoxGeometry(0.18, 6.5, 0.18);
      post.rotateY(yaw);
      post.translate(rx + tx * sideOffset, -0.35, rz + tz * sideOffset);
      shelfWoodGeos.push(normalizeForMerge(post));
    });

    // Three shelf tiers populated with terracotta pots, glowing bell-jar cloches & foliage
    [-1.95, 0.1, 2.15].forEach((shelfY, tierIdx) => {
      const plank = new THREE.BoxGeometry(4.15, 0.16, 1.45);
      plank.rotateY(yaw);
      plank.translate(rx, shelfY, rz);
      shelfWoodGeos.push(normalizeForMerge(plank));

      for (let p = -1; p <= 1; p++) {
        const px = rx + tx * p * 1.18;
        const pz = rz + tz * p * 1.18;
        const smallPot = new THREE.CylinderGeometry(0.28, 0.2, 0.46, 9);
        smallPot.translate(px, shelfY + 0.31, pz);
        ghPotGeos.push(normalizeForMerge(smallPot));

        const sprout = new THREE.DodecahedronGeometry(0.3 + ((rIdx + p + tierIdx) % 2) * 0.08, 1);
        sprout.scale(1, 0.9, 1);
        sprout.translate(px, shelfY + 0.68, pz);
        ghFoliageGeos.push(normalizeForMerge(sprout));

        // Add protective glass bell-jar cloche over selected shelf specimens
        if ((rIdx + tierIdx + p) % 3 === 0) {
          const dome = new THREE.CylinderGeometry(0.39, 0.39, 0.68, 10, 1, true);
          dome.translate(px, shelfY + 0.42, pz);
          clocheGlassGeos.push(normalizeForMerge(dome));
        }
      }
    });
  });

  // 3 Hanging Fern Baskets + 2 Suspended Glass Terrarium Orbs from high 2x vault ribs
  const basketCoords: [number, number, number][] = [
    [-8.6, 8.7, -10.5],
    [8.6, 8.7, -10.5],
    [0.0, 10.2, -12.8],
  ];
  basketCoords.forEach(([bx, by, bz]) => {
    const chain = new THREE.CylinderGeometry(0.03, 0.03, 5.2, 5);
    chain.translate(bx, by + 2.6, bz);
    rackIronGeos.push(normalizeForMerge(chain));

    const bowl = new THREE.ConeGeometry(0.86, 0.72, 8);
    bowl.rotateX(Math.PI);
    bowl.translate(bx, by - 0.18, bz);
    ghPotGeos.push(normalizeForMerge(bowl));

    for (let k = 0; k < 8; k++) {
      const ka = (k / 8) * Math.PI * 2;
      const droopFrond = buildArchingBotanicalFrond(1.65, 0.31, 0.28, 1.25, ka, bx + Math.cos(ka) * 0.44, by + 0.06, bz + Math.sin(ka) * 0.44);
      ghFoliageGeos.push(normalizeForMerge(droopFrond));
    }
  });

  const orbCoords: [number, number, number][] = [
    [-4.8, 9.4, -8.2],
    [4.8, 9.4, -8.2],
  ];
  orbCoords.forEach(([ox, oy, oz]) => {
    const chain = new THREE.CylinderGeometry(0.024, 0.024, 4.8, 5);
    chain.translate(ox, oy + 2.6, oz);
    rackIronGeos.push(normalizeForMerge(chain));

    const orb = new THREE.SphereGeometry(0.65, 12, 10);
    orb.translate(ox, oy, oz);
    clocheGlassGeos.push(normalizeForMerge(orb));

    const miniFern = new THREE.DodecahedronGeometry(0.32, 1);
    miniFern.translate(ox, oy - 0.16, oz);
    ghFoliageGeos.push(normalizeForMerge(miniFern));
  });

  const mergedShelves = safeMerge(shelfWoodGeos);
  if (mergedShelves) root.add(new THREE.Mesh(mergedShelves, walnutMat));
  const mergedBasketChains = safeMerge(rackIronGeos);
  if (mergedBasketChains) root.add(new THREE.Mesh(mergedBasketChains, ironMat));
  const mergedGhPots = safeMerge(ghPotGeos);
  if (mergedGhPots) root.add(new THREE.Mesh(mergedGhPots, terraMat));
  const mergedGhFoliage = safeMerge(ghFoliageGeos);
  if (mergedGhFoliage) root.add(new THREE.Mesh(mergedGhFoliage, ivyMat));

  const clocheGlassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#d8f0e7'),
    roughness: 0.08,
    metalness: 0.02,
    transparent: true,
    opacity: 0.26,
    clearcoat: 1.0,
    depthWrite: false,
  });
  const mergedCloches = safeMerge(clocheGlassGeos);
  if (mergedCloches) {
    const cm = new THREE.Mesh(mergedCloches, clocheGlassMat);
    cm.renderOrder = 8;
    root.add(cm);
  }

  // 6. GPU-Animated Floating Enchanted Beeswax Candles, Volumetric Convection Flame Shaders,
  //    True Billboard Coronal Halos, 16 Enchanted Floating Hogwarts Brass Lamps & Rising Canopy Embers
  const CANDLE_COUNT = 108;
  const candleUniforms = {
    uTime: { value: 0 },
    uNight: { value: 0.35 },
  };
  const lampUniforms = {
    uTime: { value: 0 },
    uNight: { value: 0.35 },
  };

  const createConvectionFlameMaterial = (
    uniforms: { uTime: { value: number }; uNight: { value: number } },
    bobSpeed: number,
    bobAmp: number,
    swayX: number,
    swayZ: number,
    coreScale = 1.0,
  ) =>
    new THREE.ShaderMaterial({
      uniforms,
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
          vec3 origin = pos;
          #ifdef USE_INSTANCING
            origin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          #endif
          float phase = origin.x * 1.13 + origin.z * 0.91;
          float flick = 0.90 + sin(uTime * 11.4 + phase * 3.7) * 0.11 + cos(uTime * 17.6 + phase * 5.3) * 0.05;
          vFlicker = flick;

          #ifdef USE_INSTANCING
            pos.y *= flick * (0.95 + uNight * 0.25);
            float curl = sin(uTime * 10.8 + phase * 2.9 - hNorm * 4.6) * 0.011 * ${coreScale.toFixed(2)} + cos(uTime * 6.4 + phase * 1.7) * 0.005 * ${coreScale.toFixed(2)};
            pos.x += curl * smoothstep(0.08, 1.0, hNorm);
            pos.z += cos(uTime * 8.9 + phase * 3.1 - hNorm * 3.8) * 0.007 * ${coreScale.toFixed(2)} * smoothstep(0.12, 1.0, hNorm);
            vec4 wPos = instanceMatrix * vec4(pos, 1.0);
            wPos.y += sin(uTime * ${bobSpeed.toFixed(3)} + phase) * ${bobAmp.toFixed(3)};
            wPos.x += cos(uTime * 0.62 + phase) * ${swayX.toFixed(3)};
            wPos.z += sin(uTime * 0.53 + phase * 1.37) * ${swayZ.toFixed(3)};
            vec4 mvPos = modelViewMatrix * wPos;
            vNormalV = normalize(normalMatrix * mat3(instanceMatrix) * normal);
          #else
            pos.x += sin(uTime * 9.8 + origin.x * 2.7 - hNorm * 4.4) * 0.0055 * smoothstep(0.1, 1.0, hNorm);
            pos.z += cos(uTime * 8.1 + origin.z * 2.3 - hNorm * 3.9) * 0.004 * smoothstep(0.1, 1.0, hNorm);
            vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
            vNormalV = normalize(normalMatrix * normal);
          #endif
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

          vec3 cRoot = vec3(0.20, 0.44, 1.0);
          vec3 cHeart = vec3(1.0, 0.97, 0.84);
          vec3 cMid = vec3(1.0, 0.64, 0.16);
          vec3 cTip = vec3(0.94, 0.28, 0.05);

          vec3 col = mix(cRoot, cHeart, smoothstep(0.03, 0.26, vFlameY));
          col = mix(col, cMid, smoothstep(0.32, 0.72, vFlameY));
          col = mix(col, cTip, smoothstep(0.74, 1.0, vFlameY));

          float bodyMask = smoothstep(0.0, 0.11, vFlameY) * (1.0 - smoothstep(0.86, 1.0, vFlameY) * 0.42);
          float intensity = (1.22 + uNight * 0.52) * (0.84 + 0.36 * fresnel) * vFlicker;
          float alpha = clamp(edgeSoft * bodyMask * (0.88 + 0.12 * vFlicker), 0.0, 1.0);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col * intensity * alpha, alpha);
        }
      `,
    });

  const createBillboardCoronaMaterial = (
    uniforms: { uTime: { value: number }; uNight: { value: number } },
    bobSpeed: number,
    bobAmp: number,
    swayX: number,
    swayZ: number,
    baseGlow: number,
    starStrength: number,
  ) =>
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        uniform float uTime;
        uniform float uNight;
        varying vec2 vUv;
        varying float vFlicker;
        varying float vPhase;
        void main() {
          vUv = uv;
          vec3 origin = vec3(0.0);
          float instScale = 1.0;
          #ifdef USE_INSTANCING
            origin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
            instScale = length(vec3(instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2]));
          #endif
          float phase = origin.x * 1.13 + origin.z * 0.91;
          vPhase = phase;
          float flick = 0.88 + sin(uTime * 9.4 + phase * 3.1) * 0.12 + cos(uTime * 15.1 + phase * 4.7) * 0.05;
          vFlicker = flick;

          vec3 worldCenter = origin;
          worldCenter.y += sin(uTime * ${bobSpeed.toFixed(3)} + phase) * ${bobAmp.toFixed(3)};
          worldCenter.x += cos(uTime * 0.62 + phase) * ${swayX.toFixed(3)};
          worldCenter.z += sin(uTime * 0.53 + phase * 1.37) * ${swayZ.toFixed(3)};

          vec4 mvCenter = modelViewMatrix * vec4(worldCenter, 1.0);
          float sizeMod = instScale * flick * (0.84 + uNight * 0.44);
          mvCenter.xy += position.xy * sizeMod;
          gl_Position = projectionMatrix * mvCenter;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uNight;
        varying vec2 vUv;
        varying float vFlicker;
        varying float vPhase;
        void main() {
          vec2 p = vUv - 0.5;
          p.y -= 0.025;
          vec2 ep = vec2(p.x * 2.15, p.y * 1.85);
          float r = length(ep);
          if (r >= 1.0) discard;

          float innerCore = exp(-r * r * 15.0);
          float midGlow = exp(-r * r * 4.4) * (1.0 - smoothstep(0.55, 1.0, r));
          float outerBloom = pow(max(0.0, 1.0 - r), 2.75) * 0.44;

          float rot = sin(uTime * 0.72 + vPhase) * 0.14;
          float cs = cos(rot), sn = sin(rot);
          vec2 rp = mat2(cs, -sn, sn, cs) * p;
          float rayH = exp(-abs(rp.y) * 34.0) * exp(-abs(rp.x) * 6.4);
          float rayV = exp(-abs(rp.x) * 34.0) * exp(-abs(rp.y) * 5.6);
          float starRays = (rayH + rayV) * (1.0 - smoothstep(0.32, 0.94, r)) * ${starStrength.toFixed(3)};

          vec3 cCore = vec3(1.0, 0.96, 0.80);
          vec3 cAmber = vec3(1.0, 0.64, 0.19);
          vec3 cOuter = vec3(0.95, 0.41, 0.09);

          vec3 col = cOuter * outerBloom + cAmber * midGlow + cCore * (innerCore * 0.94 + starRays);
          float alpha = (outerBloom + midGlow * 0.8 + innerCore * 0.75 + starRays) * (${baseGlow.toFixed(3)} + uNight * 0.52) * vFlicker;
          if (alpha < 0.008) discard;
          gl_FragColor = vec4(col * alpha, alpha);
        }
      `,
    });

  const candleProfile = [
    new THREE.Vector2(0.0, -0.21),
    new THREE.Vector2(0.046, -0.21),
    new THREE.Vector2(0.044, -0.02),
    new THREE.Vector2(0.039, 0.14),
    new THREE.Vector2(0.046, 0.172), // melted wax drip collar
    new THREE.Vector2(0.035, 0.19),
    new THREE.Vector2(0.012, 0.185),
    new THREE.Vector2(0.005, 0.22), // recessed wick tip
    new THREE.Vector2(0.0, 0.22),
  ];
  const candleWaxGeo = new THREE.LatheGeometry(candleProfile, 11);
  const candleWaxMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f1e6cc'),
    roughness: 0.54,
    emissive: new THREE.Color('#8a521d'),
    emissiveIntensity: 0.28,
  });
  candleWaxMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = candleUniforms.uTime;
    shader.uniforms.uNight = candleUniforms.uNight;
    shader.vertexShader =
      `uniform float uTime;\nvarying float vWaxGlow;\n` +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `vec4 mvPosition = vec4( transformed, 1.0 );
         #ifdef USE_INSTANCING
           mvPosition = instanceMatrix * mvPosition;
           vec3 cOrig = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
           float cPh = cOrig.x * 1.13 + cOrig.z * 0.91;
           mvPosition.y += sin(uTime * 1.05 + cPh) * 0.17;
           mvPosition.x += cos(uTime * 0.62 + cPh) * 0.048;
           mvPosition.z += sin(uTime * 0.53 + cPh * 1.37) * 0.032;
           float wFlick = 0.88 + sin(uTime * 11.4 + cPh * 3.7) * 0.13;
           vWaxGlow = smoothstep(-0.04, 0.20, transformed.y) * wFlick;
         #else
           vWaxGlow = smoothstep(0.26, 0.42, transformed.y) * (0.9 + sin(uTime * 10.2 + transformed.x * 2.1) * 0.1);
         #endif
         mvPosition = modelViewMatrix * mvPosition;
         gl_Position = projectionMatrix * mvPosition;`,
      );
    shader.fragmentShader =
      `uniform float uNight;\nvarying float vWaxGlow;\n` +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         totalEmissiveRadiance += vec3(1.0, 0.56, 0.16) * pow(clamp(vWaxGlow, 0.0, 1.4), 1.6) * (0.48 + uNight * 0.58);`,
      );
  };
  const candlesMesh = new THREE.InstancedMesh(candleWaxGeo, candleWaxMat, CANDLE_COUNT);
  candlesMesh.frustumCulled = false;

  // Sculpted glowing teardrop inner flame core using Volumetric Convection Flame shader
  const flameCorePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.025, 0.028),
    new THREE.Vector2(0.023, 0.068),
    new THREE.Vector2(0.011, 0.112),
    new THREE.Vector2(0.0, 0.15),
  ];
  const flameCoreGeo = new THREE.LatheGeometry(flameCorePts, 10);
  const flameCoreMat = createConvectionFlameMaterial(candleUniforms, 1.05, 0.17, 0.048, 0.032, 1.0);
  const flameCoreMesh = new THREE.InstancedMesh(flameCoreGeo, flameCoreMat, CANDLE_COUNT);
  flameCoreMesh.frustumCulled = false;
  flameCoreMesh.renderOrder = 11;

  // True camera-facing billboard warm amber corona around every candle flame
  const flameGeo = new THREE.PlaneGeometry(0.72, 0.86);
  const flameMat = createBillboardCoronaMaterial(candleUniforms, 1.05, 0.17, 0.048, 0.032, 0.48, 0.34);
  const flamesMesh = new THREE.InstancedMesh(flameGeo, flameMat, CANDLE_COUNT);
  flamesMesh.frustumCulled = false;
  flamesMesh.renderOrder = 12;

  for (let i = 0; i < CANDLE_COUNT; i++) {
    const ring = i % 3;
    const a = (i / CANDLE_COUNT) * Math.PI * 2 + ring * 0.48 + (i % 5) * 0.13;
    const r = ring === 0 ? 7.6 + (i % 4) * 1.05 : ring === 1 ? 11.4 + (i % 4) * 1.05 : 15.1 + (i % 3) * 0.95;
    let y =
      ring === 0
        ? 6.15 + ((i * 7) % 11) * 0.56
        : ring === 1
          ? 5.35 + ((i * 7) % 10) * 0.5
          : 4.55 + ((i * 5) % 8) * 0.48;
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r;
    // Keep candles clear above the Grand Yule tree (-9.8, -15.6) & Companion Spruce (9.8, -16.8)
    if (Math.hypot(cx - -9.8, cz - -15.6) < 4.2 && y < 8.4) {
      y += 3.2;
    }
    if (Math.hypot(cx - 9.8, cz - -16.8) < 3.4 && y < 7.4) {
      y += 2.6;
    }
    const scale = 1.02 + (i % 4) * 0.2;

    dummy.position.set(cx, y, cz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    candlesMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(cx, y + 0.215 * scale, cz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    flameCoreMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(cx, y + 0.285 * scale, cz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    flamesMesh.setMatrixAt(i, dummy.matrix);
  }
  candlesMesh.instanceMatrix.needsUpdate = true;
  flameCoreMesh.instanceMatrix.needsUpdate = true;
  flamesMesh.instanceMatrix.needsUpdate = true;

  // 6B. 16 Enchanted Floating Hogwarts Brass-and-Glass Lamps (10 inside 2x conservatory + 6 along outer avenue & tarn spur)
  const floatingLampSpecs: [number, number, number, number][] = [
    [-11.2, 4.4, -2.5, 1.42],
    [11.3, 4.6, -2.1, 1.4],
    [-12.2, 6.8, 6.2, 1.32],
    [12.0, 6.6, 6.5, 1.34],
    [-4.8, 8.2, -13.5, 1.3],
    [4.9, 8.0, -13.2, 1.3],
    [10.8, 4.2, -11.4, 1.44],
    [0.0, 10.6, 12.2, 1.36],
    [-14.6, 5.2, -6.2, 1.35],
    [14.6, 5.4, 2.8, 1.35],
    [-4.8, 0.85, -26.2, 1.48],
    [4.9, 1.15, -27.5, 1.46],
    [-1.4, 1.75, -36.5, 1.44],
    [1.8, 1.65, -49.5, 1.45],
    [14.5, 1.25, -39.5, 1.45],
    [28.5, 1.1, -28.0, 1.48],
  ];
  const FLOATING_LAMP_COUNT = floatingLampSpecs.length;

  const flBrassParts: THREE.BufferGeometry[] = [];
  flBrassParts.push(normalizeForMerge(new THREE.CylinderGeometry(0.16, 0.11, 0.06, 6).translate(0, -0.18, 0)));
  flBrassParts.push(normalizeForMerge(new THREE.ConeGeometry(0.055, 0.13, 6).rotateX(Math.PI).translate(0, -0.265, 0)));
  flBrassParts.push(normalizeForMerge(new THREE.ConeGeometry(0.26, 0.155, 6).translate(0, 0.255, 0)));
  flBrassParts.push(normalizeForMerge(new THREE.ConeGeometry(0.125, 0.105, 6).translate(0, 0.355, 0)));
  flBrassParts.push(normalizeForMerge(new THREE.TorusGeometry(0.055, 0.014, 5, 10).translate(0, 0.445, 0)));
  const flBrassGeo = safeMerge(flBrassParts) ?? new THREE.ConeGeometry(0.2, 0.3, 6);

  const flIronParts: THREE.BufferGeometry[] = [];
  flIronParts.push(
    normalizeForMerge(
      new THREE.TorusGeometry(0.135, 0.014, 5, 6).rotateX(Math.PI / 2).rotateY(Math.PI / 6).translate(0, -0.15, 0),
    ),
  );
  flIronParts.push(
    normalizeForMerge(
      new THREE.TorusGeometry(0.186, 0.016, 5, 6).rotateX(Math.PI / 2).rotateY(Math.PI / 6).translate(0, 0.18, 0),
    ),
  );
  for (let r = 0; r < 6; r++) {
    const ra = (r / 6) * Math.PI * 2 + Math.PI / 6;
    const rib = new THREE.LineCurve3(
      new THREE.Vector3(Math.cos(ra) * 0.132, -0.152, Math.sin(ra) * 0.132),
      new THREE.Vector3(Math.cos(ra) * 0.186, 0.185, Math.sin(ra) * 0.186),
    );
    flIronParts.push(normalizeForMerge(new THREE.TubeGeometry(rib, 1, 0.013, 5, false)));
  }
  const flIronGeo = safeMerge(flIronParts) ?? new THREE.BoxGeometry(0.2, 0.3, 0.2);

  const flGlassGeo = new THREE.CylinderGeometry(0.175, 0.122, 0.33, 6);
  flGlassGeo.translate(0, 0.015, 0);

  const applyLampMotionOnBeforeCompile = <T extends THREE.Material>(mat: T, cacheKey: string): T => {
    mat.customProgramCacheKey = () => cacheKey;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = lampUniforms.uTime;
      shader.vertexShader =
        `uniform float uTime;\n` +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `vec4 mvPosition = vec4( transformed, 1.0 );
           #ifdef USE_INSTANCING
             mvPosition = instanceMatrix * mvPosition;
             vec3 lOrig = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
             float lPh = lOrig.x * 1.13 + lOrig.z * 0.91;
             mvPosition.y += sin(uTime * 0.88 + lPh) * 0.22;
             mvPosition.x += cos(uTime * 0.62 + lPh) * 0.055;
             mvPosition.z += sin(uTime * 0.53 + lPh * 1.37) * 0.04;
           #endif
           mvPosition = modelViewMatrix * mvPosition;
           gl_Position = projectionMatrix * mvPosition;`,
        );
    };
    return mat;
  };

  const floatingLampBrassMat = applyLampMotionOnBeforeCompile(brassMat.clone(), 'floating_lamp_brass');
  const floatingLampIronMat = applyLampMotionOnBeforeCompile(ironMat.clone(), 'floating_lamp_iron');
  const floatingLampGlassMat = applyLampMotionOnBeforeCompile(lanternGlassMat.clone(), 'floating_lamp_glass');

  const floatingLampBrassMesh = new THREE.InstancedMesh(flBrassGeo, floatingLampBrassMat, FLOATING_LAMP_COUNT);
  const floatingLampIronMesh = new THREE.InstancedMesh(flIronGeo, floatingLampIronMat, FLOATING_LAMP_COUNT);
  const floatingLampGlassMesh = new THREE.InstancedMesh(flGlassGeo, floatingLampGlassMat, FLOATING_LAMP_COUNT);
  floatingLampGlassMesh.renderOrder = 8;

  const flFlameMat = createConvectionFlameMaterial(lampUniforms, 0.88, 0.22, 0.055, 0.04, 1.35);
  const floatingLampFlamesMesh = new THREE.InstancedMesh(flameCoreGeo, flFlameMat, FLOATING_LAMP_COUNT);
  floatingLampFlamesMesh.renderOrder = 11;

  const flHaloGeo = new THREE.PlaneGeometry(1.45, 1.55);
  const flHaloMat = createBillboardCoronaMaterial(lampUniforms, 0.88, 0.22, 0.055, 0.04, 0.52, 0.42);
  const floatingLampHalosMesh = new THREE.InstancedMesh(flHaloGeo, flHaloMat, FLOATING_LAMP_COUNT);
  floatingLampHalosMesh.renderOrder = 12;

  [
    floatingLampBrassMesh,
    floatingLampIronMesh,
    floatingLampGlassMesh,
    floatingLampFlamesMesh,
    floatingLampHalosMesh,
  ].forEach((m) => {
    m.frustumCulled = false;
  });

  floatingLampSpecs.forEach(([lx, ly, lz, sc], idx) => {
    dummy.position.set(lx, ly, lz);
    dummy.rotation.set(0, idx * 0.55, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    floatingLampBrassMesh.setMatrixAt(idx, dummy.matrix);
    floatingLampIronMesh.setMatrixAt(idx, dummy.matrix);
    floatingLampGlassMesh.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(lx, ly - 0.1 * sc, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(sc * 1.48);
    dummy.updateMatrix();
    floatingLampFlamesMesh.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(lx, ly + 0.02 * sc, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    floatingLampHalosMesh.setMatrixAt(idx, dummy.matrix);
  });
  floatingLampBrassMesh.instanceMatrix.needsUpdate = true;
  floatingLampIronMesh.instanceMatrix.needsUpdate = true;
  floatingLampGlassMesh.instanceMatrix.needsUpdate = true;
  floatingLampFlamesMesh.instanceMatrix.needsUpdate = true;
  floatingLampHalosMesh.instanceMatrix.needsUpdate = true;

  // 6C. Rising Golden Candle & Lamp Canopy Embers (Single GPU Draw Call, 160 particles)
  const EMBER_COUNT = 160;
  const emberPos = new Float32Array(EMBER_COUNT * 3);
  const emberSeed = new Float32Array(EMBER_COUNT * 3);
  for (let i = 0; i < EMBER_COUNT; i++) {
    const isOuter = i >= 120;
    if (isOuter) {
      const lamp = floatingLampSpecs[10 + (i % 6)];
      const a = i * 2.39996;
      const rad = 0.35 + (i % 5) * 0.42;
      emberPos[i * 3] = lamp[0] + Math.cos(a) * rad;
      emberPos[i * 3 + 1] = lamp[1] - 0.3 + ((i * 3) % 7) * 0.2;
      emberPos[i * 3 + 2] = lamp[2] + Math.sin(a) * rad;
    } else {
      const a = i * 2.39996;
      const rad = 7.4 + ((i * 19) % 58) * 0.19;
      emberPos[i * 3] = Math.cos(a) * rad;
      emberPos[i * 3 + 1] = 3.2 + ((i * 13) % 45) * 0.2;
      emberPos[i * 3 + 2] = Math.sin(a) * rad;
    }
    emberSeed[i * 3] = (i * 0.6180339) % 1;
    emberSeed[i * 3 + 1] = ((i * 37) % 100) / 100;
    emberSeed[i * 3 + 2] = ((i * 73) % 100) / 100;
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  emberGeo.setAttribute('aSeed', new THREE.BufferAttribute(emberSeed, 3));
  const emberUniforms = {
    uTime: { value: 0 },
    uNight: { value: 0.35 },
    uPixelRatio: { value: isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75) },
  };
  const emberMat = new THREE.ShaderMaterial({
    uniforms: emberUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uNight;
      uniform float uPixelRatio;
      varying float vLifeAlpha;
      void main() {
        float life = fract(aSeed.x + uTime * (0.042 + aSeed.y * 0.032));
        vec3 p = position;
        p.y += life * 2.35;
        p.x += sin(uTime * 1.15 + aSeed.z * 6.2831 + life * 4.2) * (0.14 + aSeed.y * 0.16);
        p.z += cos(uTime * 0.96 + aSeed.x * 6.2831 + life * 3.8) * (0.14 + aSeed.y * 0.16);
        float fade = sin(life * 3.14159265);
        float twinkle = 0.68 + 0.32 * sin(uTime * 5.8 + aSeed.z * 18.0);
        vLifeAlpha = fade * twinkle * (0.42 + uNight * 0.56);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((1.65 + aSeed.y * 1.65) * uPixelRatio * (190.0 / max(-mv.z, 1.0)) * fade, 1.5, 11.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying float vLifeAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float glow = exp(-d * d * 4.5) * (1.0 - smoothstep(0.65, 1.0, d));
        float a = glow * vLifeAlpha;
        if (a < 0.01) discard;
        vec3 col = mix(vec3(1.0, 0.58, 0.14), vec3(1.0, 0.94, 0.72), glow);
        gl_FragColor = vec4(col * a * 1.35, a);
      }
    `,
  });
  const candleEmbersMesh = new THREE.Points(emberGeo, emberMat);
  candleEmbersMesh.name = 'CandleEmbers';
  candleEmbersMesh.frustumCulled = false;
  candleEmbersMesh.renderOrder = 12;

  // 7. Rich Master Botanist Workbench Props (10x Sculpted Multi-Part Instruments & Curiosities)
  const benchBrassGeos: THREE.BufferGeometry[] = [];
  const benchSteelMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#c2c7ca'),
    roughnessMap: textures.metalRoughness,
    normalMap: textures.metalNormal,
    normalScale: new THREE.Vector2(0.25, 0.25),
    roughness: 0.45,
    metalness: 0.92,
    envMapIntensity: 1.5,
  });

  // 7A-pre. Forest-Green Bridle Leather Botanist Blotter Mat with Brass Corner Caps at (-10.65, 0.007, -0.45)
  const blotterX = -10.65;
  const blotterZ = -0.45;
  const blotterRot = 0.08;
  const blotterW = 3.1;
  const blotterD = 2.75;
  const blotterGeo = new THREE.BoxGeometry(blotterW, 0.014, blotterD);
  blotterGeo.rotateY(blotterRot);
  const blotterMat = new THREE.MeshStandardMaterial({
    map: textures.blotterAlbedo,
    normalMap: textures.blotterNormal,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.86,
    metalness: 0.02,
    envMapIntensity: 0.16,
  });
  const blotterMesh = new THREE.Mesh(blotterGeo, blotterMat);
  blotterMesh.position.set(blotterX, 0.007, blotterZ);
  blotterMesh.receiveShadow = true;
  root.add(blotterMesh);

  const cosB = Math.cos(blotterRot);
  const sinB = Math.sin(blotterRot);
  [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ].forEach(([sx, sz]) => {
    const cap = new THREE.BoxGeometry(0.16, 0.018, 0.16);
    cap.rotateY(blotterRot);
    const lx = sx * (blotterW * 0.5 - 0.072);
    const lz = sz * (blotterD * 0.5 - 0.072);
    cap.translate(blotterX + lx * cosB + lz * sinB, 0.009, blotterZ - lx * sinB + lz * cosB);
    benchBrassGeos.push(normalizeForMerge(cap));
  });

  // 7A-lamp. Articulated Brass & Emerald Cased-Glass Banker's Herbology Lamp at (-11.85, 0, -1.95)
  const lampPos = new THREE.Vector3(-11.85, 0, -1.95);
  attachPropShadow(root, textures, lampPos.x, lampPos.z, 0.45, 0.48);

  const lampBasePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.25, 0.0),
    new THREE.Vector2(0.245, 0.026),
    new THREE.Vector2(0.215, 0.048),
    new THREE.Vector2(0.19, 0.068),
    new THREE.Vector2(0.125, 0.092),
    new THREE.Vector2(0.078, 0.125),
    new THREE.Vector2(0.054, 0.165),
    new THREE.Vector2(0.064, 0.185),
    new THREE.Vector2(0.0, 0.195),
  ];
  const lampBaseGeo = new THREE.LatheGeometry(lampBasePts, 24);
  lampBaseGeo.translate(lampPos.x, 0, lampPos.z);
  benchBrassGeos.push(normalizeForMerge(lampBaseGeo));

  // Rotary toggle switch pin on lamp plinth
  const lampSwitch = new THREE.CylinderGeometry(0.014, 0.014, 0.045, 8);
  lampSwitch.rotateZ(0.45);
  lampSwitch.translate(lampPos.x + 0.14, 0.088, lampPos.z + 0.09);
  benchBrassGeos.push(normalizeForMerge(lampSwitch));

  const lampNeckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(lampPos.x, 0.18, lampPos.z),
    new THREE.Vector3(lampPos.x - 0.07, 0.52, lampPos.z - 0.05),
    new THREE.Vector3(lampPos.x + 0.04, 0.84, lampPos.z + 0.04),
    new THREE.Vector3(lampPos.x + 0.24, 0.94, lampPos.z + 0.19),
    new THREE.Vector3(lampPos.x + 0.36, 0.86, lampPos.z + 0.29),
  ]);
  benchBrassGeos.push(normalizeForMerge(new THREE.TubeGeometry(lampNeckCurve, 18, 0.02, 8, false)));

  // Knuckle hinge collar & shade yoke bracket
  const knuckle = new THREE.CylinderGeometry(0.036, 0.036, 0.052, 12);
  knuckle.rotateX(Math.PI / 2);
  knuckle.rotateY(0.68);
  knuckle.translate(lampPos.x + 0.24, 0.94, lampPos.z + 0.19);
  benchBrassGeos.push(normalizeForMerge(knuckle));

  const shadeCenter = new THREE.Vector3(lampPos.x + 0.36, 0.83, lampPos.z + 0.3);
  const shadeYaw = 0.68;
  const shadeGeo = new THREE.CylinderGeometry(0.185, 0.235, 0.44, 16, 1, true, 0, Math.PI * 1.15);
  shadeGeo.rotateZ(Math.PI / 2);
  shadeGeo.rotateY(shadeYaw);
  shadeGeo.translate(shadeCenter.x, shadeCenter.y, shadeCenter.z);
  const emeraldShadeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#185e3e'),
    emissive: new THREE.Color('#18683c'),
    emissiveIntensity: 0.44,
    roughness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    side: THREE.FrontSide,
    envMapIntensity: 1.4,
  });
  const shadeMesh = new THREE.Mesh(shadeGeo, emeraldShadeMat);
  shadeMesh.castShadow = true;
  root.add(shadeMesh);

  // Inner milk-glass white reflective shade lining
  const innerShadeGeo = new THREE.CylinderGeometry(0.178, 0.228, 0.436, 16, 1, true, 0, Math.PI * 1.15);
  innerShadeGeo.rotateZ(Math.PI / 2);
  innerShadeGeo.rotateY(shadeYaw);
  innerShadeGeo.translate(shadeCenter.x, shadeCenter.y, shadeCenter.z);
  const milkGlassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f7f0dc'),
    emissive: new THREE.Color('#ffcf86'),
    emissiveIntensity: 0.68,
    roughness: 0.28,
    side: THREE.BackSide,
  });
  root.add(new THREE.Mesh(innerShadeGeo, milkGlassMat));

  // Brass end-cap plates + finials gripping the cased-glass shade
  [-0.225, 0.225].forEach((endOff) => {
    const cap = new THREE.CylinderGeometry(0.032, 0.032, 0.025, 10);
    cap.rotateZ(Math.PI / 2);
    cap.rotateY(shadeYaw);
    cap.translate(
      shadeCenter.x + Math.cos(shadeYaw) * endOff,
      shadeCenter.y + 0.02,
      shadeCenter.z - Math.sin(shadeYaw) * endOff,
    );
    benchBrassGeos.push(normalizeForMerge(cap));
  });

  // Frosted teardrop Edison bulb + brass pull-chain & acorn tassel
  const bulbPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.028, 0.01),
    new THREE.Vector2(0.058, 0.045),
    new THREE.Vector2(0.046, 0.095),
    new THREE.Vector2(0.022, 0.128),
    new THREE.Vector2(0.0, 0.132),
  ];
  const bulbGeo = new THREE.LatheGeometry(bulbPts, 12);
  bulbGeo.rotateX(Math.PI);
  bulbGeo.translate(shadeCenter.x, shadeCenter.y + 0.03, shadeCenter.z);
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fff0c6'),
    emissive: new THREE.Color('#ffbe5e'),
    emissiveIntensity: 2.35,
    roughness: 0.18,
  });
  root.add(new THREE.Mesh(bulbGeo, lampBulbMat));

  const pullChain = new THREE.CylinderGeometry(0.004, 0.004, 0.24, 5);
  pullChain.translate(shadeCenter.x - 0.08, shadeCenter.y - 0.14, shadeCenter.z - 0.04);
  benchBrassGeos.push(normalizeForMerge(pullChain));
  const acornFinial = new THREE.SphereGeometry(0.016, 8, 6);
  acornFinial.scale(0.85, 1.35, 0.85);
  acornFinial.translate(shadeCenter.x - 0.08, shadeCenter.y - 0.265, shadeCenter.z - 0.04);
  benchBrassGeos.push(normalizeForMerge(acornFinial));

  const deskLampLight = new THREE.PointLight('#ffbe6b', 0.85, 7.5, 1.6);
  deskLampLight.position.set(lampPos.x + 0.42, 0.68, lampPos.z + 0.36);
  root.add(deskLampLight);

  // 7A. Ribbed Emerald-Glass & Aged Brass Plant Mister with Internal Water & Trigger at (-10.1, 0, 1.85)
  const misterPos = new THREE.Vector3(-10.1, 0, 1.85);
  attachPropShadow(root, textures, misterPos.x, misterPos.z, 0.45, 0.46);
  const bottlePts = [
    new THREE.Vector2(0.0, 0.012),
    new THREE.Vector2(0.165, 0.012),
    new THREE.Vector2(0.228, 0.065),
    new THREE.Vector2(0.238, 0.15),
    new THREE.Vector2(0.222, 0.21),
    new THREE.Vector2(0.232, 0.27),
    new THREE.Vector2(0.185, 0.41),
    new THREE.Vector2(0.085, 0.48),
    new THREE.Vector2(0.085, 0.54),
  ];
  const bottleGeo = new THREE.LatheGeometry(bottlePts, 24);
  bottleGeo.translate(misterPos.x, 0, misterPos.z);
  const bottleMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#20543f'),
    roughness: 0.06,
    metalness: 0.04,
    transparent: true,
    opacity: 0.8,
    ior: 1.52,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 2.2,
  });
  const bottleMesh = new THREE.Mesh(bottleGeo, bottleMat);
  bottleMesh.castShadow = true;
  root.add(bottleMesh);

  // Brass base foot ring + internal clear mist-water volume
  const misterFootRing = new THREE.TorusGeometry(0.168, 0.012, 8, 22);
  misterFootRing.rotateX(Math.PI / 2);
  misterFootRing.translate(misterPos.x, 0.012, misterPos.z);
  benchBrassGeos.push(normalizeForMerge(misterFootRing));

  const misterWaterGeo = new THREE.CylinderGeometry(0.185, 0.205, 0.24, 18);
  misterWaterGeo.translate(misterPos.x, 0.15, misterPos.z);
  const misterWaterMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#478f78'),
    roughness: 0.08,
    transparent: true,
    opacity: 0.55,
    envMapIntensity: 1.4,
  });
  root.add(new THREE.Mesh(misterWaterGeo, misterWaterMat));

  const pumpPts = [
    new THREE.Vector2(0.0, 0.525),
    new THREE.Vector2(0.098, 0.525),
    new THREE.Vector2(0.098, 0.58),
    new THREE.Vector2(0.105, 0.595),
    new THREE.Vector2(0.088, 0.615),
    new THREE.Vector2(0.056, 0.64),
    new THREE.Vector2(0.058, 0.715),
    new THREE.Vector2(0.072, 0.728),
    new THREE.Vector2(0.0, 0.735),
  ];
  const pumpGeo = new THREE.LatheGeometry(pumpPts, 18);
  pumpGeo.translate(misterPos.x, 0, misterPos.z);
  benchBrassGeos.push(normalizeForMerge(pumpGeo));

  const nozzleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(misterPos.x, 0.665, misterPos.z),
    new THREE.Vector3(misterPos.x + 0.14, 0.695, misterPos.z - 0.045),
    new THREE.Vector3(misterPos.x + 0.24, 0.655, misterPos.z - 0.08),
  ]);
  benchBrassGeos.push(normalizeForMerge(new THREE.TubeGeometry(nozzleCurve, 12, 0.015, 8, false)));

  const misterTip = new THREE.ConeGeometry(0.022, 0.036, 10);
  misterTip.rotateZ(-Math.PI * 0.55);
  misterTip.rotateY(0.32);
  misterTip.translate(misterPos.x + 0.245, 0.653, misterPos.z - 0.082);
  benchBrassGeos.push(normalizeForMerge(misterTip));

  const triggerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(misterPos.x - 0.04, 0.65, misterPos.z + 0.02),
    new THREE.Vector3(misterPos.x - 0.14, 0.64, misterPos.z + 0.055),
    new THREE.Vector3(misterPos.x - 0.17, 0.54, misterPos.z + 0.065),
  ]);
  benchBrassGeos.push(normalizeForMerge(new THREE.TubeGeometry(triggerCurve, 10, 0.011, 6, false)));

  // 7B. Stack of 3 Raised-Hub Leather Grimoires + Curved Open Botanical Field Journal + Octagonal Inkwell
  const stackX = -11.25;
  const stackZ = -1.05;
  attachPropShadow(root, textures, stackX, stackZ, 0.74, 0.48);
  const pageMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d8c89e'),
    roughness: 0.88,
    envMapIntensity: 0.22,
  });
  const bookSpecs = [
    { y: 0.014, w: 0.84, h: 0.098, d: 0.64, rot: 0.18, col: '#4e1f1c' },
    { y: 0.112, w: 0.76, h: 0.09, d: 0.58, rot: 0.34, col: '#1c3e29' },
    { y: 0.202, w: 0.68, h: 0.082, d: 0.52, rot: 0.05, col: '#26324d' },
  ];
  const pageGeos: THREE.BufferGeometry[] = [];
  bookSpecs.forEach((b) => {
    const cy = b.y + b.h * 0.5;
    const coverMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(b.col),
      normalMap: textures.blotterNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.78,
      envMapIntensity: 0.28,
    });
    const coverParts: THREE.BufferGeometry[] = [];
    // Bottom & top overhanging leather boards + rounded spine
    const botBoard = new THREE.BoxGeometry(b.w, 0.014, b.d);
    botBoard.translate(0, -b.h * 0.5 + 0.007, 0);
    coverParts.push(normalizeForMerge(botBoard));
    const topBoard = new THREE.BoxGeometry(b.w, 0.014, b.d);
    topBoard.translate(0, b.h * 0.5 - 0.007, 0);
    coverParts.push(normalizeForMerge(topBoard));
    const spine = new THREE.CylinderGeometry(b.h * 0.5, b.h * 0.5, b.d, 10, 1, false, Math.PI, Math.PI);
    spine.rotateX(Math.PI / 2);
    spine.translate(-b.w * 0.5 + 0.015, 0, 0);
    coverParts.push(normalizeForMerge(spine));

    // 4 raised leather spine ribs
    [-0.18, -0.06, 0.06, 0.18].forEach((rz) => {
      const rib = new THREE.TorusGeometry(b.h * 0.52, 0.008, 6, 10, Math.PI);
      rib.rotateY(-Math.PI / 2);
      rib.translate(-b.w * 0.5 + 0.015, 0, rz * (b.d / 0.6));
      coverParts.push(normalizeForMerge(rib));
    });

    const mergedBookCover = safeMerge(coverParts);
    if (mergedBookCover) {
      mergedBookCover.rotateY(b.rot);
      mergedBookCover.translate(stackX, cy, stackZ);
      const bm = new THREE.Mesh(mergedBookCover, coverMat);
      bm.castShadow = true;
      bm.receiveShadow = true;
      root.add(bm);
    }

    // Recessed gilded page block
    const pages = new THREE.BoxGeometry(b.w * 0.93, b.h * 0.74, b.d * 0.93);
    pages.translate(0.015, 0, 0);
    pages.rotateY(b.rot);
    pages.translate(stackX, cy, stackZ);
    pageGeos.push(normalizeForMerge(pages));

    // Brass corner bosses on the top board
    [-1, 1].forEach((cz) => {
      const boss = new THREE.BoxGeometry(0.065, 0.018, 0.065);
      boss.translate(b.w * 0.5 - 0.032, b.h * 0.5 - 0.007, cz * (b.d * 0.5 - 0.032));
      boss.rotateY(b.rot);
      boss.translate(stackX, cy, stackZ);
      benchBrassGeos.push(normalizeForMerge(boss));
    });
  });
  const mergedPages = safeMerge(pageGeos);
  if (mergedPages) root.add(new THREE.Mesh(mergedPages, pageMat));

  // Brass fore-edge clasp on top grimoire + draped silk ribbon bookmark
  const bookClasp = new THREE.BoxGeometry(0.025, 0.068, 0.06);
  bookClasp.rotateY(0.05);
  bookClasp.translate(stackX + 0.34, 0.243, stackZ);
  benchBrassGeos.push(normalizeForMerge(bookClasp));

  const ribbonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(stackX + 0.17, 0.25, stackZ),
    new THREE.Vector3(stackX + 0.33, 0.245, stackZ + 0.16),
    new THREE.Vector3(stackX + 0.37, 0.12, stackZ + 0.26),
    new THREE.Vector3(stackX + 0.4, 0.022, stackZ + 0.38),
  ]);
  const ribbonMesh = new THREE.Mesh(
    new THREE.TubeGeometry(ribbonCurve, 14, 0.014, 4, false),
    new THREE.MeshStandardMaterial({ color: '#861920', roughness: 0.82 }),
  );
  ribbonMesh.castShadow = true;
  root.add(ribbonMesh);

  // Open Botanical Field Journal with Sculpted Arched Page Spreads at (-10.3, 0.018, -1.55)
  const jPos = new THREE.Vector3(-10.3, 0.018, -1.55);
  const jRot = -0.28;
  const jCover = new THREE.BoxGeometry(0.88, 0.018, 0.58);
  jCover.rotateY(jRot);
  jCover.translate(jPos.x, jPos.y, jPos.z);
  const jCoverMat = new THREE.MeshStandardMaterial({
    color: '#342317',
    normalMap: textures.blotterNormal,
    roughness: 0.82,
    envMapIntensity: 0.22,
  });
  root.add(new THREE.Mesh(jCover, jCoverMat));

  const jSpreadGeo = new THREE.BoxGeometry(0.82, 0.026, 0.52, 16, 1, 2);
  const jPosAttr = jSpreadGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < jPosAttr.count; i++) {
    const px = jPosAttr.getX(i);
    const py = jPosAttr.getY(i);
    if (py > 0) {
      const sideX = Math.abs(px) / 0.41;
      const arch = Math.sin(sideX * Math.PI) * 0.026;
      const gutterDip = (1 - Math.min(1, sideX * 4.5)) * -0.012;
      jPosAttr.setY(i, py + arch + gutterDip);
    }
  }
  jSpreadGeo.computeVertexNormals();
  jSpreadGeo.rotateY(jRot);
  jSpreadGeo.translate(jPos.x, jPos.y + 0.018, jPos.z);
  const jSpreadMat = new THREE.MeshStandardMaterial({
    map: textures.journalOpenAlbedo,
    roughness: 0.9,
    envMapIntensity: 0.18,
  });
  const jSpreadMesh = new THREE.Mesh(jSpreadGeo, jSpreadMat);
  jSpreadMesh.castShadow = true;
  jSpreadMesh.receiveShadow = true;
  root.add(jSpreadMesh);

  // Octagonal Crystal & Brass Inkwell + Engraved Dip Pen at (-9.55, 0.014, -1.45)
  const inkPos = new THREE.Vector3(-9.55, 0.014, -1.45);
  const inkBody = new THREE.CylinderGeometry(0.048, 0.068, 0.082, 8);
  inkBody.translate(inkPos.x, inkPos.y + 0.041, inkPos.z);
  const inkGlassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#27323f'),
    roughness: 0.06,
    metalness: 0.05,
    transparent: true,
    opacity: 0.86,
    clearcoat: 1.0,
    envMapIntensity: 1.9,
  });
  root.add(new THREE.Mesh(inkBody, inkGlassMat));

  const inkCollar = new THREE.CylinderGeometry(0.032, 0.036, 0.024, 10);
  inkCollar.translate(inkPos.x, inkPos.y + 0.088, inkPos.z);
  benchBrassGeos.push(normalizeForMerge(inkCollar));
  const inkFlipLid = new THREE.CylinderGeometry(0.032, 0.032, 0.012, 10);
  inkFlipLid.rotateZ(1.05);
  inkFlipLid.translate(inkPos.x - 0.032, inkPos.y + 0.115, inkPos.z);
  benchBrassGeos.push(normalizeForMerge(inkFlipLid));

  // Turned dark-wood calligraphy dip pen with gold nib resting across brass pen stand
  const penHandle = new THREE.CylinderGeometry(0.0085, 0.004, 0.25, 8);
  penHandle.rotateZ(Math.PI / 2 - 0.08);
  penHandle.rotateY(0.35);
  penHandle.translate(inkPos.x - 0.16, 0.036, inkPos.z + 0.12);
  const phMesh = new THREE.Mesh(penHandle, darkTrimWoodMat);
  phMesh.castShadow = true;
  root.add(phMesh);

  const penNib = new THREE.ConeGeometry(0.008, 0.045, 4);
  penNib.rotateZ(-Math.PI / 2 + 0.08);
  penNib.rotateY(0.35);
  penNib.translate(inkPos.x - 0.025, 0.024, inkPos.z + 0.072);
  benchBrassGeos.push(normalizeForMerge(penNib));

  // 7C. Botanical Parchment Scroll with Rolled Curls, Turned Dowels & Brass Magnifying Loupe
  const scrollCenter = new THREE.Vector3(-9.95, 0.022, 0.15);
  const scrollRot = 0.24;
  const scrollGeo = new THREE.PlaneGeometry(0.72, 0.56, 12, 2);
  scrollGeo.rotateX(-Math.PI / 2);
  const sPosAttr = scrollGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sPosAttr.count; i++) {
    const px = sPosAttr.getX(i);
    sPosAttr.setY(i, Math.pow(Math.abs(px) / 0.36, 2.2) * 0.012);
  }
  scrollGeo.computeVertexNormals();
  scrollGeo.rotateY(scrollRot);
  const scrollMat = new THREE.MeshStandardMaterial({
    map: textures.parchmentAlbedo,
    roughness: 0.9,
    envMapIntensity: 0.2,
    side: THREE.DoubleSide,
  });
  const scrollMesh = new THREE.Mesh(scrollGeo, scrollMat);
  scrollMesh.position.copy(scrollCenter);
  scrollMesh.receiveShadow = true;
  root.add(scrollMesh);

  const dowelGeos: THREE.BufferGeometry[] = [];
  const scrollRollMat = new THREE.MeshStandardMaterial({ color: '#d7c398', roughness: 0.9, envMapIntensity: 0.18 });
  [-0.36, 0.36].forEach((dx) => {
    const wx = scrollCenter.x + Math.cos(-scrollRot) * dx;
    const wz = scrollCenter.z + Math.sin(-scrollRot) * dx;
    // Rolled paper scroll curl wrapping each dowel
    const paperRoll = new THREE.CylinderGeometry(0.036, 0.036, 0.56, 12);
    paperRoll.rotateX(Math.PI / 2);
    paperRoll.rotateY(scrollRot);
    paperRoll.translate(wx, 0.044, wz);
    const prMesh = new THREE.Mesh(paperRoll, scrollRollMat);
    prMesh.castShadow = true;
    root.add(prMesh);

    const dowel = new THREE.CylinderGeometry(0.022, 0.022, 0.68, 10);
    dowel.rotateX(Math.PI / 2);
    dowel.rotateY(scrollRot);
    dowel.translate(wx, 0.044, wz);
    dowelGeos.push(normalizeForMerge(dowel));

    [-0.35, 0.35].forEach((endZ) => {
      const finial = new THREE.SphereGeometry(0.028, 10, 8);
      finial.translate(
        wx - Math.sin(-scrollRot) * endZ,
        0.044,
        wz + Math.cos(-scrollRot) * endZ,
      );
      benchBrassGeos.push(normalizeForMerge(finial));
    });
  });
  const mergedDowels = safeMerge(dowelGeos);
  if (mergedDowels) {
    const dm = new THREE.Mesh(mergedDowels, walnutMat);
    dm.castShadow = true;
    root.add(dm);
  }

  // Brass Botanist Magnifying Loupe with Double Bezel, Biconvex Lens & Turned Handle at (-9.65, 0.032, 0.6)
  const loupeX = -9.65;
  const loupeZ = 0.6;
  const loupeRing = new THREE.TorusGeometry(0.09, 0.014, 10, 24);
  loupeRing.rotateX(Math.PI / 2);
  loupeRing.translate(loupeX, 0.032, loupeZ);
  benchBrassGeos.push(normalizeForMerge(loupeRing));
  const loupeInnerRing = new THREE.TorusGeometry(0.082, 0.006, 8, 22);
  loupeInnerRing.rotateX(Math.PI / 2);
  loupeInnerRing.translate(loupeX, 0.04, loupeZ);
  benchBrassGeos.push(normalizeForMerge(loupeInnerRing));

  const loupeLens = new THREE.SphereGeometry(0.084, 18, 12);
  loupeLens.scale(1, 0.14, 1);
  loupeLens.translate(loupeX, 0.032, loupeZ);
  const loupeLensMesh = new THREE.Mesh(loupeLens, clocheGlassMat);
  loupeLensMesh.renderOrder = 8;
  root.add(loupeLensMesh);

  const loupeFerrule = new THREE.CylinderGeometry(0.017, 0.014, 0.045, 10);
  loupeFerrule.rotateZ(Math.PI / 2);
  loupeFerrule.rotateY(-0.5);
  loupeFerrule.translate(loupeX + 0.1, 0.032, loupeZ + 0.055);
  benchBrassGeos.push(normalizeForMerge(loupeFerrule));

  const loupeHandle = new THREE.CylinderGeometry(0.015, 0.02, 0.18, 10);
  loupeHandle.rotateZ(Math.PI / 2);
  loupeHandle.rotateY(-0.5);
  loupeHandle.translate(loupeX + 0.19, 0.032, loupeZ + 0.105);
  const lhMesh = new THREE.Mesh(loupeHandle, darkTrimWoodMat);
  lhMesh.castShadow = true;
  root.add(lhMesh);

  const loupePommel = new THREE.SphereGeometry(0.022, 10, 8);
  loupePommel.translate(loupeX + 0.27, 0.032, loupeZ + 0.15);
  benchBrassGeos.push(normalizeForMerge(loupePommel));

  // 7D. Sculpted Lathe Apothecary Potion Flasks with Inner Elixir, Corks & Dripped Wax Seals
  const corkGeos: THREE.BufferGeometry[] = [];
  const waxSealMat = new THREE.MeshStandardMaterial({ color: '#7d161b', roughness: 0.45 });
  const corkMat = new THREE.MeshStandardMaterial({ color: '#8f6942', roughness: 0.92 });
  const vialSpecs = [
    { x: -11.55, z: 0.48, col: '#2fb888', shape: 'round' as const, h: 0.34 },
    { x: -11.35, z: 0.78, col: '#e2983b', shape: 'taper' as const, h: 0.3 },
    { x: -11.65, z: 0.95, col: '#7c6ae6', shape: 'phial' as const, h: 0.36 },
  ];
  vialSpecs.forEach((v) => {
    attachPropShadow(root, textures, v.x, v.z, 0.18, 0.4);
    const pts =
      v.shape === 'round'
        ? [
            new THREE.Vector2(0.0, 0.014),
            new THREE.Vector2(0.055, 0.014),
            new THREE.Vector2(0.088, 0.09),
            new THREE.Vector2(0.082, 0.175),
            new THREE.Vector2(0.032, 0.24),
            new THREE.Vector2(0.03, 0.31),
            new THREE.Vector2(0.044, 0.325),
            new THREE.Vector2(0.034, 0.33),
          ]
        : v.shape === 'taper'
          ? [
              new THREE.Vector2(0.0, 0.014),
              new THREE.Vector2(0.072, 0.014),
              new THREE.Vector2(0.068, 0.13),
              new THREE.Vector2(0.028, 0.24),
              new THREE.Vector2(0.028, 0.28),
              new THREE.Vector2(0.039, 0.295),
              new THREE.Vector2(0.03, 0.3),
            ]
          : [
              new THREE.Vector2(0.0, 0.014),
              new THREE.Vector2(0.048, 0.014),
              new THREE.Vector2(0.052, 0.23),
              new THREE.Vector2(0.026, 0.28),
              new THREE.Vector2(0.026, 0.34),
              new THREE.Vector2(0.038, 0.355),
              new THREE.Vector2(0.028, 0.36),
            ];
    const outerGlassGeo = new THREE.LatheGeometry(pts, 18);
    outerGlassGeo.translate(v.x, 0, v.z);
    const vm = new THREE.Mesh(outerGlassGeo, clocheGlassMat);
    vm.renderOrder = 8;
    root.add(vm);

    // Glowing inner elixir core
    const liqGeo =
      v.shape === 'round'
        ? new THREE.SphereGeometry(0.068, 12, 10)
        : new THREE.CylinderGeometry(0.028, 0.054, v.h * 0.56, 12);
    const liqMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(v.col),
      emissive: new THREE.Color(v.col),
      emissiveIntensity: 0.72,
      roughness: 0.2,
      transparent: true,
      opacity: 0.9,
    });
    const lm = new THREE.Mesh(liqGeo, liqMat);
    lm.position.set(v.x, v.shape === 'round' ? 0.115 : v.h * 0.32 + 0.02, v.z);
    root.add(lm);

    const cork = new THREE.CylinderGeometry(0.031, 0.022, 0.058, 10);
    cork.translate(v.x, v.h + 0.02, v.z);
    corkGeos.push(normalizeForMerge(cork));

    const sealCap = new THREE.CylinderGeometry(0.036, 0.033, 0.018, 10);
    sealCap.translate(v.x, v.h + 0.046, v.z);
    const sm = new THREE.Mesh(sealCap, waxSealMat);
    root.add(sm);
  });
  const mergedCorks = safeMerge(corkGeos);
  if (mergedCorks) root.add(new THREE.Mesh(mergedCorks, corkMat));

  // Hollowed Lathe Stone Mortar & Ergonomic Pestle with Crushed Herbs at (-9.6, 0, -2.25)
  const mortarX = -9.6;
  const mortarZ = -2.25;
  attachPropShadow(root, textures, mortarX, mortarZ, 0.34, 0.44);
  const mortarPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.14, 0.0),
    new THREE.Vector2(0.13, 0.035),
    new THREE.Vector2(0.175, 0.11),
    new THREE.Vector2(0.215, 0.185),
    new THREE.Vector2(0.228, 0.215),
    new THREE.Vector2(0.188, 0.22),
    new THREE.Vector2(0.162, 0.13),
    new THREE.Vector2(0.095, 0.068),
    new THREE.Vector2(0.0, 0.058),
  ];
  const mortarGeo = new THREE.LatheGeometry(mortarPts, 22);
  mortarGeo.translate(mortarX, 0, mortarZ);

  const pestlePts = [
    new THREE.Vector2(0.0, -0.14),
    new THREE.Vector2(0.042, -0.11),
    new THREE.Vector2(0.038, -0.05),
    new THREE.Vector2(0.024, 0.04),
    new THREE.Vector2(0.032, 0.12),
    new THREE.Vector2(0.0, 0.145),
  ];
  const pestleGeo = new THREE.LatheGeometry(pestlePts, 14);
  pestleGeo.rotateZ(0.62);
  pestleGeo.translate(mortarX + 0.07, 0.19, mortarZ + 0.02);
  const mergedMortar = safeMerge([normalizeForMerge(mortarGeo), normalizeForMerge(pestleGeo)]);
  if (mergedMortar) {
    const mm = new THREE.Mesh(mergedMortar, stoneWallMat);
    mm.castShadow = true;
    mm.receiveShadow = true;
    root.add(mm);
  }
  const crushedHerbGeo = new THREE.SphereGeometry(0.115, 12, 6);
  crushedHerbGeo.scale(1, 0.28, 1);
  crushedHerbGeo.translate(mortarX, 0.088, mortarZ);
  root.add(new THREE.Mesh(crushedHerbGeo, ivyMat));

  // 7E. Right Side: Lathe Copper-Brass Watering Can + Mossy Crystal-Fern Bell-Jar Cloche + Dish + Seedling Flat
  const canPos = new THREE.Vector3(10.45, 0, -0.35);
  attachPropShadow(root, textures, canPos.x, canPos.z, 0.56, 0.48);
  const canPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.275, 0.0),
    new THREE.Vector2(0.282, 0.025),
    new THREE.Vector2(0.265, 0.04),
    new THREE.Vector2(0.245, 0.23),
    new THREE.Vector2(0.254, 0.245),
    new THREE.Vector2(0.222, 0.44),
    new THREE.Vector2(0.232, 0.465),
    new THREE.Vector2(0.195, 0.465),
    new THREE.Vector2(0.185, 0.42),
  ];
  const canBody = new THREE.LatheGeometry(canPts, 22);
  canBody.translate(canPos.x, 0, canPos.z);
  benchBrassGeos.push(normalizeForMerge(canBody));

  // Half-dome splash hood over front opening of watering can
  const splashHood = new THREE.CylinderGeometry(0.215, 0.22, 0.016, 16, 1, false, 0, Math.PI);
  splashHood.rotateY(-Math.PI * 0.65);
  splashHood.translate(canPos.x, 0.455, canPos.z);
  benchBrassGeos.push(normalizeForMerge(splashHood));

  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(canPos.x - 0.22, 0.09, canPos.z + 0.05),
    new THREE.Vector3(canPos.x - 0.42, 0.24, canPos.z + 0.11),
    new THREE.Vector3(canPos.x - 0.58, 0.43, canPos.z + 0.16),
  ]);
  benchBrassGeos.push(normalizeForMerge(new THREE.TubeGeometry(spoutCurve, 14, 0.024, 8, false)));

  // Reinforcing cross-strut between watering can neck and spout
  const spoutStrut = new THREE.CylinderGeometry(0.008, 0.008, 0.24, 6);
  spoutStrut.rotateZ(1.18);
  spoutStrut.rotateY(-0.28);
  spoutStrut.translate(canPos.x - 0.34, 0.34, canPos.z + 0.09);
  benchBrassGeos.push(normalizeForMerge(spoutStrut));

  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(canPos.x + 0.06, 0.46, canPos.z - 0.02),
    new THREE.Vector3(canPos.x + 0.26, 0.58, canPos.z - 0.06),
    new THREE.Vector3(canPos.x + 0.44, 0.44, canPos.z - 0.1),
    new THREE.Vector3(canPos.x + 0.41, 0.18, canPos.z - 0.08),
    new THREE.Vector3(canPos.x + 0.24, 0.1, canPos.z - 0.05),
  ]);
  benchBrassGeos.push(normalizeForMerge(new THREE.TubeGeometry(handleCurve, 16, 0.017, 8, false)));

  // Flared lathe brass rose sprinkler head
  const rosePts = [
    new THREE.Vector2(0.022, 0.0),
    new THREE.Vector2(0.032, 0.025),
    new THREE.Vector2(0.068, 0.06),
    new THREE.Vector2(0.072, 0.072),
    new THREE.Vector2(0.0, 0.078),
  ];
  const roseHead = new THREE.LatheGeometry(rosePts, 14);
  roseHead.rotateZ(1.02);
  roseHead.rotateY(-0.25);
  roseHead.translate(canPos.x - 0.58, 0.43, canPos.z + 0.16);
  benchBrassGeos.push(normalizeForMerge(roseHead));

  // Hand-Blown Glass Bell-Jar Cloche at (9.7, 0, -2.55) housing mossy mound & glowing crystal fern
  const clochePos = new THREE.Vector3(9.7, 0, -2.55);
  attachPropShadow(root, textures, clochePos.x, clochePos.z, 0.44, 0.48);
  const clocheBasePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.35, 0.0),
    new THREE.Vector2(0.34, 0.035),
    new THREE.Vector2(0.31, 0.055),
    new THREE.Vector2(0.32, 0.078),
    new THREE.Vector2(0.0, 0.078),
  ];
  const clocheBase = new THREE.LatheGeometry(clocheBasePts, 24);
  clocheBase.translate(clochePos.x, 0, clochePos.z);
  const cbMesh = new THREE.Mesh(clocheBase, darkTrimWoodMat);
  cbMesh.castShadow = true;
  root.add(cbMesh);

  const clocheBrassRim = new THREE.TorusGeometry(0.275, 0.01, 6, 22);
  clocheBrassRim.rotateX(Math.PI / 2);
  clocheBrassRim.translate(clochePos.x, 0.08, clochePos.z);
  benchBrassGeos.push(normalizeForMerge(clocheBrassRim));

  const clocheMoss = new THREE.SphereGeometry(0.24, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  clocheMoss.scale(1, 0.36, 1);
  clocheMoss.translate(clochePos.x, 0.075, clochePos.z);
  root.add(new THREE.Mesh(clocheMoss, ivyMat));

  const clocheSpecimenMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2f9468'),
    emissive: new THREE.Color('#1f8e60'),
    emissiveIntensity: 0.45,
    roughness: 0.38,
  });
  const clocheFronds: THREE.BufferGeometry[] = [];
  for (let f = 0; f < 10; f++) {
    const fa = (f / 10) * Math.PI * 2;
    const reach = f % 2 === 0 ? 0.21 : 0.16;
    const tipY = f % 2 === 0 ? 0.42 : 0.32;
    const fCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(clochePos.x, 0.13, clochePos.z),
      new THREE.Vector3(
        clochePos.x + Math.cos(fa) * reach * 0.55,
        0.13 + tipY * 0.72,
        clochePos.z + Math.sin(fa) * reach * 0.55,
      ),
      new THREE.Vector3(
        clochePos.x + Math.cos(fa) * reach,
        0.13 + tipY * 0.54,
        clochePos.z + Math.sin(fa) * reach,
      ),
    ]);
    clocheFronds.push(normalizeForMerge(new THREE.TubeGeometry(fCurve, 8, 0.012, 5, false)));
  }
  const mergedClocheSpecimen = safeMerge(clocheFronds);
  if (mergedClocheSpecimen) root.add(new THREE.Mesh(mergedClocheSpecimen, clocheSpecimenMat));

  const clocheCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.052, 0),
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffe088'),
      emissive: new THREE.Color('#ffb844'),
      emissiveIntensity: 1.45,
      roughness: 0.18,
    }),
  );
  clocheCore.position.set(clochePos.x, 0.26, clochePos.z);
  root.add(clocheCore);

  // Rolled-lip lathe glass bell dome + turned finial knob
  const clocheGlassPts = [
    new THREE.Vector2(0.285, 0.082),
    new THREE.Vector2(0.262, 0.105),
    new THREE.Vector2(0.262, 0.54),
    new THREE.Vector2(0.225, 0.67),
    new THREE.Vector2(0.13, 0.76),
    new THREE.Vector2(0.0, 0.79),
  ];
  const clocheJarGeo = new THREE.LatheGeometry(clocheGlassPts, 24);
  clocheJarGeo.translate(clochePos.x, 0, clochePos.z);
  const cjMesh = new THREE.Mesh(clocheJarGeo, clocheGlassMat);
  cjMesh.renderOrder = 8;
  root.add(cjMesh);

  const clocheKnob = new THREE.SphereGeometry(0.036, 12, 8);
  clocheKnob.translate(clochePos.x, 0.815, clochePos.z);
  benchBrassGeos.push(normalizeForMerge(clocheKnob));
  const clocheKnobRing = new THREE.TorusGeometry(0.032, 0.007, 6, 14);
  clocheKnobRing.translate(clochePos.x, 0.865, clochePos.z);
  benchBrassGeos.push(normalizeForMerge(clocheKnobRing));

  // Turned Collared Terracotta Bench Pots with Drainage Saucers & Potting Soil
  const benchPots: [number, number, number][] = [
    [10.95, 0.95, 0.25],
    [11.05, -2.65, 0.23],
  ];
  const bPotGeos: THREE.BufferGeometry[] = [];
  const bSoilGeos: THREE.BufferGeometry[] = [];
  const bLeafGeos: THREE.BufferGeometry[] = [];
  benchPots.forEach(([bx, bz, br]) => {
    attachPropShadow(root, textures, bx, bz, br * 1.75, 0.44);
    // Drainage saucer dish
    const saucerPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(br * 0.84, 0.0),
      new THREE.Vector2(br * 0.98, br * 0.22),
      new THREE.Vector2(br * 0.9, br * 0.24),
      new THREE.Vector2(br * 0.78, br * 0.06),
      new THREE.Vector2(0.0, br * 0.06),
    ];
    const saucer = new THREE.LatheGeometry(saucerPts, 16);
    saucer.translate(bx, 0, bz);
    bPotGeos.push(normalizeForMerge(saucer));

    // Collared pot
    const potPts = [
      new THREE.Vector2(0.0, br * 0.06),
      new THREE.Vector2(br * 0.7, br * 0.06),
      new THREE.Vector2(br * 0.94, br * 1.18),
      new THREE.Vector2(br * 1.04, br * 1.24),
      new THREE.Vector2(br * 1.04, br * 1.48),
      new THREE.Vector2(br * 0.92, br * 1.48),
      new THREE.Vector2(br * 0.88, br * 1.3),
    ];
    const p = new THREE.LatheGeometry(potPts, 18);
    p.translate(bx, 0, bz);
    bPotGeos.push(normalizeForMerge(p));

    const potSoil = new THREE.CylinderGeometry(br * 0.87, br * 0.87, 0.03, 14);
    potSoil.translate(bx, br * 1.34, bz);
    bSoilGeos.push(normalizeForMerge(potSoil));

    for (let k = 0; k < 8; k++) {
      const ka = (k / 8) * Math.PI * 2;
      const leaf = new THREE.ConeGeometry(br * 0.36, br * 1.48, 5);
      leaf.scale(1.0, 1.0, 0.42);
      leaf.rotateX(0.54 + (k % 2) * 0.28);
      leaf.rotateY(ka);
      leaf.translate(bx + Math.cos(ka) * br * 0.26, br * 1.66, bz + Math.sin(ka) * br * 0.26);
      bLeafGeos.push(normalizeForMerge(leaf));
    }
  });
  const mergedBPots = safeMerge(bPotGeos);
  if (mergedBPots) {
    const pm = new THREE.Mesh(mergedBPots, terraMat);
    pm.castShadow = true;
    root.add(pm);
  }
  const mergedBLeaves = safeMerge(bLeafGeos);
  if (mergedBLeaves) {
    const lm = new THREE.Mesh(mergedBLeaves, ivyMat);
    lm.castShadow = true;
    root.add(lm);
  }

  // Glazed Stoneware Specimen Dish with River Stones & Emerald Quartz Crystal Cluster at (9.85, 0, 2.05)
  const dishPos = new THREE.Vector3(9.85, 0, 2.05);
  attachPropShadow(root, textures, dishPos.x, dishPos.z, 0.58, 0.46);
  const dishPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.32, 0.0),
    new THREE.Vector2(0.41, 0.062),
    new THREE.Vector2(0.395, 0.078),
    new THREE.Vector2(0.32, 0.03),
    new THREE.Vector2(0.0, 0.028),
  ];
  const dishGeo = new THREE.LatheGeometry(dishPts, 24);
  dishGeo.translate(dishPos.x, 0, dishPos.z);
  const stonewareMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#293632'),
    roughness: 0.24,
    metalness: 0.06,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.85,
  });
  const dishMesh = new THREE.Mesh(dishGeo, stonewareMat);
  dishMesh.castShadow = true;
  dishMesh.receiveShadow = true;
  root.add(dishMesh);

  const spareGeo = new THREE.DodecahedronGeometry(0.075, 1);
  const spareMat = new THREE.MeshStandardMaterial({
    map: textures.stoneAlbedo,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.44,
    metalness: 0.05,
    envMapIntensity: 0.55,
  });
  const spareStones = new THREE.InstancedMesh(spareGeo, spareMat, 5);
  const dObj = new THREE.Object3D();
  const sCol = new THREE.Color();
  const offsets = [
    [-0.12, 0.052, -0.05],
    [0.09, 0.048, 0.08],
    [-0.03, 0.052, 0.12],
    [0.14, 0.048, -0.09],
    [-0.02, 0.088, 0.01],
  ];
  offsets.forEach(([ox, oy, oz], idx) => {
    dObj.position.set(dishPos.x + ox, oy, dishPos.z + oz);
    dObj.rotation.set(idx * 0.9, idx * 1.4, idx * 0.5);
    dObj.scale.set(1.1, 0.62, 0.92);
    dObj.updateMatrix();
    spareStones.setMatrixAt(idx, dObj.matrix);
    sCol.set(idx % 2 === 0 ? '#5d605b' : '#434845');
    spareStones.setColorAt(idx, sCol);
  });
  spareStones.instanceMatrix.needsUpdate = true;
  if (spareStones.instanceColor) spareStones.instanceColor.needsUpdate = true;
  spareStones.castShadow = true;
  root.add(spareStones);

  // Raw glowing quartz crystal cluster inside dish
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#78cbb0'),
    emissive: new THREE.Color('#1f614d'),
    emissiveIntensity: 0.38,
    roughness: 0.1,
    metalness: 0.05,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.88,
    envMapIntensity: 1.8,
  });
  const crystalSpikes: THREE.BufferGeometry[] = [];
  [
    { ox: 0.05, oz: -0.02, h: 0.14, tilt: 0.22, rot: 0.3 },
    { ox: 0.09, oz: 0.01, h: 0.1, tilt: -0.35, rot: 1.2 },
    { ox: 0.03, oz: 0.03, h: 0.085, tilt: 0.42, rot: 2.4 },
  ].forEach(({ ox, oz, h, tilt, rot }) => {
    const c = new THREE.CylinderGeometry(0.004, 0.024, h, 6);
    c.rotateZ(tilt);
    c.rotateY(rot);
    c.translate(dishPos.x + ox, 0.055 + h * 0.35, dishPos.z + oz);
    crystalSpikes.push(normalizeForMerge(c));
  });
  const mergedCrystals = safeMerge(crystalSpikes);
  if (mergedCrystals) root.add(new THREE.Mesh(mergedCrystals, crystalMat));

  // Brass & Forged-Steel Looped Botanical Pruning Shears at (9.15, 0.016, 2.95)
  const shearSteelGeos: THREE.BufferGeometry[] = [];
  for (let b = -1; b <= 1; b += 2) {
    const blade = new THREE.BoxGeometry(0.18, 0.009, 0.024);
    blade.rotateY(0.52 + b * 0.14);
    blade.translate(9.09, 0.016, 2.91);
    shearSteelGeos.push(normalizeForMerge(blade));

    const bowLoop = new THREE.TorusGeometry(0.034, 0.007, 6, 14);
    bowLoop.scale(1.35, 0.85, 1.0);
    bowLoop.rotateX(Math.PI / 2);
    bowLoop.rotateY(0.52 + b * 0.18);
    bowLoop.translate(9.24 + b * 0.025, 0.016, 3.01 - b * 0.03);
    benchBrassGeos.push(normalizeForMerge(bowLoop));
  }
  const shearPivot = new THREE.CylinderGeometry(0.01, 0.01, 0.018, 8);
  shearPivot.translate(9.16, 0.018, 2.96);
  benchBrassGeos.push(normalizeForMerge(shearPivot));
  const mergedShearBlades = safeMerge(shearSteelGeos);
  if (mergedShearBlades) root.add(new THREE.Mesh(mergedShearBlades, benchSteelMat));

  // Lathe-Turned Jute Twine Spool with Walnut Flanges & Loose Twine Tail at (9.65, 0, 2.95)
  attachPropShadow(root, textures, 9.65, 2.95, 0.22, 0.38);
  const twineFlangeGeos: THREE.BufferGeometry[] = [];
  [0.01, 0.16].forEach((fy) => {
    const flange = new THREE.CylinderGeometry(0.095, 0.095, 0.018, 16);
    flange.translate(9.65, fy, 2.95);
    twineFlangeGeos.push(normalizeForMerge(flange));
  });
  const mergedFlanges = safeMerge(twineFlangeGeos);
  if (mergedFlanges) root.add(new THREE.Mesh(mergedFlanges, darkTrimWoodMat));

  const twinePts = [
    new THREE.Vector2(0.074, 0.018),
    new THREE.Vector2(0.084, 0.045),
    new THREE.Vector2(0.078, 0.072),
    new THREE.Vector2(0.085, 0.098),
    new THREE.Vector2(0.076, 0.125),
    new THREE.Vector2(0.083, 0.15),
  ];
  const twineGeo = new THREE.LatheGeometry(twinePts, 18);
  twineGeo.translate(9.65, 0, 2.95);
  const twineMat = new THREE.MeshStandardMaterial({ color: '#9c7e54', roughness: 0.94, envMapIntensity: 0.14 });
  const twineTail = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(9.72, 0.06, 2.97),
      new THREE.Vector3(9.81, 0.012, 3.04),
      new THREE.Vector3(9.89, 0.01, 2.96),
    ]),
    10,
    0.006,
    5,
    false,
  );
  const mergedTwine = safeMerge([normalizeForMerge(twineGeo), normalizeForMerge(twineTail)]);
  if (mergedTwine) {
    const tm = new THREE.Mesh(mergedTwine, twineMat);
    tm.castShadow = true;
    root.add(tm);
  }

  // Chamfered Wooden Seedling Flat with Brass Corner Brackets, Peat Cells, Sprouts & Plant Labels at (10.85, 0, 3.05)
  const trayX = 10.85;
  const trayZ = 3.05;
  attachPropShadow(root, textures, trayX, trayZ, 0.65, 0.44);
  const trayRot = -0.22;
  const trayGeo = new THREE.BoxGeometry(0.88, 0.12, 0.6);
  trayGeo.rotateY(trayRot);
  trayGeo.translate(trayX, 0.06, trayZ);
  const trayMesh = new THREE.Mesh(trayGeo, walnutMat);
  trayMesh.castShadow = true;
  trayMesh.receiveShadow = true;
  root.add(trayMesh);

  // Brass corner braces on seedling flat
  const cosT = Math.cos(trayRot);
  const sinT = Math.sin(trayRot);
  [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ].forEach(([sx, sz]) => {
    const br = new THREE.BoxGeometry(0.06, 0.124, 0.06);
    br.rotateY(trayRot);
    const lx = sx * 0.42;
    const lz = sz * 0.28;
    br.translate(trayX + lx * cosT + lz * sinT, 0.062, trayZ - lx * sinT + lz * cosT);
    benchBrassGeos.push(normalizeForMerge(br));
  });

  const traySoilGeo = new THREE.BoxGeometry(0.78, 0.036, 0.5);
  traySoilGeo.rotateY(trayRot);
  traySoilGeo.translate(trayX, 0.11, trayZ);
  bSoilGeos.push(normalizeForMerge(traySoilGeo));

  const mergedTrayAndPotSoil = safeMerge(bSoilGeos);
  if (mergedTrayAndPotSoil) {
    const traySoilMat = new THREE.MeshStandardMaterial({
      map: textures.soilAlbedo,
      normalMap: textures.soilNormal,
      roughnessMap: textures.soilRoughness,
      roughness: 1.0,
      envMapIntensity: 0.25,
    });
    root.add(new THREE.Mesh(mergedTrayAndPotSoil, traySoilMat));
  }

  // Miniature multi-leaf botanical sprouts & parchment-faced brass label stakes
  const traySprouts: THREE.BufferGeometry[] = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const lx = (col - 1) * 0.22;
      const lz = (row - 1) * 0.14;
      const sx = trayX + lx * cosT + lz * sinT;
      const sz = trayZ - lx * sinT + lz * cosT;
      for (let lf = 0; lf < 4; lf++) {
        const sp = new THREE.ConeGeometry(0.022, 0.125, 5);
        sp.scale(1.0, 1.0, 0.45);
        sp.rotateX(0.45);
        sp.rotateY((lf / 4) * Math.PI * 2 + row * 0.6);
        sp.translate(sx, 0.16, sz);
        traySprouts.push(normalizeForMerge(sp));
      }
    }
  }
  const mergedSprouts = safeMerge(traySprouts);
  if (mergedSprouts) root.add(new THREE.Mesh(mergedSprouts, ivyMat));
  [-0.24, 0.24].forEach((tagOff) => {
    const stake = new THREE.BoxGeometry(0.032, 0.14, 0.008);
    stake.rotateX(-0.18);
    stake.rotateY(trayRot);
    stake.translate(trayX + tagOff * cosT - 0.16 * sinT, 0.17, trayZ - tagOff * sinT - 0.16 * cosT);
    benchBrassGeos.push(normalizeForMerge(stake));
  });

  // 7F. Two Turned-Brass Workbench Taper Candlesticks + Melted Drip Collars + Brass Candle Snuffer
  const benchCandles: { x: number; z: number; h: number }[] = [
    { x: -9.35, z: -2.85, h: 0.28 },
    { x: 9.15, z: -2.15, h: 0.25 },
  ];
  const benchStickWaxGeos: THREE.BufferGeometry[] = [];
  const benchStickFlameGeos: THREE.BufferGeometry[] = [];
  benchCandles.forEach(({ x, z, h }, idx) => {
    attachPropShadow(root, textures, x, z, 0.22, 0.38);
    const holderPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.115, 0.0),
      new THREE.Vector2(0.098, 0.025),
      new THREE.Vector2(0.035, 0.055),
      new THREE.Vector2(0.022, 0.13),
      new THREE.Vector2(0.076, 0.158),
      new THREE.Vector2(0.08, 0.172),
      new THREE.Vector2(0.038, 0.178),
      new THREE.Vector2(0.0, 0.178),
    ];
    const holder = new THREE.LatheGeometry(holderPts, 16);
    holder.translate(x, 0, z);
    benchBrassGeos.push(normalizeForMerge(holder));

    const stick = new THREE.CylinderGeometry(0.023, 0.028, h, 12);
    stick.translate(x, 0.17 + h * 0.5, z);
    benchStickWaxGeos.push(normalizeForMerge(stick));

    // Melted wax drip collar around candle top
    const dripCollar = new THREE.TorusGeometry(0.024, 0.007, 6, 12);
    dripCollar.rotateX(Math.PI / 2);
    dripCollar.translate(x, 0.17 + h - 0.015, z);
    benchStickWaxGeos.push(normalizeForMerge(dripCollar));

    const tipY = 0.17 + h;
    const tipFlame = flameCoreGeo.clone();
    tipFlame.scale(0.85, 0.9, 0.85);
    tipFlame.translate(x, tipY + 0.005, z);
    benchStickFlameGeos.push(normalizeForMerge(tipFlame));
    haloPointsData.push({ pos: [x, tipY + 0.07, z], size: 1.35, phase: 5.2 + idx * 1.7 });
  });

  // Resting Brass Candle Snuffer beside Right Candlestick (9.37, 0.025, -1.99)
  const snufferBell = new THREE.ConeGeometry(0.034, 0.075, 12, 1, true);
  snufferBell.rotateZ(Math.PI * 0.42);
  snufferBell.rotateY(0.45);
  snufferBell.translate(9.37, 0.034, -1.99);
  benchBrassGeos.push(normalizeForMerge(snufferBell));
  const snufferHandle = new THREE.CylinderGeometry(0.006, 0.006, 0.24, 6);
  snufferHandle.rotateZ(Math.PI / 2);
  snufferHandle.rotateY(0.45);
  snufferHandle.translate(9.49, 0.024, -2.05);
  benchBrassGeos.push(normalizeForMerge(snufferHandle));

  const mergedBenchWax = safeMerge(benchStickWaxGeos);
  if (mergedBenchWax) root.add(new THREE.Mesh(mergedBenchWax, candleWaxMat));
  const mergedBenchFlames = safeMerge(benchStickFlameGeos);
  if (mergedBenchFlames) {
    const bfm = new THREE.Mesh(mergedBenchFlames, flameCoreMat);
    bfm.renderOrder = 11;
    root.add(bfm);
  }

  const mergedBenchBrass = safeMerge(benchBrassGeos);
  if (mergedBenchBrass) {
    const bm = new THREE.Mesh(mergedBenchBrass, brassMat);
    bm.castShadow = true;
    root.add(bm);
  }

  const hogwartsAssets = buildHogwartsAssets(
    textures,
    brassMat,
    ironMat,
    darkTrimWoodMat,
    clocheGlassMat,
    terraMat,
    ivyMat,
  );
  root.add(hogwartsAssets.group);
  haloPointsData.push(...hogwartsAssets.haloPoints);

  // Single-Draw-Call Volumetric Warm Glow Halos across all Lanterns, Sconces, Path Lamps & Candlesticks
  const haloPositions = new Float32Array(haloPointsData.length * 3);
  const haloParams = new Float32Array(haloPointsData.length * 2); // (size, phase)
  haloPointsData.forEach((item, idx) => {
    haloPositions[idx * 3] = item.pos[0];
    haloPositions[idx * 3 + 1] = item.pos[1];
    haloPositions[idx * 3 + 2] = item.pos[2];
    haloParams[idx * 2] = item.size;
    haloParams[idx * 2 + 1] = item.phase;
  });
  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.BufferAttribute(haloPositions, 3));
  haloGeo.setAttribute('aParams', new THREE.BufferAttribute(haloParams, 2));
  const haloUniforms = {
    uMap: { value: textures.candleGlowSprite },
    uTime: { value: 0 },
    uNight: { value: 0.35 },
    uPixelRatio: { value: isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75) },
  };
  const haloMat = new THREE.ShaderMaterial({
    uniforms: haloUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec2 aParams;
      uniform float uTime;
      uniform float uNight;
      uniform float uPixelRatio;
      varying float vAlpha;
      varying float vPhase;
      void main() {
        vPhase = aParams.y;
        float pulse = 0.91 + 0.06 * sin(uTime * 3.4 + aParams.y * 2.7) + 0.03 * cos(uTime * 7.8 + aParams.y * 4.1);
        vAlpha = (0.38 + uNight * 0.48) * pulse;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aParams.x * uPixelRatio * (490.0 / max(-mv.z, 0.8)) * pulse, 10.0, 195.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uTime;
      varying float vAlpha;
      varying float vPhase;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float r = length(p) * 2.0;
        if (r > 1.0) discard;
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float core = exp(-r * r * 12.0);
        float bloom = exp(-r * r * 3.8) * (1.0 - smoothstep(0.65, 1.0, r));
        float rot = sin(uTime * 0.55 + vPhase) * 0.12;
        float cs = cos(rot), sn = sin(rot);
        vec2 rp = mat2(cs, -sn, sn, cs) * p;
        float crossRay = (exp(-abs(rp.y) * 32.0) * exp(-abs(rp.x) * 6.0) + exp(-abs(rp.x) * 32.0) * exp(-abs(rp.y) * 6.0)) * (1.0 - smoothstep(0.45, 0.98, r)) * 0.28;
        vec3 col = mix(vec3(1.0, 0.64, 0.22), vec3(1.0, 0.95, 0.78), clamp(core + crossRay, 0.0, 1.0));
        float a = (tex.a * 0.42 + bloom * 0.58 + core * 0.4 + crossRay) * vAlpha;
        if (a < 0.01) discard;
        gl_FragColor = vec4(col * a * 1.15, a);
      }
    `,
  });
  const lanternHalos = new THREE.Points(haloGeo, haloMat);
  lanternHalos.name = 'LanternGlowHalos';
  lanternHalos.frustumCulled = false;
  lanternHalos.renderOrder = 12;
  root.add(lanternHalos);

  root.add(candlesMesh);
  root.add(flameCoreMesh);
  root.add(flamesMesh);
  root.add(floatingLampBrassMesh);
  root.add(floatingLampIronMesh);
  root.add(floatingLampGlassMesh);
  root.add(floatingLampFlamesMesh);
  root.add(floatingLampHalosMesh);
  root.add(candleEmbersMesh);

  // Freeze static conservatory and props matrices so Three.js skips needless matrix rebuilds each frame
  root.traverse((obj) => {
    if (obj === root || obj === glassDomeGroup) return;
    if (obj.parent === glassDomeGroup) return;
    if (obj.userData.dynamicAnim) return;
    obj.updateMatrix();
    obj.matrixAutoUpdate = false;
  });

  // Attach landmarks (which self-freeze static geometry) and dynamic wildlife after static traversal
  root.add(worldLandmarks.group);
  root.add(wildlife.group);

  let insideCurrent = 0;

  return {
    root,
    glassDomeGroup,
    glassMaterial,
    setGlassCondensation: (mist: number, rain: number) => {
      const moisture = Math.min(1, mist * 0.8 + rain * 0.7);
      glassUniforms.uMoisture.value = moisture;
      glassMaterial.roughness = THREE.MathUtils.lerp(0.028, 0.14, moisture);
      glassMaterial.clearcoatRoughness = THREE.MathUtils.lerp(0.025, 0.16, moisture);
      glassMaterial.bumpScale = THREE.MathUtils.lerp(0.0004, 0.0055, moisture);
    },
    setGlassSheen: (sheen: number) => {
      glassUniforms.uSheen.value = sheen;
      glassMaterial.envMapIntensity = 2.6 * sheen;
      ghPaneMat.opacity = 0.13 * THREE.MathUtils.clamp(sheen, 0.35, 1.45);
      ghRoofMat.opacity = 0.1 * THREE.MathUtils.clamp(sheen, 0.35, 1.45);
    },
    setInsideView: (inside: boolean) => {
      const target = inside ? 1 : 0;
      insideCurrent += (target - insideCurrent) * 0.14;
      glassUniforms.uInsideFade.value = insideCurrent;
    },
    setPixelRatio: (pixelRatio: number) => {
      haloUniforms.uPixelRatio.value = pixelRatio;
      emberUniforms.uPixelRatio.value = pixelRatio;
      yuleDecor.setPixelRatio(pixelRatio);
    },
    setAuroraVisible: (visible: boolean) => {
      worldLandmarks.setAuroraVisible(visible);
    },
    setWildlifeVisible: (visible: boolean) => {
      wildlife.group.visible = visible;
    },
    updateConservatory: (elapsed: number, dt: number, windPhase: number, windSway: number, nightFactor: number) => {
      outerTrees.update(windPhase, windSway);
      outerSanctuary.update(elapsed, windPhase, windSway, nightFactor);
      worldLandmarks.update(elapsed, nightFactor, windPhase, windSway);
      if (wildlife.group.visible) {
        wildlife.update(elapsed, dt, nightFactor, windSway);
      }
      yuleDecor.update(elapsed, nightFactor);
      hogwartsAssets.update(elapsed, nightFactor);
      const breathe = 0.94 + Math.sin(elapsed * 3.8) * 0.06;
      lanternGlowMat.emissiveIntensity = (1.1 + nightFactor * 1.9) * breathe;
      lanternGlassMat.emissiveIntensity = 0.08 + nightFactor * 0.16;
      floatingLampGlassMat.emissiveIntensity = 0.08 + nightFactor * 0.16;
      lampBulbMat.emissiveIntensity = 1.2 + nightFactor * 1.8;
      emeraldShadeMat.emissiveIntensity = 0.26 + nightFactor * 0.52;
      deskLampLight.intensity = 0.42 + nightFactor * 1.15;
      transomMat.emissiveIntensity = 0.15 + nightFactor * 0.58;
      candleUniforms.uTime.value = elapsed;
      candleUniforms.uNight.value = nightFactor;
      lampUniforms.uTime.value = elapsed;
      lampUniforms.uNight.value = nightFactor;
      emberUniforms.uTime.value = elapsed;
      emberUniforms.uNight.value = nightFactor;
      haloUniforms.uTime.value = elapsed;
      haloUniforms.uNight.value = nightFactor;
      snowUniforms.uTime.value = elapsed;
      snowUniforms.uNight.value = nightFactor;
    },
    dispose: () => {
      wildlife.dispose();
      worldLandmarks.dispose();
    },
  };
}
