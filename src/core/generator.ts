import {
  ActionKind,
  BiomeTheme,
  Direction,
  Instruction,
  LevelDef,
  Point,
  ProgramSlots,
  SignalColor,
  TileDef,
} from './types.ts';
import {
  countProgramBlocks,
  createEmptyProgram,
  simulateProgram,
} from './simulator.ts';
import { computeDifficultyScore, SolveResult, solveLevel } from './solver.ts';

const DIR_DELTAS: Record<Direction, Point> = {
  0: { x: 0, y: -1 },
  1: { x: 1, y: 0 },
  2: { x: 0, y: 1 },
  3: { x: -1, y: 0 },
};

const CHAPTER_BIOMES: Record<number, BiomeTheme> = {
  1: 'meadow',
  2: 'lagoon',
  3: 'meadow',
  4: 'autumn',
  5: 'crystal',
  6: 'crystal',
  7: 'oasis',
  8: 'starlight',
  9: 'pirate',
};

const CHAPTER_TITLES: Record<number, Array<{ en: string; es: string }>> = {
  1: [
    { en: 'Clover Trail', es: 'Sendero del Trébol' },
    { en: 'Sunbeam Crossing', es: 'Cruce del Sol' },
    { en: 'Pebble Meadow', es: 'Prado de Guijarros' },
  ],
  2: [
    { en: 'Coral Lagoon', es: 'Laguna de Coral' },
    { en: 'Tidepool Echo', es: 'Eco de Marea' },
    { en: 'Azure Glide', es: 'Deslizamiento Azul' },
  ],
  3: [
    { en: 'Timber Bridge', es: 'Puente de Madera' },
    { en: 'Boulder Terrace', es: 'Terraza de Rocas' },
    { en: 'Spring Valley', es: 'Valle de Resortes' },
  ],
  4: [
    { en: 'Amber Leaves', es: 'Hojas de Ámbar' },
    { en: 'Mossy Spiral', es: 'Espiral Musgosa' },
    { en: 'Autumn Echo', es: 'Eco de Otoño' },
  ],
  5: [
    { en: 'Prism Shrine', es: 'Santuario Prisma' },
    { en: 'Rune Compass', es: 'Brújula de Runas' },
    { en: 'Starlight Path', es: 'Camino Estelar' },
  ],
  6: [
    { en: 'Twin Sanctuary', es: 'Santuario Gemelo' },
    { en: 'Portal Horizon', es: 'Horizonte Portal' },
    { en: 'Echoing Spirits', es: 'Espíritus en Eco' },
  ],
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, min: number, maxInclusive: number): number {
  return min + Math.floor(rng() * (maxInclusive - min + 1));
}

function createWaterGrid(width: number, height: number): TileDef[][] {
  return Array.from({ length: height }, () =>
    Array.from({ length: width }, () => ({ kind: 'water' as const }))
  );
}

function turnDir(dir: Direction, turn: 'left' | 'right'): Direction {
  return (turn === 'left' ? (dir + 3) % 4 : (dir + 1) % 4) as Direction;
}

function keyOf(x: number, y: number): string {
  return `${x},${y}`;
}

function inInnerBounds(x: number, y: number, width: number, height: number, pad = 1): boolean {
  return x >= pad && x < width - pad && y >= pad && y < height - pad;
}

function carveSceneryWalls(
  grid: TileDef[][],
  rng: () => number,
  avoid: Set<string>
): void {
  const h = grid.length;
  const w = grid[0].length;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (grid[y][x].kind !== 'water' || avoid.has(keyOf(x, y))) continue;
      // Add occasional ankle-high stone curbs adjacent to floor tiles for Tunic island charm
      const hasFloorNeighbor =
        grid[y - 1][x].kind === 'floor' ||
        grid[y + 1][x].kind === 'floor' ||
        grid[y][x - 1].kind === 'floor' ||
        grid[y][x + 1].kind === 'floor';
      if (hasFloorNeighbor && rng() < 0.22) {
        grid[y][x] = { kind: 'wall' };
      }
    }
  }
}

interface CandidatePuzzle {
  level: LevelDef;
  program: ProgramSlots;
  minTicks: number;
}

