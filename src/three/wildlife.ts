import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import { TARN_CENTER_X, TARN_CENTER_Z, walkwayCenterX } from './outerSanctuary';
import { POOL_CENTER_X, POOL_CENTER_Z } from './terrain';

export interface WildlifeAssembly {
  group: THREE.Group;
  update: (elapsed: number, dt: number, nightFactor: number, windSway: number) => void;
  dispose: () => void;
}

interface OwlRig {
  root: THREE.Group;
  wingL: THREE.Group;
  wingR: THREE.Group;
  outerWingL: THREE.Mesh;
  outerWingR: THREE.Mesh;
  tailFan: THREE.Mesh;
  eyeMat: THREE.MeshStandardMaterial;
  rx: number;
  rz: number;
  cx: number;
  cz: number;
  baseY: number;
  ampY: number;
  speed: number;
  phase: number;
  figureEight: boolean;
  flapRate: number;
}

interface DeerRig {
  root: THREE.Group;
  torso: THREE.Group;
  headPivot: THREE.Group;
  baseY: number;
  phase: number;
  baseYaw: number;
  headSweepAmp: number;
  headSweepSpeed: number;
}

interface KoiRig {
  mesh: THREE.Mesh;
  uniforms: { uTime: { value: number }; uNight: { value: number }; uPhase: { value: number } };
  rx: number;
  rz: number;
  speed: number;
  phase: number;
  depthY: number;
  direction: number;
  wobbleAmp: number;
}

interface InsectRig {
  root: THREE.Group;
  wingFL: THREE.Mesh;
  wingFR: THREE.Mesh;
  wingBL: THREE.Mesh;
  wingBR: THREE.Mesh;
  glowSprite: THREE.Sprite;
  glowMat: THREE.SpriteMaterial;
  anchorX: number;
  anchorY: number;
  anchorZ: number;
  rx: number;
  ry: number;
  rz: number;
  speed: number;
  phase: number;
  flapRate: number;
}

interface RavenOrbit {
  radius: number;
  baseY: number;
  bobAmp: number;
  bobFreq: number;
  speed: number;
  phase: number;
  scale: number;
  tilt: number;
}

