import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';

export type WorldModelKey =
  // Kenney Fantasy Town
  | 'road'
  | 'roadCurb'
  | 'planks'
  | 'wallBlockHalf'
  | 'wallBroken'
  | 'wallArch'
  | 'wallDoorwayRound'
  | 'pillarStone'
  | 'lantern'
  | 'hedge'
  | 'rockSmall'
  | 'rockLarge'
  | 'rockWide'
  | 'treePine'
  | 'treeRound'
  | 'treeCrooked'
  | 'bannerGreen'
  | 'bannerRed'
  | 'fountainRound'
  // KayKit Medieval
  | 'hillsATrees'
  | 'hillsBTrees'
  | 'hillSingleA'
  | 'hillSingleB'
  | 'mountainAGrassTrees'
  | 'mountainBGrass'
  | 'mountainC'
  | 'hexCoastWaterless'
  | 'waterlilyA'
  | 'waterlilyB'
  | 'waterplantA'
  | 'waterplantB'
  | 'rockSingleA'
  | 'rockSingleB'
  | 'rockSingleC'
  | 'rockSingleD'
  | 'rockSingleE'
  | 'treeSingleA'
  | 'treeSingleB'
  | 'cloudBig'
  | 'cloudSmall'
  | 'barrel'
  | 'crateSmall'
  | 'resourceStone'
  | 'towerBlue'
  | 'towerBaseBlue'
  | 'wellBlue'
  | 'windmillBlue'
  // Quaternius Nature
  | 'flower1Clump'
  | 'flower3Clump'
  | 'bushSmallFlowers'
  | 'grassSmall'
  | 'mapleTree'
  // Kenney Pirate Kit (Ch 7 Oasis palms/sand & Ch 9 Pirate Cove)
  | 'palmBend'
  | 'palmStraight'
  | 'palmDetailedStraight'
  | 'rocksSandA'
  | 'rocksSandB'
  | 'patchSandFoliage'
  | 'shipPirateSmall'
  | 'shipPirateMedium'
  | 'shipWreck'
  | 'boatRowSmall'
  | 'pirateDock'
  | 'pirateWatchTower'
  | 'flagPirate'
  | 'pirateBarrel'
  | 'pirateCrate'
  | 'pirateCannon'
  // KayKit Shrine (Ch 8 Starlight Sanctuary)
  | 'kaykitShrine'
  // Kenney Nature Kit + Crab + Autumn extras
  | 'cactusShort'
  | 'cactusTall'
  | 'statueObelisk'
  | 'statueRing'
  | 'tentOpen'
  | 'campfireStones'
  | 'canoe'
  | 'treeOakFall'
  | 'treeDetailedFall'
  | 'crab'
  | 'autumnPine'
  | 'stoneLamp'
  | 'acorns';

