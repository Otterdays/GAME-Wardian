import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  DEFAULT_VISUAL_SETTINGS,
  type AtmosphereState,
  type CameraPreset,
  type CameraTelemetry,
  type SpecimenData,
  type SpecimenType,
  type ToolMode,
  type VisualSettings,
} from '../types/terrarium';
import { createAtmosphereController, type AtmosphereController } from './atmosphere';
import { createPostProcessPipeline, type PostProcessPipeline } from './postProcess';
import { ConservatorySoundscape } from './soundscape';
import {
  createSpecimenGroup,
  createSpecimenMaterialLibrary,
  disposeSpecimenGroup,
  type SpecimenMaterialLibrary,
} from './specimens';
import {
  buildTerrainAssembly,
  clampToVessel,
  groundHeightAt,
  POOL_CENTER_X,
  POOL_CENTER_Z,
  type TerrainAssembly,
} from './terrain';
import { groundOuterY, TARN_CENTER_X, TARN_CENTER_Z } from './outerSanctuary';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import { buildWardianVessel, type VesselAssembly } from './vessel';

const _ndc = new THREE.Vector2();
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _focusDir = new THREE.Vector3();
const _camOffset = new THREE.Vector3();
const _panForward = new THREE.Vector3();
const _panRight = new THREE.Vector3();
const _panDelta = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);

const CAMERA_MIN_DIST = 0.25;
const CAMERA_MAX_DIST = 175.0;

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  showcase: { pos: [12.8, 8.2, 14.8], target: [0, 2.85, 0] },
  inside: { pos: [-2.85, 2.15, 3.1], target: [1.15, 1.35, -0.7] },
  canopy: { pos: [0.45, 14.8, 3.8], target: [0, 1.9, 0] },
  macro: { pos: [3.2, 2.1, 3.4], target: [0.45, 1.25, 0.9] },
  side: { pos: [15.8, 4.4, 0.6], target: [0, 2.8, 0] },
  grounds: { pos: [58.0, 26.0, 56.0], target: [4.0, 2.0, -34.0] },
  plaza: { pos: [12.5, 4.2, -31.5], target: [0.0, -1.8, -44.0] },
  tarn: { pos: [21.5, 4.6, -15.5], target: [37.0, -2.5, -28.0] },
  overlook: { pos: [8.5, 6.5, -104.0], target: [0.0, 2.2, -135.0] },
  tower: { pos: [-38.0, 21.0, -52.0], target: [-64.0, 10.5, -78.0] },
};

function classifyRegion(x: number, z: number, isInside: boolean): string {
  if (isInside) return 'Wardian Glen';
  const r = Math.hypot(x, z);
  if (r < 23.5) return 'Conservatory Floor';
  if (Math.hypot(x, z + 44.0) < 11.5) return 'Crossroads Plaza';
  if (Math.hypot(x + 27.0, z + 42.0) < 9.5) return 'Winter Gazebo';
  if (Math.hypot(x - TARN_CENTER_X, z - TARN_CENTER_Z) < 15.0) return 'Moonlit Tarn';
  if (Math.hypot(x - 20.0, z + 37.0) < 8.0) return 'Stream Footbridge';
  if (Math.hypot(x, z + 122.0) < 16.0) return 'Northern Overlook';
  if (Math.hypot(x + 64.0, z + 78.0) < 22.0) return 'Astronomy Watchtower';
  if (Math.hypot(x + 56.0, z - 36.0) < 18.0) return 'Whispering Rune Circle';
  if (Math.abs(x) < 10.0 && z > 24.0 && z < 92.0) return 'Southern Estate Gate';
  if (Math.abs(x) < 10.0 && z < -22.0 && z > -126.0) return 'North Flagstone Avenue';
  if (r > 135.0) return 'Alpine Foothills';
  return 'Enchanted Woodland';
}

const MENU_CAMERA = { pos: [13.8, 8.8, 16.4] as [number, number, number], target: [-2.8, 2.9, 0] as [number, number, number] };