function createPrng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function mergeSimpleGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIndices = 0;

  for (let i = 0; i < parts.length; i++) {
    const g = parts[i];
    totalVerts += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : g.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (let p = 0; p < parts.length; p++) {
    const g = parts[p];
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    const count = pos.count;

    for (let i = 0; i < count; i++) {
      const dst3 = (vOffset + i) * 3;
      positions[dst3] = pos.getX(i);
      positions[dst3 + 1] = pos.getY(i);
      positions[dst3 + 2] = pos.getZ(i);

      normals[dst3] = norm.getX(i);
      normals[dst3 + 1] = norm.getY(i);
      normals[dst3 + 2] = norm.getZ(i);

      const dst2 = (vOffset + i) * 2;
      if (uv) {
        uvs[dst2] = uv.getX(i);
        uvs[dst2 + 1] = uv.getY(i);
      }
    }

    if (g.index) {
      const idx = g.index;
      for (let i = 0; i < idx.count; i++) {
        indices[iOffset + i] = idx.getX(i) + vOffset;
      }
      iOffset += idx.count;
    } else {
      for (let i = 0; i < count; i++) {
        indices[iOffset + i] = i + vOffset;
      }
      iOffset += count;
    }

    vOffset += count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

export function buildSanctuaryWildlife(
  textures: ProceduralTextureSet,
  groundOuterY: (x: number, z: number) => number,
): WildlifeAssembly {
  const group = new THREE.Group();
  group.name = 'SanctuaryWildlife';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // =========================================================================
  // 1. 3 GLIDING GREAT HORNED / SNOWY OWLS
  // =========================================================================
  const owlsGroup = new THREE.Group();
  owlsGroup.name = 'GlidingOwls';
  group.add(owlsGroup);

  const owlBodyGeo = trackGeo(new THREE.SphereGeometry(0.32, 12, 10));
  owlBodyGeo.scale(0.86, 0.78, 1.55);

  const owlBreastGeo = trackGeo(new THREE.SphereGeometry(0.26, 10, 8));
  owlBreastGeo.scale(0.82, 0.72, 1.15);

  const owlHeadGeo = trackGeo(new THREE.SphereGeometry(0.23, 12, 10));
  owlHeadGeo.scale(1.06, 0.92, 0.94);

  const owlBeakGeo = trackGeo(new THREE.ConeGeometry(0.055, 0.14, 5));
  owlBeakGeo.rotateX(Math.PI * 0.55);

  const owlTuftGeo = trackGeo(new THREE.ConeGeometry(0.048, 0.18, 5));
  const owlEyeGeo = trackGeo(new THREE.SphereGeometry(0.042, 8, 6));

  const owlTailGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.24, 0.52, 6, 1));
  owlTailGeo.rotateX(Math.PI * 0.5);
  owlTailGeo.scale(1.35, 0.14, 1.0);

  // Inner & outer wing geometry extending along +X (mirrored for left wing)
  const owlInnerWingGeo = trackGeo(new THREE.BoxGeometry(0.68, 0.045, 0.42));
  owlInnerWingGeo.translate(0.34, 0, -0.02);

  const owlOuterWingGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.032, 0.3));
  owlOuterWingGeo.translate(0.31, 0, -0.04);

  const owlInnerWingLGeo = trackGeo(new THREE.BoxGeometry(0.68, 0.045, 0.42));
  owlInnerWingLGeo.translate(-0.34, 0, -0.02);

  const owlOuterWingLGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.032, 0.3));
  owlOuterWingLGeo.translate(-0.31, 0, -0.04);

  const owlConfigs = [
    {
      name: 'GreatHornedOwl',
      plumage: '#5a4738',
      breast: '#d4c6b2',
      tip: '#382c22',
      eye: '#ff9c1a',
      scale: 1.08,
      tuftScale: 1.15,
      cx: 0,
      cz: -36,
      rx: 38,
      rz: 52,
      baseY: 22.5,
      ampY: 4.5,
      speed: 0.22,
      phase: 0.4,
      figureEight: true,
      flapRate: 4.2,
    },
    {
      name: 'SnowyOwl',
      plumage: '#e6ecf2',
      breast: '#f6f9fc',
      tip: '#9ba6b4',
      eye: '#ffb82e',
      scale: 1.0,
      tuftScale: 0.45,
      cx: 6,
      cz: -48,
      rx: 56,
      rz: 44,
      baseY: 26.5,
      ampY: 4.8,
      speed: 0.18,
      phase: 2.5,
      figureEight: false,
      flapRate: 3.7,
    },
    {
      name: 'TawnyOwl',
      plumage: '#78624d',
      breast: '#e2d7c5',
      tip: '#4a3b2e',
      eye: '#ff8e1c',
      scale: 0.94,
      tuftScale: 0.85,
      cx: -8,
      cz: -56,
      rx: 46,
      rz: 40,
      baseY: 18.0,
      ampY: 3.6,
      speed: 0.25,
      phase: 4.6,
      figureEight: true,
      flapRate: 4.6,
    },
  ];

  const owls: OwlRig[] = [];
  const owlBeakMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#2b2623', roughness: 0.55, metalness: 0.12 }),
  );

  for (let i = 0; i < owlConfigs.length; i++) {
    const cfg = owlConfigs[i];
    const root = new THREE.Group();
    root.name = cfg.name;
    root.scale.setScalar(cfg.scale);

    const bodyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: cfg.plumage,
        roughness: 0.82,
        metalness: 0.04,
      }),
    );
    const breastMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: cfg.breast,
        roughness: 0.86,
        metalness: 0.02,
      }),
    );
    const tipMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: cfg.tip,
        roughness: 0.84,
        metalness: 0.04,
      }),
    );
    const eyeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: cfg.eye,
        emissive: new THREE.Color(cfg.eye),
        emissiveIntensity: 1.4,
        roughness: 0.2,
        metalness: 0.1,
      }),
    );

    const body = new THREE.Mesh(owlBodyGeo, bodyMat);
    body.castShadow = true;
    root.add(body);

    const breast = new THREE.Mesh(owlBreastGeo, breastMat);
    breast.position.set(0, -0.06, 0.12);
    root.add(breast);

    const head = new THREE.Mesh(owlHeadGeo, bodyMat);
    head.position.set(0, 0.16, 0.42);
    head.castShadow = true;
    root.add(head);

    const beak = new THREE.Mesh(owlBeakGeo, owlBeakMat);
    beak.position.set(0, 0.11, 0.64);
    root.add(beak);

    const eyeL = new THREE.Mesh(owlEyeGeo, eyeMat);
    eyeL.position.set(-0.095, 0.18, 0.58);
    const eyeR = new THREE.Mesh(owlEyeGeo, eyeMat);
    eyeR.position.set(0.095, 0.18, 0.58);
    root.add(eyeL, eyeR);

    const tuftL = new THREE.Mesh(owlTuftGeo, tipMat);
    tuftL.position.set(-0.14, 0.34, 0.41);
    tuftL.rotation.set(-0.22, 0, 0.42);
    tuftL.scale.setScalar(cfg.tuftScale);

    const tuftR = new THREE.Mesh(owlTuftGeo, tipMat);
    tuftR.position.set(0.14, 0.34, 0.41);
    tuftR.rotation.set(-0.22, 0, -0.42);
    tuftR.scale.setScalar(cfg.tuftScale);
    root.add(tuftL, tuftR);

    const tailFan = new THREE.Mesh(owlTailGeo, tipMat);
    tailFan.position.set(0, -0.02, -0.58);
    root.add(tailFan);

    // Right wing pivot
    const wingR = new THREE.Group();
    wingR.position.set(0.16, 0.08, 0.14);
    const innerR = new THREE.Mesh(owlInnerWingGeo, bodyMat);
    innerR.castShadow = true;
    const outerR = new THREE.Mesh(owlOuterWingGeo, tipMat);
    outerR.position.set(0.66, 0, -0.02);
    outerR.rotation.y = -0.18;
    outerR.castShadow = true;
    wingR.add(innerR, outerR);
    root.add(wingR);

    // Left wing pivot
    const wingL = new THREE.Group();
    wingL.position.set(-0.16, 0.08, 0.14);
    const innerL = new THREE.Mesh(owlInnerWingLGeo, bodyMat);
    innerL.castShadow = true;
    const outerL = new THREE.Mesh(owlOuterWingLGeo, tipMat);
    outerL.position.set(-0.66, 0, -0.02);
    outerL.rotation.y = 0.18;
    outerL.castShadow = true;
    wingL.add(innerL, outerL);
    root.add(wingL);

    owlsGroup.add(root);
    owls.push({
      root,
      wingL,
      wingR,
      outerWingL: outerL,
      outerWingR: outerR,
      tailFan,
      eyeMat,
      rx: cfg.rx,
      rz: cfg.rz,
      cx: cfg.cx,
      cz: cfg.cz,
      baseY: cfg.baseY,
      ampY: cfg.ampY,
      speed: cfg.speed,
      phase: cfg.phase,
      figureEight: cfg.figureEight,
      flapRate: cfg.flapRate,
    });
  }

  // =========================================================================
  // 2. SPECTRAL WOODLAND STAG & 2 DOES
  // =========================================================================
  const deerGroup = new THREE.Group();
  deerGroup.name = 'SpectralDeerHerd';
  group.add(deerGroup);

  const spectralUniforms = {
    uNight: { value: 0 },
    uTime: { value: 0 },
  };

  const makeSpectralMaterial = (baseHex: string, glowHex: string, glowStrength: number) => {
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: baseHex,
        roughness: 0.72,
        metalness: 0.06,
      }),
    );
    const glowCol = new THREE.Color(glowHex);
    mat.customProgramCacheKey = () => `spectral-deer-${glowHex}-${glowStrength}`;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uNight = spectralUniforms.uNight;
      shader.uniforms.uTime = spectralUniforms.uTime;
      shader.uniforms.uGlowColor = { value: glowCol };
      shader.uniforms.uGlowStrength = { value: glowStrength };
      shader.fragmentShader =
        `uniform float uNight;\nuniform float uTime;\nuniform vec3 uGlowColor;\nuniform float uGlowStrength;\n` +
        shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           vec3 spNorm = normalize(vNormal);
           vec3 spView = normalize(vViewPosition);
           float spFresnel = pow(1.0 - abs(dot(spNorm, spView)), 2.4);
           float spPulse = 0.86 + 0.14 * sin(uTime * 1.45);
           totalEmissiveRadiance += uGlowColor * (spFresnel * 1.35 + 0.14) * uNight * uGlowStrength * spPulse;`,
        );
    };
    return mat;
  };

  const stagCoatMat = makeSpectralMaterial('#aea79b', '#6cd8ff', 1.15);
  const doeCoatMat = makeSpectralMaterial('#bab3a7', '#78e0ff', 0.98);
  const antlerMat = makeSpectralMaterial('#dfd8cc', '#9ef0ff', 1.45);
  const hoofMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#262426', roughness: 0.65, metalness: 0.1 }),
  );
  const deerShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );

  // Shared deer anatomical geometries (low-poly sculpted)
  const deerTorsoGeo = trackGeo(new THREE.CapsuleGeometry(0.32, 0.86, 5, 9));
  deerTorsoGeo.rotateX(Math.PI * 0.5);

  const deerChestGeo = trackGeo(new THREE.SphereGeometry(0.35, 9, 8));
  deerChestGeo.scale(0.92, 1.05, 1.08);

  const deerTailGeo = trackGeo(new THREE.ConeGeometry(0.08, 0.24, 5));
  deerTailGeo.rotateX(-Math.PI * 0.72);

  const deerUpperLegGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.055, 0.48, 6));
  const deerLowerLegGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.036, 0.48, 6));
  const deerHoofGeo = trackGeo(new THREE.CylinderGeometry(0.04, 0.048, 0.07, 6));

  const deerNeckGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.22, 0.62, 7));
  const deerHeadGeo = trackGeo(new THREE.SphereGeometry(0.18, 9, 8));
  deerHeadGeo.scale(0.84, 0.88, 1.38);

  const deerMuzzleGeo = trackGeo(new THREE.CylinderGeometry(0.07, 0.11, 0.24, 7));
  deerMuzzleGeo.rotateX(Math.PI * 0.5);

  const deerEarGeo = trackGeo(new THREE.ConeGeometry(0.065, 0.22, 5));
  const deerShadowGeo = trackGeo(new THREE.PlaneGeometry(2.1, 2.5));
  deerShadowGeo.rotateX(-Math.PI * 0.5);

  // Antler beam & tine geometries for the stag
  const antlerBeamGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.032, 0.56, 5));
  const antlerTineGeo = trackGeo(new THREE.CylinderGeometry(0.009, 0.018, 0.28, 5));

  function buildDeerRig(
    name: string,
    x: number,
    z: number,
    yaw: number,
    scale: number,
    isStag: boolean,
    phase: number,
    headSweepAmp: number,
    headSweepSpeed: number,
  ): DeerRig {
    const root = new THREE.Group();
    root.name = name;
    const baseY = groundOuterY(x, z);
    root.position.set(x, baseY, z);
    root.rotation.y = yaw;
    root.scale.setScalar(scale);

    const coatMat = isStag ? stagCoatMat : doeCoatMat;

    const shadow = new THREE.Mesh(deerShadowGeo, deerShadowMat);
    shadow.position.set(0, 0.025, 0);
    root.add(shadow);

    // Legs positioned so hooves rest cleanly at local y = 0
    const legOffsets: [number, number, number][] = [
      [-0.19, 0, 0.42],
      [0.19, 0, 0.42],
      [-0.18, 0, -0.44],
      [0.18, 0, -0.44],
    ];
    for (let i = 0; i < legOffsets.length; i++) {
      const [lx, , lz] = legOffsets[i];
      const isFront = lz > 0;

      const upper = new THREE.Mesh(deerUpperLegGeo, coatMat);
      upper.position.set(lx, 0.72, lz);
      upper.rotation.x = isFront ? 0.06 : -0.12;
      upper.castShadow = true;

      const lower = new THREE.Mesh(deerLowerLegGeo, coatMat);
      lower.position.set(lx, 0.28, lz + (isFront ? 0.02 : -0.05));
      lower.rotation.x = isFront ? -0.04 : 0.08;
      lower.castShadow = true;

      const hoof = new THREE.Mesh(deerHoofGeo, hoofMat);
      hoof.position.set(lx, 0.035, lz + (isFront ? 0.03 : -0.06));

      root.add(upper, lower, hoof);
    }

    const torso = new THREE.Group();
    torso.position.set(0, 0.98, 0);
    root.add(torso);

    const body = new THREE.Mesh(deerTorsoGeo, coatMat);
    body.castShadow = true;
    body.receiveShadow = true;
    torso.add(body);

    const chest = new THREE.Mesh(deerChestGeo, coatMat);
    chest.position.set(0, 0.04, 0.42);
    chest.castShadow = true;
    torso.add(chest);

    const tail = new THREE.Mesh(deerTailGeo, coatMat);
    tail.position.set(0, 0.14, -0.62);
    torso.add(tail);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 1.12, 0.48);
    root.add(headPivot);

    const neck = new THREE.Mesh(deerNeckGeo, coatMat);
    neck.position.set(0, 0.22, 0.12);
    neck.rotation.x = 0.46;
    neck.castShadow = true;
    headPivot.add(neck);

    const head = new THREE.Mesh(deerHeadGeo, coatMat);
    head.position.set(0, 0.48, 0.3);
    head.castShadow = true;
    headPivot.add(head);

    const muzzle = new THREE.Mesh(deerMuzzleGeo, coatMat);
    muzzle.position.set(0, 0.43, 0.54);
    muzzle.rotation.x = 0.16;
    headPivot.add(muzzle);

    const earL = new THREE.Mesh(deerEarGeo, coatMat);
    earL.position.set(-0.14, 0.62, 0.21);
    earL.rotation.set(-0.28, 0, 0.55);
    const earR = new THREE.Mesh(deerEarGeo, coatMat);
    earR.position.set(0.14, 0.62, 0.21);
    earR.rotation.set(-0.28, 0, -0.55);
    headPivot.add(earL, earR);

    if (isStag) {
      for (const side of [-1, 1]) {
        const antlerSide = new THREE.Group();
        antlerSide.position.set(side * 0.08, 0.63, 0.24);
        antlerSide.rotation.set(-0.22, 0, -side * 0.34);

        const mainBeam = new THREE.Mesh(antlerBeamGeo, antlerMat);
        mainBeam.position.set(side * 0.06, 0.24, -0.05);
        mainBeam.rotation.set(-0.35, 0, -side * 0.26);
        mainBeam.castShadow = true;
        antlerSide.add(mainBeam);

        const browTine = new THREE.Mesh(antlerTineGeo, antlerMat);
        browTine.position.set(side * 0.05, 0.14, 0.09);
        browTine.rotation.set(0.68, 0, -side * 0.18);
        antlerSide.add(browTine);

        const trezTine = new THREE.Mesh(antlerTineGeo, antlerMat);
        trezTine.position.set(side * 0.13, 0.32, 0.01);
        trezTine.rotation.set(0.32, 0, -side * 0.42);
        antlerSide.add(trezTine);

        const crownA = new THREE.Mesh(antlerTineGeo, antlerMat);
        crownA.position.set(side * 0.18, 0.52, -0.14);
        crownA.rotation.set(-0.25, 0, -side * 0.55);
        crownA.scale.setScalar(0.82);
        antlerSide.add(crownA);

        const crownB = new THREE.Mesh(antlerTineGeo, antlerMat);
        crownB.position.set(side * 0.11, 0.54, -0.22);
        crownB.rotation.set(-0.62, 0, -side * 0.15);
        crownB.scale.setScalar(0.76);
        antlerSide.add(crownB);

        headPivot.add(antlerSide);
      }
    }

    deerGroup.add(root);
    return {
      root,
      torso,
      headPivot,
      baseY,
      phase,
      baseYaw: yaw,
      headSweepAmp,
      headSweepSpeed,
    };
  }

  const overlookDeerX = walkwayCenterX(-112) - 14;
  const deerRigs: DeerRig[] = [
    buildDeerRig('SpectralStag', overlookDeerX, -112, 0.68, 1.14, true, 0.0, 0.22, 0.45),
    buildDeerRig('SpectralDoeOverlook', overlookDeerX - 4.4, -108.5, 0.92, 0.88, false, 1.9, 0.28, 0.58),
    buildDeerRig('SpectralDoeTarn', 50, -36, -2.18, 0.86, false, 3.7, 0.26, 0.52),
  ];

  // =========================================================================
  // 3. 6 MOONLIT TARN KOI + 6 SHIMMERING DRAGONFLIES / MOTHS
  // =========================================================================
  const koiGroup = new THREE.Group();
  koiGroup.name = 'MoonlitTarnKoi';
  group.add(koiGroup);

  // Build sleek unified koi geometry aligned along +Z (nose at +0.26, tail tip at -0.44)
  const koiParts: THREE.BufferGeometry[] = [];
  const kBody = new THREE.SphereGeometry(0.11, 10, 8);
  kBody.scale(0.72, 0.85, 2.35);
  kBody.translate(0, 0, 0.02);
  koiParts.push(kBody);

  const kTailStem = new THREE.ConeGeometry(0.068, 0.26, 7);
  kTailStem.rotateX(-Math.PI * 0.5);
  kTailStem.scale(0.55, 0.82, 1.0);
  kTailStem.translate(0, 0, -0.22);
  koiParts.push(kTailStem);

  const kTailFin = new THREE.PlaneGeometry(0.24, 0.18);
  kTailFin.rotateY(Math.PI * 0.5);
  kTailFin.translate(0, 0.01, -0.36);
  koiParts.push(kTailFin);

  const kDorsal = new THREE.PlaneGeometry(0.18, 0.09);
  kDorsal.rotateY(Math.PI * 0.5);
  kDorsal.translate(0, 0.095, -0.04);
  koiParts.push(kDorsal);

  const kPecL = new THREE.PlaneGeometry(0.12, 0.08);
  kPecL.rotateX(Math.PI * 0.5);
  kPecL.rotateY(0.45);
  kPecL.translate(-0.08, -0.03, 0.08);
  koiParts.push(kPecL);

  const kPecR = new THREE.PlaneGeometry(0.12, 0.08);
  kPecR.rotateX(Math.PI * 0.5);
  kPecR.rotateY(-0.45);
  kPecR.translate(0.08, -0.03, 0.08);
  koiParts.push(kPecR);

  const koiGeo = trackGeo(mergeSimpleGeometries(koiParts));
  for (let i = 0; i < koiParts.length; i++) koiParts[i].dispose();

  const koiPalette = [
    { color: '#f26430', emissive: '#ff8a4c', scale: 1.08, rx: 5.4, rz: 4.3, speed: 0.36, phase: 0.2, dir: 1 },
    { color: '#f5efe6', emissive: '#a8d8ff', scale: 0.96, rx: 4.2, rz: 5.6, speed: 0.42, phase: 1.3, dir: -1 },
    { color: '#f4c038', emissive: '#ffd966', scale: 1.02, rx: 6.1, rz: 3.8, speed: 0.31, phase: 2.4, dir: 1 },
    { color: '#e85838', emissive: '#ff7048', scale: 0.92, rx: 3.4, rz: 4.5, speed: 0.48, phase: 3.5, dir: 1 },
    { color: '#dce8f2', emissive: '#9be2ff', scale: 1.04, rx: 5.8, rz: 5.2, speed: 0.29, phase: 4.7, dir: -1 },
    { color: '#f09438', emissive: '#ffb85c', scale: 0.88, rx: 2.9, rz: 3.5, speed: 0.52, phase: 5.6, dir: -1 },
  ];

  const koiRigs: KoiRig[] = [];
  for (let i = 0; i < koiPalette.length; i++) {
    const cfg = koiPalette[i];
    const uniforms = {
      uTime: { value: 0 },
      uNight: { value: 0 },
      uPhase: { value: cfg.phase * 2.1 },
    };

    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: cfg.color,
        emissive: new THREE.Color(cfg.emissive),
        emissiveIntensity: 0.22,
        roughness: 0.24,
        metalness: 0.14,
        side: THREE.DoubleSide,
      }),
    );
    mat.customProgramCacheKey = () => `koi-swim-${i}`;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uNight = uniforms.uNight;
      shader.uniforms.uPhase = uniforms.uPhase;
      shader.vertexShader =
        `uniform float uTime;\nuniform float uPhase;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float koiTailT = clamp((-transformed.z + 0.24) / 0.68, 0.0, 1.0);
           float koiWave = sin(uTime * 5.6 + uPhase - transformed.z * 7.8) * (0.015 + 0.085 * koiTailT * koiTailT);
           transformed.x += koiWave;`,
        );
      shader.fragmentShader =
        `uniform float uNight;\n` +
        shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           totalEmissiveRadiance *= (0.45 + uNight * 1.15);`,
        );
    };

    const mesh = new THREE.Mesh(koiGeo, mat);
    mesh.scale.setScalar(cfg.scale);
    koiGroup.add(mesh);

    koiRigs.push({
      mesh,
      uniforms,
      rx: cfg.rx,
      rz: cfg.rz,
      speed: cfg.speed,
      phase: cfg.phase,
      depthY: -3.48 - (i % 3) * 0.03,
      direction: cfg.dir,
      wobbleAmp: 0.45 + (i % 2) * 0.25,
    });
  }

  // 6 Shimmering Dragonflies / Moths (3 near Tarn lanterns, 3 over Wardian dew pool)
  const insectsGroup = new THREE.Group();
  insectsGroup.name = 'ShimmeringInsects';
  group.add(insectsGroup);

  const insectBodyGeo = trackGeo(new THREE.CapsuleGeometry(0.014, 0.09, 4, 6));
  insectBodyGeo.rotateX(Math.PI * 0.5);

  const insectWingGeo = trackGeo(new THREE.PlaneGeometry(0.085, 0.032));
  insectWingGeo.translate(0.045, 0, 0);

  const insectWingLGeo = trackGeo(new THREE.PlaneGeometry(0.085, 0.032));
  insectWingLGeo.translate(-0.045, 0, 0);

  const insectBodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#d8b464',
      emissive: new THREE.Color('#ffcf66'),
      emissiveIntensity: 0.9,
      roughness: 0.3,
      metalness: 0.65,
    }),
  );

  const insectWingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ffe69a',
      emissive: new THREE.Color('#ffd478'),
      emissiveIntensity: 0.85,
      roughness: 0.18,
      metalness: 0.35,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    }),
  );

  const insectConfigs = [
    // 3 around Moonlit Tarn lanterns
    { x: TARN_CENTER_X - 7.5, y: -1.85, z: TARN_CENTER_Z + 1.5, rx: 1.4, ry: 0.42, rz: 1.3, speed: 1.35, phase: 0.2, flap: 38 },
    { x: TARN_CENTER_X - 7.1, y: -1.55, z: TARN_CENTER_Z + 2.0, rx: 1.1, ry: 0.36, rz: 1.5, speed: 1.55, phase: 2.1, flap: 42 },
    { x: TARN_CENTER_X - 7.9, y: -2.05, z: TARN_CENTER_Z + 1.1, rx: 1.6, ry: 0.45, rz: 1.1, speed: 1.22, phase: 4.0, flap: 35 },
    // 3 over interior Wardian dew pool (y = 0.85..1.6)
    { x: POOL_CENTER_X, y: 1.15, z: POOL_CENTER_Z, rx: 1.05, ry: 0.28, rz: 0.95, speed: 1.48, phase: 1.1, flap: 40 },
    { x: POOL_CENTER_X + 0.35, y: 1.35, z: POOL_CENTER_Z - 0.25, rx: 0.85, ry: 0.24, rz: 1.1, speed: 1.68, phase: 3.3, flap: 44 },
    { x: POOL_CENTER_X - 0.3, y: 1.02, z: POOL_CENTER_Z + 0.3, rx: 0.92, ry: 0.2, rz: 0.82, speed: 1.32, phase: 5.1, flap: 36 },
  ];

  const insects: InsectRig[] = [];
  for (let i = 0; i < insectConfigs.length; i++) {
    const cfg = insectConfigs[i];
    const root = new THREE.Group();

    const body = new THREE.Mesh(insectBodyGeo, insectBodyMat);
    root.add(body);

    const wingFL = new THREE.Mesh(insectWingLGeo, insectWingMat);
    wingFL.position.set(-0.01, 0.012, 0.018);
    const wingFR = new THREE.Mesh(insectWingGeo, insectWingMat);
    wingFR.position.set(0.01, 0.012, 0.018);

    const wingBL = new THREE.Mesh(insectWingLGeo, insectWingMat);
    wingBL.position.set(-0.01, 0.01, -0.014);
    wingBL.scale.set(0.82, 0.82, 0.82);
    const wingBR = new THREE.Mesh(insectWingGeo, insectWingMat);
    wingBR.position.set(0.01, 0.01, -0.014);
    wingBR.scale.set(0.82, 0.82, 0.82);

    root.add(wingFL, wingFR, wingBL, wingBR);

    const glowMat = trackMat(
      new THREE.SpriteMaterial({
        map: textures.starSprite,
        color: '#ffd97a',
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const glowSprite = new THREE.Sprite(glowMat);
    glowSprite.scale.setScalar(0.32);
    root.add(glowSprite);

    insectsGroup.add(root);
    insects.push({
      root,
      wingFL,
      wingFR,
      wingBL,
      wingBR,
      glowSprite,
      glowMat,
      anchorX: cfg.x,
      anchorY: cfg.y,
      anchorZ: cfg.z,
      rx: cfg.rx,
      ry: cfg.ry,
      rz: cfg.rz,
      speed: cfg.speed,
      phase: cfg.phase,
      flapRate: cfg.flap,
    });
  }

  // =========================================================================
  // 4. 18 DISTANT CIRCLING MOUNTAIN RAVENS / CROWS (1 InstancedMesh)
  // =========================================================================
  const RAVEN_COUNT = 18;
  const ravenParts: THREE.BufferGeometry[] = [];

  const rBody = new THREE.ConeGeometry(0.11, 0.65, 5);
  rBody.rotateX(Math.PI * 0.5);
  ravenParts.push(rBody);

  const rTail = new THREE.PlaneGeometry(0.24, 0.34);
  rTail.rotateX(-Math.PI * 0.5);
  rTail.translate(0, 0, -0.4);
  ravenParts.push(rTail);

  const rWingL = new THREE.PlaneGeometry(0.82, 0.28);
  rWingL.rotateX(-Math.PI * 0.5);
  rWingL.rotateY(0.18);
  rWingL.translate(-0.46, 0.02, -0.04);
  ravenParts.push(rWingL);

  const rWingR = new THREE.PlaneGeometry(0.82, 0.28);
  rWingR.rotateX(-Math.PI * 0.5);
  rWingR.rotateY(-0.18);
  rWingR.translate(0.46, 0.02, -0.04);
  ravenParts.push(rWingR);

  const ravenGeo = trackGeo(mergeSimpleGeometries(ravenParts));
  for (let i = 0; i < ravenParts.length; i++) ravenParts[i].dispose();

  const rand = createPrng(90421);
  const ravenPhases = new Float32Array(RAVEN_COUNT);
  const ravenOrbits: RavenOrbit[] = [];
  for (let i = 0; i < RAVEN_COUNT; i++) {
    ravenPhases[i] = rand() * Math.PI * 2;
    ravenOrbits.push({
      radius: 74 + rand() * 88,
      baseY: 19 + rand() * 26,
      bobAmp: 1.2 + rand() * 2.4,
      bobFreq: 0.35 + rand() * 0.35,
      speed: (0.075 + rand() * 0.075) * (i % 3 === 0 ? -1 : 1),
      phase: rand() * Math.PI * 2,
      scale: 0.9 + rand() * 0.45,
      tilt: (rand() - 0.5) * 0.18,
    });
  }
  ravenGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(ravenPhases, 1));

  const ravenUniforms = {
    uTime: { value: 0 },
  };

  const ravenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#161a22',
      roughness: 0.64,
      metalness: 0.16,
      side: THREE.DoubleSide,
    }),
  );
  ravenMat.customProgramCacheKey = () => 'mountain-ravens-instanced';
  ravenMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = ravenUniforms.uTime;
    shader.vertexShader =
      `attribute float aPhase;\nuniform float uTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float rSpan = abs(transformed.x);
         float rMask = smoothstep(0.08, 0.34, rSpan);
         float rFlap = sin(uTime * 6.5 + aPhase) * 0.42 * rSpan * rMask;
         transformed.y += rFlap;
         transformed.z -= abs(rFlap) * 0.12;`,
      );
  };

  const ravensMesh = new THREE.InstancedMesh(ravenGeo, ravenMat, RAVEN_COUNT);
  ravensMesh.name = 'MountainRavens';
  ravensMesh.frustumCulled = false;
  group.add(ravensMesh);

  // =========================================================================
  // PRE-ALLOCATED SCRATCH OBJECTS FOR ZERO-GC update()
  // =========================================================================
  const _p0 = new THREE.Vector3();
  const _p1 = new THREE.Vector3();
  const _pPrev = new THREE.Vector3();
  const _vel = new THREE.Vector3();
  const _velPrev = new THREE.Vector3();
  const _fwd = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _up = new THREE.Vector3();
  const _worldUp = new THREE.Vector3(0, 1, 0);
  const _mat4 = new THREE.Matrix4();
  const _quat = new THREE.Quaternion();
  const _bankQuat = new THREE.Quaternion();
  const _zAxis = new THREE.Vector3(0, 0, 1);

  const _ravenPos = new THREE.Vector3();
  const _ravenScale = new THREE.Vector3();
  const _ravenQuat = new THREE.Quaternion();
  const _ravenEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const _ravenMat = new THREE.Matrix4();

  const _insectPos = new THREE.Vector3();
  const _insectNext = new THREE.Vector3();

  const sampleOwlPath = (owl: OwlRig, t: number, out: THREE.Vector3) => {
    const a = t * owl.speed + owl.phase;
    if (owl.figureEight) {
      out.set(
        owl.cx + Math.sin(a) * owl.rx,
        owl.baseY + Math.sin(a * 1.5 + 0.6) * owl.ampY,
        owl.cz + Math.sin(a * 0.5 + 0.4) * owl.rz,
      );
    } else {
      out.set(
        owl.cx + Math.cos(a) * owl.rx,
        owl.baseY + Math.sin(a * 2.0) * owl.ampY,
        owl.cz + Math.sin(a) * owl.rz,
      );
    }
  };

  const sampleInsectPath = (ins: InsectRig, t: number, out: THREE.Vector3) => {
    const a = t * ins.speed + ins.phase;
    out.set(
      ins.anchorX + Math.sin(a) * ins.rx + Math.cos(a * 2.3) * 0.18,
      ins.anchorY + Math.sin(a * 1.7 + 0.5) * ins.ry,
      ins.anchorZ + Math.sin(a * 0.8 + 0.9) * ins.rz,
    );
  };

  const update = (elapsed: number, _dt: number, nightFactor: number, windSway: number) => {
    const t = elapsed;

    // 1. Update Gliding Owls
    for (let i = 0; i < owls.length; i++) {
      const owl = owls[i];
      const dtSample = 0.08;
      sampleOwlPath(owl, t, _p0);
      sampleOwlPath(owl, t + dtSample, _p1);
      sampleOwlPath(owl, t - dtSample, _pPrev);

      _vel.subVectors(_p1, _p0);
      _velPrev.subVectors(_p0, _pPrev);

      if (_vel.lengthSq() > 1e-6) {
        _fwd.copy(_vel).normalize();
      } else {
        _fwd.set(0, 0, 1);
      }

      // Compute turn curvature around Y for organic banking
      const turnCross = _velPrev.z * _vel.x - _velPrev.x * _vel.z;
      const bankAngle = THREE.MathUtils.clamp(turnCross * 14.0 + windSway * 0.04, -0.52, 0.52);

      // Wingbeat: alternating active sinusoidal flaps with serene glide pauses
      const beatPhase = (t * owl.flapRate + owl.phase * 1.7) % (Math.PI * 4.0);
      const glideGate = beatPhase < Math.PI * 2.4 ? 1.0 : 0.12;
      const flapWave = Math.sin(beatPhase * 2.0) * glideGate;
      const wingAngle = flapWave * 0.44 + 0.06;

      owl.wingR.rotation.z = wingAngle;
      owl.wingL.rotation.z = -wingAngle;
      owl.outerWingR.rotation.z = flapWave * 0.24 - 0.04;
      owl.outerWingL.rotation.z = -flapWave * 0.24 + 0.04;
      owl.tailFan.rotation.x = -flapWave * 0.08;

      // Subtle vertical stroke lift
      _p0.y -= flapWave * 0.14;
      owl.root.position.copy(_p0);

      // Construct orientation basis (+Z forward along flight tangent)
      _right.crossVectors(_worldUp, _fwd);
      if (_right.lengthSq() < 1e-6) _right.set(1, 0, 0);
      _right.normalize();
      _up.crossVectors(_fwd, _right).normalize();

      _mat4.makeBasis(_right, _up, _fwd);
      _quat.setFromRotationMatrix(_mat4);
      _bankQuat.setFromAxisAngle(_zAxis, bankAngle);
      owl.root.quaternion.copy(_quat).multiply(_bankQuat);

      owl.eyeMat.emissiveIntensity = 0.8 + nightFactor * 1.9;
    }

    // 2. Update Spectral Stag & Does
    spectralUniforms.uNight.value = nightFactor;
    spectralUniforms.uTime.value = t;

    for (let i = 0; i < deerRigs.length; i++) {
      const d = deerRigs[i];
      const breath = 1.0 + Math.sin(t * 1.65 + d.phase) * 0.016;
      d.torso.scale.set(breath, 1.0 + (breath - 1.0) * 0.7, 1.0);
      d.headPivot.rotation.y = Math.sin(t * d.headSweepSpeed + d.phase) * d.headSweepAmp;
      d.headPivot.rotation.x = Math.sin(t * d.headSweepSpeed * 0.65 + d.phase * 1.4) * 0.085;
    }

    // 3. Update Moonlit Tarn Koi
    for (let i = 0; i < koiRigs.length; i++) {
      const k = koiRigs[i];
      k.uniforms.uTime.value = t;
      k.uniforms.uNight.value = nightFactor;

      const ang = t * k.speed * k.direction + k.phase;
      const wobble = Math.sin(ang * 2.0 + k.phase) * k.wobbleAmp;
      const x = TARN_CENTER_X + Math.cos(ang) * (k.rx + wobble * 0.5);
      const z = TARN_CENTER_Z + Math.sin(ang) * (k.rz - wobble * 0.4);

      const angNext = ang + 0.04 * k.direction;
      const wobbleNext = Math.sin(angNext * 2.0 + k.phase) * k.wobbleAmp;
      const nx = TARN_CENTER_X + Math.cos(angNext) * (k.rx + wobbleNext * 0.5);
      const nz = TARN_CENTER_Z + Math.sin(angNext) * (k.rz - wobbleNext * 0.4);

      k.mesh.position.set(x, k.depthY + Math.sin(t * 1.4 + k.phase) * 0.025, z);
      k.mesh.rotation.y = Math.atan2(nx - x, nz - z);
    }

    // Update Shimmering Dragonflies / Moths
    for (let i = 0; i < insects.length; i++) {
      const ins = insects[i];
      sampleInsectPath(ins, t, _insectPos);
      sampleInsectPath(ins, t + 0.05, _insectNext);

      ins.root.position.copy(_insectPos);
      ins.root.rotation.y = Math.atan2(_insectNext.x - _insectPos.x, _insectNext.z - _insectPos.z);

      const flap = Math.sin(t * ins.flapRate + ins.phase) * 0.72;
      ins.wingFL.rotation.z = -flap;
      ins.wingFR.rotation.z = flap;
      ins.wingBL.rotation.z = -flap * 0.85;
      ins.wingBR.rotation.z = flap * 0.85;

      ins.glowMat.opacity = 0.28 + nightFactor * 0.55 + Math.sin(t * 5.0 + ins.phase) * 0.12;
    }

    // 4. Update 18 Instanced Mountain Ravens
    ravenUniforms.uTime.value = t;
    for (let i = 0; i < RAVEN_COUNT; i++) {
      const orb = ravenOrbits[i];
      const ang = t * orb.speed + orb.phase;
      const dir = orb.speed >= 0 ? 1 : -1;

      const x = Math.cos(ang) * orb.radius;
      const z = -22 + Math.sin(ang) * orb.radius;
      const y = orb.baseY + Math.sin(t * orb.bobFreq + orb.phase) * orb.bobAmp;

      _ravenPos.set(x, y, z);
      // Tangent yaw around circle
      const yaw = Math.atan2(-Math.sin(ang) * dir, Math.cos(ang) * dir);
      _ravenEuler.set(orb.tilt, yaw, -0.22 * dir);
      _ravenQuat.setFromEuler(_ravenEuler);
      _ravenScale.setScalar(orb.scale);
      _ravenMat.compose(_ravenPos, _ravenQuat, _ravenScale);

      ravensMesh.setMatrixAt(i, _ravenMat);
    }
    ravensMesh.instanceMatrix.needsUpdate = true;
  };

  // Initialize pose at t = 0 so initial frame is clean
  update(0, 0, 0, 0);

  const dispose = () => {
    for (let i = 0; i < geometries.length; i++) {
      geometries[i].dispose();
    }
    for (let i = 0; i < materials.length; i++) {
      materials[i].dispose();
    }
  };

  return {
    group,
    update,
    dispose,
  };
}
