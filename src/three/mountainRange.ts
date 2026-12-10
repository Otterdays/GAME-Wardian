import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';

export interface MountainRangeAssembly {
  group: THREE.Group;
  update: (elapsed: number, nightFactor: number) => void;
}

/** Deterministic 2D hash in [0, 1]. */
function hash2(ix: number, iz: number): number {
  const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Smooth 2D value noise in [0, 1]. */
function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

/** Ridged multifractal fBM producing crisp alpine ridges, cols, and crags. */
function ridgedFbm(x: number, z: number, octaves = 5): number {
  let sum = 0;
  let amp = 0.54;
  let freq = 1.0;
  let weight = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = valueNoise2D(x * freq, z * freq);
    let signal = 1.0 - Math.abs(n * 2.0 - 1.0);
    signal = signal * signal * weight;
    weight = THREE.MathUtils.clamp(signal * 1.85, 0.18, 1.0);
    sum += signal * amp;
    norm += amp;
    // Rotate domain slightly per octave to break grid alignment
    const nx = x * 0.8 - z * 0.6;
    const nz = x * 0.6 + z * 0.8;
    x = nx + 11.3;
    z = nz - 7.7;
    freq *= 2.06;
    amp *= 0.48;
  }
  return sum / Math.max(norm, 0.001);
}

interface RingSpec {
  name: string;
  innerR: number;
  outerR: number;
  segsA: number;
  segsR: number;
  baseY: number;
  maxHeight: number;
  freq: number;
  seedOffset: number;
  peakPos: number; // radial t where crest peaks (0..1)
  northPassDepth: number;
}

