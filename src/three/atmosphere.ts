import * as THREE from 'three';
import type { VisualSettings } from '../types/terrarium';
import { TARN_CENTER_X, TARN_CENTER_Z } from './outerSanctuary';
import { groundHeightAt, VESSEL_INNER_RADIUS } from './terrain';
import type { ProceduralTextureSet } from './textures';

export interface AtmosphereController {
  updateLighting: (timeOfDay: number) => number;
  updateEffects: (
    dt: number,
    elapsed: number,
    mist: number,
    rain: number,
    windPhase: number,
    windSway: number,
  ) => void;
  setVisualSettings: (settings: VisualSettings) => void;
  setPixelRatio: (pixelRatio: number) => void;
  setSoundEnabled: (enabled: boolean, rainIntensity: number) => void;
  playMistSpritz: () => void;
  dispose: () => void;
}

interface RainDrop {
  x: number;
  y: number;
  z: number;
  speed: number;
  len: number;
}

interface Ripple {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
  active: boolean;
}

const KEYFRAMES = [
  { h: 0, skyTop: '#050912', horizon: '#0b1320', sun: '#7390cf', sunInt: 0.58, hemiSky: '#3b4f7d', hemiGround: '#131a22', hemiInt: 0.42, glowInt: 2.1, beam: 0.14, night: 1.0 },
  { h: 5.5, skyTop: '#131829', horizon: '#2e2532', sun: '#f59262', sunInt: 1.05, hemiSky: '#5e587a', hemiGround: '#1a1715', hemiInt: 0.44, glowInt: 1.18, beam: 0.24, night: 0.5 },
  { h: 7.5, skyTop: '#21384c', horizon: '#4c5c66', sun: '#f5ca92', sunInt: 1.45, hemiSky: '#7599b8', hemiGround: '#24211b', hemiInt: 0.46, glowInt: 0.24, beam: 0.3, night: 0.1 },
  { h: 12.5, skyTop: '#28455c', horizon: '#546b78', sun: '#fff3de', sunInt: 1.62, hemiSky: '#8cb2cc', hemiGround: '#2b2822', hemiInt: 0.5, glowInt: 0.1, beam: 0.18, night: 0.0 },
  { h: 17.5, skyTop: '#192638', horizon: '#463832', sun: '#f7a254', sunInt: 1.58, hemiSky: '#6b819e', hemiGround: '#211c17', hemiInt: 0.46, glowInt: 0.88, beam: 0.4, night: 0.35 },
  { h: 19.75, skyTop: '#0c1222', horizon: '#1d1c2e', sun: '#849cd6', sunInt: 0.76, hemiSky: '#445885', hemiGround: '#151b23', hemiInt: 0.42, glowInt: 1.85, beam: 0.16, night: 0.85 },
  { h: 24, skyTop: '#050912', horizon: '#0b1320', sun: '#7390cf', sunInt: 0.58, hemiSky: '#3b4f7d', hemiGround: '#131a22', hemiInt: 0.42, glowInt: 2.1, beam: 0.14, night: 1.0 },
];

const _cA = new THREE.Color();
const _cB = new THREE.Color();
const _cWhite = new THREE.Color('#ffffff');
const _cMoonBeam = new THREE.Color('#92b5ee');
const _cMoonRim = new THREE.Color('#6f91cc');
const _cDayRim = new THREE.Color('#7ea8c4');
const _sunPos = new THREE.Vector3();
const _beamDir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

class ProceduralRainAudio {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private source: AudioBufferSourceNode | null = null;

  setState(enabled: boolean, rainIntensity: number) {
    if (enabled && !this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const bufferSize = ctx.sampleRate * 3;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.04 * white) / 1.04;
        lastOut = data[i];
        data[i] *= 2.4;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1150;
      filter.Q.value = 0.75;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start();

      this.ctx = ctx;
      this.gain = gain;
      this.source = source;
    }