function buildCh1Candidate(seed: number, rng: () => number): CandidatePuzzle | null {
  const width = 6;
  const height = 6;
  const grid = createWaterGrid(width, height);

  let x = randInt(rng, 1, 4);
  let y = randInt(rng, 1, 4);
  let dir = randInt(rng, 0, 3) as Direction;
  const start = { x, y, dir };

  const visited = new Set<string>([keyOf(x, y)]);
  const path: Point[] = [{ x, y }];
  grid[y][x] = { kind: 'floor' };

  const instrs: Instruction[] = [];
  const numLegs = randInt(rng, 3, 4);

  for (let leg = 0; leg < numLegs; leg++) {
    if (leg > 0) {
      const firstTurn: 'left' | 'right' = rng() < 0.5 ? 'left' : 'right';
      const secondTurn: 'left' | 'right' = firstTurn === 'left' ? 'right' : 'left';
      let chosenTurn: 'left' | 'right' | null = null;
      for (const candidateTurn of [firstTurn, secondTurn]) {
        const nd = turnDir(dir, candidateTurn);
        const nx = x + DIR_DELTAS[nd].x;
        const ny = y + DIR_DELTAS[nd].y;
        if (inInnerBounds(nx, ny, width, height, 1) && !visited.has(keyOf(nx, ny))) {
          chosenTurn = candidateTurn;
          break;
        }
      }
      if (!chosenTurn) break;
      dir = turnDir(dir, chosenTurn);
      instrs.push({ action: chosenTurn });
    }

    const steps = randInt(rng, 1, 2);
    let moved = 0;
    for (let s = 0; s < steps; s++) {
      const nx = x + DIR_DELTAS[dir].x;
      const ny = y + DIR_DELTAS[dir].y;
      if (!inInnerBounds(nx, ny, width, height, 1) || visited.has(keyOf(nx, ny))) {
        break;
      }
      x = nx;
      y = ny;
      visited.add(keyOf(x, y));
      path.push({ x, y });
      grid[y][x] = { kind: 'floor' };
      instrs.push({ action: 'forward' });
      moved++;
    }
    if (moved === 0) break;
  }

  if (instrs.length < 5 || path.length < 4) return null;

  const goalPt = path[path.length - 1];
  grid[goalPt.y][goalPt.x] = { kind: 'goal' };
  const bonusItem = path.length >= 4 ? path[Math.floor(path.length / 2)] : undefined;

  carveSceneryWalls(grid, rng, visited);

  const goldMax = instrs.length;
  const slotLimits = { main: goldMax + 2, r1: 0, r2: 0 };
  const program = createEmptyProgram(slotLimits);
  instrs.forEach((ins, idx) => {
    program.main[idx] = ins;
  });

  const titlePool = CHAPTER_TITLES[1];
  const baseTitle = titlePool[Math.abs(seed) % titlePool.length];
  const suffix = ` #${(Math.abs(seed) % 90) + 10}`;

  return {
    minTicks: 5,
    program,
    level: {
      id: `gen-ch1-${seed}`,
      chapterId: 1,
      orderInChapter: 100 + (Math.abs(seed) % 900),
      title: { en: `${baseTitle.en}${suffix}`, es: `${baseTitle.es}${suffix}` },
      biome: CHAPTER_BIOMES[1],
      width,
      height,
      grid,
      start,
      ...(bonusItem ? { bonusItem } : {}),
      slotLimits,
      allowedActions: ['forward', 'left', 'right'],
      allowedSignals: [],
      stars: { goldMaxBlocks: goldMax, silverMaxBlocks: goldMax + 2 },
    },
  };
}

function buildCh2Candidate(seed: number, rng: () => number): CandidatePuzzle | null {
  const width = 7;
  const height = 7;
  const grid = createWaterGrid(width, height);

  const turn: 'left' | 'right' = rng() < 0.5 ? 'left' : 'right';
  const useSlide = rng() < 0.5;
  const pattern: Instruction[] = useSlide
    ? [{ action: 'forward' }, { action: turn }, { action: 'forward' }]
    : [{ action: 'forward' }, { action: 'forward' }, { action: turn }];

  const reps = 3;
  // Pick start near center-corner so 3 reps stay comfortably in [1..5]
  let x = randInt(rng, 1, 5);
  let y = randInt(rng, 1, 5);
  let dir = randInt(rng, 0, 3) as Direction;
  const start = { x, y, dir };

  const visited = new Set<string>([keyOf(x, y)]);
  const path: Point[] = [{ x, y }];
  grid[y][x] = { kind: 'floor' };

  for (let rep = 0; rep < reps; rep++) {
    for (let i = 0; i < pattern.length; i++) {
      const ins = pattern[i];
      if (ins.action === 'left' || ins.action === 'right') {
        dir = turnDir(dir, ins.action);
        continue;
      }
      const dx = DIR_DELTAS[dir].x;
      const dy = DIR_DELTAS[dir].y;
      if (useSlide && i === 0) {
        // 1 slide tile + landing floor tile (2 tiles in 1 forward)
        const sx = x + dx;
        const sy = y + dy;
        const lx = x + dx * 2;
        const ly = y + dy * 2;
        if (
          !inInnerBounds(sx, sy, width, height, 0) ||
          !inInnerBounds(lx, ly, width, height, 0) ||
          visited.has(keyOf(sx, sy)) ||
          visited.has(keyOf(lx, ly))
        ) {
          return null;
        }
        grid[sy][sx] = { kind: 'slide' };
        grid[ly][lx] = { kind: 'floor' };
        visited.add(keyOf(sx, sy));
        visited.add(keyOf(lx, ly));
        path.push({ x: lx, y: ly });
        x = lx;
        y = ly;
      } else {
        const nx = x + dx;
        const ny = y + dy;
        if (!inInnerBounds(nx, ny, width, height, 0) || visited.has(keyOf(nx, ny))) {
          return null;
        }
        grid[ny][nx] = { kind: 'floor' };
        visited.add(keyOf(nx, ny));
        path.push({ x: nx, y: ny });
        x = nx;
        y = ny;
      }
    }
  }

  const goalPt = path[path.length - 1];
  grid[goalPt.y][goalPt.x] = { kind: 'goal' };
  const bonusItem = path[Math.floor(path.length / 2)];
  carveSceneryWalls(grid, rng, visited);

  const goldMax = reps + pattern.length; // 6 blocks
  const slotLimits = { main: reps + 1, r1: pattern.length + 1, r2: 0 };
  const program = createEmptyProgram(slotLimits);
  for (let i = 0; i < reps; i++) program.main[i] = { action: 'call1' };
  pattern.forEach((ins, i) => {
    program.r1[i] = ins;
  });

  const titlePool = CHAPTER_TITLES[2];
  const baseTitle = titlePool[Math.abs(seed) % titlePool.length];
  const suffix = ` #${(Math.abs(seed) % 90) + 10}`;

  return {
    minTicks: 5,
    program,
    level: {
      id: `gen-ch2-${seed}`,
      chapterId: 2,
      orderInChapter: 100 + (Math.abs(seed) % 900),
      title: { en: `${baseTitle.en}${suffix}`, es: `${baseTitle.es}${suffix}` },
      biome: CHAPTER_BIOMES[2],
      width,
      height,
      grid,
      start,
      bonusItem,
      slotLimits,
      allowedActions: ['forward', 'left', 'right', 'call1'],
      allowedSignals: [],
      stars: { goldMaxBlocks: goldMax, silverMaxBlocks: goldMax + 2 },
    },
  };
}