export interface TerrariumCallbacks {
  onSelectSpecimen: (id: string | null) => void;
  onPlaceSpecimen: (type: SpecimenType, variant: number, x: number, z: number) => void;
  onMoveSpecimen: (id: string, x: number, z: number, commit: boolean) => void;
  onHoverTerrain: (coords: { x: number; z: number } | null) => void;
  onInsideStateChange?: (inside: boolean) => void;
  onZoomChange?: (normalizedZoom: number) => void;
  onTelemetryChange?: (telemetry: CameraTelemetry) => void;
  onTimeOfDayTick?: (timeOfDay: number) => void;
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
  const disposables: Array<{ dispose: () => void }> = [];

  const addPanel = (
    w: number,
    h: number,
    color: THREE.Color,
    pos: [number, number, number],
    lookAtPos: [number, number, number],
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    mesh.lookAt(...lookAtPos);
    envScene.add(mesh);
    disposables.push(geo, mat);
  };

  // Vaulted conservatory glasshouse mullion skylight strips (crisp architectural specular reflections)
  const skylightColor = new THREE.Color(2.1, 2.25, 2.5);
  [-3.2, 0, 3.2].forEach((offsetX) => {
    addPanel(2.0, 11.5, skylightColor, [offsetX, 8.2, 0], [offsetX, 0, 0]);
  });

  // Warm hearth / candle amber bounce windows on opposite walls
  addPanel(5.5, 6.8, new THREE.Color(2.5, 1.78, 1.1), [7.2, 3.4, 4.2], [0, 1.1, 0]);
  addPanel(4.2, 3.2, new THREE.Color(2.1, 1.35, 0.72), [-5.6, 1.2, 5.2], [0, 0.8, 0]);

  // Cool twilight & emerald conservatory glass fills
  addPanel(5.5, 6.4, new THREE.Color(0.95, 1.38, 1.88), [-7.2, 3.2, -3.5], [0, 1.1, 0]);
  addPanel(4.8, 5.0, new THREE.Color(0.75, 1.32, 1.18), [5.8, 2.8, -6.4], [0, 1.0, 0]);

  // Crisp highlight rim strip for polished brass, baubles, and glass bevels
  addPanel(1.1, 7.5, new THREE.Color(3.6, 3.25, 2.8), [4.5, 5.8, 6.2], [0, 1.2, 0]);

  const rt = pmremGenerator.fromScene(envScene, 0.035);

  disposables.forEach((d) => d.dispose());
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
  private postProcess: PostProcessPipeline;
  private soundscape = new ConservatorySoundscape();
  private envRT: THREE.WebGLRenderTarget;

