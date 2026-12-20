import { describe, expect, it } from 'vitest';
import {
  countProgramBlocks,
  createEmptyProgram,
  createInitialSnapshot,
  simulateProgram,
} from '../src/core/simulator.ts';
import { computeDifficultyScore, solveLevel } from '../src/core/solver.ts';
import { LevelDef, ProgramSlots, TileDef } from '../src/core/types.ts';

function makeGrid(rows: string[], overrides?: Record<string, TileDef>): TileDef[][] {
  return rows.map((row) =>
    row.split('').map((ch): TileDef => {
      if (overrides && overrides[ch]) {
        return { ...overrides[ch] };
      }
      switch (ch) {
        case '#':
          return { kind: 'wall' };
        case '~':
          return { kind: 'water' };
        case 'G':
          return { kind: 'goal' };
        case 'S':
          return { kind: 'slide' };
        case 'B':
          return { kind: 'bounce' };
        case 'C':
          return { kind: 'crumble' };
        case 'a':
          return { kind: 'floor', signal: 'amber' };
        case 'c':
          return { kind: 'floor', signal: 'coral' };
        case 's':
          return { kind: 'floor', signal: 'sky' };
        default:
          return { kind: 'floor' };
      }
    })
  );
}

function makeBaseLevel(
  rows: string[],
  partial?: Partial<LevelDef>,
  overrides?: Record<string, TileDef>
): LevelDef {
  const grid = makeGrid(rows, overrides);
  return {
    id: 'test-level',
    chapterId: 1,
    orderInChapter: 1,
    title: { en: 'Test', es: 'Prueba' },
    biome: 'meadow',
    width: grid[0].length,
    height: grid.length,
    grid,
    start: { x: 0, y: 0, dir: 1 },
    slotLimits: { main: 8, r1: 4, r2: 4 },
    allowedActions: ['forward', 'left', 'right', 'call1', 'call2', 'flip'],
    allowedSignals: ['amber', 'coral', 'sky'],
    stars: { goldMaxBlocks: 4, silverMaxBlocks: 6 },
    ...partial,
  };
}

