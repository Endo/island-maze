import {
  ActionKind,
  Direction,
  DynamicTileState,
  getLevelBonusItems,
  Instruction,
  LevelDef,
  MovableBlockState,
  Point,
  ProgramSlots,
  QueuedPreviewItem,
  RunStatus,
  SignalColor,
  SimulationResult,
  SimulationSnapshot,
  StackFrame,
  TrackId,
  TrackSlotLimits,
  UnitState,
} from './types.ts';

const DIR_DELTAS: Record<Direction, { dx: number; dy: number }> = {
  0: { dx: 0, dy: -1 }, // North
  1: { dx: 1, dy: 0 },  // East
  2: { dx: 0, dy: 1 },  // South
  3: { dx: -1, dy: 0 }, // West
};

const MAX_MICRO_TRANSITIONS = 64;
const MAX_STACK_DEPTH = 48;
const MAX_LANDING_REACTIONS = 12;
const UPCOMING_QUEUE_LIMIT = 6;

export function createEmptyProgram(limits: TrackSlotLimits): ProgramSlots {
  return {
    main: Array<Instruction | null>(limits.main).fill(null),
    r1: Array<Instruction | null>(limits.r1).fill(null),
    r2: Array<Instruction | null>(limits.r2).fill(null),
  };
}

export function countProgramBlocks(program: ProgramSlots): number {
  let count = 0;
  for (const s of program.main) if (s !== null) count++;
  for (const s of program.r1) if (s !== null) count++;
  for (const s of program.r2) if (s !== null) count++;
  return count;
}

function cycleSignal(signal?: SignalColor): SignalColor {
  if (signal === 'amber') return 'coral';
  if (signal === 'coral') return 'sky';
  return 'amber';
}

function inBounds(level: LevelDef, x: number, y: number): boolean {
  return x >= 0 && x < level.width && y >= 0 && y < level.height;
}

function isTileHazard(
  level: LevelDef,
  tileStates: DynamicTileState[][],
  bridgeOpen: { 1: boolean; 2: boolean },
  x: number,
  y: number
): boolean {
  const tile = level.grid[y][x];
  if (tile.kind === 'water') return true;
  if (tile.kind === 'pit' && !tileStates[y][x].filled) return true;
  if (tileStates[y][x].crumbled) return true;
  if (tile.bridgeChannel && !bridgeOpen[tile.bridgeChannel]) return true;
  return false;
}

function findOtherPortal(level: LevelDef, portalId: 'A' | 'B', cx: number, cy: number): Point | null {
  for (let y = 0; y < level.height; y++) {
    for (let x = 0; x < level.width; x++) {
      if ((x !== cx || y !== cy) && level.grid[y][x].portalId === portalId) {
        return { x, y };
      }
    }
  }
  return null;
}

function cloneUnit(u: UnitState): UnitState {
  return {
    x: u.x,
    y: u.y,
    dir: u.dir,
    alive: u.alive,
    reachedGoal: u.reachedGoal,
    bonkedWall: u.bonkedWall,
    ...(u.leaped !== undefined ? { leaped: u.leaped } : {}),
    ...(u.slidFrom ? { slidFrom: u.slidFrom.map((p) => ({ x: p.x, y: p.y })) } : {}),
  };
}

interface MutableWorldState {
  tick: number;
  status: RunStatus;
  player: UnitState;
  twin?: UnitState;
  movableBlocks: MovableBlockState[];
  bridgeOpen: { 1: boolean; 2: boolean };
  bonusCollected: boolean;
  bonusCollectedMask: boolean[];
  tileStates: DynamicTileState[][];
  callStack: StackFrame[];
}