  private specimenMap = new Map<string, ManagedSpecimen>();
  private specimensRoot = new THREE.Group();
  private selectionRing: THREE.Mesh;
  private hoverRing: THREE.Mesh;
  private placementRing: THREE.Mesh;
  private ghostGroup: THREE.Group | null = null;
  private ghostSpec: { type: SpecimenType; variant: number } | null = null;

  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0 };
  private isDraggingSpecimen = false;
  private draggedSpecimenId: string | null = null;
  private hoveredId: string | null = null;
  private lastHoverRaycast = 0;

  private toolMode: ToolMode = 'inspect';
  private activeVariant = 0;
  private selectedId: string | null = null;
  private glassVisible = true;
  private glassLift = 0;
  private menuMode = true;
  private lastReportedInside = false;
  private autoTour = false;
  private mistBurstBoost = 0;
  private nightFactor = 0.35;
  private atmosphereState: AtmosphereState = {
    timeOfDay: 17.25,
    mist: 0.42,
    rain: 0.24,
    soundEnabled: false,
    autoCycleTime: false,
  };
  private visualSettings: VisualSettings = { ...DEFAULT_VISUAL_SETTINGS };
  private windPhase = 0;
  private wetnessCurrent = 0.32;
  private shadowsDirty = true;

  private activeCameraTransition = false;
  private keysDown = new Set<string>();
  private lastReportedZoom = -1;
  private lastZoomEmitTime = 0;
  private lastTelemetryEmitTime = 0;
  private lastSoundUpdateTime = 0;
  private lastCycleShadowTime = 0;
  private lastCycleEmitTime = 0;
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
    this.renderer.setPixelRatio(this.getTargetPixelRatio());
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.visualSettings.exposure;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.visualSettings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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
    this.scene.environmentIntensity = 0.58;

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.08, 1250);
    this.camera.position.set(...MENU_CAMERA.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...MENU_CAMERA.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.075;
    this.controls.minDistance = CAMERA_MIN_DIST;
    this.controls.maxDistance = CAMERA_MAX_DIST;
    this.controls.zoomSpeed = 1.45;
    this.controls.minPolarAngle = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.72;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = true;
    this.controls.panSpeed = 0.92;
    this.controls.rotateSpeed = 0.85;
    this.controls.autoRotate = !this.isSoftwareGl;
    this.controls.autoRotateSpeed = 0.42;
    this.controls.addEventListener('start', () => {
      this.activeCameraTransition = false;
    });

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.materialLib = createSpecimenMaterialLibrary(this.textures);
    this.terrain = buildTerrainAssembly(this.textures);
    this.vessel = buildWardianVessel(this.textures, this.isSoftwareGl);
    this.vessel.setPixelRatio(this.getTargetPixelRatio());
    this.atmosphere = createAtmosphereController(this.scene, this.textures, this.isSoftwareGl);

    this.scene.add(this.vessel.root);
    this.scene.add(this.terrain.group);
    this.specimensRoot.name = 'TerrariumSpecimens';
    this.scene.add(this.specimensRoot);

    const ringGeo = new THREE.RingGeometry(0.32, 0.38, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#d8b979'),
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
    this.selectionRing.visible = false;
    this.selectionRing.renderOrder = 4;
    this.scene.add(this.selectionRing);

    const hoverGeo = new THREE.RingGeometry(0.28, 0.32, 28);
    hoverGeo.rotateX(-Math.PI / 2);
    const hoverMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#e6d2a2'),
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.hoverRing = new THREE.Mesh(hoverGeo, hoverMat);
    this.hoverRing.visible = false;
    this.hoverRing.renderOrder = 4;
    this.scene.add(this.hoverRing);

    const placeGeo = new THREE.RingGeometry(0.27, 0.32, 28);
    placeGeo.rotateX(-Math.PI / 2);
    const placeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#7ee0a8'),
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.placementRing = new THREE.Mesh(placeGeo, placeMat);
    this.placementRing.visible = false;
    this.placementRing.renderOrder = 4;
    this.scene.add(this.placementRing);

    this.nightFactor = this.atmosphere.updateLighting(this.atmosphereState.timeOfDay);
    this.postProcess = createPostProcessPipeline(this.renderer, this.scene, this.camera, this.isSoftwareGl);
    this.postProcess.setSize(width, height, this.getTargetPixelRatio());
    this.postProcess.setEnabled(this.visualSettings.bloom);
    this.postProcess.setBloomStrength(this.visualSettings.bloomStrength);
    this.postProcess.setNightFactor(this.nightFactor);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.startLoop();
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('dblclick', this.onDoubleClick);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (this.menuMode || e.metaKey || e.ctrlKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === '=' || key === '+') {
      this.zoomBy(0.76);
      return;
    }
    if (key === '-' || key === '_') {
      this.zoomBy(1.32);
      return;
    }
    if (
      key === 'w' ||
      key === 'a' ||
      key === 's' ||
      key === 'd' ||
      key === 'arrowup' ||
      key === 'arrowdown' ||
      key === 'arrowleft' ||
      key === 'arrowright'
    ) {
      this.keysDown.add(key);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysDown.delete(e.key.toLowerCase());
  };

  private onWindowBlur = () => {
    this.keysDown.clear();
  };

  private getTargetPixelRatio(): number {
    if (this.isSoftwareGl) return 1;
    const dpr = window.devicePixelRatio || 1;
    if (this.visualSettings.renderScale === 'balanced') return 1;
    if (this.visualSettings.renderScale === 'crisp') return Math.min(dpr, 2);
    return Math.min(dpr, 1.75);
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
    const pr = this.getTargetPixelRatio();
    this.renderer.setPixelRatio(pr);
    this.atmosphere.setPixelRatio(pr);
    this.vessel.setPixelRatio(pr);
    this.postProcess.setSize(width, height, pr);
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

  private onDoubleClick = (e: MouseEvent) => {
    if (this.menuMode || this.toolMode !== 'inspect') return;
    const pe = e as unknown as PointerEvent;
    const hitId = this.raycastSpecimen(pe);
    if (hitId) {
      const managed = this.specimenMap.get(hitId);
      if (managed) {
        const y = groundHeightAt(managed.data.x, managed.data.z) + 0.28;
        _camGoalTarget.set(managed.data.x, y, managed.data.z);
        _focusDir.copy(this.camera.position).sub(this.controls.target);
        const curD = _focusDir.length();
        _focusDir.normalize();
        const targetDist = curD < 2.6 ? 4.8 : 2.4;
        _camGoalPos.copy(_camGoalTarget).addScaledVector(_focusDir, targetDist);
        _camGoalPos.y = Math.max(y + 0.55, _camGoalPos.y);
        this.activeCameraTransition = true;
        this.callbacks.onSelectSpecimen(hitId);
        return;
      }
    }
    const pt = this.raycastTerrain(pe);
    if (pt) {
      _camGoalTarget.set(pt.x, pt.y + 0.25, pt.z);
      _focusDir.copy(this.camera.position).sub(this.controls.target).normalize();
      _camGoalPos.copy(_camGoalTarget).addScaledVector(_focusDir, 3.4);
      _camGoalPos.y = Math.max(pt.y + 0.65, _camGoalPos.y);
      this.activeCameraTransition = true;
    }
  };

  private onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 || this.menuMode) return;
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
    if (this.menuMode) return;
    if (this.isDraggingSpecimen && this.draggedSpecimenId) {
      const pt = this.raycastTerrain(e);
      if (pt) {
        const clamped = clampToVessel(pt.x, pt.z, 0.32);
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
      this.hoveredId = null;
      this.hoverRing.visible = false;
      const pt = this.raycastTerrain(e);
      if (pt) {
        const clamped = clampToVessel(pt.x, pt.z, 0.32);
        const gy = groundHeightAt(clamped.x, clamped.z);
        this.ensureGhost(this.toolMode, this.activeVariant);
        if (this.ghostGroup) {
          this.ghostGroup.visible = true;
          this.ghostGroup.position.set(clamped.x, gy, clamped.z);
        }
        this.placementRing.visible = true;
        this.placementRing.position.set(clamped.x, gy + 0.02, clamped.z);
        this.renderer.domElement.style.cursor = 'crosshair';
        this.callbacks.onHoverTerrain(clamped);
      } else {
        if (this.ghostGroup) this.ghostGroup.visible = false;
        this.placementRing.visible = false;
        this.renderer.domElement.style.cursor = 'default';
        this.callbacks.onHoverTerrain(null);
      }
    } else {
      if (this.ghostGroup) this.ghostGroup.visible = false;
      this.placementRing.visible = false;
      const hitId = this.raycastSpecimen(e);
      this.hoveredId = hitId;
      if (hitId && hitId !== this.selectedId) {
        const managed = this.specimenMap.get(hitId);
        if (managed) {
          this.hoverRing.visible = true;
          this.hoverRing.position.set(
            managed.data.x,
            groundHeightAt(managed.data.x, managed.data.z) + 0.016,
            managed.data.z,
          );
          this.hoverRing.scale.setScalar(Math.max(0.7, managed.data.scale));
        }
      } else {
        this.hoverRing.visible = false;
      }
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

    if (this.menuMode) return;
    const moveDist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (moveDist > 6 || e.button !== 0) return;
    if (e.target !== this.renderer.domElement) return;

    if (this.toolMode !== 'inspect') {
      const pt = this.raycastTerrain(e);
      if (pt) {
        const clamped = clampToVessel(pt.x, pt.z, 0.32);
        this.soundscape.playPlant(this.toolMode);
        this.callbacks.onPlaceSpecimen(this.toolMode, this.activeVariant, clamped.x, clamped.z);
      }
    } else {
      const hitId = this.raycastSpecimen(e);
      if (hitId) this.soundscape.playSelect();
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

  public setMenuMode(active: boolean) {
    this.menuMode = active;
    this.controls.autoRotate = (active || this.autoTour) && !this.isSoftwareGl;
    if (active) {
      _camGoalPos.set(...MENU_CAMERA.pos);
      _camGoalTarget.set(...MENU_CAMERA.target);
      this.activeCameraTransition = true;
      if (this.ghostGroup) this.ghostGroup.visible = false;
      this.hoverRing.visible = false;
      this.placementRing.visible = false;
    } else {
      _camGoalPos.set(...CAMERA_PRESETS.showcase.pos);
      _camGoalTarget.set(...CAMERA_PRESETS.showcase.target);
      this.activeCameraTransition = true;
    }
  }

  public setAutoTour(enabled: boolean) {
    this.autoTour = enabled;
    this.controls.autoRotate = (this.menuMode || enabled) && !this.isSoftwareGl;
  }

  public triggerMistBurst() {
    this.mistBurstBoost = 0.72;
    this.soundscape.playSpritz();
  }

  public setToolMode(mode: ToolMode, variant: number) {
    this.toolMode = mode;
    this.activeVariant = variant;
    if (mode === 'inspect') {
      if (this.ghostGroup) this.ghostGroup.visible = false;
      this.placementRing.visible = false;
    } else {
      this.hoverRing.visible = false;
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
    if (!this.selectedId || this.menuMode) {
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
      groundHeightAt(managed.data.x, managed.data.z) + 0.018,
      managed.data.z,
    );
    this.selectionRing.scale.setScalar(Math.max(0.7, managed.data.scale));
  }

  public setAtmosphere(next: AtmosphereState) {
    const sunChanged = Math.abs(next.timeOfDay - this.atmosphereState.timeOfDay) > 0.001;
    this.atmosphereState = { ...next };
    if (sunChanged) {
      this.nightFactor = this.atmosphere.updateLighting(next.timeOfDay);
      this.postProcess.setNightFactor(this.nightFactor);
      this.shadowsDirty = true;
    }
    this.vessel.setGlassCondensation(next.mist, next.rain);
    this.soundscape.setEnabled(next.soundEnabled);
  }

  public setVisualSettings(next: VisualSettings) {
    this.visualSettings = { ...next };
    this.renderer.toneMappingExposure = next.exposure;

    const pr = this.getTargetPixelRatio();
    if (Math.abs(pr - this.renderer.getPixelRatio()) > 0.001) {
      const width = this.container.clientWidth || window.innerWidth;
      const height = this.container.clientHeight || window.innerHeight;
      this.renderer.setPixelRatio(pr);
      this.atmosphere.setPixelRatio(pr);
      this.vessel.setPixelRatio(pr);
      this.postProcess.setSize(width, height, pr);
    }
    this.postProcess.setEnabled(next.bloom);
    this.postProcess.setBloomStrength(next.bloomStrength);

    const shadowsOn = !this.isSoftwareGl && next.shadows;
    if (this.renderer.shadowMap.enabled !== shadowsOn) {
      this.renderer.shadowMap.enabled = shadowsOn;
      this.shadowsDirty = true;
    }

    this.atmosphere.setVisualSettings(next);
    this.vessel.setGlassSheen(next.glassSheen);
    this.vessel.setAuroraVisible(next.aurora);
    this.vessel.setWildlifeVisible(next.wildlife);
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
    this.soundscape.playCameraWhoosh();
  }

  public zoomBy(scale: number) {
    const srcPos = this.activeCameraTransition ? _camGoalPos : this.camera.position;
    const srcTgt = this.activeCameraTransition ? _camGoalTarget : this.controls.target;
    _camOffset.copy(srcPos).sub(srcTgt);
    const curDist = Math.max(0.05, _camOffset.length());
    const nextDist = THREE.MathUtils.clamp(curDist * scale, CAMERA_MIN_DIST, CAMERA_MAX_DIST);
    _camOffset.normalize().multiplyScalar(nextDist);
    _camGoalTarget.copy(srcTgt);
    _camGoalPos.copy(srcTgt).add(_camOffset);
    this.activeCameraTransition = true;
  }

  public setZoomNormalized(t: number) {
    const clamped = THREE.MathUtils.clamp(t, 0, 1);
    const targetDist = CAMERA_MAX_DIST * Math.pow(CAMERA_MIN_DIST / CAMERA_MAX_DIST, clamped);
    const srcPos = this.activeCameraTransition ? _camGoalPos : this.camera.position;
    const srcTgt = this.activeCameraTransition ? _camGoalTarget : this.controls.target;
    _camOffset.copy(srcPos).sub(srcTgt);
    if (_camOffset.lengthSq() < 0.0001) _camOffset.set(0.6, 0.4, 0.7);
    _camOffset.normalize().multiplyScalar(targetDist);
    _camGoalTarget.copy(srcTgt);
    _camGoalPos.copy(srcTgt).add(_camOffset);
    this.lastReportedZoom = clamped;
    this.activeCameraTransition = true;
  }

  public captureSnapshot(): string {
    this.postProcess.render();
    return this.renderer.domElement.toDataURL('image/png');
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;

      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.05);
      const elapsed = this.clock.elapsedTime;

      if (!this.menuMode && this.keysDown.size > 0) {
        const fwd =
          (this.keysDown.has('w') || this.keysDown.has('arrowup') ? 1 : 0) -
          (this.keysDown.has('s') || this.keysDown.has('arrowdown') ? 1 : 0);
        const right =
          (this.keysDown.has('d') || this.keysDown.has('arrowright') ? 1 : 0) -
          (this.keysDown.has('a') || this.keysDown.has('arrowleft') ? 1 : 0);
        if (fwd !== 0 || right !== 0) {
          this.activeCameraTransition = false;
          this.camera.getWorldDirection(_panForward);
          _panForward.y = 0;
          if (_panForward.lengthSq() < 0.0001) _panForward.set(0, 0, -1);
          _panForward.normalize();
          _panRight.crossVectors(_panForward, _upVec).normalize();

          const curDist = this.camera.position.distanceTo(this.controls.target);
          const moveSpeed = THREE.MathUtils.clamp(curDist * 0.72, 2.2, 32.0) * dt;
          _panDelta.set(0, 0, 0).addScaledVector(_panForward, fwd).addScaledVector(_panRight, right);
          if (_panDelta.lengthSq() > 0) {
            _panDelta.normalize().multiplyScalar(moveSpeed);
            this.camera.position.add(_panDelta);
            this.controls.target.add(_panDelta);
          }
        }
      }

      if (this.activeCameraTransition) {
        const k = 5.4;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camGoalPos.x, k, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camGoalPos.y, k, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camGoalPos.z, k, dt);

        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, _camGoalTarget.x, k, dt);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, _camGoalTarget.y, k, dt);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, _camGoalTarget.z, k, dt);

        if (
          this.camera.position.distanceToSquared(_camGoalPos) < 0.0012 &&
          this.controls.target.distanceToSquared(_camGoalTarget) < 0.0012
        ) {
          this.activeCameraTransition = false;
        }
      }

      // Clamp orbit target inside expanded sanctuary world bounds & scale zoom/pan speed smoothly by distance
      const targetR = Math.hypot(this.controls.target.x, this.controls.target.z);
      if (targetR > 128.0) {
        const inv = 128.0 / targetR;
        this.controls.target.x *= inv;
        this.controls.target.z *= inv;
      }
      this.controls.target.y = THREE.MathUtils.clamp(this.controls.target.y, -3.2, 34.0);

      const camDist = this.camera.position.distanceTo(this.controls.target);
      const distNorm = THREE.MathUtils.clamp((camDist - 1.0) / 120.0, 0, 1);
      this.controls.zoomSpeed = THREE.MathUtils.lerp(1.05, 1.95, distNorm);
      this.controls.panSpeed = THREE.MathUtils.lerp(0.62, 1.2, distNorm);

      this.controls.update();

      // Floor collision clamp so tilting upward (maxPolarAngle > 90 deg) never clips under soil/bench/ground
      const camX = this.camera.position.x;
      const camZ = this.camera.position.z;
      const camR = Math.hypot(camX, camZ);
      let minCamY = -3.2;
      if (camR < 7.95) {
        minCamY = groundHeightAt(camX, camZ) + 0.35;
      } else if (Math.abs(camX) < 14.2 && Math.abs(camZ) < 10.5 && this.camera.position.y > -0.4) {
        minCamY = 0.25;
      } else if (camR >= 22.8) {
        minCamY = groundOuterY(camX, camZ) + 0.55;
      }
      if (this.camera.position.y < minCamY) {
        this.camera.position.y = minCamY;
      }

      // Report normalized zoom cleanly (~10Hz max when settled/changed)
      if (!this.activeCameraTransition && this.callbacks.onZoomChange && elapsed - this.lastZoomEmitTime > 0.09) {
        const zNorm = THREE.MathUtils.clamp(
          Math.log(Math.max(CAMERA_MIN_DIST, camDist) / CAMERA_MAX_DIST) / Math.log(CAMERA_MIN_DIST / CAMERA_MAX_DIST),
          0,
          1,
        );
        if (Math.abs(zNorm - this.lastReportedZoom) > 0.008) {
          this.lastReportedZoom = zNorm;
          this.lastZoomEmitTime = elapsed;
          this.callbacks.onZoomChange(zNorm);
        }
      }

      // TARDIS "bigger on the inside" spatial FOV expansion when inside the glass dome
      const isCamInside = camR < 7.65 && this.camera.position.y < 7.6 && this.camera.position.y > 0.35;
      if (isCamInside !== this.lastReportedInside) {
        this.lastReportedInside = isCamInside;
        this.callbacks.onInsideStateChange?.(isCamInside);
      }
      const targetFov = isCamInside ? 58 : 42;
      if (Math.abs(this.camera.fov - targetFov) > 0.03) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4.5, dt);
        this.camera.updateProjectionMatrix();
      }
      this.vessel.setInsideView(isCamInside && this.glassVisible);
      if (this.selectionRing.visible) {
        (this.selectionRing.material as THREE.MeshBasicMaterial).opacity = 0.7 + Math.sin(elapsed * 3.5) * 0.16;
      }
      if (this.placementRing.visible) {
        (this.placementRing.material as THREE.MeshBasicMaterial).opacity = 0.52 + Math.sin(elapsed * 4.5) * 0.18;
      }

      const targetLift = this.glassVisible ? 0 : 1;
      if (Math.abs(this.glassLift - targetLift) > 0.002) {
        this.glassLift = THREE.MathUtils.damp(this.glassLift, targetLift, 7.0, dt);
        this.vessel.glassDomeGroup.position.y = this.glassLift * 3.8;
        this.vessel.glassDomeGroup.visible = this.glassLift < 0.96;
        this.shadowsDirty = true;
      }

      if (this.mistBurstBoost > 0.002) {
        this.mistBurstBoost = THREE.MathUtils.damp(this.mistBurstBoost, 0, 1.35, dt);
      } else {
        this.mistBurstBoost = 0;
      }

      this.windPhase += dt * (0.2 + this.visualSettings.windSway * 0.8);
      if (this.atmosphereState.autoCycleTime && !this.menuMode) {
        this.atmosphereState.timeOfDay = (this.atmosphereState.timeOfDay + dt * 0.28) % 24;
        this.nightFactor = this.atmosphere.updateLighting(this.atmosphereState.timeOfDay);
        this.postProcess.setNightFactor(this.nightFactor);
        if (elapsed - this.lastCycleShadowTime > 0.35) {
          this.lastCycleShadowTime = elapsed;
          this.shadowsDirty = true;
        }
        if (elapsed - this.lastCycleEmitTime > 0.25) {
          this.lastCycleEmitTime = elapsed;
          this.callbacks.onTimeOfDayTick?.(this.atmosphereState.timeOfDay);
        }
      }

      const effectiveMist = Math.min(1, this.atmosphereState.mist + this.mistBurstBoost);
      const targetWet = Math.min(1, this.atmosphereState.rain * 0.95 + effectiveMist * 0.45);
      this.wetnessCurrent = THREE.MathUtils.damp(this.wetnessCurrent, targetWet, 2.5, dt);
      this.terrain.soilMaterial.roughness = THREE.MathUtils.lerp(0.92, 0.42, this.wetnessCurrent);
      this.materialLib.update(
        this.windPhase,
        this.atmosphereState.rain,
        this.wetnessCurrent,
        this.visualSettings.windSway,
        this.nightFactor,
      );
      this.terrain.updateWater(elapsed, this.atmosphereState.rain, this.nightFactor);
      this.vessel.updateConservatory(elapsed, dt, this.windPhase, this.visualSettings.windSway, this.nightFactor);

      if (elapsed - this.lastSoundUpdateTime > 0.08) {
        this.lastSoundUpdateTime = elapsed;
        const dTarn = Math.hypot(camX - TARN_CENTER_X, camZ - TARN_CENTER_Z);
        const dStream = Math.hypot(camX - 20.0, camZ + 45.0);
        const dRune = Math.hypot(camX + 56.0, camZ - 36.0);
        const tarnProx = 1 - THREE.MathUtils.smoothstep(dTarn, 6.0, 28.0);
        const streamProx = 1 - THREE.MathUtils.smoothstep(dStream, 4.0, 22.0);
        const runeProx = 1 - THREE.MathUtils.smoothstep(dRune, 5.0, 22.0);
        const poolProx = isCamInside
          ? 0.55
          : Math.hypot(camX - POOL_CENTER_X, camZ - POOL_CENTER_Z) < 6.0
            ? 0.35
            : 0;
        this.soundscape.update({
          rain: this.atmosphereState.rain,
          mist: effectiveMist,
          nightFactor: this.nightFactor,
          windSway: this.visualSettings.windSway,
          isInsideGlass: isCamInside,
          camDist: camR,
          nearWater: Math.max(tarnProx, streamProx, runeProx, poolProx),
        });
      }

      if (this.callbacks.onTelemetryChange && elapsed - this.lastTelemetryEmitTime > 0.16) {
        this.lastTelemetryEmitTime = elapsed;
        this.camera.getWorldDirection(_panForward);
        const headingDeg = ((THREE.MathUtils.radToDeg(Math.atan2(_panForward.x, -_panForward.z)) % 360) + 360) % 360;
        this.callbacks.onTelemetryChange({
          region: classifyRegion(camX, camZ, isCamInside),
          headingDeg,
          distance: camR,
          x: camX,
          z: camZ,
        });
      }

      for (const managed of this.specimenMap.values()) {
        if (Math.abs(managed.springScale - managed.data.scale) > 0.002) {
          managed.springScale = THREE.MathUtils.damp(managed.springScale, managed.data.scale, 10, dt);
          managed.group.scale.setScalar(managed.springScale);
          this.shadowsDirty = true;
        }
      }

      this.atmosphere.updateEffects(
        dt,
        elapsed,
        effectiveMist,
        this.atmosphereState.rain,
        this.windPhase,
        this.visualSettings.windSway,
      );

      if (this.shadowsDirty && !this.isSoftwareGl && this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.needsUpdate = true;
        this.shadowsDirty = false;
      }

      this.postProcess.render();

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
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('pointerup', this.onPointerUp);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('dblclick', this.onDoubleClick);
    dom.removeEventListener('webglcontextlost', this.onContextLost);

    this.controls.dispose();
    this.soundscape.dispose();
    this.postProcess.dispose();
    this.atmosphere.dispose();
    this.textures.dispose();
    this.envRT.dispose();

    for (const managed of this.specimenMap.values()) {
      disposeSpecimenGroup(managed.group, this.materialLib);
    }
    this.materialLib.dispose();
    if (this.ghostGroup) disposeGenericObject3D(this.ghostGroup);
    this.vessel.dispose();
    disposeGenericObject3D(this.vessel.root);
    disposeGenericObject3D(this.terrain.group);
    this.selectionRing.geometry.dispose();
    (this.selectionRing.material as THREE.Material).dispose();
    this.hoverRing.geometry.dispose();
    (this.hoverRing.material as THREE.Material).dispose();
    this.placementRing.geometry.dispose();
    (this.placementRing.material as THREE.Material).dispose();

    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