const MODEL_PATHS: Record<WorldModelKey, string> = {
  // Kenney
  road: '/models/world/kenney/road.glb',
  roadCurb: '/models/world/kenney/road-curb.glb',
  planks: '/models/world/kenney/planks.glb',
  wallBlockHalf: '/models/world/kenney/wall-block-half.glb',
  wallBroken: '/models/world/kenney/wall-broken.glb',
  wallArch: '/models/world/kenney/wall-arch.glb',
  wallDoorwayRound: '/models/world/kenney/wall-doorway-round.glb',
  pillarStone: '/models/world/kenney/pillar-stone.glb',
  lantern: '/models/world/kenney/lantern.glb',
  hedge: '/models/world/kenney/hedge.glb',
  rockSmall: '/models/world/kenney/rock-small.glb',
  rockLarge: '/models/world/kenney/rock-large.glb',
  rockWide: '/models/world/kenney/rock-wide.glb',
  treePine: '/models/world/kenney/tree.glb',
  treeRound: '/models/world/kenney/tree-high-round.glb',
  treeCrooked: '/models/world/kenney/tree-crooked.glb',
  bannerGreen: '/models/world/kenney/banner-green.glb',
  bannerRed: '/models/world/kenney/banner-red.glb',
  fountainRound: '/models/world/kenney/fountain-round.glb',
  // KayKit
  hillsATrees: '/models/world/kaykit/hills_A_trees.gltf',
  hillsBTrees: '/models/world/kaykit/hills_B_trees.gltf',
  hillSingleA: '/models/world/kaykit/hill_single_A.gltf',
  hillSingleB: '/models/world/kaykit/hill_single_B.gltf',
  mountainAGrassTrees: '/models/world/kaykit/mountain_A_grass_trees.gltf',
  mountainBGrass: '/models/world/kaykit/mountain_B_grass.gltf',
  mountainC: '/models/world/kaykit/mountain_C.gltf',
  hexCoastWaterless: '/models/world/kaykit/hex_coast_E_waterless.gltf',
  waterlilyA: '/models/world/kaykit/waterlily_A.gltf',
  waterlilyB: '/models/world/kaykit/waterlily_B.gltf',
  waterplantA: '/models/world/kaykit/waterplant_A.gltf',
  waterplantB: '/models/world/kaykit/waterplant_B.gltf',
  rockSingleA: '/models/world/kaykit/rock_single_A.gltf',
  rockSingleB: '/models/world/kaykit/rock_single_B.gltf',
  rockSingleC: '/models/world/kaykit/rock_single_C.gltf',
  rockSingleD: '/models/world/kaykit/rock_single_D.gltf',
  rockSingleE: '/models/world/kaykit/rock_single_E.gltf',
  treeSingleA: '/models/world/kaykit/tree_single_A.gltf',
  treeSingleB: '/models/world/kaykit/tree_single_B.gltf',
  cloudBig: '/models/world/kaykit/cloud_big.gltf',
  cloudSmall: '/models/world/kaykit/cloud_small.gltf',
  barrel: '/models/world/kaykit/barrel.gltf',
  crateSmall: '/models/world/kaykit/crate_A_small.gltf',
  resourceStone: '/models/world/kaykit/resource_stone.gltf',
  towerBlue: '/models/world/kaykit/building_tower_A_blue.gltf',
  towerBaseBlue: '/models/world/kaykit/building_tower_base_blue.gltf',
  wellBlue: '/models/world/kaykit/building_well_blue.gltf',
  windmillBlue: '/models/world/kaykit/building_windmill_blue.gltf',
  // Quaternius Nature (bushSmallFlowers upgraded to Kenney upright detailed shrub)
  flower1Clump: '/models/world/nature/Flower_1_Clump.gltf',
  flower3Clump: '/models/world/nature/Flower_3_Clump.gltf',
  bushSmallFlowers: '/models/world/nature-extra/plant_bushDetailed.glb',
  grassSmall: '/models/world/nature/Grass_Small.gltf',
  mapleTree: '/models/world/nature/MapleTree_1.gltf',
  // Kenney Pirate Kit (sand rocks upgraded to smooth Kenney Nature desert crags)
  palmBend: '/models/world/pirate/palm-bend.glb?v=2',
  palmStraight: '/models/world/pirate/palm-straight.glb?v=2',
  palmDetailedStraight: '/models/world/pirate/palm-detailed-straight.glb',
  rocksSandA: '/models/world/nature-extra/rock_tallA.glb',
  rocksSandB: '/models/world/nature-extra/rock_largeB.glb',
  patchSandFoliage: '/models/world/pirate/patch-sand-foliage.glb',
  shipPirateSmall: '/models/world/pirate/ship-pirate-small.glb',
  shipPirateMedium: '/models/world/pirate/ship-pirate-medium.glb',
  shipWreck: '/models/world/pirate/ship-wreck.glb',
  boatRowSmall: '/models/world/pirate/boat-row-small.glb',
  pirateDock: '/models/world/pirate/structure-platform-dock.glb',
  pirateWatchTower: '/models/world/pirate/tower-watch.glb',
  flagPirate: '/models/world/pirate/flag-pirate.glb',
  pirateBarrel: '/models/world/pirate/barrel.glb',
  pirateCrate: '/models/world/pirate/crate.glb',
  pirateCannon: '/models/world/pirate/cannon.glb',
  // KayKit Shrine
  kaykitShrine: '/models/world/temple/kaykit-shrine.glb',
  // Kenney Nature Kit + Crab + Autumn extras
  cactusShort: '/models/world/nature-extra/cactus_short.glb',
  cactusTall: '/models/world/nature-extra/cactus_tall.glb',
  statueObelisk: '/models/world/nature-extra/statue_obelisk.glb',
  statueRing: '/models/world/nature-extra/statue_ring.glb',
  tentOpen: '/models/world/nature-extra/tent_detailedOpen.glb',
  campfireStones: '/models/world/nature-extra/campfire_stones.glb',
  canoe: '/models/world/nature-extra/canoe.glb',
  treeOakFall: '/models/world/nature-extra/tree_oak_fall.glb',
  treeDetailedFall: '/models/world/nature-extra/tree_detailed_fall.glb',
  crab: '/models/world/nature-extra/crab.obj',
  autumnPine: '/models/world/autumn-extra/autumn-pine.glb',
  stoneLamp: '/models/world/autumn-extra/stone-lamp.glb',
  acorns: '/models/world/autumn-extra/acorns.glb',
};

