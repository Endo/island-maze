import {
  ActionKind,
  getLevelBonusItems,
  Instruction,
  LevelDef,
  ProgramSlots,
  SignalColor,
} from './types.ts';
import { createEmptyProgram, simulateProgramInternal } from './simulator.ts';

export interface SolveResult {
  solvable: boolean;
  minBlocks: number;
  solution: ProgramSlots | null;
  ticksExecuted: number;
  statesExplored: number;
  usesRoutine1: boolean;
  usesRoutine2: boolean;
  usesConditionals: boolean;
}

interface TrackSplit {
  main: number;
  r1: number;
  r2: number;
}

function getUsableSignals(level: LevelDef): SignalColor[] {
  if (level.allowedSignals.length === 0) return [];
  const hasFlip =
    level.allowedActions.includes('flip') ||
    level.grid.some((row) => row.some((tile) => Boolean(tile.autoFlipSignal)));
  if (hasFlip) return [...level.allowedSignals];

  const present = new Set<SignalColor>();
  for (let y = 0; y < level.height; y++) {
    for (let x = 0; x < level.width; x++) {
      const sig = level.grid[y][x].signal;
      if (sig) present.add(sig);
    }
  }
  return level.allowedSignals.filter((sig) => present.has(sig));
}

function buildSplits(level: LevelDef, k: number): TrackSplit[] {
  const { main: maxM, r1: maxR1, r2: maxR2 } = level.slotLimits;
  const allowCall1 = level.allowedActions.includes('call1') && maxR1 > 0;
  const allowCall2 = level.allowedActions.includes('call2') && maxR2 > 0;

  const splits: TrackSplit[] = [];
  const r1Limit = allowCall1 ? Math.min(maxR1, k - 1) : 0;
  const r2Limit = allowCall2 ? Math.min(maxR2, k - 1) : 0;

  for (let m = 1; m <= Math.min(maxM, k); m++) {
    const rem = k - m;
    for (let r1 = 0; r1 <= Math.min(r1Limit, rem); r1++) {
      const r2 = rem - r1;
      if (r2 < 0 || r2 > r2Limit) continue;
      splits.push({ main: m, r1, r2 });
    }
  }

  // Order: no routines first, then r1-only (smallest main first), then r2
  splits.sort((a, b) => {
    const aCat = a.r2 > 0 ? 2 : a.r1 > 0 ? 1 : 0;
    const bCat = b.r2 > 0 ? 2 : b.r1 > 0 ? 1 : 0;
    if (aCat !== bCat) return aCat - bCat;
    return a.main - b.main;
  });

  return splits;
}

function cloneProgramToLimits(
  level: LevelDef,
  mainBuf: Instruction[],
  r1Buf: Instruction[],
  r2Buf: Instruction[]
): ProgramSlots {
  const program = createEmptyProgram(level.slotLimits);
  for (let i = 0; i < mainBuf.length; i++) {
    program.main[i] = { ...mainBuf[i] };
  }
  for (let i = 0; i < r1Buf.length; i++) {
    program.r1[i] = { ...r1Buf[i] };
  }
  for (let i = 0; i < r2Buf.length; i++) {
    program.r2[i] = { ...r2Buf[i] };
  }
  return program;
}

