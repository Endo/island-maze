import { describe, expect, it } from 'vitest';
import { CURATED_LEVELS } from '../src/data/curatedLevels';
import { generateDailyChallenge } from '../src/data/allLevels';
import { solveLevel } from '../src/core/solver';
import { simulateProgram } from '../src/core/simulator';
import { getLevelBonusItems, LevelDef, TileKind } from '../src/core/types';

function replaceTileKind(level: LevelDef, from: TileKind, to: TileKind): LevelDef {
  return {
    ...level,
    grid: level.grid.map((row) =>
      row.map((tile) => (tile.kind === from ? { ...tile, kind: to } : tile))
    ),
  };
}

describe('Curated & Daily Levels Verification', () => {
  it('has curated levels across 6 chapters with valid grid bounds and buffer slots', () => {
    expect(CURATED_LEVELS.length).toBeGreaterThanOrEqual(22);
    for (const level of CURATED_LEVELS) {
      expect(level.grid.length).toBe(level.height);
      for (const row of level.grid) {
        expect(row.length).toBe(level.width);
      }
      expect(level.start.x).toBeGreaterThanOrEqual(0);
      expect(level.start.x).toBeLessThan(level.width);
      expect(level.start.y).toBeGreaterThanOrEqual(0);
      expect(level.start.y).toBeLessThan(level.height);

      const totalSlots = level.slotLimits.main + level.slotLimits.r1 + level.slotLimits.r2;
      expect(totalSlots).toBeGreaterThanOrEqual(level.stars.goldMaxBlocks);
      expect(level.stars.silverMaxBlocks).toBeGreaterThanOrEqual(level.stars.goldMaxBlocks);
    }
  });

  it('verifies every curated level is solvable and its featured mechanics are genuinely relevant', () => {
    const relevanceFailures: string[] = [];

    for (const level of CURATED_LEVELS) {
      const allowNestedCalls = level.chapterId >= 5;
      const res = solveLevel(level, {
        maxBlocks: level.stars.goldMaxBlocks + 1,
        maxSearchPrograms: 400000,
        requireBonus: getLevelBonusItems(level).length > 0,
        allowNestedCalls,
      });
      expect(res.solvable, `Level ${level.id} (${level.title.en}) should be solvable`).toBe(true);
      expect(
        res.minBlocks,
        `Level ${level.id} minBlocks (${res.minBlocks}) should be <= goldMaxBlocks (${level.stars.goldMaxBlocks})`
      ).toBeLessThanOrEqual(level.stars.goldMaxBlocks);

      if (!res.solution) continue;
      const sim = simulateProgram(level, res.solution);
      expect(
        sim.starsEarned,
        `Level ${level.id} (${level.title.en}) canonical optimal solution (${sim.ticksExecuted} ticks) should earn 3 stars`
      ).toBe(3);
      const snaps = sim.snapshots;
      const flatTiles = level.grid.flat();

      // 1. Walls ('#') must act either as a required bump-rail (turning into water breaks/worsens solution)
      //    OR as a real path obstacle (turning into floor allows a shorter solution or fewer steps).
      if (flatTiles.some((t) => t.kind === 'wall')) {
        const wallsAsWater = replaceTileKind(level, 'wall', 'water');
        const waterRes = solveLevel(wallsAsWater, {
          maxBlocks: res.minBlocks,
          maxSearchPrograms: 35000,
          requireBonus: getLevelBonusItems(level).length > 0,
          allowNestedCalls,
        });
        const neededAsBumpRail = !waterRes.solvable || waterRes.minBlocks > res.minBlocks;

        let neededAsObstacle = false;
        if (!neededAsBumpRail) {
          const wallsAsFloor = replaceTileKind(level, 'wall', 'floor');
          const floorRes = solveLevel(wallsAsFloor, {
            maxBlocks: res.minBlocks,
            maxSearchPrograms: 35000,
            requireBonus: false,
            allowNestedCalls,
          });
          const noBonusOrig = solveLevel(level, {
            maxBlocks: res.minBlocks,
            maxSearchPrograms: 35000,
            requireBonus: false,
            allowNestedCalls,
          });
          const origTicks = noBonusOrig.solution
            ? simulateProgram(level, noBonusOrig.solution).ticksExecuted
            : sim.ticksExecuted;
          const floorTicks = floorRes.solution
            ? simulateProgram(wallsAsFloor, floorRes.solution).ticksExecuted
            : Infinity;
          neededAsObstacle =
            floorRes.solvable &&
            (floorRes.minBlocks < (noBonusOrig.solvable ? noBonusOrig.minBlocks : res.minBlocks) ||
              floorTicks < origTicks);
        }

        // Also allow walls that serve as boulder push-stoppers or bounce-pad vault obstacles
        const isBoulderOrBounceBackstop =
          (level.movableBlocks?.length ?? 0) > 0 ||
          flatTiles.some((t) => t.kind === 'bounce');

        if (!neededAsBumpRail && !neededAsObstacle && !isBoulderOrBounceBackstop) {
          relevanceFailures.push(
            `${level.id} (${level.title.en}): wall '#' tiles are irrelevant (neither required as bump-rail nor blocking a shorter path)`
          );
        }
      }

      // 2. Switches & drawbridges: optimal trace must actually toggle a bridge
      if (flatTiles.some((t) => t.switchChannel !== undefined)) {
        const initB1 = snaps[0].bridgeOpen[1];
        const initB2 = snaps[0].bridgeOpen[2];
        const toggled = snaps.some(
          (s) => s.bridgeOpen[1] !== initB1 || s.bridgeOpen[2] !== initB2
        );
        if (!toggled) {
          relevanceFailures.push(`${level.id} (${level.title.en}): switch/bridge is never triggered`);
        }
      }

      // 3. Pushable boulders: at least one boulder must actually move
      if ((level.movableBlocks?.length ?? 0) > 0) {
        const initBlocks = snaps[0].movableBlocks;
        const moved = snaps.some((s) =>
          s.movableBlocks.some((b, i) => b.x !== initBlocks[i].x || b.y !== initBlocks[i].y)
        );
        if (!moved) {
          relevanceFailures.push(`${level.id} (${level.title.en}): movable boulder is never pushed`);
        }
      }

      // 4. Bounce pads: at least one unit must leap
      if (flatTiles.some((t) => t.kind === 'bounce')) {
        const leaped = snaps.some((s) => s.player.leaped || Boolean(s.twin?.leaped));
        if (!leaped) {
          relevanceFailures.push(`${level.id} (${level.title.en}): bounce pad is never used`);
        }
      }

      // 5. Crystal slide tiles: at least one unit must slide across a slide tile
      if (flatTiles.some((t) => t.kind === 'slide')) {
        const slid = snaps.some(
          (s) =>
            (s.player.slidFrom?.length ?? 0) > 0 ||
            (s.twin?.slidFrom?.length ?? 0) > 0 ||
            level.grid[s.player.y]?.[s.player.x]?.kind === 'slide' ||
            (s.twin !== undefined && level.grid[s.twin.y]?.[s.twin.x]?.kind === 'slide')
        );
        if (!slid) {
          relevanceFailures.push(`${level.id} (${level.title.en}): crystal slide tile is never used`);
        }
      }

      // 6. Mossy crumble tiles: at least one crumble tile must crumble
      if (flatTiles.some((t) => t.kind === 'crumble')) {
        const crumbled = snaps.some((s) =>
          s.tileStates.some((row) => row.some((cell) => cell.crumbled))
        );
        if (!crumbled) {
          relevanceFailures.push(`${level.id} (${level.title.en}): mossy crumble tile is never triggered`);
        }
      }

      // 6b. Stone pit tiles: at least one pit must be filled by a pushed boulder
      if (flatTiles.some((t) => t.kind === 'pit')) {
        const filled = snaps.some((s) =>
          s.tileStates.some((row) => row.some((cell) => cell.filled))
        );
        if (!filled) {
          relevanceFailures.push(`${level.id} (${level.title.en}): stone pit is never filled by a boulder`);
        }
      }

      // 7. Portals: at least one unit must land on / warp through a portal tile
      if (flatTiles.some((t) => t.portalId !== undefined)) {
        const warped = snaps.some(
          (s) =>
            level.grid[s.player.y]?.[s.player.x]?.portalId !== undefined ||
            (s.twin !== undefined && level.grid[s.twin.y]?.[s.twin.x]?.portalId !== undefined)
        );
        if (!warped) {
          relevanceFailures.push(`${level.id} (${level.title.en}): portal is never used`);
        }
      }

      // 8. Conditional floor runes: if allowedSignals > 0, optimal solution must use a condition
      if (level.allowedSignals.length > 0) {
        const allInstrs = [
          ...res.solution.main,
          ...res.solution.r1,
          ...res.solution.r2,
        ];
        const usedCond = allInstrs.some((ins) => ins?.condition !== undefined);
        if (!usedCond) {
          relevanceFailures.push(`${level.id} (${level.title.en}): floor signal rune condition is never used`);
        }
      }

      // 8b. Recall (return): if unlocked, optimal solution must actually use 'return'
      if (level.allowedActions.includes('return')) {
        const allInstrs = [
          ...res.solution.main,
          ...res.solution.r1,
          ...res.solution.r2,
        ];
        const usedReturn = allInstrs.some((ins) => ins?.action === 'return');
        if (!usedReturn) {
          relevanceFailures.push(`${level.id} (${level.title.en}): Recall (return) action is never used`);
        }
      }

      // 9. Shifting memory runes: at least one tile's signal must actually change color
      if (flatTiles.some((t) => t.autoFlipSignal)) {
        const initStates = snaps[0].tileStates;
        const flipped = snaps.some((s) =>
          s.tileStates.some((row, y) =>
            row.some((cell, x) => cell.signal !== initStates[y][x].signal)
          )
        );
        if (!flipped) {
          relevanceFailures.push(`${level.id} (${level.title.en}): shifting memory rune never flips`);
        }
      }

      // 10. Totem 1 (r1): if unlocked, disabling r1 must make gold unachievable (unsolvable or > goldMaxBlocks)
      if (level.slotLimits.r1 > 0) {
        const withoutR1: LevelDef = {
          ...level,
          slotLimits: { ...level.slotLimits, r1: 0, r2: 0 },
          allowedActions: level.allowedActions.filter((a) => a !== 'call1' && a !== 'call2'),
        };
        const noR1Res = solveLevel(withoutR1, {
          maxBlocks: level.stars.goldMaxBlocks,
          maxSearchPrograms: 25000,
          requireBonus: getLevelBonusItems(level).length > 0,
          allowNestedCalls,
        });
        if (noR1Res.solvable && noR1Res.minBlocks <= level.stars.goldMaxBlocks) {
          relevanceFailures.push(
            `${level.id} (${level.title.en}): Totem 1 is irrelevant (solvable in ${noR1Res.minBlocks} <= ${level.stars.goldMaxBlocks} without Totems)`
          );
        }
      }

      // 11. Totem 2 (r2): if unlocked, disabling r2 must make gold unachievable
      if (level.slotLimits.r2 > 0) {
        const withoutR2: LevelDef = {
          ...level,
          slotLimits: { ...level.slotLimits, r2: 0 },
          allowedActions: level.allowedActions.filter((a) => a !== 'call2'),
        };
        const noR2Res = solveLevel(withoutR2, {
          maxBlocks: level.stars.goldMaxBlocks,
          maxSearchPrograms: 25000,
          requireBonus: getLevelBonusItems(level).length > 0,
          allowNestedCalls,
        });
        if (noR2Res.solvable && noR2Res.minBlocks <= level.stars.goldMaxBlocks) {
          relevanceFailures.push(
            `${level.id} (${level.title.en}): Totem 2 is irrelevant (solvable in ${noR2Res.minBlocks} <= ${level.stars.goldMaxBlocks} without Totem 2)`
          );
        }
      }
    }

    expect(
      relevanceFailures,
      `Mechanic relevance failures:\n- ${relevanceFailures.join('\n- ')}`
    ).toEqual([]);
  });

  it('generates a solvable deterministic Daily Challenge island', () => {
    const daily = generateDailyChallenge('2026-12-18');
    expect(daily.id).toContain('2026-12-18');
    const res = solveLevel(daily, {
      maxBlocks: daily.stars.goldMaxBlocks + 1,
      maxSearchPrograms: 15000,
      requireBonus: false,
    });
    expect(res.solvable).toBe(true);
  });
});
