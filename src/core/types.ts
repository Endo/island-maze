export type Direction = 0 | 1 | 2 | 3; // 0: North (up/-z), 1: East (right/+x), 2: South (down/+z), 3: West (left/-x)

export type SignalColor = 'amber' | 'coral' | 'sky';

export type TileKind =
  | 'floor'        // Sunny sandstone paver
  | 'water'        // Sunken turquoise water hazard (lethal)
  | 'wall'         // Low ankle-high stone curb (non-lethal bump)
  | 'goal'         // Glowing shrine / destination pad
  | 'slide'        // Smooth ice/crystal strip: keeps sliding straight until hitting wall/block or non-slide stop
  | 'bounce'       // Spring pad: vaults unit 2 tiles forward in current facing direction (clearing 1 water/wall tile!)
  | 'crumble'      // Single-use mossy stone: turns into 'water' after the unit steps OFF it
  | 'pit';         // Recessed stone socket pit: lethal until filled by pushing a boulder into it!

export interface TileDef {
  kind: TileKind;
  /** Optional glowing floor rune signal for conditionals */
  signal?: SignalColor;
  /** If true, stepping onto or off flips signal amber -> coral -> sky -> amber (mutable board memory!) */
  autoFlipSignal?: boolean;
  /** Toggle switch channel ID (1 or 2) — stepping on this tile flips all bridges with matching bridgeChannel */
  switchChannel?: 1 | 2;
  /** Retractable bridge channel ID (1 or 2) — passable when open, acts as 'water' hazard when closed */
  bridgeChannel?: 1 | 2;
  /** Initial state if bridgeChannel is set (default false = retracted/closed) */
  bridgeInitiallyOpen?: boolean;
  /** Portal pair ID ('A' or 'B') — teleports to the matching other tile with same portalId preserving direction */
  portalId?: 'A' | 'B';
}

export interface Point {
  x: number;
  y: number;
}

export interface MovableBlockState extends Point {
  /** True once this boulder has dropped into a 'pit' tile, making that pit walkable */
  sunk?: boolean;
}

export type ActionKind =
  | 'forward'
  | 'left'
  | 'right'
  | 'call1'
  | 'call2'
  | 'flip'   // Flips current tile's rune signal (amber <-> coral)
  | 'return'; // Recall: exits current Totem back to its caller (PATH or outer Totem)

export interface Instruction {
  action: ActionKind;
  /** Optional floor rune condition: only execute if current tile has this signal */
  condition?: SignalColor;
}

export type TrackId = 'main' | 'r1' | 'r2';

export interface ProgramSlots {
  main: (Instruction | null)[];
  r1: (Instruction | null)[];
  r2: (Instruction | null)[];
}

export interface TrackSlotLimits {
  main: number; // Total unlocked slots (includes buffer slots)
  r1: number;   // 0 if Routine [1] is locked on this level
  r2: number;   // 0 if Routine [2] is locked on this level
}

export type BiomeTheme = 'meadow' | 'lagoon' | 'autumn' | 'crystal' | 'oasis' | 'starlight' | 'pirate';

export interface GuidedTutorialStage {
  track: TrackId;
  expectedActions: ActionKind[];
  expectedConditions?: (SignalColor | undefined)[];
  highlightAction?: ActionKind;
  highlightSignal?: SignalColor;
  en: string;
  es: string;
}

export interface TutorialHint {
  highlightPalette?: ActionKind | SignalColor;
  /** If set, darkens the rest of the screen and spotlights selecting N actions -> then spotlights Play! */
  spotlightSteps?: number;
  /** Multi-stage interactive spotlight tutorial (e.g. build Totem 1, then call it in Path) */
  guidedStages?: GuidedTutorialStage[];
  en: string;
  es: string;
}

