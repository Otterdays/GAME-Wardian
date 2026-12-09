import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AtmosphereState, CameraPreset, SpecimenData, SpecimenType, ToolMode } from '../types/terrarium';
import { createAtmosphereController, type AtmosphereController } from './atmosphere';
import {
  createSpecimenGroup,
  createSpecimenMaterialLibrary,
  disposeSpecimenGroup,
  type SpecimenMaterialLibrary,
} from './specimens';
import { buildTerrainAssembly, clampToVessel, groundHeightAt, type TerrainAssembly } from './terrain';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import { buildWardianVessel, type VesselAssembly } from './vessel';

// Module-scope scratch helpers (zero GC inside render loop)
const _ndc = new THREE.Vector2();
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  showcase: { pos: [3.65, 2.55, 4.25], target: [0, 0.98, 0] },
  canopy: { pos: [0.15, 5.15, 1.3], target: [0, 0.72, 0] },
  macro: { pos: [1.68, 1.28, 1.88], target: [-0.08, 0.76, 0.05] },
  side: { pos: [4.85, 1.42, 0.2], target: [0, 0.96, 0] },
};

export interface TerrariumCallbacks {
  onSelectSpecimen: (id: string | null) => void;
  onPlaceSpecimen: (type: SpecimenType, variant: number, x: number, z: number) => void;
  onMoveSpecimen: (id: string, x: number, z: number, commit: boolean) => void;
  onHoverTerrain: (coords: { x: number; z: number } | null) => void;
}

interface ManagedSpecimen {
  data: SpecimenData;
  group: THREE.Group;
  springScale: number;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function buildConservatoryEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();

  // Add crisp conservatory skylight & warm studio window reflection panels
  const skylightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.5, 2.65) });
  const warmWindowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 2.25, 1.65) });
  const coolFillMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.75, 2.15) });

  const skylight = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), skylightMat);
  skylight.position.set(0, 8, 0);
  skylight.rotation.x = Math.PI / 2;
  envScene.add(skylight);

  const windowRight = new THREE.Mesh(new THREE.PlaneGeometry(5, 7), warmWindowMat);
  windowRight.position.set(7, 3.5, 4);
  windowRight.lookAt(0, 1, 0);
  envScene.add(windowRight);

  const windowLeft = new THREE.Mesh(new THREE.PlaneGeometry(5, 6), coolFillMat);
  windowLeft.position.set(-7, 3.0, -3);
  windowLeft.lookAt(0, 1, 0);
  envScene.add(windowLeft);

  const rt = pmremGenerator.fromScene(envScene, 0.035);

  skylight.geometry.dispose();
  skylightMat.dispose();
  windowRight.geometry.dispose();
  warmWindowMat.dispose();
  windowLeft.geometry.dispose();
  coolFillMat.dispose();
  envScene.dispose();
  pmremGenerator.dispose();

  return rt;
}

function disposeGenericObject3D(obj: THREE.Object3D) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      m.geometry?.dispose();
      if (Array.isArray(m.material)) {
        m.material.forEach((mat) => mat.dispose());
      } else if (m.material) {
        m.material.dispose();
      }
    }
  });
}

export class TerrariumEngine {
  private container: HTMLElement;
  private callbacks: TerrariumCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private textures: ProceduralTextureSet;
  private materialLib: SpecimenMaterialLibrary;
  private terrain: TerrainAssembly;
  private vessel: VesselAssembly;
  private atmosphere: AtmosphereController;
  private envRT: THREE.WebGLRenderTarget;