describe('simulator helpers & basic execution', () => {
  it('createEmptyProgram & countProgramBlocks work accurately', () => {
    const prog = createEmptyProgram({ main: 5, r1: 3, r2: 0 });
    expect(prog.main).toHaveLength(5);
    expect(prog.r1).toHaveLength(3);
    expect(prog.r2).toHaveLength(0);
    expect(countProgramBlocks(prog)).toBe(0);

    prog.main[0] = { action: 'forward' };
    prog.r1[1] = { action: 'left', condition: 'amber' };
    expect(countProgramBlocks(prog)).toBe(2);
  });

  it('executes forward/turn sequence, reaches goal, and awards 3 stars without bonusItem', () => {
    const level = makeBaseLevel(
      [
        '..#',
        '#.#',
        '#.G',
      ],
      {
        start: { x: 0, y: 0, dir: 1 },
        stars: { goldMaxBlocks: 5, silverMaxBlocks: 6 },
      }
    );

    const prog = createEmptyProgram(level.slotLimits);
    prog.main[0] = { action: 'forward' }; // (1,0)
    prog.main[1] = { action: 'right' };   // South
    prog.main[2] = { action: 'forward' }; // (1,1)
    prog.main[3] = { action: 'forward' }; // (1,2)
    prog.main[4] = { action: 'left' };    // East
    prog.main[5] = { action: 'forward' }; // (2,2) goal

    const init = createInitialSnapshot(level, prog);
    expect(init.status).toBe('idle');
    expect(init.upcomingQueue).toHaveLength(6);
    expect(init.upcomingQueue[0]).toEqual({
      track: 'main',
      slotIndex: 0,
      instruction: { action: 'forward' },
    });

    const res = simulateProgram(level, prog);
    expect(res.finalStatus).toBe('won');
    expect(res.ticksExecuted).toBe(6);
    expect(res.blocksUsed).toBe(6);
    // Optimal physical path (6 ticks) earns 3 stars regardless of instruction block count!
    expect(res.starsEarned).toBe(3);

    // Adding wasted physical moves (extra left + right turn = 8 ticks) drops to 2 stars
    const inefficientProg = createEmptyProgram({ main: 10, r1: 0, r2: 0 });
    inefficientProg.main = [
      { action: 'left' },
      { action: 'right' },
      ...prog.main.slice(0, 6),
      null,
      null,
    ];
    const inefficientRes = simulateProgram(level, inefficientProg);
    expect(inefficientRes.finalStatus).toBe('won');
    expect(inefficientRes.ticksExecuted).toBe(8);
    expect(inefficientRes.starsEarned).toBe(2);
  });

  it('scores 1, 2, and 3 stars correctly when bonusItem exists', () => {
    const level = makeBaseLevel(
      ['...G'],
      {
        start: { x: 0, y: 0, dir: 1 },
        bonusItem: { x: 2, y: 0 },
        stars: { goldMaxBlocks: 3, silverMaxBlocks: 5 },
      }
    );

    // 3 blocks, collects bonus -> 3 stars
    const prog3: ProgramSlots = {
      main: [{ action: 'forward' }, { action: 'forward' }, { action: 'forward' }],
      r1: [],
      r2: [],
    };
    const res3 = simulateProgram(level, prog3);
    expect(res3.finalStatus).toBe('won');
    expect(res3.snapshots[res3.snapshots.length - 1].bonusCollected).toBe(true);
    expect(res3.starsEarned).toBe(3);

    // 4 blocks, collects bonus -> 2 stars
    const prog4: ProgramSlots = {
      main: [
        { action: 'left' },
        { action: 'right' },
        { action: 'forward' },
        { action: 'forward' },
        { action: 'forward' },
      ],
      r1: [],
      r2: [],
    };
    const res4 = simulateProgram(level, prog4);
    expect(res4.finalStatus).toBe('won');
    expect(res4.starsEarned).toBe(2);

    // Bypasses bonusItem -> 1 star
    const detourLevel = makeBaseLevel(
      [
        '..G',
        '...',
      ],
      {
        start: { x: 0, y: 0, dir: 1 },
        bonusItem: { x: 1, y: 1 },
        stars: { goldMaxBlocks: 2, silverMaxBlocks: 4 },
      }
    );
    const progDirect: ProgramSlots = {
      main: [{ action: 'forward' }, { action: 'forward' }],
      r1: [],
      r2: [],
    };
    const res1 = simulateProgram(detourLevel, progDirect);
    expect(res1.finalStatus).toBe('won');
    expect(res1.snapshots[res1.snapshots.length - 1].bonusCollected).toBe(false);
    expect(res1.starsEarned).toBe(1);
  });
});

describe('hazards, walls, and boundary behavior', () => {
  it('treats wall and out-of-bounds as non-lethal bumps (bonkedWall === true) and water as lethal', () => {
    const level = makeBaseLevel(
      [
        '.#.',
        '.~G',
      ],
      {
        start: { x: 0, y: 0, dir: 1 },
      }
    );

    const wallProg: ProgramSlots = {
      main: [
        { action: 'forward' }, // bumps '#' at (1,0)
        { action: 'left' },    // faces North
        { action: 'forward' }, // bumps out-of-bounds at y=-1
      ],
      r1: [],
      r2: [],
    };
    const wallRes = simulateProgram(level, wallProg);
    expect(wallRes.finalStatus).toBe('finished_incomplete');
    expect(wallRes.snapshots[1].player.bonkedWall).toBe(true);
    expect(wallRes.snapshots[1].player.x).toBe(0);
    expect(wallRes.snapshots[1].player.y).toBe(0);
    expect(wallRes.snapshots[2].player.bonkedWall).toBe(false);
    expect(wallRes.snapshots[3].player.bonkedWall).toBe(true);
    expect(wallRes.snapshots[3].player.alive).toBe(true);

    const waterProg: ProgramSlots = {
      main: [
        { action: 'right' },   // South
        { action: 'forward' }, // (0,1)
        { action: 'left' },    // East
        { action: 'forward' }, // (1,1) water -> dies
      ],
      r1: [],
      r2: [],
    };
    const waterRes = simulateProgram(level, waterProg);
    expect(waterRes.finalStatus).toBe('failed_hazard');
    expect(waterRes.starsEarned).toBe(0);
    expect(waterRes.snapshots[4].player.alive).toBe(false);
  });
});