export interface LevelDef {
  id: string;
  chapterId: number;
  orderInChapter: number;
  title: { en: string; es: string };
  biome: BiomeTheme;
  width: number;
  height: number;
  /** Row-major grid [y][x] of static tile definitions */
  grid: TileDef[][];
  start: { x: number; y: number; dir: Direction };
  /** Optional twin unit that executes the exact same program simultaneously */
  twinStart?: { x: number; y: number; dir: Direction };
  /** Optional extra goal tile if twinStart is present (otherwise any 'goal' tile satisfies each unit) */
  /** Optional single bonus collectible crystal on the map */
  bonusItem?: Point;
  /** Optional multiple bonus collectible crystals on the map (all must be collected for 3★!) */
  bonusItems?: Point[];
  /** Initial positions of pushable stone stopper blocks */
  movableBlocks?: Point[];
  /** Unlocked slots per track (already includes +2 buffer slots on harder levels) */
  slotLimits: TrackSlotLimits;
  /** Allowed action buttons in palette for this level */
  allowedActions: ActionKind[];
  /** Allowed floor rune filter badges in palette for this level */
  allowedSignals: SignalColor[];
  /** Star thresholds:
   * - Scored purely by physical path efficiency walked (NOT instruction slot count!)
   * - If bonusItem exists: 1★ = Goal, 2★ = Goal + Bonus with wasted moves, 3★ = Goal + Bonus on optimal path
   * - If no bonusItem: 1★ = Goal, 2★ = Goal within optimal + 3 moves, 3★ = Goal on optimal path
   */
  stars: {
    goldMaxBlocks: number;
    silverMaxBlocks: number;
    /** Optional physical tick allowance override when a puzzle mandates wall bumps (e.g. bump rails) */
    goldMaxTicks?: number;
  };
  /** Auto-graded difficulty score D */
  difficultyScore?: number;
  /** Optional short, zero-jargon hint for onboarding new mechanics */
  tutorial?: TutorialHint;
}

export interface StackFrame {
  track: TrackId;
  pc: number; // Index of next instruction in track
  callerChain?: { track: TrackId; slotIndex: number }[];
}

export interface UnitState {
  x: number;
  y: number;
  dir: Direction;
  alive: boolean;
  reachedGoal: boolean;
  bonkedWall: boolean; // True on the tick the unit harmlessly bumped a wall/blocked push
  leaped?: boolean;    // True on the tick the unit vaulted off a bounce pad
  slidFrom?: Point[];  // Intermediate slide path if slid this tick
}

export interface DynamicTileState {
  signal?: SignalColor;
  crumbled?: boolean; // True if a 'crumble' tile collapsed into water
  filled?: boolean;   // True if a 'pit' tile has been filled by a pushed boulder
}

export type RunStatus =
  | 'idle'
  | 'running'
  | 'won'
  | 'failed_hazard'
  | 'failed_loop'
  | 'finished_incomplete'; // Program ended cleanly without reaching goal

export interface QueuedPreviewItem {
  track: TrackId;
  slotIndex: number;
  instruction: Instruction;
}

export interface SimulationSnapshot {
  tick: number;
  status: RunStatus;
  player: UnitState;
  twin?: UnitState;
  movableBlocks: MovableBlockState[];
  bridgeOpen: { 1: boolean; 2: boolean };
  bonusCollected: boolean;
  /** Per-gem collected status when a level has 1 or more bonus crystals */
  bonusCollectedMask?: boolean[];
  /** Dynamic overrides per tile [y][x] */
  tileStates: DynamicTileState[][];
  /** Call stack BEFORE next tick executes */
  callStack: StackFrame[];
  /** The specific slot that JUST executed to produce this snapshot (null at tick 0) */
  executedPointer: { track: TrackId; slotIndex: number; instruction: Instruction } | null;
  /** Active parent Totem call slots (e.g. on Main Path) currently invoking the executing Totem */
  activeCallers?: { track: TrackId; slotIndex: number }[];
  /** Lookahead preview of upcoming instructions on the Execution Tape */
  upcomingQueue: QueuedPreviewItem[];
}

export interface SimulationResult {
  snapshots: SimulationSnapshot[]; // Index 0 is initial state; index k is after k physical steps
  finalStatus: RunStatus;
  ticksExecuted: number;
  blocksUsed: number;
  starsEarned: 0 | 1 | 2 | 3;
}

export interface ChapterDef {
  id: number;
  biome: BiomeTheme;
  title: { en: string; es: string };
  subtitle: { en: string; es: string };
}

export function getLevelBonusItems(level: LevelDef): Point[] {
  if (level.bonusItems && level.bonusItems.length > 0) return level.bonusItems;
  return level.bonusItem ? [level.bonusItem] : [];
}