function buildCh3Candidate(seed: number, rng: () => number): CandidatePuzzle | null {
  const width = 7;
  const height = 7;
  const grid = createWaterGrid(width, height);
  const variant = rng() < 0.5 ? 'bounce_bridge' : 'boulder_bridge';

  // Fixed clean cardinal orientation then rotated/mirrored by seed for variety
  const dir = randInt(rng, 0, 3) as Direction;
  const turn: 'left' | 'right' = rng() < 0.5 ? 'left' : 'right';
  const oppTurn: 'left' | 'right' = turn === 'left' ? 'right' : 'left';

  let x = 3;
  let y = 3;
  // Back up slightly from center opposite dir
  x -= DIR_DELTAS[dir].x * 2;
  y -= DIR_DELTAS[dir].y * 2;
  if (!inInnerBounds(x, y, width, height, 0)) {
    x = 3;
    y = 3;
  }
  const start = { x, y, dir };
  const visited = new Set<string>([keyOf(x, y)]);
  grid[y][x] = { kind: 'floor' };

  const instrs: Instruction[] = [];
  const movableBlocks: Point[] = [];
  let bonusItem: Point | undefined;

  if (variant === 'bounce_bridge') {
    // F onto bounce -> vaults over water onto switch1, turn, F, F over bridge1, oppTurn, F to goal
    const bx = x + DIR_DELTAS[dir].x;
    const by = y + DIR_DELTAS[dir].y;
    const gapX = x + DIR_DELTAS[dir].x * 2;
    const gapY = y + DIR_DELTAS[dir].y * 2;
    const swX = x + DIR_DELTAS[dir].x * 3;
    const swY = y + DIR_DELTAS[dir].y * 3;

    if (
      !inInnerBounds(bx, by, width, height, 0) ||
      !inInnerBounds(swX, swY, width, height, 0)
    ) {
      return null;
    }
    grid[by][bx] = { kind: 'bounce' };
    visited.add(keyOf(bx, by));
    visited.add(keyOf(gapX, gapY)); // keep water gap clear!
    grid[swY][swX] = { kind: 'floor', switchChannel: 1 };
    visited.add(keyOf(swX, swY));
    instrs.push({ action: 'forward' });

    const d2 = turnDir(dir, turn);
    instrs.push({ action: turn });

    const m1x = swX + DIR_DELTAS[d2].x;
    const m1y = swY + DIR_DELTAS[d2].y;
    const brX = swX + DIR_DELTAS[d2].x * 2;
    const brY = swY + DIR_DELTAS[d2].y * 2;
    if (
      !inInnerBounds(m1x, m1y, width, height, 0) ||
      !inInnerBounds(brX, brY, width, height, 0) ||
      visited.has(keyOf(m1x, m1y)) ||
      visited.has(keyOf(brX, brY))
    ) {
      return null;
    }
    grid[m1y][m1x] = { kind: 'floor' };
    bonusItem = { x: m1x, y: m1y };
    grid[brY][brX] = { kind: 'floor', bridgeChannel: 1, bridgeInitiallyOpen: false };
    visited.add(keyOf(m1x, m1y));
    visited.add(keyOf(brX, brY));
    instrs.push({ action: 'forward' }, { action: 'forward' });

    const d3 = turnDir(d2, oppTurn);
    instrs.push({ action: oppTurn });
    const gx = brX + DIR_DELTAS[d3].x;
    const gy = brY + DIR_DELTAS[d3].y;
    if (!inInnerBounds(gx, gy, width, height, 0) || visited.has(keyOf(gx, gy))) {
      return null;
    }
    grid[gy][gx] = { kind: 'goal' };
    visited.add(keyOf(gx, gy));
    instrs.push({ action: 'forward' });
  } else {
    // Boulder push + switch + bridge
    // F, F (pushes boulder 1 tile forward to wall), turn, F (switch), F (bridge), F (goal)
    const p1x = x + DIR_DELTAS[dir].x;
    const p1y = y + DIR_DELTAS[dir].y;
    const bStartX = x + DIR_DELTAS[dir].x * 2;
    const bStartY = y + DIR_DELTAS[dir].y * 2;
    const bDestX = x + DIR_DELTAS[dir].x * 3;
    const bDestY = y + DIR_DELTAS[dir].y * 3;
    const wallX = x + DIR_DELTAS[dir].x * 4;
    const wallY = y + DIR_DELTAS[dir].y * 4;

    if (
      !inInnerBounds(bStartX, bStartY, width, height, 0) ||
      !inInnerBounds(bDestX, bDestY, width, height, 0) ||
      !inInnerBounds(wallX, wallY, width, height, 0)
    ) {
      return null;
    }
    grid[p1y][p1x] = { kind: 'floor' };
    grid[bStartY][bStartX] = { kind: 'floor' };
    grid[bDestY][bDestX] = { kind: 'floor' };
    grid[wallY][wallX] = { kind: 'wall' };
    movableBlocks.push({ x: bStartX, y: bStartY });
    bonusItem = { x: p1x, y: p1y };
    visited.add(keyOf(p1x, p1y));
    visited.add(keyOf(bStartX, bStartY));
    visited.add(keyOf(bDestX, bDestY));
    visited.add(keyOf(wallX, wallY));

    instrs.push({ action: 'forward' }, { action: 'forward' });

    const d2 = turnDir(dir, turn);
    instrs.push({ action: turn });

    const swX = bStartX + DIR_DELTAS[d2].x;
    const swY = bStartY + DIR_DELTAS[d2].y;
    const brX = bStartX + DIR_DELTAS[d2].x * 2;
    const brY = bStartY + DIR_DELTAS[d2].y * 2;
    const gx = bStartX + DIR_DELTAS[d2].x * 3;
    const gy = bStartY + DIR_DELTAS[d2].y * 3;
    if (
      !inInnerBounds(swX, swY, width, height, 0) ||
      !inInnerBounds(brX, brY, width, height, 0) ||
      !inInnerBounds(gx, gy, width, height, 0) ||
      visited.has(keyOf(swX, swY)) ||
      visited.has(keyOf(brX, brY)) ||
      visited.has(keyOf(gx, gy))
    ) {
      return null;
    }
    grid[swY][swX] = { kind: 'floor', switchChannel: 1 };
    grid[brY][brX] = { kind: 'floor', bridgeChannel: 1, bridgeInitiallyOpen: false };
    grid[gy][gx] = { kind: 'goal' };
    visited.add(keyOf(swX, swY));
    visited.add(keyOf(brX, brY));
    visited.add(keyOf(gx, gy));

    instrs.push({ action: 'forward' }, { action: 'forward' }, { action: 'forward' });
  }

  const goldMax = instrs.length;
  const slotLimits = { main: goldMax + 2, r1: 3, r2: 0 };
  const program = createEmptyProgram(slotLimits);
  instrs.forEach((ins, idx) => {
    program.main[idx] = ins;
  });

  const titlePool = CHAPTER_TITLES[3];
  const baseTitle = titlePool[Math.abs(seed) % titlePool.length];
  const suffix = ` #${(Math.abs(seed) % 90) + 10}`;

  return {
    minTicks: 5,
    program,
    level: {
      id: `gen-ch3-${seed}`,
      chapterId: 3,
      orderInChapter: 100 + (Math.abs(seed) % 900),
      title: { en: `${baseTitle.en}${suffix}`, es: `${baseTitle.es}${suffix}` },
      biome: CHAPTER_BIOMES[3],
      width,
      height,
      grid,
      start,
      ...(bonusItem ? { bonusItem } : {}),
      ...(movableBlocks.length > 0 ? { movableBlocks } : {}),
      slotLimits,
      allowedActions: ['forward', 'left', 'right', 'call1'],
      allowedSignals: [],
      stars: { goldMaxBlocks: goldMax, silverMaxBlocks: goldMax + 2 },
    },
  };
}

