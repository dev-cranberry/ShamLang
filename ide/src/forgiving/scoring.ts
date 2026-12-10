import type { ForgivingOutcome } from './types';

export interface RunScoreDeduction {
  title: string;
  points: number;
  line: number;
}

export interface RunScoreSummary {
  score: number;
  deductions: RunScoreDeduction[];
}

/**
 * Computes the student's run score starting from 100 and deducting each
 * matched directory deviation's penalty for the active strictness level.
 */
export function computeRunScore(outcomes: readonly ForgivingOutcome[]): RunScoreSummary {
  let score = 100;
  const deductions: RunScoreDeduction[] = [];

  for (const outcome of outcomes) {
    if (outcome.kind === 'directory_match') {
      // Invariant: no deduction without a verified applied edit (or suspicious-pattern warn).
      const hasAppliedEdit =
        (outcome.shouldRun && outcome.correctedCode !== null) ||
        outcome.record.id.startsWith('PY-SUSP-');
      if (!hasAppliedEdit) {
        continue;
      }
      const points = Math.max(0, outcome.penalty);
      score = Math.max(0, score - points);
      if (points > 0) {
        deductions.push({
          title: outcome.record.title,
          points,
          line: outcome.line,
        });
      }
    }
  }

  return { score, deductions };
}