function cloneWorldState(state: MutableWorldState): MutableWorldState {
  return {
    tick: state.tick,
    status: state.status,
    player: cloneUnit(state.player),
    twin: state.twin ? cloneUnit(state.twin) : undefined,
    movableBlocks: state.movableBlocks.map((b) => ({ x: b.x, y: b.y, ...(b.sunk ? { sunk: true } : {}) })),
    bridgeOpen: { 1: state.bridgeOpen[1], 2: state.bridgeOpen[2] },
    bonusCollected: state.bonusCollected,
    bonusCollectedMask: [...state.bonusCollectedMask],
    tileStates: state.tileStates.map((row) =>
      row.map((cell) => ({
        ...(cell.signal !== undefined ? { signal: cell.signal } : {}),
        ...(cell.crumbled ? { crumbled: true } : {}),
        ...(cell.filled ? { filled: true } : {}),
      }))
    ),
    callStack: state.callStack.map((f) => ({
      track: f.track,
      pc: f.pc,
      ...(f.callerChain ? { callerChain: f.callerChain.map((c) => ({ ...c })) } : {}),
    })),
  };
}

function toSnapshot(
  state: MutableWorldState,
  executedPointer: { track: TrackId; slotIndex: number; instruction: Instruction } | null,
  upcomingQueue: QueuedPreviewItem[],
  activeCallers: { track: TrackId; slotIndex: number }[] = []
): SimulationSnapshot {
  return {
    tick: state.tick,
    status: state.status,
    player: cloneUnit(state.player),
    ...(state.twin ? { twin: cloneUnit(state.twin) } : {}),
    movableBlocks: state.movableBlocks.map((b) => ({ x: b.x, y: b.y, ...(b.sunk ? { sunk: true } : {}) })),
    bridgeOpen: { 1: state.bridgeOpen[1], 2: state.bridgeOpen[2] },
    bonusCollected: state.bonusCollected,
    bonusCollectedMask: [...state.bonusCollectedMask],
    tileStates: state.tileStates.map((row) =>
      row.map((cell) => ({
        ...(cell.signal !== undefined ? { signal: cell.signal } : {}),
        crumbled: Boolean(cell.crumbled),
        filled: Boolean(cell.filled),
      }))
    ),
    callStack: state.callStack.map((f) => ({ track: f.track, pc: f.pc })),
    executedPointer: executedPointer
      ? {
          track: executedPointer.track,
          slotIndex: executedPointer.slotIndex,
          instruction: { ...executedPointer.instruction },
        }
      : null,
    activeCallers: activeCallers.map((c) => ({ ...c })),
    upcomingQueue,
  };
}

function initMutableState(level: LevelDef): MutableWorldState {
  const bridgeOpen: { 1: boolean; 2: boolean } = { 1: false, 2: false };
  for (let y = 0; y < level.height; y++) {
    for (let x = 0; x < level.width; x++) {
      const tile = level.grid[y][x];
      if (tile.bridgeChannel && tile.bridgeInitiallyOpen) {
        bridgeOpen[tile.bridgeChannel] = true;
      }
    }
  }

  const tileStates: DynamicTileState[][] = level.grid.map((row) =>
    row.map((tile) => ({
      ...(tile.signal !== undefined ? { signal: tile.signal } : {}),
      crumbled: false,
      filled: false,
    }))
  );

  const player: UnitState = {
    x: level.start.x,
    y: level.start.y,
    dir: level.start.dir,
    alive: true,
    reachedGoal: false,
    bonkedWall: false,
  };

  const twin: UnitState | undefined = level.twinStart
    ? {
        x: level.twinStart.x,
        y: level.twinStart.y,
        dir: level.twinStart.dir,
        alive: true,
        reachedGoal: false,
        bonkedWall: false,
      }
    : undefined;

  return {
    tick: 0,
    status: 'idle',
    player,
    twin,
    movableBlocks: level.movableBlocks
      ? level.movableBlocks.map((p) => ({ x: p.x, y: p.y }))
      : [],
    bridgeOpen,
    bonusCollected: false,
    bonusCollectedMask: getLevelBonusItems(level).map(() => false),
    tileStates,
    callStack: [{ track: 'main', pc: 0 }],
  };
}

type ControlFlowOutcome =
  | {
      kind: 'action';
      track: TrackId;
      slotIndex: number;
      instruction: Instruction;
      activeCallers: { track: TrackId; slotIndex: number }[];
    }
  | { kind: 'finished_incomplete' }
  | { kind: 'failed_loop' };