describe('subroutines, tail-call optimization, and cycle detection', () => {
  it('executes 0-tick subroutine [1] call and tail-recursive self-call for >20 steps without stack overflow', () => {
    const row = '.'.repeat(25) + 'G';
    const level = makeBaseLevel([row], {
      start: { x: 0, y: 0, dir: 1 },
      slotLimits: { main: 2, r1: 3, r2: 0 },
    });

    const prog: ProgramSlots = {
      main: [{ action: 'call1' }, null],
      r1: [{ action: 'forward' }, null, { action: 'call1' }],
      r2: [],
    };

    const res = simulateProgram(level, prog);
    expect(res.finalStatus).toBe('won');
    expect(res.ticksExecuted).toBe(25);
    for (const snap of res.snapshots) {
      expect(snap.callStack.length).toBeLessThanOrEqual(2);
    }
  });

  it('catches stuck infinite loops via state-hash cycle detection and 0-tick micro-transition cap', () => {
    const level = makeBaseLevel(['..G'], { start: { x: 0, y: 0, dir: 1 } });

    // Stuck spinning in place
    const spinLoop: ProgramSlots = {
      main: [{ action: 'call1' }],
      r1: [{ action: 'left' }, { action: 'call1' }],
      r2: [],
    };
    const spinRes = simulateProgram(level, spinLoop);
    expect(spinRes.finalStatus).toBe('failed_loop');
    expect(spinRes.ticksExecuted).toBeLessThan(10);

    // Pure 0-tick infinite call loop
    const zeroTickLoop: ProgramSlots = {
      main: [{ action: 'call1' }],
      r1: [{ action: 'call1' }],
      r2: [],
    };
    const zeroRes = simulateProgram(level, zeroTickLoop);
    expect(zeroRes.finalStatus).toBe('failed_loop');
    expect(zeroRes.ticksExecuted).toBe(0);
  });
});

