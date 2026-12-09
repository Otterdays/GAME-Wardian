import * as THREE from 'three';
import { groundHeightAt, VESSEL_INNER_RADIUS } from './terrain';
import type { ProceduralTextureSet } from './textures';

export interface AtmosphereController {
  updateLighting: (timeOfDay: number) => void;
  updateEffects: (dt: number, elapsed: number, mist: number, rain: number) => void;
  setSoundEnabled: (enabled: boolean, rainIntensity: number) => void;
  dispose: () => void;
}

interface MistParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  phase: number;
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
  { h: 0, skyTop: '#0b101d', horizon: '#121928', sun: '#7d98d6', sunInt: 0.45, hemiSky: '#3b4e7c', hemiGround: '#141916', hemiInt: 0.42, glowInt: 1.45, beam: 0.04 },
  { h: 5.5, skyTop: '#1f233a', horizon: '#453445', sun: '#ff9666', sunInt: 1.05, hemiSky: '#7d7398', hemiGround: '#241e1a', hemiInt: 0.55, glowInt: 0.7, beam: 0.22 },
  { h: 7.5, skyTop: '#3e6282', horizon: '#c8a78c', sun: '#ffd39d', sunInt: 2.25, hemiSky: '#a8cbe8', hemiGround: '#3d3328', hemiInt: 0.72, glowInt: 0.1, beam: 0.34 },
  { h: 12.5, skyTop: '#4e7898', horizon: '#bfc9c4', sun: '#fff8ec', sunInt: 2.85, hemiSky: '#c7e2f5', hemiGround: '#4a4337', hemiInt: 0.85, glowInt: 0.0, beam: 0.14 },
  { h: 17.5, skyTop: '#3d5170', horizon: '#c48f68', sun: '#ffa858', sunInt: 2.45, hemiSky: '#9fb4d4', hemiGround: '#3d2f24', hemiInt: 0.68, glowInt: 0.25, beam: 0.38 },
  { h: 19.75, skyTop: '#182138', horizon: '#413954', sun: '#8ea4df', sunInt: 0.75, hemiSky: '#586c9c', hemiGround: '#1c1f1c', hemiInt: 0.48, glowInt: 1.1, beam: 0.06 },
  { h: 24, skyTop: '#0b101d', horizon: '#121928', sun: '#7d98d6', sunInt: 0.45, hemiSky: '#3b4e7c', hemiGround: '#141916', hemiInt: 0.42, glowInt: 1.45, beam: 0.04 },
];