const NORMALIZED_TARGET_SPAN: Partial<Record<WorldModelKey, number>> = {
  // Kenney Nature upright shrub + desert rocks
  bushSmallFlowers: 1.85,
  // Kenney Pirate Kit
  palmBend: 2.0,
  palmStraight: 2.0,
  palmDetailedStraight: 2.0,
  rocksSandA: 1.45,
  rocksSandB: 1.35,
  patchSandFoliage: 1.25,
  shipPirateSmall: 3.2,
  shipPirateMedium: 3.6,
  shipWreck: 3.0,
  boatRowSmall: 1.2,
  pirateDock: 1.7,
  pirateWatchTower: 2.0,
  flagPirate: 1.4,
  pirateBarrel: 0.9,
  pirateCrate: 0.9,
  pirateCannon: 1.1,
  // KayKit Shrine
  kaykitShrine: 1.6,
  // Nature extra + Crab + Autumn extra
  cactusShort: 1.1,
  cactusTall: 1.5,
  statueObelisk: 1.9,
  statueRing: 1.8,
  tentOpen: 1.5,
  campfireStones: 1.0,
  canoe: 1.4,
  treeOakFall: 2.0,
  treeDetailedFall: 2.0,
  crab: 0.9,
  autumnPine: 1.8,
  stoneLamp: 1.1,
  acorns: 0.75,
};

const WEATHERED_TERRAIN_KEYS = new Set<WorldModelKey>([
  'hillsATrees',
  'hillsBTrees',
  'hillSingleA',
  'hillSingleB',
  'mountainAGrassTrees',
  'mountainBGrass',
  'mountainC',
  'hexCoastWaterless',
  'rockLarge',
  'rockSmall',
  'rockWide',
  'rockSingleA',
  'rockSingleB',
  'rockSingleC',
  'rockSingleD',
  'rockSingleE',
  'resourceStone',
  'rocksSandA',
  'rocksSandB',
  'patchSandFoliage',
  'stoneLamp',
  'statueRing',
  'statueObelisk',
]);

