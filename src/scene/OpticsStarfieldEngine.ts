import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  OPTICS_SCIENTISTS,
  getActiveCue,
  type OpticsScientist,
} from '../data/opticsScientists';
import type { AudioEnergy } from '../audio/bgmEngine';
import { OpticalPhenomena3D } from './OpticalPhenomena3D';
import { OpticsLab3D, type LabInteractivePart } from './OpticsLab3D';
import type { LabExperimentId, LabParamValues } from '../data/opticsLabPresets';

export type CameraMode = 'cinema' | 'free';

export interface ProjectedStarLabel {
  id: string;
  x: number;
  y: number;
  visible: boolean;
  opacity: number;
  scale: number;
  zDepth: number;
  isFeatured: boolean;
  isSelected: boolean;
  isHovered: boolean;
}

export interface StarfieldEngineCallbacks {
  getPlaybackState: () => {
    time: number;
    duration: number;
    isPlaying: boolean;
    hasStarted: boolean;
    cameraMode: CameraMode;
    spectralMode: boolean;
    showPhenomena: boolean;
    selectedScientistId: string | null;
    labMode: boolean;
    labExperimentId: LabExperimentId;
    labParams: LabParamValues;
    labInspectorOpen: boolean;
  };
  sampleAudioEnergy: (elapsed: number) => AudioEnergy;
  onSelectScientist: (id: string) => void;
  onOrbitOffsetChange?: (isOffset: boolean) => void;
  onLabelsFrame: (labels: ProjectedStarLabel[]) => void;
  onHoverLabPart?: (part: LabInteractivePart | null, clientX: number, clientY: number) => void;
  onClickLabPart?: (part: LabInteractivePart, clientX: number, clientY: number) => void;
  onClickLabEmpty?: () => void;
  onWebglContextLost?: () => void;
}

interface ScientistVisual {
  data: OpticsScientist;
  curve: THREE.CatmullRomCurve3;
  tubeMesh: THREE.Mesh;
  tubeGeo: THREE.TubeGeometry;
  tubeMat: THREE.ShaderMaterial;
  baseColorsGold: Float32Array;
  baseColorsSpectral: Float32Array;
  orbMesh: THREE.Mesh;
  orbMat: THREE.MeshStandardMaterial;
  ringMesh: THREE.Mesh;
  haloSprite: THREE.Sprite;
  hitMesh: THREE.Mesh;
  milestonePos: THREE.Vector3;
  currentHeadPos: THREE.Vector3;
  currentHeadT: number;
  milestoneT: number;
  /** Transient beat-triggered light burst intensity (0..1) on this scientist's trail */
  burstIntensity: number;
  /** Traveling luminous surge progress (0..1) radiating from the star head down the trail */
  burstWave: number;
}

interface ShockwaveRing {
  group: THREE.Group;
  rings: THREE.LineLoop[];
  materials: THREE.LineBasicMaterial[];
  active: boolean;
  age: number;
  maxAge: number;
  maxScale: number;
}

const TUBE_SEGMENTS = 76;
const TUBE_RADIAL = 5;
const RIVER_START_X = -112;
const RIVER_END_X = 112;
const ACTIVE_TIME_START = 5.9;
const ACTIVE_TIME_END = 75.56;

const FINALE_SHOCKWAVE_HITS: { time: number; kind: 'gold' | 'prism' | 'ruby' | 'cyan' | 'violet' }[] = [
  { time: 94.84, kind: 'cyan' },
  { time: 96.08, kind: 'gold' },
  { time: 96.92, kind: 'violet' },
  { time: 101.04, kind: 'gold' },
  { time: 103.52, kind: 'prism' },
  { time: 105.2, kind: 'prism' },
  { time: 106.44, kind: 'ruby' },
  { time: 108.08, kind: 'gold' },
];

// Pre-allocated scratch vectors to avoid per-frame GC
const _v1 = new THREE.Vector3();
const _storyTarget = new THREE.Vector3();
const _storyCamBase = new THREE.Vector3();
const _finalCamGoal = new THREE.Vector3();
const _offsetVec = new THREE.Vector3();
const _phenomAnchor = new THREE.Vector3();
const _trailFocusPt = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _mouseNdc = new THREE.Vector2();
const _colorTmp = new THREE.Color();
const _colorGold = new THREE.Color('#F5D38E');
const _colorStar = new THREE.Color('#FFFDF7');
const _colorTail = new THREE.Color('#7C5A2B');

function detectSoftwareWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|Software|Mesa OffScreen/i.test(renderer);
  } catch {
    return false;
  }
}

function createStarFlareTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const outer = ctx.createRadialGradient(half, half, 0, half, half, half);
  outer.addColorStop(0, 'rgba(255, 253, 248, 1)');
  outer.addColorStop(0.16, 'rgba(255, 240, 200, 0.95)');
  outer.addColorStop(0.42, 'rgba(245, 211, 142, 0.38)');
  outer.addColorStop(0.75, 'rgba(198, 154, 80, 0.08)');
  outer.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = outer;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(half, half);
  const flareGrad = ctx.createLinearGradient(-half, 0, half, 0);
  flareGrad.addColorStop(0, 'rgba(255, 253, 245, 0)');
  flareGrad.addColorStop(0.42, 'rgba(255, 244, 214, 0.55)');
  flareGrad.addColorStop(0.5, 'rgba(255, 255, 255, 1)');
  flareGrad.addColorStop(0.58, 'rgba(255, 244, 214, 0.55)');
  flareGrad.addColorStop(1, 'rgba(255, 253, 245, 0)');
  ctx.fillStyle = flareGrad;
  ctx.fillRect(-half, -1.6, size, 3.2);
  ctx.rotate(Math.PI / 2);
  ctx.fillRect(-half * 0.65, -1.2, size * 0.65, 2.4);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftHaloTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255, 246, 218, 0.85)');
  grad.addColorStop(0.3, 'rgba(245, 211, 142, 0.34)');
  grad.addColorStop(0.65, 'rgba(180, 130, 60, 0.08)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNebulaTexture(innerRgba: string, midRgba: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, innerRgba);
  grad.addColorStop(0.45, midRgba);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft deep-sea cool-indigo studio gradient backdrop for the Zeiss optical darkroom */
function createLabBackdropTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(w * 0.42, h * 0.42, 40, w * 0.48, h * 0.5, w * 0.72);
  grad.addColorStop(0, '#13223B');
  grad.addColorStop(0.45, '#0A1426');
  grad.addColorStop(0.82, '#060C18');
  grad.addColorStop(1, '#03060E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function mapTimeToRiverX(t: number): number {
  const u = THREE.MathUtils.clamp((t - ACTIVE_TIME_START) / (ACTIVE_TIME_END - ACTIVE_TIME_START), 0, 1);
  return THREE.MathUtils.lerp(RIVER_START_X, RIVER_END_X, u);
}

/**
 * True 3D Three.js Optical History Engine:
 * - 50 genuine volumetric 3D TubeGeometry glowing light ribbons + blazing star cores
 * - All 19 optical physics experiments modeled as real 3D Three.js sculptures (OpticalPhenomena3D)
 * - Uninterrupted live 360° drag-to-rotate + scroll zoom that smoothly orbits around the active
 *   scene WITHOUT ever pausing playback or distorting any visual or text!
 * - All 50 scientist names are crisp, always-camera-facing screen-projected typography.
 */
export class OpticsStarfieldEngine {
  private container: HTMLDivElement;
  private callbacks: StarfieldEngineCallbacks;
  private isSoftwareGl: boolean;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private phenomena3D: OpticalPhenomena3D;
  private opticsLab3D: OpticsLab3D;
  private inLabMode = false;

  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  private starTex: THREE.CanvasTexture;
  private haloTex: THREE.CanvasTexture;
  private nebulaTexBlue: THREE.CanvasTexture;
  private nebulaTexAmber: THREE.CanvasTexture;
  private labBackdropTex: THREE.CanvasTexture;
  private filmBgColor = new THREE.Color('#020409');
  private envTexture: THREE.Texture | null = null;

  private visuals: ScientistVisual[] = [];
  private hitMeshes: THREE.Mesh[] = [];
  private projectedLabels: ProjectedStarLabel[] = [];

  private backgroundStars!: THREE.Points;
  private opticalAxisMesh!: THREE.Mesh;
  private ambientLight!: THREE.AmbientLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private labHemiLight!: THREE.HemisphereLight;
  private labTopLight!: THREE.DirectionalLight;
  private appliedLabLighting: boolean | null = null;
  private currentViewOffsetX = 0;
  private lastAppliedViewOffsetX = 0;
  private lastViewOffsetWidth = 0;
  private lastViewOffsetHeight = 0;
  private dustParticles!: THREE.Points;
  private dustPositions!: Float32Array;
  private dustVelocities!: Float32Array;
  private dustColors!: Float32Array;
  private dustCount = 1200;
  private dustCursor = 0;

  private shockwaves: ShockwaveRing[] = [];

  // Smooth interactive 360° orbit offset applied LIVE on top of continuous story camera motion!
  private targetOrbitYaw = 0;
  private currentOrbitYaw = 0;
  private targetOrbitPitch = 0;
  private currentOrbitPitch = 0;
  private targetZoom = 1.0;
  private currentZoom = 1.0;
  private lastReportedOffset = false;

  private currentLookTarget = new THREE.Vector3(84, 0, 0);
  private focusScientistId: string | null = null;
  private footprintScientistId: string | null = null;
  private footprintHighlightTimer = 0;
  private footprintHighlightStrength = 0;
  private footprintUserDragged = false;

  private isDragging = false;
  private pointerDownPos = { x: 0, y: 0 };
  private lastPointerPos = { x: 0, y: 0 };

  private raycaster = new THREE.Raycaster();
  private labRaycaster = new THREE.Raycaster();
  private hoveredLabPartId: string | null = null;
  private hoveredId: string | null = null;
  private lastRaycastMs = 0;

  private lastCueId = '';
  private lastSpectralMode = true;
  private lastFinaleHitIdx = -1;
  private lastTrackTime = 0;

  // Real-time audio peak-fluctuation analyzer for beat-synced trail light bursts & bloom spikes
  private energyWindow = new Float32Array(28);
  private energyWindowIdx = 0;
  private energyWindowCount = 0;
  private prevEnergyFlux = 0;
  private prevAudioBass = 0;
  private beatBurstCooldown = 0;
  private bloomSpike = 0;

  private handleResizeBound: () => void;
  private handlePointerMoveBound: (e: PointerEvent) => void;
  private handlePointerDownBound: (e: PointerEvent) => void;
  private handlePointerUpBound: (e: PointerEvent) => void;
  private handleWheelBound: (e: WheelEvent) => void;
  private handleDblClickBound: () => void;
  private handleContextLostBound: (e: Event) => void;

  constructor(container: HTMLDivElement, callbacks: StarfieldEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#020409');
    this.scene.fog = new THREE.FogExp2('#020409', 0.0016);

    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.5, 950);
    this.camera.position.set(104, 6, 40);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = false;
    this.renderer.domElement.style.cursor = 'grab';
    this.renderer.domElement.style.touchAction = 'none';

    container.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    pmrem.dispose();

    // Soft studio key + rim lights (modulated dynamically between Starfield Film Mode and Zeiss Lab Darkroom)
    this.ambientLight = new THREE.AmbientLight('#8BA2C8', 0.45);
    this.scene.add(this.ambientLight);
    this.keyLight = new THREE.DirectionalLight('#FFF5E0', 1.15);
    this.keyLight.position.set(28, 42, 55);
    this.scene.add(this.keyLight);
    this.rimLight = new THREE.DirectionalLight('#60A5FA', 0.55);
    this.rimLight.position.set(-36, -24, -40);
    this.scene.add(this.rimLight);
    this.labHemiLight = new THREE.HemisphereLight('#A8C4E8', '#4A3C2C', 1.05);
    this.labHemiLight.visible = false;
    this.scene.add(this.labHemiLight);
    this.labTopLight = new THREE.DirectionalLight('#C8DCFA', 0.82);
    this.labTopLight.position.set(0, 34, 4);
    this.labTopLight.visible = false;
    this.scene.add(this.labTopLight);

    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.42,
        0.38,
        0.72,
      );
      this.composer.addPass(this.bloomPass);
    }

    this.starTex = createStarFlareTexture();
    this.haloTex = createSoftHaloTexture();
    this.nebulaTexBlue = createNebulaTexture('rgba(20, 42, 92, 0.16)', 'rgba(10, 18, 42, 0.04)');
    this.nebulaTexAmber = createNebulaTexture('rgba(110, 76, 30, 0.10)', 'rgba(42, 28, 12, 0.03)');
    this.labBackdropTex = createLabBackdropTexture();

    this.raycaster.layers.set(1);

    this.buildDeepCosmos();
    this.buildScientistTrails();
    this.buildShockwavePool();
    this.buildBurstDust();

    // True 3D modeled optical physics apparatus mounted inside the same 3D space!
    this.phenomena3D = new OpticalPhenomena3D();
    this.scene.add(this.phenomena3D.root);

    // Interactive real-time 3D Optics Lab bench (6 physics-coupled optical experiments)
    this.opticsLab3D = new OpticsLab3D(this.starTex);
    this.scene.add(this.opticsLab3D.root);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.handleResizeBound = this.onResize.bind(this);
    this.handlePointerMoveBound = this.onPointerMove.bind(this);
    this.handlePointerDownBound = this.onPointerDown.bind(this);
    this.handlePointerUpBound = this.onPointerUp.bind(this);
    this.handleWheelBound = this.onWheel.bind(this);
    this.handleDblClickBound = () => this.resetOrbitView();
    this.handleContextLostBound = (e: Event) => {
      e.preventDefault();
      this.callbacks.onWebglContextLost?.();
    };

    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('pointermove', this.handlePointerMoveBound);
    window.addEventListener('pointerup', this.handlePointerUpBound);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDownBound);
    this.renderer.domElement.addEventListener('wheel', this.handleWheelBound, { passive: false });
    this.renderer.domElement.addEventListener('dblclick', this.handleDblClickBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound);

    this.startLoop();
  }

  private buildDeepCosmos() {
    const count = this.isSoftwareGl ? 1200 : 2800;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const r = 150 + Math.random() * 360;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);

      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta) * 1.35;
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.85;
      positions[i * 3 + 2] = r * Math.cos(phi);

      const tint = Math.random();
      if (tint < 0.62) {
        colors[i * 3] = 0.86;
        colors[i * 3 + 1] = 0.9;
        colors[i * 3 + 2] = 1.0;
      } else if (tint < 0.9) {
        colors[i * 3] = 1.0;
        colors[i * 3 + 1] = 0.92;
        colors[i * 3 + 2] = 0.74;
      } else {
        colors[i * 3] = 0.65;
        colors[i * 3 + 1] = 0.82;
        colors[i * 3 + 2] = 1.0;
      }
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const starMat = new THREE.PointsMaterial({
      size: 1.65,
      map: this.haloTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.backgroundStars = new THREE.Points(starGeo, starMat);
    this.scene.add(this.backgroundStars);

    const nebulaConfigs = [
      { pos: [-70, 26, -120], scale: 185, tex: this.nebulaTexBlue },
      { pos: [45, -18, -140], scale: 210, tex: this.nebulaTexBlue },
      { pos: [0, 8, -110], scale: 170, tex: this.nebulaTexAmber },
      { pos: [110, 22, -95], scale: 160, tex: this.nebulaTexAmber },
    ];
    for (const cfg of nebulaConfigs) {
      const mat = new THREE.SpriteMaterial({
        map: cfg.tex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.22,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      sp.scale.set(cfg.scale, cfg.scale * 0.65, 1);
      this.scene.add(sp);
    }

    // Iconic horizontal optical axis beam spanning the entire chronological star river
    const axisLen = RIVER_END_X - RIVER_START_X + 110;
    const axisGeo = new THREE.CylinderGeometry(0.032, 0.032, axisLen, 6, 1, true);
    axisGeo.rotateZ(Math.PI / 2);
    const axisMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#E8C988'),
      transparent: true,
      opacity: 0.28,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    this.opticalAxisMesh = new THREE.Mesh(axisGeo, axisMat);
    this.opticalAxisMesh.position.set(0, 0, 0);
    this.scene.add(this.opticalAxisMesh);
  }

  private buildScientistTrails() {
    const hitGeo = new THREE.SphereGeometry(2.2, 10, 10);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const sharedOrbGeo = new THREE.SphereGeometry(1, 20, 16);
    const sharedRingGeo = new THREE.TorusGeometry(1.62, 0.075, 8, 40);

    OPTICS_SCIENTISTS.forEach((sci, index) => {
      const startX = mapTimeToRiverX(Math.max(ACTIVE_TIME_START, sci.appearTime - 1.4));
      const peakX = mapTimeToRiverX(sci.peakTime);
      const endX = RIVER_END_X + 16 + (index % 5) * 3.5;

      const controlPoints: THREE.Vector3[] = [];
      const steps = 14;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = THREE.MathUtils.lerp(startX - 10, endX, u);
        const progressNorm = THREE.MathUtils.clamp((x - RIVER_START_X) / (RIVER_END_X - RIVER_START_X), 0, 1);
        // Cohesive, sculptural golden river band (not messy scattered hair) while keeping every orb clearly distinct!
        const spread = 0.74 + progressNorm * 0.46;

        const riverCenterY = Math.sin(progressNorm * Math.PI * 1.35 - 0.4) * 3.8 - progressNorm * 1.1;
        const riverCenterZ = Math.cos(progressNorm * Math.PI * 1.1) * 4.8;

        const swirl = Math.sin(u * Math.PI * 2.2 + sci.phase) * 1.05;
        const swirlZ = Math.cos(u * Math.PI * 1.9 + sci.phase * 1.3) * 1.35;

        const distToPeak = Math.abs(x - peakX) / 26;
        const pinch = 0.88 + 0.16 * Math.min(1, distToPeak);

        const y = riverCenterY + sci.laneY * 0.88 * spread * pinch + swirl;
        const z = riverCenterZ + sci.laneZ * 1.05 * spread * pinch + swirlZ;
        controlPoints.push(new THREE.Vector3(x, y, z));
      }

      const curve = new THREE.CatmullRomCurve3(controlPoints, false, 'catmullrom', 0.45);
      const sampled = curve.getPoints(TUBE_SEGMENTS);

      let milestoneT = 0.35;
      let bestDist = Infinity;
      for (let i = 0; i < sampled.length; i++) {
        const d = Math.abs(sampled[i].x - peakX);
        if (d < bestDist) {
          bestDist = d;
          milestoneT = i / TUBE_SEGMENTS;
        }
      }
      const milestonePos = curve.getPoint(milestoneT);

      // Delicate multi-pixel volumetric starlight thread — keeps background meteor river distinct from hero 3D optics!
      const tubeRadius = 0.03 + sci.prominence * 0.026;
      const tubeGeo = new THREE.TubeGeometry(curve, TUBE_SEGMENTS, tubeRadius, TUBE_RADIAL, false);
      const vertCount = tubeGeo.attributes.position.count;
      const baseColorsGold = new Float32Array(vertCount * 3);
      const baseColorsSpectral = new Float32Array(vertCount * 3);
      const activeColors = new Float32Array(vertCount * 3);

      const accentColor = sci.spectralAccent ? new THREE.Color(sci.spectralAccent) : null;
      const brightnessScale = 0.72 + sci.prominence * 0.28;
      const vertsPerRing = TUBE_RADIAL + 1;

      for (let v = 0; v < vertCount; v++) {
        const ringIdx = Math.floor(v / vertsPerRing);
        const u = Math.min(1, ringIdx / TUBE_SEGMENTS);
        const tailFade = Math.pow(Math.min(1, u * 4.0), 0.65);
        const peakGlow = Math.exp(-Math.pow((u - milestoneT) * 7.0, 2));

        _colorTmp.copy(_colorTail).lerp(_colorGold, tailFade * 0.88);
        _colorTmp.lerp(_colorStar, peakGlow * 0.46 * sci.prominence);
        _colorTmp.multiplyScalar(brightnessScale);

        baseColorsGold[v * 3] = _colorTmp.r;
        baseColorsGold[v * 3 + 1] = _colorTmp.g;
        baseColorsGold[v * 3 + 2] = _colorTmp.b;

        if (accentColor) {
          const specMix = Math.max(peakGlow * 0.7, u > milestoneT ? 0.36 : 0.2);
          _colorTmp.lerp(accentColor, specMix);
        }
        baseColorsSpectral[v * 3] = _colorTmp.r;
        baseColorsSpectral[v * 3 + 1] = _colorTmp.g;
        baseColorsSpectral[v * 3 + 2] = _colorTmp.b;

        activeColors[v * 3] = baseColorsSpectral[v * 3];
        activeColors[v * 3 + 1] = baseColorsSpectral[v * 3 + 1];
        activeColors[v * 3 + 2] = baseColorsSpectral[v * 3 + 2];
      }

      tubeGeo.setAttribute('color', new THREE.BufferAttribute(activeColors, 3));

      const tubeMat = new THREE.ShaderMaterial({
        uniforms: {
          uOpacity: { value: 0.42 },
          uHeadU: { value: 0.0 },
          uTailLen: { value: 0.34 },
          uWakeFloor: { value: 0.16 },
          uBgMute: { value: 0.0 },
          uBurst: { value: 0.0 },
          uBurstWave: { value: 0.0 },
          uFootprintBoost: { value: 0.0 },
          uTime: { value: 0.0 },
        },
        vertexShader: /* glsl */ `
          attribute vec3 color;
          varying vec3 vColor;
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewDir;
          void main() {
            vColor = color;
            vUv = uv;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vNormalView = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uOpacity;
          uniform float uHeadU;
          uniform float uTailLen;
          uniform float uWakeFloor;
          uniform float uBgMute;
          uniform float uBurst;
          uniform float uBurstWave;
          uniform float uFootprintBoost;
          uniform float uTime;
          varying vec3 vColor;
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewDir;
          void main() {
            if (vUv.x > uHeadU + 0.008) discard;
            float headCut = 1.0 - smoothstep(uHeadU - 0.004, uHeadU + 0.008, vUv.x);
            float distBehind = max(0.0, uHeadU - vUv.x);
            // Bright luminous comet tail right behind the racing star orb, gently tapering to silky wake
            float comet = exp(-distBehind / max(0.04, uTailLen));
            float wakeFloor = mix(uWakeFloor, 0.78, uFootprintBoost);
            float along = max(wakeFloor * smoothstep(0.0, 0.08, vUv.x), comet);
            float facing = abs(dot(normalize(vNormalView), normalize(vViewDir)));
            float softEdge = pow(facing, 1.55);
            vec3 mutedTint = mix(vColor, vec3(0.46, 0.50, 0.62) * 0.72, uBgMute * 0.58);
            vec3 col = mix(mutedTint, vec3(0.98, 0.94, 0.86), comet * (0.48 - uBgMute * 0.30) * softEdge);

            // Brief HDR light-burst wave propagating backward from the star head along the trail on audio beat peaks
            float waveCenter = max(0.0, uHeadU - uBurstWave * 0.36);
            float wavePulse = exp(-pow((vUv.x - waveCenter) / 0.072, 2.0));
            float burstMask = uBurst * (comet * 0.72 + wavePulse * 1.15);
            vec3 burstTint = mix(vColor * 1.35, vec3(1.28, 1.18, 0.98), 0.66);
            col += burstTint * burstMask * softEdge;

            // Temporary historical-footprint luminance lift illuminating the full spacetime trajectory
            if (uFootprintBoost > 0.001) {
              float flowShimmer = 0.5 + 0.5 * sin(vUv.x * 26.0 - uTime * 3.8);
              vec3 fpTint = mix(vColor * 1.45, vec3(1.24, 1.15, 0.96), 0.48);
              col += fpTint * uFootprintBoost * (0.44 + comet * 0.42 + flowShimmer * 0.16) * softEdge;
            }

            float alpha = clamp(softEdge * (along + burstMask * 0.55 + uFootprintBoost * 0.48) * headCut * uOpacity, 0.0, 1.0);
            if (alpha < 0.004) discard;
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        blending: THREE.NormalBlending,
        depthWrite: false,
      });

      const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
      tubeMesh.frustumCulled = false;
      this.scene.add(tubeMesh);

      // Distinct jewel-like 3D glowing star sphere for every scientist!
      const orbColor = new THREE.Color(sci.spectralAccent || '#F5D38E');
      const orbMat = new THREE.MeshStandardMaterial({
        color: orbColor.clone().lerp(_colorStar, 0.45),
        emissive: orbColor,
        emissiveIntensity: 0.75 + sci.prominence * 0.45,
        roughness: 0.22,
        metalness: 0.12,
        transparent: true,
        opacity: 0,
      });
      const orbMesh = new THREE.Mesh(sharedOrbGeo, orbMat);
      orbMesh.position.copy(milestonePos);
      orbMesh.visible = false;
      this.scene.add(orbMesh);

      // Crisp 3D equatorial halo ring for spotlight / hovered / selected scientist orbs
      const ringMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(sci.spectralAccent || '#F5D38E'),
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(sharedRingGeo, ringMat);
      ringMesh.position.copy(milestonePos);
      ringMesh.rotation.x = Math.PI * 0.36;
      ringMesh.visible = false;
      this.scene.add(ringMesh);

      // Compact star-flare halo framing each 3D pearl orb cleanly
      const haloMat = new THREE.SpriteMaterial({
        map: this.starTex,
        color: new THREE.Color(sci.spectralAccent || '#F5D38E'),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const haloSprite = new THREE.Sprite(haloMat);
      haloSprite.position.copy(milestonePos);
      haloSprite.visible = false;
      this.scene.add(haloSprite);

      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.layers.set(1);
      hitMesh.position.copy(milestonePos);
      hitMesh.userData.scientistId = sci.id;
      this.scene.add(hitMesh);
      this.hitMeshes.push(hitMesh);

      this.visuals.push({
        data: sci,
        curve,
        tubeMesh,
        tubeGeo,
        tubeMat,
        baseColorsGold,
        baseColorsSpectral,
        orbMesh,
        orbMat,
        ringMesh,
        haloSprite,
        hitMesh,
        milestonePos,
        currentHeadPos: milestonePos.clone(),
        currentHeadT: milestoneT,
        milestoneT,
        burstIntensity: 0,
        burstWave: 1,
      });

      this.projectedLabels.push({
        id: sci.id,
        x: 0,
        y: 0,
        visible: false,
        opacity: 0,
        scale: 1,
        zDepth: 0,
        isFeatured: false,
        isSelected: false,
        isHovered: false,
      });
    });
  }

  private buildShockwavePool() {
    const circlePts: THREE.Vector3[] = [];
    const segs = 96;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      circlePts.push(new THREE.Vector3(Math.cos(a), Math.sin(a), 0));
    }

    for (let p = 0; p < 5; p++) {
      const group = new THREE.Group();
      group.visible = false;
      const rings: THREE.LineLoop[] = [];
      const materials: THREE.LineBasicMaterial[] = [];

      const scales = [1.0, 0.72, 1.32];
      const tilts = [
        [0.12, 0.25, 0],
        [-0.38, 0.15, 0.3],
        [0.28, -0.32, -0.2],
      ];

      for (let r = 0; r < 3; r++) {
        const geo = new THREE.BufferGeometry().setFromPoints(circlePts);
        const mat = new THREE.LineBasicMaterial({
          color: new THREE.Color('#FFE5A3'),
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const loop = new THREE.LineLoop(geo, mat);
        loop.scale.set(scales[r], scales[r] * 0.86, 1);
        loop.rotation.set(tilts[r][0], tilts[r][1], tilts[r][2]);
        group.add(loop);
        rings.push(loop);
        materials.push(mat);
      }

      this.scene.add(group);
      this.shockwaves.push({
        group,
        rings,
        materials,
        active: false,
        age: 0,
        maxAge: 2.3,
        maxScale: 24,
      });
    }
  }

  private triggerShockwave(
    origin: THREE.Vector3,
    kind: 'gold' | 'prism' | 'ruby' | 'cyan' | 'violet',
    spectralMode: boolean,
  ) {
    const slot = this.shockwaves.find((s) => !s.active) || this.shockwaves[0];
    slot.active = true;
    slot.age = 0;
    slot.maxAge = kind === 'prism' || kind === 'ruby' ? 2.5 : 2.0;
    slot.maxScale = kind === 'prism' ? 28 : 22;
    slot.group.position.copy(origin);
    slot.group.visible = true;
    slot.group.scale.setScalar(0.5);

    const palette: string[] = !spectralMode
      ? ['#FFF6DA', '#F5D38E', '#C99746']
      : kind === 'prism'
        ? ['#F5D38E', '#38BDF8', '#F43F5E']
        : kind === 'ruby'
          ? ['#FFF2F4', '#F43F5E', '#FB7185']
          : kind === 'cyan'
            ? ['#E0F2FE', '#38BDF8', '#F5D38E']
            : kind === 'violet'
              ? ['#F3E8FF', '#A78BFA', '#F5D38E']
              : ['#FFF8E4', '#F5D38E', '#D8A24A'];

    slot.materials.forEach((m, i) => {
      m.color.set(palette[i % palette.length]);
      m.opacity = 0.45;
    });

    this.emitDustBurst(origin, palette[1]);
  }

  private buildBurstDust() {
    this.dustPositions = new Float32Array(this.dustCount * 3);
    this.dustVelocities = new Float32Array(this.dustCount * 3);
    this.dustColors = new Float32Array(this.dustCount * 3);

    for (let i = 0; i < this.dustCount; i++) {
      this.dustPositions[i * 3] = 0;
      this.dustPositions[i * 3 + 1] = -9999;
      this.dustPositions[i * 3 + 2] = 0;
      this.dustColors[i * 3] = 0.9;
      this.dustColors[i * 3 + 1] = 0.76;
      this.dustColors[i * 3 + 2] = 0.48;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.dustColors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.72,
      map: this.haloTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.dustParticles = new THREE.Points(geo, mat);
    this.dustParticles.frustumCulled = false;
    this.scene.add(this.dustParticles);
  }

  private emitDustBurst(origin: THREE.Vector3, hexColor: string) {
    const c = new THREE.Color(hexColor);
    const batch = 200;
    for (let k = 0; k < batch; k++) {
      const idx = (this.dustCursor + k) % this.dustCount;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 3.5 + Math.random() * 13.0;

      this.dustPositions[idx * 3] = origin.x + (Math.random() - 0.5) * 2.4;
      this.dustPositions[idx * 3 + 1] = origin.y + (Math.random() - 0.5) * 2.4;
      this.dustPositions[idx * 3 + 2] = origin.z + (Math.random() - 0.5) * 2.4;

      this.dustVelocities[idx * 3] = Math.sin(phi) * Math.cos(theta) * speed - 3.2;
      this.dustVelocities[idx * 3 + 1] = Math.sin(phi) * Math.sin(theta) * speed;
      this.dustVelocities[idx * 3 + 2] = Math.cos(phi) * speed;

      const mix = Math.random() * 0.65;
      this.dustColors[idx * 3] = THREE.MathUtils.lerp(1.0, c.r, mix);
      this.dustColors[idx * 3 + 1] = THREE.MathUtils.lerp(0.88, c.g, mix);
      this.dustColors[idx * 3 + 2] = THREE.MathUtils.lerp(0.62, c.b, mix);
    }
    this.dustCursor = (this.dustCursor + batch) % this.dustCount;
    (this.dustParticles.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.dustParticles.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
  }

  /** Focused miniature stardust flare emitted right from a scientist's orb on strong beat peaks */
  private emitTrailBurstSparks(origin: THREE.Vector3, hexColor: string, intensity: number) {
    const c = new THREE.Color(hexColor);
    const batch = Math.round(24 + intensity * 26);
    for (let k = 0; k < batch; k++) {
      const idx = (this.dustCursor + k) % this.dustCount;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 2.2 + Math.random() * (6.5 + intensity * 4.5);

      this.dustPositions[idx * 3] = origin.x + (Math.random() - 0.5) * 0.6;
      this.dustPositions[idx * 3 + 1] = origin.y + (Math.random() - 0.5) * 0.6;
      this.dustPositions[idx * 3 + 2] = origin.z + (Math.random() - 0.5) * 0.6;

      this.dustVelocities[idx * 3] = Math.sin(phi) * Math.cos(theta) * speed - 1.4;
      this.dustVelocities[idx * 3 + 1] = Math.sin(phi) * Math.sin(theta) * speed;
      this.dustVelocities[idx * 3 + 2] = Math.cos(phi) * speed;

      const mix = 0.35 + Math.random() * 0.5;
      this.dustColors[idx * 3] = THREE.MathUtils.lerp(1.0, c.r, mix);
      this.dustColors[idx * 3 + 1] = THREE.MathUtils.lerp(0.92, c.g, mix);
      this.dustColors[idx * 3 + 2] = THREE.MathUtils.lerp(0.74, c.b, mix);
    }
    this.dustCursor = (this.dustCursor + batch) % this.dustCount;
    (this.dustParticles.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.dustParticles.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
  }

  /**
   * Analyzes rolling peak fluctuations of sampleAudioEnergy() and returns a normalized
   * beat spike intensity (0..1) whenever a prominent musical transient occurs.
   */
  private detectAudioBeatPeak(
    energy: AudioEnergy,
    dt: number,
    isPlaying: boolean,
    isClimax: boolean,
  ): number {
    this.beatBurstCooldown = Math.max(0, this.beatBurstCooldown - dt);

    const flux = energy.bass * 0.56 + energy.overall * 0.24 + energy.beatHit * 0.68;
    const deltaFlux = Math.max(0, flux - this.prevEnergyFlux);
    const bassJump = Math.max(0, energy.bass - this.prevAudioBass);
    this.prevEnergyFlux = flux;
    this.prevAudioBass = energy.bass;

    // Push into rolling energy ring buffer (~0.45s window at 60fps)
    this.energyWindow[this.energyWindowIdx] = flux;
    this.energyWindowIdx = (this.energyWindowIdx + 1) % this.energyWindow.length;
    if (this.energyWindowCount < this.energyWindow.length) {
      this.energyWindowCount++;
    }

    if (!isPlaying || this.energyWindowCount < 6 || this.beatBurstCooldown > 0) {
      return 0;
    }

    let sum = 0;
    for (let i = 0; i < this.energyWindowCount; i++) {
      sum += this.energyWindow[i];
    }
    const mean = sum / this.energyWindowCount;

    let varSum = 0;
    for (let i = 0; i < this.energyWindowCount; i++) {
      const d = this.energyWindow[i] - mean;
      varSum += d * d;
    }
    const stdDev = Math.sqrt(varSum / this.energyWindowCount);

    // Adaptive peak threshold sensitive to both orchestral swells and 145 BPM climax kicks
    const adaptiveThreshold = Math.max(0.28, mean + stdDev * 1.28);
    const isPeak =
      (flux > adaptiveThreshold && deltaFlux > 0.04) ||
      (energy.beatHit > 0.54 && deltaFlux > 0.025) ||
      bassJump > 0.13;

    if (!isPeak) return 0;

    this.beatBurstCooldown = isClimax ? 0.23 : 0.3;
    return THREE.MathUtils.clamp(
      (flux - mean) * 1.85 + energy.beatHit * 0.58 + bassJump * 1.35,
      0.45,
      1.0,
    );
  }

  /** Ignites a brief light burst on the scientist trail(s) matching the active timeline moment */
  private triggerScientistTrailBurst(
    spikeIntensity: number,
    featuredIds: string[],
    simTime: number,
    isRiverReview: boolean,
    isOpeningShowcase: boolean,
    spectralMode: boolean,
  ) {
    this.bloomSpike = Math.max(this.bloomSpike, spikeIntensity);

    const targets: { vis: ScientistVisual; weight: number }[] = [];

    if (featuredIds.length > 0 && !isRiverReview && !isOpeningShowcase) {
      for (let i = 0; i < this.visuals.length; i++) {
        const vis = this.visuals[i];
        if (featuredIds.includes(vis.data.id) && simTime >= vis.data.appearTime) {
          targets.push({ vis, weight: 1.0 });
        }
      }
    }

    // Also include the 1–2 closest active scientists to the current wavefront or sweeping camera
    const candidates: { vis: ScientistVisual; dist: number }[] = [];
    for (let i = 0; i < this.visuals.length; i++) {
      const vis = this.visuals[i];
      if (!isOpeningShowcase && simTime < vis.data.appearTime) continue;
      if (targets.some((t) => t.vis === vis)) continue;

      const dist = isRiverReview
        ? Math.abs(vis.milestonePos.x - this.currentLookTarget.x)
        : isOpeningShowcase
          ? Math.abs(vis.currentHeadPos.x - this.currentLookTarget.x)
          : Math.abs(vis.data.peakTime - simTime);
      candidates.push({ vis, dist });
    }
    candidates.sort((a, b) => a.dist - b.dist);

    const extraCount = targets.length === 0 ? 3 : 2;
    for (let k = 0; k < Math.min(extraCount, candidates.length); k++) {
      const weight = targets.length === 0 ? (k === 0 ? 1.0 : 0.72) : 0.54;
      targets.push({ vis: candidates[k].vis, weight });
    }

    for (let i = 0; i < targets.length; i++) {
      const { vis, weight } = targets[i];
      const nextBurst = THREE.MathUtils.clamp(spikeIntensity * weight, 0, 1);
      if (nextBurst > vis.burstIntensity * 0.75) {
        vis.burstIntensity = Math.max(vis.burstIntensity, nextBurst);
        vis.burstWave = 0;
      }

      // On prominent peaks, release a brief sparkle cluster directly from the primary scientist's star orb
      if (i === 0 && spikeIntensity > 0.68 && vis.orbMesh.visible) {
        const sparkHex =
          spectralMode && vis.data.spectralAccent ? vis.data.spectralAccent : '#F5D38E';
        this.emitTrailBurstSparks(vis.currentHeadPos, sparkHex, spikeIntensity);
      }
    }
  }

  private syncTrailPalette(spectralMode: boolean) {
    if (this.lastSpectralMode === spectralMode) return;
    this.lastSpectralMode = spectralMode;

    this.phenomena3D.setSpectralMode(spectralMode);

    for (const vis of this.visuals) {
      const attr = vis.tubeGeo.getAttribute('color') as THREE.BufferAttribute;
      const src = spectralMode ? vis.baseColorsSpectral : vis.baseColorsGold;
      (attr.array as Float32Array).set(src);
      attr.needsUpdate = true;

      const tintHex = spectralMode && vis.data.spectralAccent ? vis.data.spectralAccent : '#F5D38E';
      const tint = new THREE.Color(tintHex);
      vis.orbMat.emissive.copy(tint);
      vis.orbMat.color.copy(tint).lerp(_colorStar, 0.45);
      (vis.ringMesh.material as THREE.MeshBasicMaterial).color.copy(tint);
      (vis.haloSprite.material as THREE.SpriteMaterial).color.copy(tint);
    }
  }

  public focusOnScientist(id: string) {
    this.focusScientistId = id;
    this.targetZoom = 0.72;
  }

  /**
   * Smoothly rotates and zooms the 3D camera to center & magnify the selected scientist's
   * star trajectory while temporarily elevating that trail's luminance for spacetime tracing.
   */
  public focusOnScientistFootprint(id: string) {
    this.focusScientistId = id;
    this.footprintScientistId = id;
    this.footprintHighlightTimer = 9.0;
    this.footprintUserDragged = false;

    // Expressive oblique 3/4 orbit angle so the curved 3D trajectory reads with full spatial depth
    this.targetOrbitYaw = this.currentOrbitYaw >= 0 ? -0.44 : 0.44;
    this.targetOrbitPitch = 0.22;
    this.targetZoom = 0.54;

    const vis = this.visuals.find((v) => v.data.id === id);
    if (vis) {
      vis.burstIntensity = Math.max(vis.burstIntensity, 0.95);
      vis.burstWave = 0;
      this.bloomSpike = Math.max(this.bloomSpike, 0.22);
      if (vis.orbMesh.visible) {
        const sparkHex =
          this.lastSpectralMode && vis.data.spectralAccent ? vis.data.spectralAccent : '#F5D38E';
        this.emitTrailBurstSparks(vis.currentHeadPos, sparkHex, 0.95);
      }
    }
  }

  public clearScientistFocus() {
    this.focusScientistId = null;
  }

  public resetOrbitView() {
    this.focusScientistId = null;
    this.footprintScientistId = null;
    this.footprintHighlightTimer = 0;
    this.footprintHighlightStrength = 0;
    this.footprintUserDragged = false;
    this.targetOrbitYaw = 0;
    this.targetOrbitPitch = 0;
    this.targetZoom = 1.0;
  }

  /** Exposes the live WebGL canvas for MediaRecorder video capture */
  public getCanvasElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  /**
   * Synchronously renders a perfectly centered, view-offset-free high-res frame onto the WebGL
   * canvas, invokes the poster compositor callback, then immediately restores live framing.
   */
  public captureCenteredCanvas(onReady: (canvas: HTMLCanvasElement) => void) {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const prevOffset = this.lastAppliedViewOffsetX;

    if (Math.abs(prevOffset) > 0.25) {
      this.camera.clearViewOffset();
    }
    this.renderScene();
    onReady(this.renderer.domElement);

    if (Math.abs(prevOffset) > 0.25) {
      this.camera.setViewOffset(width, height, prevOffset, 0, width, height);
      this.renderScene();
    }
  }

  /** Applies or clears Three.js native camera.setViewOffset cleanly */
  private syncCameraViewOffset(targetOffsetX: number, dt: number, immediate = false) {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    if (immediate) {
      this.currentViewOffsetX = targetOffsetX;
    } else {
      const alpha = 1 - Math.exp(-10.5 * dt);
      this.currentViewOffsetX = THREE.MathUtils.lerp(this.currentViewOffsetX, targetOffsetX, alpha);
      if (Math.abs(this.currentViewOffsetX - targetOffsetX) < 0.35) {
        this.currentViewOffsetX = targetOffsetX;
      }
    }

    const sizeChanged = width !== this.lastViewOffsetWidth || height !== this.lastViewOffsetHeight;
    if (
      Math.abs(this.currentViewOffsetX - this.lastAppliedViewOffsetX) > 0.25 ||
      sizeChanged ||
      immediate
    ) {
      this.lastViewOffsetWidth = width;
      this.lastViewOffsetHeight = height;
      if (Math.abs(this.currentViewOffsetX) < 0.25) {
        this.camera.clearViewOffset();
        this.lastAppliedViewOffsetX = 0;
      } else {
        this.camera.setViewOffset(width, height, this.currentViewOffsetX, 0, width, height);
        this.lastAppliedViewOffsetX = this.currentViewOffsetX;
      }
    }
  }

  /**
   * Switches scene lighting, studio backdrop, environment reflections, tone-mapping exposure,
   * and UnrealBloom cleanly between the Zeiss/Thorlabs optical darkroom (Lab Mode) and Film Mode.
   */
  private applyRenderProfile(labMode: boolean) {
    if (this.appliedLabLighting === labMode) return;
    this.appliedLabLighting = labMode;

    if (labMode) {
      this.scene.background = this.labBackdropTex;
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.set('#070E1C');
        this.scene.fog.density = 0.0009;
      }

      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      this.scene.environmentIntensity = 0.42;

      // Zeiss/Thorlabs three-point studio lighting + gentle overhead bench illumination
      // Sculpted metallic contrast on anodized mounts & brass knobs while glass envMapIntensity stays locked at 0.06
      this.ambientLight.color.set('#7A94B8');
      this.ambientLight.intensity = 0.36;
      this.keyLight.color.set('#E8F0FF');
      this.keyLight.intensity = 1.18;
      this.keyLight.position.set(-18, 22, 24);
      this.rimLight.color.set('#F5D38E');
      this.rimLight.intensity = 1.1;
      this.rimLight.position.set(26, 18, -24);
      this.labHemiLight.visible = true;
      this.labTopLight.visible = true;

      (this.backgroundStars.material as THREE.PointsMaterial).opacity = 0.22;

      if (this.bloomPass) {
        this.bloomPass.strength = 0.28;
        this.bloomPass.threshold = 0.78;
        this.bloomPass.radius = 0.32;
      }
    } else {
      this.scene.background = this.filmBgColor;
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.set('#020409');
        this.scene.fog.density = 0.0016;
      }

      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 0.96;
      this.scene.environmentIntensity = 1.0;

      this.ambientLight.color.set('#8BA2C8');
      this.ambientLight.intensity = 0.45;
      this.keyLight.color.set('#FFF5E0');
      this.keyLight.intensity = 1.15;
      this.keyLight.position.set(28, 42, 55);
      this.rimLight.color.set('#60A5FA');
      this.rimLight.intensity = 0.55;
      this.rimLight.position.set(-36, -24, -40);
      this.labHemiLight.visible = false;
      this.labTopLight.visible = false;

      (this.backgroundStars.material as THREE.PointsMaterial).opacity = 0.76;

      if (this.bloomPass) {
        this.bloomPass.threshold = 0.72;
        this.bloomPass.radius = 0.38;
      }
    }
  }

  private updateLabCamera(
    experimentId: LabExperimentId,
    inspectorOpen: boolean,
    dt: number,
    immediate = false,
  ) {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const isDesktopInspector = inspectorOpen && width >= 680;
    const panelWidthPx = width >= 1280 ? 356 : Math.min(width * 0.92, 336);
    const rightMarginPx = width >= 640 ? 20 : 16;
    const reservedRightPx = isDesktopInspector ? panelWidthPx + rightMarginPx + 20 : 0;

    // Native Three.js camera.setViewOffset shifts the optical projection axis smoothly to the
    // exact horizontal center of the unobstructed left viewport across all desktop & DPI widths.
    const targetOffsetX = isDesktopInspector ? reservedRightPx * 0.5 : 0;
    this.syncCameraViewOffset(targetOffsetX, dt, immediate);

    // Scale camera distance by the unobstructed left viewport's aspect ratio so the entire
    // 3D bench (from left source to rightmost screen / power meter) never clips behind the panel.
    const effectiveWidth = Math.max(360, width - reservedRightPx);
    const effectiveAspect = effectiveWidth / Math.max(1, height);
    const aspectPullback =
      effectiveAspect < 1.62 ? THREE.MathUtils.clamp(1.62 / effectiveAspect, 1.0, 1.85) : 1.0;

    switch (experimentId) {
      case 'newton-prism':
        _storyTarget.set(0.1, -0.45, 0);
        _storyCamBase.set(0.1, 2.8, 30.8 * aspectPullback);
        break;
      case 'double-slit':
        _storyTarget.set(0.0, -0.35, 0);
        _storyCamBase.set(-2.6, 4.2, 31.6 * aspectPullback);
        break;
      case 'einstein-photoelectric':
        _storyTarget.set(0.2, -0.4, 0);
        _storyCamBase.set(0.6, 3.6, 28.4 * aspectPullback);
        break;
      case 'michelson-interferometer':
        _storyTarget.set(0.2, -0.5, 0);
        _storyCamBase.set(13.6 * aspectPullback, 12.2 * aspectPullback, 23.6 * aspectPullback);
        break;
      case 'fiber-optic':
        _storyTarget.set(0.2, -0.35, 0);
        _storyCamBase.set(0.4, 3.4, 32.0 * aspectPullback);
        break;
      case 'ruby-laser':
        _storyTarget.set(0.5, -0.35, 0);
        _storyCamBase.set(1.1, 3.8, 31.6 * aspectPullback);
        break;
    }

    const orbitAlpha = 1 - Math.exp(-8.5 * dt);
    this.currentOrbitYaw = THREE.MathUtils.lerp(this.currentOrbitYaw, this.targetOrbitYaw, orbitAlpha);
    this.currentOrbitPitch = THREE.MathUtils.lerp(this.currentOrbitPitch, this.targetOrbitPitch, orbitAlpha);
    this.currentZoom = THREE.MathUtils.lerp(this.currentZoom, this.targetZoom, orbitAlpha);

    const isOffset =
      Math.abs(this.currentOrbitYaw) > 0.03 ||
      Math.abs(this.currentOrbitPitch) > 0.03 ||
      Math.abs(this.currentZoom - 1.0) > 0.04;
    if (isOffset !== this.lastReportedOffset) {
      this.lastReportedOffset = isOffset;
      this.callbacks.onOrbitOffsetChange?.(isOffset);
    }

    const targetAlpha = 1 - Math.exp(-5.8 * dt);
    if (immediate) {
      this.currentLookTarget.copy(_storyTarget);
    } else {
      this.currentLookTarget.lerp(_storyTarget, targetAlpha);
    }

    _offsetVec.subVectors(_storyCamBase, _storyTarget);
    const baseRadius = Math.max(9.5, _offsetVec.length()) * this.currentZoom;
    const baseYaw = Math.atan2(_offsetVec.x, _offsetVec.z);
    const basePitch = Math.asin(
      THREE.MathUtils.clamp(_offsetVec.y / Math.max(0.001, _offsetVec.length()), -0.95, 0.95),
    );

    const yaw = baseYaw + this.currentOrbitYaw;
    const pitch = THREE.MathUtils.clamp(basePitch + this.currentOrbitPitch, -1.18, 1.18);

    _finalCamGoal.set(
      this.currentLookTarget.x + baseRadius * Math.cos(pitch) * Math.sin(yaw),
      this.currentLookTarget.y + baseRadius * Math.sin(pitch),
      this.currentLookTarget.z + baseRadius * Math.cos(pitch) * Math.cos(yaw),
    );

    if (immediate) {
      this.camera.position.copy(_finalCamGoal);
    } else {
      const camAlpha = this.isDragging ? 1 - Math.exp(-16.0 * dt) : 1 - Math.exp(-6.2 * dt);
      this.camera.position.lerp(_finalCamGoal, camAlpha);
    }
    this.camera.lookAt(this.currentLookTarget);
  }

  private computeStoryCameraAndAnchor(
    time: number,
    energy: AudioEnergy,
    hasStarted: boolean,
  ) {
    const elapsed = this.clock.getElapsedTime();

    if (!hasStarted) {
      const chaseX = 68 + Math.sin(elapsed * 0.25) * 14;
      _storyTarget.set(chaseX + 2, 0, 0);
      _storyCamBase.set(chaseX - 2, 3.2 + Math.cos(elapsed * 0.22) * 2.2, 26.5);
      _phenomAnchor.set(chaseX + 4, 0, -2);
      return;
    }

    const beatSway = energy.bass * 0.9;

    if (time < 4.9) {
      // 0:00 - 0:04.9: Dynamic opening comet-chase camera tracking racing modern optical pioneers ("你追我赶")!
      const u = THREE.MathUtils.clamp(time / 4.9, 0, 1);
      const chaseX = THREE.MathUtils.lerp(42, 92, u);
      _storyTarget.set(chaseX + 2.5, 0, 0);
      _storyCamBase.set(chaseX - 1.5, 2.2 + Math.sin(time * 0.9) * 1.4, 26.5 - u * 2.0);
      _phenomAnchor.set(chaseX + 2.5, 0, -1.8);
    } else if (time < 5.9) {
      // 0:04.9 - 0:05.9: Time Rewind Portal warp back to 400 BCE — straight-on centered radial hyperspace tunnel!
      const u = THREE.MathUtils.clamp((time - 4.9) / 1.0, 0, 1);
      const tx = THREE.MathUtils.lerp(88, RIVER_START_X, u);
      _storyTarget.set(tx, 0, 0);
      _storyCamBase.set(tx, 0, 24.5);
      _phenomAnchor.set(tx, 0, 0);
    } else if (time < ACTIVE_TIME_END) {
      // 0:05.9 - 1:15.8: Close heroic framing matching Screenshot 3 — full-viewport 3D optical model + converging scientist orbs!
      const headX = mapTimeToRiverX(time);
      const progress = THREE.MathUtils.clamp((time - ACTIVE_TIME_START) / (ACTIVE_TIME_END - ACTIVE_TIME_START), 0, 1);
      const riverY = Math.sin(progress * Math.PI * 1.35 - 0.4) * 3.6 - progress * 1.1;
      const riverZ = Math.cos(progress * Math.PI * 1.1) * 4.5;

      _phenomAnchor.set(headX + 2.8, riverY, riverZ - 0.8);
      _storyTarget.set(headX + 1.0, riverY, riverZ);
      _storyCamBase.set(
        headX + 0.4 + Math.sin(time * 0.32) * 2.2,
        riverY + 1.4 + Math.cos(time * 0.25) * 1.2 + beatSway,
        riverZ + 25.5 - energy.beatHit * 0.8,
      );
    } else if (time < 79.68) {
      // 1:15.56 - 1:19.68: Pullback revealing the entire 2,400-year glowing 3D river (exact 10-beat phrase)
      const u = THREE.MathUtils.clamp((time - ACTIVE_TIME_END) / (79.68 - ACTIVE_TIME_END), 0, 1);
      const eased = 1 - Math.pow(1 - u, 2.2);
      _storyTarget.set(THREE.MathUtils.lerp(RIVER_END_X - 8, 0, eased), 0, 0);
      _storyCamBase.set(
        THREE.MathUtils.lerp(RIVER_END_X - 2, 10, eased),
        THREE.MathUtils.lerp(4, 34, eased),
        THREE.MathUtils.lerp(26, 128, eased),
      );
      _phenomAnchor.set(0, 0, 0);
    } else if (time < 88.64) {
      // 1:19.68 - 1:28.64: Sweeping chronological fly-past across the entire river
      const u = THREE.MathUtils.clamp((time - 79.68) / (88.64 - 79.68), 0, 1);
      const panX = THREE.MathUtils.lerp(RIVER_START_X + 6, RIVER_END_X + 6, u);
      _storyTarget.set(panX + 3, 0, 0);
      _storyCamBase.set(panX, 7 + Math.sin(u * Math.PI) * 4, 32 - energy.beatHit * 1.1);
      _phenomAnchor.set(panX, 0, 0);
    } else if (time < 93.6) {
      // 1:28.64 - 1:33.60: Full-screen Warp Vortex — forward cosmic plunge + pre-drop tension pull right before 93.60s!
      const u = THREE.MathUtils.clamp((time - 88.64) / (93.6 - 88.64), 0, 1);
      const preDropZoom = u > 0.84 ? Math.pow((u - 0.84) / 0.16, 1.8) * 3.8 : 0;
      _storyTarget.set(0, 0, 0);
      _storyCamBase.set(
        Math.sin(elapsed * 0.78) * 2.8,
        Math.cos(elapsed * 0.62) * 1.8,
        THREE.MathUtils.lerp(30.5, 24.5, u) - preDropZoom - energy.beatHit * 1.6,
      );
      _phenomAnchor.set(0, 0, 0);
    } else if (time < 98.56) {
      // 1:33.60 - 1:38.56: Gravitational Lensing Black Hole — 3D orbital sweep + crisp kick-punches on each mystery reveal!
      const u = THREE.MathUtils.clamp((time - 93.6) / (98.56 - 93.6), 0, 1);
      const preFinalePull = u > 0.86 ? Math.pow((u - 0.86) / 0.14, 2.0) * 3.2 : 0;
      _storyTarget.set(0, 0, 0);
      _storyCamBase.set(
        Math.sin(elapsed * 0.36) * 5.2,
        1.8 + Math.cos(elapsed * 0.28) * 2.2,
        28.2 - preFinalePull - energy.beatHit * 1.9,
      );
      _phenomAnchor.set(0, 0, 0);
    } else {
      // 1:38.56 - 1:49.2: Finale Rainbow Halo — explosive drop recoil + rhythmic beat-punch breathing & cosmic 3D parallax!
      const local = Math.max(0, time - 98.56);
      const dropRecoil = local < 0.65 ? Math.exp(-local * 6.5) * 4.2 : 0;
      _storyTarget.set(0, 0, 0);
      _storyCamBase.set(
        Math.sin(elapsed * 0.32) * 3.8,
        Math.cos(elapsed * 0.24) * 1.9,
        29.2 + dropRecoil + Math.sin(elapsed * 0.42) * 1.2 - energy.beatHit * 2.1,
      );
      _phenomAnchor.set(0, 0, 0);
    }
  }

  private updateCamera(time: number, dt: number, energy: AudioEnergy, hasStarted: boolean) {
    this.computeStoryCameraAndAnchor(time, energy, hasStarted);

    // If user clicked a specific scientist or is inspecting their historical footprint, center cleanly on their trajectory
    if (this.footprintScientistId) {
      const vis = this.visuals.find((v) => v.data.id === this.footprintScientistId);
      if (vis && vis.orbMesh.visible) {
        const wakeSampleT = Math.max(0, vis.currentHeadT - 0.14);
        vis.curve.getPoint(wakeSampleT, _trailFocusPt);
        // Center on a balanced focal point between the blazing star core and its illuminated historical wake
        _storyTarget.lerpVectors(vis.currentHeadPos, _trailFocusPt, 0.34);
        _storyCamBase.set(_storyTarget.x - 1.2, _storyTarget.y + 2.8, _storyTarget.z + 23.0);

        if (!this.footprintUserDragged && this.footprintHighlightTimer > 0) {
          this.targetOrbitYaw += dt * 0.13;
        }
      }
    } else if (this.focusScientistId) {
      const vis = this.visuals.find((v) => v.data.id === this.focusScientistId);
      if (vis && vis.orbMesh.visible) {
        _storyTarget.copy(vis.currentHeadPos);
      }
    }

    // Silky inertia damping for user's live 360° drag rotation & scroll zoom
    const orbitAlpha = 1 - Math.exp(-8.5 * dt);
    this.currentOrbitYaw = THREE.MathUtils.lerp(this.currentOrbitYaw, this.targetOrbitYaw, orbitAlpha);
    this.currentOrbitPitch = THREE.MathUtils.lerp(this.currentOrbitPitch, this.targetOrbitPitch, orbitAlpha);
    this.currentZoom = THREE.MathUtils.lerp(this.currentZoom, this.targetZoom, orbitAlpha);

    const isOffset =
      Math.abs(this.currentOrbitYaw) > 0.03 ||
      Math.abs(this.currentOrbitPitch) > 0.03 ||
      Math.abs(this.currentZoom - 1.0) > 0.04 ||
      this.focusScientistId !== null ||
      this.footprintScientistId !== null;
    if (isOffset !== this.lastReportedOffset) {
      this.lastReportedOffset = isOffset;
      this.callbacks.onOrbitOffsetChange?.(isOffset);
    }

    // Smoothly track story target (tighter lock during the 1s Time Rewind portal so it faces camera squarely)
    const isRewind = hasStarted && time >= 4.9 && time < 5.9;
    const targetAlpha = isRewind ? 1 - Math.exp(-14.0 * dt) : 1 - Math.exp(-4.2 * dt);
    this.currentLookTarget.lerp(_storyTarget, targetAlpha);
    if (isRewind) {
      _phenomAnchor.copy(this.currentLookTarget);
    }

    // Apply user's 360° spherical orbit rotation + zoom cleanly around the live moving story target!
    _offsetVec.subVectors(_storyCamBase, _storyTarget);
    const baseRadius = Math.max(12, _offsetVec.length()) * this.currentZoom;
    const baseYaw = Math.atan2(_offsetVec.x, _offsetVec.z);
    const basePitch = Math.asin(THREE.MathUtils.clamp(_offsetVec.y / Math.max(0.001, _offsetVec.length()), -0.95, 0.95));

    const yaw = baseYaw + this.currentOrbitYaw;
    const pitch = THREE.MathUtils.clamp(basePitch + this.currentOrbitPitch, -1.18, 1.18);

    _finalCamGoal.set(
      this.currentLookTarget.x + baseRadius * Math.cos(pitch) * Math.sin(yaw),
      this.currentLookTarget.y + baseRadius * Math.sin(pitch),
      this.currentLookTarget.z + baseRadius * Math.cos(pitch) * Math.cos(yaw),
    );

    const camAlpha = this.isDragging ? 1 - Math.exp(-16.0 * dt) : 1 - Math.exp(-5.0 * dt);
    this.camera.position.lerp(_finalCamGoal, camAlpha);
    this.camera.lookAt(this.currentLookTarget);
  }

  private updateFrame(dt: number) {
    const elapsed = this.clock.getElapsedTime();
    const state = this.callbacks.getPlaybackState();
    const justEnteredLab = state.labMode && !this.inLabMode;
    this.inLabMode = state.labMode;

    // Dedicated Interactive 3D Optics Lab Mode: isolate precision bench, hide film star trails & labels
    if (state.labMode) {
      this.applyRenderProfile(true);
      this.backgroundStars.rotation.y = elapsed * 0.004;
      this.backgroundStars.rotation.x = Math.sin(elapsed * 0.0025) * 0.025;
      this.opticalAxisMesh.visible = false;
      this.dustParticles.visible = false;

      for (let i = 0; i < this.visuals.length; i++) {
        const vis = this.visuals[i];
        vis.tubeMesh.visible = false;
        vis.orbMesh.visible = false;
        vis.ringMesh.visible = false;
        vis.haloSprite.visible = false;
        vis.hitMesh.visible = false;
      }
      for (const sw of this.shockwaves) {
        sw.group.visible = false;
      }
      this.phenomena3D.update(
        'river-review',
        0,
        elapsed,
        { bass: 0, mid: 0, high: 0, overall: 0, beatHit: 0 },
        _phenomAnchor,
        false,
      );
      this.opticsLab3D.update(true, state.labExperimentId, state.labParams, elapsed);

      if (this.bloomPass) {
        this.bloomPass.strength = 0.28;
        this.bloomPass.threshold = 0.78;
        this.bloomPass.radius = 0.32;
      }

      this.updateLabCamera(state.labExperimentId, state.labInspectorOpen, dt, justEnteredLab);
      this.updateProjectedLabels(null, null, false);
      return;
    }

    this.applyRenderProfile(false);
    this.syncCameraViewOffset(0, dt, true);
    this.opticsLab3D.update(false, state.labExperimentId, state.labParams, elapsed);
    this.dustParticles.visible = true;

    const energy = this.callbacks.sampleAudioEnergy(elapsed);

    const rawTime = state.hasStarted ? state.time : 2.0;
    const isOpeningShowcase = !state.hasStarted || rawTime < 4.9;
    const isRewindPortal = state.hasStarted && rawTime >= 4.9 && rawTime < 5.9;
    const isRiverReview = state.hasStarted && rawTime >= ACTIVE_TIME_END && rawTime < 88.64;
    const isPostRiver = state.hasStarted && rawTime >= 88.64;

    const simTime = isOpeningShowcase ? 74.5 : rawTime;
    this.syncTrailPalette(state.spectralMode);

    const activeCue = getActiveCue(rawTime);
    const featuredId = activeCue.featuredScientistId || null;
    const featuredIds = activeCue.featuredScientistIds?.length
      ? activeCue.featuredScientistIds
      : featuredId
        ? [featuredId]
        : [];

    // Reset climax hit index & burst state smoothly whenever the user seeks backward or replays
    if (rawTime < this.lastTrackTime - 0.5) {
      this.lastFinaleHitIdx = -1;
      for (let h = 0; h < FINALE_SHOCKWAVE_HITS.length; h++) {
        if (rawTime >= FINALE_SHOCKWAVE_HITS[h].time) this.lastFinaleHitIdx = h;
      }
      this.energyWindowCount = 0;
      this.bloomSpike = 0;
      for (let i = 0; i < this.visuals.length; i++) {
        this.visuals[i].burstIntensity = 0;
        this.visuals[i].burstWave = 1;
      }
    }
    this.lastTrackTime = rawTime;

    // Decay global bloom spike smoothly (~220ms punchy sheen)
    this.bloomSpike *= Math.exp(-7.4 * dt);
    if (this.bloomSpike < 0.005) this.bloomSpike = 0;

    // Analyze real-time audio energy peak fluctuations and fire targeted trail light bursts on prominent beats
    const beatPeak = this.detectAudioBeatPeak(
      energy,
      dt,
      state.hasStarted && state.isPlaying,
      rawTime >= 70.5,
    );
    if (beatPeak > 0) {
      if (!isPostRiver && !isRewindPortal) {
        this.triggerScientistTrailBurst(
          beatPeak,
          featuredIds,
          simTime,
          isRiverReview,
          isOpeningShowcase,
          state.spectralMode,
        );
      } else {
        this.bloomSpike = Math.max(this.bloomSpike, beatPeak);
      }
    }

    if (state.hasStarted && activeCue.id !== this.lastCueId) {
      this.lastCueId = activeCue.id;
      if (activeCue.shockwave) {
        const featVis = featuredId ? this.visuals.find((v) => v.data.id === featuredId) : null;
        if (isPostRiver) {
          // Post-river scenes (Warp Vortex, Gravitational Lensing, Finale Halo) are centered at origin (0,0,0)!
          _v1.set(0, 0, 0);
          this.triggerShockwave(_v1, activeCue.shockwave, state.spectralMode);
        } else if (featVis && featVis.orbMesh.visible) {
          this.triggerShockwave(featVis.currentHeadPos, activeCue.shockwave, state.spectralMode);
        } else {
          _v1.set(mapTimeToRiverX(simTime), 0, 0);
          this.triggerShockwave(_v1, activeCue.shockwave, state.spectralMode);
        }
      }
      // Always ignite the newly spotlighted scientist trail(s) right on cue entry
      if (!isPostRiver && !isRewindPortal && featuredIds.length > 0) {
        this.triggerScientistTrailBurst(
          0.78,
          featuredIds,
          simTime,
          isRiverReview,
          isOpeningShowcase,
          state.spectralMode,
        );
      }
    }

    // Precision beat-locked 3D shockwave & stardust bursts on measured closing climax hits!
    if (state.hasStarted && state.isPlaying && isPostRiver) {
      for (let h = this.lastFinaleHitIdx + 1; h < FINALE_SHOCKWAVE_HITS.length; h++) {
        const hit = FINALE_SHOCKWAVE_HITS[h];
        if (rawTime >= hit.time && rawTime < hit.time + 0.35) {
          this.lastFinaleHitIdx = h;
          _v1.set(0, 0, 0);
          this.triggerShockwave(_v1, hit.kind, state.spectralMode);
        } else if (rawTime >= hit.time + 0.35) {
          this.lastFinaleHitIdx = h;
        }
      }
    }

    this.backgroundStars.rotation.y = elapsed * 0.007;
    this.backgroundStars.rotation.x = Math.sin(elapsed * 0.004) * 0.035;

    const isExperimentFocus =
      state.hasStarted &&
      state.showPhenomena &&
      rawTime >= ACTIVE_TIME_START &&
      rawTime < ACTIVE_TIME_END &&
      activeCue.phenomenon !== 'river-review';

    // Fade star trails & optical axis cleanly right on the 88.64s Warp Vortex beat drop
    let globalTrailAlpha = 1.0;
    if (isRewindPortal) {
      globalTrailAlpha = 0.08;
    } else if (isPostRiver) {
      globalTrailAlpha = THREE.MathUtils.clamp(1 - (rawTime - 88.64) / 0.85, 0, 1);
    }
    (this.opticalAxisMesh.material as THREE.MeshBasicMaterial).opacity =
      (isExperimentFocus ? 0.11 : 0.28) * globalTrailAlpha;
    this.opticalAxisMesh.visible = globalTrailAlpha > 0.02;

    // Update temporary historical-footprint highlight envelope (smooth fade-in, graceful 1.8s tail decay)
    if (this.footprintHighlightTimer > 0) {
      this.footprintHighlightTimer = Math.max(0, this.footprintHighlightTimer - dt);
    }
    const targetFpStrength =
      this.footprintScientistId && this.footprintHighlightTimer > 0
        ? this.footprintHighlightTimer >= 1.8
          ? 1.0
          : this.footprintHighlightTimer / 1.8
        : 0;
    this.footprintHighlightStrength = THREE.MathUtils.lerp(
      this.footprintHighlightStrength,
      targetFpStrength,
      1 - Math.exp(-6.5 * dt),
    );
    if (this.footprintHighlightStrength < 0.004 && this.footprintHighlightTimer <= 0) {
      this.footprintHighlightStrength = 0;
    }

    for (let i = 0; i < this.visuals.length; i++) {
      const vis = this.visuals[i];
      const sci = vis.data;

      if (globalTrailAlpha <= 0.01 || (!isOpeningShowcase && simTime < sci.appearTime)) {
        vis.tubeMesh.visible = false;
        vis.orbMesh.visible = false;
        vis.ringMesh.visible = false;
        vis.haloSprite.visible = false;
        vis.hitMesh.visible = false;
        this.projectedLabels[i].visible = false;
        continue;
      }

      let drawT: number;
      let headT: number;

      if (isOpeningShowcase) {
        // Opening "你追我赶" dynamic comet chase across the river!
        const chaseProgress = state.hasStarted
          ? THREE.MathUtils.clamp(rawTime / 4.9, 0, 1)
          : (elapsed * 0.12) % 1;
        // Staggered overtaking waves so individual scientists visibly race and surge past each other!
        const raceBoost = 0.09 * Math.sin(elapsed * 2.2 + sci.phase * 1.7 + i * 0.35);
        const startRatio = 0.22 + (i % 7) * 0.045;
        drawT = THREE.MathUtils.clamp(startRatio + chaseProgress * (0.76 - startRatio * 0.45) + raceBoost, 0.08, 0.99);
        headT = drawT;
      } else {
        if (simTime <= sci.peakTime) {
          const u = THREE.MathUtils.clamp(
            (simTime - sci.appearTime) / Math.max(0.5, sci.peakTime - sci.appearTime),
            0,
            1,
          );
          // Lively overtaking acceleration as each scientist charges into their historical breakthrough
          const surge = Math.sin(u * Math.PI) * 0.035 * Math.sin(elapsed * 3.0 + sci.phase);
          drawT = THREE.MathUtils.clamp(vis.milestoneT * (1 - Math.pow(1 - u, 1.9)) + surge, 0.01, 1.0);
        } else {
          const postU = THREE.MathUtils.clamp(
            (simTime - sci.peakTime) / Math.max(4, ACTIVE_TIME_END - sci.peakTime + 5),
            0,
            1,
          );
          drawT = THREE.MathUtils.lerp(vis.milestoneT, 1.0, Math.min(1, postU * 1.15));
        }

        const settleBlend =
          simTime <= sci.peakTime
            ? 0
            : THREE.MathUtils.smoothstep(simTime, sci.peakTime + 4.5, sci.peakTime + 11.5);
        headT = isRiverReview ? vis.milestoneT : THREE.MathUtils.lerp(drawT, vis.milestoneT, settleBlend);
      }

      vis.currentHeadT = headT;

      // Advance & exponentially decay per-trail beat light burst
      if (vis.burstIntensity > 0.004) {
        vis.burstIntensity *= Math.exp(-5.6 * dt);
        vis.burstWave = Math.min(1, vis.burstWave + dt * 2.8);
      } else {
        vis.burstIntensity = 0;
        vis.burstWave = 1;
      }
      const burst = vis.burstIntensity;

      const isFeatured = state.hasStarted && (featuredId === sci.id || featuredIds.includes(sci.id));
      const isSelected = state.selectedScientistId === sci.id;
      const isHovered = this.hoveredId === sci.id;
      const isFootprint = this.footprintScientistId === sci.id && this.footprintHighlightStrength > 0.01;
      const fpBoost = isFootprint ? this.footprintHighlightStrength : 0;
      const fpDimFactor =
        this.footprintHighlightStrength > 0.01 && !isFootprint
          ? 1 - this.footprintHighlightStrength * 0.44
          : 1;
      const isHeroStar = isFeatured || isSelected || isHovered || isFootprint;
      const dimBackground = isExperimentFocus && !isHeroStar;

      vis.tubeMesh.visible = true;
      vis.tubeMat.uniforms.uHeadU.value = drawT;
      vis.tubeMat.uniforms.uTailLen.value =
        (isOpeningShowcase ? 0.22 : dimBackground ? 0.18 : 0.3) + burst * 0.14 + fpBoost * 0.26;
      vis.tubeMat.uniforms.uWakeFloor.value = isOpeningShowcase
        ? 0.05
        : isRiverReview
          ? 0.24
          : dimBackground
            ? 0.055
            : 0.14;
      vis.tubeMat.uniforms.uBgMute.value =
        dimBackground ? Math.max(0, 1.0 - burst * 0.85 - fpBoost) : 0.0;
      vis.tubeMat.uniforms.uBurst.value = burst;
      vis.tubeMat.uniforms.uBurstWave.value = vis.burstWave;
      vis.tubeMat.uniforms.uFootprintBoost.value = fpBoost;
      vis.tubeMat.uniforms.uTime.value = elapsed;

      vis.curve.getPoint(THREE.MathUtils.clamp(headT, 0, 1), vis.currentHeadPos);

      vis.orbMesh.position.copy(vis.currentHeadPos);
      vis.ringMesh.position.copy(vis.currentHeadPos);
      vis.haloSprite.position.copy(vis.currentHeadPos);
      vis.hitMesh.position.copy(vis.currentHeadPos);

      vis.orbMesh.visible = true;
      vis.haloSprite.visible = true;
      vis.hitMesh.visible = true;

      // Crisp jewel-like 3D pearl star sizing — surges sharply on audio beat bursts & footprint inspection!
      const baseRadius = 0.22 + sci.prominence * 0.16;
      const focusBoost = isFootprint
        ? 1.76
        : isSelected
          ? 1.68
          : isHovered
            ? 1.44
            : isFeatured
              ? 1.48
              : dimBackground
                ? 0.86
                : 1.0;
      const beatScale =
        1 + energy.bass * 0.09 + (isFeatured ? energy.beatHit * 0.14 : 0) + burst * 0.34 + fpBoost * 0.22;
      const orbScale = baseRadius * focusBoost * beatScale;

      vis.orbMesh.scale.setScalar(orbScale);
      vis.haloSprite.scale.setScalar(
        orbScale * ((isFeatured || isSelected || isFootprint ? 4.8 : dimBackground ? 3.0 : 3.8) + burst * 3.1 + fpBoost * 1.8),
      );

      const ageFadeIn = isOpeningShowcase ? 1.0 : THREE.MathUtils.clamp((simTime - sci.appearTime) / 0.9, 0, 1);
      vis.orbMat.opacity =
        ageFadeIn *
        (dimBackground ? Math.min(1, 0.78 + burst * 0.22) : 1.0) *
        (isFootprint ? 1.0 : Math.max(0.62, fpDimFactor)) *
        globalTrailAlpha;
      vis.orbMat.emissiveIntensity =
        ((isSelected || isHovered || isFootprint
          ? 1.38
          : isFeatured
            ? 1.15
            : dimBackground
              ? 0.45 + sci.prominence * 0.2
              : 0.72 + sci.prominence * 0.34) +
          burst * 1.45 +
          fpBoost * 0.95) *
        ageFadeIn;

      const showRing = (isFeatured || isSelected || isHovered || isFootprint || burst > 0.16) && ageFadeIn > 0.2;
      vis.ringMesh.visible = showRing;
      if (showRing) {
        vis.ringMesh.scale.setScalar(orbScale * (1.25 + burst * 0.85 + fpBoost * 0.45));
        vis.ringMesh.rotation.z = elapsed * (isFootprint ? 1.5 : 0.9) + i * 0.4;
        const baseRingOpacity = isFeatured || isSelected || isHovered || isFootprint ? 0.82 : 0.0;
        (vis.ringMesh.material as THREE.MeshBasicMaterial).opacity =
          Math.min(1, Math.max(baseRingOpacity, burst * 0.92, fpBoost * 0.95)) * ageFadeIn * globalTrailAlpha;
      }

      const haloMat = vis.haloSprite.material as THREE.SpriteMaterial;
      haloMat.opacity =
        Math.min(
          1,
          (isSelected || isHovered || isFootprint
            ? 0.74
            : isFeatured
              ? 0.62
              : dimBackground
                ? 0.16 + sci.prominence * 0.1
                : 0.36 + sci.prominence * 0.2) +
            burst * 0.42 +
            fpBoost * 0.28,
        ) *
        ageFadeIn *
        fpDimFactor *
        globalTrailAlpha;

      vis.tubeMat.uniforms.uOpacity.value =
        Math.min(
          1,
          (isSelected || isHovered || isFootprint
            ? 0.94
            : isFeatured
              ? 0.78
              : isOpeningShowcase
                ? 0.56
                : dimBackground
                  ? 0.12 + sci.prominence * 0.11
                  : 0.36 + sci.prominence * 0.32) +
            burst * 0.46 +
            fpBoost * 0.42,
        ) *
        ageFadeIn *
        fpDimFactor *
        globalTrailAlpha;
    }

    // Update shockwave rings
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.age += dt;
      if (sw.age >= sw.maxAge) {
        sw.active = false;
        sw.group.visible = false;
        continue;
      }
      const u = sw.age / sw.maxAge;
      const eased = 1 - Math.pow(1 - u, 2.6);
      sw.group.scale.setScalar(0.8 + eased * sw.maxScale);
      sw.group.rotation.z += dt * 0.45;
      sw.group.rotation.y += dt * 0.22;

      const fade = Math.pow(1 - u, 1.5);
      sw.materials.forEach((m, idx) => {
        m.opacity = fade * (idx === 0 ? 0.45 : 0.26);
      });
    }

    // Update stardust particles
    let dustDirty = false;
    for (let i = 0; i < this.dustCount; i++) {
      if (this.dustPositions[i * 3 + 1] < -5000) continue;
      dustDirty = true;
      this.dustPositions[i * 3] += this.dustVelocities[i * 3] * dt;
      this.dustPositions[i * 3 + 1] += this.dustVelocities[i * 3 + 1] * dt;
      this.dustPositions[i * 3 + 2] += this.dustVelocities[i * 3 + 2] * dt;
      const drag = Math.exp(-1.2 * dt);
      this.dustVelocities[i * 3] *= drag;
      this.dustVelocities[i * 3 + 1] *= drag;
      this.dustVelocities[i * 3 + 2] *= drag;
    }
    if (dustDirty) {
      (this.dustParticles.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }

    if (this.bloomPass) {
      const climaxBloom = isPostRiver ? energy.beatHit * 0.20 : energy.beatHit * 0.08;
      // Calibrated transient Bloom intensity spike driven by detected audio peak fluctuations (capped to prevent whiteout)
      const peakSpikeBoost = this.bloomSpike * (isPostRiver ? 0.28 : 0.24);
      this.bloomPass.strength = Math.min(0.82, 0.40 + energy.bass * 0.11 + climaxBloom + peakSpikeBoost);
    }

    // Update camera with live 360° orbit offset (never interrupts playback!)
    this.updateCamera(rawTime, dt, energy, state.hasStarted);

    // Update true 3D modeled optical physics apparatus anchored cleanly in 3D space!
    const show3DApparatus =
      state.showPhenomena &&
      activeCue.phenomenon !== 'river-review' &&
      (state.hasStarted || activeCue.phenomenon === 'opening-burst');
    this.phenomena3D.update(
      activeCue.phenomenon,
      Math.max(0, rawTime - activeCue.startTime),
      elapsed,
      energy,
      _phenomAnchor,
      show3DApparatus,
    );

    // Project all 50 star coordinates to crisp, always-front-facing zero-distortion DOM labels!
    this.updateProjectedLabels(
      featuredId,
      state.selectedScientistId,
      state.hasStarted && globalTrailAlpha > 0.15,
    );
  }

  private updateProjectedLabels(
    featuredId: string | null,
    selectedId: string | null,
    showLabels: boolean,
  ) {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    const candidates: { idx: number; priority: number }[] = [];

    for (let i = 0; i < this.visuals.length; i++) {
      const vis = this.visuals[i];
      const lbl = this.projectedLabels[i];

      if (!showLabels || !vis.orbMesh.visible) {
        lbl.visible = false;
        continue;
      }

      _projVec.copy(vis.currentHeadPos).project(this.camera);

      if (_projVec.z > 1 || _projVec.z < -1 || Math.abs(_projVec.x) > 1.04 || Math.abs(_projVec.y) > 1.04) {
        lbl.visible = false;
        continue;
      }

      const sx = ((_projVec.x + 1) * 0.5) * width;
      const sy = ((-_projVec.y + 1) * 0.5) * height;
      const dist = this.camera.position.distanceTo(vis.currentHeadPos);

      const isFeatured = featuredId === vis.data.id;
      const isSelected =
        selectedId === vis.data.id ||
        (this.footprintScientistId === vis.data.id && this.footprintHighlightStrength > 0.05);
      const isHovered = this.hoveredId === vis.data.id;

      const distFactor = THREE.MathUtils.clamp(44 / Math.max(18, dist), 0.68, 1.18);
      const prominenceScale = 0.84 + vis.data.prominence * 0.28;
      const scale = distFactor * prominenceScale * (isFeatured || isSelected || isHovered ? 1.14 : 1.0);

      let opacity = THREE.MathUtils.clamp((160 - dist) / 115, 0.22, 0.94);
      if (!isFeatured && !isSelected && !isHovered) {
        if (dist > 95 && vis.data.prominence < 0.86) opacity *= 0.45;
      } else {
        opacity = 1.0;
      }

      // Gently yield behind top-left editorial HUD so labels never clash with title card
      if (!isSelected && !isHovered && sx < 330 && sy < 255) {
        opacity *= 0.14;
      }

      lbl.x = sx;
      lbl.y = sy;
      lbl.visible = opacity > 0.1;
      lbl.opacity = opacity;
      lbl.scale = scale;
      lbl.zDepth = dist;
      lbl.isFeatured = isFeatured;
      lbl.isSelected = isSelected;
      lbl.isHovered = isHovered;

      if (lbl.visible) {
        const priority =
          (isSelected ? 1000 : 0) +
          (isHovered ? 800 : 0) +
          (isFeatured ? 500 : 0) +
          vis.data.prominence * 120 -
          dist * 0.4;
        candidates.push({ idx: i, priority });
      }
    }

    // Lightweight screen-space anti-overlap so scientist names never pile on top of each other
    candidates.sort((a, b) => b.priority - a.priority);
    const placed: { x: number; y: number }[] = [];
    for (let c = 0; c < candidates.length; c++) {
      const lbl = this.projectedLabels[candidates[c].idx];
      const forceShow = lbl.isSelected || lbl.isHovered || lbl.isFeatured;
      let collided = false;
      for (let p = 0; p < placed.length; p++) {
        if (Math.abs(lbl.x - placed[p].x) < 76 && Math.abs(lbl.y - placed[p].y) < 22) {
          collided = true;
          break;
        }
      }
      if (collided && !forceShow) {
        lbl.visible = false;
        lbl.opacity = 0;
      } else {
        placed.push({ x: lbl.x, y: lbl.y });
      }
    }

    this.callbacks.onLabelsFrame(this.projectedLabels);
  }

  private renderScene() {
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 60);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 60);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop() {
    this.clock.start();
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(this.clock.getDelta(), 0.1);
      this.updateFrame(dt);
      this.renderScene();

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    tick();
  }

  private onResize() {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    if (Math.abs(this.lastAppliedViewOffsetX) > 0.25) {
      this.camera.setViewOffset(width, height, this.lastAppliedViewOffsetX, 0, width, height);
    } else {
      this.camera.updateProjectionMatrix();
    }
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(width, height);
    }
  }

  private updateMouseNdc(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private onPointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    this.isDragging = true;
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
    this.lastPointerPos.x = e.clientX;
    this.lastPointerPos.y = e.clientY;
    this.renderer.domElement.style.cursor = 'grabbing';
  }

  private onPointerMove(e: PointerEvent) {
    if (this.isDragging) {
      const dx = e.clientX - this.lastPointerPos.x;
      const dy = e.clientY - this.lastPointerPos.y;
      this.lastPointerPos.x = e.clientX;
      this.lastPointerPos.y = e.clientY;

      // Smooth 360° horizontal orbit + vertical tilt WITHOUT affecting playback!
      this.footprintUserDragged = true;
      this.targetOrbitYaw -= dx * 0.0068;
      this.targetOrbitPitch = THREE.MathUtils.clamp(
        this.targetOrbitPitch + dy * 0.0056,
        -1.15,
        1.15,
      );
      return;
    }

    if (this.inLabMode) {
      this.hoveredId = null;
      const now = performance.now();
      if (now - this.lastRaycastMs < 40) return;
      this.lastRaycastMs = now;

      this.updateMouseNdc(e);
      this.labRaycaster.setFromCamera(_mouseNdc, this.camera);
      const labMeshes = this.opticsLab3D.getActiveHitMeshes();
      const labHits = this.labRaycaster.intersectObjects(labMeshes, false);

      if (labHits.length > 0) {
        const part = labHits[0].object.userData.labPart as LabInteractivePart | undefined;
        if (part) {
          this.hoveredLabPartId = part.partId;
          this.opticsLab3D.setHoveredPart(part.partId);
          this.renderer.domElement.style.cursor = 'pointer';
          this.callbacks.onHoverLabPart?.(part, e.clientX, e.clientY);
          return;
        }
      }

      if (this.hoveredLabPartId !== null) {
        this.hoveredLabPartId = null;
        this.opticsLab3D.setHoveredPart(null);
        this.callbacks.onHoverLabPart?.(null, e.clientX, e.clientY);
      }
      this.renderer.domElement.style.cursor = 'grab';
      return;
    }

    const now = performance.now();
    if (now - this.lastRaycastMs < 45) return;
    this.lastRaycastMs = now;

    this.updateMouseNdc(e);
    this.raycaster.setFromCamera(_mouseNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);

    if (hits.length > 0 && hits[0].object.visible) {
      const id = hits[0].object.userData.scientistId as string;
      this.hoveredId = id;
      this.renderer.domElement.style.cursor = 'pointer';
    } else {
      this.hoveredId = null;
      this.renderer.domElement.style.cursor = 'grab';
    }
  }

  private onPointerUp(e: PointerEvent) {
    if (!this.isDragging) return;
    this.isDragging = false;
    this.renderer.domElement.style.cursor = 'grab';

    if (this.inLabMode) {
      const dxLab = e.clientX - this.pointerDownPos.x;
      const dyLab = e.clientY - this.pointerDownPos.y;
      if (Math.hypot(dxLab, dyLab) > 6) return;

      this.updateMouseNdc(e);
      this.labRaycaster.setFromCamera(_mouseNdc, this.camera);
      const labMeshes = this.opticsLab3D.getActiveHitMeshes();
      const labHits = this.labRaycaster.intersectObjects(labMeshes, false);
      if (labHits.length > 0) {
        const part = labHits[0].object.userData.labPart as LabInteractivePart | undefined;
        if (part) {
          this.callbacks.onClickLabPart?.(part, e.clientX, e.clientY);
          return;
        }
      }
      this.callbacks.onClickLabEmpty?.();
      return;
    }

    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 6) return;

    this.updateMouseNdc(e);
    this.raycaster.setFromCamera(_mouseNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
    if (hits.length > 0 && hits[0].object.visible) {
      const id = hits[0].object.userData.scientistId as string;
      this.focusOnScientist(id);
      this.callbacks.onSelectScientist(id);
    }
  }

  private onWheel(e: WheelEvent) {
    e.preventDefault();
    const factor = Math.exp(e.deltaY * 0.0009);
    this.targetZoom = THREE.MathUtils.clamp(this.targetZoom * factor, 0.42, 2.35);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('pointermove', this.handlePointerMoveBound);
    window.removeEventListener('pointerup', this.handlePointerUpBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDownBound);
    this.renderer.domElement.removeEventListener('wheel', this.handleWheelBound);
    this.renderer.domElement.removeEventListener('dblclick', this.handleDblClickBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);

    this.phenomena3D.dispose();
    this.opticsLab3D.dispose();

    for (const vis of this.visuals) {
      vis.tubeGeo.dispose();
      vis.tubeMat.dispose();
      vis.orbMat.dispose();
      (vis.ringMesh.material as THREE.Material).dispose();
      (vis.haloSprite.material as THREE.Material).dispose();
    }
    this.visuals[0]?.orbMesh.geometry.dispose();
    this.visuals[0]?.ringMesh.geometry.dispose();
    this.hitMeshes[0]?.geometry.dispose();
    (this.hitMeshes[0]?.material as THREE.Material)?.dispose();

    this.backgroundStars.geometry.dispose();
    (this.backgroundStars.material as THREE.Material).dispose();
    this.opticalAxisMesh.geometry.dispose();
    (this.opticalAxisMesh.material as THREE.Material).dispose();
    this.dustParticles.geometry.dispose();
    (this.dustParticles.material as THREE.Material).dispose();

    for (const sw of this.shockwaves) {
      sw.rings.forEach((r) => r.geometry.dispose());
      sw.materials.forEach((m) => m.dispose());
    }

    this.starTex.dispose();
    this.haloTex.dispose();
    this.nebulaTexBlue.dispose();
    this.nebulaTexAmber.dispose();
    this.labBackdropTex.dispose();
    this.envTexture?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
