import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  BiomeTheme,
  Direction,
  getLevelBonusItems,
  LevelDef,
  Point,
  SignalColor,
  SimulationSnapshot,
  UnitState,
} from '../../core/types';
import {
  CharacterAppearance,
  DEFAULT_APPEARANCES,
  IDioramaRenderer,
} from '../types';
import { AnimalRigResult, buildAnimalCharacterRig } from './CharacterModels';
import { worldAssets, WorldModelKey } from './WorldAssets';

function hashLevelSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type CameraMode = 'angled' | 'straight';

interface BiomePalette {
  sky: number;
  fog: number;
  waterDeep: number;
  waterMid: number;
  waterCrest: number;
  paver: number;
  cliff: number;
  accent: number;
  foam: number;
  sunColor: number;
  hemiSky: number;
  hemiGround: number;
}

const BIOME_PALETTES: Record<BiomeTheme, BiomePalette> = {
  meadow: {
    sky: 0xc2f0ff,
    fog: 0xc2f0ff,
    waterDeep: 0x0c4f69,
    waterMid: 0x1b7e96,
    waterCrest: 0x4bb3c7,
    paver: 0xf4e3c1,
    cliff: 0xc99c6b,
    accent: 0x6bcb77,
    foam: 0xedf8fc,
    sunColor: 0xfff5d6,
    hemiSky: 0xebfbff,
    hemiGround: 0x8ad892,
  },
  lagoon: {
    sky: 0xc9f8f4,
    fog: 0xc9f8f4,
    waterDeep: 0x0b586e,
    waterMid: 0x1c8c9e,
    waterCrest: 0x50c2cf,
    paver: 0xf7ede2,
    cliff: 0xd4a48e,
    accent: 0x80ed99,
    foam: 0xeefcff,
    sunColor: 0xfff7e6,
    hemiSky: 0xeafffc,
    hemiGround: 0x97e6b2,
  },
  autumn: {
    sky: 0xd8f1ff,
    fog: 0xd8f1ff,
    waterDeep: 0x134a66,
    waterMid: 0x257491,
    waterCrest: 0x5aa6bf,
    paver: 0xf6d8ae,
    cliff: 0xc27b4f,
    accent: 0xff9f1c,
    foam: 0xedf6fc,
    sunColor: 0xffefd2,
    hemiSky: 0xfff4de,
    hemiGround: 0xe6a876,
  },
  crystal: {
    sky: 0xdfe8ff,
    fog: 0xdfe8ff,
    waterDeep: 0x174470,
    waterMid: 0x2b6b9e,
    waterCrest: 0x5e9fd1,
    paver: 0xeef2ff,
    cliff: 0x9ba5d9,
    accent: 0xc77dff,
    foam: 0xf0f6ff,
    sunColor: 0xf8f3ff,
    hemiSky: 0xf2f5ff,
    hemiGround: 0xb7c2ff,
  },
  oasis: {
    sky: 0xffeec9,
    fog: 0xffeec9,
    waterDeep: 0x0c5b75,
    waterMid: 0x1c92ad,
    waterCrest: 0x59c7d9,
    paver: 0xf8e5ba,
    cliff: 0xd68c54,
    accent: 0x4cc97a,
    foam: 0xf5fcff,
    sunColor: 0xfff2cc,
    hemiSky: 0xfff7e2,
    hemiGround: 0xe6b57e,
  },
  starlight: {
    sky: 0xcfdcff,
    fog: 0xcfdcff,
    waterDeep: 0x0e2a54,
    waterMid: 0x1e4d82,
    waterCrest: 0x4d8bc2,
    paver: 0xe9edfa,
    cliff: 0x5c6294,
    accent: 0x56cfe1,
    foam: 0xe8f3ff,
    sunColor: 0xeef4ff,
    hemiSky: 0xe6eeff,
    hemiGround: 0x8998d6,
  },
  pirate: {
    sky: 0xcdf2ff,
    fog: 0xcdf2ff,
    waterDeep: 0x0a4b66,
    waterMid: 0x167e9c,
    waterCrest: 0x4ec4d4,
    paver: 0xf4e1bc,
    cliff: 0xb88052,
    accent: 0x3eb469,
    foam: 0xf2fbff,
    sunColor: 0xfff3d4,
    hemiSky: 0xedfaff,
    hemiGround: 0xd9a875,
  },
};

const CHANNEL_COLORS: Record<1 | 2, number> = {
  1: 0x2ec4b6,
  2: 0x9b5de5,
};

const PORTAL_COLORS: Record<'A' | 'B', number> = {
  A: 0xf6b93b,
  B: 0xa855f7,
};

const CAMERA_PARAMS: Record<CameraMode, { yaw: number; pitch: number }> = {
  angled: { yaw: Math.PI / 6, pitch: (52 * Math.PI) / 180 },
  straight: { yaw: 0, pitch: (58 * Math.PI) / 180 },
};

const DEFAULT_HALF_H = 4.95;
const MIN_HALF_H = 2.8;
const MAX_HALF_H = 8.4;
const DOCK_FRAMING_OFFSET = 0.85;
const WALK_BOUNDS_PAD = 2.1;

interface CloudVisual {
  group: THREE.Group;
  baseAngle: number;
  radius: number;
  speed: number;
  baseY: number;
  phase: number;
}

interface FloatingFloraVisual {
  group: THREE.Group;
  baseY: number;
  phase: number;
}

interface GoalGlowVisual {
  seamMat: THREE.MeshStandardMaterial;
  sparkles: {
    sprite: THREE.Sprite;
    baseX: number;
    baseY: number;
    baseZ: number;
    speed: number;
    phase: number;
    maxScale: number;
  }[];
}

interface WallSlotAnchor {
  x: number;
  y: number;
  wx: number;
  wz: number;
  fallbackGroup: THREE.Group;
}

const SIGNAL_NEON_HEX: Record<SignalColor, number> = {
  amber: 0xffb703,
  coral: 0xff3b6b,
  sky: 0x22b8ff,
};

function nextSignalColor(color?: SignalColor): SignalColor {
  if (color === 'amber') return 'coral';
  if (color === 'coral') return 'sky';
  return 'amber';
}

interface SignalTileVisual {
  x: number;
  y: number;
  autoFlip: boolean;
  platePivot: THREE.Group;
  meshes: Record<SignalColor, THREE.Object3D>;
  currentSignal?: SignalColor;
  pendingSignal?: SignalColor;
  flipAge: number;
  ringMat?: THREE.ShaderMaterial;
  sparks?: { mesh: THREE.Mesh; offset: number; colorIndex: 0 | 1 }[];
  sparkMats?: [THREE.MeshBasicMaterial, THREE.MeshBasicMaterial];
  burstMotes?: { mesh: THREE.Mesh; vx: number; vy: number; vz: number }[];
  burstMat?: THREE.MeshBasicMaterial;
}

interface BonusGemVisual {
  group: THREE.Group;
  bridgeChannel: 1 | 2 | null;
  delayRemaining: number;
  scale: number;
  targetScale: number;
  phase: number;
}

interface SwitchTileVisual {
  x: number;
  y: number;
  padGroup: THREE.Group;
  padMat: THREE.MeshStandardMaterial;
  isPressed: boolean;
  currentY: number;
  targetY: number;
  delayRemaining: number;
}

interface BridgeTileVisual {
  channel: 1 | 2;
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  isOpen: boolean;
  currentY: number;
  targetY: number;
  currentOpacity: number;
  targetOpacity: number;
  delayRemaining: number;
}

interface CrumbleChunkVisual {
  mesh: THREE.Mesh;
  baseX: number;
  baseZ: number;
  vx: number;
  vz: number;
  rotSpeedX: number;
  rotSpeedZ: number;
}

interface CrumbleDropletVisual {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
}

interface CrumbleTileVisual {
  x: number;
  y: number;
  wx: number;
  wz: number;
  group: THREE.Group;
  supportMesh: THREE.Mesh;
  chunks: CrumbleChunkVisual[];
  splashRing: THREE.Mesh;
  splashRingMat: THREE.MeshBasicMaterial;
  droplets: CrumbleDropletVisual[];
  dropletMat: THREE.MeshBasicMaterial;
  crumbled: boolean;
  occupied: boolean;
  collapseAge: number;
}

interface BounceTileVisual {
  x: number;
  y: number;
  springGroup: THREE.Group;
  bouncePulse: number;
}

interface PortalTileVisual {
  orbitGroup: THREE.Object3D;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  vortexDisc: THREE.Mesh;
  phase: number;
}

interface UnitRig {
  root: THREE.Group;
  visual: THREE.Group;
  animal: AnimalRigResult;
  isTwin: boolean;
  currentX: number;
  currentZ: number;
  currentY: number;
  currentYaw: number;
  fromX: number;
  fromZ: number;
  fromBaseY: number;
  fromYaw: number;
  targetX: number;
  targetZ: number;
  targetYaw: number;
  pathPoints: { x: number; z: number }[] | null;
  leaped: boolean;
  teleported: boolean;
  bonkedWall: boolean;
  alive: boolean;
  reachedGoal: boolean;
}

interface PitTileVisual {
  x: number;
  y: number;
  socketRing: THREE.Mesh;
  socketRingMat: THREE.MeshBasicMaterial;
  filledCap: THREE.Group;
  filled: boolean;
  fillAnim: number; // 0 = open pit, 1 = fully settled filled stone
}

interface BlockVisual {
  group: THREE.Group;
  boulderMesh: THREE.Group;
  shadowMesh: THREE.Mesh;
  bandMat: THREE.MeshStandardMaterial;
  fromX: number;
  fromZ: number;
  fromY: number;
  targetX: number;
  targetZ: number;
  targetY: number;
  currentX: number;
  currentZ: number;
  currentY: number;
  rollX: number;
  rollZ: number;
  sunk: boolean;
  wasSunk: boolean;
}

