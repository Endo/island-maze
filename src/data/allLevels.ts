import type { LevelDef } from '../core/types';
import { generateLevelPack, generateProceduralLevel } from '../core/generator';
import { CURATED_LEVELS } from './curatedLevels';

export function getAllLevels(): LevelDef[] {
  return [...CURATED_LEVELS].sort((a, b) => {
    if (a.chapterId !== b.chapterId) return a.chapterId - b.chapterId;
    return a.orderInChapter - b.orderInChapter;
  });
}

export function getProceduralBonusLevels(seedsPerChapter = 2): LevelDef[] {
  return generateLevelPack(seedsPerChapter);
}

function hashDateKey(dateKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function generateDailyChallenge(dateKey?: string): LevelDef {
  const key = dateKey ?? new Date().toISOString().slice(0, 10);
  const baseSeed = hashDateKey(key);
  const chapterId = baseSeed % 2 === 0 ? 4 : 5;
  const startTime = Date.now();

  for (let offset = 0; offset < 32; offset++) {
    if (Date.now() - startTime > 45) break;
    const seed = (baseSeed + offset * 97) >>> 0;
    const level = generateProceduralLevel(seed, chapterId);
    if (level) {
      return {
        ...level,
        id: `daily-${key}`,
        orderInChapter: 999,
        title: {
          en: `Daily Shrine (${key})`,
          es: `Santuario Diario (${key})`,
        },
      };
    }
  }

  // Deterministic fallback from curated Ch 4 / Ch 5 levels
  const fallbackPool = CURATED_LEVELS.filter((l) => l.chapterId === 4 || l.chapterId === 5);
  const fallback = fallbackPool[baseSeed % fallbackPool.length] ?? CURATED_LEVELS[0];
  return {
    ...fallback,
    id: `daily-${key}`,
    orderInChapter: 999,
    title: {
      en: `Daily Shrine (${key})`,
      es: `Santuario Diario (${key})`,
    },
  };
}