function applyTerrainWeathering(mat: THREE.MeshStandardMaterial): void {
  if (mat.userData.terrainWeatheringApplied) return;
  mat.userData.terrainWeatheringApplied = true;
  mat.roughness = Math.max(0.76, mat.roughness);
  mat.customProgramCacheKey = () => 'terrain-weathering-v1';

  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vRockWPos;
varying vec3 vRockWNormal;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vec4 rwPos = modelMatrix * vec4(transformed, 1.0);
vRockWPos = rwPos.xyz;
vRockWNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vRockWPos;
varying vec3 vRockWNormal;

float rwHash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.23));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float rwNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(rwHash(i + vec3(0,0,0)), rwHash(i + vec3(1,0,0)), f.x),
      mix(rwHash(i + vec3(0,1,0)), rwHash(i + vec3(1,1,0)), f.x),
      f.y
    ),
    mix(
      mix(rwHash(i + vec3(0,0,1)), rwHash(i + vec3(1,0,1)), f.x),
      mix(rwHash(i + vec3(0,1,1)), rwHash(i + vec3(1,1,1)), f.x),
      f.y
    ),
    f.z
  );
}`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{
  vec3 wp = vRockWPos;
  float nMacro = rwNoise(wp * 1.15);
  float nMed = rwNoise(wp * 3.1 + vec3(4.2, 1.7, 8.9));
  float nFine = rwNoise(wp * 8.5 + vec3(11.3, 5.1, 2.7));

  float topMask = smoothstep(0.64, 0.86, vRockWNormal.y);
  float sideMask = 1.0 - topMask;

  // Detect greenish hill tops vs neutral/grey/brown rock surfaces
  float isGreenish = smoothstep(0.03, 0.14, diffuseColor.g - max(diffuseColor.r, diffuseColor.b) * 0.88);

  // 1. Broad per-clump tonal & warmth variation so adjacent rocks/hills never look identical
  float toneShift = (nMacro - 0.5) * 0.22 + (nFine - 0.5) * 0.09;
  diffuseColor.rgb *= (1.0 + toneShift);

  // 2. Subtle warm-granite vs cool-slate mineral mottling on stone surfaces
  vec3 warmTint = vec3(1.07, 1.01, 0.92);
  vec3 coolTint = vec3(0.92, 0.96, 1.05);
  diffuseColor.rgb *= mix(vec3(1.0), mix(coolTint, warmTint, nMed), (1.0 - isGreenish) * 0.65);

  // 3. Hairline rock cracks & fractured crevices on stone faces
  float crackField = rwNoise(wp * 2.4 + vec3(nMed * 0.85, nFine * 0.4, nMacro * 0.85));
  float crackLine = 1.0 - smoothstep(0.0, 0.048, abs(crackField - 0.5));
  diffuseColor.rgb *= (1.0 - crackLine * 0.28 * (1.0 - isGreenish * 0.65));

  // 4. Natural dappled moss patches on upward rock shoulders & richer grass mottling on green hills
  float mossPatch = smoothstep(0.56, 0.78, nMed * 0.65 + nMacro * 0.35);
  vec3 mossCol = vec3(0.36, 0.49, 0.24);
  diffuseColor.rgb = mix(diffuseColor.rgb, mossCol, mossPatch * topMask * (1.0 - isGreenish) * 0.46);

  // Richer sunlit/shaded foliage mottling + clover/pebble speckle on green mountain tops
  vec3 lushHighlight = vec3(0.42, 0.60, 0.22);
  vec3 deepMoss = vec3(0.26, 0.40, 0.16);
  vec3 grassVar = mix(deepMoss, lushHighlight, nMed);
  diffuseColor.rgb = mix(diffuseColor.rgb, grassVar, isGreenish * (0.28 + nFine * 0.16));

  // 5. Gentle waterline / base grounding AO
  float baseAO = mix(0.84, 1.0, smoothstep(-0.22, 0.35, wp.y));
  diffuseColor.rgb *= baseAO;
}`
      );
  };
  mat.needsUpdate = true;
}

interface CachedTemplate {
  /** Normalized group centered on X/Z with bottom resting cleanly at Y = 0 */
  template: THREE.Group;
  size: THREE.Vector3;
}

class WorldAssetLibrary {
  private loader = new GLTFLoader();
  private objLoader = new OBJLoader();
  private texLoader = new THREE.TextureLoader();
  private pirateColorMap: THREE.Texture | null = null;
  private cache = new Map<WorldModelKey, CachedTemplate>();
  private preloadPromise: Promise<void> | null = null;
  private isLoaded = false;