function advanceToNextPhysicalAction(
  program: ProgramSlots,
  state: MutableWorldState,
  reachedSlots?: Set<string>
): ControlFlowOutcome {
  let microTransitions = 0;
  const { callStack, tileStates, player } = state;

  while (microTransitions < MAX_MICRO_TRANSITIONS) {
    if (callStack.length === 0) {
      return { kind: 'finished_incomplete' };
    }

    const top = callStack[callStack.length - 1];
    const trackSlots = program[top.track];

    if (top.pc >= trackSlots.length) {
      callStack.pop();
      microTransitions++;
      continue;
    }

    const instr = trackSlots[top.pc];
    if (!instr) {
      top.pc++;
      microTransitions++;
      continue;
    }

    reachedSlots?.add(`${top.track}:${top.pc}`);

    if (instr.condition !== undefined) {
      const playerSignal = player.alive ? tileStates[player.y][player.x].signal : undefined;
      const twinSignal =
        state.twin && state.twin.alive
          ? tileStates[state.twin.y][state.twin.x].signal
          : undefined;
      if (instr.condition !== playerSignal && instr.condition !== twinSignal) {
        top.pc++;
        microTransitions++;
        continue;
      }
    }

    if (instr.action === 'return') {
      callStack.pop();
      microTransitions++;
      continue;
    }

    if (instr.action === 'call1' || instr.action === 'call2') {
      const targetTrack: TrackId = instr.action === 'call1' ? 'r1' : 'r2';
      const callSlotIndex = top.pc;
      const prevChain = top.callerChain ?? [];
      const alreadyInChain = prevChain.some(
        (c) => c.track === top.track && c.slotIndex === callSlotIndex
      );
      const nextChain = alreadyInChain
        ? prevChain
        : [...prevChain, { track: top.track, slotIndex: callSlotIndex }];

      const nextPc = top.pc + 1;
      let hasRemaining = false;
      for (let i = nextPc; i < trackSlots.length; i++) {
        if (trackSlots[i] !== null) {
          hasRemaining = true;
          break;
        }
      }

      if (!hasRemaining) {
        // Tail-call optimization: reuse top stack frame while preserving caller lineage
        callStack[callStack.length - 1] = {
          track: targetTrack,
          pc: 0,
          callerChain: nextChain,
        };
      } else {
        top.pc = nextPc;
        if (callStack.length >= MAX_STACK_DEPTH) {
          callStack.shift();
        }
        callStack.push({ track: targetTrack, pc: 0, callerChain: nextChain });
      }
      microTransitions++;
      continue;
    }

    const slotIndex = top.pc;
    const activeCallers = top.callerChain ? top.callerChain.map((c) => ({ ...c })) : [];
    top.pc++;
    return {
      kind: 'action',
      track: top.track,
      slotIndex,
      instruction: instr,
      activeCallers,
    };
  }

  return { kind: 'failed_loop' };
}

function hasOtherUnitAt(unit: UnitState, other: UnitState | undefined, x: number, y: number): boolean {
  if (!other || other === unit || !other.alive) return false;
  return other.x === x && other.y === y;
}

function findBlockIndexAt(blocks: MovableBlockState[], x: number, y: number): number {
  for (let i = 0; i < blocks.length; i++) {
    if (!blocks[i].sunk && blocks[i].x === x && blocks[i].y === y) return i;
  }
  return -1;
}

function isBlockedForPush(
  level: LevelDef,
  state: MutableWorldState,
  bx: number,
  by: number
): boolean {
  if (!inBounds(level, bx, by)) return true;
  const targetTile = level.grid[by][bx];
  if (targetTile.kind === 'wall') return true;
  if (findBlockIndexAt(state.movableBlocks, bx, by) !== -1) return true;
  if (state.player.alive && state.player.x === bx && state.player.y === by) return true;
  if (state.twin && state.twin.alive && state.twin.x === bx && state.twin.y === by) return true;
  // Unfilled pits accept a pushed boulder to fill them and become walkable!
  if (targetTile.kind === 'pit' && !state.tileStates[by][bx].filled) return false;
  if (isTileHazard(level, state.tileStates, state.bridgeOpen, bx, by)) return true;
  return false;
}