function easeOutCubic(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function dirToYaw(dir: Direction): number {
  switch (dir) {
    case 0:
      return 0; // North (-Z)
    case 1:
      return -Math.PI / 2; // East (+X)
    case 2:
      return Math.PI; // South (+Z)
    case 3:
      return Math.PI / 2; // West (-X)
  }
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function dirOffset(dir: Direction): { dx: number; dz: number } {
  switch (dir) {
    case 0:
      return { dx: 0, dz: -1 };
    case 1:
      return { dx: 1, dz: 0 };
    case 2:
      return { dx: 0, dz: 1 };
    case 3:
      return { dx: -1, dz: 0 };
  }
}

export class DioramaRenderer implements IDioramaRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private waterMesh: THREE.Mesh;
  private waterMat: THREE.ShaderMaterial;
  private waterNormalTex: THREE.DataTexture;
  private waterSwirlTex: THREE.CanvasTexture | null = null;

  private worldGroup: THREE.Group;
  private foamGroup: THREE.Group;
  private foamMat: THREE.MeshStandardMaterial;

  // Shared biome-linked materials for level geometry (4 stone paver texture variants!)
  private paverMat: THREE.MeshStandardMaterial;
  private paverVariantMats: THREE.MeshStandardMaterial[] = [];
  private paverTextures: THREE.CanvasTexture[] = [];
  private cliffMat: THREE.MeshStandardMaterial;
  private accentMat: THREE.MeshStandardMaterial;

  private currentBiome: BiomeTheme = 'meadow';
  private cameraMode: CameraMode = 'angled';
  private currentYaw = CAMERA_PARAMS.angled.yaw;
  private currentPitch = CAMERA_PARAMS.angled.pitch;
  private currentOrthoHalfH = DEFAULT_HALF_H;
  private targetOrthoHalfH = DEFAULT_HALF_H;
  private currentVerticalOffsetRatio = 0;
  private targetVerticalOffsetRatio = 0;
  private readonly cameraDistance = 24;

  // Camera focus, walkable bounds & touch/mouse pan/zoom state
  private focusTarget: { x: number; z: number } = { x: 0, z: 0 };
  private currentFocus: { x: number; z: number } = { x: 0, z: 0 };
  private walkBounds: { minX: number; maxX: number; minZ: number; maxZ: number } = {
    minX: -3,
    maxX: 3,
    minZ: -3,
    maxZ: 3,
  };
  private isUserPanning = false;
  private introGlideTimer: number | null = null;
  private activePointers = new Map<number, { x: number; y: number }>();
  private lastPinchDist: number | null = null;

  private levelWidth = 5;
  private levelHeight = 5;
  private currentLevel: LevelDef | null = null;

  // Dynamic level elements
  private signalTiles: SignalTileVisual[] = [];
  private switchTiles: SwitchTileVisual[] = [];
  private bridgeTiles: BridgeTileVisual[] = [];
  private crumbleTiles: CrumbleTileVisual[] = [];
  private pitTiles: PitTileVisual[] = [];
  private bounceTiles: BounceTileVisual[] = [];
  private portalTiles: PortalTileVisual[] = [];
  private goalCrystals: THREE.Object3D[] = [];
  private goalPositions: Point[] = [];
  private bonusGems: BonusGemVisual[] = [];

  private playerRig: UnitRig | null = null;
  private twinRig: UnitRig | null = null;
  private playerAppearance: CharacterAppearance = { ...DEFAULT_APPEARANCES[0] };
  private blockVisuals: BlockVisual[] = [];

  // 3D GLTF World Scenery & Animated Environmental Props
  private levelLoadGen = 0;
  private worldModelsPopulated = false;
  private wallAnchors: WallSlotAnchor[] = [];
  private bridgeDeckHolders: { bridge: BridgeTileVisual; fallbackPlanks: THREE.Group }[] = [];
  private cloudVisuals: CloudVisual[] = [];
  private floatingFlora: FloatingFloraVisual[] = [];
  private goalGlowVisuals: GoalGlowVisual[] = [];
  private treasureGlowTex: THREE.CanvasTexture | null = null;
  private chestWoodTex: THREE.CanvasTexture | null = null;
  private runeTextures: Partial<Record<SignalColor, THREE.CanvasTexture>> = {};
  private runeEmissiveTextures: Partial<Record<SignalColor, THREE.CanvasTexture>> = {};
  private runeAuraTex: THREE.CanvasTexture | null = null;
  private crumbleStoneTex: THREE.CanvasTexture | null = null;

  // Animation state
  private transitionElapsed = 1;
  private transitionDuration = 0;
  private gameStatus: SimulationSnapshot['status'] = 'idle';
  private clockTime = 0;
  private lastFrameMs = 0;
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private disposed = false;

  // Track per-level disposables separately from persistent ones
  private levelGeometries: THREE.BufferGeometry[] = [];
  private levelMaterials: THREE.Material[] = [];

  constructor(private container: HTMLElement) {
    const isMobileGpu =
      (typeof window !== 'undefined' && window.innerWidth <= 768) ||
      (typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !isMobileGpu,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, isMobileGpu ? 1.5 : 2)
    );
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = isMobileGpu
      ? THREE.PCFShadowMap
      : THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    const palette = BIOME_PALETTES[this.currentBiome];
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(palette.sky);
    this.scene.fog = new THREE.Fog(palette.fog, 36, 96);

    this.camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 120);

    // Kick off non-blocking preload of all 3D world models immediately
    void worldAssets.preloadAll();

    // Lighting: bright hemisphere + warm shadow-casting sun
    this.hemiLight = new THREE.HemisphereLight(
      palette.hemiSky,
      palette.hemiGround,
      0.98
    );
    this.hemiLight.position.set(0, 15, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(palette.sunColor, 1.88);
    this.sunLight.position.set(7.5, 13.5, 8.5);
    this.sunLight.castShadow = true;
    const shadowRes = isMobileGpu ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 38;
    const shadowBound = 10;
    this.sunLight.shadow.camera.left = -shadowBound;
    this.sunLight.shadow.camera.right = shadowBound;
    this.sunLight.shadow.camera.top = shadowBound;
    this.sunLight.shadow.camera.bottom = -shadowBound;
    this.sunLight.shadow.bias = -0.0006;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Portal swirl texture + seamless 256x256 wave normal map + lit 4-layer ocean shader
    this.waterSwirlTex = this.createWaterSwirlTexture(true);
    this.waterNormalTex = this.createWaterNormalTexture();

    // Biome-linked materials
    this.waterMat = this.createOceanMaterial(palette, this.waterNormalTex);
    this.paverMat = new THREE.MeshStandardMaterial({
      color: palette.paver,
      roughness: 0.78,
      metalness: 0.02,
    });
    for (let v = 0; v < 4; v++) {
      const tex = this.createStoneTileTexture(v);
      if (tex) this.paverTextures.push(tex);
      this.paverVariantMats.push(
        new THREE.MeshStandardMaterial({
          color: palette.paver,
          map: tex ?? undefined,
          bumpMap: tex ?? undefined,
          bumpScale: 0.055,
          roughness: 0.78 + (v % 2) * 0.06,
          metalness: 0.02,
        })
      );
    }
    this.cliffMat = new THREE.MeshStandardMaterial({
      color: palette.cliff,
      roughness: 0.85,
      metalness: 0.02,
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: palette.accent,
      roughness: 0.65,
      metalness: 0.02,
    });
    this.foamMat = new THREE.MeshStandardMaterial({
      color: palette.foam,
      emissive: palette.foam,
      emissiveIntensity: 0.45,
      roughness: 0.3,
      transparent: true,
      opacity: 0.88,
    });

    // Single-quad flowing ocean surface (1 draw call, 2 triangles, mobile-optimized!)
    const waterGeo = new THREE.PlaneGeometry(84, 84, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    this.waterMesh = new THREE.Mesh(waterGeo, this.waterMat);
    this.waterMesh.position.y = -0.18;
    this.scene.add(this.waterMesh);

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.foamGroup = new THREE.Group();
    this.worldGroup.add(this.foamGroup);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        if (!this.disposed) this.resize();
      });
      this.resizeObserver.observe(this.container);
    }

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointercancel', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });

    this.resize();
    this.updateCameraTransform(true);

    this.lastFrameMs = performance.now();
    this.startLoop();
  }

  public setPlayerAppearance(appearance: CharacterAppearance): void {
    this.playerAppearance = { ...appearance };
    if (this.playerRig) {
      this.replaceRigAppearance(this.playerRig);
    }
    if (this.twinRig) {
      this.replaceRigAppearance(this.twinRig);
    }
  }

  public setCameraMode(mode: CameraMode): void {
    if (this.cameraMode === mode) return;
    this.cameraMode = mode;
  }

  private computeTwinFraming(
    px: number,
    pz: number,
    tx: number,
    tz: number,
  ): { x: number; z: number; halfH: number } {
    const mid = this.clampFocus((px + tx) * 0.5, (pz + tz) * 0.5);
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = Math.max(0.45, width / height);
    const span = Math.hypot(tx - px, tz - pz) * 0.5 + 2.15;
    const neededHalfH = Math.max(DEFAULT_HALF_H, span / Math.min(1, aspect));
    return {
      x: mid.x,
      z: mid.z,
      halfH: Math.min(MAX_HALF_H, neededHalfH),
    };
  }

  public recenterOnPlayer(): void {
    this.cancelIntroGlide();
    this.isUserPanning = false;
    if (this.playerRig && this.twinRig && this.twinRig.root.visible) {
      const twinFrame = this.computeTwinFraming(
        this.playerRig.currentX,
        this.playerRig.currentZ,
        this.twinRig.currentX,
        this.twinRig.currentZ,
      );
      this.focusTarget = { x: twinFrame.x, z: twinFrame.z };
      this.targetOrthoHalfH = twinFrame.halfH;
      return;
    }
    this.targetOrthoHalfH = DEFAULT_HALF_H;
    if (this.playerRig) {
      this.focusTarget = this.clampFocus(
        this.playerRig.currentX,
        this.playerRig.currentZ
      );
    }
  }

  public setVerticalOffsetRatio(ratio: number): void {
    const clamped = Math.max(-0.4, Math.min(0.45, ratio));
    this.targetVerticalOffsetRatio = clamped;
  }

  public getPlayerScreenPosition(): { x: number; y: number } | null {
    if (!this.playerRig) return null;
    const v = new THREE.Vector3(
      this.playerRig.currentX,
      this.playerRig.currentY + 1.08,
      this.playerRig.currentZ
    );
    this.camera.updateMatrixWorld();
    v.project(this.camera);
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w <= 0 || h <= 0) return null;
    return {
      x: (v.x * 0.5 + 0.5) * w,
      y: (-v.y * 0.5 + 0.5) * h,
    };
  }

  public getCameraMode(): CameraMode {
    return this.cameraMode;
  }

  public setBiome(biome: BiomeTheme): void {
    this.currentBiome = biome;
    const p = BIOME_PALETTES[biome];

    this.scene.background = new THREE.Color(p.sky);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.setHex(p.fog);
    }
    (this.waterMat.uniforms.uDeepColor.value as THREE.Color).setHex(p.waterDeep);
    (this.waterMat.uniforms.uMidColor.value as THREE.Color).setHex(p.waterMid);
    (this.waterMat.uniforms.uCrestColor.value as THREE.Color).setHex(p.waterCrest);
    (this.waterMat.uniforms.uSkyColor.value as THREE.Color).setHex(p.sky);
    (this.waterMat.uniforms.uSunColor.value as THREE.Color).setHex(p.sunColor);
    (this.waterMat.uniforms.uFoamColor.value as THREE.Color).setHex(p.foam);
    this.paverMat.color.setHex(p.paver);
    for (const pm of this.paverVariantMats) {
      pm.color.setHex(p.paver);
    }
    this.cliffMat.color.setHex(p.cliff);
    this.accentMat.color.setHex(p.accent);
    this.foamMat.color.setHex(p.foam);
    this.foamMat.emissive.setHex(p.foam);
    this.sunLight.color.setHex(p.sunColor);
    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
  }

  public resize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.applyCameraProjection(width / height, this.currentOrthoHalfH);
  }

  public loadLevel(level: LevelDef, initialSnapshot: SimulationSnapshot): void {
    this.clearLevel();
    this.currentLevel = level;
    this.levelWidth = level.width;
    this.levelHeight = level.height;
    this.setBiome(level.biome);

    // Adjust shadow frustum to cover both the playable island and nearby outcrop islets
    const shadowBound = Math.max(13.5, Math.max(level.width, level.height) * 0.78 + 5.2);
    this.sunLight.shadow.camera.left = -shadowBound;
    this.sunLight.shadow.camera.right = shadowBound;
    this.sunLight.shadow.camera.top = shadowBound;
    this.sunLight.shadow.camera.bottom = -shadowBound;
    this.sunLight.shadow.camera.updateProjectionMatrix();

    // Shared per-level geometries
    const paverGeo = this.trackGeo(new RoundedBoxGeometry(0.94, 0.24, 0.94, 2, 0.035));
    const cliffGeo = this.trackGeo(new THREE.BoxGeometry(1.0, 0.55, 1.0));
    const wallCurbGeo = this.trackGeo(new RoundedBoxGeometry(0.84, 0.26, 0.84, 2, 0.06));
    const wallMossGeo = this.trackGeo(new RoundedBoxGeometry(0.76, 0.12, 0.76, 2, 0.05));
    const wallCurbMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xa6a29a, roughness: 0.82 })
    );

    const slidePaverGeo = this.trackGeo(new RoundedBoxGeometry(0.94, 0.24, 0.94, 2, 0.04));
    const slideMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xa8e0ff,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.18,
        roughness: 0.14,
        metalness: 0.12,
      })
    );
    const slideChevronMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf0fbff,
        emissive: 0xe0f7ff,
        emissiveIntensity: 0.35,
        roughness: 0.2,
      })
    );

    const foamEdgeGeo = this.trackGeo(new RoundedBoxGeometry(0.98, 0.045, 0.14, 1, 0.02));
    const foamCornerGeo = this.trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.045, 8));

    this.goalPositions = [];
    let minWalkX = Infinity;
    let maxWalkX = -Infinity;
    let minWalkZ = Infinity;
    let maxWalkZ = -Infinity;

    for (let y = 0; y < level.height; y++) {
      for (let x = 0; x < level.width; x++) {
        const tile = level.grid[y][x];
        const wx = this.gridToWorldX(x);
        const wz = this.gridToWorldZ(y);

        if (tile.kind !== 'water' || Boolean(tile.bridgeChannel)) {
          if (wx < minWalkX) minWalkX = wx;
          if (wx > maxWalkX) maxWalkX = wx;
          if (wz < minWalkZ) minWalkZ = wz;
          if (wz > maxWalkZ) maxWalkZ = wz;
        }

        if (tile.kind === 'water') {
          continue;
        }

        let bridgeVisual: BridgeTileVisual | null = null;
        if (tile.bridgeChannel !== undefined) {
          bridgeVisual = this.buildBridgeTile(tile.bridgeChannel, wx, wz);
        } else if (tile.kind === 'crumble') {
          this.buildCrumbleTile(x, y, wx, wz, paverGeo);
        } else if (tile.kind === 'pit') {
          this.buildPitTile(x, y, wx, wz, cliffGeo);
        } else {
          // Solid cliff foundation slab
          const cliffMesh = new THREE.Mesh(cliffGeo, this.cliffMat);
          cliffMesh.position.set(wx, -0.415, wz);
          cliffMesh.receiveShadow = true;
          cliffMesh.castShadow = true;
          this.worldGroup.add(cliffMesh);

          // Top paver
          if (tile.kind === 'slide') {
            const slideMesh = new THREE.Mesh(slidePaverGeo, slideMat);
            slideMesh.position.set(wx, -0.12, wz);
            slideMesh.receiveShadow = true;
            slideMesh.castShadow = true;
            this.worldGroup.add(slideMesh);
            this.addSlideSheen(wx, wz, slideChevronMat);
          } else {
            const tileVariant = (x * 7 + y * 13 + (x ^ y) * 3) & 3;
            const mat = this.paverVariantMats[tileVariant] ?? this.paverMat;
            const paverMesh = new THREE.Mesh(paverGeo, mat);
            paverMesh.position.set(wx, -0.12, wz);
            paverMesh.rotation.y = ((x * 5 + y * 11) & 3) * (Math.PI / 2);
            paverMesh.receiveShadow = true;
            paverMesh.castShadow = true;
            this.worldGroup.add(paverMesh);
          }

          if (tile.kind === 'wall') {
            const fallbackWall = new THREE.Group();
            const curb = new THREE.Mesh(wallCurbGeo, wallCurbMat);
            curb.position.set(wx, 0.13, wz);
            curb.castShadow = true;
            curb.receiveShadow = true;
            fallbackWall.add(curb);

            const mossCap = new THREE.Mesh(wallMossGeo, this.accentMat);
            mossCap.position.set(wx, 0.3, wz);
            mossCap.castShadow = true;
            mossCap.receiveShadow = true;
            fallbackWall.add(mossCap);

            this.worldGroup.add(fallbackWall);
            this.wallAnchors.push({ x, y, wx, wz, fallbackGroup: fallbackWall });
          } else if (tile.kind === 'goal') {
            this.goalPositions.push({ x, y });
            this.buildGoalShrine(wx, wz);
          } else if (tile.kind === 'bounce') {
            this.buildBouncePad(x, y, wx, wz);
          }
        }

        // Shoreline foam around solid permanent tiles adjacent to water/bridge/crumble/edge
        if (tile.bridgeChannel === undefined && tile.kind !== 'crumble') {
          this.addShorelineFoam(level, x, y, wx, wz, foamEdgeGeo, foamCornerGeo);
        }

        // Overlays: signals, switches, portals
        if (tile.signal !== undefined || initialSnapshot.tileStates[y]?.[x]?.signal !== undefined) {
          this.buildSignalRune(x, y, wx, wz, Boolean(tile.autoFlipSignal), bridgeVisual?.group);
        }

        if (tile.switchChannel !== undefined) {
          this.buildSwitchButton(x, y, wx, wz, tile.switchChannel);
        }

        if (tile.portalId !== undefined) {
          this.buildPortalPad(wx, wz, tile.portalId);
        }
      }
    }

    if (!Number.isFinite(minWalkX)) {
      minWalkX = -level.width / 2;
      maxWalkX = level.width / 2;
      minWalkZ = -level.height / 2;
      maxWalkZ = level.height / 2;
    }
    this.walkBounds = {
      minX: minWalkX - WALK_BOUNDS_PAD,
      maxX: maxWalkX + WALK_BOUNDS_PAD,
      minZ: minWalkZ - WALK_BOUNDS_PAD,
      maxZ: maxWalkZ + WALK_BOUNDS_PAD,
    };

    // Optional bonus gem(s) — supports single or multi-gem levels!
    const bonusList = getLevelBonusItems(level);
    for (let bi = 0; bi < bonusList.length; bi++) {
      const pt = bonusList[bi];
      const bonusTile = level.grid[pt.y]?.[pt.x];
      this.buildBonusGem(pt, bonusTile?.bridgeChannel ?? null, bi * 1.15);
    }

    // Pushable stone blocks
    for (const pt of initialSnapshot.movableBlocks) {
      this.buildMovableBlock(pt);
    }

    // Player and optional twin Explorers
    this.playerRig = this.createUnitRig('player', initialSnapshot.player);
    this.worldGroup.add(this.playerRig.root);

    if (initialSnapshot.twin) {
      this.twinRig = this.createUnitRig('twin', initialSnapshot.twin);
      this.worldGroup.add(this.twinRig.root);
    }

    // Apply initial snapshot instantaneously first so rigs are positioned
    this.applySnapshot(initialSnapshot, 0);

    // Populate 3D GLTF world tiles, walls, cliff skirt, bridges, boulders & surrounding islets
    const loadGen = ++this.levelLoadGen;
    if (worldAssets.ready) {
      this.populateWorldModels(level, initialSnapshot);
    } else {
      void worldAssets.preloadAll().then(() => {
        if (!this.disposed && this.levelLoadGen === loadGen && this.currentLevel === level) {
          this.populateWorldModels(level, initialSnapshot);
        }
      });
    }

    // Consistent cozy zoom + smart intro focus (Goal Shrine peek on larger islands)
    const px = this.gridToWorldX(initialSnapshot.player.x);
    const pz = this.gridToWorldZ(initialSnapshot.player.y);
    const firstGoal = this.goalPositions[0];
    const gx = firstGoal ? this.gridToWorldX(firstGoal.x) : px;
    const gz = firstGoal ? this.gridToWorldZ(firstGoal.y) : pz;

    this.isUserPanning = false;
    this.cancelIntroGlide();

    if (initialSnapshot.twin) {
      const tx = this.gridToWorldX(initialSnapshot.twin.x);
      const tz = this.gridToWorldZ(initialSnapshot.twin.y);
      const twinFrame = this.computeTwinFraming(px, pz, tx, tz);
      this.targetOrthoHalfH = twinFrame.halfH;
      this.currentOrthoHalfH = twinFrame.halfH;
      this.currentFocus = { x: twinFrame.x, z: twinFrame.z };
      this.focusTarget = { x: twinFrame.x, z: twinFrame.z };
    } else {
      this.targetOrthoHalfH = DEFAULT_HALF_H;
      this.currentOrthoHalfH = DEFAULT_HALF_H;
      if (firstGoal && Math.hypot(px - gx, pz - gz) > 2.8) {
        this.currentFocus = { x: gx, z: gz };
        this.focusTarget = { x: gx, z: gz };
        this.introGlideTimer = window.setTimeout(() => {
          this.introGlideTimer = null;
          if (!this.disposed && !this.isUserPanning) {
            this.focusTarget = this.clampFocus(px, pz);
          }
        }, 650);
      } else {
        this.currentFocus = { x: px, z: pz };
        this.focusTarget = { x: px, z: pz };
      }
    }

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.applyCameraProjection(width / height, this.currentOrthoHalfH);
    this.updateCameraTransform(true);
  }

  public applySnapshot(snapshot: SimulationSnapshot, durationMs: number): void {
    this.gameStatus = snapshot.status;

    // 1. Update floor signals (with 180-deg coin-flip + sparkle burst when a shifting rune flips!)
    for (const sig of this.signalTiles) {
      const dynSignal =
        snapshot.tileStates[sig.y]?.[sig.x]?.signal ??
        this.currentLevel?.grid[sig.y]?.[sig.x]?.signal;

      if (sig.autoFlip && durationMs > 0 && sig.currentSignal && dynSignal && dynSignal !== sig.currentSignal) {
        sig.pendingSignal = dynSignal;
        sig.flipAge = 0.001;
        if (sig.burstMat) {
          sig.burstMat.color.setHex(SIGNAL_NEON_HEX[dynSignal]);
          sig.burstMat.opacity = 1.0;
        }
        if (sig.burstMotes) {
          for (const m of sig.burstMotes) {
            m.mesh.visible = true;
            m.mesh.position.set(0, 0.05, 0);
          }
        }
      } else {
        sig.currentSignal = dynSignal;
        sig.pendingSignal = undefined;
        sig.flipAge = 0;
        sig.platePivot.position.y = 0;
        sig.platePivot.rotation.x = 0;
        for (const color of ['amber', 'coral', 'sky'] as SignalColor[]) {
          sig.meshes[color].visible = dynSignal === color;
        }
        if (sig.burstMotes) {
          for (const m of sig.burstMotes) m.mesh.visible = false;
        }
        this.syncShiftingRingColors(sig, dynSignal);
      }
    }

    // 2. Update bridges (wait until after the pressure switch clicks down!)
    for (const bridge of this.bridgeTiles) {
      const open = snapshot.bridgeOpen[bridge.channel];
      const changed = open !== bridge.isOpen;
      bridge.isOpen = open;
      bridge.targetY = open ? -0.04 : -0.34;
      bridge.targetOpacity = open ? 1.0 : 0.45;
      if (durationMs <= 0) {
        bridge.delayRemaining = 0;
        bridge.currentY = bridge.targetY;
        bridge.currentOpacity = bridge.targetOpacity;
        bridge.group.position.y = bridge.currentY;
        for (const mat of bridge.materials) {
          mat.transparent = !open;
          mat.opacity = bridge.currentOpacity;
        }
      } else if (changed) {
        // Delay bridge rise/drop until after the hero lands and depresses the switch
        bridge.delayRemaining = Math.min(0.28, (durationMs / 1000) * 0.72) + 0.1;
      }
    }

    // 3. Update cracked/crumble tiles (tremble when stood on, shatter + splash when collapsing!)
    for (const crumble of this.crumbleTiles) {
      const crumbled = Boolean(snapshot.tileStates[crumble.y]?.[crumble.x]?.crumbled);
      const occupied =
        (snapshot.player.alive && snapshot.player.x === crumble.x && snapshot.player.y === crumble.y) ||
        (snapshot.twin !== undefined &&
          snapshot.twin.alive &&
          snapshot.twin.x === crumble.x &&
          snapshot.twin.y === crumble.y);
      const justCrumbled = crumbled && !crumble.crumbled;
      crumble.crumbled = crumbled;
      crumble.occupied = occupied;

      if (durationMs <= 0) {
        crumble.collapseAge = crumbled ? 1 : 0;
        crumble.group.position.set(crumble.wx, 0, crumble.wz);
        crumble.group.visible = !crumbled;
        crumble.supportMesh.visible = !crumbled;
        crumble.supportMesh.position.y = -0.36;
        crumble.splashRing.visible = false;
        for (const ch of crumble.chunks) {
          ch.mesh.position.set(ch.baseX, -0.12, ch.baseZ);
          ch.mesh.rotation.set(0, 0, 0);
          ch.mesh.visible = !crumbled;
        }
        for (const dr of crumble.droplets) {
          dr.mesh.visible = false;
        }
      } else if (justCrumbled) {
        crumble.collapseAge = 0.001;
        crumble.group.visible = true;
        crumble.splashRing.visible = true;
        for (const dr of crumble.droplets) {
          dr.mesh.position.set(0, -0.14, 0);
          dr.mesh.visible = true;
        }
      } else if (!crumbled) {
        crumble.collapseAge = 0;
        crumble.group.visible = true;
        crumble.supportMesh.visible = true;
        crumble.supportMesh.position.y = -0.36;
        crumble.splashRing.visible = false;
        for (const ch of crumble.chunks) {
          ch.mesh.position.set(ch.baseX, -0.12, ch.baseZ);
          ch.mesh.rotation.set(0, 0, 0);
          ch.mesh.visible = true;
        }
        for (const dr of crumble.droplets) {
          dr.mesh.visible = false;
        }
      }
    }

    // 4. Update bonus item(s) (each gem independently hides while its drawbridge is submerged & pops when collected!)
    for (let bi = 0; bi < this.bonusGems.length; bi++) {
      const gem = this.bonusGems[bi];
      const collected = snapshot.bonusCollectedMask
        ? Boolean(snapshot.bonusCollectedMask[bi])
        : snapshot.bonusCollected;
      const bridgeHidden =
        gem.bridgeChannel !== null && !snapshot.bridgeOpen[gem.bridgeChannel];
      const nextTarget = collected || bridgeHidden ? 0 : 1;
      const emergingWithBridge =
        gem.bridgeChannel !== null &&
        gem.targetScale === 0 &&
        nextTarget === 1 &&
        !collected;
      gem.targetScale = nextTarget;
      if (durationMs <= 0) {
        gem.delayRemaining = 0;
        gem.scale = gem.targetScale;
        gem.group.scale.setScalar(gem.scale);
        gem.group.visible = gem.scale > 0.01;
      } else if (emergingWithBridge) {
        gem.delayRemaining = Math.min(0.28, (durationMs / 1000) * 0.72);
      } else if (gem.targetScale > 0) {
        gem.delayRemaining = 0;
        gem.group.visible = true;
      }
    }

    // 4b. Pit tiles (open socket vs filled walkable boulder-cap)
    for (const pit of this.pitTiles) {
      const nextFilled = Boolean(snapshot.tileStates[pit.y]?.[pit.x]?.filled);
      pit.filled = nextFilled;
      if (durationMs <= 0) {
        pit.fillAnim = nextFilled ? 1 : 0;
        pit.socketRing.visible = !nextFilled;
        pit.filledCap.visible = nextFilled;
        pit.filledCap.scale.setScalar(nextFilled ? 1 : 0.001);
      }
    }

    // 5. Update pressure switches (visibly depress slightly AFTER hero/block lands on tile)
    for (const sw of this.switchTiles) {
      const pressedByPlayer =
        snapshot.player.alive && snapshot.player.x === sw.x && snapshot.player.y === sw.y;
      const pressedByTwin =
        snapshot.twin !== undefined &&
        snapshot.twin.alive &&
        snapshot.twin.x === sw.x &&
        snapshot.twin.y === sw.y;
      const pressedByBlock = snapshot.movableBlocks.some(
        (b) => !b.sunk && b.x === sw.x && b.y === sw.y
      );
      const nextPressed = pressedByPlayer || pressedByTwin || pressedByBlock;
      const changed = nextPressed !== sw.isPressed;
      sw.isPressed = nextPressed;
      sw.targetY = nextPressed ? 0.036 : 0.145;

      if (durationMs <= 0) {
        sw.delayRemaining = 0;
        sw.currentY = sw.targetY;
        sw.padGroup.position.y = sw.currentY;
        sw.padMat.emissiveIntensity = nextPressed ? 0.78 : 0.22;
      } else if (changed) {
        // Brief landing beat before gradual mechanical press-down
        sw.delayRemaining = nextPressed
          ? Math.min(0.11, (durationMs / 1000) * 0.34)
          : Math.min(0.08, (durationMs / 1000) * 0.25);
      }
    }

    // 6. Trigger bounce pad pulse if a unit leaped off it (two tiles behind target along facing dir)
    for (const bTile of this.bounceTiles) {
      const checkBounceFrom = (unit: UnitState | undefined) => {
        if (!unit?.leaped) return false;
        const { dx, dz } = dirOffset(unit.dir);
        return unit.x - dx * 2 === bTile.x && unit.y - dz * 2 === bTile.y;
      };
      if (checkBounceFrom(snapshot.player) || checkBounceFrom(snapshot.twin)) {
        bTile.bouncePulse = 1;
      }
    }

    // 7. Movable blocks (including smooth drop into filled pits)
    for (let i = 0; i < this.blockVisuals.length; i++) {
      const block = this.blockVisuals[i];
      const pt = snapshot.movableBlocks[i];
      if (!pt) continue;
      const nextSunk = Boolean(pt.sunk);
      block.fromX = block.currentX;
      block.fromZ = block.currentZ;
      block.fromY = block.currentY;
      block.wasSunk = block.sunk;
      block.sunk = nextSunk;
      block.targetX = this.gridToWorldX(pt.x);
      block.targetZ = this.gridToWorldZ(pt.y);
      block.targetY = nextSunk ? -0.25 : 0.31;
      if (durationMs <= 0) {
        block.currentX = block.targetX;
        block.currentZ = block.targetZ;
        block.currentY = block.targetY;
        block.group.position.set(block.currentX, block.currentY, block.currentZ);
        block.shadowMesh.visible = !nextSunk;
        block.bandMat.emissiveIntensity = nextSunk ? 0.16 : 0.45;
      }
    }

    // 8. Units
    if (this.playerRig) {
      this.prepareUnitTransition(this.playerRig, snapshot.player, durationMs);
    }
    if (this.twinRig) {
      if (snapshot.twin) {
        this.twinRig.root.visible = true;
        this.prepareUnitTransition(this.twinRig, snapshot.twin, durationMs);
      } else {
        this.twinRig.root.visible = false;
      }
    }

    if (this.playerRig && snapshot.tick > 0) {
      this.cancelIntroGlide();
      this.isUserPanning = false;
      if (this.twinRig && snapshot.twin) {
        const twinFrame = this.computeTwinFraming(
          this.playerRig.targetX,
          this.playerRig.targetZ,
          this.twinRig.targetX,
          this.twinRig.targetZ,
        );
        this.focusTarget = { x: twinFrame.x, z: twinFrame.z };
        this.targetOrthoHalfH = twinFrame.halfH;
      } else {
        this.focusTarget = this.clampFocus(
          this.playerRig.targetX,
          this.playerRig.targetZ
        );
      }
    }

    if (durationMs <= 0) {
      this.transitionDuration = 0;
      this.transitionElapsed = 1;
    } else {
      this.transitionDuration = durationMs / 1000;
      this.transitionElapsed = 0;
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointercancel', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);
    this.activePointers.clear();

    this.clearLevel();

    this.waterMesh.geometry.dispose();
    this.waterMat.dispose();
    this.waterNormalTex.dispose();
    this.waterSwirlTex?.dispose();
    this.paverMat.dispose();
    for (const pm of this.paverVariantMats) pm.dispose();
    for (const pt of this.paverTextures) pt.dispose();
    this.cliffMat.dispose();
    this.accentMat.dispose();
    this.foamMat.dispose();
    if (this.treasureGlowTex) {
      this.treasureGlowTex.dispose();
      this.treasureGlowTex = null;
    }
    for (const color of ['amber', 'coral', 'sky'] as SignalColor[]) {
      this.runeTextures[color]?.dispose();
      this.runeEmissiveTextures[color]?.dispose();
    }
    this.runeTextures = {};
    this.runeEmissiveTextures = {};
    if (this.runeAuraTex) {
      this.runeAuraTex.dispose();
      this.runeAuraTex = null;
    }
    if (this.crumbleStoneTex) {
      this.crumbleStoneTex.dispose();
      this.crumbleStoneTex = null;
    }

    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  // ---------------------------------------------------------------------------
  // Level Cleanup & Geometry Builders
  // ---------------------------------------------------------------------------

  private clearLevel(): void {
    this.cancelIntroGlide();

    while (this.worldGroup.children.length > 0) {
      const child = this.worldGroup.children[0];
      this.worldGroup.remove(child);
    }
    while (this.foamGroup.children.length > 0) {
      this.foamGroup.remove(this.foamGroup.children[0]);
    }
    this.worldGroup.add(this.foamGroup);

    this.playerRig?.animal.dispose();
    this.twinRig?.animal.dispose();

    for (const g of this.levelGeometries) g.dispose();
    for (const m of this.levelMaterials) m.dispose();
    this.levelGeometries = [];
    this.levelMaterials = [];

    this.signalTiles = [];
    this.switchTiles = [];
    this.bridgeTiles = [];
    this.crumbleTiles = [];
    this.pitTiles = [];
    this.bounceTiles = [];
    this.portalTiles = [];
    this.goalCrystals = [];
    this.goalPositions = [];
    this.bonusGems = [];
    this.playerRig = null;
    this.twinRig = null;
    this.blockVisuals = [];
    this.worldModelsPopulated = false;
    this.wallAnchors = [];
    this.bridgeDeckHolders = [];
    this.cloudVisuals = [];
    this.floatingFlora = [];
    this.goalGlowVisuals = [];
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.levelGeometries.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.levelMaterials.push(mat);
    return mat;
  }

  private gridToWorldX(x: number): number {
    return x - (this.levelWidth - 1) / 2;
  }

  private gridToWorldZ(y: number): number {
    return y - (this.levelHeight - 1) / 2;
  }

  private addShorelineFoam(
    level: LevelDef,
    x: number,
    y: number,
    wx: number,
    wz: number,
    edgeGeo: THREE.BufferGeometry,
    cornerGeo: THREE.BufferGeometry
  ): void {
    const isWaterLike = (nx: number, ny: number): boolean => {
      if (nx < 0 || ny < 0 || nx >= level.width || ny >= level.height) return true;
      const t = level.grid[ny][nx];
      return t.kind === 'water' || t.bridgeChannel !== undefined;
    };

    const nWater = isWaterLike(x, y - 1);
    const eWater = isWaterLike(x + 1, y);
    const sWater = isWaterLike(x, y + 1);
    const wWater = isWaterLike(x - 1, y);

    const foamY = -0.15;
    const offset = 0.52;

    if (nWater) {
      const m = new THREE.Mesh(edgeGeo, this.foamMat);
      m.position.set(wx, foamY, wz - offset);
      this.foamGroup.add(m);
    }
    if (sWater) {
      const m = new THREE.Mesh(edgeGeo, this.foamMat);
      m.position.set(wx, foamY, wz + offset);
      this.foamGroup.add(m);
    }
    if (eWater) {
      const m = new THREE.Mesh(edgeGeo, this.foamMat);
      m.rotation.y = Math.PI / 2;
      m.position.set(wx + offset, foamY, wz);
      this.foamGroup.add(m);
    }
    if (wWater) {
      const m = new THREE.Mesh(edgeGeo, this.foamMat);
      m.rotation.y = Math.PI / 2;
      m.position.set(wx - offset, foamY, wz);
      this.foamGroup.add(m);
    }

    const addCorner = (cx: number, cz: number) => {
      const c = new THREE.Mesh(cornerGeo, this.foamMat);
      c.position.set(wx + cx, foamY, wz + cz);
      this.foamGroup.add(c);
    };
    if (nWater && eWater) addCorner(offset, -offset);
    if (nWater && wWater) addCorner(-offset, -offset);
    if (sWater && eWater) addCorner(offset, offset);
    if (sWater && wWater) addCorner(-offset, offset);
  }

  private addSlideSheen(wx: number, wz: number, mat: THREE.Material): void {
    const barGeo = this.trackGeo(new THREE.BoxGeometry(0.46, 0.014, 0.07));
    const bar1 = new THREE.Mesh(barGeo, mat);
    bar1.position.set(wx - 0.08, 0.008, wz - 0.14);
    bar1.rotation.y = Math.PI / 4;
    this.worldGroup.add(bar1);

    const bar2 = new THREE.Mesh(barGeo, mat);
    bar2.position.set(wx + 0.1, 0.008, wz + 0.1);
    bar2.rotation.y = Math.PI / 4;
    this.worldGroup.add(bar2);
  }

  private buildGoalShrine(wx: number, wz: number): void {
    // Distinct royal carpet / trimmed plinth on the goal tile
    const trimGeo = this.trackGeo(new RoundedBoxGeometry(0.84, 0.042, 0.84, 2, 0.04));
    const trimMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe8b84b,
        emissive: 0x996300,
        emissiveIntensity: 0.16,
        roughness: 0.32,
        metalness: 0.48,
      })
    );
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.position.set(wx, 0.015, wz);
    trim.receiveShadow = true;
    this.worldGroup.add(trim);

    const rugGeo = this.trackGeo(new RoundedBoxGeometry(0.72, 0.05, 0.72, 2, 0.03));
    const rugMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xb8293d, roughness: 0.68, metalness: 0.04 })
    );
    const rug = new THREE.Mesh(rugGeo, rugMat);
    rug.position.set(wx, 0.02, wz);
    rug.receiveShadow = true;
    this.worldGroup.add(rug);

    // Subtle inlaid gold carpet border
    const rugBorderGeo = this.trackGeo(new THREE.RingGeometry(0.37, 0.41, 4));
    rugBorderGeo.rotateX(-Math.PI / 2);
    rugBorderGeo.rotateY(Math.PI / 4);
    const rugBorderMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffd45c,
        emissive: 0xc27d00,
        emissiveIntensity: 0.2,
        roughness: 0.3,
        metalness: 0.55,
      })
    );
    const rugBorder = new THREE.Mesh(rugBorderGeo, rugBorderMat);
    rugBorder.position.set(wx, 0.047, wz);
    this.worldGroup.add(rugBorder);

    // Rich procedural mahogany wood-plank texture (cached once)
    if (!this.chestWoodTex && typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d');
      if (ctx) {
        const grad = ctx.createLinearGradient(0, 0, 0, 128);
        grad.addColorStop(0, '#a85a2a');
        grad.addColorStop(0.5, '#8e451e');
        grad.addColorStop(1, '#733514');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 128, 128);
        // Subtle horizontal wood grain fibers
        for (let y = 0; y < 128; y += 3) {
          ctx.fillStyle = y % 6 === 0 ? 'rgba(255, 210, 150, 0.08)' : 'rgba(42, 16, 4, 0.12)';
          ctx.fillRect(0, y, 128, 1.5);
        }
        // Crisp carved plank seams
        for (const py of [32, 64, 96]) {
          ctx.fillStyle = 'rgba(34, 12, 3, 0.55)';
          ctx.fillRect(0, py - 1, 128, 2.5);
          ctx.fillStyle = 'rgba(255, 200, 130, 0.18)';
          ctx.fillRect(0, py + 1.5, 128, 1.2);
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.chestWoodTex = tex;
    }

    // Ornate 3D Treasure Chest goal (slightly ajar with warm golden treasure glowing inside!)
    const chestGroup = new THREE.Group();
    chestGroup.position.set(wx, 0.048, wz);

    const woodMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.chestWoodTex ?? undefined,
        color: 0xffffff,
        roughness: 0.44,
        metalness: 0.06,
      })
    );
    const darkWoodMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.chestWoodTex ?? undefined,
        color: 0x9b6b52,
        roughness: 0.52,
        metalness: 0.06,
      })
    );
    const goldMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffd24c,
        emissive: 0xe69500,
        emissiveIntensity: 0.28,
        roughness: 0.22,
        metalness: 0.68,
      })
    );
    const glowSeamMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff7bf,
        emissive: 0xffc42e,
        emissiveIntensity: 1.25,
        roughness: 0.15,
      })
    );
    const jewelMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x56f5ff,
        emissive: 0x00c8ff,
        emissiveIntensity: 0.9,
        roughness: 0.12,
        metalness: 0.2,
      })
    );
    const rubyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff4d7d,
        emissive: 0xe61c5d,
        emissiveIntensity: 0.75,
        roughness: 0.15,
        metalness: 0.15,
      })
    );

    // Lower chest body with golden base plinth trim
    const baseRimGeo = this.trackGeo(new RoundedBoxGeometry(0.54, 0.045, 0.4, 2, 0.016));
    const baseRim = new THREE.Mesh(baseRimGeo, goldMat);
    baseRim.position.y = 0.022;
    baseRim.castShadow = true;
    chestGroup.add(baseRim);

    const baseGeo = this.trackGeo(new RoundedBoxGeometry(0.5, 0.2, 0.36, 2, 0.026));
    const baseMesh = new THREE.Mesh(baseGeo, woodMat);
    baseMesh.position.y = 0.125;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    chestGroup.add(baseMesh);

    // Four vertical golden corner brackets on the chest base
    const cornerGeo = this.trackGeo(new RoundedBoxGeometry(0.052, 0.22, 0.052, 1, 0.012));
    for (const cx of [-0.235, 0.235]) {
      for (const cz of [-0.165, 0.165]) {
        const corner = new THREE.Mesh(cornerGeo, goldMat);
        corner.position.set(cx, 0.12, cz);
        chestGroup.add(corner);
      }
    }

    // Golden side ring handles
    const handleGeo = this.trackGeo(new THREE.TorusGeometry(0.048, 0.012, 6, 14));
    handleGeo.rotateY(Math.PI / 2);
    for (const side of [-1, 1]) {
      const handle = new THREE.Mesh(handleGeo, goldMat);
      handle.position.set(side * 0.265, 0.135, 0);
      chestGroup.add(handle);
    }

    // Glowing golden treasure hoard & coins peeking from inside the slightly ajar lid!
    const hoardGeo = this.trackGeo(new RoundedBoxGeometry(0.45, 0.055, 0.31, 2, 0.02));
    const hoardMesh = new THREE.Mesh(hoardGeo, glowSeamMat);
    hoardMesh.position.y = 0.225;
    chestGroup.add(hoardMesh);

    const coinGeo = this.trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.016, 10));
    const coinOffsets: [number, number, number][] = [
      [-0.12, 0.252, 0.09],
      [-0.04, 0.258, 0.11],
      [0.06, 0.254, 0.1],
      [0.14, 0.25, 0.07],
    ];
    for (const [cx, cy, cz] of coinOffsets) {
      const coin = new THREE.Mesh(coinGeo, goldMat);
      coin.position.set(cx, cy, cz);
      coin.rotation.set(0.25, cx * 5, 0.18);
      chestGroup.add(coin);
    }
    const peekGemGeo = this.trackGeo(new THREE.OctahedronGeometry(0.036, 0));
    const peekGem = new THREE.Mesh(peekGemGeo, rubyMat);
    peekGem.position.set(0.02, 0.262, 0.115);
    chestGroup.add(peekGem);

    // Hinged domed lid (cracked slightly open at -0.14 rad so the golden treasure shines out!)
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.23, -0.175);
    lidPivot.rotation.x = -0.14;
    chestGroup.add(lidPivot);

    const lidRimGeo = this.trackGeo(new RoundedBoxGeometry(0.54, 0.055, 0.39, 2, 0.018));
    const lidRim = new THREE.Mesh(lidRimGeo, darkWoodMat);
    lidRim.position.set(0, 0.026, 0.175);
    lidRim.castShadow = true;
    lidPivot.add(lidRim);

    // Domed wooden vault (smooth 16-segment arch)
    const lidVaultGeo = this.trackGeo(
      new THREE.CylinderGeometry(0.185, 0.185, 0.505, 16, 1, false, 0, Math.PI)
    );
    lidVaultGeo.rotateZ(Math.PI / 2);
    lidVaultGeo.rotateX(-Math.PI / 2);
    const lidVault = new THREE.Mesh(lidVaultGeo, woodMat);
    lidVault.position.set(0, 0.048, 0.175);
    lidVault.scale.set(1, 0.78, 1);
    lidVault.castShadow = true;
    lidPivot.add(lidVault);

    // Curved arched gold bands hugging the domed lid + brass stud rivets
    const archBandGeo = this.trackGeo(new THREE.TorusGeometry(0.192, 0.022, 8, 18, Math.PI));
    archBandGeo.rotateY(Math.PI / 2);
    const rivetGeo = this.trackGeo(new THREE.SphereGeometry(0.015, 6, 6));
    for (const sx of [-0.23, -0.095, 0.095, 0.23]) {
      const band = new THREE.Mesh(archBandGeo, goldMat);
      band.position.set(sx, 0.048, 0.175);
      band.scale.set(1, 0.78, 1);
      band.castShadow = true;
      lidPivot.add(band);

      for (const ang of [0.35, Math.PI / 2, Math.PI - 0.35]) {
        const rivet = new THREE.Mesh(rivetGeo, goldMat);
        rivet.position.set(
          sx,
          0.048 + Math.sin(ang) * 0.198 * 0.78,
          0.175 + Math.cos(ang) * 0.198
        );
        lidPivot.add(rivet);
      }
    }

    // Ornate jeweled front lock crest (mounted on base front)
    const lockPlateGeo = this.trackGeo(new RoundedBoxGeometry(0.13, 0.125, 0.048, 2, 0.018));
    const lockFront = new THREE.Mesh(lockPlateGeo, goldMat);
    lockFront.position.set(0, 0.205, 0.192);
    chestGroup.add(lockFront);

    const claspGemGeo = this.trackGeo(new THREE.OctahedronGeometry(0.036, 0));
    const claspGem = new THREE.Mesh(claspGemGeo, jewelMat);
    claspGem.position.set(0, 0.208, 0.218);
    claspGem.scale.set(1, 1.18, 0.55);
    chestGroup.add(claspGem);

    const lockBack = new THREE.Mesh(lockPlateGeo, goldMat);
    lockBack.position.set(0, 0.205, -0.192);
    chestGroup.add(lockBack);

    // Slight jaunty angle so 3/4 view shows both front jeweled lock & side handle clearly
    chestGroup.rotation.y = -0.24;

    // Chest-hugging Sparkly Aura (crisp 4-point star sparkles twinkling around the chest—zero round bubble!)
    if (!this.treasureGlowTex && typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d');
      if (ctx) {
        // Soft warm-white core + sharp 4-point star sparkle rays
        const core = ctx.createRadialGradient(32, 32, 0, 32, 32, 20);
        core.addColorStop(0, 'rgba(255, 255, 255, 1)');
        core.addColorStop(0.35, 'rgba(255, 252, 232, 0.72)');
        core.addColorStop(1, 'rgba(255, 252, 232, 0)');
        ctx.fillStyle = core;
        ctx.fillRect(0, 0, 64, 64);

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(32, 2);
        ctx.quadraticCurveTo(34, 30, 62, 32);
        ctx.quadraticCurveTo(34, 34, 32, 62);
        ctx.quadraticCurveTo(30, 34, 2, 32);
        ctx.quadraticCurveTo(30, 30, 32, 2);
        ctx.closePath();
        ctx.fill();
      }
      this.treasureGlowTex = new THREE.CanvasTexture(c);
    }

    const sparkleCoords: [number, number, number, number][] = [
      [-0.29, 0.25, 0.16, 0.24],
      [0.29, 0.28, 0.14, 0.22],
      [-0.24, 0.39, -0.14, 0.2],
      [0.26, 0.36, -0.15, 0.23],
      [0.0, 0.44, 0.12, 0.26],
      [-0.14, 0.46, 0.0, 0.18],
      [0.16, 0.45, 0.04, 0.19],
      [0.02, 0.3, -0.22, 0.21],
    ];
    const sparkles: GoalGlowVisual['sparkles'] = [];
    for (let s = 0; s < sparkleCoords.length; s++) {
      const [sx, sy, sz, maxScale] = sparkleCoords[s];
      const spMat = this.trackMat(
        new THREE.SpriteMaterial({
          map: this.treasureGlowTex ?? undefined,
          color: s % 3 === 0 ? 0xfff8d6 : 0xffffff,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const sprite = new THREE.Sprite(spMat);
      sprite.position.set(sx, sy, sz);
      chestGroup.add(sprite);
      sparkles.push({
        sprite,
        baseX: sx,
        baseY: sy,
        baseZ: sz,
        speed: 2.3 + (s % 4) * 0.55,
        phase: s * 0.95,
        maxScale,
      });
    }
    this.goalGlowVisuals.push({ seamMat: glowSeamMat, sparkles });

    this.worldGroup.add(chestGroup);
    this.goalCrystals.push(chestGroup);
  }

  private syncShiftingRingColors(sig: SignalTileVisual, current?: SignalColor): void {
    if (!sig.autoFlip || !current) return;
    const next = nextSignalColor(current);
    const hexA = SIGNAL_NEON_HEX[current];
    const hexB = SIGNAL_NEON_HEX[next];
    if (sig.ringMat) {
      (sig.ringMat.uniforms.uColorA.value as THREE.Color).setHex(hexA);
      (sig.ringMat.uniforms.uColorB.value as THREE.Color).setHex(hexB);
    }
    if (sig.sparkMats) {
      sig.sparkMats[0].color.setHex(hexA);
      sig.sparkMats[1].color.setHex(hexB);
    }
  }

  private createShiftingRingMaterial(): THREE.ShaderMaterial {
    return this.trackMat(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uPhase: { value: 0 },
          uColorA: { value: new THREE.Color(SIGNAL_NEON_HEX.amber) },
          uColorB: { value: new THREE.Color(SIGNAL_NEON_HEX.coral) },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          precision highp float;
          varying vec2 vUv;
          uniform float uPhase;
          uniform vec3 uColorA;
          uniform vec3 uColorB;

          void main() {
            vec2 p = vUv * 2.0 - 1.0;
            // Rounded square SDF tracing the outer border of the rune plate
            vec2 b = vec2(0.80, 0.80);
            float r = 0.11;
            vec2 q = abs(p) - b + vec2(r);
            float sdf = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;

            float d = abs(sdf);
            float core = smoothstep(0.068, 0.016, d);
            float halo = exp(-d * 14.0) * 0.72;
            float ringMask = clamp(core + halo, 0.0, 1.0);
            if (ringMask < 0.015) discard;

            // Dual-color circulating energy streams chasing each other around the tile
            float ang = atan(p.y, p.x);
            float tA = fract((ang - uPhase) / 6.2831853);
            float tB = fract((ang - uPhase + 3.14159265) / 6.2831853);

            // Smooth blend between current color (A) and next color (B) halves
            float wave = sin(ang - uPhase);
            float blendB = smoothstep(-0.22, 0.22, wave);
            vec3 baseCol = mix(uColorA, uColorB, blendB);

            // White-hot leading energy heads orbiting on opposite sides
            float headA = pow(smoothstep(0.62, 0.985, tA), 3.0) * (1.0 - smoothstep(0.985, 1.0, tA));
            float headB = pow(smoothstep(0.62, 0.985, tB), 3.0) * (1.0 - smoothstep(0.985, 1.0, tB));
            float hot = clamp(headA + headB, 0.0, 1.0);

            vec3 col = mix(baseCol, vec3(1.0, 1.0, 1.0), hot * 0.78 * core);
            col += baseCol * (0.35 + hot * 0.55) * core;

            float alpha = clamp(core * (0.94 + hot * 0.06) + halo * (0.58 + hot * 0.35), 0.0, 1.0);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      })
    );
  }

  private buildSignalRune(
    x: number,
    y: number,
    wx: number,
    wz: number,
    autoFlip: boolean,
    parentBridgeGroup?: THREE.Group
  ): void {
    const holder = new THREE.Group();
    if (parentBridgeGroup) {
      // Ride directly on top of the drawbridge so sunken rune tiles stay hidden underwater
      // and emerge smoothly out of the sea together with the bridge!
      holder.position.set(0, 0.048, 0);
    } else {
      holder.position.set(wx, 0.012, wz);
    }

    const platePivot = new THREE.Group();
    holder.add(platePivot);

    // Option A: Dual-color orbiting neon energy ring + orbiting corner sparks + flip burst motes
    let ringMat: THREE.ShaderMaterial | undefined;
    let sparks: { mesh: THREE.Mesh; offset: number; colorIndex: 0 | 1 }[] | undefined;
    let sparkMats: [THREE.MeshBasicMaterial, THREE.MeshBasicMaterial] | undefined;
    let burstMotes: { mesh: THREE.Mesh; vx: number; vy: number; vz: number }[] | undefined;
    let burstMat: THREE.MeshBasicMaterial | undefined;

    if (autoFlip) {
      const ringGeo = this.trackGeo(new THREE.PlaneGeometry(0.94, 0.94));
      ringGeo.rotateX(-Math.PI / 2);
      ringMat = this.createShiftingRingMaterial();
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.y = 0.022;
      ringMesh.renderOrder = 4;
      holder.add(ringMesh);

      const sparkGeo = this.trackGeo(new THREE.OctahedronGeometry(0.032, 0));
      const matA = this.trackMat(
        new THREE.MeshBasicMaterial({ color: SIGNAL_NEON_HEX.amber, transparent: true, opacity: 0.95 })
      );
      const matB = this.trackMat(
        new THREE.MeshBasicMaterial({ color: SIGNAL_NEON_HEX.coral, transparent: true, opacity: 0.95 })
      );
      sparkMats = [matA, matB];
      sparks = [0, 1, 2, 3].map((idx) => {
        const colorIndex = (idx % 2) as 0 | 1;
        const mesh = new THREE.Mesh(sparkGeo, colorIndex === 0 ? matA : matB);
        mesh.position.y = 0.055;
        holder.add(mesh);
        return { mesh, offset: (idx * Math.PI) / 2, colorIndex };
      });

      const burstGeo = this.trackGeo(new THREE.OctahedronGeometry(0.036, 0));
      burstMat = this.trackMat(
        new THREE.MeshBasicMaterial({ color: SIGNAL_NEON_HEX.coral, transparent: true, opacity: 0 })
      );
      burstMotes = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        const m = new THREE.Mesh(burstGeo, burstMat);
        m.visible = false;
        holder.add(m);
        burstMotes.push({
          mesh: m,
          vx: Math.cos(a) * 1.15,
          vy: 1.45 + (i % 2) * 0.35,
          vz: Math.sin(a) * 1.15,
        });
      }
    }

    const plateGeo = this.trackGeo(new THREE.PlaneGeometry(0.73, 0.73));
    plateGeo.rotateX(-Math.PI / 2);
    const auraGeo = this.trackGeo(new THREE.PlaneGeometry(1.06, 1.06));
    auraGeo.rotateX(-Math.PI / 2);
    const auraTex = this.getOrCreateRuneAuraTexture();
    const runeAuraColors: Record<SignalColor, number> = {
      amber: 0xffb703,
      coral: 0xff5d78,
      sky: 0x22a7f0,
    };

    const makeNorseRunePlate = (color: SignalColor): THREE.Group => {
      const grp = new THREE.Group();
      const { map, emissiveMap } = this.getOrCreateRuneTextures(color);
      const mat = this.trackMat(
        new THREE.MeshStandardMaterial({
          map: map ?? undefined,
          emissive: 0xffffff,
          emissiveMap: emissiveMap ?? undefined,
          emissiveIntensity: 0.78,
          roughness: 0.42,
          metalness: 0.04,
          side: THREE.DoubleSide,
        })
      );
      const mesh = new THREE.Mesh(plateGeo, mat);
      mesh.position.y = 0.0125;
      mesh.receiveShadow = true;
      grp.add(mesh);

      // Soft matching outer glow radiating around the rune tile to visually link with rune-bound slots
      if (auraTex) {
        const auraMat = this.trackMat(
          new THREE.MeshBasicMaterial({
            map: auraTex,
            color: runeAuraColors[color],
            transparent: true,
            opacity: autoFlip ? 0.3 : 0.48,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        const auraMesh = new THREE.Mesh(auraGeo, auraMat);
        auraMesh.position.y = 0.016;
        grp.add(auraMesh);
      }

      return grp;
    };

    const amberGroup = makeNorseRunePlate('amber');
    const coralGroup = makeNorseRunePlate('coral');
    const skyGroup = makeNorseRunePlate('sky');
    platePivot.add(amberGroup);
    platePivot.add(coralGroup);
    platePivot.add(skyGroup);

    if (parentBridgeGroup) {
      parentBridgeGroup.add(holder);
    } else {
      this.worldGroup.add(holder);
    }
    this.signalTiles.push({
      x,
      y,
      autoFlip,
      platePivot,
      meshes: {
        amber: amberGroup,
        coral: coralGroup,
        sky: skyGroup,
      },
      flipAge: 0,
      ringMat,
      sparks,
      sparkMats,
      burstMotes,
      burstMat,
    });
  }

  private getOrCreateRuneTextures(color: SignalColor): {
    map: THREE.CanvasTexture | null;
    emissiveMap: THREE.CanvasTexture | null;
  } {
    if (this.runeTextures[color] && this.runeEmissiveTextures[color]) {
      return {
        map: this.runeTextures[color] ?? null,
        emissiveMap: this.runeEmissiveTextures[color] ?? null,
      };
    }
    if (typeof document === 'undefined') {
      return { map: null, emissiveMap: null };
    }

    const styles: Record<
      SignalColor,
      {
        bgTop: string;
        bgBottom: string;
        border: string;
        glow: string;
        stroke: string;
        emissiveGlow: string;
      }
    > = {
      amber: {
        bgTop: '#ffb703',
        bgBottom: '#d97b04',
        border: '#ffe082',
        glow: '#fff0a6',
        stroke: '#fff9e6',
        emissiveGlow: '#ffcf4d',
      },
      coral: {
        bgTop: '#ff5d78',
        bgBottom: '#cc2948',
        border: '#ff9eb0',
        glow: '#ffb3c1',
        stroke: '#fff0f3',
        emissiveGlow: '#ff708c',
      },
      sky: {
        bgTop: '#22a7f0',
        bgBottom: '#1264b5',
        border: '#8ce4ff',
        glow: '#a3ebff',
        stroke: '#eefaff',
        emissiveGlow: '#4cc9f0',
      },
    };
    const st = styles[color];

    const drawNorseRunePath = (ctx: CanvasRenderingContext2D) => {
      ctx.beginPath();
      if (color === 'amber') {
        // Norse Sowilo: angular stepped sun-lightning rune
        ctx.moveTo(154, 46);
        ctx.lineTo(94, 124);
        ctx.lineTo(162, 124);
        ctx.lineTo(102, 210);
      } else if (color === 'coral') {
        // Norse Othala: diamond crest with crossed twin legs
        ctx.moveTo(86, 210);
        ctx.lineTo(176, 112);
        ctx.lineTo(128, 48);
        ctx.lineTo(80, 112);
        ctx.lineTo(170, 210);
      } else {
        // Norse Algiz: three-pronged upright sky trident
        ctx.moveTo(128, 46);
        ctx.lineTo(128, 210);
        ctx.moveTo(128, 124);
        ctx.lineTo(66, 62);
        ctx.moveTo(128, 124);
        ctx.lineTo(190, 62);
      }
    };

    // 1. Albedo / Color map (rich rune-colored background + carved symbol + faint matching border glow)
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (!ctx) return { map: null, emissiveMap: null };

    const bgGrad = ctx.createRadialGradient(128, 112, 16, 128, 128, 178);
    bgGrad.addColorStop(0, st.bgTop);
    bgGrad.addColorStop(1, st.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle luminous inner frame border in lighter rune color (no dark/black border!)
    ctx.strokeStyle = st.border;
    ctx.globalAlpha = 0.58;
    ctx.lineWidth = 5;
    ctx.strokeRect(10, 10, 236, 236);
    ctx.globalAlpha = 1;

    // Faint glowing aura along the symbol's borders (same rune color, lighter)
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = st.glow;
    ctx.shadowBlur = 24;
    ctx.strokeStyle = st.glow;
    ctx.lineWidth = 22;
    ctx.globalAlpha = 0.45;
    drawNorseRunePath(ctx);
    ctx.stroke();

    // Subtle recessed dark-engraved edge for tactile carved depth
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = 'rgba(12, 18, 28, 0.65)';
    ctx.lineWidth = 20;
    ctx.translate(0, 3);
    drawNorseRunePath(ctx);
    ctx.stroke();
    ctx.translate(0, -3);

    // Crisp bright carved Norse rune core
    ctx.globalAlpha = 1;
    ctx.shadowColor = st.glow;
    ctx.shadowBlur = 12;
    ctx.strokeStyle = st.stroke;
    ctx.lineWidth = 14;
    drawNorseRunePath(ctx);
    ctx.stroke();
    ctx.restore();

    const mapTex = new THREE.CanvasTexture(c);
    mapTex.colorSpace = THREE.SRGBColorSpace;
    mapTex.anisotropy = 4;

    // 2. Emissive map (black background so ONLY the rune symbol & its faint border halo glow!)
    const ec = document.createElement('canvas');
    ec.width = 256;
    ec.height = 256;
    const ectx = ec.getContext('2d');
    let emissiveTex: THREE.CanvasTexture | null = null;
    if (ectx) {
      ectx.fillStyle = '#000000';
      ectx.fillRect(0, 0, 256, 256);
      ectx.lineCap = 'round';
      ectx.lineJoin = 'round';
      ectx.shadowColor = st.emissiveGlow;
      ectx.shadowBlur = 26;
      ectx.strokeStyle = st.emissiveGlow;
      ectx.lineWidth = 20;
      ectx.globalAlpha = 0.72;
      drawNorseRunePath(ectx);
      ectx.stroke();

      ectx.shadowBlur = 10;
      ectx.strokeStyle = st.glow;
      ectx.lineWidth = 11;
      ectx.globalAlpha = 0.95;
      drawNorseRunePath(ectx);
      ectx.stroke();

      emissiveTex = new THREE.CanvasTexture(ec);
      emissiveTex.colorSpace = THREE.SRGBColorSpace;
    }

    this.runeTextures[color] = mapTex;
    if (emissiveTex) this.runeEmissiveTextures[color] = emissiveTex;
    return { map: mapTex, emissiveMap: emissiveTex };
  }

  private getOrCreateRuneAuraTexture(): THREE.CanvasTexture | null {
    if (this.runeAuraTex) return this.runeAuraTex;
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    // Soft rounded-square outer glow halo matching the rune tile perimeter
    const grad = ctx.createRadialGradient(64, 64, 18, 64, 64, 62);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
    grad.addColorStop(0.58, 'rgba(255, 255, 255, 0.34)');
    grad.addColorStop(0.82, 'rgba(255, 255, 255, 0.14)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.runeAuraTex = tex;
    return tex;
  }

  private buildSwitchButton(
    x: number,
    y: number,
    wx: number,
    wz: number,
    channel: 1 | 2
  ): void {
    const chColor = CHANNEL_COLORS[channel];

    // 1. Stationary carved warm-sandstone socket rim anchored to the stone tile
    //    (blends naturally with the paver — zero harsh black metal!)
    const socketGroup = new THREE.Group();
    socketGroup.position.set(wx, 0.008, wz);

    const collarGeo = this.trackGeo(new THREE.CylinderGeometry(0.305, 0.345, 0.05, 20));
    const collarMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xdcc7a4,
        roughness: 0.72,
        metalness: 0.04,
      })
    );
    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.position.y = 0.025;
    collar.castShadow = true;
    collar.receiveShadow = true;
    socketGroup.add(collar);

    // Subtle warm-stone recessed well inside the collar
    const wellGeo = this.trackGeo(new THREE.CylinderGeometry(0.268, 0.268, 0.012, 20));
    const wellMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xa48e6c,
        roughness: 0.85,
        metalness: 0.02,
      })
    );
    const well = new THREE.Mesh(wellGeo, wellMat);
    well.position.y = 0.048;
    socketGroup.add(well);
    this.worldGroup.add(socketGroup);

    // 2. Smooth, chunky raised 3D plunger button (clearly elevated above the sandstone collar!)
    const padGroup = new THREE.Group();
    padGroup.position.set(wx, 0.145, wz);

    // Deeper channel-colored vertical piston cylinder so height & press-down travel read clearly
    const stemGeo = this.trackGeo(new THREE.CylinderGeometry(0.242, 0.248, 0.12, 20));
    const stemMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: chColor,
        roughness: 0.52,
        metalness: 0.08,
      })
    );
    stemMat.color.multiplyScalar(0.66);
    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.position.y = -0.052;
    stem.castShadow = true;
    padGroup.add(stem);

    // Smooth raised beveled round push-cap
    const padGeo = this.trackGeo(new THREE.CylinderGeometry(0.238, 0.262, 0.052, 20));
    const padMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: chColor,
        emissive: chColor,
        emissiveIntensity: 0.22,
        roughness: 0.32,
        metalness: 0.05,
      })
    );
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.y = 0.02;
    pad.castShadow = true;
    pad.receiveShadow = true;
    padGroup.add(pad);

    // Crisp luminous diamond switch emblem on the cap top
    const iconMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf4fbff,
        emissive: chColor,
        emissiveIntensity: 0.35,
        roughness: 0.28,
      })
    );
    const ringGeo = this.trackGeo(new THREE.RingGeometry(0.11, 0.145, 4));
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, iconMat);
    ring.position.y = 0.053;
    padGroup.add(ring);

    const centerDotGeo = this.trackGeo(new THREE.BoxGeometry(0.082, 0.014, 0.082));
    const centerDot = new THREE.Mesh(centerDotGeo, iconMat);
    centerDot.rotation.y = Math.PI / 4;
    centerDot.position.y = 0.054;
    padGroup.add(centerDot);

    this.worldGroup.add(padGroup);

    this.switchTiles.push({
      x,
      y,
      padGroup,
      padMat,
      isPressed: false,
      currentY: 0.145,
      targetY: 0.145,
      delayRemaining: 0,
    });
  }

  private buildBridgeTile(channel: 1 | 2, wx: number, wz: number): BridgeTileVisual {
    const group = new THREE.Group();
    group.position.set(wx, -0.04, wz);

    const plankMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe9c46a,
        roughness: 0.65,
      })
    );
    const chColor = CHANNEL_COLORS[channel];
    const railMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: chColor,
        emissive: chColor,
        emissiveIntensity: 0.28,
        roughness: 0.4,
      })
    );

    const plankGeo = this.trackGeo(new RoundedBoxGeometry(0.78, 0.08, 0.18, 1, 0.02));
    const fallbackPlanks = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const plank = new THREE.Mesh(plankGeo, plankMat);
      plank.position.set(0, 0, -0.34 + i * 0.226);
      plank.castShadow = true;
      plank.receiveShadow = true;
      fallbackPlanks.add(plank);
    }
    group.add(fallbackPlanks);

    const railGeo = this.trackGeo(new RoundedBoxGeometry(0.1, 0.13, 0.94, 1, 0.025));
    const leftRail = new THREE.Mesh(railGeo, railMat);
    leftRail.position.set(-0.42, 0.015, 0);
    leftRail.castShadow = true;
    group.add(leftRail);

    const rightRail = new THREE.Mesh(railGeo, railMat);
    rightRail.position.set(0.42, 0.015, 0);
    rightRail.castShadow = true;
    group.add(rightRail);

    this.worldGroup.add(group);
    const bridgeVisual: BridgeTileVisual = {
      channel,
      group,
      materials: [plankMat, railMat],
      isOpen: true,
      currentY: -0.04,
      targetY: -0.04,
      currentOpacity: 1,
      targetOpacity: 1,
      delayRemaining: 0,
    };
    this.bridgeTiles.push(bridgeVisual);
    this.bridgeDeckHolders.push({ bridge: bridgeVisual, fallbackPlanks });
    return bridgeVisual;
  }

  private buildBouncePad(x: number, y: number, wx: number, wz: number): void {
    // 1. Slim anchored steel-stone base plate with 4 brass bolts (no big orange blob!)
    const basePlateGeo = this.trackGeo(new THREE.CylinderGeometry(0.28, 0.31, 0.026, 18));
    const steelBaseMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7b8594,
        roughness: 0.55,
        metalness: 0.35,
      })
    );
    const basePlate = new THREE.Mesh(basePlateGeo, steelBaseMat);
    basePlate.position.set(wx, 0.013, wz);
    basePlate.receiveShadow = true;
    this.worldGroup.add(basePlate);

    const boltGeo = this.trackGeo(new THREE.CylinderGeometry(0.022, 0.024, 0.016, 8));
    const brassMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.32, metalness: 0.6 })
    );
    for (let b = 0; b < 4; b++) {
      const ang = (b * Math.PI) / 2 + Math.PI / 4;
      const bolt = new THREE.Mesh(boltGeo, brassMat);
      bolt.position.set(wx + Math.cos(ang) * 0.23, 0.028, wz + Math.sin(ang) * 0.23);
      this.worldGroup.add(bolt);
    }

    // 2. Animated spring assembly anchored at basePlate top (y = 0.026) so scale.y compresses/stretches the coil!
    const springGroup = new THREE.Group();
    springGroup.position.set(wx, 0.026, wz);

    // Real 3D helical metallic spring coil (2.75 turns visibly rising under the cushion!)
    const helixPts: THREE.Vector3[] = [];
    const turns = 2.75;
    const segments = 36;
    // Wide, clearly visible brushed-steel helical spring coil underneath the timber board
    const coilRadius = 0.215;
    const coilHeight = 0.175;
    for (let i = 0; i <= segments; i++) {
      const frac = i / segments;
      const ang = frac * turns * Math.PI * 2;
      helixPts.push(
        new THREE.Vector3(
          Math.cos(ang) * coilRadius,
          0.014 + frac * coilHeight,
          Math.sin(ang) * coilRadius
        )
      );
    }
    const helixCurve = new THREE.CatmullRomCurve3(helixPts);
    const coilGeo = this.trackGeo(new THREE.TubeGeometry(helixCurve, 36, 0.027, 8, false));
    const coilMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.3,
        metalness: 0.65,
      })
    );
    const coil = new THREE.Mesh(coilGeo, coilMat);
    coil.castShadow = true;
    springGroup.add(coil);

    // 3. Adventure-themed timber & bronze springboard deck (replaces circus red/star pad!)
    const woodMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc88b4b,
        roughness: 0.72,
        metalness: 0.04,
      })
    );
    const woodDarkMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8f5d2e,
        roughness: 0.78,
        metalness: 0.04,
      })
    );
    const bronzeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd4a348,
        roughness: 0.42,
        metalness: 0.45,
      })
    );

    // Slatted wooden springboard deck (3 warm oak planks resting on bronze cross-ribs)
    const ribGeo = this.trackGeo(new RoundedBoxGeometry(0.54, 0.024, 0.5, 2, 0.008));
    const rib = new THREE.Mesh(ribGeo, woodDarkMat);
    rib.position.y = 0.184;
    rib.castShadow = true;
    springGroup.add(rib);

    const plankGeo = this.trackGeo(new RoundedBoxGeometry(0.58, 0.032, 0.148, 2, 0.01));
    for (const pz of [-0.175, 0, 0.175]) {
      const plank = new THREE.Mesh(plankGeo, woodMat);
      plank.position.set(0, 0.204, pz);
      plank.castShadow = true;
      plank.receiveShadow = true;
      springGroup.add(plank);
    }

    // 4 bronze corner rivets anchoring the springboard planks
    const rivetGeo = this.trackGeo(new THREE.CylinderGeometry(0.026, 0.03, 0.016, 10));
    for (const [rx, rz] of [
      [-0.22, -0.19],
      [0.22, -0.19],
      [-0.22, 0.19],
      [0.22, 0.19],
    ]) {
      const rivet = new THREE.Mesh(rivetGeo, bronzeMat);
      rivet.position.set(rx, 0.222, rz);
      springGroup.add(rivet);
    }

    // Subtle carved bronze-gold lift ring in the center of the board (clean, non-circus cue)
    const liftRingGeo = this.trackGeo(new THREE.RingGeometry(0.095, 0.13, 20));
    liftRingGeo.rotateX(-Math.PI / 2);
    const liftMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffe49e,
        emissive: 0xd99b26,
        emissiveIntensity: 0.28,
        roughness: 0.38,
        side: THREE.DoubleSide,
      })
    );
    const liftRing = new THREE.Mesh(liftRingGeo, liftMat);
    liftRing.position.y = 0.223;
    springGroup.add(liftRing);

    this.worldGroup.add(springGroup);
    this.bounceTiles.push({ x, y, springGroup, bouncePulse: 0 });
  }

  private getOrCreateCrumbleStoneTexture(): THREE.CanvasTexture | null {
    if (this.crumbleStoneTex) return this.crumbleStoneTex;
    if (typeof document === 'undefined') return null;

    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    const rng = makeSeededRng(99173);

    // Pale weathered fragile limestone base (distinct from warm healthy sandstone pavers!)
    ctx.fillStyle = '#ddd6ca';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle dusty stone grain & chips
    for (let i = 0; i < 420; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const r = 1 + rng() * 2.6;
      ctx.fillStyle =
        rng() > 0.45
          ? `rgba(74, 66, 58, ${0.10 + rng() * 0.14})`
          : `rgba(255, 252, 245, ${0.12 + rng() * 0.16})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Chiseled outer edge
    ctx.strokeStyle = 'rgba(64, 54, 44, 0.42)';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 248);

    // Deep spiderweb fractures radiating from center to all 4 edges (unmistakably about to break!)
    const drawFault = (pts: [number, number][], width: number) => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Bright chipped stone rim beside the deep crack
      ctx.strokeStyle = 'rgba(255, 252, 244, 0.72)';
      ctx.lineWidth = width + 3.2;
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px + 2, py + 2) : ctx.lineTo(px + 2, py + 2)));
      ctx.stroke();

      // Deep shadowed chasm fissure
      ctx.strokeStyle = '#3b332b';
      ctx.lineWidth = width;
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();
      ctx.restore();
    };

    // Main jagged cross-fractures
    drawFault([[128, 128], [94, 98], [58, 74], [22, 34]], 6.5);
    drawFault([[128, 128], [166, 94], [202, 70], [238, 28]], 6.0);
    drawFault([[128, 128], [158, 166], [192, 198], [236, 232]], 6.5);
    drawFault([[128, 128], [88, 162], [54, 194], [18, 238]], 5.8);
    // Secondary spiderweb branches
    drawFault([[94, 98], [108, 48], [122, 12]], 4.0);
    drawFault([[166, 94], [218, 118], [248, 134]], 3.8);
    drawFault([[158, 166], [136, 214], [124, 248]], 4.0);
    drawFault([[88, 162], [44, 142], [10, 130]], 3.6);

    // Chipped center stress pit
    ctx.fillStyle = '#2d2620';
    ctx.beginPath();
    ctx.arc(128, 128, 10, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.crumbleStoneTex = tex;
    return tex;
  }

  private buildCrumbleTile(
    x: number,
    y: number,
    wx: number,
    wz: number,
    _paverGeo: THREE.BufferGeometry
  ): void {
    const group = new THREE.Group();
    group.position.set(wx, 0, wz);

    const crackTex = this.getOrCreateCrumbleStoneTexture();
    const stoneMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe6ded2,
        map: crackTex ?? undefined,
        bumpMap: crackTex ?? undefined,
        bumpScale: 0.065,
        roughness: 0.86,
      })
    );
    const supportMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x8f8376, roughness: 0.92 })
    );

    // Cracked pillar support underneath (collapses fast into the water!)
    const supportGeo = this.trackGeo(new THREE.BoxGeometry(0.84, 0.44, 0.84));
    const supportMesh = new THREE.Mesh(supportGeo, supportMat);
    supportMesh.position.y = -0.36;
    supportMesh.castShadow = true;
    supportMesh.receiveShadow = true;
    group.add(supportMesh);

    // 4 pre-fractured stone quadrant chunks separated by crisp dark fracture seams!
    // When triggered, all 4 chunks shatter outward, tilt, and tumble into the sea!
    const chunkGeo = this.trackGeo(new RoundedBoxGeometry(0.445, 0.23, 0.445, 2, 0.024));
    const chunkDefs = [
      { bx: -0.235, bz: -0.235, vx: -0.95, vz: -0.88, rx: -3.4, rz: 3.1 },
      { bx: 0.235, bz: -0.235, vx: 0.92, vz: -0.95, rx: -3.2, rz: -3.5 },
      { bx: -0.235, bz: 0.235, vx: -0.88, vz: 0.96, rx: 3.5, rz: 3.0 },
      { bx: 0.235, bz: 0.235, vx: 0.96, vz: 0.90, rx: 3.1, rz: -3.4 },
    ];
    const chunks: CrumbleChunkVisual[] = [];
    for (const def of chunkDefs) {
      const m = new THREE.Mesh(chunkGeo, stoneMat);
      m.position.set(def.bx, -0.12, def.bz);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
      chunks.push({
        mesh: m,
        baseX: def.bx,
        baseZ: def.bz,
        vx: def.vx,
        vz: def.vz,
        rotSpeedX: def.rx,
        rotSpeedZ: def.rz,
      });
    }

    // Expanding water splash ring at sea level (y = -0.155) when the shattered stone hits the water
    const splashRingGeo = this.trackGeo(new THREE.RingGeometry(0.24, 0.36, 24));
    splashRingGeo.rotateX(-Math.PI / 2);
    const splashRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe6fbff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const splashRing = new THREE.Mesh(splashRingGeo, splashRingMat);
    splashRing.position.y = -0.155;
    splashRing.visible = false;
    group.add(splashRing);

    // 6 water-foam & stone-debris droplets arcing upward on collapse
    const dropletGeo = this.trackGeo(new THREE.DodecahedronGeometry(0.055, 0));
    const dropletMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xeaf9ff,
        transparent: true,
        opacity: 0.9,
      })
    );
    const droplets: CrumbleDropletVisual[] = [];
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.35;
      const spd = 0.85 + (i % 3) * 0.26;
      const dm = new THREE.Mesh(dropletGeo, dropletMat);
      dm.visible = false;
      group.add(dm);
      droplets.push({
        mesh: dm,
        vx: Math.cos(ang) * spd,
        vy: 1.75 + (i % 2) * 0.45,
        vz: Math.sin(ang) * spd,
      });
    }

    this.worldGroup.add(group);
    this.crumbleTiles.push({
      x,
      y,
      wx,
      wz,
      group,
      supportMesh,
      chunks,
      splashRing,
      splashRingMat,
      droplets,
      dropletMat,
      crumbled: false,
      occupied: false,
      collapseAge: 0,
    });
  }

  private buildPortalPad(wx: number, wz: number, portalId: 'A' | 'B'): void {
    const color = PORTAL_COLORS[portalId];
    const portalMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.85,
        roughness: 0.22,
        metalness: 0.25,
      })
    );
    const innerRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: portalId === 'A' ? 0xfff3b0 : 0xe9d5ff,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    // Organic fluctuating outer energy ring (subtle sinusoidal wave variation around perimeter)
    const outerGeo = this.trackGeo(new THREE.TorusGeometry(0.32, 0.036, 10, 40));
    outerGeo.rotateX(Math.PI / 2);
    const oPos = outerGeo.attributes.position;
    for (let i = 0; i < oPos.count; i++) {
      const vx = oPos.getX(i);
      const vy = oPos.getY(i);
      const vz = oPos.getZ(i);
      const ang = Math.atan2(vz, vx);
      const radialWave = 1 + Math.sin(ang * 5) * 0.065 + Math.cos(ang * 3) * 0.04;
      const vertWave = Math.sin(ang * 4) * 0.018;
      oPos.setXYZ(i, vx * radialWave, vy + vertWave, vz * radialWave);
    }
    outerGeo.computeVertexNormals();
    const outerRing = new THREE.Mesh(outerGeo, portalMat);
    outerRing.position.set(wx, 0.038, wz);
    this.worldGroup.add(outerRing);

    // Counter-rotating inner wavy energy filament
    const innerGeo = this.trackGeo(new THREE.TorusGeometry(0.24, 0.018, 8, 36));
    innerGeo.rotateX(Math.PI / 2);
    const iPos = innerGeo.attributes.position;
    for (let i = 0; i < iPos.count; i++) {
      const vx = iPos.getX(i);
      const vy = iPos.getY(i);
      const vz = iPos.getZ(i);
      const ang = Math.atan2(vz, vx);
      const radialWave = 1 + Math.cos(ang * 6) * 0.08;
      iPos.setXYZ(i, vx * radialWave, vy + Math.sin(ang * 5) * 0.014, vz * radialWave);
    }
    innerGeo.computeVertexNormals();
    const innerRing = new THREE.Mesh(innerGeo, innerRingMat);
    innerRing.position.set(wx, 0.056, wz);
    this.worldGroup.add(innerRing);

    // Swirling translucent golden/violet vortex core disc
    const coreMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.waterSwirlTex ?? undefined,
        color,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const discGeo = this.trackGeo(new THREE.CircleGeometry(0.28, 24));
    discGeo.rotateX(-Math.PI / 2);
    const vortexDisc = new THREE.Mesh(discGeo, coreMat);
    vortexDisc.position.set(wx, 0.022, wz);
    this.worldGroup.add(vortexDisc);

    // Subtle dark sunken socket beneath the vortex so the gold energy pops on sandstone
    const baseDiscGeo = this.trackGeo(new THREE.CircleGeometry(0.27, 20));
    baseDiscGeo.rotateX(-Math.PI / 2);
    const baseDiscMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: portalId === 'A' ? 0x5c3d0e : 0x321754,
        emissive: color,
        emissiveIntensity: 0.35,
        roughness: 0.4,
      })
    );
    const baseDisc = new THREE.Mesh(baseDiscGeo, baseDiscMat);
    baseDisc.position.set(wx, 0.014, wz);
    this.worldGroup.add(baseDisc);

    // Orbiting energy wisps
    const orbitGroup = new THREE.Group();
    orbitGroup.position.set(wx, 0.11, wz);
    const orbGeo = this.trackGeo(new THREE.OctahedronGeometry(0.044, 0));
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      const orb = new THREE.Mesh(orbGeo, portalMat);
      orb.position.set(Math.cos(a) * 0.33, (k % 2) * 0.03, Math.sin(a) * 0.33);
      orbitGroup.add(orb);
    }

    this.worldGroup.add(orbitGroup);
    this.portalTiles.push({
      orbitGroup,
      outerRing,
      innerRing,
      vortexDisc,
      phase: wx * 1.3 + wz * 0.9,
    });
  }

  private buildBonusGem(pt: Point, bridgeChannel: 1 | 2 | null = null, phase = 0): void {
    const group = new THREE.Group();
    group.position.set(this.gridToWorldX(pt.x), 0.38, this.gridToWorldZ(pt.y));

    const gemGeo = this.trackGeo(new THREE.OctahedronGeometry(0.19, 0));
    const gemMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff4d8d,
        emissive: 0xd91e63,
        emissiveIntensity: 0.45,
        roughness: 0.16,
        metalness: 0.3,
      })
    );
    const gem = new THREE.Mesh(gemGeo, gemMat);
    gem.scale.set(0.88, 1.32, 0.88);
    gem.castShadow = true;
    group.add(gem);

    this.worldGroup.add(group);
    this.bonusGems.push({
      group,
      bridgeChannel,
      delayRemaining: 0,
      scale: 1,
      targetScale: 1,
      phase,
    });
  }

  private buildMovableBlock(pt: Point): void {
    const wx = this.gridToWorldX(pt.x);
    const wz = this.gridToWorldZ(pt.y);

    const group = new THREE.Group();
    group.position.set(wx, 0.31, wz);

    // Subtle grounded contact shadow beneath the round boulder
    const shadowGeo = this.trackGeo(new THREE.CircleGeometry(0.30, 18));
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x101824,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.position.y = -0.302;
    group.add(shadow);

    // Sculpted, slightly irregular round low-poly boulder so pushing & rolling feels natural
    const boulderMesh = new THREE.Group();
    const rockGeo = this.trackGeo(new THREE.IcosahedronGeometry(0.32, 2));
    const posAttr = rockGeo.attributes.position;
    const rng = makeSeededRng(pt.x * 911 + pt.y * 353 + 17);
    const p1 = rng() * Math.PI * 2;
    const p2 = rng() * Math.PI * 2;
    const v = new THREE.Vector3();
    for (let i = 0; i < posAttr.count; i++) {
      v.fromBufferAttribute(posAttr, i);
      // Gentle deterministic multi-frequency lumpiness (round overall, naturally irregular!)
      const n =
        Math.sin(v.x * 7.5 + p1) * Math.cos(v.y * 6.8 + p2) * 0.055 +
        Math.sin(v.z * 9.2 - p1) * Math.cos(v.x * 5.4) * 0.038 +
        Math.cos(v.y * 11.0 + v.z * 8.0) * 0.022;
      v.multiplyScalar(1 + n);
      // Slightly wider/sturdier at the equator, gently flattened poles
      v.y *= 0.94;
      posAttr.setXYZ(i, v.x, v.y, v.z);
    }
    rockGeo.computeVertexNormals();

    const rockMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8b95a5,
        roughness: 0.84,
        metalness: 0.04,
        flatShading: true,
      })
    );
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.castShadow = true;
    rock.receiveShadow = true;
    boulderMesh.add(rock);

    // Subtle carved glowing rune belt around the boulder so it reads unmistakably as pushable
    const bandGeo = this.trackGeo(new THREE.TorusGeometry(0.308, 0.022, 6, 20));
    bandGeo.rotateX(Math.PI / 2);
    const bandMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x56cfe1,
        emissive: 0x00b4d8,
        emissiveIntensity: 0.45,
        roughness: 0.35,
      })
    );
    const band = new THREE.Mesh(bandGeo, bandMat);
    boulderMesh.add(band);

    // Two small darker stone mineral patches on the boulder surface so rolling motion is visible!
    const patchGeo = this.trackGeo(new THREE.DodecahedronGeometry(0.085, 0));
    const patchMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x626d7d, roughness: 0.9, flatShading: true })
    );
    const patchA = new THREE.Mesh(patchGeo, patchMat);
    patchA.position.set(0.18, 0.16, 0.14);
    patchA.scale.set(1.2, 0.55, 1.0);
    boulderMesh.add(patchA);

    const patchB = new THREE.Mesh(patchGeo, patchMat);
    patchB.position.set(-0.19, -0.11, -0.15);
    patchB.scale.set(1.1, 0.6, 0.95);
    boulderMesh.add(patchB);

    group.add(boulderMesh);

    this.worldGroup.add(group);
    const blockVis: BlockVisual = {
      group,
      boulderMesh,
      shadowMesh: shadow,
      bandMat,
      fromX: wx,
      fromZ: wz,
      fromY: 0.31,
      targetX: wx,
      targetZ: wz,
      targetY: 0.31,
      currentX: wx,
      currentZ: wz,
      currentY: 0.31,
      rollX: 0,
      rollZ: 0,
      sunk: false,
      wasSunk: false,
    };
    this.blockVisuals.push(blockVis);
  }

  private buildPitTile(
    x: number,
    y: number,
    wx: number,
    wz: number,
    cliffGeo: THREE.BufferGeometry
  ): void {
    // Solid island foundation beneath the carved socket pit (sunk slightly so the dark shaft interior shows cleanly)
    const cliffMesh = new THREE.Mesh(cliffGeo, this.cliffMat);
    cliffMesh.position.set(wx, -0.54, wz);
    cliffMesh.receiveShadow = true;
    cliffMesh.castShadow = true;
    this.worldGroup.add(cliffMesh);

    const group = new THREE.Group();
    group.position.set(wx, 0, wz);

    // Warm carved sandstone 4-sided frame flush with surrounding pavers (top at y = 0.0)
    // Leaves a crisp 0.62 x 0.62 recessed socket mouth in the center
    const frameH = 0.24;
    const frameY = -0.12;
    const sideLen = 0.94;
    const barThick = 0.16;
    const innerSpan = sideLen - barThick * 2; // 0.62
    const offset = sideLen / 2 - barThick / 2; // 0.39

    const nsBarGeo = this.trackGeo(new RoundedBoxGeometry(sideLen, frameH, barThick, 2, 0.028));
    const ewBarGeo = this.trackGeo(new RoundedBoxGeometry(barThick, frameH, innerSpan + 0.02, 2, 0.028));

    const northBar = new THREE.Mesh(nsBarGeo, this.paverMat);
    northBar.position.set(0, frameY, -offset);
    northBar.receiveShadow = true;
    northBar.castShadow = true;
    group.add(northBar);

    const southBar = new THREE.Mesh(nsBarGeo, this.paverMat);
    southBar.position.set(0, frameY, offset);
    southBar.receiveShadow = true;
    southBar.castShadow = true;
    group.add(southBar);

    const westBar = new THREE.Mesh(ewBarGeo, this.paverMat);
    westBar.position.set(-offset, frameY, 0);
    westBar.receiveShadow = true;
    westBar.castShadow = true;
    group.add(westBar);

    const eastBar = new THREE.Mesh(ewBarGeo, this.paverMat);
    eastBar.position.set(offset, frameY, 0);
    eastBar.receiveShadow = true;
    eastBar.castShadow = true;
    group.add(eastBar);

    // Subtle recessed carved stone bevel lip lining the socket opening
    const lipMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8d8270,
        roughness: 0.88,
        metalness: 0.04,
      })
    );
    const lipGeo = this.trackGeo(new THREE.RingGeometry(0.285, 0.34, 8));
    lipGeo.rotateX(-Math.PI / 2);
    lipGeo.rotateY(Math.PI / 8);
    const lipMesh = new THREE.Mesh(lipGeo, lipMat);
    lipMesh.position.y = -0.004;
    lipMesh.receiveShadow = true;
    group.add(lipMesh);

    // Deep dark masonry interior shaft walls + shadowed pit bottom
    const wallInnerMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x263140,
        roughness: 0.94,
        metalness: 0.04,
      })
    );
    const bottomMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x101722,
        roughness: 0.98,
        metalness: 0.02,
      })
    );
    const shaftFloorGeo = this.trackGeo(new THREE.PlaneGeometry(innerSpan + 0.04, innerSpan + 0.04));
    shaftFloorGeo.rotateX(-Math.PI / 2);
    const shaftFloor = new THREE.Mesh(shaftFloorGeo, bottomMat);
    shaftFloor.position.y = -0.235;
    shaftFloor.receiveShadow = true;
    group.add(shaftFloor);

    // Carved inner stone rim lining inside the shaft
    const innerRingGeo = this.trackGeo(new THREE.CylinderGeometry(0.30, 0.27, 0.22, 8, 1, true));
    const innerRingMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x384354,
        roughness: 0.9,
        side: THREE.BackSide,
      })
    );
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.position.y = -0.12;
    innerRing.rotation.y = Math.PI / 8;
    group.add(innerRing);

    // Subtle corner shadow wedges inside the square-to-octagon transition
    const wedgeGeo = this.trackGeo(new THREE.BoxGeometry(0.11, 0.22, 0.11));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const wedge = new THREE.Mesh(wedgeGeo, wallInnerMat);
        wedge.position.set(sx * 0.265, -0.125, sz * 0.265);
        wedge.rotation.y = Math.PI / 4;
        group.add(wedge);
      }
    }

    // Soft glowing cyan boulder-cradle target ring at the bottom of the pit (matches boulder's cyan belt!)
    const socketRingGeo = this.trackGeo(new THREE.RingGeometry(0.155, 0.21, 24));
    socketRingGeo.rotateX(-Math.PI / 2);
    const socketRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x4cc9f0,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      })
    );
    const socketRing = new THREE.Mesh(socketRingGeo, socketRingMat);
    socketRing.position.y = -0.228;
    group.add(socketRing);

    // Flush walkable stepping-cap revealed smoothly when a boulder fills the pit
    const filledCap = new THREE.Group();
    filledCap.visible = false;

    const capStoneGeo = this.trackGeo(new THREE.CylinderGeometry(0.285, 0.305, 0.075, 8));
    const capStoneMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x9aa4b4,
        roughness: 0.82,
        metalness: 0.05,
        flatShading: true,
      })
    );
    const capStone = new THREE.Mesh(capStoneGeo, capStoneMat);
    capStone.position.y = -0.025;
    capStone.rotation.y = Math.PI / 8;
    capStone.receiveShadow = true;
    filledCap.add(capStone);

    // Subtle seated cyan rune seam ring around the filled stepping-stone
    const filledSeamGeo = this.trackGeo(new THREE.RingGeometry(0.275, 0.308, 8));
    filledSeamGeo.rotateX(-Math.PI / 2);
    filledSeamGeo.rotateY(Math.PI / 8);
    const filledSeamMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x56cfe1,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      })
    );
    const filledSeam = new THREE.Mesh(filledSeamGeo, filledSeamMat);
    filledSeam.position.y = 0.008;
    filledCap.add(filledSeam);

    group.add(filledCap);
    this.worldGroup.add(group);

    this.pitTiles.push({
      x,
      y,
      socketRing,
      socketRingMat,
      filledCap,
      filled: false,
      fillAnim: 0,
    });
  }

  // ---------------------------------------------------------------------------
  // 3D GLTF World Upgrade: Tiles, Ruins, Cliff Skirt, Lagoon Flora & Archipelago
  // ---------------------------------------------------------------------------

  private populateWorldModels(level: LevelDef, initialSnapshot: SimulationSnapshot): void {
    if (this.worldModelsPopulated || !worldAssets.ready) return;
    this.worldModelsPopulated = true;

    const palette = BIOME_PALETTES[level.biome];
    const seed = hashLevelSeed(level.id);
    const rng = makeSeededRng(seed);

    const scenery = new THREE.Group();
    this.worldGroup.add(scenery);

    // Collect occupied puzzle coordinates (solid tiles + bridges) for safe moat checks
    const solidCoords: { wx: number; wz: number }[] = [];
    const isWaterAt = (gx: number, gy: number): boolean => {
      if (gx < 0 || gy < 0 || gx >= level.width || gy >= level.height) return true;
      const t = level.grid[gy][gx];
      return t.kind === 'water' && t.bridgeChannel === undefined;
    };

    const lanternGlowGeo = this.trackGeo(new THREE.SphereGeometry(0.048, 8, 8));
    const lanternGlowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff3b0,
        emissive: 0xffaa00,
        emissiveIntensity: 1.15,
        roughness: 0.2,
      })
    );

    const crystalShardGeo = this.trackGeo(new THREE.OctahedronGeometry(0.12, 0));
    const crystalShardMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd8b4fe,
        emissive: 0x9333ea,
        emissiveIntensity: 0.65,
        roughness: 0.18,
        metalness: 0.25,
      })
    );

    // 1. Coastal cliff rocks & tiny edge pebbles/chips on playable stone tiles (keep procedural stone grain visible!)
    const pebbleGeo = this.trackGeo(new THREE.DodecahedronGeometry(0.026, 0));
    const pebbleMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: palette.cliff, roughness: 0.9 })
    );

    for (let y = 0; y < level.height; y++) {
      for (let x = 0; x < level.width; x++) {
        const tile = level.grid[y][x];
        const wx = this.gridToWorldX(x);
        const wz = this.gridToWorldZ(y);

        if (tile.kind !== 'water' || tile.bridgeChannel !== undefined) {
          solidCoords.push({ wx, wz });
        }
        if (tile.kind === 'water' || tile.bridgeChannel !== undefined) continue;

        const nW = isWaterAt(x, y - 1);
        const eW = isWaterAt(x + 1, y);
        const sW = isWaterAt(x, y + 1);
        const wW = isWaterAt(x - 1, y);
        const isCoast = nW || eW || sW || wW;

        // Subtle tiny stone pebbles/debris near edges of plain floor tiles (keeps center 100% clear)
        if (tile.kind === 'floor' && tile.signal === undefined && tile.switchChannel === undefined && tile.portalId === undefined && rng() < 0.42) {
          const count = rng() < 0.5 ? 2 : 1;
          for (let p = 0; p < count; p++) {
            const edgeSide = Math.floor(rng() * 4);
            const along = (rng() - 0.5) * 0.68;
            const px = edgeSide === 0 ? -0.39 : edgeSide === 1 ? 0.39 : along;
            const pz = edgeSide === 2 ? -0.39 : edgeSide === 3 ? 0.39 : along;
            const peb = new THREE.Mesh(pebbleGeo, pebbleMat);
            peb.scale.set(0.8 + rng() * 0.8, 0.45 + rng() * 0.3, 0.8 + rng() * 0.7);
            peb.position.set(wx + px, 0.006, wz + pz);
            peb.rotation.y = rng() * Math.PI * 2;
            scenery.add(peb);
          }
        }

        // Coastal cliff rocks visibly hugging the waterline around the playable stone foundation
        if (isCoast && tile.kind !== 'crumble') {
          const coastDirs: { dx: number; dz: number; rot: number }[] = [];
          if (nW) coastDirs.push({ dx: 0, dz: -0.44, rot: 0 });
          if (sW) coastDirs.push({ dx: 0, dz: 0.44, rot: Math.PI });
          if (eW) coastDirs.push({ dx: 0.44, dz: 0, rot: -Math.PI / 2 });
          if (wW) coastDirs.push({ dx: -0.44, dz: 0, rot: Math.PI / 2 });

          for (const cd of coastDirs) {
            if (rng() > 0.62) continue;
            const rockKeys: WorldModelKey[] = ['rockWide', 'rockSmall', 'rockLarge'];
            const rKey = rockKeys[Math.floor(rng() * rockKeys.length)];
            const rockInst = worldAssets.instantiate(rKey, {
              tintColor: palette.cliff,
              tintStrength: 0.36,
            });
            if (rockInst) {
              for (const m of rockInst.materials) this.trackMat(m);
              const s = 0.32 + rng() * 0.16;
              rockInst.group.scale.set(s, s * 0.44, s);
              rockInst.group.position.set(
                wx + cd.dx + (rng() - 0.5) * 0.18,
                -0.34 - rng() * 0.06,
                wz + cd.dz + (rng() - 0.5) * 0.18
              );
              rockInst.group.rotation.y = cd.rot + (rng() - 0.5) * 0.6;
              scenery.add(rockInst.group);
            }
          }
        }

        // Tiny non-blocking outer-corner rim flora/pebbles on plain floor tiles
        const hasOverlay =
          tile.kind !== 'floor' ||
          tile.signal !== undefined ||
          initialSnapshot.tileStates[y]?.[x]?.signal !== undefined ||
          tile.switchChannel !== undefined ||
          tile.portalId !== undefined ||
          (level.bonusItem && level.bonusItem.x === x && level.bonusItem.y === y) ||
          (initialSnapshot.player.x === x && initialSnapshot.player.y === y) ||
          (initialSnapshot.twin && initialSnapshot.twin.x === x && initialSnapshot.twin.y === y);

        if (!hasOverlay) {
          const outerCorners: { cx: number; cz: number }[] = [];
          if (nW && wW) outerCorners.push({ cx: -0.37, cz: -0.37 });
          if (nW && eW) outerCorners.push({ cx: 0.37, cz: -0.37 });
          if (sW && wW) outerCorners.push({ cx: -0.37, cz: 0.37 });
          if (sW && eW) outerCorners.push({ cx: 0.37, cz: 0.37 });

          for (const oc of outerCorners) {
            if (rng() > 0.58) continue;
            const rimChoices: { key: WorldModelKey; scale: number }[] =
              level.biome === 'crystal'
                ? [{ key: 'rockSingleA', scale: 0.42 }, { key: 'rockSingleB', scale: 0.34 }]
                : level.biome === 'autumn'
                  ? [
                      { key: 'flower3Clump', scale: 0.22 },
                      { key: 'rockSingleA', scale: 0.4 },
                      { key: 'grassSmall', scale: 0.25 },
                    ]
                  : [
                      { key: 'grassSmall', scale: 0.28 },
                      { key: 'flower1Clump', scale: 0.22 },
                      { key: 'rockSingleA', scale: 0.38 },
                    ];
            const pick = rimChoices[Math.floor(rng() * rimChoices.length)];
            const rimInst = worldAssets.instantiate(pick.key);
            if (rimInst) {
              rimInst.group.scale.setScalar(pick.scale * (0.88 + rng() * 0.24));
              rimInst.group.position.set(wx + oc.cx, 0.002, wz + oc.cz);
              rimInst.group.rotation.y = rng() * Math.PI * 2;
              scenery.add(rimInst.group);
            }
          }
        }
      }
    }

    // 2. Upgrade '#' obstacle walls with 3D medieval stone blocks & biome crowns
    for (const anchor of this.wallAnchors) {
      const wallBase = worldAssets.instantiate('wallBlockHalf', {
        tintColor: palette.cliff,
        tintStrength: 0.18,
      });
      if (!wallBase) continue;
      for (const m of wallBase.materials) this.trackMat(m);

      anchor.fallbackGroup.visible = false;
      const wallGroup = new THREE.Group();
      wallGroup.position.set(anchor.wx, 0, anchor.wz);

      wallBase.group.scale.set(0.8, 0.66, 0.8);
      wallBase.group.rotation.y = ((anchor.x + anchor.y) % 4) * (Math.PI / 2);
      wallGroup.add(wallBase.group);

      const variant = (anchor.x * 7 + anchor.y * 13) % 3;
      if (level.biome === 'meadow' || level.biome === 'lagoon') {
        if (variant === 0) {
          const hedge = worldAssets.instantiate('hedge');
          if (hedge) {
            hedge.group.scale.set(0.68, 0.52, 0.66);
            hedge.group.position.y = 0.32;
            hedge.group.rotation.y = (anchor.x % 2) * (Math.PI / 2);
            wallGroup.add(hedge.group);
          }
        } else if (variant === 1) {
          const rock = worldAssets.instantiate('rockSingleC');
          const flw = worldAssets.instantiate('flower1Clump');
          if (rock) {
            rock.group.scale.setScalar(0.82);
            rock.group.position.set(-0.08, 0.32, 0.04);
            wallGroup.add(rock.group);
          }
          if (flw) {
            flw.group.scale.setScalar(0.28);
            flw.group.position.set(0.14, 0.32, -0.08);
            wallGroup.add(flw.group);
          }
        } else {
          const grass = worldAssets.instantiate('grassSmall');
          const rock = worldAssets.instantiate('rockSingleB');
          if (grass) {
            grass.group.scale.setScalar(0.36);
            grass.group.position.set(0.06, 0.32, 0.05);
            wallGroup.add(grass.group);
          }
          if (rock) {
            rock.group.scale.setScalar(0.78);
            rock.group.position.set(-0.12, 0.32, -0.08);
            wallGroup.add(rock.group);
          }
        }
      } else if (level.biome === 'autumn') {
        const rock = worldAssets.instantiate(variant === 0 ? 'rockSingleE' : 'rockSingleC');
        if (rock) {
          rock.group.scale.setScalar(0.78);
          rock.group.position.set(-0.04, 0.32, 0.02);
          rock.group.rotation.y = variant * 1.4;
          wallGroup.add(rock.group);
        }
        const flw = worldAssets.instantiate('flower3Clump');
        if (flw) {
          flw.group.scale.setScalar(0.26);
          flw.group.position.set(0.14, 0.32, -0.1);
          wallGroup.add(flw.group);
        }
      } else {
        const rock = worldAssets.instantiate('rockSingleD');
        if (rock) {
          rock.group.scale.setScalar(0.84);
          rock.group.position.set(-0.06, 0.32, 0.04);
          wallGroup.add(rock.group);
        }
        const shard = new THREE.Mesh(crystalShardGeo, crystalShardMat);
        shard.scale.set(0.7, 1.35, 0.7);
        shard.position.set(0.12, 0.42, -0.08);
        shard.rotation.set(0.2, variant, -0.22);
        shard.castShadow = true;
        wallGroup.add(shard);
      }

      scenery.add(wallGroup);
    }

    // 3. Upgrade retractable drawbridges with 3D sculpted wooden plank decks
    for (const holder of this.bridgeDeckHolders) {
      const plankDeck = worldAssets.instantiate('planks', { cloneMaterials: true });
      if (!plankDeck) continue;
      holder.fallbackPlanks.visible = false;
      plankDeck.group.scale.set(0.78, 1.35, 0.94);
      plankDeck.group.position.set(0, -0.04, 0);
      holder.bridge.group.add(plankDeck.group);

      const isTransparent = holder.bridge.currentOpacity < 0.99;
      for (const m of plankDeck.materials) {
        this.trackMat(m);
        m.transparent = isTransparent;
        m.opacity = holder.bridge.currentOpacity;
        holder.bridge.materials.push(m);
      }
    }

    // 4. Pushable boulders already use custom sculpted irregular round meshes (no square plinth override)

    // 5. Frame Goal Treasure Shrines with carved runic pillars & warm lanterns on water-facing corners
    for (const gp of this.goalPositions) {
      const gwx = this.gridToWorldX(gp.x);
      const gwz = this.gridToWorldZ(gp.y);
      const nW = isWaterAt(gp.x, gp.y - 1);
      const eW = isWaterAt(gp.x + 1, gp.y);
      const sW = isWaterAt(gp.x, gp.y + 1);
      const wW = isWaterAt(gp.x - 1, gp.y);

      const shrineCorners: { cx: number; cz: number; useLantern: boolean }[] = [];
      if (nW && wW) shrineCorners.push({ cx: -0.38, cz: -0.38, useLantern: true });
      if (nW && eW) shrineCorners.push({ cx: 0.38, cz: -0.38, useLantern: false });
      if (shrineCorners.length === 0) {
        if (sW && wW) shrineCorners.push({ cx: -0.38, cz: 0.38, useLantern: false });
        if (sW && eW) shrineCorners.push({ cx: 0.38, cz: 0.38, useLantern: true });
      }

      for (const sc of shrineCorners) {
        if (sc.useLantern) {
          const lant = worldAssets.instantiate('lantern');
          if (lant) {
            lant.group.scale.set(0.42, 0.38, 0.42);
            lant.group.position.set(gwx + sc.cx, 0.01, gwz + sc.cz);
            const orb = new THREE.Mesh(lanternGlowGeo, lanternGlowMat);
            orb.position.set(gwx + sc.cx, 0.47, gwz + sc.cz);
            scenery.add(lant.group);
            scenery.add(orb);
          }
        } else {
          const pil = worldAssets.instantiate('pillarStone');
          if (pil) {
            pil.group.scale.set(0.55, 0.48, 0.55);
            pil.group.position.set(gwx + sc.cx, 0.01, gwz + sc.cz);
            scenery.add(pil.group);
          }
        }
      }
    }

    // Helper: check minimum distance from any playable/bridge tile center
    const minDistToIsland = (wx: number, wz: number): number => {
      let best = Infinity;
      for (const c of solidCoords) {
        const d = Math.hypot(wx - c.wx, wz - c.wz);
        if (d < best) best = d;
      }
      return best;
    };

    // 6. Build Rich Organic Island Appendages Directly Fused to the Main Playable Structure!
    const attachedSpots: { wx: number; wz: number }[] = [];
    this.buildAttachedIslandTerrain(
      scenery,
      level,
      solidCoords,
      attachedSpots,
      rng,
      lanternGlowGeo,
      lanternGlowMat,
      crystalShardGeo
    );

    const minDistToAnyLand = (wx: number, wz: number): number => {
      let best = minDistToIsland(wx, wz);
      for (const s of attachedSpots) {
        const d = Math.hypot(wx - s.wx, wz - s.wz);
        if (d < best) best = d;
      }
      return best;
    };

    // 7. Cluster gentle floating lilypads & water reeds naturally near coasts (no random tiny lone rocks!)
    const clusterCount = level.biome === 'lagoon' ? 6 : 4;
    // Only scatter pond lily pads & cattails on freshwater biomes (Meadow & Lagoon) — never on open ocean biomes!
    const isFreshwaterBiome = level.biome === 'meadow' || level.biome === 'lagoon';
    let placedClusters = 0;
    for (let i = 0; isFreshwaterBiome && i < clusterCount * 4 && placedClusters < clusterCount; i++) {
      if (solidCoords.length === 0) break;
      const anchor = solidCoords[Math.floor(rng() * solidCoords.length)];
      const ang = rng() * Math.PI * 2;
      const dist = 1.15 + rng() * 1.15;
      const cx = anchor.wx + Math.cos(ang) * dist;
      const cz = anchor.wz + Math.sin(ang) * dist;

      if (minDistToAnyLand(cx, cz) < 0.98) continue;
      placedClusters++;

      const itemsInCluster = 2 + (rng() > 0.45 ? 1 : 0);
      for (let k = 0; k < itemsInCluster; k++) {
        const subAng = rng() * Math.PI * 2;
        const subDist = k === 0 ? 0 : 0.24 + rng() * 0.22;
        const fx = cx + Math.cos(subAng) * subDist;
        const fz = cz + Math.sin(subAng) * subDist;
        const floraPool: WorldModelKey[] = ['waterlilyA', 'waterlilyB', 'waterplantA', 'waterplantB'];
        const fKey = floraPool[Math.floor(rng() * floraPool.length)];
        const inst = worldAssets.instantiate(fKey);
        if (!inst) continue;

        const scale = 1.35 + rng() * 0.55;
        const baseY = -0.172;
        inst.group.scale.setScalar(scale);
        inst.group.position.set(fx, baseY, fz);
        inst.group.rotation.y = rng() * Math.PI * 2;
        scenery.add(inst.group);

        this.floatingFlora.push({
          group: inst.group,
          baseY,
          phase: rng() * Math.PI * 2,
        });
      }
    }

    // 8. Place ONLY 1 or 2 Distinct, Asymmetric Distant Sea Features (Zero Symmetrical Rings!)
    const islandRadius = Math.max(level.width, level.height) * 0.5;
    const scenarioType = Math.floor(rng() * 4);
    const primaryAng = rng() * Math.PI * 2;
    const distantFeatures: { ang: number; dist: number; kind: 'landmark' | 'rockReef' }[] = [];

    if (scenarioType === 0) {
      // Rock reef on one side + distinct scenic island on the opposite-diagonal side
      distantFeatures.push({ ang: primaryAng, dist: islandRadius + 3.4 + rng() * 0.9, kind: 'rockReef' });
      distantFeatures.push({
        ang: primaryAng + Math.PI * (0.82 + rng() * 0.36),
        dist: islandRadius + 4.3 + rng() * 1.2,
        kind: 'landmark',
      });
    } else if (scenarioType === 1) {
      // Single memorable landmark island off one flank
      distantFeatures.push({ ang: primaryAng, dist: islandRadius + 4.0 + rng() * 1.1, kind: 'landmark' });
    } else if (scenarioType === 2) {
      // Two asymmetric distant outcrops separated by ~115-155 deg
      distantFeatures.push({ ang: primaryAng, dist: islandRadius + 4.4 + rng() * 1.1, kind: 'landmark' });
      distantFeatures.push({
        ang: primaryAng + (rng() > 0.5 ? 1 : -1) * (2.0 + rng() * 0.7),
        dist: islandRadius + 3.2 + rng() * 0.8,
        kind: 'rockReef',
      });
    } else {
      // Open lagoon with 1-2 jagged coastal sea-stack reefs
      distantFeatures.push({ ang: primaryAng, dist: islandRadius + 3.2 + rng() * 0.9, kind: 'rockReef' });
      if (rng() > 0.35) {
        distantFeatures.push({
          ang: primaryAng + Math.PI * (0.7 + rng() * 0.55),
          dist: islandRadius + 4.5 + rng() * 1.0,
          kind: 'rockReef',
        });
      }
    }

    for (let i = 0; i < distantFeatures.length; i++) {
      const feat = distantFeatures[i];
      let d = feat.dist;
      let ix = Math.cos(feat.ang) * d;
      let iz = Math.sin(feat.ang) * d;
      let safety = 0;
      while (minDistToAnyLand(ix, iz) < 2.6 && safety < 5) {
        d += 0.65;
        ix = Math.cos(feat.ang) * d;
        iz = Math.sin(feat.ang) * d;
        safety++;
      }

      // Keep South-East foreground distant features as low rocky reefs so tall landmarks never occlude the map
      const safeKind: 'landmark' | 'rockReef' =
        feat.kind === 'landmark' && ix > 0.6 && iz > 0.6 ? 'rockReef' : feat.kind;

      this.buildDistantSeaFeature(
        scenery,
        level.biome,
        ix,
        iz,
        safeKind,
        i,
        rng,
        lanternGlowGeo,
        lanternGlowMat,
        crystalShardGeo,
        crystalShardMat
      );
    }

    // 9. Subtle drifting fluffy 3D clouds far around the outer horizon
    const cloudCount = 3;
    for (let i = 0; i < cloudCount; i++) {
      const cKey: WorldModelKey = i % 2 === 0 ? 'cloudBig' : 'cloudSmall';
      const cloudInst = worldAssets.instantiate(cKey, {
        castShadow: false,
        receiveShadow: false,
      });
      if (!cloudInst) continue;

      const cScale = 0.45 + rng() * 0.22;
      cloudInst.group.scale.setScalar(cScale);
      const baseAngle = primaryAng + (i / cloudCount) * Math.PI * 2 + rng() * 0.8;
      const radius = islandRadius + 7.2 + rng() * 2.2;
      const baseY = -0.95 + rng() * 1.25;
      cloudInst.group.rotation.y = rng() * Math.PI * 2;
      cloudInst.group.position.set(
        Math.cos(baseAngle) * radius,
        baseY,
        Math.sin(baseAngle) * radius * 0.88
      );
      scenery.add(cloudInst.group);

      this.cloudVisuals.push({
        group: cloudInst.group,
        baseAngle,
        radius,
        speed: 0.015 + rng() * 0.012,
        baseY,
        phase: rng() * Math.PI * 2,
      });
    }
  }

  /**
   * Builds lush, non-walkable rocky/grassy island shelves, cliffs, trees, wildflowers,
   * and medieval ruins DIRECTLY fused to the outer edges of the playable stone maze.
   * Tall props sit on the back/upper edges (North/West) so foreground tiles stay 100% unobstructed!
   */
  private buildAttachedIslandTerrain(
    parent: THREE.Group,
    level: LevelDef,
    solidCoords: { wx: number; wz: number }[],
    attachedSpots: { wx: number; wz: number }[],
    rng: () => number,
    lanternGlowGeo: THREE.BufferGeometry,
    lanternGlowMat: THREE.Material,
    crystalShardGeo: THREE.BufferGeometry
  ): void {
    const isPlayable = (gx: number, gy: number): boolean => {
      if (gx < 0 || gy < 0 || gx >= level.width || gy >= level.height) return false;
      const t = level.grid[gy][gx];
      return t.kind !== 'water' || t.bridgeChannel !== undefined;
    };

    const isNearBounceOrBridge = (gx: number, gy: number): boolean => {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = gx + dx;
          const ny = gy + dy;
          if (nx < 0 || ny < 0 || nx >= level.width || ny >= level.height) continue;
          const t = level.grid[ny][nx];
          if (t.kind === 'bounce' || t.bridgeChannel !== undefined) return true;
        }
      }
      return false;
    };

    // Exact camera-ray occlusion guard:
    // Angled camera looks from (+X, +Y, +Z) -> (-X, 0, -Z); Straight camera looks from (0, +Y, +Z) -> (0, 0, -Z).
    // Any tall prop at (gx, gy) sitting South, East, or South-East of ANY playable tile (px, py)
    // would sit in front of that tile and block the player's view (especially on L-shapes / U-shapes / spirals!).
    const wouldOccludePlayableTile = (gx: number, gy: number): boolean => {
      for (let py = 0; py < level.height; py++) {
        for (let px = 0; px < level.width; px++) {
          if (!isPlayable(px, py)) continue;
          const dx = gx - px; // > 0 means scenery is East (+X) of playable tile
          const dy = gy - py; // > 0 means scenery is South (+Z) of playable tile
          if (dx < -0.6 || dy < -0.6) continue;
          if (dx === 0 && dy === 0) return true;
          // Angled 3D camera ray cone (+X, +Z)
          if (dx <= 3.6 && dy <= 3.6 && Math.abs(dx - dy) <= 1.85) return true;
          // Straight camera ray cone (+Z)
          if (Math.abs(dx) <= 1.15 && dy > 0 && dy <= 3.6) return true;
        }
      }
      return false;
    };

    // Compute solid center to classify lobe directions & orient landmarks toward the maze
    let sumX = 0;
    let sumZ = 0;
    for (const c of solidCoords) {
      sumX += c.wx;
      sumZ += c.wz;
    }
    const centerX = solidCoords.length ? sumX / solidCoords.length : 0;
    const centerZ = solidCoords.length ? sumZ / solidCoords.length : 0;

    // Collect candidate water cells in a 2-tile outer halo around the playable structure
    interface CandidateCell {
      gx: number;
      gy: number;
      wx: number;
      wz: number;
      ring: 1 | 2;
      isBackEdge: boolean;
      score: number;
    }
    const candidates: CandidateCell[] = [];
    const pad = 2;

    // Randomize organic lobe direction per level so every level has a unique landmass shape!
    const lobeAng1 = rng() * Math.PI * 2;
    const lobeAng2 = lobeAng1 + 1.5 + rng() * 2.2;

    for (let gy = -pad; gy < level.height + pad; gy++) {
      for (let gx = -pad; gx < level.width + pad; gx++) {
        if (isPlayable(gx, gy)) continue;
        if (isNearBounceOrBridge(gx, gy)) continue;

        let minGridDist = Infinity;
        for (let sy = 0; sy < level.height; sy++) {
          for (let sx = 0; sx < level.width; sx++) {
            if (!isPlayable(sx, sy)) continue;
            const d = Math.hypot(gx - sx, gy - sy);
            if (d < minGridDist) minGridDist = d;
          }
        }
        if (minGridDist > 2.35) continue;

        const ring: 1 | 2 = minGridDist <= 1.45 ? 1 : 2;
        const wx = this.gridToWorldX(gx);
        const wz = this.gridToWorldZ(gy);
        const cellAng = Math.atan2(wz - centerZ, wx - centerX);
        const lobe1 = Math.max(0, Math.cos(cellAng - lobeAng1));
        const lobe2 = Math.max(0, Math.cos(cellAng - lobeAng2));
        // Only mark as safe back edge for tall trees/cliffs/landmarks if it NEVER occludes ANY playable tile!
        const isBackEdge = !wouldOccludePlayableTile(gx, gy);
        const score = (ring === 1 ? 0.55 : 0.2) + Math.max(lobe1, lobe2 * 0.85) * 0.75 + rng() * 0.45;

        candidates.push({ gx, gy, wx, wz, ring, isBackEdge, score });
      }
    }

    // Sort organically and select rich attached terrain cells (scaled naturally by island size!)
    candidates.sort((a, b) => b.score - a.score);
    const targetCells = Math.min(candidates.length, Math.max(7, Math.floor(solidCoords.length * 0.85) + 4));
    const placed: CandidateCell[] = [];
    let landmarkPlaced = false;
    let crabsPlaced = 0;
    const heroPropCounts = new Map<WorldModelKey, number>();
    const heroPropPositions: { key: WorldModelKey; wx: number; wz: number }[] = [];
    let starCrystalsPlaced = 0;

    const palette = BIOME_PALETTES[level.biome];

    for (const c of candidates) {
      if (placed.length >= targetCells) break;
      // Keep spacing natural so large KayKit hills don't violently Z-fight each other
      if (placed.some((p) => Math.hypot(p.wx - c.wx, p.wz - c.wz) < 0.92)) continue;
      placed.push(c);

      const jitterX = (rng() - 0.5) * 0.18;
      const jitterZ = (rng() - 0.5) * 0.18;
      const px = c.wx + jitterX;
      const pz = c.wz + jitterZ;
      attachedSpots.push({ wx: px, wz: pz });

      const group = new THREE.Group();
      group.position.set(px, -0.21, pz);
      parent.add(group);

      // Per-clump tonal variance around palette.cliff so adjacent rocks & green hills never look identical
      const varyCliffTint = (): number => {
        const base = new THREE.Color(palette.cliff);
        const hsl = { h: 0, s: 0, l: 0 };
        base.getHSL(hsl);
        hsl.h = (hsl.h + (rng() - 0.5) * 0.05 + 1) % 1;
        hsl.s = Math.max(0.05, Math.min(0.65, hsl.s + (rng() - 0.5) * 0.12));
        hsl.l = Math.max(0.28, Math.min(0.78, hsl.l + (rng() - 0.5) * 0.16));
        base.setHSL(hsl.h, hsl.s, hsl.l);
        return base.getHex();
      };

      const canPlaceHeroProp = (
        key: WorldModelKey,
        maxPerLevel: number,
        minSpacing = 2.6,
      ): boolean => {
        if ((heroPropCounts.get(key) ?? 0) >= maxPerLevel) return false;
        return !heroPropPositions.some(
          (p) => p.key === key && Math.hypot(p.wx - px, p.wz - pz) < minSpacing,
        );
      };
      const recordHeroProp = (key: WorldModelKey): void => {
        heroPropCounts.set(key, (heroPropCounts.get(key) ?? 0) + 1);
        heroPropPositions.push({ key, wx: px, wz: pz });
      };

      const addOnShelf = (
        key: WorldModelKey,
        ox: number,
        oy: number,
        oz: number,
        scale: number,
        rotY = rng() * Math.PI * 2,
        tint?: number
      ) => {
        const inst = worldAssets.instantiate(
          key,
          tint !== undefined ? { tintColor: tint, tintStrength: 0.36 } : undefined
        );
        if (!inst) return null;
        for (const m of inst.materials) this.trackMat(m);
        inst.group.scale.setScalar(scale);
        inst.group.position.set(ox, oy, oz);
        inst.group.rotation.y = rotY;
        group.add(inst.group);
        return inst.group;
      };

      // Choose shelf base: lush grassy hills on Meadow/Lagoon, rugged terraced cliffs on Autumn/Crystal
      const useTallBackFeature = c.isBackEdge && (c.ring === 2 || rng() < 0.58);

      if (level.biome === 'meadow' || level.biome === 'lagoon') {
        if (useTallBackFeature && !landmarkPlaced && rng() < 0.55) {
          landmarkPlaced = true;
          addOnShelf(rng() > 0.5 ? 'hillSingleA' : 'hillSingleB', 0, -0.02, 0, 1.18 + rng() * 0.18);
          const landmarkKey: WorldModelKey =
            level.biome === 'lagoon'
              ? rng() > 0.5
                ? 'kaykitShrine'
                : 'palmDetailedStraight'
              : (['towerBlue', 'wellBlue', 'windmillBlue'] as WorldModelKey[])[
                  Math.floor(rng() * 3)
                ];
          const lScale =
            landmarkKey === 'kaykitShrine'
              ? 0.58
              : landmarkKey === 'palmDetailedStraight'
                ? 0.54
                : landmarkKey === 'wellBlue'
                  ? 0.62
                  : 0.48;
          addOnShelf(landmarkKey, 0, 0.28, 0, lScale, Math.atan2(centerX - px, centerZ - pz));
          addOnShelf('flower1Clump', 0.34, 0.24, 0.2, 0.36);
        } else if (useTallBackFeature) {
          const backPool: WorldModelKey[] =
            level.biome === 'lagoon'
              ? ['hillsATrees', 'mountainBGrass', 'hillsBTrees']
              : ['hillsATrees', 'hillsBTrees', 'mountainAGrassTrees'];
          const bKey = backPool[Math.floor(rng() * backPool.length)];
          addOnShelf(bKey, 0, -0.04, 0, 0.72 + rng() * 0.22);
          if (rng() < 0.65) {
            addOnShelf('bushSmallFlowers', 0.36, 0.08, 0.28, 0.22);
          }
        } else {
          // Low front/flank grassy terrace or mossy boulder shelf (NEVER blocks playable tiles!)
          if (rng() < 0.65) {
            addOnShelf(rng() > 0.5 ? 'hillSingleA' : 'hillSingleB', 0, -0.04, 0, 0.96 + rng() * 0.24);
            const lowTop: WorldModelKey = (
              level.biome === 'lagoon'
                ? ['flower1Clump', 'grassSmall', 'rockSingleC', 'canoe', 'bushSmallFlowers']
                : ['flower1Clump', 'campfireStones', 'rockSingleC', 'grassSmall', 'barrel']
            )[Math.floor(rng() * 5)] as WorldModelKey;
            const s =
              lowTop === 'bushSmallFlowers'
                ? 0.34
                : lowTop === 'rockSingleC'
                  ? 0.85
                  : lowTop === 'barrel'
                    ? 0.78
                    : lowTop === 'campfireStones' || lowTop === 'canoe'
                      ? 0.42
                      : 0.36;
            addOnShelf(lowTop, (rng() - 0.5) * 0.16, 0.22, (rng() - 0.5) * 0.16, s);
          } else {
            addOnShelf(rng() > 0.5 ? 'rockWide' : 'rockSmall', 0, -0.08, 0, 0.58 + rng() * 0.2, rng() * Math.PI * 2, palette.cliff);
            addOnShelf('grassSmall', 0.14, 0.2, 0.1, 0.32);
          }
        }
      } else if (level.biome === 'autumn') {
        if (useTallBackFeature && !landmarkPlaced && rng() < 0.55) {
          landmarkPlaced = true;
          addOnShelf('hillSingleA', 0, -0.02, 0, 1.28);
          const autLandmark: WorldModelKey = (['wellBlue', 'windmillBlue', 'wallDoorwayRound'] as WorldModelKey[])[
            Math.floor(rng() * 3)
          ];
          addOnShelf(autLandmark, 0, 0.28, 0, autLandmark === 'wallDoorwayRound' ? 0.62 : 0.6, Math.atan2(centerX - px, centerZ - pz));
          const l = addOnShelf(rng() > 0.45 ? 'stoneLamp' : 'lantern', 0.36, 0.26, 0.2, 0.38);
          if (l) {
            const orb = new THREE.Mesh(lanternGlowGeo, lanternGlowMat);
            orb.position.set(0.36, 0.7, 0.2);
            group.add(orb);
          }
        } else if (useTallBackFeature) {
          const baseKey: WorldModelKey = rng() > 0.4 ? 'hillSingleA' : 'mountainBGrass';
          addOnShelf(baseKey, 0, -0.04, 0, baseKey === 'mountainBGrass' ? 0.74 : 1.18);
          const roll = rng();
          if (roll < 0.34) {
            addOnShelf('autumnPine', -0.1, baseKey === 'mountainBGrass' ? 0.46 : 0.24, -0.1, 0.44 + rng() * 0.12);
          } else if (roll < 0.66) {
            addOnShelf(rng() > 0.5 ? 'treeOakFall' : 'treeDetailedFall', -0.1, baseKey === 'mountainBGrass' ? 0.46 : 0.24, -0.1, 0.46 + rng() * 0.1);
          } else if (roll < 0.84) {
            // Nudge wide maple canopy slightly away from the maze (-X, -Z) so leaves never overhang adjacent tiles
            addOnShelf(
              'mapleTree',
              -0.14 + (rng() - 0.5) * 0.1,
              baseKey === 'mountainBGrass' ? 0.48 : 0.24,
              -0.14 + (rng() - 0.5) * 0.1,
              0.19 + rng() * 0.05
            );
          } else {
            addOnShelf('wallBroken', 0, 0.24, 0, 0.56);
            addOnShelf('barrel', -0.28, 0.24, 0.18, 0.85);
          }
        } else {
          // Cohesive low autumn terrace with wildflowers, acorns & stone lamps
          addOnShelf('hillSingleB', 0, -0.05, 0, 1.05 + rng() * 0.2);
          addOnShelf(rng() > 0.5 ? 'flower3Clump' : 'acorns', 0.12, 0.22, 0.08, 0.34);
          if (rng() < 0.45) {
            addOnShelf(rng() > 0.5 ? 'bushSmallFlowers' : 'stoneLamp', -0.24, 0.22, -0.1, 0.28);
          }
        }
      } else if (level.biome === 'oasis') {
        // Portal Oasis (Chapter 7): Strict 1-hero-prop-per-shelf rule (ZERO clipping, ZERO overhanging tents,
        // 100% textured & context-fitting desert oasis assets!)
        const warmSandStone = 0xdcc092;
        if (useTallBackFeature && !landmarkPlaced && rng() < 0.65) {
          landmarkPlaced = true;
          // Single centered solid stone landmark fitting cleanly inside the hex (NO fountain clipping!)
          addOnShelf('hillSingleA', 0, -0.02, 0, 1.26);
          const oasisLandmark: WorldModelKey = rng() > 0.45 ? 'kaykitShrine' : 'palmDetailedStraight';
          addOnShelf(
            oasisLandmark,
            0,
            0.28,
            0,
            oasisLandmark === 'kaykitShrine' ? 0.58 : 0.54,
            Math.atan2(centerX - px, centerZ - pz)
          );
        } else if (useTallBackFeature) {
          const styleRoll = rng();
          if (styleRoll < 0.48) {
            // Single lush 8-frond palm centered cleanly on a grassy oasis hill
            addOnShelf('hillSingleA', 0, -0.04, 0, 1.16 + rng() * 0.14);
            addOnShelf(rng() > 0.45 ? 'palmDetailedStraight' : 'palmBend', 0, 0.24, 0, 0.5);
          } else if (styleRoll < 0.78) {
            // Smooth weathered sandstone boulder with a single centered cactus
            addOnShelf(rng() > 0.5 ? 'rockLarge' : 'rockWide', 0, -0.08, 0, 0.72 + rng() * 0.16, rng() * Math.PI * 2, warmSandStone);
            addOnShelf('cactusTall', 0, 0.26, 0, 0.46);
          } else {
            // Sculpted desert crag with a single centered bent palm
            addOnShelf('rocksSandA', 0, -0.05, 0, 0.86 + rng() * 0.14, rng() * Math.PI * 2, varyCliffTint());
            addOnShelf('palmBend', 0, 0.28, 0, 0.44);
          }
        } else {
          // Varied low shoreline: smooth sandstone boulders or grassy oasis hills (1 clean centered detail each)
          const lowStyle = rng();
          if (lowStyle < 0.45) {
            addOnShelf(rng() > 0.5 ? 'rockWide' : 'rockSmall', 0, -0.08, 0, 0.64 + rng() * 0.16, rng() * Math.PI * 2, warmSandStone);
            if (crabsPlaced < 1 && rng() < 0.45) {
              crabsPlaced++;
              addOnShelf('crab', 0, 0.24, 0, 0.22, Math.atan2(centerX - px, centerZ - pz));
            } else {
              addOnShelf('cactusShort', 0, 0.22, 0, 0.38);
            }
          } else if (lowStyle < 0.8) {
            addOnShelf('hillSingleB', 0, -0.05, 0, 1.04 + rng() * 0.16);
            addOnShelf(rng() > 0.5 ? 'flower3Clump' : 'flower1Clump', 0, 0.23, 0, 0.36);
          } else {
            addOnShelf('rocksSandB', 0, -0.04, 0, 0.84 + rng() * 0.14, rng() * Math.PI * 2, varyCliffTint());
          }
        }
      } else if (level.biome === 'starlight') {
        // Starlight Sanctuary (Chapter 8 — Twin Totems): Strict 1-hero-prop-per-shelf & Anti-Monotony caps!
        // Blends grassy terraces, sculpted twilight boulders, pines, max 1 focal shrine/tower,
        // max 2 pillars, max 2 obelisks, max 2 lanterns, and only 2-3 rare crystal outcrops per level.
        const starPalette = [
          { color: 0x56cfe1, emissive: 0x0ea5e9 }, // Starlight Cyan
          { color: 0x818cf8, emissive: 0x4f46e5 }, // Twilight Indigo
          { color: 0xfde047, emissive: 0xca8a04 }, // Astral Gold
        ];
        const addStarCrystal = (cx: number, cy: number, cz: number, sc: number) => {
          const pick = starPalette[starCrystalsPlaced % starPalette.length];
          const cMat = this.trackMat(
            new THREE.MeshStandardMaterial({
              color: pick.color,
              emissive: pick.emissive,
              emissiveIntensity: 0.72,
              roughness: 0.16,
              metalness: 0.25,
            })
          );
          const count = 1 + (starCrystalsPlaced % 3); // varied 1, 2, or 3 shards so no two look identical
          for (let k = 0; k < count; k++) {
            const spire = new THREE.Mesh(crystalShardGeo, cMat);
            const hs = (k === 0 ? 1.75 : k === 1 ? 1.15 : 0.85) * sc;
            const ws = (k === 0 ? 0.78 : k === 1 ? 0.56 : 0.44) * sc;
            spire.scale.set(ws, hs, ws);
            const ang = (k / Math.max(1, count)) * Math.PI * 2 + rng() * 0.6;
            const rad = k === 0 ? 0 : 0.11;
            spire.position.set(cx + Math.cos(ang) * rad, cy + hs * 0.07, cz + Math.sin(ang) * rad);
            spire.rotation.set(k === 0 ? 0.05 : -0.24 + rng() * 0.2, rng() * Math.PI, k === 0 ? -0.04 : 0.22);
            spire.castShadow = true;
            group.add(spire);
          }
        };

        if (useTallBackFeature && !landmarkPlaced && rng() < 0.72) {
          // Single unique focal sanctuary landmark per level (never 2 shrines next to each other!)
          landmarkPlaced = true;
          addOnShelf('hillSingleA', 0, -0.02, 0, 1.24, rng() * Math.PI * 2, varyCliffTint());
          const starLandmark: WorldModelKey = rng() > 0.45 ? 'kaykitShrine' : 'towerBaseBlue';
          const sc = starLandmark === 'towerBaseBlue' ? 0.52 : 0.62;
          addOnShelf(starLandmark, 0, 0.26, 0, sc, Math.atan2(centerX - px, centerZ - pz));
        } else if (useTallBackFeature) {
          const backRoll = rng();
          if (backRoll < 0.34) {
            // Twilight evergreen pine on a grassy terrace
            addOnShelf('hillSingleA', 0, -0.04, 0, 1.1 + rng() * 0.14, rng() * Math.PI * 2, varyCliffTint());
            addOnShelf(rng() > 0.4 ? 'treePine' : 'treeSingleA', 0, 0.24, 0, 0.62 + rng() * 0.1);
          } else if (backRoll < 0.62 && canPlaceHeroProp('statueObelisk', 2, 2.8)) {
            // Ancient carved obelisk on a sculpted rocky crag (max 2 per level, well spaced)
            recordHeroProp('statueObelisk');
            addOnShelf('mountainC', 0, -0.05, 0, 0.9, rng() * Math.PI * 2, varyCliffTint());
            addOnShelf('statueObelisk', 0, 0.26, 0, 0.62, Math.atan2(centerX - px, centerZ - pz));
          } else if (backRoll < 0.82 && canPlaceHeroProp('lantern', 2, 2.8)) {
            // Warm glowing temple lantern on a weathered boulder shelf (max 2 per level)
            recordHeroProp('lantern');
            addOnShelf('rockLarge', 0, -0.08, 0, 0.78 + rng() * 0.14, rng() * Math.PI * 2, varyCliffTint());
            const lant = addOnShelf('lantern', 0, 0.28, 0, 0.44, Math.atan2(centerX - px, centerZ - pz));
            if (lant) {
              const orb = new THREE.Mesh(lanternGlowGeo, lanternGlowMat);
              orb.position.set(0, 0.74, 0);
              group.add(orb);
            }
          } else {
            // Clean sculpted twilight crag (natural negative space — zero clutter!)
            addOnShelf(rng() > 0.5 ? 'mountainC' : 'rockLarge', 0, -0.06, 0, 0.88 + rng() * 0.16, rng() * Math.PI * 2, varyCliffTint());
          }
        } else {
          // Varied low temple shore: blend 3 base silhouettes, strict 1 centered prop (or bare stone), rare crystals/pillars
          const lowRoll = rng();
          if (lowRoll < 0.3) {
            // Clean bare weathered boulder outcrop for visual breathing room
            addOnShelf(rng() > 0.5 ? 'rockWide' : 'rockSmall', 0, -0.08, 0, 0.68 + rng() * 0.18, rng() * Math.PI * 2, varyCliffTint());
          } else if (lowRoll < 0.52 && starCrystalsPlaced < 3) {
            // Rare luminous starlight crystal cluster (max 3 per level, sole hero prop on shelf!)
            starCrystalsPlaced++;
            addOnShelf(rng() > 0.5 ? 'rockWide' : 'hillSingleB', 0, -0.06, 0, 0.92 + rng() * 0.14, rng() * Math.PI * 2, varyCliffTint());
            addStarCrystal(0, 0.24, 0, 0.85);
          } else if (lowRoll < 0.7 && canPlaceHeroProp('pillarStone', 2, 2.8)) {
            // Single weathered stone pillar (capped at 2 per level, never adjacent!)
            recordHeroProp('pillarStone');
            addOnShelf('hillSingleB', 0, -0.05, 0, 1.04 + rng() * 0.14, rng() * Math.PI * 2, varyCliffTint());
            addOnShelf('pillarStone', 0, 0.22, 0, 0.48);
          } else if (lowRoll < 0.85) {
            // Sculpted rock outcrop on grassy terrace
            addOnShelf('hillSingleB', 0, -0.05, 0, 1.02 + rng() * 0.16, rng() * Math.PI * 2, varyCliffTint());
            addOnShelf('rockSingleD', 0, 0.2, 0, 0.68, rng() * Math.PI * 2, varyCliffTint());
          } else {
            // Soft twilight flora accent on grassy shelf
            addOnShelf('hillSingleB', 0, -0.05, 0, 1.02 + rng() * 0.16, rng() * Math.PI * 2, varyCliffTint());
            addOnShelf(rng() > 0.45 ? 'flower1Clump' : 'bushSmallFlowers', 0, 0.22, 0, rng() > 0.45 ? 0.38 : 0.24);
          }
        }
      } else if (level.biome === 'pirate') {
        // Pirate Cove (Chapter 9 — Twin Spirits): Strict 1-hero-prop-per-shelf & Anti-Monotony Guard!
        // Never place cannons/crates on jagged rocks (no clipping), never repeat wooden crates across hills!
        const coveStone = 0xc9b08a;
        if (useTallBackFeature && !landmarkPlaced && rng() < 0.68) {
          landmarkPlaced = true;
          addOnShelf('hillSingleA', 0, -0.02, 0, 1.24, rng() * Math.PI * 2, varyCliffTint());
          const pMark: WorldModelKey = rng() > 0.5 ? 'pirateWatchTower' : 'pirateDock';
          recordHeroProp(pMark);
          addOnShelf(pMark, 0, 0.33, 0, 0.52, Math.atan2(centerX - px, centerZ - pz));
        } else if (useTallBackFeature) {
          const pRoll = rng();
          if (pRoll < 0.48) {
            addOnShelf('hillSingleA', 0, -0.04, 0, 1.12 + rng() * 0.14, rng() * Math.PI * 2, varyCliffTint());
            addOnShelf(rng() > 0.5 ? 'palmBend' : 'palmDetailedStraight', 0, 0.31, 0, 0.48);
          } else if (pRoll < 0.68 && canPlaceHeroProp('flagPirate', 1, 3.0)) {
            // Single pirate pennant flag on flat grassy terrace (max 1 per level)
            recordHeroProp('flagPirate');
            addOnShelf('hillSingleA', 0, -0.04, 0, 1.1, rng() * Math.PI * 2, varyCliffTint());
            addOnShelf('flagPirate', 0, 0.33, 0, 0.52, Math.atan2(centerX - px, centerZ - pz));
          } else if (pRoll < 0.86) {
            // Sunlit sand-rock outcrop with single curved palm
            addOnShelf('rocksSandA', 0, -0.05, 0, 0.84, rng() * Math.PI * 2, varyCliffTint());
            addOnShelf('palmBend', 0, 0.28, 0, 0.44);
          } else {
            // Clean bare coastal crag for visual breathing room
            addOnShelf('rockLarge', 0, -0.08, 0, 0.78 + rng() * 0.14, rng() * Math.PI * 2, coveStone);
          }
        } else {
          // Varied low pirate shore: clean bare coastal boulders + flat grassy terraces with rare well-spaced props
          const lowRoll = rng();
          if (lowRoll < 0.4) {
            // Clean bare sculpted coastal boulders (zero cannons/crates clipping through spiky rocks!)
            const bKey: WorldModelKey = lowRoll < 0.16 ? 'rockWide' : lowRoll < 0.3 ? 'rockSmall' : 'rocksSandB';
            addOnShelf(bKey, 0, -0.07, 0, bKey === 'rocksSandB' ? 0.86 : 0.66 + rng() * 0.16, rng() * Math.PI * 2, bKey === 'rocksSandB' ? varyCliffTint() : coveStone);
          } else if (lowRoll < 0.62) {
            // Grassy cove terrace with natural tropical flowers/foliage (or clean open grass)
            addOnShelf('hillSingleB', 0, -0.05, 0, 1.04 + rng() * 0.14, rng() * Math.PI * 2, varyCliffTint());
            if (rng() < 0.65) {
              addOnShelf(rng() > 0.45 ? 'flower1Clump' : 'bushSmallFlowers', 0, 0.31, 0, rng() > 0.45 ? 0.38 : 0.24);
            }
          } else if (crabsPlaced < 1 && lowRoll < 0.75) {
            // At most 1 subtle crab perched cleanly on top of a flat cove terrace
            crabsPlaced++;
            addOnShelf('hillSingleB', 0, -0.05, 0, 1.04, rng() * Math.PI * 2, varyCliffTint());
            addOnShelf('crab', 0, 0.33, 0, 0.22, Math.atan2(centerX - px, centerZ - pz));
          } else if (canPlaceHeroProp('pirateBarrel', 2, 2.8)) {
            // Single weathered barrel resting cleanly ON TOP of flat grass (max 2 per level, well spaced)
            recordHeroProp('pirateBarrel');
            addOnShelf('hillSingleB', 0, -0.05, 0, 1.04 + rng() * 0.12, rng() * Math.PI * 2, varyCliffTint());
            addOnShelf('pirateBarrel', 0, 0.34, 0, 0.46, rng() * Math.PI * 2);
          } else if (canPlaceHeroProp('pirateCannon', 1, 3.2)) {
            // Single coastal cannon resting cleanly ON TOP of flat grass (max 1 per level, aimed seaward)
            recordHeroProp('pirateCannon');
            addOnShelf('hillSingleB', 0, -0.05, 0, 1.06, rng() * Math.PI * 2, varyCliffTint());
            addOnShelf('pirateCannon', 0, 0.34, 0, 0.46, Math.atan2(px - centerX, pz - centerZ));
          } else {
            // Fallback: clean bare sand-rock outcrop (never spam duplicate props!)
            addOnShelf('rocksSandB', 0, -0.06, 0, 0.84 + rng() * 0.14, rng() * Math.PI * 2, varyCliffTint());
          }
        }
      } else {
        // Crystal Ruins (Chapters 5 & 6): Lush, colorful multi-tiered sanctuary cliffs, vibrant crystal bouquets & ancient ruins!
        const crystalPalette = [
          { color: 0xc084fc, emissive: 0x9333ea }, // Amethyst Violet
          { color: 0x38bdf8, emissive: 0x0284c7 }, // Cerulean Sky
          { color: 0xf472b6, emissive: 0xdb2777 }, // Rose Quartz
          { color: 0xfbbf24, emissive: 0xd97706 }, // Sunlit Gold
        ];
        const addCrystalCluster = (cx: number, cy: number, cz: number, clusterScale: number) => {
          const pick = crystalPalette[Math.floor(rng() * crystalPalette.length)];
          const cMat = this.trackMat(
            new THREE.MeshStandardMaterial({
              color: pick.color,
              emissive: pick.emissive,
              emissiveIntensity: 0.65,
              roughness: 0.16,
              metalness: 0.25,
            })
          );
          for (let k = 0; k < 3; k++) {
            const spire = new THREE.Mesh(crystalShardGeo, cMat);
            const hScale = (k === 0 ? 1.85 : 1.15 + rng() * 0.45) * clusterScale;
            const wScale = (k === 0 ? 0.85 : 0.62) * clusterScale;
            spire.scale.set(wScale, hScale, wScale);
            const ang = (k / 3) * Math.PI * 2 + rng() * 0.6;
            const off = k === 0 ? 0 : 0.11 * clusterScale;
            spire.position.set(cx + Math.cos(ang) * off, cy + hScale * 0.07, cz + Math.sin(ang) * off);
            spire.rotation.set(
              k === 0 ? 0.06 : (rng() - 0.5) * 0.52,
              rng() * Math.PI,
              k === 0 ? -0.06 : (rng() - 0.5) * 0.52
            );
            spire.castShadow = true;
            group.add(spire);
          }
        };

        if (useTallBackFeature && !landmarkPlaced && rng() < 0.65) {
          landmarkPlaced = true;
          addOnShelf('hillSingleA', 0, -0.02, 0, 1.32, rng() * Math.PI * 2, palette.cliff);
          const crysLandmark: WorldModelKey = (['towerBlue', 'towerBaseBlue', 'kaykitShrine'] as WorldModelKey[])[
            Math.floor(rng() * 3)
          ];
          const ls = crysLandmark === 'kaykitShrine' ? 0.6 : 0.52;
          addOnShelf(crysLandmark, 0, 0.28, 0, ls, Math.atan2(centerX - px, centerZ - pz));
          const lant = addOnShelf('lantern', 0.36, 0.28, 0.2, 0.42);
          if (lant) {
            const orb = new THREE.Mesh(lanternGlowGeo, lanternGlowMat);
            orb.position.set(0.36, 0.76, 0.2);
            group.add(orb);
          }
          addCrystalCluster(-0.34, 0.3, 0.18, 1.05);
        } else if (useTallBackFeature) {
          // Dramatic cohesive cliff formation with per-rock tonal variance, moss tufts & stone debris
          const cliffKey: WorldModelKey = rng() > 0.42 ? 'mountainC' : 'mountainBGrass';
          addOnShelf(cliffKey, 0, -0.06, 0, 0.78 + rng() * 0.18, rng() * Math.PI * 2, varyCliffTint());
          addOnShelf('rockWide', 0.42, -0.1, 0.26, 0.55, rng() * Math.PI * 2, varyCliffTint());
          addCrystalCluster(-0.18, cliffKey === 'mountainC' ? 0.55 : 0.45, 0.12, 1.15);
          if (rng() < 0.6) {
            addOnShelf(rng() > 0.45 ? 'pillarStone' : 'statueObelisk', 0.24, 0.35, -0.14, 0.52);
          }
          // Moss tufts, wildflowers & small stone debris nestled into rock crevices
          addOnShelf('bushSmallFlowers', 0.38, 0.18, 0.28, 0.24);
          addOnShelf('grassSmall', -0.32, 0.26, 0.22, 0.36);
          addOnShelf(rng() > 0.5 ? 'rockSingleA' : 'rockSingleB', 0.18, 0.16, 0.36, 0.44, rng() * Math.PI * 2, varyCliffTint());
        } else {
          // Cohesive low crystal-garden cliff terrace (varied boulders + crystals + moss & debris)
          addOnShelf('hillSingleB', 0, -0.04, 0, 1.12 + rng() * 0.2, rng() * Math.PI * 2, varyCliffTint());
          addOnShelf('rockSmall', -0.34, -0.08, 0.18, 0.48, rng() * Math.PI * 2, varyCliffTint());
          addCrystalCluster(0.14, 0.24, 0.06, 0.92);
          addOnShelf(rng() > 0.45 ? 'flower1Clump' : 'bushSmallFlowers', -0.2, 0.22, -0.12, rng() > 0.45 ? 0.38 : 0.22);
          addOnShelf('grassSmall', 0.26, 0.2, -0.2, 0.34);
          if (rng() < 0.6) {
            addOnShelf('rockSingleB', -0.08, 0.21, 0.26, 0.38, rng() * Math.PI * 2, varyCliffTint());
          }
        }
      }
    }
  }

  /**
   * Builds a single distinct distant sea feature (either a jagged rock reef or a scenic landmark islet)
   * with NO artificial flat white ring halo around it.
   */
  private buildDistantSeaFeature(
    parent: THREE.Group,
    biome: BiomeTheme,
    ix: number,
    iz: number,
    kind: 'landmark' | 'rockReef',
    index: number,
    rng: () => number,
    lanternGlowGeo: THREE.BufferGeometry,
    lanternGlowMat: THREE.Material,
    crystalShardGeo: THREE.BufferGeometry,
    crystalShardMat: THREE.Material
  ): void {
    const islet = new THREE.Group();
    islet.position.set(ix, -0.22, iz);
    parent.add(islet);

    const palette = BIOME_PALETTES[biome];
    const addProp = (
      key: WorldModelKey,
      px: number,
      py: number,
      pz: number,
      scale: number,
      rotY = rng() * Math.PI * 2,
      tint?: number
    ): THREE.Group | null => {
      const inst = worldAssets.instantiate(
        key,
        tint !== undefined ? { tintColor: tint, tintStrength: 0.32 } : undefined
      );
      if (!inst) return null;
      for (const m of inst.materials) this.trackMat(m);
      inst.group.scale.setScalar(scale);
      inst.group.position.set(px, py, pz);
      inst.group.rotation.y = rotY;
      islet.add(inst.group);
      return inst.group;
    };

    if (kind === 'rockReef') {
      // Bold, cohesive multi-boulder sea-stack formation (tightly fused cliff clump!)
      addProp('rockLarge', 0, -0.08, 0, 0.92 + rng() * 0.22, rng() * Math.PI * 2, palette.cliff);
      addProp('rockWide', 0.52, -0.1, 0.22, 0.72 + rng() * 0.16, rng() * Math.PI * 2, palette.cliff);
      addProp('rockSmall', -0.46, -0.12, -0.18, 0.62 + rng() * 0.16, rng() * Math.PI * 2, palette.cliff);
      if (biome === 'crystal') {
        const cyanMat = this.trackMat(
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 0.7,
            roughness: 0.16,
            metalness: 0.25,
          })
        );
        for (let c = 0; c < 3; c++) {
          const crystal = new THREE.Mesh(crystalShardGeo, c === 0 ? crystalShardMat : cyanMat);
          const sc = c === 0 ? 1.25 : 0.88;
          crystal.scale.set(0.85 * sc, 2.2 * sc, 0.85 * sc);
          crystal.position.set((c - 1) * 0.24, 0.45, (c % 2 === 0 ? 1 : -1) * 0.14);
          crystal.rotation.set(0.18 * (c - 1), c * 1.1, -0.22);
          crystal.castShadow = true;
          islet.add(crystal);
        }
      } else if (biome === 'meadow' || biome === 'lagoon') {
        addProp('bushSmallFlowers', 0.18, 0.35, 0.12, 0.26);
        addProp('waterplantA', -0.78, 0.04, 0.35, 1.5);
        addProp('waterlilyB', 0.88, 0.045, -0.32, 1.45);
      } else {
        addProp('bushSmallFlowers', 0.18, 0.35, 0.12, 0.24);
      }
      return;
    }

    // Scenic distant landmark island (varied per biome)
    if (biome === 'meadow') {
      addProp('hillsATrees', 0, -0.06, 0, 1.05 + rng() * 0.18);
      addProp(index % 2 === 0 ? 'towerBlue' : 'windmillBlue', 0.18, 0.34, -0.1, 0.56, Math.atan2(-ix, -iz));
      addProp('rockSmall', -0.75, -0.12, 0.42, 0.48, rng() * Math.PI * 2, palette.cliff);
    } else if (biome === 'lagoon') {
      addProp('mountainBGrass', 0, -0.06, 0, 0.92 + rng() * 0.18);
      addProp(index % 2 === 0 ? 'palmBend' : 'wallDoorwayRound', -0.1, 0.36, 0.12, 0.56, Math.atan2(-ix, -iz));
      addProp('waterlilyA', 0.95, 0.045, 0.45, 1.6);
      addProp('waterlilyB', -0.92, 0.045, -0.38, 1.5);
    } else if (biome === 'autumn') {
      addProp('hillSingleA', 0, -0.06, 0, 1.45);
      addProp(index % 2 === 0 ? 'autumnPine' : 'treeOakFall', -0.12, 0.28, -0.08, 0.52);
      const lant = addProp('stoneLamp', 0.42, 0.28, 0.2, 0.42);
      if (lant) {
        const orb = new THREE.Mesh(lanternGlowGeo, lanternGlowMat);
        orb.position.set(0.42, 0.76, 0.2);
        islet.add(orb);
      }
      addProp('barrel', -0.4, 0.26, 0.28, 0.9);
    } else if (biome === 'oasis') {
      addProp('rocksSandA', 0, -0.06, 0, 1.15, rng() * Math.PI * 2, palette.cliff);
      addProp(index % 2 === 0 ? 'palmDetailedStraight' : 'kaykitShrine', 0.08, 0.24, -0.06, 0.56, Math.atan2(-ix, -iz));
      addProp('palmBend', -0.45, 0.2, 0.22, 0.48);
    } else if (biome === 'starlight') {
      addProp('mountainC', 0, -0.08, 0, 0.95, rng() * Math.PI * 2, palette.cliff);
      addProp(index % 2 === 0 ? 'statueRing' : 'kaykitShrine', 0, 0.34, 0, 0.72, Math.atan2(-ix, -iz));
      const lant = addProp('lantern', 0.44, 0.3, 0.22, 0.44);
      if (lant) {
        const orb = new THREE.Mesh(lanternGlowGeo, lanternGlowMat);
        orb.position.set(0.44, 0.78, 0.22);
        islet.add(orb);
      }
    } else if (biome === 'pirate') {
      // Iconic Pirate Ships moored offshore & weathered shipwrecks in the surrounding sea!
      if (index % 2 === 0) {
        addProp(rng() > 0.45 ? 'shipPirateMedium' : 'shipPirateSmall', 0, 0.04, 0, 0.42, Math.atan2(-ix, -iz) + 0.6);
      } else {
        addProp('rocksSandA', 0, -0.06, 0, 1.12);
        addProp(rng() > 0.5 ? 'shipWreck' : 'pirateWatchTower', 0.1, 0.16, 0, 0.44, Math.atan2(-ix, -iz));
        addProp('palmBend', -0.48, 0.18, 0.24, 0.46);
      }
    } else {
      addProp('mountainC', 0, -0.08, 0, 0.92);
      addProp('towerBaseBlue', 0, 0.42, 0, 0.55);
      for (let c = 0; c < 2; c++) {
        const crystal = new THREE.Mesh(crystalShardGeo, crystalShardMat);
        crystal.scale.set(0.9, 2.0, 0.9);
        crystal.position.set(c === 0 ? 0.52 : -0.48, 0.38, (c === 0 ? 1 : -1) * 0.22);
        crystal.rotation.set(0.2, c * 1.4, -0.2);
        crystal.castShadow = true;
        islet.add(crystal);
      }
    }
  }

  private replaceRigAppearance(unitRig: UnitRig): void {
    unitRig.visual.remove(unitRig.animal.root);
    unitRig.animal.dispose();
    const nextAnimal = buildAnimalCharacterRig(this.playerAppearance, {
      isTwin: unitRig.isTwin,
      showDirectionArrow: true,
    });
    unitRig.animal = nextAnimal;
    unitRig.visual.add(nextAnimal.root);
  }

  private createUnitRig(kind: 'player' | 'twin', initial: UnitState): UnitRig {
    const isTwin = kind === 'twin';
    const root = new THREE.Group();
    const visual = new THREE.Group();
    root.add(visual);

    const animal = buildAnimalCharacterRig(this.playerAppearance, {
      isTwin,
      showDirectionArrow: true,
    });
    visual.add(animal.root);

    const wx = this.gridToWorldX(initial.x);
    const wz = this.gridToWorldZ(initial.y);
    const yaw = dirToYaw(initial.dir);
    root.position.set(wx, initial.alive ? 0 : -0.26, wz);
    root.rotation.y = yaw;

    return {
      root,
      visual,
      animal,
      isTwin,
      currentX: wx,
      currentZ: wz,
      currentY: initial.alive ? 0 : -0.26,
      currentYaw: yaw,
      fromX: wx,
      fromZ: wz,
      fromBaseY: initial.alive ? 0 : -0.26,
      fromYaw: yaw,
      targetX: wx,
      targetZ: wz,
      targetYaw: yaw,
      pathPoints: null,
      leaped: false,
      teleported: false,
      bonkedWall: false,
      alive: initial.alive,
      reachedGoal: initial.reachedGoal,
    };
  }

  // ---------------------------------------------------------------------------
  // Unit Transition & Animation
  // ---------------------------------------------------------------------------

  private prepareUnitTransition(
    rig: UnitRig,
    unit: UnitState,
    durationMs: number
  ): void {
    const targetX = this.gridToWorldX(unit.x);
    const targetZ = this.gridToWorldZ(unit.y);
    const targetYaw = dirToYaw(unit.dir);

    rig.fromX = rig.currentX;
    rig.fromZ = rig.currentZ;
    rig.fromBaseY = rig.alive ? 0 : -0.26;
    rig.fromYaw = rig.currentYaw;
    rig.targetX = targetX;
    rig.targetZ = targetZ;
    rig.targetYaw = targetYaw;
    rig.leaped = Boolean(unit.leaped);
    rig.bonkedWall = Boolean(unit.bonkedWall);
    rig.alive = unit.alive;
    rig.reachedGoal = unit.reachedGoal;

    // Validate slidFrom path so rewind never replays stale forward slide paths
    rig.pathPoints = null;
    rig.teleported = false;

    const dx = targetX - rig.fromX;
    const dz = targetZ - rig.fromZ;
    const dist = Math.hypot(dx, dz);

    if (unit.slidFrom && unit.slidFrom.length > 0 && dist > 0.5) {
      const candidate: { x: number; z: number }[] = [{ x: rig.fromX, z: rig.fromZ }];
      let valid = true;
      for (const p of unit.slidFrom) {
        const px = this.gridToWorldX(p.x);
        const pz = this.gridToWorldZ(p.y);
        // Must lie monotonically on the axis segment from fromPos to targetPos
        const onX = Math.abs(px - rig.fromX) < 0.05 && Math.abs(targetX - rig.fromX) < 0.05;
        const onZ = Math.abs(pz - rig.fromZ) < 0.05 && Math.abs(targetZ - rig.fromZ) < 0.05;
        if (!onX && !onZ) {
          valid = false;
          break;
        }
        const dot = (px - rig.fromX) * dx + (pz - rig.fromZ) * dz;
        const maxDot = dx * dx + dz * dz;
        if (dot < -0.05 || dot > maxDot + 0.05) {
          valid = false;
          break;
        }
        const prev = candidate[candidate.length - 1];
        if (Math.hypot(px - prev.x, pz - prev.z) > 0.05) {
          candidate.push({ x: px, z: pz });
        }
      }
      if (valid) {
        const last = candidate[candidate.length - 1];
        if (Math.hypot(targetX - last.x, targetZ - last.z) > 0.05) {
          candidate.push({ x: targetX, z: targetZ });
        }
        if (candidate.length >= 2) {
          rig.pathPoints = candidate;
        }
      }
    }

    if (!rig.pathPoints && !rig.leaped && dist > 1.55) {
      rig.teleported = true;
    }

    if (durationMs <= 0) {
      rig.currentX = targetX;
      rig.currentZ = targetZ;
      rig.currentYaw = targetYaw;
      rig.currentY = unit.alive ? 0 : -0.26;
      rig.root.position.set(rig.currentX, rig.currentY, rig.currentZ);
      rig.root.rotation.y = rig.currentYaw;
      rig.visual.position.set(0, 0, 0);
      rig.visual.rotation.set(0, 0, 0);
      rig.visual.scale.set(1, 1, 1);
    }
  }

  private samplePolyline(
    pts: { x: number; z: number }[],
    t: number
  ): { x: number; z: number } {
    if (pts.length <= 1) return pts[0];
    const segCount = pts.length - 1;
    const scaled = Math.min(segCount - 0.0001, Math.max(0, t * segCount));
    const idx = Math.floor(scaled);
    const localT = scaled - idx;
    const a = pts[idx];
    const b = pts[idx + 1];
    return {
      x: a.x + (b.x - a.x) * localT,
      z: a.z + (b.z - a.z) * localT,
    };
  }

  private updateUnitAnimation(rig: UnitRig, rawT: number): void {
    const t = Math.min(1, Math.max(0, rawT));
    const eased = easeOutCubic(t);

    // Rotation interpolation (shortest angle)
    const yawDiff = shortestAngleDiff(rig.fromYaw, rig.targetYaw);
    rig.currentYaw = rig.fromYaw + yawDiff * eased;
    rig.root.rotation.y = rig.currentYaw;

    // Position interpolation
    const moveDist = Math.hypot(rig.targetX - rig.fromX, rig.targetZ - rig.fromZ);
    let arcY = 0;

    if (rig.teleported) {
      if (t < 0.45) {
        const sub = t / 0.45;
        rig.currentX = rig.fromX;
        rig.currentZ = rig.fromZ;
        const s = Math.max(0.01, 1 - sub);
        rig.visual.scale.set(s, 1 + sub * 0.6, s);
      } else {
        const sub = (t - 0.45) / 0.55;
        rig.currentX = rig.targetX;
        rig.currentZ = rig.targetZ;
        const s = Math.min(1, sub * 1.15);
        rig.visual.scale.set(s, s, s);
      }
    } else if (rig.pathPoints) {
      const pos = this.samplePolyline(rig.pathPoints, easeInOutQuad(t));
      rig.currentX = pos.x;
      rig.currentZ = pos.z;
      arcY = Math.sin(t * Math.PI) * 0.03;
      rig.visual.scale.set(1, 1, 1);
    } else {
      rig.currentX = rig.fromX + (rig.targetX - rig.fromX) * eased;
      rig.currentZ = rig.fromZ + (rig.targetZ - rig.fromZ) * eased;
      if (moveDist > 0.1) {
        const peak = rig.leaped ? 0.75 : 0.28;
        arcY = Math.sin(t * Math.PI) * peak;
      }
      rig.visual.scale.set(1, 1, 1);
    }

    // Wall bonk forward lunge + cartoon squash & stretch
    let lungeX = 0;
    let lungeZ = 0;
    if (rig.bonkedWall && t < 1) {
      const lungeEnvelope = t < 0.35 ? t / 0.35 : 1 - (t - 0.35) / 0.65;
      const forwardX = -Math.sin(rig.currentYaw);
      const forwardZ = -Math.cos(rig.currentYaw);
      const amt = lungeEnvelope * 0.18;
      lungeX = forwardX * amt;
      lungeZ = forwardZ * amt;

      const squash = Math.sin(t * Math.PI);
      rig.visual.scale.set(
        1 + 0.18 * squash,
        1 - 0.26 * squash,
        1 + 0.18 * squash
      );
    }

    // Alive vs hazard sink & dizzy wobble (supports smooth rewind out of water)
    const targetBaseY = rig.alive ? 0 : -0.26;
    const baseY = THREE.MathUtils.lerp(rig.fromBaseY, targetBaseY, easeInOutQuad(t));

    // Idle breathing bob / win celebration / dizzy wobble
    let idleBob = 0;
    let spinY = 0;
    let tiltX = 0;
    let tiltZ = 0;

    if (!rig.alive) {
      tiltX = 0.28;
      tiltZ = Math.sin(this.clockTime * 5.2) * 0.22;
      idleBob = Math.sin(this.clockTime * 3.2) * 0.025;
    } else if (this.gameStatus === 'won' && rig.reachedGoal && t >= 1) {
      const jumpWave = Math.abs(Math.sin(this.clockTime * 6.0));
      idleBob = jumpWave * 0.24;
      spinY = (this.clockTime * 3.2) % (Math.PI * 2);
      const stretch = 1 + jumpWave * 0.12;
      rig.visual.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
    } else if (t >= 1) {
      idleBob = Math.sin(this.clockTime * 3.4) * 0.022;
    }

    rig.currentY = baseY + arcY;
    rig.root.position.set(rig.currentX + lungeX, rig.currentY, rig.currentZ + lungeZ);
    rig.visual.position.set(0, idleBob, 0);
    rig.visual.rotation.set(tiltX, spinY, tiltZ);

    // Subtle lively species animations (walking stride, celebration wave, tail sway, head nod, ear twitch, blink)
    const phase = rig.isTwin ? 1.4 : 0;
    if (this.gameStatus === 'won' && rig.reachedGoal && t >= 1) {
      const waveOsc = Math.sin(this.clockTime * 10 + phase) * 0.35;
      rig.animal.leftArmGroup.rotation.set(0, 0, -1.85 + waveOsc);
      rig.animal.rightArmGroup.rotation.set(0, 0, 1.85 + waveOsc);
      rig.animal.leftLegGroup.rotation.set(0.25, 0, 0);
      rig.animal.rightLegGroup.rotation.set(-0.25, 0, 0);
    } else if (moveDist > 0.08 && t < 1) {
      if (rig.leaped) {
        const leapEnv = Math.sin(t * Math.PI);
        rig.animal.leftArmGroup.rotation.set(-0.55 * leapEnv, 0, -0.85 * leapEnv);
        rig.animal.rightArmGroup.rotation.set(-0.55 * leapEnv, 0, 0.85 * leapEnv);
        rig.animal.leftLegGroup.rotation.set(-0.5 * leapEnv, 0, 0);
        rig.animal.rightLegGroup.rotation.set(0.35 * leapEnv, 0, 0);
      } else {
        const stride = Math.sin(t * Math.PI * 2) * Math.sin(t * Math.PI);
        rig.animal.leftLegGroup.rotation.set(stride * 0.65, 0, 0);
        rig.animal.rightLegGroup.rotation.set(-stride * 0.65, 0, 0);
        rig.animal.leftArmGroup.rotation.set(-stride * 0.55, 0, 0);
        rig.animal.rightArmGroup.rotation.set(stride * 0.55, 0, 0);
      }
    } else {
      const armIdle = Math.sin(this.clockTime * 3.0 + phase) * 0.05;
      rig.animal.leftArmGroup.rotation.set(0, 0, armIdle);
      rig.animal.rightArmGroup.rotation.set(0, 0, -armIdle);
      rig.animal.leftLegGroup.rotation.set(0, 0, 0);
      rig.animal.rightLegGroup.rotation.set(0, 0, 0);
    }

    rig.animal.tailGroup.rotation.y = Math.sin(this.clockTime * 4.4 + phase) * 0.22;
    rig.animal.headGroup.rotation.z = Math.sin(this.clockTime * 2.1 + phase) * 0.035;
    const twitchCycle = (this.clockTime + phase) % 4.6;
    rig.animal.earsGroup.rotation.z =
      twitchCycle < 0.2 ? Math.sin((twitchCycle / 0.2) * Math.PI * 2) * 0.1 : 0;
    const blinkCycle = (this.clockTime + phase) % 3.6;
    const eyeScaleY = blinkCycle < 0.12 ? 0.15 : 1;
    for (const eye of rig.animal.eyeMeshes) {
      eye.scale.y = eyeScaleY;
    }

    rig.animal.updateAura?.(this.clockTime);
  }

  // ---------------------------------------------------------------------------
  // Camera Projection, Pan/Zoom & Framing
  // ---------------------------------------------------------------------------

  private cancelIntroGlide(): void {
    if (this.introGlideTimer !== null) {
      window.clearTimeout(this.introGlideTimer);
      this.introGlideTimer = null;
    }
  }

  private clampFocus(x: number, z: number): { x: number; z: number } {
    return {
      x: THREE.MathUtils.clamp(x, this.walkBounds.minX, this.walkBounds.maxX),
      z: THREE.MathUtils.clamp(z, this.walkBounds.minZ, this.walkBounds.maxZ),
    };
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.disposed) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on synthetic events
    }

    this.cancelIntroGlide();

    if (this.activePointers.size === 2) {
      const pts = Array.from(this.activePointers.values());
      this.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    } else {
      this.lastPinchDist = null;
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.disposed) return;
    const prev = this.activePointers.get(e.pointerId);
    if (!prev) return;

    const dxPx = e.clientX - prev.x;
    const dyPx = e.clientY - prev.y;
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.activePointers.size === 1) {
      if (dxPx === 0 && dyPx === 0) return;
      this.cancelIntroGlide();
      this.isUserPanning = true;

      const vpH = Math.max(1, this.container.clientHeight);
      const worldPerPx = (2 * this.currentOrthoHalfH) / vpH;
      const sinY = Math.sin(this.currentYaw);
      const cosY = Math.cos(this.currentYaw);
      const sinP = Math.max(0.25, Math.sin(this.currentPitch));

      const rightStep = -dxPx * worldPerPx;
      const upStep = (dyPx * worldPerPx) / sinP;

      const dX = rightStep * cosY - upStep * sinY;
      const dZ = -rightStep * sinY - upStep * cosY;

      this.focusTarget = this.clampFocus(
        this.focusTarget.x + dX,
        this.focusTarget.z + dZ
      );
    } else if (this.activePointers.size === 2) {
      this.cancelIntroGlide();
      const pts = Array.from(this.activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (this.lastPinchDist !== null && this.lastPinchDist > 5 && dist > 5) {
        const scale = this.lastPinchDist / dist;
        this.targetOrthoHalfH = THREE.MathUtils.clamp(
          this.targetOrthoHalfH * scale,
          MIN_HALF_H,
          MAX_HALF_H
        );
      }
      this.lastPinchDist = dist;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    try {
      if (this.renderer.domElement.hasPointerCapture(e.pointerId)) {
        this.renderer.domElement.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors if already released
    }
    if (this.activePointers.size < 2) {
      this.lastPinchDist = null;
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.disposed) return;
    e.preventDefault();
    this.cancelIntroGlide();
    const clampedDelta = Math.max(-150, Math.min(150, e.deltaY));
    const zoomFactor = Math.exp(clampedDelta * 0.0012);
    this.targetOrthoHalfH = THREE.MathUtils.clamp(
      this.targetOrthoHalfH * zoomFactor,
      MIN_HALF_H,
      MAX_HALF_H
    );
  };

  private applyCameraProjection(aspect: number, halfH: number): void {
    const halfW = halfH * aspect;
    const shiftY = this.currentVerticalOffsetRatio * halfH;
    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH - shiftY;
    this.camera.bottom = -halfH - shiftY;
    this.camera.updateProjectionMatrix();
  }

  private updateCameraTransform(snap: boolean): void {
    const target = CAMERA_PARAMS[this.cameraMode];
    if (snap) {
      this.currentYaw = target.yaw;
      this.currentPitch = target.pitch;
      this.currentOrthoHalfH = this.targetOrthoHalfH;
      this.currentFocus.x = this.focusTarget.x;
      this.currentFocus.z = this.focusTarget.z;
    }

    const sinY = Math.sin(this.currentYaw);
    const cosY = Math.cos(this.currentYaw);
    const lookX = this.currentFocus.x + sinY * DOCK_FRAMING_OFFSET;
    const lookZ = this.currentFocus.z + cosY * DOCK_FRAMING_OFFSET;

    const horiz = this.cameraDistance * Math.cos(this.currentPitch);
    const camY = this.cameraDistance * Math.sin(this.currentPitch);
    const camX = lookX + horiz * sinY;
    const camZ = lookZ + horiz * cosY;

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(lookX, 0, lookZ);

    this.sunLight.target.position.set(this.currentFocus.x, 0, this.currentFocus.z);
    this.sunLight.position.set(
      this.currentFocus.x + 7.5,
      13.5,
      this.currentFocus.z + 8.5
    );
    this.waterMesh.position.set(this.currentFocus.x, -0.18, this.currentFocus.z);
    (this.waterMat.uniforms.uViewDir.value as THREE.Vector3)
      .set(camX - lookX, camY, camZ - lookZ)
      .normalize();
  }

  // ---------------------------------------------------------------------------
  // Procedural Calm Water & Stone Tile Textures
  // ---------------------------------------------------------------------------

  /**
   * Generates a 100% seamless tiling 256x256 stylized water-detail texture:
   *  R = Voronoi cellular water-ripple web (Wind Waker / Tunic style)
   *  G = Smooth low-frequency organic wave-warp & wave-cap break mask
   *  B = Medium-frequency chop variation
   */
  private createWaterNormalTexture(): THREE.DataTexture {
    const size = 256;
    const data = new Uint8Array(size * size * 4);
    const rng = makeSeededRng(41983);

    // 7x7 tileable jittered Voronoi cell grid for clean organic water-web ridges
    const cells = 7;
    const ptsX = new Float32Array(cells * cells);
    const ptsY = new Float32Array(cells * cells);
    for (let cy = 0; cy < cells; cy++) {
      for (let cx = 0; cx < cells; cx++) {
        const idx = cy * cells + cx;
        ptsX[idx] = (cx + 0.16 + rng() * 0.68) / cells;
        ptsY[idx] = (cy + 0.16 + rng() * 0.68) / cells;
      }
    }

    // Periodic smooth noise harmonics for G (warp/break mask) and B (chop)
    const TWO_PI = Math.PI * 2;
    const gWaves = [
      { kx: 1, ky: 1, a: 0.36, p: rng() * TWO_PI },
      { kx: 2, ky: -1, a: 0.28, p: rng() * TWO_PI },
      { kx: -1, ky: 2, a: 0.24, p: rng() * TWO_PI },
      { kx: 3, ky: 1, a: 0.16, p: rng() * TWO_PI },
      { kx: -2, ky: -3, a: 0.14, p: rng() * TWO_PI },
    ];
    const bWaves = [
      { kx: 3, ky: -2, a: 0.34, p: rng() * TWO_PI },
      { kx: -4, ky: 2, a: 0.26, p: rng() * TWO_PI },
      { kx: 2, ky: 5, a: 0.22, p: rng() * TWO_PI },
      { kx: 5, ky: 3, a: 0.18, p: rng() * TWO_PI },
    ];

    for (let y = 0; y < size; y++) {
      const v = y / size;
      const cellY = Math.floor(v * cells);
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const cellX = Math.floor(u * cells);

        // Compute F1 & F2 Voronoi distances (toroidal wrap -> 100% seamless!)
        let d1 = 99;
        let d2 = 99;
        for (let oy = -1; oy <= 1; oy++) {
          const ny = (cellY + oy + cells) % cells;
          for (let ox = -1; ox <= 1; ox++) {
            const nx = (cellX + ox + cells) % cells;
            const pIdx = ny * cells + nx;
            let dx = ptsX[pIdx] - u;
            let dy = ptsY[pIdx] - v;
            if (dx > 0.5) dx -= 1;
            if (dx < -0.5) dx += 1;
            if (dy > 0.5) dy -= 1;
            if (dy < -0.5) dy += 1;
            const dist = Math.hypot(dx, dy) * cells;
            if (dist < d1) {
              d2 = d1;
              d1 = dist;
            } else if (dist < d2) {
              d2 = dist;
            }
          }
        }
        // Soft, gentle underwater ripple web (no sharp star-like constellation vertices)
        const edge = Math.max(0, Math.min(1, 1 - (d2 - d1) * 1.75));
        const rVal = Math.round(Math.pow(edge, 1.35) * 210);

        let gSum = 0;
        for (let i = 0; i < gWaves.length; i++) {
          const w = gWaves[i];
          gSum += w.a * Math.sin(TWO_PI * (w.kx * u + w.ky * v) + w.p);
        }
        const gVal = Math.round(Math.max(0, Math.min(1, gSum * 0.45 + 0.5)) * 255);

        let bSum = 0;
        for (let i = 0; i < bWaves.length; i++) {
          const w = bWaves[i];
          bSum += w.a * Math.sin(TWO_PI * (w.kx * u + w.ky * v) + w.p);
        }
        const bVal = Math.round(Math.max(0, Math.min(1, bSum * 0.48 + 0.5)) * 255);

        const idx = (y * size + x) * 4;
        data[idx] = rVal;
        data[idx + 1] = gVal;
        data[idx + 2] = bVal;
        data[idx + 3] = 255;
      }
    }

    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * Stylized matte-satin isometric ocean shader (Wind Waker / Tunic aesthetic):
   * Zero mirror gloss, clean directional rolling wave ridges, broken white wave-cap curls,
   * subtle drifting cellular water-web texture, and ultra-fast (1 draw call, 2 texture fetches).
   */
  private createOceanMaterial(
    palette: BiomePalette,
    waterTex: THREE.DataTexture
  ): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: {
        uScrollA: { value: new THREE.Vector2(0, 0) },
        uScrollB: { value: new THREE.Vector2(0, 0) },
        uPhases: { value: new THREE.Vector2(0, 0) },
        uWaterTex: { value: waterTex },
        uDeepColor: { value: new THREE.Color(palette.waterDeep) },
        uMidColor: { value: new THREE.Color(palette.waterMid) },
        uCrestColor: { value: new THREE.Color(palette.waterCrest) },
        uSkyColor: { value: new THREE.Color(palette.sky) },
        uSunColor: { value: new THREE.Color(palette.sunColor) },
        uFoamColor: { value: new THREE.Color(palette.foam) },
        uViewDir: { value: new THREE.Vector3(0.5, 0.72, 0.5).normalize() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec2 uScrollA;
        uniform vec2 uScrollB;
        uniform vec2 uPhases;
        uniform sampler2D uWaterTex;
        uniform vec3 uDeepColor;
        uniform vec3 uMidColor;
        uniform vec3 uCrestColor;
        uniform vec3 uFoamColor;
        varying vec3 vWorldPos;

        void main() {
          vec2 wp = vWorldPos.xz;

          // Prevailing ocean wave direction (rolling steadily from NW -> SE across the diorama)
          vec2 flow = vec2(0.74, 0.67);
          vec2 perp = vec2(-0.67, 0.74);

          // 2 fast texture lookups with CPU-wrapped high-precision scroll offsets (zero mobile fp16 stutter!)
          vec3 sA = texture2D(uWaterTex, wp * 0.165 - uScrollA).rgb;
          vec3 sB = texture2D(uWaterTex, wp * 0.240 - uScrollB + vec2(0.37, 0.61)).rgb;

          // Gentle organic curve so small waves bend naturally
          float curve = (sA.g - 0.5) * 1.15 + (sB.b - 0.5) * 0.45;
          float along = dot(wp, flow) + curve;
          float across = dot(wp, perp);

          // Smooth, calm rolling sea ripples using CPU-wrapped [0..2PI) phases
          float w1 = sin(along * 2.35 - uPhases.x);
          float w2 = sin(along * 1.65 + across * 0.28 - uPhases.y + 2.1);
          float waveBlend = w1 * 0.60 + w2 * 0.40;

          // Calm, matte depth variation between troughs and sunlit ripples
          float troughToRidge = smoothstep(-0.85, 0.85, waveBlend);
          vec3 col = mix(uDeepColor, uMidColor, 0.48 + 0.52 * troughToRidge);

          // Subtle soft aqua highlight on wave ridges (toned down, non-glossy)
          float ridgeLip = smoothstep(0.55, 0.96, waveBlend);
          col = mix(col, uCrestColor, ridgeLip * 0.20);

          // Very faint, soft underwater shimmer (pegged down so zero constellation artifacts)
          float web = smoothstep(0.50, 0.94, sA.r * 0.55 + sB.r * 0.45);
          col = mix(col, uCrestColor, web * 0.06);

          // Delicate, thin, occasional sea-foam ripple crests (small & matte, never puffy/glossy)
          float breakMask1 = smoothstep(0.58, 0.80, sA.g * 0.55 + sB.b * 0.45);
          float cap1 = smoothstep(0.92, 0.99, w1) * breakMask1;

          float breakMask2 = smoothstep(0.62, 0.84, sB.g * 0.58 + sA.b * 0.42);
          float cap2 = smoothstep(0.93, 0.995, w2) * breakMask2 * 0.72;

          float whiteCaps = clamp(cap1 * 0.36 + cap2 * 0.28, 0.0, 0.38);
          vec3 softFoam = mix(uCrestColor, uFoamColor, 0.58);
          col = mix(col, softFoam, whiteCaps);

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      depthWrite: true,
    });
  }

  private createWaterSwirlTexture(isSwirl: boolean): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, 128, 128);
    ctx.lineCap = 'round';

    if (isSwirl) {
      // Delicate dual-arm spiral swirl
      for (let arm = 0; arm < 2; arm++) {
        ctx.beginPath();
        const baseA = arm * Math.PI;
        for (let i = 0; i <= 48; i++) {
          const t = i / 48;
          const ang = baseA + t * Math.PI * 2.4;
          const r = 6 + t * 48;
          const x = 64 + Math.cos(ang) * r;
          const y = 64 + Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 3.2;
        ctx.stroke();
      }
    } else {
      // Soft concentric calm water ripple rings
      for (const [r, alpha, lw] of [
        [24, 0.55, 2.5],
        [44, 0.38, 2.2],
      ] as const) {
        ctx.beginPath();
        ctx.arc(64, 64, r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
        ctx.lineWidth = lw;
        ctx.stroke();
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createStoneTileTexture(variant: number): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    const rng = makeSeededRng(4011 + variant * 7919);

    // 1. Subtle per-variant base stone tone so neighboring tiles feel hand-laid & varied
    const baseTones = ['#faf6ee', '#f0e9dc', '#f5f0e5', '#eae3d5'];
    ctx.fillStyle = baseTones[variant % baseTones.length];
    ctx.fillRect(0, 0, 256, 256);

    // 2. Soft warm-to-cool surface lighting gradient + weathered edge AO
    const surfGrad = ctx.createLinearGradient(0, 0, 256, 256);
    surfGrad.addColorStop(0, 'rgba(255, 253, 246, 0.24)');
    surfGrad.addColorStop(0.55, 'rgba(220, 206, 184, 0.06)');
    surfGrad.addColorStop(1, 'rgba(110, 92, 68, 0.20)');
    ctx.fillStyle = surfGrad;
    ctx.fillRect(0, 0, 256, 256);

    // 3. Organic mineral blotches & weathered patches
    for (let i = 0; i < 24; i++) {
      const x = 14 + rng() * 228;
      const y = 14 + rng() * 228;
      const r = 10 + rng() * 28;
      const warmDark = rng() > 0.42;
      ctx.fillStyle = warmDark
        ? `rgba(116, 98, 76, ${0.06 + rng() * 0.08})`
        : `rgba(255, 252, 242, ${0.09 + rng() * 0.11})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Crisp sandstone grain, micro-pits & pale quartz speckles
    for (let i = 0; i < 650; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const r = 0.8 + rng() * 2.4;
      const dark = rng() > 0.42;
      ctx.fillStyle = dark
        ? `rgba(82, 68, 52, ${0.09 + rng() * 0.15})`
        : `rgba(255, 253, 245, ${0.14 + rng() * 0.18})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. 3D Chiseled Bevel Frame (sunlit top-left edge + deep shadowed bottom-right edge!)
    // Outer mortar shadow edge
    ctx.strokeStyle = 'rgba(58, 46, 34, 0.42)';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 246, 246);

    // Sunlit top & left bevel highlight
    ctx.beginPath();
    ctx.moveTo(12, 244);
    ctx.lineTo(12, 12);
    ctx.lineTo(244, 12);
    ctx.strokeStyle = 'rgba(255, 253, 244, 0.72)';
    ctx.lineWidth = 6;
    ctx.stroke();

    // Shadowed bottom & right bevel
    ctx.beginPath();
    ctx.moveTo(244, 12);
    ctx.lineTo(244, 244);
    ctx.lineTo(12, 244);
    ctx.strokeStyle = 'rgba(78, 62, 44, 0.44)';
    ctx.lineWidth = 7;
    ctx.stroke();

    // Subtle carved inner stone groove
    ctx.strokeStyle = 'rgba(92, 76, 56, 0.18)';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(20, 20, 216, 216);

    // 6. Subtle chipped edge notches (2-3 per tile) for hand-hewn sandstone character
    const chipCount = 2 + (variant % 2);
    for (let ch = 0; ch < chipCount; ch++) {
      const side = Math.floor(rng() * 4);
      const pos = 38 + rng() * 180;
      const cx = side === 0 ? 12 : side === 1 ? 244 : pos;
      const cy = side === 2 ? 12 : side === 3 ? 244 : pos;
      ctx.fillStyle = 'rgba(72, 58, 42, 0.36)';
      ctx.beginPath();
      ctx.arc(cx, cy, 4 + rng() * 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. Carved hairline stone cracks (with tiny sunlit rim beside the dark fissure!)
    if (variant >= 1) {
      const drawCrack = (startX: number, startY: number, dirX: number, dirY: number, segs: number) => {
        const pts: [number, number][] = [[startX, startY]];
        let cx = startX;
        let cy = startY;
        for (let s = 0; s < segs; s++) {
          cx += dirX * (14 + rng() * 12) + (rng() - 0.5) * 16;
          cy += dirY * (14 + rng() * 12) + (rng() - 0.5) * 16;
          pts.push([cx, cy]);
        }
        // Subtle sunlit highlight rim next to the crack
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(255, 252, 242, 0.50)';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px + 1.4, py + 1.4) : ctx.lineTo(px + 1.4, py + 1.4)));
        ctx.stroke();

        // Deep carved fissure
        ctx.strokeStyle = 'rgba(66, 52, 38, 0.52)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
        ctx.stroke();

        // Small forked hairline branch mid-crack
        if (pts.length >= 3) {
          const [bx, by] = pts[2];
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = 'rgba(66, 52, 38, 0.38)';
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + (rng() - 0.5) * 28, by + (rng() - 0.5) * 28);
          ctx.stroke();
        }
        ctx.restore();
      };

      if (variant === 1) {
        drawCrack(14, 48 + rng() * 40, 1, 0.55, 4);
      } else if (variant === 2) {
        drawCrack(242, 160 + rng() * 40, -1, -0.45, 3);
      } else {
        drawCrack(60 + rng() * 40, 14, 0.45, 1, 4);
        drawCrack(242, 70 + rng() * 40, -0.85, 0.4, 3);
      }
    }

    // 8. Tiny speckled gravel/debris flecks near tile edges
    const debrisCount = variant === 0 ? 10 : 18;
    for (let d = 0; d < debrisCount; d++) {
      const edge = Math.floor(rng() * 4);
      const along = 22 + rng() * 212;
      const dx = edge === 0 ? 18 + rng() * 18 : edge === 1 ? 220 + rng() * 18 : along;
      const dy = edge === 2 ? 18 + rng() * 18 : edge === 3 ? 220 + rng() * 18 : along;
      ctx.fillStyle = `rgba(78, 64, 48, ${0.22 + rng() * 0.18})`;
      ctx.beginPath();
      ctx.arc(dx, dy, 1.3 + rng() * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  // ---------------------------------------------------------------------------
  // Main 60fps Render Loop
  // ---------------------------------------------------------------------------

  private startLoop(): void {
    const tick = (now: number) => {
      if (this.disposed) return;
      const dt = Math.min(0.05, Math.max(0, (now - this.lastFrameMs) / 1000));
      this.lastFrameMs = now;
      this.clockTime += dt;

      this.updateFrame(dt);
      this.renderer.render(this.scene, this.camera);

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private updateFrame(dt: number): void {
    // 1. Smoothly lerp camera angle, zoom, and damped focus target
    const camTarget = CAMERA_PARAMS[this.cameraMode];
    const camLerp = 1 - Math.exp(-dt * 10);
    const focusLerp = 1 - Math.exp(-dt * 8);
    const needsCamUpdate =
      Math.abs(this.currentYaw - camTarget.yaw) > 0.0005 ||
      Math.abs(this.currentPitch - camTarget.pitch) > 0.0005 ||
      Math.abs(this.currentOrthoHalfH - this.targetOrthoHalfH) > 0.0005 ||
      Math.abs(this.currentVerticalOffsetRatio - this.targetVerticalOffsetRatio) > 0.0005 ||
      Math.abs(this.currentFocus.x - this.focusTarget.x) > 0.0005 ||
      Math.abs(this.currentFocus.z - this.focusTarget.z) > 0.0005;

    if (needsCamUpdate) {
      this.currentYaw += (camTarget.yaw - this.currentYaw) * camLerp;
      this.currentPitch += (camTarget.pitch - this.currentPitch) * camLerp;
      this.currentOrthoHalfH += (this.targetOrthoHalfH - this.currentOrthoHalfH) * camLerp;
      this.currentVerticalOffsetRatio +=
        (this.targetVerticalOffsetRatio - this.currentVerticalOffsetRatio) * camLerp;
      this.currentFocus.x += (this.focusTarget.x - this.currentFocus.x) * focusLerp;
      this.currentFocus.z += (this.focusTarget.z - this.currentFocus.z) * focusLerp;

      const width = Math.max(1, this.container.clientWidth);
      const height = Math.max(1, this.container.clientHeight);
      this.applyCameraProjection(width / height, this.currentOrthoHalfH);
      this.updateCameraTransform(false);
    }

    // 2. Ambient shoreline foam gentle pulse + calm water caustic drift, fading swirls, flora & clouds
    const foamPulse = 0.5 + 0.5 * Math.sin(this.clockTime * 2.6);
    this.foamMat.opacity = 0.72 + foamPulse * 0.22;
    const foamScaleXZ = 1 + (foamPulse - 0.5) * 0.008;
    this.foamGroup.scale.set(foamScaleXZ, 1, foamScaleXZ);

    // Pre-wrap ocean UV scrolls [0..1) and wave phases [0..2PI) in 64-bit JS so mobile GPUs stay silky smooth
    const ct = this.clockTime;
    const TWO_PI = Math.PI * 2;
    (this.waterMat.uniforms.uScrollA.value as THREE.Vector2).set(
      (0.74 * ct * 0.028) % 1,
      (0.67 * ct * 0.028) % 1
    );
    (this.waterMat.uniforms.uScrollB.value as THREE.Vector2).set(
      ((0.74 * 0.019 + 0.67 * 0.008) * ct) % 1,
      ((0.67 * 0.019 - 0.74 * 0.008) * ct) % 1
    );
    (this.waterMat.uniforms.uPhases.value as THREE.Vector2).set(
      (ct * 1.15) % TWO_PI,
      (ct * 0.84) % TWO_PI
    );

    for (const flora of this.floatingFlora) {
      flora.group.position.y = flora.baseY + Math.sin(this.clockTime * 2.1 + flora.phase) * 0.018;
      flora.group.rotation.z = Math.sin(this.clockTime * 1.6 + flora.phase) * 0.03;
    }

    for (const cloud of this.cloudVisuals) {
      const ang = cloud.baseAngle + this.clockTime * cloud.speed;
      cloud.group.position.x = Math.cos(ang) * cloud.radius;
      cloud.group.position.z = Math.sin(ang) * cloud.radius * 0.88;
      cloud.group.position.y = cloud.baseY + Math.sin(this.clockTime * 0.8 + cloud.phase) * 0.14;
    }

    // 3. Goal treasure chests gentle idle breath & celebratory bounce when reached
    for (let i = 0; i < this.goalCrystals.length; i++) {
      const chest = this.goalCrystals[i];
      const goalPt = this.goalPositions[i];
      const occupied =
        goalPt &&
        ((this.playerRig &&
          this.playerRig.alive &&
          Math.abs(this.playerRig.currentX - this.gridToWorldX(goalPt.x)) < 0.35 &&
          Math.abs(this.playerRig.currentZ - this.gridToWorldZ(goalPt.y)) < 0.35) ||
          (this.twinRig &&
            this.twinRig.alive &&
            Math.abs(this.twinRig.currentX - this.gridToWorldX(goalPt.x)) < 0.35 &&
            Math.abs(this.twinRig.currentZ - this.gridToWorldZ(goalPt.y)) < 0.35));
      const targetY = occupied ? 0.56 + Math.abs(Math.sin(this.clockTime * 5)) * 0.08 : 0.05;
      chest.position.y += (targetY - chest.position.y) * (1 - Math.exp(-dt * 10));
      const pulse = 1 + Math.sin(this.clockTime * 2.6 + i) * 0.025;
      chest.scale.set(pulse, 1 / pulse, pulse);

      const glow = this.goalGlowVisuals[i];
      if (glow) {
        const gPulse = 0.5 + 0.5 * Math.sin(this.clockTime * 3.2 + i * 1.1);
        glow.seamMat.emissiveIntensity = 0.65 + gPulse * 0.7;

        for (const sp of glow.sparkles) {
          const twinkle = Math.max(0, Math.sin(this.clockTime * sp.speed + sp.phase));
          const sharpTwinkle = twinkle * twinkle;
          const sc = 0.03 + sharpTwinkle * sp.maxScale;
          sp.sprite.scale.set(sc, sc, 1);
          sp.sprite.position.set(
            sp.baseX,
            sp.baseY + Math.sin(this.clockTime * 1.8 + sp.phase) * 0.035,
            sp.baseZ
          );
          (sp.sprite.material as THREE.SpriteMaterial).opacity = 0.12 + sharpTwinkle * 0.88;
        }
      }
    }

    // 4. Gold/Violet Portal energy fluctuations & counter-rotating vortex
    for (let i = 0; i < this.portalTiles.length; i++) {
      const p = this.portalTiles[i];
      const t = this.clockTime + p.phase;
      p.orbitGroup.rotation.y = t * 2.1;
      p.orbitGroup.position.y = 0.11 + Math.sin(t * 2.8) * 0.025;
      p.outerRing.rotation.y = t * 0.9;
      const outerBreath = 1 + Math.sin(t * 3.4) * 0.045;
      p.outerRing.scale.set(outerBreath, 1 + Math.cos(t * 4.2) * 0.12, outerBreath);
      p.innerRing.rotation.y = -t * 1.7;
      const innerBreath = 1 + Math.cos(t * 4.0) * 0.06;
      p.innerRing.scale.set(innerBreath, 1, innerBreath);
      p.vortexDisc.rotation.y = t * 1.35;
    }

    // 5. Bonus gem(s) hover, spin & collect/rewind/bridge-emerge pop
    const popLerp = 1 - Math.exp(-dt * 14);
    for (const gem of this.bonusGems) {
      if (gem.delayRemaining > 0) {
        gem.delayRemaining = Math.max(0, gem.delayRemaining - dt);
      } else {
        gem.scale += (gem.targetScale - gem.scale) * popLerp;
      }
      gem.group.scale.setScalar(Math.max(0, gem.scale));
      gem.group.visible = gem.scale > 0.02;
      gem.group.position.y = 0.42 + Math.sin(this.clockTime * 3.1 + gem.phase) * 0.07;
      gem.group.rotation.y = this.clockTime * 1.8 + gem.phase;
    }

    // 6. Advance snapshot transition timer
    let t = 1;
    if (this.transitionDuration > 0 && this.transitionElapsed < 1) {
      this.transitionElapsed = Math.min(
        1,
        this.transitionElapsed + dt / this.transitionDuration
      );
      t = this.transitionElapsed;
    }

    // 7. Pressure switches gradual weighted mechanical descent & glow + delayed bridge activation
    const envLerp = 1 - Math.exp(-dt * 12);
    const switchLerp = 1 - Math.exp(-dt * 9.5);
    for (const sw of this.switchTiles) {
      if (sw.delayRemaining > 0) {
        sw.delayRemaining = Math.max(0, sw.delayRemaining - dt);
        continue;
      }
      sw.currentY += (sw.targetY - sw.currentY) * switchLerp;
      sw.padGroup.position.y = sw.currentY;
      const targetGlow = sw.isPressed ? 0.78 : 0.22;
      sw.padMat.emissiveIntensity += (targetGlow - sw.padMat.emissiveIntensity) * switchLerp;
    }

    for (const bridge of this.bridgeTiles) {
      if (bridge.delayRemaining > 0) {
        bridge.delayRemaining = Math.max(0, bridge.delayRemaining - dt);
        continue;
      }
      bridge.currentY += (bridge.targetY - bridge.currentY) * envLerp;
      bridge.currentOpacity += (bridge.targetOpacity - bridge.currentOpacity) * envLerp;
      bridge.group.position.y = bridge.currentY;
      const isTransparent = bridge.currentOpacity < 0.99;
      for (const mat of bridge.materials) {
        if (mat.transparent !== isTransparent) {
          mat.transparent = isTransparent;
          mat.needsUpdate = true;
        }
        mat.opacity = bridge.currentOpacity;
      }
    }

    // 8. Cracked stones: nervous micro-tremble when stood on; brief dramatic shatter + splash on collapse!
    for (const crumble of this.crumbleTiles) {
      if (!crumble.crumbled) {
        if (crumble.occupied) {
          const wobX = Math.sin(this.clockTime * 38) * 0.014;
          const wobZ = Math.cos(this.clockTime * 44) * 0.014;
          crumble.group.position.set(crumble.wx + wobX, -0.012, crumble.wz + wobZ);
        } else {
          crumble.group.position.set(crumble.wx, 0, crumble.wz);
        }
        continue;
      }

      if (crumble.collapseAge > 0 && crumble.collapseAge < 0.56) {
        crumble.collapseAge += dt;
        const a = crumble.collapseAge;
        const p = Math.min(1, a / 0.54);

        // Support drops rapidly beneath the sea
        crumble.supportMesh.position.y = -0.36 - a * a * 4.8;
        if (a > 0.26) crumble.supportMesh.visible = false;

        // 4 stone quadrant chunks break apart, tilt outward, and tumble into the water
        for (const ch of crumble.chunks) {
          ch.mesh.position.set(
            ch.baseX + ch.vx * a * 0.48,
            -0.12 - 0.5 * 8.8 * a * a,
            ch.baseZ + ch.vz * a * 0.48
          );
          ch.mesh.rotation.set(ch.rotSpeedX * a, 0, ch.rotSpeedZ * a);
          if (ch.mesh.position.y < -0.58) ch.mesh.visible = false;
        }

        // Expanding water splash ring right on the sea surface
        const ringScale = 0.35 + p * 1.85;
        crumble.splashRing.scale.set(ringScale, ringScale, 1);
        crumble.splashRingMat.opacity = Math.max(0, (1 - p) * 0.85);

        // 6 water-foam droplets arching up and splashing back down
        crumble.dropletMat.opacity = Math.max(0, 1 - p * 1.15);
        for (const dr of crumble.droplets) {
          const dy = -0.14 + dr.vy * a - 0.5 * 9.6 * a * a;
          dr.mesh.position.set(dr.vx * a, dy, dr.vz * a);
          dr.mesh.visible = dy > -0.22 && p < 0.92;
        }

        if (a >= 0.54) {
          crumble.group.visible = false;
        }
      }
    }

    // 9. Bounce pad helical spring squash-and-stretch oscillation
    for (const bTile of this.bounceTiles) {
      if (bTile.bouncePulse > 0.001) {
        bTile.bouncePulse = Math.max(0, bTile.bouncePulse - dt * 3.2);
        const osc = Math.sin(bTile.bouncePulse * Math.PI * 3.0) * bTile.bouncePulse;
        bTile.springGroup.scale.set(1 - osc * 0.12, 1 + osc * 0.42, 1 - osc * 0.12);
      } else {
        bTile.springGroup.scale.set(1, 1, 1);
      }
    }

    // 9b. Shifting runes: dual-color orbiting neon energy ring + orbiting sparks + 180-deg coin-flip
    const shiftPhase = (this.clockTime * 2.4) % (Math.PI * 2);
    for (const sig of this.signalTiles) {
      if (!sig.autoFlip) continue;
      if (sig.ringMat) {
        sig.ringMat.uniforms.uPhase.value = shiftPhase;
      }
      if (sig.sparks) {
        for (const sp of sig.sparks) {
          const a = shiftPhase + sp.offset;
          const c = Math.cos(a);
          const s = Math.sin(a);
          // Project angle onto a rounded square perimeter (half-extent 0.44)
          const m = Math.max(Math.abs(c), Math.abs(s), 0.001);
          const sx = (c / m) * 0.43;
          const sz = (s / m) * 0.43;
          sp.mesh.position.set(sx, 0.055 + Math.sin(this.clockTime * 5 + sp.offset) * 0.015, sz);
          sp.mesh.rotation.y = this.clockTime * 3.5 + sp.offset;
        }
      }
      if (sig.flipAge > 0) {
        sig.flipAge += dt;
        const dur = 0.36;
        const p = Math.min(1, sig.flipAge / dur);
        // Hop upward and flip 180 deg like a stone coin; swap rune color at midpoint
        sig.platePivot.position.y = Math.sin(p * Math.PI) * 0.24;
        sig.platePivot.rotation.x = p < 0.5 ? p * Math.PI : (p - 1.0) * Math.PI;
        if (p >= 0.5 && sig.pendingSignal) {
          sig.currentSignal = sig.pendingSignal;
          sig.pendingSignal = undefined;
          for (const color of ['amber', 'coral', 'sky'] as SignalColor[]) {
            sig.meshes[color].visible = sig.currentSignal === color;
          }
          this.syncShiftingRingColors(sig, sig.currentSignal);
        }
        if (sig.burstMotes && sig.burstMat) {
          sig.burstMat.opacity = Math.max(0, 1 - p * 1.15);
          for (const bm of sig.burstMotes) {
            const by = 0.05 + bm.vy * sig.flipAge - 0.5 * 6.5 * sig.flipAge * sig.flipAge;
            bm.mesh.position.set(bm.vx * sig.flipAge, Math.max(0.02, by), bm.vz * sig.flipAge);
            bm.mesh.rotation.y = sig.flipAge * 6;
            bm.mesh.visible = p < 0.92;
          }
        }
        if (p >= 1) {
          sig.flipAge = 0;
          sig.platePivot.position.y = 0;
          sig.platePivot.rotation.x = 0;
          if (sig.burstMotes) {
            for (const bm of sig.burstMotes) bm.mesh.visible = false;
          }
        }
      }
    }

    // 9b. Pit socket subtle pulse & filled stepping-stone settle
    for (const pit of this.pitTiles) {
      if (!pit.filled) {
        pit.fillAnim = Math.max(0, pit.fillAnim - dt * 5);
        pit.socketRing.visible = true;
        pit.socketRingMat.opacity = 0.42 + Math.sin(this.clockTime * 3.0 + pit.x * 1.1 + pit.y) * 0.16;
        pit.filledCap.visible = pit.fillAnim > 0.02;
        if (pit.filledCap.visible) {
          pit.filledCap.scale.setScalar(Math.max(0.01, pit.fillAnim));
        }
      } else {
        // Wait until boulder has finished rolling over the pit before settling the flush cap
        const targetFill = t >= 0.55 ? Math.min(1, (t - 0.55) / 0.45) : pit.fillAnim;
        pit.fillAnim = Math.min(1, Math.max(pit.fillAnim, targetFill));
        pit.socketRing.visible = pit.fillAnim < 0.35;
        pit.filledCap.visible = pit.fillAnim > 0.02;
        const capEase = easeOutCubic(pit.fillAnim);
        pit.filledCap.scale.set(0.88 + capEase * 0.12, capEase, 0.88 + capEase * 0.12);
      }
    }

    // 10. Movable round boulders roll smoothly in the direction pushed (and drop snugly into pits!)
    const blockEase = easeInOutQuad(t);
    for (const block of this.blockVisuals) {
      const prevX = block.currentX;
      const prevZ = block.currentZ;
      if (block.sunk && !block.wasSunk) {
        // Phase 1 (0..0.58): roll onto pit center; Phase 2 (0.58..1.0): drop snugly into socket
        const rollT = easeInOutQuad(Math.min(1, t / 0.58));
        const dropRaw = Math.max(0, (t - 0.55) / 0.45);
        const dropEase = easeOutCubic(dropRaw);
        block.currentX = block.fromX + (block.targetX - block.fromX) * rollT;
        block.currentZ = block.fromZ + (block.targetZ - block.fromZ) * rollT;
        block.currentY = block.fromY + (block.targetY - block.fromY) * dropEase;
        block.shadowMesh.visible = dropRaw < 0.25;
        block.bandMat.emissiveIntensity = 0.45 * (1 - dropEase) + 0.16 * dropEase;
      } else {
        block.currentX = block.fromX + (block.targetX - block.fromX) * blockEase;
        block.currentZ = block.fromZ + (block.targetZ - block.fromZ) * blockEase;
        block.currentY = block.fromY + (block.targetY - block.fromY) * blockEase;
        block.shadowMesh.visible = !block.sunk;
        block.bandMat.emissiveIntensity = block.sunk ? 0.16 : 0.45;
      }
      const dx = block.currentX - prevX;
      const dz = block.currentZ - prevZ;
      if (Math.abs(dx) > 1e-5 || Math.abs(dz) > 1e-5) {
        // Roll angle = arc length / boulder radius (~0.32)
        block.rollZ -= dx / 0.32;
        block.rollX += dz / 0.32;
        block.boulderMesh.rotation.set(block.rollX, 0, block.rollZ);
      }
      block.group.position.set(block.currentX, block.currentY, block.currentZ);
    }

    // 11. Fox-Bot Explorers
    if (this.playerRig) {
      this.updateUnitAnimation(this.playerRig, t);
    }
    if (this.twinRig && this.twinRig.root.visible) {
      this.updateUnitAnimation(this.twinRig, t);
    }
  }
}
