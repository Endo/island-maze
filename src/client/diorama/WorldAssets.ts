import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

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
  | 'mapleTree';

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
  // Quaternius Nature
  flower1Clump: '/models/world/nature/Flower_1_Clump.gltf',
  flower3Clump: '/models/world/nature/Flower_3_Clump.gltf',
  bushSmallFlowers: '/models/world/nature/Bush_Small_Flowers.gltf',
  grassSmall: '/models/world/nature/Grass_Small.gltf',
  mapleTree: '/models/world/nature/MapleTree_1.gltf',
};

interface CachedTemplate {
  /** Normalized group centered on X/Z with bottom resting cleanly at Y = 0 */
  template: THREE.Group;
  size: THREE.Vector3;
}

class WorldAssetLibrary {
  private loader = new GLTFLoader();
  private cache = new Map<WorldModelKey, CachedTemplate>();
  private preloadPromise: Promise<void> | null = null;
  private isLoaded = false;

  public preloadAll(): Promise<void> {
    if (this.preloadPromise) return this.preloadPromise;

    const entries = Object.entries(MODEL_PATHS) as [WorldModelKey, string][];
    this.preloadPromise = Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const gltf = await this.loader.loadAsync(url);
          const raw = gltf.scene;

          raw.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const mat of mats) {
                if (mat instanceof THREE.MeshStandardMaterial) {
                  mat.roughness = Math.max(0.55, mat.roughness);
                  mat.metalness = Math.min(0.15, mat.metalness);
                  if (mat.alphaTest > 0) {
                    mat.side = THREE.DoubleSide;
                  }
                }
              }
            }
          });

          raw.updateMatrixWorld(true);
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