function buildMountainRingGeometry(
  spec: RingSpec,
  groundOuterY: (x: number, z: number) => number,
): THREE.BufferGeometry {
  const { innerR, outerR, segsA, segsR, baseY, maxHeight, freq, seedOffset, peakPos, northPassDepth } = spec;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cBase = new THREE.Color('#131b1f');
  const cMid = new THREE.Color('#27323b');
  const cPeak = new THREE.Color('#9fb2c4');
  const cTmp = new THREE.Color();

  for (let rIdx = 0; rIdx <= segsR; rIdx++) {
    const rt = rIdx / segsR;
    const rad = THREE.MathUtils.lerp(innerR, outerR, rt);

    // Asymmetric alpine profile: steep inner valley face rising to jagged crest, then dropping outside
    const profile =
      rt < peakPos
        ? Math.pow(Math.sin((rt / peakPos) * (Math.PI * 0.5)), 1.38)
        : Math.pow(Math.cos(((rt - peakPos) / (1 - peakPos)) * (Math.PI * 0.5)), 1.25);

    for (let aIdx = 0; aIdx <= segsA; aIdx++) {
      const ang = (aIdx / segsA) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const wx = ca * rad;
      const wz = sa * rad;

      // Subtle domain warp for organic spurs & glacial cirques
      const warpX = (valueNoise2D(wx * freq * 0.48 + seedOffset, wz * freq * 0.48) - 0.5) * 42.0;
      const warpZ = (valueNoise2D(wx * freq * 0.48 - 19.4, wz * freq * 0.48 + seedOffset) - 0.5) * 42.0;

      const ridge = ridgedFbm((wx + warpX) * freq + seedOffset, (wz + warpZ) * freq - seedOffset, 5);
      const macroSwell = 0.62 + 0.38 * valueNoise2D(wx * freq * 0.35 + 4.1, wz * freq * 0.35 - 3.2);

      // Carve a brooding high alpine pass framing the North Avenue (-Z, ang = 1.5*PI)
      const northDelta = Math.atan2(Math.sin(ang - Math.PI * 1.5), Math.cos(ang - Math.PI * 1.5));
      const passFactor = 1.0 - northPassDepth * Math.exp(-(northDelta * northDelta) / 0.095);

      const h = profile * maxHeight * (0.32 + 0.88 * ridge * macroSwell) * passFactor;

      // Seamlessly seat inner skirt into groundOuterY; drop outer skirt below horizon
      let y: number;
      if (rIdx === 0) {
        y = Math.min(groundOuterY(wx, wz) - 1.4, baseY);
      } else if (rIdx === segsR) {
        y = -18.0;
      } else {
        const floorBlend = THREE.MathUtils.lerp(groundOuterY(wx, wz) - 0.8, baseY, THREE.MathUtils.smoothstep(rt, 0.0, 0.25));
        y = floorBlend + h;
      }

      positions.push(wx, y, wz);
      // World-proportional UVs for crisp rock strata normal mapping
      uvs.push((aIdx / segsA) * 36.0, rt * 7.5);

      const hNorm = THREE.MathUtils.clamp((y - baseY) / Math.max(1, maxHeight * 0.82), 0, 1);
      cTmp.copy(cBase).lerp(cMid, THREE.MathUtils.smoothstep(hNorm, 0.05, 0.45));
      if (hNorm > 0.42) {
        cTmp.lerp(cPeak, THREE.MathUtils.smoothstep(hNorm, 0.42, 0.92) * 0.72);
      }
      colors.push(cTmp.r, cTmp.g, cTmp.b);
    }
  }

  const stride = segsA + 1;
  for (let rIdx = 0; rIdx < segsR; rIdx++) {
    for (let aIdx = 0; aIdx < segsA; aIdx++) {
      const a = rIdx * stride + aIdx;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      // Counter-clockwise when viewed from +Y / valley interior -> normals face UP & INWARD
      indices.push(a, d, b);
      indices.push(b, d, c);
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

export function buildAlpineMountainRange(
  textures: ProceduralTextureSet,
  groundOuterY: (x: number, z: number) => number,
): MountainRangeAssembly {
  const group = new THREE.Group();
  group.name = 'DistantAlpineMountainRange';

  const mtnUniforms = {
    uTime: { value: 0 },
    uNight: { value: 0.35 },
    uMoonDir: { value: new THREE.Vector3(-0.48, 0.42, -0.77).normalize() },
  };

  const createMountainMaterial = (isOuterMassif: boolean) => {
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: textures.mountainRockNormal,
      normalScale: new THREE.Vector2(isOuterMassif ? 1.85 : 1.55, isOuterMassif ? 1.85 : 1.55),
      roughness: 0.94,
      metalness: 0.02,
      envMapIntensity: isOuterMassif ? 0.14 : 0.2,
    });
    mat.customProgramCacheKey = () => (isOuterMassif ? 'alpine_massif_eerie_v1' : 'alpine_foothill_eerie_v1');
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = mtnUniforms.uTime;
      shader.uniforms.uNight = mtnUniforms.uNight;
      shader.uniforms.uMoonDir = mtnUniforms.uMoonDir;
      shader.vertexShader =
        `varying vec3 vMtnWPos;\nvarying vec3 vMtnWNorm;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vMtnWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
           vMtnWNorm = normalize(mat3(modelMatrix) * objectNormal);`,
        );
      shader.fragmentShader =
        `uniform float uTime;\nuniform float uNight;\nuniform vec3 uMoonDir;\nvarying vec3 vMtnWPos;\nvarying vec3 vMtnWNorm;\n
         float mHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
         float mNoise(vec2 p) {
           vec2 i = floor(p);
           vec2 f = fract(p);
           vec2 u = f * f * (3.0 - 2.0 * f);
           return mix(
             mix(mHash(i), mHash(i + vec2(1.0, 0.0)), u.x),
             mix(mHash(i + vec2(0.0, 1.0)), mHash(i + vec2(1.0, 1.0)), u.x),
             u.y
           );
         }\n` +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
             vec3 wNorm = normalize(vMtnWNorm);
             float alt = vMtnWPos.y;
             float steep = 1.0 - clamp(wNorm.y, 0.0, 1.0);

             // Multi-scale rock strata & scree grain
             float strata = mNoise(vec2(vMtnWPos.x * 0.045 + vMtnWPos.z * 0.045, alt * 0.16));
             float crag = mNoise(vMtnWPos.xz * 0.085);
             float detail = mNoise(vMtnWPos.xz * 0.28 + vec2(alt * 0.14, 0.0));

             // Sub-alpine dark conifer foothills -> dark wet basalt/slate cliffs -> wind-scoured alpine snow
             vec3 foothillPine = mix(vec3(0.07, 0.12, 0.11), vec3(0.11, 0.17, 0.15), crag);
             vec3 cliffBasalt = mix(vec3(0.14, 0.17, 0.21), vec3(0.29, 0.33, 0.38), strata * 0.65 + detail * 0.35);
             vec3 alpineSnow = mix(vec3(0.58, 0.68, 0.80), vec3(0.86, 0.91, 0.97), detail * 0.45 + 0.55);

             float treeLine = smoothstep(14.0, 32.0, alt + (crag - 0.5) * 14.0);
             vec3 rockCol = mix(foothillPine, cliffBasalt, clamp(treeLine + steep * 0.72, 0.0, 1.0));

             // Snow clings to upper ridges, saddles, and shallower ledges; steep faces stay dark craggy rock
             float snowLine = smoothstep(${isOuterMassif ? '30.0' : '22.0'}, ${isOuterMassif ? '66.0' : '42.0'}, alt + (strata - 0.5) * 18.0);
             float snowHold = snowLine * smoothstep(0.68, 0.22, steep + (detail - 0.5) * 0.16);
             vec3 col = mix(rockCol, alpineSnow, snowHold * 0.88);

             // Eerie nocturnal brooding palette shift: deeper abyssal slate-indigo shadows at night
             vec3 eerieShadow = vec3(0.035, 0.055, 0.095);
             col = mix(col, mix(eerieShadow, col * vec3(0.45, 0.56, 0.76), 0.58), uNight * ${isOuterMassif ? '0.78' : '0.58'});

             // Drifting ghostly low-elevation mist clinging to mountain flanks
             float mistDrift = mNoise(vMtnWPos.xz * 0.018 + vec2(uTime * 0.012, -uTime * 0.008));
             float mistBand = smoothstep(38.0, 2.0, alt) * smoothstep(-6.0, 8.0, alt) * (0.45 + 0.55 * mistDrift);
             vec3 mistTint = mix(vec3(0.32, 0.38, 0.45), vec3(0.09, 0.15, 0.24), uNight);
             col = mix(col, mistTint, mistBand * (0.34 + uNight * 0.38));

             diffuseColor.rgb = col;`,
          )
          .replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
             vec3 emNorm = normalize(vMtnWNorm);
             vec3 viewW = normalize(cameraPosition - vMtnWPos);
             float fresnelRim = pow(1.0 - max(dot(emNorm, viewW), 0.0), 2.8);
             float moonGraze = smoothstep(-0.15, 0.68, dot(emNorm, uMoonDir));
             float crestMask = smoothstep(${isOuterMassif ? '26.0' : '18.0'}, ${isOuterMassif ? '84.0' : '46.0'}, vMtnWPos.y);

             // Haunting cold moonlit rim silhouette along high jagged ridges at night
             float eeriePulse = 0.88 + 0.12 * sin(uTime * 0.45 + vMtnWPos.x * 0.015);
             vec3 moonRimCol = vec3(0.24, 0.38, 0.58);
             totalEmissiveRadiance += moonRimCol * (fresnelRim * 0.55 + moonGraze * 0.28) * crestMask * uNight * eeriePulse * ${isOuterMassif ? '0.68' : '0.45'};

             // Subtle eerie spectral mist luminescence in the deep nocturnal valley gaps
             float lowMist = smoothstep(26.0, 0.0, vMtnWPos.y) * smoothstep(-8.0, 6.0, vMtnWPos.y);
             float wisp = mNoise(vMtnWPos.xz * 0.025 - vec2(uTime * 0.016, uTime * 0.01));
             totalEmissiveRadiance += vec3(0.055, 0.095, 0.155) * lowMist * wisp * uNight * 0.72;`,
          );
    };
    return mat;
  };

  // 1. Inner Craggy Foothill & Spur Ring (r = 188..322)
  const innerGeo = buildMountainRingGeometry(
    {
      name: 'InnerAlpineFoothills',
      innerR: 188.0,
      outerR: 322.0,
      segsA: 180,
      segsR: 12,
      baseY: 4.5,
      maxHeight: 54.0,
      freq: 0.0115,
      seedOffset: 17.3,
      peakPos: 0.56,
      northPassDepth: 0.52,
    },
    groundOuterY,
  );
  const innerMesh = new THREE.Mesh(innerGeo, createMountainMaterial(false));
  innerMesh.name = 'AlpineFoothillRing';
  group.add(innerMesh);

  // 2. Outer Towering Jagged Alpine Massif Ring (r = 285..535)
  const outerGeo = buildMountainRingGeometry(
    {
      name: 'OuterAlpineMassif',
      innerR: 285.0,
      outerR: 535.0,
      segsA: 200,
      segsR: 14,
      baseY: 6.0,
      maxHeight: 132.0,
      freq: 0.0072,
      seedOffset: 83.9,
      peakPos: 0.48,
      northPassDepth: 0.34,
    },
    groundOuterY,
  );
  const outerMesh = new THREE.Mesh(outerGeo, createMountainMaterial(true));
  outerMesh.name = 'AlpineMassifRing';
  group.add(outerMesh);

  // 3. Drifting Eerie Valley Mist Veil Ring (single additive/transparent shader band at r = 215..305)
  const mistRingGeo = new THREE.CylinderGeometry(235.0, 212.0, 34.0, 96, 1, true);
  mistRingGeo.translate(0, 15.0, 0);
  const mistRingUniforms = {
    uTime: { value: 0 },
    uNight: { value: 0.35 },
  };
  const mistRingMat = new THREE.ShaderMaterial({
    uniforms: mistRingUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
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
        float ang = atan(vWPos.z, vWPos.x);
        float driftA = n2(vec2(ang * 4.5 + uTime * 0.018, vUv.y * 2.4));
        float driftB = n2(vec2(ang * 9.5 - uTime * 0.026, vUv.y * 4.8 + 3.1));
        float veil = smoothstep(0.26, 0.84, driftA * 0.62 + driftB * 0.38);
        float vFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.16, vUv.y);
        float alpha = veil * vFade * (0.14 + uNight * 0.24);
        if (alpha < 0.005) discard;
        vec3 col = mix(vec3(0.46, 0.54, 0.62), vec3(0.14, 0.22, 0.36), uNight);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const mistRingMesh = new THREE.Mesh(mistRingGeo, mistRingMat);
  mistRingMesh.name = 'EerieMountainMistCollar';
  mistRingMesh.renderOrder = 3;
  group.add(mistRingMesh);

  group.traverse((obj) => {
    obj.updateMatrix();
    obj.matrixAutoUpdate = false;
  });

  return {
    group,
    update: (elapsed: number, nightFactor: number) => {
      mtnUniforms.uTime.value = elapsed;
      mtnUniforms.uNight.value = nightFactor;
      mistRingUniforms.uTime.value = elapsed;
      mistRingUniforms.uNight.value = nightFactor;
    },
  };
}