function buildCh4Candidate(seed: number, rng: () => number): CandidatePuzzle | null {
  const width = 7;
  const height = 7;
  const grid = createWaterGrid(width, height);

  const motif = rng() < 0.55 ? 'staircase' : 'spiral';
  const turnA: 'left' | 'right' = rng() < 0.5 ? 'left' : 'right';
  const turnB: 'left' | 'right' = turnA === 'left' ? 'right' : 'left';

  const r1Pattern: Instruction[] =
    motif === 'staircase'
      ? [
          { action: 'forward' },
          { action: turnA },
          { action: 'forward' },
          { action: turnB },
          { action: 'call1' },
        ]
      : [
          { action: 'forward' },
          { action: 'forward' },
          { action: 'forward' },
          { action: turnA },
          { action: 'call1' },
        ];

  let x = randInt(rng, 1, 5);
  let y = randInt(rng, 1, 5);
  let dir = randInt(rng, 0, 3) as Direction;
  const start = { x, y, dir };

  const visited = new Set<string>([keyOf(x, y)]);
  const path: Point[] = [{ x, y }];
  grid[y][x] = { kind: 'floor' };

  const reps = motif === 'staircase' ? randInt(rng, 3, 4) : 3;
  let ticks = 0;

  for (let rep = 0; rep < reps; rep++) {
    for (const ins of r1Pattern) {
      if (ins.action === 'call1') continue;
      if (ins.action === 'left' || ins.action === 'right') {
        // Stop on final turn of last rep if we already have >= 10 ticks
        if (rep === reps - 1 && ticks >= 10) break;
        dir = turnDir(dir, ins.action);
        ticks++;
        continue;
      }
      const nx = x + DIR_DELTAS[dir].x;
      const ny = y + DIR_DELTAS[dir].y;
      if (!inInnerBounds(nx, ny, width, height, 0) || visited.has(keyOf(nx, ny))) {
        return null;
      }
      x = nx;
      y = ny;
      visited.add(keyOf(x, y));
      path.push({ x, y });
      const useCrumble = ticks > 0 && rng() < 0.45;
      grid[y][x] = { kind: useCrumble ? 'crumble' : 'floor' };
      ticks++;
    }
  }

  if (ticks < 10) return null;

  const goalPt = path[path.length - 1];
  grid[goalPt.y][goalPt.x] = { kind: 'goal' };
  const bonusItem = path[Math.floor(path.length / 2)];
  // Ensure bonus tile is solid floor or crumble (already placed)

  const goldMax = 1 + r1Pattern.length; // 6 blocks
  const slotLimits = { main: 2, r1: r1Pattern.length + 1, r2: 0 };
  const program = createEmptyProgram(slotLimits);
  program.main[0] = { action: 'call1' };
  r1Pattern.forEach((ins, idx) => {
    program.r1[idx] = ins;
  });

  const titlePool = CHAPTER_TITLES[4];
  const baseTitle = titlePool[Math.abs(seed) % titlePool.length];
  const suffix = ` #${(Math.abs(seed) % 90) + 10}`;

  return {
    minTicks: 10,
    program,
    level: {
      id: `gen-ch4-${seed}`,
      chapterId: 4,
      orderInChapter: 100 + (Math.abs(seed) % 900),
      title: { en: `${baseTitle.en}${suffix}`, es: `${baseTitle.es}${suffix}` },
      biome: CHAPTER_BIOMES[4],
      width,
      height,
      grid,
      start,
      bonusItem,
      slotLimits,
      allowedActions: ['forward', 'left', 'right', 'call1'],
      allowedSignals: [],
      stars: { goldMaxBlocks: goldMax, silverMaxBlocks: goldMax + 2 },
    },
  };
}

