import { generateLevelPack } from '../src/core/generator';
import { computeDifficultyScore, solveLevel } from '../src/core/solver';

function pad(val: string | number, width: number): string {
  return String(val).padEnd(width, ' ');
}

function main(): void {
  const startMs = Date.now();
  const levels = generateLevelPack(3);
  const elapsedMs = Date.now() - startMs;

  console.log(`\nRoboMaze Procedural Level Generator — ${levels.length} verified levels (${elapsedMs}ms)\n`);

  const header =
    pad('ID', 16) +
    pad('Chapter', 10) +
    pad('Optimal Blocks', 16) +
    pad('Ticks', 9) +
    pad('Difficulty Score', 16);
  console.log(header);
  console.log('-'.repeat(header.length));

  for (const level of levels) {
    const solveRes = solveLevel(level, {
      maxBlocks: Math.min(8, level.stars.goldMaxBlocks),
      maxSearchPrograms: 6000,
    });

    const optBlocks = solveRes.solvable ? solveRes.minBlocks : level.stars.goldMaxBlocks;
    const ticks = solveRes.solvable ? solveRes.ticksExecuted : '-';
    const difficulty = solveRes.solvable
      ? computeDifficultyScore(level, solveRes)
      : (level.difficultyScore ?? 0);

    console.log(
      pad(level.id, 16) +
        pad(`Ch ${level.chapterId}`, 10) +
        pad(optBlocks, 16) +
        pad(ticks, 9) +
        pad(difficulty, 16)
    );
  }

  console.log('');
}

main();