  private specimenMap = new Map<string, ManagedSpecimen>();
  private specimensRoot = new THREE.Group();
  private selectionRing: THREE.Mesh;
  private ghostGroup: THREE.Group | null = null;
  private ghostSpec: { type: SpecimenType; variant: number } | null = null;

  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0 };
  private isDraggingSpecimen = false;
  private draggedSpecimenId: string | null = null;
  private lastHoverRaycast = 0;

  private toolMode: ToolMode = 'inspect';
  private activeVariant = 0;
  private selectedId: string | null = null;
  private glassVisible = true;
  private glassLift = 0;
  private atmosphereState: AtmosphereState = {
    timeOfDay: 16.75,
    mist: 0.36,
    rain: 0.22,
    soundEnabled: false,
  };
  private wetnessCurrent = 0.28;
  private shadowsDirty = true;

  private activeCameraTransition = false;
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: TerrariumCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Cache shadows: only re-render shadow map when sun or geometry actually changes!
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.envRT = buildConservatoryEnvironment(this.renderer);
    this.scene.environment = this.envRT.texture;

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60);
    this.camera.position.set(...CAMERA_PRESETS.showcase.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...CAMERA_PRESETS.showcase.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.055;
    this.controls.minDistance = 1.65;
    this.controls.maxDistance = 8.6;
    this.controls.minPolarAngle = 0.14;
    this.controls.maxPolarAngle = Math.PI * 0.475;
    this.controls.enablePan = true;
    this.controls.panSpeed = 0.6;
    this.controls.rotateSpeed = 0.72;
    this.controls.addEventListener('start', () => {
      this.activeCameraTransition = false;
    });

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.materialLib = createSpecimenMaterialLibrary(this.textures);
    this.terrain = buildTerrainAssembly(this.textures);
    this.vessel = buildWardianVessel(this.textures, this.isSoftwareGl);
    this.atmosphere = createAtmosphereController(this.scene, this.textures, this.isSoftwareGl);

    this.scene.add(this.vessel.root);
    this.scene.add(this.terrain.group);
    this.specimensRoot.name = 'TerrariumSpecimens';
    this.scene.add(this.specimensRoot);

    const ringGeo = new THREE.RingGeometry(0.28, 0.33, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#a7d7b4'),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
    this.selectionRing.visible = false;
    this.selectionRing.renderOrder = 4;
    this.scene.add(this.selectionRing);

    this.atmosphere.updateLighting(this.atmosphereState.timeOfDay);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.startLoop();
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private onResize = () => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  private updateNdc(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private raycastTerrain(e: PointerEvent): THREE.Vector3 | null {
    this.updateNdc(e);
    this.raycaster.layers.set(1);
    this.raycaster.setFromCamera(_ndc, this.camera);
    const hits = this.raycaster.intersectObject(this.terrain.soilCollider, false);
    return hits.length > 0 ? hits[0].point : null;
  }

  private raycastSpecimen(e: PointerEvent): string | null {
    this.updateNdc(e);
    this.raycaster.layers.set(2);
    this.raycaster.setFromCamera(_ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.specimensRoot.children, true);
    return hits.length > 0 ? (hits[0].object.userData.specimenId as string) || null : null;
  }

  private onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };

    if (this.toolMode === 'inspect') {
      const hitId = this.raycastSpecimen(e);
      if (hitId) {
        this.callbacks.onSelectSpecimen(hitId);
        this.isDraggingSpecimen = true;
        this.draggedSpecimenId = hitId;
        this.controls.enabled = false;
        this.renderer.domElement.style.cursor = 'grabbing';
      }
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.isDraggingSpecimen && this.draggedSpecimenId) {
      const pt = this.raycastTerrain(e);
      if (pt) {
        const clamped = clampToVessel(pt.x, pt.z, 0.28);
        const managed = this.specimenMap.get(this.draggedSpecimenId);
        if (managed) {
          managed.data.x = clamped.x;
          managed.data.z = clamped.z;
          managed.group.position.set(clamped.x, groundHeightAt(clamped.x, clamped.z), clamped.z);
          this.updateSelectionRing();
          this.shadowsDirty = true;
          this.callbacks.onMoveSpecimen(this.draggedSpecimenId, clamped.x, clamped.z, false);
        }
      }
      return;
    }

    const now = performance.now();
    if (now - this.lastHoverRaycast < 32) return;
    this.lastHoverRaycast = now;

    if (this.toolMode !== 'inspect') {
      const pt = this.raycastTerrain(e);
      if (pt) {
        const clamped = clampToVessel(pt.x, pt.z, 0.28);
        this.ensureGhost(this.toolMode, this.activeVariant);
        if (this.ghostGroup) {
          this.ghostGroup.visible = true;
          this.ghostGroup.position.set(clamped.x, groundHeightAt(clamped.x, clamped.z), clamped.z);
        }
        this.renderer.domElement.style.cursor = 'crosshair';
        this.callbacks.onHoverTerrain(clamped);
      } else {
        if (this.ghostGroup) this.ghostGroup.visible = false;
        this.renderer.domElement.style.cursor = 'default';
        this.callbacks.onHoverTerrain(null);
      }
    } else {
      if (this.ghostGroup) this.ghostGroup.visible = false;
      const hitId = this.raycastSpecimen(e);
      this.renderer.domElement.style.cursor = hitId ? 'grab' : 'default';
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (this.isDraggingSpecimen && this.draggedSpecimenId) {
      const managed = this.specimenMap.get(this.draggedSpecimenId);
      if (managed) {
        this.callbacks.onMoveSpecimen(this.draggedSpecimenId, managed.data.x, managed.data.z, true);
      }
      this.isDraggingSpecimen = false;
      this.draggedSpecimenId = null;
      this.controls.enabled = true;
      this.renderer.domElement.style.cursor = 'grab';
      return;
    }

    const moveDist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (moveDist > 6 || e.button !== 0) return;
    if (e.target !== this.renderer.domElement) return;

    if (this.toolMode !== 'inspect') {
      const pt = this.raycastTerrain(e);
      if (pt) {
        const clamped = clampToVessel(pt.x, pt.z, 0.28);
        this.callbacks.onPlaceSpecimen(this.toolMode, this.activeVariant, clamped.x, clamped.z);
      }
    } else {
      const hitId = this.raycastSpecimen(e);
      this.callbacks.onSelectSpecimen(hitId);
    }
  };

  private ensureGhost(type: SpecimenType, variant: number) {
    if (this.ghostSpec && this.ghostSpec.type === type && this.ghostSpec.variant === variant && this.ghostGroup) {
      return;
    }
    if (this.ghostGroup) {
      this.scene.remove(this.ghostGroup);
      disposeGenericObject3D(this.ghostGroup);
      this.ghostGroup = null;
    }
    const ghostData: SpecimenData = {
      id: 'ghost-preview',
      type,
      variant,
      x: 0,
      z: 0,
      rotationY: 0,
      scale: 1,
      seed: 101 + variant * 77,
    };
    const group = createSpecimenGroup(ghostData, this.materialLib);
    group.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        if (mesh.name === 'SelectionCollider' || mesh.name === 'ContactShadow') {
          mesh.visible = false;
        } else {
          const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
          mat.transparent = true;
          mat.opacity = 0.45;
          mat.depthWrite = false;
          mesh.material = mat;
        }
      }
    });
    group.visible = false;
    this.scene.add(group);
    this.ghostGroup = group;
    this.ghostSpec = { type, variant };
  }

  public setToolMode(mode: ToolMode, variant: number) {
    this.toolMode = mode;
    this.activeVariant = variant;
    if (mode === 'inspect' && this.ghostGroup) {
      this.ghostGroup.visible = false;
    }
  }

  public syncSpecimens(list: SpecimenData[]) {
    const incomingIds = new Set(list.map((s) => s.id));

    for (const [id, managed] of this.specimenMap.entries()) {
      if (!incomingIds.has(id)) {
        this.specimensRoot.remove(managed.group);
        disposeSpecimenGroup(managed.group, this.materialLib);
        this.specimenMap.delete(id);
      }
    }

    for (const data of list) {
      const existing = this.specimenMap.get(data.id);
      if (
        existing &&
        existing.data.type === data.type &&
        existing.data.variant === data.variant &&
        existing.data.seed === data.seed
      ) {
        existing.data = { ...data };
        existing.group.position.set(data.x, groundHeightAt(data.x, data.z), data.z);
        existing.group.rotation.y = data.rotationY;
      } else {
        if (existing) {
          this.specimensRoot.remove(existing.group);
          disposeSpecimenGroup(existing.group, this.materialLib);
        }
        const group = createSpecimenGroup(data, this.materialLib);
        group.position.set(data.x, groundHeightAt(data.x, data.z), data.z);
        group.rotation.y = data.rotationY;
        const startScale = existing ? data.scale : data.scale * 0.25;
        group.scale.setScalar(startScale);
        this.specimensRoot.add(group);
        this.specimenMap.set(data.id, {
          data: { ...data },
          group,
          springScale: startScale,
        });
      }
    }
    this.shadowsDirty = true;
    this.updateSelectionRing();
  }

  public setSelectedSpecimen(id: string | null) {
    this.selectedId = id;
    this.updateSelectionRing();
  }

  private updateSelectionRing() {
    if (!this.selectedId) {
      this.selectionRing.visible = false;
      return;
    }
    const managed = this.specimenMap.get(this.selectedId);
    if (!managed) {
      this.selectionRing.visible = false;
      return;
    }
    this.selectionRing.visible = true;
    this.selectionRing.position.set(
      managed.data.x,
      groundHeightAt(managed.data.x, managed.data.z) + 0.016,
      managed.data.z,
    );
    this.selectionRing.scale.setScalar(Math.max(0.7, managed.data.scale));
  }

  public setAtmosphere(next: AtmosphereState) {
    const sunChanged = Math.abs(next.timeOfDay - this.atmosphereState.timeOfDay) > 0.001;
    this.atmosphereState = { ...next };
    if (sunChanged) {
      this.atmosphere.updateLighting(next.timeOfDay);
      this.shadowsDirty = true;
    }
    this.vessel.setGlassCondensation(next.mist, next.rain);
    this.atmosphere.setSoundEnabled(next.soundEnabled, next.rain);
  }

  public setGlassVisible(visible: boolean) {
    if (this.glassVisible !== visible) {
      this.glassVisible = visible;
      this.shadowsDirty = true;
    }
  }

  public goToCameraPreset(preset: CameraPreset) {
    const cfg = CAMERA_PRESETS[preset];
    _camGoalPos.set(...cfg.pos);
    _camGoalTarget.set(...cfg.target);
    this.activeCameraTransition = true;
  }

  public captureSnapshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;

      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.05);
      const elapsed = this.clock.elapsedTime;

      // 1. Damped camera preset transitions
      if (this.activeCameraTransition) {
        const k = 5.5;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camGoalPos.x, k, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camGoalPos.y, k, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camGoalPos.z, k, dt);

        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, _camGoalTarget.x, k, dt);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, _camGoalTarget.y, k, dt);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, _camGoalTarget.z, k, dt);

        if (
          this.camera.position.distanceToSquared(_camGoalPos) < 0.0008 &&
          this.controls.target.distanceToSquared(_camGoalTarget) < 0.0008
        ) {
          this.activeCameraTransition = false;
        }
      }

      this.controls.update();

      // 2. Glass canopy open/close lift
      const targetLift = this.glassVisible ? 0 : 1;
      if (Math.abs(this.glassLift - targetLift) > 0.002) {
        this.glassLift = THREE.MathUtils.damp(this.glassLift, targetLift, 7.0, dt);
        this.vessel.glassDomeGroup.position.y = this.glassLift * 1.1;
        this.vessel.glassDomeGroup.visible = this.glassLift < 0.96;
        this.shadowsDirty = true;
      }

      // 3. O(1) Material wetness, GPU fern sway & water ripples
      const targetWet = Math.min(1, this.atmosphereState.rain * 0.95 + this.atmosphereState.mist * 0.45);
      this.wetnessCurrent = THREE.MathUtils.damp(this.wetnessCurrent, targetWet, 2.5, dt);
      this.terrain.soilMaterial.roughness = THREE.MathUtils.lerp(0.9, 0.42, this.wetnessCurrent);
      this.materialLib.update(elapsed, this.atmosphereState.rain, this.wetnessCurrent);
      this.terrain.updateWater(elapsed, this.atmosphereState.rain);

      // 4. Specimen spring pop-in animation (only when actively scaling)
      for (const managed of this.specimenMap.values()) {
        if (Math.abs(managed.springScale - managed.data.scale) > 0.002) {
          managed.springScale = THREE.MathUtils.damp(managed.springScale, managed.data.scale, 10, dt);
          managed.group.scale.setScalar(managed.springScale);
          this.shadowsDirty = true;
        }
      }

      // 5. Atmosphere mist, rain & dust motes
      this.atmosphere.updateEffects(dt, elapsed, this.atmosphereState.mist, this.atmosphereState.rain);

      // 6. Cached shadow map update only when dirty
      if (this.shadowsDirty && !this.isSoftwareGl) {
        this.renderer.shadowMap.needsUpdate = true;
        this.shadowsDirty = false;
      }

      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.scheduleAfterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    this.frameId = requestAnimationFrame(tick);
  }

  private scheduleAfterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointerup', this.onPointerUp);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('webglcontextlost', this.onContextLost);

    this.controls.dispose();
    this.atmosphere.dispose();
    this.textures.dispose();
    this.envRT.dispose();

    for (const managed of this.specimenMap.values()) {
      disposeSpecimenGroup(managed.group, this.materialLib);
    }
    this.materialLib.dispose();
    if (this.ghostGroup) disposeGenericObject3D(this.ghostGroup);
    disposeGenericObject3D(this.vessel.root);
    disposeGenericObject3D(this.terrain.group);
    this.selectionRing.geometry.dispose();
    (this.selectionRing.material as THREE.Material).dispose();

    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