function handleLeaveOriginTile(
  level: LevelDef,
  state: MutableWorldState,
  ox: number,
  oy: number
): void {
  const originDef = level.grid[oy][ox];
  const originDyn = state.tileStates[oy][ox];
  if (originDef.kind === 'crumble' && !originDyn.crumbled) {
    originDyn.crumbled = true;
  }
  if (originDef.autoFlipSignal) {
    originDyn.signal = cycleSignal(originDyn.signal);
  }
}

function executeUnitForward(
  level: LevelDef,
  state: MutableWorldState,
  unit: UnitState,
  otherUnit: UnitState | undefined
): void {
  if (!unit.alive) return;

  const { dx, dy } = DIR_DELTAS[unit.dir];
  const ox = unit.x;
  const oy = unit.y;
  const nx = ox + dx;
  const ny = oy + dy;

  // Out-of-bounds is a non-lethal boundary bump
  if (!inBounds(level, nx, ny)) {
    unit.bonkedWall = true;
    return;
  }

  const targetTile = level.grid[ny][nx];
  if (targetTile.kind === 'wall' || hasOtherUnitAt(unit, otherUnit, nx, ny)) {
    unit.bonkedWall = true;
    return;
  }

  const blockIdx = findBlockIndexAt(state.movableBlocks, nx, ny);
  if (blockIdx !== -1) {
    const bx = nx + dx;
    const by = ny + dy;
    if (isBlockedForPush(level, state, bx, by)) {
      unit.bonkedWall = true;
      return;
    }
    state.movableBlocks[blockIdx].x = bx;
    state.movableBlocks[blockIdx].y = by;
    const pushedTile = level.grid[by][bx];
    if (pushedTile.kind === 'pit' && !state.tileStates[by][bx].filled) {
      state.tileStates[by][bx].filled = true;
      state.movableBlocks[blockIdx].sunk = true;
    } else if (pushedTile.switchChannel) {
      state.bridgeOpen[pushedTile.switchChannel] = !state.bridgeOpen[pushedTile.switchChannel];
    }
  }

  // Move unit onto (nx, ny)
  unit.x = nx;
  unit.y = ny;
  handleLeaveOriginTile(level, state, ox, oy);

  // Landing reactions loop
  let portalUsedThisTick = false;
  let reactions = 0;

  while (reactions < MAX_LANDING_REACTIONS && unit.alive) {
    reactions++;
    const cx = unit.x;
    const cy = unit.y;
    const tile = level.grid[cy][cx];

    // 1. Hazard check
    if (isTileHazard(level, state.tileStates, state.bridgeOpen, cx, cy)) {
      unit.alive = false;
      break;
    }

    // 2. Bonus item(s) check
    const bonusList = getLevelBonusItems(level);
    if (bonusList.length > 0) {
      for (let bi = 0; bi < bonusList.length; bi++) {
        if (!state.bonusCollectedMask[bi] && bonusList[bi].x === cx && bonusList[bi].y === cy) {
          state.bonusCollectedMask[bi] = true;
        }
      }
      state.bonusCollected = state.bonusCollectedMask.every(Boolean);
    }

    // 3. Switch check
    if (tile.switchChannel) {
      state.bridgeOpen[tile.switchChannel] = !state.bridgeOpen[tile.switchChannel];
    }

    // 4. Portal check (once per tick)
    if (!portalUsedThisTick && tile.portalId) {
      const dest = findOtherPortal(level, tile.portalId, cx, cy);
      if (
        dest &&
        findBlockIndexAt(state.movableBlocks, dest.x, dest.y) === -1 &&
        !hasOtherUnitAt(unit, otherUnit, dest.x, dest.y)
      ) {
        portalUsedThisTick = true;
        unit.x = dest.x;
        unit.y = dest.y;
        continue;
      }
    }

    // 5. Bounce check
    if (tile.kind === 'bounce') {
      unit.leaped = true;
      const lx = cx + dx * 2;
      const ly = cy + dy * 2;
      if (
        !inBounds(level, lx, ly) ||
        level.grid[ly][lx].kind === 'wall' ||
        findBlockIndexAt(state.movableBlocks, lx, ly) !== -1 ||
        hasOtherUnitAt(unit, otherUnit, lx, ly)
      ) {
        unit.bonkedWall = true;
        break;
      }
      if (tile.autoFlipSignal) {
        state.tileStates[cy][cx].signal = cycleSignal(state.tileStates[cy][cx].signal);
      }
      unit.x = lx;
      unit.y = ly;
      continue;
    }

    // 6. Slide check
    if (tile.kind === 'slide' && unit.alive) {
      const sx = cx + dx;
      const sy = cy + dy;
      if (
        !inBounds(level, sx, sy) ||
        level.grid[sy][sx].kind === 'wall' ||
        findBlockIndexAt(state.movableBlocks, sx, sy) !== -1 ||
        hasOtherUnitAt(unit, otherUnit, sx, sy)
      ) {
        break;
      }
      if (!unit.slidFrom) {
        unit.slidFrom = [{ x: cx, y: cy }];
      } else {
        unit.slidFrom.push({ x: cx, y: cy });
      }
      if (tile.autoFlipSignal) {
        state.tileStates[cy][cx].signal = cycleSignal(state.tileStates[cy][cx].signal);
      }
      unit.x = sx;
      unit.y = sy;
      continue;
    }

    break;
  }
}