describe('floor signals, flip, blocks, switches, slides, bounces, portals, and crumble', () => {
  it('supports conditional execution and flip instruction', () => {
    const level = makeBaseLevel(
      [
        'a.c',
        '..G',
      ],
      {
        start: { x: 0, y: 0, dir: 1 },
        slotLimits: { main: 6, r1: 4, r2: 0 },
      }
    );

    // Use flip on (0,0) amber -> coral, then skip amber-only left, move east to coral, turn right (South), forward to (2,1) goal
    const prog: ProgramSlots = {
      main: [
        { action: 'flip' }, // (0,0) becomes coral
        { action: 'left', condition: 'amber' }, // skipped!
        { action: 'call1' },
      ],
      r1: [
        { action: 'forward' },
        { action: 'right', condition: 'coral' },
        { action: 'call1' },
      ],
      r2: [],
    };

    const res = simulateProgram(level, prog);
    expect(res.finalStatus).toBe('won');
    expect(res.snapshots[1].tileStates[0][0].signal).toBe('coral');
  });

  it('pushes movable blocks and toggles bridge switches (by unit and by pushed block)', () => {
    const level = makeBaseLevel(
      [
        '..K.W.G',
      ],
      {
        start: { x: 0, y: 0, dir: 1 },
        movableBlocks: [{ x: 1, y: 0 }],
      },
      {
        K: { kind: 'floor', switchChannel: 1 },
        W: { kind: 'floor', bridgeChannel: 1, bridgeInitiallyOpen: false },
      }
    );

    // Step 1: push block from (1,0) onto switch K at (2,0) -> opens bridge W at (4,0)!
    // Step 2: push block from (2,0) to (3,0)
    // Step 3: push block from (3,0) onto open bridge W at (4,0)
    // Step 4: push block from (4,0) to (5,0)
    // Step 5: step onto (4,0)
    //Wait: if pushed onto W, then player steps onto W, then pushes block onto G? Can push block onto goal, then can't step past unless... wait let's put switch off to the side or test switch toggle cleanly!
    const prog: ProgramSlots = {
      main: [{ action: 'forward' }],
      r1: [],
      r2: [],
    };
    const res1 = simulateProgram(level, prog);
    expect(res1.snapshots[1].movableBlocks[0]).toEqual({ x: 2, y: 0 });
    expect(res1.snapshots[1].bridgeOpen[1]).toBe(true);
    expect(res1.snapshots[1].player.x).toBe(1);

    // Now test unit stepping onto switch & crossing bridge
    const bridgeLevel = makeBaseLevel(
      [
        '.K',
        'W.',
        'G.',
      ],
      { start: { x: 0, y: 0, dir: 1 } },
      {
        K: { kind: 'floor', switchChannel: 1 },
        W: { kind: 'floor', bridgeChannel: 1, bridgeInitiallyOpen: false },
      }
    );

    const bridgeProg: ProgramSlots = {
      main: [
        { action: 'forward' }, // (1,0) switch -> opens bridge
        { action: 'right' },   // South
        { action: 'forward' }, // (1,1)
        { action: 'right' },   // West
        { action: 'forward' }, // (0,1) open bridge!
        { action: 'left' },    // South
        { action: 'forward' }, // (0,2) goal
      ],
      r1: [],
      r2: [],
    };
    const bridgeRes = simulateProgram(bridgeLevel, bridgeProg);
    expect(bridgeRes.finalStatus).toBe('won');
  });

  it('handles slide strips, bounce pads vaulting water, portals, and crumbling tiles', () => {
    const level = makeBaseLevel(
      [
        '.SSS#',
        '..B~.',
        'C.P.Q',
        '....G',
      ],
      { start: { x: 0, y: 0, dir: 1 } },
      {
        P: { kind: 'floor', portalId: 'A' },
        Q: { kind: 'floor', portalId: 'A' },
      }
    );

    // Part A: Slide from (0,0) across SSS (1,0)->(2,0)->(3,0) stopped before '#' at (4,0)
    const slideProg: ProgramSlots = {
      main: [{ action: 'forward' }],
      r1: [],
      r2: [],
    };
    const slideRes = simulateProgram(level, slideProg);
    expect(slideRes.snapshots[1].player.x).toBe(3);
    expect(slideRes.snapshots[1].player.y).toBe(0);
    expect(slideRes.snapshots[1].player.slidFrom).toEqual([
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ]);

    // Part B: Bounce pad at (2,1) vaults over '~' at (3,1) and lands at (4,1)
    const bounceLevel = makeBaseLevel(
      ['.B~G'],
      { start: { x: 0, y: 0, dir: 1 } }
    );
    const bounceRes = simulateProgram(bounceLevel, {
      main: [{ action: 'forward' }],
      r1: [],
      r2: [],
    });
    expect(bounceRes.finalStatus).toBe('won');
    expect(bounceRes.snapshots[1].player.leaped).toBe(true);
    expect(bounceRes.snapshots[1].player.x).toBe(3);

    // Part C: Portal + Crumble
    const pcLevel = makeBaseLevel(
      [
        'CP.QG',
      ],
      { start: { x: 0, y: 0, dir: 1 } },
      {
        P: { kind: 'floor', portalId: 'A' },
        Q: { kind: 'floor', portalId: 'A' },
      }
    );
    const pcRes = simulateProgram(pcLevel, {
      main: [{ action: 'forward' }, { action: 'forward' }],
      r1: [],
      r2: [],
    });
    expect(pcRes.finalStatus).toBe('won');
    expect(pcRes.snapshots[1].tileStates[0][0].crumbled).toBe(true);
    expect(pcRes.snapshots[1].player.x).toBe(3); // teleported to Q
  });
});