function buildCh5Candidate(seed: number, rng: () => number): CandidatePuzzle | null {
  const width = 7;
  const height = 7;
  const grid = createWaterGrid(width, height);

  let x = randInt(rng, 1, 5);
  let y = randInt(rng, 1, 5);
  let dir = randInt(rng, 0, 3) as Direction;
  const start = { x, y, dir };

  const visited = new Set<string>([keyOf(x, y)]);
  const path: Point[] = [{ x, y }];
  grid[y][x] = { kind: 'floor' };

  const numTurns = randInt(rng, 3, 4);
  let ticks = 0;
  let usedRight = false;
  let usedLeft = false;

  for (let leg = 0; leg <= numTurns; leg++) {
    const legLen = leg === 0 ? randInt(rng, 2, 3) : randInt(rng, 1, 3);
    for (let s = 0; s < legLen; s++) {
      const nx = x + DIR_DELTAS[dir].x;
      const ny = y + DIR_DELTAS[dir].y;
      if (!inInnerBounds(nx, ny, width, height, 0) || visited.has(keyOf(nx, ny))) {
        return null;
      }
      x = nx;
      y = ny;
      visited.add(keyOf(x, y));
      path.push({ x, y });
      grid[y][x] = { kind: 'floor' };
      ticks++;
    }

    if (leg < numTurns) {
      // Pick turn direction that can advance at least 1 step
      const tryFirst: 'left' | 'right' = rng() < 0.5 ? 'right' : 'left';
      const trySecond: 'left' | 'right' = tryFirst === 'right' ? 'left' : 'right';
      let chosen: 'left' | 'right' | null = null;
      for (const t of [tryFirst, trySecond]) {
        const nd = turnDir(dir, t);
        const nx = x + DIR_DELTAS[nd].x;
        const ny = y + DIR_DELTAS[nd].y;
        if (inInnerBounds(nx, ny, width, height, 0) && !visited.has(keyOf(nx, ny))) {
          chosen = t;
          break;
        }
      }
      if (!chosen) return null;

      // Mark current corner tile with amber (right) or coral (left)
      const sig: SignalColor = chosen === 'right' ? 'amber' : 'coral';
      grid[y][x] = { kind: 'floor', signal: sig };
      if (chosen === 'right') usedRight = true;
      else usedLeft = true;
      dir = turnDir(dir, chosen);
      ticks++;
    }
  }

  if (ticks < 10 || (!usedRight && !usedLeft)) return null;

  const goalPt = path[path.length - 1];
  grid[goalPt.y][goalPt.x] = { kind: 'goal' };

  const r1Pattern: Instruction[] = [];
  const allowedSignals: SignalColor[] = [];
  if (usedRight) {
    r1Pattern.push({ action: 'right', condition: 'amber' });
    allowedSignals.push('amber');
  }
  if (usedLeft) {
    r1Pattern.push({ action: 'left', condition: 'coral' });
    allowedSignals.push('coral');
  }
  r1Pattern.push({ action: 'forward' }, { action: 'call1' });

  const goldMax = 1 + r1Pattern.length;
  const slotLimits = { main: 2, r1: r1Pattern.length + 1, r2: 0 };
  const program = createEmptyProgram(slotLimits);
  program.main[0] = { action: 'call1' };
  r1Pattern.forEach((ins, idx) => {
    program.r1[idx] = ins;
  });

  const titlePool = CHAPTER_TITLES[5];
  const baseTitle = titlePool[Math.abs(seed) % titlePool.length];
  const suffix = ` #${(Math.abs(seed) % 90) + 10}`;

  return {
    minTicks: 10,
    program,
    level: {
      id: `gen-ch5-${seed}`,
      chapterId: 5,
      orderInChapter: 100 + (Math.abs(seed) % 900),
      title: { en: `${baseTitle.en}${suffix}`, es: `${baseTitle.es}${suffix}` },
      biome: CHAPTER_BIOMES[5],
      width,
      height,
      grid,
      start,
      slotLimits,
      allowedActions: ['forward', 'left', 'right', 'call1'],
      allowedSignals,
      stars: { goldMaxBlocks: goldMax, silverMaxBlocks: goldMax + 2 },
    },
  };
}