function executePhysicalStep(
  level: LevelDef,
  state: MutableWorldState,
  action: Instruction['action']
): void {
  const units: UnitState[] = state.twin ? [state.player, state.twin] : [state.player];

  for (const u of units) {
    u.bonkedWall = false;
    delete u.leaped;
    delete u.slidFrom;
  }

  if (action === 'left') {
    for (const u of units) {
      if (u.alive) u.dir = ((u.dir + 3) % 4) as Direction;
    }
  } else if (action === 'right') {
    for (const u of units) {
      if (u.alive) u.dir = ((u.dir + 1) % 4) as Direction;
    }
  } else if (action === 'flip') {
    const flippedCoords = new Set<string>();
    for (const u of units) {
      if (!u.alive) continue;
      const key = `${u.x},${u.y}`;
      if (flippedCoords.has(key)) continue;
      flippedCoords.add(key);
      state.tileStates[u.y][u.x].signal = cycleSignal(state.tileStates[u.y][u.x].signal);
    }
  } else if (action === 'forward') {
    executeUnitForward(level, state, state.player, state.twin);
    if (state.twin) {
      executeUnitForward(level, state, state.twin, state.player);
    }
  }

  // Evaluate goal & win/loss
  if (state.player.alive && level.grid[state.player.y][state.player.x].kind === 'goal') {
    state.player.reachedGoal = true;
  } else {
    state.player.reachedGoal = false;
  }

  if (state.twin) {
    if (state.twin.alive && level.grid[state.twin.y][state.twin.x].kind === 'goal') {
      state.twin.reachedGoal = true;
    } else {
      state.twin.reachedGoal = false;
    }
  }

  if (!state.player.alive || (state.twin && !state.twin.alive)) {
    state.status = 'failed_hazard';
  } else if (state.player.reachedGoal && (!state.twin || state.twin.reachedGoal)) {
    state.status = 'won';
  } else {
    state.status = 'running';
  }
}