    if (this.ctx && this.gain) {
      if (enabled && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      const target = enabled ? 0.03 + rainIntensity * 0.14 : 0;
      this.gain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.15);
    }
  }

  playSpritz(enabled: boolean) {
    if (!enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.36);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.34));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 2600;

    const spritzGain = this.ctx.createGain();
    spritzGain.gain.setValueAtTime(0.001, now);
    spritzGain.gain.linearRampToValueAtTime(0.14, now + 0.03);
    spritzGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    src.connect(filter);
    filter.connect(spritzGain);
    spritzGain.connect(this.ctx.destination);
    src.start(now);
  }

  dispose() {
    if (this.source) {
      try {
        this.source.stop();
      } catch {
        // ignore
      }
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export function createAtmosphereController(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): AtmosphereController {
  const initialPixelRatio = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75);

  // 1. Expanded Enchanted Sky Cyclorama Dome (Radius 76 for long zoom-out views)
  const skyUniforms = {
    uTopColor: { value: new THREE.Color('#1e2c3e') },
    uHorizonColor: { value: new THREE.Color('#5a463c') },
    uSunDir: { value: new THREE.Vector3(0.5, 0.5, 0.5) },
    uSunColor: { value: new THREE.Color('#ffaa58') },
    uNightFactor: { value: 0.35 },
    uStarBrightness: { value: 1.0 },
    uTime: { value: 0.0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uNightFactor;
      uniform float uStarBrightness;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      vec2 hash22(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.xx + p3.yz) * p3.zy);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float starLayer(vec2 uv, float scale, float density, float time) {
        vec2 gv = fract(uv * scale) - 0.5;
        vec2 id = floor(uv * scale);
        vec2 rnd = hash22(id);
        float exist = step(density, rnd.x);
        vec2 offset = (rnd - 0.5) * 0.68;
        float d = length(gv - offset);
        float size = 0.032 + rnd.y * 0.055;
        float core = smoothstep(size, 0.0, d);
        float twinkle = 0.62 + 0.38 * sin(time * (1.4 + rnd.y * 3.0) + rnd.x * 50.0);
        return core * core * exist * twinkle;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y * 1.15 + 0.15, 0.0, 1.0);
        vec3 col = mix(uHorizonColor * 0.7, uTopColor, pow(h, 0.65));

        vec2 skyUv = dir.xz / (max(dir.y, 0.12) + 0.35);
        float cloudA = noise2(skyUv * 2.1 + vec2(uTime * 0.006, uTime * 0.003));
        float cloudB = noise2(skyUv * 4.6 - vec2(uTime * 0.01, 0.0));
        float clouds = smoothstep(0.46, 0.86, cloudA * 0.65 + cloudB * 0.35) * smoothstep(0.04, 0.45, dir.y);
        vec3 nightCloudCol = vec3(0.16, 0.22, 0.31);
        vec3 cloudCol = mix(mix(uHorizonColor * 1.18, uSunColor * 0.72, 0.25), nightCloudCol, uNightFactor * 0.85);
        col = mix(col, cloudCol, clouds * (0.28 - uNightFactor * 0.08));

        // Northern aurora ribbon
        if (uNightFactor > 0.2 && uStarBrightness > 0.01 && dir.y > 0.04) {
          float northArc = smoothstep(0.35, -0.55, dir.z) * smoothstep(0.04, 0.26, dir.y) * smoothstep(0.65, 0.16, dir.y);
          float ribbon = noise2(vec2(dir.x * 3.2 + uTime * 0.025, dir.y * 4.0 - uTime * 0.018));
          float aurora = northArc * smoothstep(0.48, 0.82, ribbon) * uNightFactor * clamp(uStarBrightness, 0.0, 1.5);
          col += mix(vec3(0.14, 0.56, 0.48), vec3(0.30, 0.48, 0.76), dir.y * 1.6) * aurora * 0.26;
        }

        // Sun bloom
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float sunGlow = pow(sunDot, 14.0) * (1.0 - uNightFactor * 0.65);
        float sunDisc = smoothstep(0.996, 0.999, sunDot) * (1.0 - uNightFactor * 0.85);
        col += uSunColor * (sunGlow * 0.32 + sunDisc * 0.75);

        // Crescent Moon & Halo
        if (uNightFactor > 0.1 && dir.y > 0.02) {
          vec3 moonDir = normalize(vec3(-0.48, 0.42, -0.77));
          float mCos = dot(dir, moonDir);
          float moonHalo = pow(max(mCos, 0.0), 22.0) * uNightFactor;
          float moonDisc = smoothstep(0.9983, 0.9988, mCos);
          vec3 shadowOffsetDir = normalize(moonDir + vec3(0.028, 0.016, 0.0));
          float crescentCut = smoothstep(0.9982, 0.9987, dot(dir, shadowOffsetDir));
          float crescent = clamp(moonDisc - crescentCut * 0.96, 0.0, 1.0) * uNightFactor;
          col += vec3(0.76, 0.85, 0.98) * moonHalo * 0.28 + vec3(0.96, 0.98, 1.0) * crescent * 1.15;
        }

        // Pinpoint multi-scale stars & Milky Way
        float starMask = smoothstep(0.05, 0.26, dir.y) * smoothstep(0.08, 0.62, uNightFactor) * uStarBrightness;
        if (starMask > 0.01) {
          vec2 sphereUv = vec2(atan(dir.z, dir.x) * 0.62, asin(clamp(dir.y, -1.0, 1.0)) * 1.15);
          float milkyBand = exp(-pow((sphereUv.x * 0.32 + sphereUv.y - 0.55) * 3.1, 2.0));
          float dust = noise2(sphereUv * 7.5) * milkyBand;
          col += vec3(0.24, 0.30, 0.44) * dust * starMask * 0.24;

          float s1 = starLayer(sphereUv, 26.0, 0.84, uTime);
          float s2 = starLayer(sphereUv + vec2(3.7, 1.9), 46.0, 0.78, uTime * 1.15);
          float s3 = starLayer(sphereUv + vec2(8.1, 5.2), 78.0, 0.72, uTime * 0.85);
          vec3 starTint = mix(vec3(0.84, 0.91, 1.0), vec3(1.0, 0.93, 0.80), hash21(floor(sphereUv * 26.0)));
          col += starTint * (s1 * 1.12 + s2 * 0.68 + s3 * 0.38) * starMask;

          // Subtle periodic shooting star across upper night vault
          float mCycle = floor(uTime / 14.0);
          float mT = fract(uTime / 14.0);
          if (mT < 0.075) {
            float mProg = mT / 0.075;
            vec2 mAnchor = vec2(hash21(vec2(mCycle, 2.3)) * 2.2 - 1.1, 0.55 + hash21(vec2(mCycle, 7.1)) * 0.45);
            vec2 mPos = mAnchor + vec2(mProg * 0.75, -mProg * 0.28);
            vec2 dVec = sphereUv - mPos;
            float along = dot(dVec, normalize(vec2(-0.75, 0.28)));
            float perp = abs(dot(dVec, normalize(vec2(0.28, 0.75))));
            float streak = exp(-perp * 260.0) * smoothstep(0.22, 0.0, along) * step(0.0, along);
            float env = sin(mProg * 3.14159);
            col += vec3(0.92, 0.96, 1.0) * streak * env * starMask * 1.65;
          }
        }

        // Subtle warm conservatory candle glow softly warming the twilight horizon band
        float warmRim = smoothstep(0.26, -0.08, dir.y) * smoothstep(-0.22, 0.04, dir.y) * uNightFactor;
        col += vec3(0.95, 0.58, 0.25) * warmRim * 0.09;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(840, 44, 28), skyMat);
  skyDome.name = 'SkyDome';
  scene.add(skyDome);

  // 1b. Crisp 3D Twinkling Constellation Stars (Expanded shell 680..770)
  const STAR_COUNT = 640;
  const starPositions = new Float32Array(STAR_COUNT * 3);
  const starColors = new Float32Array(STAR_COUNT * 3);
  const starSizes = new Float32Array(STAR_COUNT);
  const starPhases = new Float32Array(STAR_COUNT);
  const starPalette = [
    new THREE.Color('#ffffff'),
    new THREE.Color('#cde0ff'),
    new THREE.Color('#ffe8c4'),
    new THREE.Color('#b6d4ff'),
  ];
  for (let i = 0; i < STAR_COUNT; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.14 + Math.random() * 0.86);
    const rad = 680.0 + Math.random() * 90.0;
    starPositions[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = rad * Math.cos(phi);
    starPositions[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);

    const sc = starPalette[i % starPalette.length];
    starColors[i * 3] = sc.r;
    starColors[i * 3 + 1] = sc.g;
    starColors[i * 3 + 2] = sc.b;
    starSizes[i] = i % 9 === 0 ? 1.65 + Math.random() * 0.8 : 0.7 + Math.random() * 0.8;
    starPhases[i] = Math.random() * Math.PI * 2;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeo.setAttribute('aColor', new THREE.BufferAttribute(starColors, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));

  const starUniforms = {
    uMap: { value: textures.starSprite },
    uTime: { value: 0 },
    uVisibility: { value: 0.35 },
    uBrightness: { value: 1.0 },
    uPixelRatio: { value: initialPixelRatio },
  };
  const starMat = new THREE.ShaderMaterial({
    uniforms: starUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vColor = aColor;
        vTwinkle = 0.62 + 0.38 * sin(uTime * (1.4 + mod(aPhase, 2.2)) + aPhase * 7.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * uPixelRatio * (980.0 / max(-mv.z, 1.0)), 1.6, 24.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uVisibility;
      uniform float uBrightness;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float alpha = tex.a * vTwinkle * uVisibility * uBrightness;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(vColor * tex.rgb * 1.15, clamp(alpha, 0.0, 1.0));
      }
    `,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.name = 'CelestialStars';
  starPoints.frustumCulled = false;
  scene.add(starPoints);

  const fog = new THREE.FogExp2('#3d322c', 0.0028);
  scene.fog = fog;
  scene.background = skyUniforms.uHorizonColor.value.clone();

  // 2. Balanced Conservatory Lighting Rig (Expanded Sanctuary Shadow Frustum)
  const sunLight = new THREE.DirectionalLight('#ffaa58', 2.1);
  sunLight.position.set(42.0, 48.0, 34.0);
  sunLight.castShadow = !isSoftwareGl;
  const shadowRes = isSoftwareGl ? 1024 : 2048;
  sunLight.shadow.mapSize.set(shadowRes, shadowRes);
  sunLight.shadow.camera.near = 2.0;
  sunLight.shadow.camera.far = 220.0;
  const d = 76.0;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.045;
  sunLight.shadow.radius = 2.8;
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight('#7d92b0', '#241d16', 0.54);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight('#7ea8c4', 0.5);
  rimLight.position.set(-22.0, 16.0, -18.0);
  scene.add(rimLight);

  const interiorGlow = new THREE.PointLight('#ffd294', 0.9, 24.0, 1.35);
  interiorGlow.position.set(0, 5.4, 0);
  scene.add(interiorGlow);

  const candleCanopyLight = new THREE.PointLight('#ffc16b', 1.25, 42.0, 1.15);
  candleCanopyLight.position.set(0, 10.6, 0);
  scene.add(candleCanopyLight);

  const ghWarmLightA = new THREE.PointLight('#ffa94d', 0.96, 36.0, 1.25);
  ghWarmLightA.position.set(-12.2, 5.2, -8.8);
  scene.add(ghWarmLightA);

  const ghWarmLightB = new THREE.PointLight('#ffac52', 0.96, 36.0, 1.25);
  ghWarmLightB.position.set(12.2, 5.2, 8.8);
  scene.add(ghWarmLightB);

  const yuleTreeLight = new THREE.PointLight('#ffb852', 0.95, 32.0, 1.25);
  yuleTreeLight.position.set(-9.4, 2.2, -14.8);
  scene.add(yuleTreeLight);

  const portalLight = new THREE.PointLight('#ffb55a', 1.0, 32.0, 1.3);
  portalLight.position.set(0, 2.4, -24.5);
  scene.add(portalLight);

  const gladeLanternLight = new THREE.PointLight('#ffb05c', 1.15, 48.0, 1.2);
  gladeLanternLight.position.set(0, 2.2, -44.0);
  scene.add(gladeLanternLight);

  const tarnLanternLight = new THREE.PointLight('#ffba6b', 1.05, 44.0, 1.2);
  tarnLanternLight.position.set(28.5, 1.6, -28.0);
  scene.add(tarnLanternLight);

  const tardisPoolGlow = new THREE.PointLight('#52d1b2', 0.65, 11.5, 1.5);
  tardisPoolGlow.position.set(0.8, 1.9, 0.9);
  scene.add(tardisPoolGlow);

  // 3. Conservatory Cathedral Sunbeam & Moonbeam Shafts
  const beamUniforms = {
    uColor: { value: new THREE.Color('#ffbd76') },
    uOpacity: { value: 0.16 },
    uTime: { value: 0.0 },
  };
  const beamMat = new THREE.ShaderMaterial({
    uniforms: beamUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vNormalV = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;

      float bHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float bNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(bHash(i), bHash(i + vec2(1.0, 0.0)), f.x),
          mix(bHash(i + vec2(0.0, 1.0)), bHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        float ndv = max(dot(normalize(vNormalV), normalize(vViewPos)), 0.0);
        float fresnel = pow(ndv, 2.35);
        float verticalFade = smoothstep(0.0, 0.42, vUv.y) * smoothstep(1.0, 0.18, vUv.y);
        float curtain = 0.78 + 0.22 * sin(vUv.x * 25.13 + uTime * 0.45) * cos(vUv.y * 6.5 - uTime * 0.3);
        float moteA = bNoise(vec2(vUv.x * 22.0 + uTime * 0.18, vUv.y * 14.0 - uTime * 0.24));
        float moteB = bNoise(vec2(vUv.x * 46.0 - uTime * 0.26, vUv.y * 28.0 - uTime * 0.38));
        float shimmer = 0.76 + 0.42 * smoothstep(0.45, 0.92, moteA * 0.6 + moteB * 0.4);
        float alpha = fresnel * verticalFade * curtain * shimmer * uOpacity;
        vec3 warmCore = mix(uColor, vec3(1.0, 0.95, 0.84), pow(ndv, 3.0) * 0.35);
        gl_FragColor = vec4(warmCore, alpha);
      }
    `,
  });
  const beamGroup = new THREE.Group();
  const beamGeo = new THREE.CylinderGeometry(0.95, 3.45, 14.8, 16, 1, true);
  const beamOffsets = [
    [0, 0, 0],
    [-2.4, 0.36, 1.45],
    [2.1, -0.1, -1.35],
    [0.65, 0.7, 2.1],
  ];
  beamOffsets.forEach(([ox, oy, oz], idx) => {
    const shaft = new THREE.Mesh(beamGeo, beamMat);
    shaft.position.set(ox, 4.9 + oy, oz);
    shaft.scale.setScalar(idx === 0 ? 1.05 : idx === 3 ? 0.65 : 0.78);
    shaft.renderOrder = 8;
    beamGroup.add(shaft);
  });
  scene.add(beamGroup);

  // 4. GPU-Driven Firefly Wisps & Golden Conservatory Spores (Zero CPU Loop)
  const MOTE_COUNT = 420;
  const motePositions = new Float32Array(MOTE_COUNT * 3);
  const moteParams = new Float32Array(MOTE_COUNT * 4);
  for (let i = 0; i < MOTE_COUNT; i++) {
    const inside = i < 110;
    const outerForest = i >= 210;
    const nearTarn = i >= 360;
    const rad = inside
      ? Math.sqrt(Math.random()) * (VESSEL_INNER_RADIUS * 0.88)
      : outerForest
        ? 25.0 + Math.random() * 82.0
        : 8.6 + Math.random() * 11.4;
    const ang = Math.random() * Math.PI * 2;
    const x = nearTarn ? TARN_CENTER_X + Math.cos(ang) * (2.5 + Math.random() * 11.5) : Math.cos(ang) * rad;
    const z = nearTarn ? TARN_CENTER_Z + Math.sin(ang) * (2.5 + Math.random() * 11.5) : Math.sin(ang) * rad;
    const y = inside
      ? 0.9 + Math.random() * 4.9
      : outerForest
        ? -3.1 + Math.random() * 9.5
        : 0.4 + Math.random() * 9.6;

    motePositions[i * 3] = x;
    motePositions[i * 3 + 1] = y;
    motePositions[i * 3 + 2] = z;

    moteParams[i * 4] = Math.random() * Math.PI * 2; // phase
    moteParams[i * 4 + 1] = 0.35 + Math.random() * 0.55; // speed
    moteParams[i * 4 + 2] = nearTarn ? 0.24 + Math.random() * 0.16 : 0.16 + Math.random() * 0.13; // size
    moteParams[i * 4 + 3] = outerForest ? 1.35 : 1.05; // glow boost
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  moteGeo.setAttribute('aParams', new THREE.BufferAttribute(moteParams, 4));
  const moteUniforms = {
    uMap: { value: textures.candleGlowSprite },
    uTime: { value: 0 },
    uPixelRatio: { value: initialPixelRatio },
    uColor: { value: new THREE.Color('#ffe0ab') },
    uOpacity: { value: 0.58 },
  };
  const moteMat = new THREE.ShaderMaterial({
    uniforms: moteUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec4 aParams;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vPulse;
      void main() {
        float phase = aParams.x;
        float spd = aParams.y;
        vec3 p = position;
        p.x += sin(uTime * spd + phase) * 0.22;
        p.y += cos(uTime * spd * 0.8 + phase) * 0.16;
        p.z += cos(uTime * spd * 0.62 + phase * 1.3) * 0.22;
        vPulse = (0.52 + 0.48 * sin(uTime * (1.7 + spd) + phase * 3.0)) * aParams.w;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(aParams.z * uPixelRatio * (520.0 / max(-mv.z, 0.5)), 2.0, 32.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vPulse;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float a = tex.a * uOpacity * vPulse;
        if (a < 0.01) discard;
        gl_FragColor = vec4(uColor * tex.rgb, a);
      }
    `,
  });
  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.frustumCulled = false;
  motePoints.renderOrder = 8;
  scene.add(motePoints);

  // 5. GPU-Driven Internal TARDIS Glen Swirling Mist System (Zero CPU Loop)
  const MIST_COUNT = 260;
  const mistBasePositions = new Float32Array(MIST_COUNT * 3); // (radius, yBase, angle)
  const mistParams = new Float32Array(MIST_COUNT * 3); // (angSpeed, phase, size)

  for (let i = 0; i < MIST_COUNT; i++) {
    const angle = Math.random() * Math.PI * 2;
    const rad = Math.sqrt(Math.random()) * (VESSEL_INNER_RADIUS * 0.86);
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    const y = groundHeightAt(x, z) + 0.22 + Math.random() * 2.4;
    mistBasePositions[i * 3] = rad;
    mistBasePositions[i * 3 + 1] = y;
    mistBasePositions[i * 3 + 2] = angle;

    mistParams[i * 3] = (Math.random() > 0.2 ? 0.08 : -0.05) + Math.random() * 0.07;
    mistParams[i * 3 + 1] = Math.random() * Math.PI * 2;
    mistParams[i * 3 + 2] = 1.45 + Math.random() * 0.7;
  }

  const mistGeo = new THREE.BufferGeometry();
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistBasePositions, 3));
  mistGeo.setAttribute('aParams', new THREE.BufferAttribute(mistParams, 3));
  const mistUniforms = {
    uMap: { value: textures.mistSprite },
    uTime: { value: 0 },
    uPixelRatio: { value: initialPixelRatio },
    uColor: { value: new THREE.Color('#dcece5') },
    uOpacity: { value: 0.0 },
  };
  const mistMat = new THREE.ShaderMaterial({
    uniforms: mistUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec3 aParams;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vFade;
      void main() {
        float rad = position.x;
        float yBase = position.y;
        float ang = position.z + uTime * aParams.x;
        float rOsc = rad + sin(uTime * 0.45 + aParams.y) * 0.22;
        vec3 p = vec3(cos(ang) * rOsc, yBase + sin(uTime * 0.65 + aParams.y) * 0.2, sin(ang) * rOsc);
        vFade = 0.72 + 0.28 * sin(uTime * 0.55 + aParams.y);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(aParams.z * uPixelRatio * (460.0 / max(-mv.z, 0.7)), 8.0, 175.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vFade;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float a = tex.a * uOpacity * vFade;
        if (a < 0.005) discard;
        gl_FragColor = vec4(uColor * tex.rgb, a);
      }
    `,
  });
  const mistPoints = new THREE.Points(mistGeo, mistMat);
  mistPoints.renderOrder = 6;
  mistPoints.frustumCulled = false;
  scene.add(mistPoints);

  // 6. Gentle Rain System + Impact Ripples inside Expanded 2x Dome
  const RAIN_COUNT = 340;
  const rainDrops: RainDrop[] = [];
  const rainPositions = new Float32Array(RAIN_COUNT * 6);

  function respawnDrop(drop: RainDrop, randomY = false) {
    const angle = Math.random() * Math.PI * 2;
    const rad = Math.sqrt(Math.random()) * (VESSEL_INNER_RADIUS * 0.85);
    drop.x = Math.cos(angle) * rad;
    drop.z = Math.sin(angle) * rad;
    const roofCeiling = 7.6 - (rad / VESSEL_INNER_RADIUS) * 3.1;
    const floor = groundHeightAt(drop.x, drop.z);
    drop.y = randomY ? floor + Math.random() * Math.max(0.4, roofCeiling - floor) : roofCeiling;
    drop.speed = 3.8 + Math.random() * 1.6;
    drop.len = 0.18 + Math.random() * 0.12;
  }

  for (let i = 0; i < RAIN_COUNT; i++) {
    const dItem: RainDrop = { x: 0, y: 1, z: 0, speed: 2.8, len: 0.12 };
    respawnDrop(dItem, true);
    rainDrops.push(dItem);
  }

  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: new THREE.Color('#cfe8eb'),
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.renderOrder = 7;
  rainLines.frustumCulled = false;
  scene.add(rainLines);

  const RIPPLE_COUNT = 20;
  const ripples: Ripple[] = [];
  const rippleGeo = new THREE.RingGeometry(0.02, 0.032, 16);
  rippleGeo.rotateX(-Math.PI / 2);

  for (let i = 0; i < RIPPLE_COUNT; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#d8eef0'),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(rippleGeo, mat);
    mesh.visible = false;
    mesh.renderOrder = 5;
    scene.add(mesh);
    ripples.push({ mesh, material: mat, age: 0, maxAge: 0.55, active: false });
  }
  let rippleCursor = 0;

  function spawnRipple(x: number, y: number, z: number) {
    const r = ripples[rippleCursor];
    rippleCursor = (rippleCursor + 1) % RIPPLE_COUNT;
    r.active = true;
    r.age = 0;
    r.maxAge = 0.45 + Math.random() * 0.25;
    r.mesh.position.set(x, y + 0.02, z);
    r.mesh.scale.setScalar(1);
    r.mesh.visible = true;
  }

  // 7. GPU-Driven Outer Light Snowfall (Pre-allocated 1150 flakes across expanded woods, 0 CPU cost)
  const SNOW_COUNT = 1150;
  const snowPositions = new Float32Array(SNOW_COUNT * 3);
  const snowParams = new Float32Array(SNOW_COUNT * 4);

  for (let i = 0; i < SNOW_COUNT; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 23.0 + Math.sqrt(Math.random()) * 92.0;
    snowPositions[i * 3] = Math.cos(a) * r;
    snowPositions[i * 3 + 1] = -3.6 + Math.random() * 25.0;
    snowPositions[i * 3 + 2] = Math.sin(a) * r;

    snowParams[i * 4] = 0.55 + Math.random() * 0.55; // fallSpeed
    snowParams[i * 4 + 1] = 0.24 + Math.random() * 0.36; // swayAmp
    snowParams[i * 4 + 2] = Math.random() * Math.PI * 2; // phase
    snowParams[i * 4 + 3] = i / SNOW_COUNT; // normalized visibility threshold
  }

  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
  snowGeo.setAttribute('aParams', new THREE.BufferAttribute(snowParams, 4));
  const snowUniforms = {
    uMap: { value: textures.snowSprite },
    uTime: { value: 0 },
    uWindPhase: { value: 0 },
    uWindSway: { value: 1.0 },
    uDensity: { value: 0.72 / 1.5 },
    uPixelRatio: { value: initialPixelRatio },
    uColor: { value: new THREE.Color('#eef6ff') },
    uOpacity: { value: 0.64 },
  };
  const snowMat = new THREE.ShaderMaterial({
    uniforms: snowUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec4 aParams;
      uniform float uTime;
      uniform float uWindPhase;
      uniform float uWindSway;
      uniform float uDensity;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        if (aParams.w > uDensity) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vAlpha = 0.0;
          return;
        }
        float fallSpeed = aParams.x;
        float swayAmp = aParams.y * (0.35 + uWindSway * 0.85);
        float phase = aParams.z;
        float span = 25.0;
        float y = mod(position.y - uTime * fallSpeed + 3.8, span) - 3.8;
        float driftX = sin(uWindPhase * 0.65 + phase) * swayAmp;
        float driftZ = cos(uWindPhase * 0.52 + phase * 1.3) * swayAmp;
        vec3 p = vec3(position.x + driftX, y, position.z + driftZ);

        float verticalFade = smoothstep(-3.8, -1.6, y) * smoothstep(21.2, 18.0, y);
        vAlpha = verticalFade * (0.75 + 0.25 * sin(uTime + phase));

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((0.26 + mod(phase, 0.14)) * uPixelRatio * (520.0 / max(-mv.z, 1.0)), 1.5, 16.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        if (vAlpha < 0.01) discard;
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float a = tex.a * uOpacity * vAlpha;
        if (a < 0.01) discard;
        gl_FragColor = vec4(uColor * tex.rgb, a);
      }
    `,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.name = 'OuterLightSnow';
  snowPoints.frustumCulled = false;
  snowPoints.renderOrder = 7;
  scene.add(snowPoints);

  const audio = new ProceduralRainAudio();
  let nightStarVisibility = 0.35;
  let userStarBrightness = 1.0;
  let userFogDensity = 1.0;
  let lastNightFactor = 0.35;
  let interiorBaseInt = 0.85;
  let canopyBaseInt = 0.95;
  let yuleBaseInt = 0.72;
  let ghWarmBase = 0.88;

  function updateLighting(timeOfDay: number): number {
    const h = ((timeOfDay % 24) + 24) % 24;
    let k0 = KEYFRAMES[0];
    let k1 = KEYFRAMES[1];
    for (let i = 0; i < KEYFRAMES.length - 1; i++) {
      if (h >= KEYFRAMES[i].h && h <= KEYFRAMES[i + 1].h) {
        k0 = KEYFRAMES[i];
        k1 = KEYFRAMES[i + 1];
        break;
      }
    }
    const span = Math.max(0.001, k1.h - k0.h);
    const t = THREE.MathUtils.smoothstep((h - k0.h) / span, 0, 1);

    _cA.set(k0.skyTop);
    _cB.set(k1.skyTop);
    skyUniforms.uTopColor.value.copy(_cA).lerp(_cB, t);

    _cA.set(k0.horizon);
    _cB.set(k1.horizon);
    skyUniforms.uHorizonColor.value.copy(_cA).lerp(_cB, t);
    fog.color.copy(skyUniforms.uHorizonColor.value).multiplyScalar(0.75);
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(fog.color);
    }

    _cA.set(k0.sun);
    _cB.set(k1.sun);
    sunLight.color.copy(_cA).lerp(_cB, t);
    skyUniforms.uSunColor.value.copy(sunLight.color);
    sunLight.intensity = THREE.MathUtils.lerp(k0.sunInt, k1.sunInt, t);

    _cA.set(k0.hemiSky);
    _cB.set(k1.hemiSky);
    hemiLight.color.copy(_cA).lerp(_cB, t);

    _cA.set(k0.hemiGround);
    _cB.set(k1.hemiGround);
    hemiLight.groundColor.copy(_cA).lerp(_cB, t);
    hemiLight.intensity = THREE.MathUtils.lerp(k0.hemiInt, k1.hemiInt, t);

    const nightFactor = THREE.MathUtils.lerp(k0.night, k1.night, t);
    lastNightFactor = nightFactor;
    // Keep daylight crisp and clear while thickening atmospheric haze at night for eerie alpine depth
    fog.density = (0.0016 + nightFactor * 0.0014) * userFogDensity;
    skyUniforms.uNightFactor.value = nightFactor;
    nightStarVisibility = THREE.MathUtils.smoothstep(nightFactor, 0.06, 0.58);
    starUniforms.uVisibility.value = nightStarVisibility;
    starPoints.visible = nightStarVisibility * userStarBrightness > 0.01;

    rimLight.color.copy(_cDayRim).lerp(_cMoonRim, nightFactor);
    rimLight.intensity = 0.32 + nightFactor * 0.24;

    snowUniforms.uColor.value.set('#eef6ff').lerp(sunLight.color, 0.22);
    snowUniforms.uOpacity.value = 0.56 + nightFactor * 0.28;
    interiorBaseInt = THREE.MathUtils.lerp(k0.glowInt, k1.glowInt, t);
    canopyBaseInt = 0.28 + nightFactor * 1.45;
    yuleBaseInt = 0.34 + nightFactor * 1.38;
    ghWarmBase = 0.24 + nightFactor * 1.3;
    interiorGlow.intensity = interiorBaseInt;
    candleCanopyLight.intensity = canopyBaseInt;
    yuleTreeLight.intensity = yuleBaseInt;
    ghWarmLightA.intensity = ghWarmBase;
    ghWarmLightB.intensity = ghWarmBase;
    portalLight.intensity = 0.18 + nightFactor * 1.35;
    gladeLanternLight.intensity = 0.16 + nightFactor * 1.28;
    tardisPoolGlow.intensity = 0.35 + nightFactor * 0.92;

    beamUniforms.uColor.value.copy(sunLight.color).lerp(_cMoonBeam, nightFactor * 0.55);
    beamUniforms.uOpacity.value = THREE.MathUtils.lerp(k0.beam, k1.beam, t) * 0.38;
    moteUniforms.uColor.value.copy(sunLight.color).lerp(_cWhite, 0.35);

    const dayAngle = ((h - 6) / 12) * Math.PI;
    const isNight = h < 5.5 || h > 19.5;
    const elev = isNight
      ? Math.PI * 0.28
      : THREE.MathUtils.clamp(Math.sin(dayAngle) * 1.05 + 0.18, 0.16, Math.PI * 0.44);
    const azimuth = isNight ? -0.9 : (h - 12) * 0.24;

    const dist = 74.0;
    _sunPos.set(
      Math.sin(azimuth) * Math.cos(elev) * dist,
      Math.sin(elev) * dist,
      Math.cos(azimuth) * Math.cos(elev) * dist,
    );
    sunLight.position.copy(_sunPos);
    skyUniforms.uSunDir.value.copy(_sunPos).normalize();

    _beamDir.copy(_sunPos).normalize();
    beamGroup.quaternion.setFromUnitVectors(_up, _beamDir);

    mistUniforms.uColor.value.set('#dcece5').lerp(sunLight.color, 0.28);
    return nightFactor;
  }

  function updateEffects(
    dt: number,
    elapsed: number,
    mist: number,
    rain: number,
    windPhase: number,
    windSway: number,
  ) {
    skyUniforms.uTime.value = elapsed;
    starUniforms.uTime.value = elapsed;
    starPoints.rotation.y = elapsed * 0.003;

    const candleShimmer = 1.0 + Math.sin(elapsed * 4.3) * 0.045 + Math.cos(elapsed * 7.1) * 0.025;
    interiorGlow.intensity = interiorBaseInt * candleShimmer;
    candleCanopyLight.intensity = canopyBaseInt * candleShimmer;
    ghWarmLightA.intensity = ghWarmBase * (0.97 + Math.sin(elapsed * 3.1 + 0.8) * 0.035);
    ghWarmLightB.intensity = ghWarmBase * (0.97 + Math.cos(elapsed * 3.4 + 1.5) * 0.035);
    yuleTreeLight.intensity = yuleBaseInt * (0.98 + Math.sin(elapsed * 2.9) * 0.04);
    beamUniforms.uTime.value = elapsed;

    snowUniforms.uTime.value = elapsed;
    snowUniforms.uWindPhase.value = windPhase;
    snowUniforms.uWindSway.value = windSway;

    moteUniforms.uTime.value = elapsed;

    mistPoints.visible = mist > 0.01;
    if (mistPoints.visible) {
      mistUniforms.uTime.value = elapsed;
      mistUniforms.uOpacity.value = mist * 0.3;
    }

    const activeCount = Math.floor(rain * RAIN_COUNT);
    rainLines.visible = activeCount > 0;
    if (rainLines.visible) {
      rainMat.opacity = 0.22 + rain * 0.34;
      const posArr = rainGeo.attributes.position as THREE.BufferAttribute;
      rainGeo.setDrawRange(0, activeCount * 2);

      for (let i = 0; i < activeCount; i++) {
        const dItem = rainDrops[i];
        dItem.y -= dItem.speed * dt;
        const floor = groundHeightAt(dItem.x, dItem.z);
        if (dItem.y <= floor) {
          if (Math.random() < 0.35) {
            spawnRipple(dItem.x, floor, dItem.z);
          }
          respawnDrop(dItem, false);
        }
        const idx = i * 2;
        posArr.setXYZ(idx, dItem.x, dItem.y, dItem.z);
        posArr.setXYZ(idx + 1, dItem.x, dItem.y + dItem.len, dItem.z);
      }
      posArr.needsUpdate = true;
    }

    for (let i = 0; i < RIPPLE_COUNT; i++) {
      const r = ripples[i];
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.maxAge) {
        r.active = false;
        r.mesh.visible = false;
      } else {
        const progress = r.age / r.maxAge;
        r.mesh.scale.setScalar(1 + progress * 4.2);
        r.material.opacity = (1 - progress) * (0.25 + rain * 0.35);
      }
    }
  }

  function setVisualSettings(settings: VisualSettings) {
    userStarBrightness = settings.starBrightness;
    skyUniforms.uStarBrightness.value = settings.starBrightness;
    starUniforms.uBrightness.value = settings.starBrightness;
    starPoints.visible = nightStarVisibility * userStarBrightness > 0.01;

    snowUniforms.uDensity.value = settings.snowIntensity / 1.5;
    snowPoints.visible = settings.snowIntensity > 0.01;

    motePoints.visible = settings.fireflies;
    sunLight.castShadow = !isSoftwareGl && settings.shadows;
    userFogDensity = THREE.MathUtils.clamp(settings.fogDensity ?? 1.0, 0.2, 2.5);
    fog.density = (0.0016 + lastNightFactor * 0.0014) * userFogDensity;
  }

  function setPixelRatio(pixelRatio: number) {
    starUniforms.uPixelRatio.value = pixelRatio;
    moteUniforms.uPixelRatio.value = pixelRatio;
    mistUniforms.uPixelRatio.value = pixelRatio;
    snowUniforms.uPixelRatio.value = pixelRatio;
  }

  return {
    updateLighting,
    updateEffects,
    setVisualSettings,
    setPixelRatio,
    setSoundEnabled: (enabled, rainIntensity) => audio.setState(enabled, rainIntensity),
    playMistSpritz: () => audio.playSpritz(true),
    dispose: () => {
      audio.dispose();
      skyMat.dispose();
      skyDome.geometry.dispose();
      starGeo.dispose();
      starMat.dispose();
      snowGeo.dispose();
      snowMat.dispose();
      beamGeo.dispose();
      beamMat.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      mistGeo.dispose();
      mistMat.dispose();
      rainGeo.dispose();
      rainMat.dispose();
      rippleGeo.dispose();
      ripples.forEach((r) => r.material.dispose());
    },
  };
}
