import type { ForgivingOutcome } from './types';

export const GENERIC_REPAIR_PENALTY = 2;
export const UNCLASSIFIED_BLOCK_PENALTY = 5;

export interface RunScoreDeduction {
  title: string;
  points: number;
  line: number;
  exemptFromCap?: boolean;
}

export interface RunScoreSummary {
  score: number;
  deductions: RunScoreDeduction[];
}

/**
 * Computes the student's attemptScore starting from 100 and deducting each
 * verifier-confirmed mistake's penalty. Strictness level and whether a fix was
 * applied never affect the charge.
 */
export function computeRunScore(outcomes: readonly ForgivingOutcome[]): RunScoreSummary {
  let score = 100;
  const deductions: RunScoreDeduction[] = [];

  for (const outcome of outcomes) {
    if (outcome.kind === 'directory_match') {
      const points = Math.max(0, outcome.penalty);
      score = Math.max(0, score - points);
      if (points > 0) {
        deductions.push({
          title: outcome.record.title,
          points,
          line: outcome.line,
        });
      }
    } else if (outcome.kind === 'generic_repair') {
      const points = Math.max(0, outcome.penalty ?? GENERIC_REPAIR_PENALTY);
      score = Math.max(0, score - points);
      if (points > 0) {
        deductions.push({
          title: outcome.description,
          points,
          line: outcome.line,
        });
      }
    } else if (outcome.kind === 'unresolved') {
      if (outcome.budgetExhausted) {
        continue;
      }
      const points = Math.max(0, outcome.penalty);
      score = Math.max(0, score - points);
      if (points > 0) {
        const line = outcome.line ?? 1;
        deductions.push({
          title: `Python couldn't understand line ${line}`,
          points,
          line,
          exemptFromCap: true,
        });
      }
    }
  }

  return { score, deductions };
}

export type EpisodeStatus = 'active' | 'submitted' | 'abandoned';

export interface EpisodeSnapshot {
  episodeTotal: number;
  lastAttemptScore: number | null;
  submittedAttemptScore: number | null;
  attemptCount: number;
  status: EpisodeStatus;
}

export interface TeacherExportRow {
  /** Graded score accumulated across attempts for one exercise. */
  episodeTotal: number;
  /** Describes the final code; never summed or averaged into anything. */
  submittedAttemptScore: number;
}

export interface TeacherClassSummary {
  count: number;
  episodeTotalSum: number;
  episodeTotalAverage: number;
}

/**
 * Tracks episodeTotal (episodeScore) across attempts for a single exercise.
 * Defined as the minimum attemptScore observed in the episode:
 * - Does not reset on a clean run or blocked outcome
 * - Idempotent on repeated runs of identical code
 * - Ends on submit or abandonment
 * - Monotonic non-increasing by construction
 */
export class EpisodeScorer {
  private episodeTotal = 100;
  private lastAttemptScore: number | null = null;
  private submittedAttemptScore: number | null = null;
  private attemptCount = 0;
  private status: EpisodeStatus = 'active';

  recordAttempt(attemptScore: number): EpisodeSnapshot {
    if (this.status !== 'active') {
      return this.getSnapshot();
    }
    const clampedScore = Math.max(0, Math.min(100, attemptScore));
    // Minimum attemptScore in the episode: monotonic non-increasing and idempotent.
    this.episodeTotal = Math.min(this.episodeTotal, clampedScore);
    this.lastAttemptScore = clampedScore;
    this.attemptCount += 1;
    return this.getSnapshot();
  }

  submit(finalAttemptScore?: number): TeacherExportRow {
    if (this.status === 'active') {
      this.status = 'submitted';
      this.submittedAttemptScore =
        finalAttemptScore !== undefined
          ? Math.max(0, Math.min(100, finalAttemptScore))
          : (this.lastAttemptScore ?? 100);
    }
    return {
      episodeTotal: this.episodeTotal,
      submittedAttemptScore: this.submittedAttemptScore ?? 100,
    };
  }

  abandon(finalAttemptScore?: number): TeacherExportRow {
    if (this.status === 'active') {
      this.status = 'abandoned';
      this.submittedAttemptScore =
        finalAttemptScore !== undefined
          ? Math.max(0, Math.min(100, finalAttemptScore))
          : (this.lastAttemptScore ?? 100);
    }
    return {
      episodeTotal: this.episodeTotal,
      submittedAttemptScore: this.submittedAttemptScore ?? 100,
    };
  }

  getSnapshot(): EpisodeSnapshot {
    return {
      episodeTotal: this.episodeTotal,
      lastAttemptScore: this.lastAttemptScore,
      submittedAttemptScore: this.submittedAttemptScore,
      attemptCount: this.attemptCount,
      status: this.status,
    };
  }
}

export function formatTeacherExportCsv(rows: readonly TeacherExportRow[]): string {
  const header = 'episodeTotal,submittedAttemptScore';
  const lines = rows.map((r) => `${r.episodeTotal},${r.submittedAttemptScore}`);
  return [header, ...lines].join('\n');
}

/**
 * Computes class aggregates strictly over episodeTotal.
 * submittedAttemptScore is descriptive of the final code and is never summed or averaged.
 */
export function computeTeacherClassSummary(
  rows: readonly TeacherExportRow[]
): TeacherClassSummary {
  if (rows.length === 0) {
    return { count: 0, episodeTotalSum: 0, episodeTotalAverage: 0 };
  }
  const episodeTotalSum = rows.reduce((acc, r) => acc + r.episodeTotal, 0);
  return {
    count: rows.length,
    episodeTotalSum,
    episodeTotalAverage: episodeTotalSum / rows.length,
  };
}