function buildCh6Candidate(seed: number, rng: () => number): CandidatePuzzle | null {
  const width = 7;
  const height = 7;
  const grid = createWaterGrid(width, height);
  const useTwin = seed % 2 === 0;

  if (useTwin) {
    // Twin synchronized puzzle with rune loop + portal warp
    const turnA: 'left' | 'right' = rng() < 0.5 ? 'right' : 'left';
    const turnB: 'left' | 'right' = turnA === 'right' ? 'left' : 'right';
    const sigA: SignalColor = turnA === 'right' ? 'amber' : 'coral';
    const sigB: SignalColor = turnB === 'right' ? 'amber' : 'coral';
    const l1 = randInt(rng, 1, 2);
    const l2 = 2;
    const l3 = randInt(rng, 1, 2);

    // Player starts on left half facing North(0)
    const pStart = { x: turnA === 'right' ? 1 : 2, y: 5, dir: 0 as Direction };
    const pUsed = new Set<string>([keyOf(pStart.x, pStart.y)]);
    grid[pStart.y][pStart.x] = { kind: 'floor' };

    let px = pStart.x;
    let py = pStart.y;
    let pDir = pStart.dir;

    for (let i = 0; i < l1; i++) {
      px += DIR_DELTAS[pDir].x;
      py += DIR_DELTAS[pDir].y;
      grid[py][px] = { kind: 'floor' };
      pUsed.add(keyOf(px, py));
    }
    grid[py][px] = { kind: 'floor', signal: sigA };
    pDir = turnDir(pDir, turnA);

    for (let i = 0; i < l2; i++) {
      px += DIR_DELTAS[pDir].x;
      py += DIR_DELTAS[pDir].y;
      if (!inInnerBounds(px, py, width, height, 0) || pUsed.has(keyOf(px, py))) return null;
      grid[py][px] = { kind: 'floor' };
      pUsed.add(keyOf(px, py));
    }
    grid[py][px] = { kind: 'floor', signal: sigB };
    pDir = turnDir(pDir, turnB);

    for (let i = 0; i < l3; i++) {
      px += DIR_DELTAS[pDir].x;
      py += DIR_DELTAS[pDir].y;
      if (!inInnerBounds(px, py, width, height, 0) || pUsed.has(keyOf(px, py))) return null;
      grid[py][px] = { kind: 'floor' };
      pUsed.add(keyOf(px, py));
    }
    grid[py][px] = { kind: 'goal' };

    // Twin starts on right half facing South(2), mirrors relative motion via Portal A
    const tStart = { x: 5, y: 0, dir: 2 as Direction };
    if (pUsed.has(keyOf(tStart.x, tStart.y))) return null;
    grid[tStart.y][tStart.x] = { kind: 'floor' };
    const allUsed = new Set<string>(pUsed);
    allUsed.add(keyOf(tStart.x, tStart.y));

    let tx = tStart.x;
    let ty = tStart.y;
    let tDir = tStart.dir;

    for (let i = 0; i < l1; i++) {
      tx += DIR_DELTAS[tDir].x;
      ty += DIR_DELTAS[tDir].y;
      if (!inInnerBounds(tx, ty, width, height, 0) || allUsed.has(keyOf(tx, ty))) return null;
      grid[ty][tx] = { kind: 'floor' };
      allUsed.add(keyOf(tx, ty));
    }
    tDir = turnDir(tDir, turnA);
    tx += DIR_DELTAS[tDir].x;
    ty += DIR_DELTAS[tDir].y;
    if (!inInnerBounds(tx, ty, width, height, 0) || allUsed.has(keyOf(tx, ty))) return null;
    grid[ty][tx] = { kind: 'floor', portalId: 'A' };
    allUsed.add(keyOf(tx, ty));

    // Portal exit near right edge preserving tDir
    const exitX = tDir === 3 ? 6 : 4;
    const exitY = 4;
    if (allUsed.has(keyOf(exitX, exitY))) return null;
    grid[exitY][exitX] = { kind: 'floor', portalId: 'A' };
    allUsed.add(keyOf(exitX, exitY));
    tx = exitX;
    ty = exitY;

    // Complete remaining l2 - 1 steps
    for (let i = 1; i < l2; i++) {
      tx += DIR_DELTAS[tDir].x;
      ty += DIR_DELTAS[tDir].y;
      if (!inInnerBounds(tx, ty, width, height, 0) || allUsed.has(keyOf(tx, ty))) return null;
      grid[ty][tx] = { kind: 'floor' };
      allUsed.add(keyOf(tx, ty));
    }
    tDir = turnDir(tDir, turnB);
    for (let i = 0; i < l3; i++) {
      tx += DIR_DELTAS[tDir].x;
      ty += DIR_DELTAS[tDir].y;
      if (!inInnerBounds(tx, ty, width, height, 0) || allUsed.has(keyOf(tx, ty))) return null;
      grid[ty][tx] = { kind: 'floor' };
      allUsed.add(keyOf(tx, ty));
    }
    grid[ty][tx] = { kind: 'goal' };

    const r1Pattern: Instruction[] = [
      { action: 'right', condition: 'amber' },
      { action: 'left', condition: 'coral' },
      { action: 'forward' },
      { action: 'call1' },
    ];
    const goldMax = 1 + r1Pattern.length; // 5 blocks
    const slotLimits = { main: 2, r1: r1Pattern.length + 1, r2: 2 };
    const program = createEmptyProgram(slotLimits);
    program.main[0] = { action: 'call1' };
    r1Pattern.forEach((ins, idx) => {
      program.r1[idx] = ins;
    });

    const titlePool = CHAPTER_TITLES[6];
    const baseTitle = titlePool[Math.abs(seed) % titlePool.length];
    const suffix = ` #${(Math.abs(seed) % 90) + 10}`;

    return {
      minTicks: 5,
      program,
      level: {
        id: `gen-ch6-${seed}`,
        chapterId: 6,
        orderInChapter: 100 + (Math.abs(seed) % 900),
        title: { en: `${baseTitle.en}${suffix}`, es: `${baseTitle.es}${suffix}` },
        biome: CHAPTER_BIOMES[6],
        width,
        height,
        grid,
        start: pStart,
        twinStart: tStart,
        slotLimits,
        allowedActions: ['forward', 'left', 'right', 'call1', 'call2'],
        allowedSignals: ['amber', 'coral'],
        stars: { goldMaxBlocks: goldMax, silverMaxBlocks: goldMax + 2 },
      },
    };
  }

  // Portal + Track [2] journey: main = [call2, turnB, call2], r2 = [call1, turnA, call1], r1 = [F, F]
  const turnA: 'left' | 'right' = rng() < 0.5 ? 'right' : 'left';
  const turnB: 'left' | 'right' = rng() < 0.5 ? 'left' : 'right';
  const startDir = randInt(rng, 0, 3) as Direction;

  let x = randInt(rng, 1, 5);
  let y = randInt(rng, 1, 5);
  let dir = startDir;
  const start = { x, y, dir };
  const visited = new Set<string>([keyOf(x, y)]);
  grid[y][x] = { kind: 'floor' };

  const stepForward = (count: number): Point | null => {
    for (let i = 0; i < count; i++) {
      x += DIR_DELTAS[dir].x;
      y += DIR_DELTAS[dir].y;
      if (!inInnerBounds(x, y, width, height, 0) || visited.has(keyOf(x, y))) return null;
      grid[y][x] = { kind: 'floor' };
      visited.add(keyOf(x, y));
    }
    return { x, y };
  };

  if (!stepForward(2)) return null;
  dir = turnDir(dir, turnA);
  const portalIn = stepForward(2);
  if (!portalIn) return null;
  grid[portalIn.y][portalIn.x] = { kind: 'floor', portalId: 'A' };

  // Find a portal exit somewhere unvisited so second call2 fits in bounds
  let foundSecondHalf = false;
  for (let tryIdx = 0; tryIdx < 20; tryIdx++) {
    const px = randInt(rng, 0, width - 1);
    const py = randInt(rng, 0, height - 1);
    if (visited.has(keyOf(px, py))) continue;

    let d2 = turnDir(dir, turnB);
    const segA: Point[] = [{ x: px, y: py }];
    let cx = px;
    let cy = py;
    let ok = true;
    for (let i = 0; i < 2; i++) {
      cx += DIR_DELTAS[d2].x;
      cy += DIR_DELTAS[d2].y;
      if (!inInnerBounds(cx, cy, width, height, 0) || visited.has(keyOf(cx, cy)) || segA.some((p) => p.x === cx && p.y === cy)) {
        ok = false;
        break;
      }
      segA.push({ x: cx, y: cy });
    }
    if (!ok) continue;

    d2 = turnDir(d2, turnA);
    for (let i = 0; i < 2; i++) {
      cx += DIR_DELTAS[d2].x;
      cy += DIR_DELTAS[d2].y;
      if (!inInnerBounds(cx, cy, width, height, 0) || visited.has(keyOf(cx, cy)) || segA.some((p) => p.x === cx && p.y === cy)) {
        ok = false;
        break;
      }
      segA.push({ x: cx, y: cy });
    }
    if (!ok) continue;

    for (const p of segA) {
      grid[p.y][p.x] = { kind: 'floor' };
      visited.add(keyOf(p.x, p.y));
    }
    grid[px][py] = { kind: 'floor', portalId: 'A' };
    grid[cy][cx] = { kind: 'goal' };
    foundSecondHalf = true;
    break;
  }
  if (!foundSecondHalf) return null;

  const slotLimits = { main: 4, r1: 3, r2: 3 };
  const program = createEmptyProgram(slotLimits);
  program.main[0] = { action: 'call2' };
  program.main[1] = { action: turnB };
  program.main[2] = { action: 'call2' };
  program.r2[0] = { action: 'call1' };
  program.r2[1] = { action: turnA };
  program.r2[2] = { action: 'call1' };
  program.r1[0] = { action: 'forward' };
  program.r1[1] = { action: 'forward' };

  const goldMax = countProgramBlocks(program);
  const titlePool = CHAPTER_TITLES[6];
  const baseTitle = titlePool[Math.abs(seed) % titlePool.length];
  const suffix = ` #${(Math.abs(seed) % 90) + 10}`;

  return {
    minTicks: 10,
    program,
    level: {
      id: `gen-ch6-${seed}`,
      chapterId: 6,
      orderInChapter: 100 + (Math.abs(seed) % 900),
      title: { en: `${baseTitle.en}${suffix}`, es: `${baseTitle.es}${suffix}` },
      biome: CHAPTER_BIOMES[6],
      width,
      height,
      grid,
      start,
      bonusItem: portalIn,
      slotLimits,
      allowedActions: ['forward', 'left', 'right', 'call1', 'call2'],
      allowedSignals: [],
      stars: { goldMaxBlocks: goldMax, silverMaxBlocks: goldMax + 2 },
    },
  };
}

