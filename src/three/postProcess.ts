import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export interface PostProcessPipeline {
  render: () => void;
  setSize: (width: number, height: number, pixelRatio: number) => void;
  setEnabled: (enabled: boolean) => void;
  setBloomStrength: (strength: number) => void;
  setNightFactor: (nightFactor: number) => void;
  dispose: () => void;
}

const BASE_BLOOM_STRENGTH = 0.36;
const BLOOM_RADIUS = 0.55;
const BLOOM_THRESHOLD = 0.86;
const NIGHT_BLOOM_BOOST = 0.28; // up to 1.28x at nightFactor = 1

const VIGNETTE_DAY = 0.18;
const VIGNETTE_NIGHT = 0.32;
const FILM_GRAIN_AMOUNT = 0.012;

/**
 * Lightweight Atmospheric Filmic Vignette & Nocturnal Tone Pass.
 * Operates in linear HDR space prior to OutputPass (ACESFilmicToneMapping + sRGB).
 */
const AtmosphericVignetteShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uNight: { value: 0.0 },
    uTime: { value: 0.0 },
    uVignette: { value: VIGNETTE_DAY },
    uGrain: { value: FILM_GRAIN_AMOUNT },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uNight;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 color = texel.rgb;

      // Subtle cool-indigo shadow depth & warm highlight polish at night
      if (uNight > 0.001) {
        float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
        float shadowWeight = smoothstep(0.35, 0.0, luma);
        float highlightWeight = smoothstep(0.45, 1.4, luma);

        vec3 shadowTint = mix(vec3(1.0), vec3(0.88, 0.93, 1.10), uNight * shadowWeight * 0.45);
        vec3 highlightTint = mix(vec3(1.0), vec3(1.06, 1.01, 0.93), uNight * highlightWeight * 0.35);
        color *= shadowTint * highlightTint;
      }

      // Delicate corner vignetting
      vec2 centered = (vUv - 0.5) * vec2(1.0, 0.92);
      float dist = length(centered);
      float vig = smoothstep(0.32, 0.88, dist);
      color *= max(0.0, 1.0 - uVignette * vig);

      // Ultra-fine film micro-grain (attenuated in deep blacks)
      float lumaPost = dot(color, vec3(0.2126, 0.7152, 0.0722));
      float grain = hash12(vUv * 1024.0 + vec2(uTime * 17.3, uTime * 31.7)) - 0.5;
      color = max(color + grain * uGrain * (0.25 + 0.75 * smoothstep(0.0, 0.25, lumaPost)), vec3(0.0));

      gl_FragColor = vec4(color, texel.a);
    }
  `,
};

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

export function createPostProcessPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  isSoftwareGl: boolean,
): PostProcessPipeline {
  let enabled = !isSoftwareGl && renderer.capabilities.isWebGL2;
  let bloomStrength = BASE_BLOOM_STRENGTH;
  let nightFactor = 0;
  let disposed = false;

  let renderTarget: THREE.WebGLRenderTarget | null = null;
  let composer: EffectComposer | null = null;
  let renderPass: RenderPass | null = null;
  let bloomPass: UnrealBloomPass | null = null;
  let vignettePass: ShaderPass | null = null;
  let outputPass: OutputPass | null = null;

  const canUseComposer = renderer.capabilities.isWebGL2 && !isSoftwareGl;

  if (canUseComposer) {
    try {
      const sizeVec = new THREE.Vector2();
      renderer.getSize(sizeVec);
      const pixelRatio = renderer.getPixelRatio();
      const width = Math.max(1, Math.floor(sizeVec.x));
      const height = Math.max(1, Math.floor(sizeVec.y));
      const rtWidth = Math.max(1, Math.floor(width * pixelRatio));
      const rtHeight = Math.max(1, Math.floor(height * pixelRatio));

      renderTarget = new THREE.WebGLRenderTarget(rtWidth, rtHeight, {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        samples: renderer.capabilities.isWebGL2 && !isSoftwareGl ? 4 : 0,
      });

      composer = new EffectComposer(renderer, renderTarget);
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);

      renderPass = new RenderPass(scene, camera);
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        BASE_BLOOM_STRENGTH,
        BLOOM_RADIUS,
        BLOOM_THRESHOLD,
      );
      vignettePass = new ShaderPass(AtmosphericVignetteShader);
      outputPass = new OutputPass();

      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.addPass(vignettePass);
      composer.addPass(outputPass);
    } catch {
      // Clean up any partial resources and fall back to direct rendering
      outputPass?.material?.dispose();
      outputPass?.dispose();
      vignettePass?.material?.dispose();
      vignettePass?.dispose();
      bloomPass?.dispose();
      renderPass?.dispose();
      composer?.dispose();
      renderTarget?.dispose();

      outputPass = null;
      vignettePass = null;
      bloomPass = null;
      renderPass = null;
      composer = null;
      renderTarget = null;
      enabled = false;
    }
  }

  const syncUniforms = (): void => {
    if (bloomPass) {
      bloomPass.strength = bloomStrength * (1 + NIGHT_BLOOM_BOOST * nightFactor);
    }
    if (vignettePass) {
      vignettePass.uniforms.uNight.value = nightFactor;
      vignettePass.uniforms.uVignette.value =
        VIGNETTE_DAY + (VIGNETTE_NIGHT - VIGNETTE_DAY) * nightFactor;
    }
  };

  syncUniforms();

  return {
    render(): void {
      if (disposed) return;
      if (enabled && composer !== null) {
        if (vignettePass) {
          const nextTime = (vignettePass.uniforms.uTime.value as number) + 0.016;
          vignettePass.uniforms.uTime.value = nextTime > 1024 ? nextTime - 1024 : nextTime;
        }
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    },

    setSize(width: number, height: number, pixelRatio: number): void {
      if (disposed || !composer) return;
      const w = Math.max(1, Math.floor(width));
      const h = Math.max(1, Math.floor(height));
      const pr = Math.max(0.5, pixelRatio);
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      if (bloomPass) {
        bloomPass.resolution.set(w, h);
      }
    },

    setEnabled(nextEnabled: boolean): void {
      enabled = Boolean(nextEnabled) && composer !== null && !isSoftwareGl;
    },

    setBloomStrength(strength: number): void {
      bloomStrength = Number.isFinite(strength) ? Math.max(0, strength) : BASE_BLOOM_STRENGTH;
      syncUniforms();
    },

    setNightFactor(nextNightFactor: number): void {
      nightFactor = clamp01(nextNightFactor);
      syncUniforms();
    },

    dispose(): void {
      if (disposed) return;
      disposed = true;
      enabled = false;

      outputPass?.material?.dispose();
      outputPass?.dispose();
      vignettePass?.material?.dispose();
      vignettePass?.dispose();
      bloomPass?.dispose();
      renderPass?.dispose();
      composer?.dispose();
      renderTarget?.dispose();

      outputPass = null;
      vignettePass = null;
      bloomPass = null;
      renderPass = null;
      composer = null;
      renderTarget = null;
    },
  };
}
