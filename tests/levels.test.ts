import { describe, expect, it } from 'vitest';
import { CURATED_LEVELS } from '../src/data/curatedLevels';
import { generateDailyChallenge } from '../src/data/allLevels';
import { solveLevel } from '../src/core/solver';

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

  it('verifies every curated level is solvable by the canonical solver', () => {
    for (const level of CURATED_LEVELS) {
      const res = solveLevel(level, {
        maxBlocks: level.stars.goldMaxBlocks + 1,
        maxSearchPrograms: 60000,
        requireBonus: Boolean(level.bonusItem),
      });
      expect(res.solvable, `Level ${level.id} (${level.title.en}) should be solvable`).toBe(true);
      expect(
        res.minBlocks,
        `Level ${level.id} minBlocks (${res.minBlocks}) should be <= goldMaxBlocks (${level.stars.goldMaxBlocks})`
      ).toBeLessThanOrEqual(level.stars.goldMaxBlocks);
    }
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