function computeStateHash(state: MutableWorldState): string {
  const p = state.player;
  const t = state.twin;
  const blocks = state.movableBlocks.map((b) => `${b.x},${b.y}${b.sunk ? 's' : ''}`).join(';');
  const bridges = `${state.bridgeOpen[1] ? 1 : 0}${state.bridgeOpen[2] ? 1 : 0}`;
  let tiles = '';
  for (let y = 0; y < state.tileStates.length; y++) {
    const row = state.tileStates[y];
    for (let x = 0; x < row.length; x++) {
      const cell = row[x];
      const sig = cell.signal === 'amber' ? 'a' : cell.signal === 'coral' ? 'c' : cell.signal === 'sky' ? 's' : '.';
      tiles += cell.crumbled ? sig.toUpperCase() : cell.filled ? `${sig}f` : sig;
    }
  }
  const top = state.callStack.length > 0 ? state.callStack[state.callStack.length - 1] : null;
  const stackPart = top ? `${top.track}:${top.pc}:${state.callStack.length}` : 'empty';
  const twinPart = t ? `${t.x},${t.y},${t.dir}` : '-';
  const bonusBits =
    state.bonusCollectedMask.length > 0
      ? state.bonusCollectedMask.map((b) => (b ? '1' : '0')).join('')
      : state.bonusCollected
        ? '1'
        : '0';
  return `${p.x},${p.y},${p.dir}|${twinPart}|${blocks}|${bridges}|${bonusBits}|${tiles}|${stackPart}`;
}

function computeUpcomingQueue(
  level: LevelDef,
  program: ProgramSlots,
  baseState: MutableWorldState
): QueuedPreviewItem[] {
  if (baseState.status !== 'idle' && baseState.status !== 'running') {
    return [];
  }

  const dryState = cloneWorldState(baseState);
  const queue: QueuedPreviewItem[] = [];

  for (let i = 0; i < UPCOMING_QUEUE_LIMIT; i++) {
    const outcome = advanceToNextPhysicalAction(program, dryState);
    if (outcome.kind !== 'action') {
      break;
    }
    queue.push({
      track: outcome.track,
      slotIndex: outcome.slotIndex,
      instruction: { ...outcome.instruction },
    });
    executePhysicalStep(level, dryState, outcome.instruction.action);
    if (dryState.status !== 'running') {
      break;
    }
  }

  return queue;
}

export function createInitialSnapshot(
  level: LevelDef,
  program?: ProgramSlots
): SimulationSnapshot {
  const state = initMutableState(level);
  const upcomingQueue = program ? computeUpcomingQueue(level, program, state) : [];
  return toSnapshot(state, null, upcomingQueue);
}

const optimalTicksCache = new WeakMap<LevelDef, number>();

/**
 * Computes the exact minimum number of physical actions (forward / left / right)
 * needed to win `level` (including collecting `bonusItem` if present), completely
 * independent of instruction placement or Totem slot count.
 */
export function computeOptimalPathTicks(level: LevelDef): number {
  const cached = optimalTicksCache.get(level);
  if (cached !== undefined) return cached;

  const startState = initMutableState(level);
  startState.status = 'running';
  const needBonus = getLevelBonusItems(level).length > 0;

  const actions: ActionKind[] = [];
  if (level.allowedActions.includes('forward')) actions.push('forward');
  if (level.allowedActions.includes('left')) actions.push('left');
  if (level.allowedActions.includes('right')) actions.push('right');
  if (actions.length === 0) actions.push('forward');

  const visited = new Set<string>();
  visited.add(computeStateHash(startState));
  const queue: MutableWorldState[] = [startState];
  let head = 0;
  let best = Infinity;
  const maxNodes = 8000;

  while (head < queue.length && visited.size < maxNodes) {
    const cur = queue[head++];
    if (cur.tick >= 64) continue;

    for (const act of actions) {
      const next = cloneWorldState(cur);
      next.tick = cur.tick + 1;
      executePhysicalStep(level, next, act);
      if (next.status === 'failed_hazard') continue;
      if (next.status === 'won') {
        if (!needBonus || next.bonusCollected) {
          best = next.tick;
          optimalTicksCache.set(level, best);
          return best;
        }
        continue;
      }
      const h = computeStateHash(next);
      if (!visited.has(h)) {
        visited.add(h);
        queue.push(next);
      }
    }
  }

  const fallback = Number.isFinite(best) ? best : 999;
  optimalTicksCache.set(level, fallback);
  return fallback;
}