export function solveLevel(
  level: LevelDef,
  options?: {
    maxBlocks?: number;
    maxSearchPrograms?: number;
    requireBonus?: boolean;
    allowNestedCalls?: boolean;
  }
): SolveResult {
  const totalSlots =
    level.slotLimits.main + level.slotLimits.r1 + level.slotLimits.r2;
  const maxBlocks = Math.min(
    options?.maxBlocks ?? Math.min(7, level.stars.goldMaxBlocks),
    totalSlots
  );
  const maxSearchPrograms = options?.maxSearchPrograms ?? 12000;
  const hasBonus = getLevelBonusItems(level).length > 0;
  const requireBonus = options?.requireBonus ?? hasBonus;
  const allowNestedCalls = options?.allowNestedCalls ?? true;

  const usableSignals = getUsableSignals(level);
  const hasBothTurns =
    level.allowedActions.includes('left') &&
    level.allowedActions.includes('right');
  const startIsGoal =
    level.grid[level.start.y]?.[level.start.x]?.kind === 'goal';

  let statesExplored = 0;

  for (let k = 1; k <= maxBlocks; k++) {
    if (statesExplored >= maxSearchPrograms) break;

    const splits = buildSplits(level, k);
    const maxCondsForK =
      usableSignals.length > 0
        ? Math.min(k, Math.max(level.allowedActions.includes('return') ? 3 : 2, usableSignals.length))
        : 0;

    for (let targetConds = 0; targetConds <= maxCondsForK; targetConds++) {
      if (statesExplored >= maxSearchPrograms) break;

      for (const split of splits) {
        if (statesExplored >= maxSearchPrograms) break;

        const allowedForSplit: ActionKind[] = level.allowedActions
          .filter((a) => {
            if (a === 'call1' && split.r1 === 0) return false;
            if (a === 'call2' && split.r2 === 0) return false;
            return true;
          })
          .sort((a, b) => {
            const rank = (x: ActionKind) =>
              x === 'call1' ? 0 : x === 'call2' ? 1 : x === 'forward' ? 2 : 3;
            return rank(a) - rank(b);
          });

        const uncondInstrs: Instruction[] = allowedForSplit.map((action) => ({
          action,
        }));
        const condInstrs: Instruction[] = [];
        for (const sig of usableSignals) {
          for (const action of allowedForSplit) {
            condInstrs.push({ action, condition: sig });
          }
        }

        const mainBuf = new Array<Instruction>(split.main);
        const r1Buf = new Array<Instruction>(split.r1);
        const r2Buf = new Array<Instruction>(split.r2);

        const totalSlotsInSplit = split.main + split.r1 + split.r2;

        const search = (
          globalIdx: number,
          remConds: number,
          hasForward: boolean,
          mainCalls1: boolean,
          mainCalls2: boolean,
          r1Calls1: boolean,
          r1Calls2: boolean,
          r2Calls1: boolean,
          r2Calls2: boolean
        ): SolveResult | null => {
          if (statesExplored >= maxSearchPrograms) return null;

          const remSlots = totalSlotsInSplit - globalIdx;
          if (remConds < 0 || remConds > remSlots) return null;

          // Early prune right after main track is filled: if no routine is called at all, skip enumerating r1/r2!
          if (globalIdx === split.main) {
            if (split.r1 > 0 && split.r2 === 0 && !mainCalls1) return null;
            if (split.r2 > 0 && split.r1 === 0 && !mainCalls2) return null;
            if ((split.r1 > 0 || split.r2 > 0) && !mainCalls1 && !mainCalls2) return null;
          }

          if (globalIdx === totalSlotsInSplit) {
            if (!hasForward && !startIsGoal) return null;
            if (split.r1 > 0 && !mainCalls1 && !(split.r2 > 0 && mainCalls2 && r2Calls1)) {
              return null;
            }
            if (split.r2 > 0 && !mainCalls2 && !(split.r1 > 0 && mainCalls1 && r1Calls2)) {
              return null;
            }
            if ((split.r1 > 0 || split.r2 > 0) && !mainCalls1 && !mainCalls2) {
              return null;
            }
            // Unused param suppression / direct check for self-loop without any physical action
            void r1Calls1;
            void r2Calls2;

            const program = cloneProgramToLimits(level, mainBuf, r1Buf, r2Buf);
            statesExplored++;
            const sim = simulateProgramInternal(level, program, 160, false);
            if (
              sim.finalStatus === 'won' &&
              (!requireBonus || !hasBonus || sim.bonusCollected)
            ) {
              const usesRoutine1 =
                split.r1 > 0 &&
                (mainCalls1 || r2Calls1);
              const usesRoutine2 =
                split.r2 > 0 &&
                (mainCalls2 || r1Calls2);
              const usesConditionals = targetConds > 0;
              return {
                solvable: true,
                minBlocks: k,
                solution: program,
                ticksExecuted: sim.ticksExecuted,
                statesExplored,
                usesRoutine1,
                usesRoutine2,
                usesConditionals,
              };
            }
            return null;
          }

          let track: 'main' | 'r1' | 'r2';
          let slotIdx: number;
          let trackBuf: Instruction[];
          let trackLen: number;

          if (globalIdx < split.main) {
            track = 'main';
            slotIdx = globalIdx;
            trackBuf = mainBuf;
            trackLen = split.main;
          } else if (globalIdx < split.main + split.r1) {
            track = 'r1';
            slotIdx = globalIdx - split.main;
            trackBuf = r1Buf;
            trackLen = split.r1;
          } else {
            track = 'r2';
            slotIdx = globalIdx - split.main - split.r1;
            trackBuf = r2Buf;
            trackLen = split.r2;
          }

          const tryList = (list: Instruction[], isCond: boolean): SolveResult | null => {
            if (isCond && remConds === 0) return null;
            if (!isCond && remSlots - 1 < remConds) return null;

            const prev = slotIdx > 0 ? trackBuf[slotIdx - 1] : null;
            const prev2 = slotIdx > 1 ? trackBuf[slotIdx - 2] : null;

            for (let i = 0; i < list.length; i++) {
              const instr = list[i];

              // Prune unconditional left <-> right cancellations
              if (!isCond && prev && prev.condition === undefined) {
                if (
                  (prev.action === 'left' && instr.action === 'right') ||
                  (prev.action === 'right' && instr.action === 'left')
                ) {
                  continue;
                }
                if (
                  hasBothTurns &&
                  prev2 &&
                  prev2.condition === undefined &&
                  prev.action === instr.action &&
                  prev2.action === instr.action &&
                  (instr.action === 'left' || instr.action === 'right')
                ) {
                  continue;
                }
              }

              // Disallow nested Totem calls in chapters before Recursion is unlocked
              if (!allowNestedCalls && track !== 'main' && (instr.action === 'call1' || instr.action === 'call2')) {
                continue;
              }

              // Prune unconditional return (just truncates track) and return inside main
              if (instr.action === 'return' && (!isCond || track === 'main')) {
                continue;
              }

              // Prune unreachable slots after unconditional self-tail-call
              // (unless 'return' is allowed, which enables post-recursion unwinding after an earlier conditional Recall!)
              if (!isCond && slotIdx < trackLen - 1 && !level.allowedActions.includes('return')) {
                if (track === 'r1' && instr.action === 'call1') continue;
                if (track === 'r2' && instr.action === 'call2') continue;
              }

              trackBuf[slotIdx] = instr;
              const found = search(
                globalIdx + 1,
                remConds - (isCond ? 1 : 0),
                hasForward || instr.action === 'forward',
                mainCalls1 || (track === 'main' && instr.action === 'call1'),
                mainCalls2 || (track === 'main' && instr.action === 'call2'),
                r1Calls1 || (track === 'r1' && instr.action === 'call1'),
                r1Calls2 || (track === 'r1' && instr.action === 'call2'),
                r2Calls1 || (track === 'r2' && instr.action === 'call1'),
                r2Calls2 || (track === 'r2' && instr.action === 'call2')
              );
              if (found) return found;
            }
            return null;
          };

          const uncondFound = tryList(uncondInstrs, false);
          if (uncondFound) return uncondFound;

          if (remConds > 0) {
            const condFound = tryList(condInstrs, true);
            if (condFound) return condFound;
          }

          return null;
        };

        const found = search(
          0,
          targetConds,
          false,
          false,
          false,
          false,
          false,
          false,
          false
        );
        if (found) return found;
      }
    }
  }

  return {
    solvable: false,
    minBlocks: 0,
    solution: null,
    ticksExecuted: 0,
    statesExplored,
    usesRoutine1: false,
    usesRoutine2: false,
    usesConditionals: false,
  };
}

export function computeDifficultyScore(
  _level: LevelDef,
  solveResult: SolveResult
): number {
  const {
    minBlocks,
    statesExplored,
    ticksExecuted,
    usesRoutine1,
    usesConditionals,
    usesRoutine2,
  } = solveResult;

  return (
    minBlocks * 10 +
    Math.round(Math.log2(Math.max(2, statesExplored)) * 3) +
    Math.round((ticksExecuted / Math.max(1, minBlocks)) * 2) +
    (usesRoutine1 ? 15 : 0) +
    (usesConditionals ? 20 : 0) +
    (usesRoutine2 ? 25 : 0)
  );
}