  public preloadAll(): Promise<void> {
    if (this.preloadPromise) return this.preloadPromise;

    // Preload Kenney Pirate Kit's shared colormap with cache-bust so palms, sand rocks & ships always render in full color
    const pirateTexPromise = this.texLoader
      .loadAsync('/models/world/pirate/Textures/colormap.png?v=2')
      .then((tex) => {
        tex.flipY = false;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        this.pirateColorMap = tex;
      })
      .catch(() => {
        // Headless node tests have no DOM image loader
      });

    const entries = Object.entries(MODEL_PATHS) as [WorldModelKey, string][];
    this.preloadPromise = pirateTexPromise.then(() =>
      Promise.all(
        entries.map(async ([key, url]) => {
        try {
          let raw: THREE.Object3D;
          if (url.endsWith('.obj')) {
            raw = await this.objLoader.loadAsync(url);
            const crabMat = new THREE.MeshStandardMaterial({
              color: 0xe85a38,
              roughness: 0.58,
              metalness: 0.06,
              flatShading: true,
            });
            raw.traverse((obj) => {
              if (obj instanceof THREE.Mesh) {
                obj.material = crabMat;
              }
            });
          } else {
            const gltf = await this.loader.loadAsync(url);
            raw = gltf.scene;
          }

          raw.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const mat of mats) {
                if (mat instanceof THREE.MeshStandardMaterial) {
                  if (url.includes('/pirate/') && this.pirateColorMap) {
                    mat.map = this.pirateColorMap;
                    mat.color.setHex(0xffffff);
                    mat.needsUpdate = true;
                  }
                  mat.roughness = Math.max(0.55, mat.roughness);
                  mat.metalness = Math.min(0.15, mat.metalness);
                  if (mat.alphaTest > 0) {
                    mat.side = THREE.DoubleSide;
                  }
                  if (WEATHERED_TERRAIN_KEYS.has(key)) {
                    applyTerrainWeathering(mat);
                  }
                }
              }
            }
          });

          raw.updateMatrixWorld(true);
          const preBox = new THREE.Box3().setFromObject(raw);
          const preSize = new THREE.Vector3();
          preBox.getSize(preSize);
          const targetSpan = NORMALIZED_TARGET_SPAN[key];
          const maxSpan = Math.max(preSize.x, preSize.y, preSize.z);
          if (targetSpan !== undefined && maxSpan > 1e-5) {
            raw.scale.multiplyScalar(targetSpan / maxSpan);
            raw.updateMatrixWorld(true);
          }

          const box = new THREE.Box3().setFromObject(raw);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);

          // Normalize pivot: X & Z centered at 0, bottom resting cleanly at Y = 0
          raw.position.set(-center.x, -box.min.y, -center.z);

          const normalized = new THREE.Group();
          normalized.add(raw);
          this.cache.set(key, { template: normalized, size });
        } catch {
          // Graceful fallback if running in headless node test or missing optional asset
        }
      })
    )
    ).then(() => {
      this.isLoaded = true;
    });

    return this.preloadPromise;
  }

  public get ready(): boolean {
    return this.isLoaded;
  }

  /**
   * Instantiates a lightweight clone sharing cached GPU geometries & textures.
   * Pass `cloneMaterials = true` only when animating opacity/color per instance (e.g. retractable bridges).
   */
  public instantiate(
    key: WorldModelKey,
    options?: {
      cloneMaterials?: boolean;
      castShadow?: boolean;
      receiveShadow?: boolean;
      tintColor?: number;
      tintStrength?: number;
    }
  ): { group: THREE.Group; materials: THREE.MeshStandardMaterial[]; size: THREE.Vector3 } | null {
    const entry = this.cache.get(key);
    if (!entry) return null;

    const clone = entry.template.clone(true);
    const collectedMats: THREE.MeshStandardMaterial[] = [];
    const needMatClone = Boolean(options?.cloneMaterials || options?.tintColor !== undefined);

    clone.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (options?.castShadow !== undefined) obj.castShadow = options.castShadow;
        if (options?.receiveShadow !== undefined) obj.receiveShadow = options.receiveShadow;

        if (needMatClone) {
          if (Array.isArray(obj.material)) {
            obj.material = obj.material.map((m) => {
              const cm = m.clone();
              if (cm instanceof THREE.MeshStandardMaterial) {
                if (options?.tintColor !== undefined) {
                  cm.color.lerp(new THREE.Color(options.tintColor), options.tintStrength ?? 0.35);
                }
                if (WEATHERED_TERRAIN_KEYS.has(key)) {
                  cm.userData.terrainWeatheringApplied = false;
                  applyTerrainWeathering(cm);
                }
                collectedMats.push(cm);
              }
              return cm;
            });
          } else if (obj.material) {
            const cm = obj.material.clone();
            if (cm instanceof THREE.MeshStandardMaterial) {
              if (options?.tintColor !== undefined) {
                cm.color.lerp(new THREE.Color(options.tintColor), options.tintStrength ?? 0.35);
              }
              if (WEATHERED_TERRAIN_KEYS.has(key)) {
                cm.userData.terrainWeatheringApplied = false;
                applyTerrainWeathering(cm);
              }
              collectedMats.push(cm);
            }
            obj.material = cm;
          }
        }
      }
    });

    return {
      group: clone,
      materials: collectedMats,
      size: entry.size.clone(),
    };
  }
}

export const worldAssets = new WorldAssetLibrary();