export function computeStarsEarned(
  level: LevelDef,
  finalStatus: RunStatus,
  ticksExecuted: number,
  bonusCollected: boolean
): 0 | 1 | 2 | 3 {
  if (finalStatus !== 'won') return 0;

  const optimalTicks = Math.max(
    computeOptimalPathTicks(level),
    level.stars.goldMaxTicks ?? 0
  );

  if (getLevelBonusItems(level).length > 0) {
    if (!bonusCollected) return 1;
    if (ticksExecuted <= optimalTicks) return 3;
    return 2;
  }

  if (ticksExecuted <= optimalTicks) return 3;
  if (ticksExecuted <= optimalTicks + 3) return 2;
  return 1;
}

export function simulateProgramInternal(
  level: LevelDef,
  program: ProgramSlots,
  maxTicks = 160,
  includeSnapshots = true
): {
  snapshots: SimulationSnapshot[];
  finalStatus: RunStatus;
  ticksExecuted: number;
  blocksUsed: number;
  starsEarned: 0 | 1 | 2 | 3;
  bonusCollected: boolean;
} {
  const state = initMutableState(level);
  const placedBlocks = countProgramBlocks(program);
  const reachedSlots = new Set<string>();
  const snapshots: SimulationSnapshot[] = [];

  if (includeSnapshots) {
    const initialQueue = computeUpcomingQueue(level, program, state);
    snapshots.push(toSnapshot(state, null, initialQueue));
  }

  const seenHashes = new Set<string>();
  seenHashes.add(computeStateHash(state));

  let finalStatus: RunStatus = 'idle';

  while (true) {
    const outcome = advanceToNextPhysicalAction(program, state, reachedSlots);

    if (outcome.kind === 'finished_incomplete' || outcome.kind === 'failed_loop') {
      finalStatus = outcome.kind;
      if (includeSnapshots && snapshots.length > 0) {
        const last = snapshots[snapshots.length - 1];
        last.status = finalStatus;
        last.upcomingQueue = [];
      }
      break;
    }

    state.tick++;
    executePhysicalStep(level, state, outcome.instruction.action);

    if (state.status === 'won' || state.status === 'failed_hazard') {
      finalStatus = state.status;
      if (includeSnapshots) {
        snapshots.push(
          toSnapshot(
            state,
            {
              track: outcome.track,
              slotIndex: outcome.slotIndex,
              instruction: outcome.instruction,
            },
            [],
            outcome.activeCallers
          )
        );
      }
      break;
    }

    const hash = computeStateHash(state);
    if (seenHashes.has(hash) || state.tick >= maxTicks) {
      state.status = 'failed_loop';
      finalStatus = 'failed_loop';
      if (includeSnapshots) {
        snapshots.push(
          toSnapshot(
            state,
            {
              track: outcome.track,
              slotIndex: outcome.slotIndex,
              instruction: outcome.instruction,
            },
            [],
            outcome.activeCallers
          )
        );
      }
      break;
    }

    seenHashes.add(hash);

    if (includeSnapshots) {
      const queue = computeUpcomingQueue(level, program, state);
      snapshots.push(
        toSnapshot(
          state,
          {
            track: outcome.track,
            slotIndex: outcome.slotIndex,
            instruction: outcome.instruction,
          },
          queue,
          outcome.activeCallers
        )
      );
    }
  }

  const blocksUsed = finalStatus === 'won' ? reachedSlots.size : placedBlocks;

  return {
    snapshots,
    finalStatus,
    ticksExecuted: state.tick,
    blocksUsed,
    starsEarned: computeStarsEarned(level, finalStatus, state.tick, state.bonusCollected),
    bonusCollected: state.bonusCollected,
  };
}

export function simulateProgram(
  level: LevelDef,
  program: ProgramSlots,
  maxTicks = 160
): SimulationResult {
  const res = simulateProgramInternal(level, program, maxTicks, true);
  return {
    snapshots: res.snapshots,
    finalStatus: res.finalStatus,
    ticksExecuted: res.ticksExecuted,
    blocksUsed: res.blocksUsed,
    starsEarned: res.starsEarned,
  };
}