const _cA = new THREE.Color();
const _cB = new THREE.Color();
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
  // 1. Sky Cyclorama Gradient Dome
  const skyUniforms = {
    uTopColor: { value: new THREE.Color('#3d5170') },
    uHorizonColor: { value: new THREE.Color('#c48f68') },
    uSunDir: { value: new THREE.Vector3(0.5, 0.5, 0.5) },
    uSunColor: { value: new THREE.Color('#ffa858') },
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
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y * 1.15 + 0.08, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.62));
        float sunGlow = pow(max(dot(normalize(vWorldDir), normalize(uSunDir)), 0.0), 14.0);
        col += uSunColor * sunGlow * 0.28;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(22, 28, 18), skyMat);
  skyDome.name = 'SkyDome';
  scene.add(skyDome);

  const fog = new THREE.FogExp2('#c48f68', 0.038);
  scene.fog = fog;
  scene.background = skyUniforms.uHorizonColor.value.clone();

  // 2. Balanced Studio Lighting Rig (Tight 1024 shadow frustum cached by dirty flag!)
  const sunLight = new THREE.DirectionalLight('#ffa858', 2.45);
  sunLight.position.set(4.5, 4.2, 3.5);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 1.0;
  sunLight.shadow.camera.far = 14.0;
  const d = 2.65;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.024;
  sunLight.shadow.radius = 2.5;
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight('#9fb4d4', '#3d2f24', 0.68);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight('#8ab5cc', 0.48);
  rimLight.position.set(-4.5, 3.0, -4.0);
  scene.add(rimLight);

  const interiorGlow = new THREE.PointLight('#ffd294', 0.25, 6.2, 1.8);
  interiorGlow.position.set(0, 2.25, 0);
  scene.add(interiorGlow);

  // 3. Soft Sunbeam Shafts (God Rays) entering through glass canopy
  const beamUniforms = {
    uColor: { value: new THREE.Color('#ffbd76') },
    uOpacity: { value: 0.25 },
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
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        float fresnel = pow(max(dot(normalize(vNormalV), normalize(vViewPos)), 0.0), 1.9);
        float verticalFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
        float alpha = fresnel * verticalFade * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
  const beamGroup = new THREE.Group();
  const beamGeo = new THREE.CylinderGeometry(0.26, 0.95, 4.6, 16, 1, true);
  const beamOffsets = [
    [0, 0, 0],
    [-0.55, 0.1, 0.35],
    [0.5, -0.05, -0.35],
  ];
  beamOffsets.forEach(([ox, oy, oz], idx) => {
    const shaft = new THREE.Mesh(beamGeo, beamMat);
    shaft.position.set(ox, 1.65 + oy, oz);
    shaft.scale.setScalar(idx === 0 ? 1.0 : 0.72);
    shaft.renderOrder = 8;
    beamGroup.add(shaft);
  });
  scene.add(beamGroup);

  // 4. Floating Golden Dust Motes / Spores in the Air
  const MOTE_COUNT = 64;
  const motePositions = new Float32Array(MOTE_COUNT * 3);
  const moteBase: Array<{ x: number; y: number; z: number; phase: number; speed: number }> = [];
  for (let i = 0; i < MOTE_COUNT; i++) {
    const x = (Math.random() - 0.5) * 3.8;
    const y = 0.55 + Math.random() * 2.1;
    const z = (Math.random() - 0.5) * 3.8;
    moteBase.push({ x, y, z, phase: Math.random() * Math.PI * 2, speed: 0.35 + Math.random() * 0.45 });
    motePositions[i * 3] = x;
    motePositions[i * 3 + 1] = y;
    motePositions[i * 3 + 2] = z;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    map: textures.mistSprite,
    size: 0.085,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: new THREE.Color('#ffe0ab'),
  });
  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.frustumCulled = false;
  motePoints.renderOrder = 8;
  scene.add(motePoints);

  // 5. Internal Drifting Mist Particle System
  const MIST_COUNT = 120;
  const mistParticles: MistParticle[] = [];
  const mistPositions = new Float32Array(MIST_COUNT * 3);

  for (let i = 0; i < MIST_COUNT; i++) {
    const angle = Math.random() * Math.PI * 2;
    const rad = Math.sqrt(Math.random()) * (VESSEL_INNER_RADIUS * 0.82);
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    const y = groundHeightAt(x, z) + 0.08 + Math.random() * 0.9;
    mistParticles.push({
      x,
      y,
      z,
      vx: (Math.random() - 0.5) * 0.09,
      vz: (Math.random() - 0.5) * 0.09,
      phase: Math.random() * Math.PI * 2,
    });
    mistPositions[i * 3] = x;
    mistPositions[i * 3 + 1] = y;
    mistPositions[i * 3 + 2] = z;
  }

  const mistGeo = new THREE.BufferGeometry();
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPositions, 3));
  const mistMat = new THREE.PointsMaterial({
    map: textures.mistSprite,
    size: 0.74,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    color: new THREE.Color('#dcece5'),
    sizeAttenuation: true,
  });
  const mistPoints = new THREE.Points(mistGeo, mistMat);
  mistPoints.renderOrder = 6;
  mistPoints.frustumCulled = false;
  scene.add(mistPoints);

  // 6. Gentle Rain System + Impact Ripples
  const RAIN_COUNT = 180;
  const rainDrops: RainDrop[] = [];
  const rainPositions = new Float32Array(RAIN_COUNT * 6);

  function respawnDrop(drop: RainDrop, randomY = false) {
    const angle = Math.random() * Math.PI * 2;
    const rad = Math.sqrt(Math.random()) * (VESSEL_INNER_RADIUS * 0.8);
    drop.x = Math.cos(angle) * rad;
    drop.z = Math.sin(angle) * rad;
    const roofCeiling = 2.45 - (rad / VESSEL_INNER_RADIUS) * 0.95;
    const floor = groundHeightAt(drop.x, drop.z);
    drop.y = randomY ? floor + Math.random() * (roofCeiling - floor) : roofCeiling;
    drop.speed = 2.4 + Math.random() * 1.1;
    drop.len = 0.09 + Math.random() * 0.07;
  }

  for (let i = 0; i < RAIN_COUNT; i++) {
    const dItem: RainDrop = { x: 0, y: 1, z: 0, speed: 2.8, len: 0.1 };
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

  const RIPPLE_COUNT = 16;
  const ripples: Ripple[] = [];
  const rippleGeo = new THREE.RingGeometry(0.015, 0.025, 18);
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
    r.mesh.position.set(x, y + 0.018, z);
    r.mesh.scale.setScalar(1);
    r.mesh.visible = true;
  }

  const audio = new ProceduralRainAudio();

  function updateLighting(timeOfDay: number) {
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
    fog.color.copy(skyUniforms.uHorizonColor.value);
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(skyUniforms.uHorizonColor.value);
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

    interiorGlow.intensity = THREE.MathUtils.lerp(k0.glowInt, k1.glowInt, t);

    // Sunbeams track solar color & intensity
    beamUniforms.uColor.value.copy(sunLight.color);
    beamUniforms.uOpacity.value = THREE.MathUtils.lerp(k0.beam, k1.beam, t) * 0.42;
    moteMat.color.copy(sunLight.color).lerp(_cWhite, 0.35);

    const dayAngle = ((h - 6) / 12) * Math.PI;
    const isNight = h < 5.5 || h > 19.5;
    const elev = isNight
      ? Math.PI * 0.28
      : THREE.MathUtils.clamp(Math.sin(dayAngle) * 1.05 + 0.18, 0.16, Math.PI * 0.44);
    const azimuth = isNight ? -0.9 : (h - 12) * 0.24;

    const dist = 6.8;
    _sunPos.set(
      Math.sin(azimuth) * Math.cos(elev) * dist,
      Math.sin(elev) * dist,
      Math.cos(azimuth) * Math.cos(elev) * dist,
    );
    sunLight.position.copy(_sunPos);
    skyUniforms.uSunDir.value.copy(_sunPos).normalize();

    // Tilt sunbeam shafts along incoming solar direction
    _beamDir.copy(_sunPos).normalize();
    beamGroup.quaternion.setFromUnitVectors(_up, _beamDir);

    mistMat.color.set('#dcece5').lerp(sunLight.color, 0.28);
  }

  function updateEffects(dt: number, elapsed: number, mist: number, rain: number) {
    // Motes drift lazily
    const motePos = moteGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < MOTE_COUNT; i++) {
      const m = moteBase[i];
      motePos.setXYZ(
        i,
        m.x + Math.sin(elapsed * m.speed + m.phase) * 0.12,
        m.y + Math.cos(elapsed * m.speed * 0.8 + m.phase) * 0.08,
        m.z + Math.cos(elapsed * m.speed * 0.6 + m.phase) * 0.12,
      );
    }
    motePos.needsUpdate = true;

    // Mist
    mistPoints.visible = mist > 0.01;
    if (mistPoints.visible) {
      mistMat.opacity = mist * 0.32;
      const posArr = mistGeo.attributes.position as THREE.BufferAttribute;
      const maxR = VESSEL_INNER_RADIUS * 0.84;

      for (let i = 0; i < MIST_COUNT; i++) {
        const p = mistParticles[i];
        const swirl = 0.14 * dt;
        const nx = p.x * Math.cos(swirl) - p.z * Math.sin(swirl) + p.vx * dt;
        const nz = p.x * Math.sin(swirl) + p.z * Math.cos(swirl) + p.vz * dt;
        const dist = Math.hypot(nx, nz);
        if (dist > maxR) {
          const s = maxR / dist;
          p.x = nx * s;
          p.z = nz * s;
          p.vx *= -1;
          p.vz *= -1;
        } else {
          p.x = nx;
          p.z = nz;
        }
        const bob = Math.sin(elapsed * 0.75 + p.phase) * 0.0018;
        p.y = THREE.MathUtils.clamp(p.y + bob, groundHeightAt(p.x, p.z) + 0.06, 1.55);
        posArr.setXYZ(i, p.x, p.y, p.z);
      }
      posArr.needsUpdate = true;
    }

    // Rain
    const activeCount = Math.floor(rain * RAIN_COUNT);
    rainLines.visible = activeCount > 0;
    if (rainLines.visible) {
      rainMat.opacity = 0.22 + rain * 0.36;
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

    // Ripples
    for (let i = 0; i < RIPPLE_COUNT; i++) {
      const r = ripples[i];
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.maxAge) {
        r.active = false;
        r.mesh.visible = false;
      } else {
        const progress = r.age / r.maxAge;
        r.mesh.scale.setScalar(1 + progress * 3.8);
        r.material.opacity = (1 - progress) * (0.25 + rain * 0.35);
      }
    }
  }

  return {
    updateLighting,
    updateEffects,
    setSoundEnabled: (enabled, rainIntensity) => audio.setState(enabled, rainIntensity),
    dispose: () => {
      audio.dispose();
      skyMat.dispose();
      skyDome.geometry.dispose();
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

const _cWhite = new THREE.Color('#ffffff');