function programUsesAction(program: ProgramSlots, action: ActionKind): boolean {
  return [...program.main, ...program.r1, ...program.r2].some(
    (s) => s !== null && s.action === action
  );
}

function programUsesConditionals(program: ProgramSlots): boolean {
  return [...program.main, ...program.r1, ...program.r2].some(
    (s) => s !== null && s.condition !== undefined
  );
}

export function generateProceduralLevel(seed: number, chapterId: number): LevelDef | null {
  const rng = mulberry32(seed + chapterId * 10007);

  let candidate: CandidatePuzzle | null = null;
  switch (chapterId) {
    case 1:
      candidate = buildCh1Candidate(seed, rng);
      break;
    case 2:
      candidate = buildCh2Candidate(seed, rng);
      break;
    case 3:
      candidate = buildCh3Candidate(seed, rng);
      break;
    case 4:
      candidate = buildCh4Candidate(seed, rng);
      break;
    case 5:
      candidate = buildCh5Candidate(seed, rng);
      break;
    case 6:
      candidate = buildCh6Candidate(seed, rng);
      break;
    default:
      return null;
  }

  if (!candidate) return null;

  const { level, program, minTicks } = candidate;
  const sim = simulateProgram(level, program);
  if (sim.finalStatus !== 'won' || sim.ticksExecuted < minTicks) {
    return null;
  }
  if (level.bonusItem && sim.starsEarned < 3) {
    return null;
  }

  const goldBlocks = countProgramBlocks(program);
  const solveRes = solveLevel(level, {
    maxBlocks: Math.min(6, goldBlocks),
    maxSearchPrograms: 3500,
  });

  if (solveRes.solvable) {
    if (chapterId >= 2 && solveRes.minBlocks <= 2) {
      return null;
    }
    if ((chapterId === 2 || chapterId === 4 || chapterId === 5) && !solveRes.usesRoutine1) {
      return null;
    }
    if (chapterId === 5 && !solveRes.usesConditionals) {
      return null;
    }
    if (solveRes.minBlocks < level.stars.goldMaxBlocks) {
      level.stars.goldMaxBlocks = solveRes.minBlocks;
      level.stars.silverMaxBlocks = solveRes.minBlocks + 2;
    }
  }

  const scoreInput: SolveResult = solveRes.solvable
    ? solveRes
    : {
        solvable: true,
        minBlocks: goldBlocks,
        solution: program,
        ticksExecuted: sim.ticksExecuted,
        statesExplored: solveRes.statesExplored,
        usesRoutine1: programUsesAction(program, 'call1'),
        usesRoutine2: programUsesAction(program, 'call2'),
        usesConditionals: programUsesConditionals(program),
      };

  level.difficultyScore = computeDifficultyScore(level, scoreInput);
  return level;
}

export function generateLevelPack(seedsPerChapter = 2): LevelDef[] {
  const levels: LevelDef[] = [];

  for (let chapterId = 1; chapterId <= 6; chapterId++) {
    const chapterLevels: LevelDef[] = [];
    for (let attempt = 1; attempt <= 60 && chapterLevels.length < seedsPerChapter; attempt++) {
      const seed = chapterId * 1000 + attempt * 17;
      const lvl = generateProceduralLevel(seed, chapterId);
      if (lvl) {
        chapterLevels.push(lvl);
      }
    }

    chapterLevels.sort((a, b) => (a.difficultyScore ?? 0) - (b.difficultyScore ?? 0));
    chapterLevels.forEach((lvl, idx) => {
      lvl.orderInChapter = 10 + idx;
    });
    levels.push(...chapterLevels);
  }

  return levels;
}