describe('solver & difficulty scoring', () => {
  it('finds a compact recursive + conditional solution via solveLevel and computes difficulty score', () => {
    // 5x5 L-shaped path with coral rune corner at (4,0)
    const level = makeBaseLevel(
      [
        '....c',
        '####.',
        '####.',
        '####.',
        '####G',
      ],
      {
        start: { x: 0, y: 0, dir: 1 },
        slotLimits: { main: 2, r1: 4, r2: 0 },
        allowedActions: ['forward', 'left', 'right', 'call1'],
        allowedSignals: ['amber', 'coral'],
        stars: { goldMaxBlocks: 4, silverMaxBlocks: 6 },
      }
    );

    const solved = solveLevel(level, { maxBlocks: 4 });
    expect(solved.solvable).toBe(true);
    expect(solved.minBlocks).toBe(4);
    expect(solved.usesRoutine1).toBe(true);
    expect(solved.usesConditionals).toBe(true);
    expect(solved.solution).not.toBeNull();

    if (solved.solution) {
      const verify = simulateProgram(level, solved.solution);
      expect(verify.finalStatus).toBe('won');
      expect(verify.starsEarned).toBe(3);
    }

    const score = computeDifficultyScore(level, solved);
    expect(score).toBeGreaterThan(40);
  });

  it('requires bonusItem collection when requireBonus is true (default)', () => {
    const level = makeBaseLevel(
      [
        '..G',
        '...',
      ],
      {
        start: { x: 0, y: 0, dir: 1 },
        bonusItem: { x: 1, y: 1 },
        slotLimits: { main: 7, r1: 0, r2: 0 },
        allowedActions: ['forward', 'left', 'right'],
        allowedSignals: [],
        stars: { goldMaxBlocks: 7, silverMaxBlocks: 9 },
      }
    );

    const withBonus = solveLevel(level, { maxBlocks: 7 });
    expect(withBonus.solvable).toBe(true);
    expect(withBonus.minBlocks).toBe(7);

    const withoutBonus = solveLevel(level, { maxBlocks: 7, requireBonus: false });
    expect(withoutBonus.solvable).toBe(true);
    expect(withoutBonus.minBlocks).toBe(2);
  });

  it('handles twinStart simultaneous execution and autoFlipSignal', () => {
    const twinLevel = makeBaseLevel(
      [
        '....G',
        '..~.G',
      ],
      {
        start: { x: 0, y: 0, dir: 1 },
        twinStart: { x: 0, y: 1, dir: 1 },
        slotLimits: { main: 6, r1: 0, r2: 0 },
      }
    );

    // Twin hits water at (2,1) on step 2 -> failed_hazard
    const failRes = simulateProgram(twinLevel, {
      main: [{ action: 'forward' }, { action: 'forward' }],
      r1: [],
      r2: [],
    });
    expect(failRes.finalStatus).toBe('failed_hazard');
    expect(failRes.snapshots[2].player.alive).toBe(true);
    expect(failRes.snapshots[2].twin?.alive).toBe(false);

    // Both reach goals simultaneously
    const safeTwinLevel = makeBaseLevel(
      [
        '..G',
        '..G',
      ],
      {
        start: { x: 0, y: 0, dir: 1 },
        twinStart: { x: 0, y: 1, dir: 1 },
      }
    );
    const winRes = simulateProgram(safeTwinLevel, {
      main: [{ action: 'forward' }, { action: 'forward' }],
      r1: [],
      r2: [],
    });
    expect(winRes.finalStatus).toBe('won');
    expect(winRes.snapshots[2].player.reachedGoal).toBe(true);
    expect(winRes.snapshots[2].twin?.reachedGoal).toBe(true);

    // autoFlipSignal cycles signal when leaving origin tile
    const flipLevel = makeBaseLevel(
      ['A.G'],
      { start: { x: 0, y: 0, dir: 1 } },
      { A: { kind: 'floor', signal: 'amber', autoFlipSignal: true } }
    );
    const flipRes = simulateProgram(flipLevel, {
      main: [{ action: 'forward' }, { action: 'forward' }],
      r1: [],
      r2: [],
    });
    expect(flipRes.finalStatus).toBe('won');
    expect(flipRes.snapshots[0].tileStates[0][0].signal).toBe('amber');
    expect(flipRes.snapshots[1].tileStates[0][0].signal).toBe('coral');
  });
});
