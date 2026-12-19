import type { ErrorDirectoryRecord, StrictnessLevel } from './types';
import type { ConfirmedMistake, Outcome, RunTrace, VerifiedEdit } from './verifier';

// PROVISIONAL: pending founder approval
export const SCORING_CONFIG = {
  UNCLASSIFIED_BLOCK_PENALTY: 5,
  GENERIC_REPAIR_PENALTY: 2,
  PER_TYPE_CAP: 5,
  MIN_REPEAT_PENALTY: 1,
  STARTING_SCORE: 100,
  RUNTIME_ERRORS_CHARGED: false,
} as const;

// PROVISIONAL: pending founder approval
export const RUNTIME_ERRORS_CHARGED = SCORING_CONFIG.RUNTIME_ERRORS_CHARGED;

// PROVISIONAL: pending founder approval
export const UNCLASSIFIED_BLOCK_PENALTY = SCORING_CONFIG.UNCLASSIFIED_BLOCK_PENALTY;
// PROVISIONAL: pending founder approval
export const GENERIC_REPAIR_PENALTY = SCORING_CONFIG.GENERIC_REPAIR_PENALTY;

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
  private episodeTotal: number = SCORING_CONFIG.STARTING_SCORE;
  private lastAttemptScore: number | null = null;
  private submittedAttemptScore: number | null = null;
  private attemptCount = 0;
  private status: EpisodeStatus = 'active';

  recordAttempt(attemptScore: number): EpisodeSnapshot {
    if (this.status !== 'active') {
      return this.getSnapshot();
    }
    const clampedScore = Math.max(
      0,
      Math.min(SCORING_CONFIG.STARTING_SCORE, attemptScore)
    );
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
          ? Math.max(0, Math.min(SCORING_CONFIG.STARTING_SCORE, finalAttemptScore))
          : (this.lastAttemptScore ?? SCORING_CONFIG.STARTING_SCORE);
    }
    return {
      episodeTotal: this.episodeTotal,
      submittedAttemptScore: this.submittedAttemptScore ?? SCORING_CONFIG.STARTING_SCORE,
    };
  }

  abandon(finalAttemptScore?: number): TeacherExportRow {
    if (this.status === 'active') {
      this.status = 'abandoned';
      this.submittedAttemptScore =
        finalAttemptScore !== undefined
          ? Math.max(0, Math.min(SCORING_CONFIG.STARTING_SCORE, finalAttemptScore))
          : (this.lastAttemptScore ?? SCORING_CONFIG.STARTING_SCORE);
    }
    return {
      episodeTotal: this.episodeTotal,
      submittedAttemptScore: this.submittedAttemptScore ?? SCORING_CONFIG.STARTING_SCORE,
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

export interface FinalizeInput {
  readonly mistakes: readonly ConfirmedMistake[];
  readonly directory: ReadonlyMap<string, ErrorDirectoryRecord>;
  readonly strictness: StrictnessLevel;
  readonly shouldRun: boolean;
  readonly finalCode: string | null;
  readonly needsConfirmation: readonly VerifiedEdit[];
  readonly budgetExhausted: boolean;
  readonly inputLength: number;
  readonly oracleError: {
    readonly errorType: string;
    readonly line: number | null;
    readonly message: string;
  } | null;
  readonly candidatesTested: number;
  readonly episodeScorer?: EpisodeScorer;
}

export interface FinalizeResult {
  readonly outcome: Outcome;
  readonly scoreSummary: RunScoreSummary;
}

/**
 * SOLE route to attemptScore and episodeTotal.
 * - Looks up penalties from the loaded directory (never from ConfirmedMistake).
 * - Charges every confirmed mistake regardless of budgetExhausted or applied.
 * - Applies repeat discount: half after first (min 1) for non-zero penalties.
 * - Applies per-type cap (5), exempting unclassified oracle errors.
 */
export function finalize(input: FinalizeInput): FinalizeResult {
  const seenByType = new Map<string, number>();
  const chargedByType = new Map<string, number>();
  const deductions: RunScoreDeduction[] = [];
  let totalCharge = 0;

  for (const mistake of input.mistakes) {
    // Note: intentionally NEVER reads mistake.applied and NEVER skips on budgetExhausted.
    if (mistake.directory_id !== null && !input.directory.has(mistake.directory_id)) {
      throw new Error(`Unknown directory_id in finalize(): ${mistake.directory_id}`);
    }
    const record = mistake.directory_id
      ? input.directory.get(mistake.directory_id)
      : undefined;

    let typeKey: string;
    let basePenalty: number;
    let title: string;
    let exemptFromCap = false;

    if (record) {
      typeKey = record.id;
      const defaultPenalty = record.track === 'suspicious' ? 0 : 0;
      basePenalty = Math.max(
        0,
        record.penalty ?? record.levels.standard.penalty ?? defaultPenalty
      );
      title = record.title;
    } else if (mistake.kind === 'verified_edit') {
      typeKey = '__generic_repair__';
      basePenalty = SCORING_CONFIG.GENERIC_REPAIR_PENALTY;
      title = mistake.signature;
    } else {
      typeKey = '__unclassified__';
      basePenalty = SCORING_CONFIG.UNCLASSIFIED_BLOCK_PENALTY;
      title = `Python couldn't understand line ${mistake.line}`;
      exemptFromCap = true;
    }

    const seenCount = seenByType.get(typeKey) ?? 0;
    seenByType.set(typeKey, seenCount + 1);

    let charge = 0;
    if (basePenalty > 0) {
      charge =
        seenCount === 0
          ? basePenalty
          : Math.max(SCORING_CONFIG.MIN_REPEAT_PENALTY, Math.floor(basePenalty / 2));

      if (!exemptFromCap) {
        const alreadyCharged = chargedByType.get(typeKey) ?? 0;
        const remaining = Math.max(0, SCORING_CONFIG.PER_TYPE_CAP - alreadyCharged);
        charge = Math.min(charge, remaining);
        chargedByType.set(typeKey, alreadyCharged + charge);
      }
    }

    totalCharge += charge;
    if (charge > 0) {
      deductions.push({
        title,
        points: charge,
        line: mistake.line,
        exemptFromCap: exemptFromCap || undefined,
      });
    }
  }

  const attemptScore = Math.max(0, SCORING_CONFIG.STARTING_SCORE - totalCharge);
  const episodeTotal = input.episodeScorer
    ? input.episodeScorer.recordAttempt(attemptScore).episodeTotal
    : attemptScore;

  const trace: RunTrace = {
    version: 1,
    strictness: input.strictness,
    inputLength: input.inputLength,
    oracleError: input.oracleError,
    candidatesTested: input.candidatesTested,
    mistakes: input.mistakes,
    budgetExhausted: input.budgetExhausted,
    attemptScore,
    episodeTotal,
  };

  const outcome: Outcome = {
    shouldRun: input.shouldRun,
    finalCode: input.finalCode,
    mistakes: input.mistakes,
    needsConfirmation: input.needsConfirmation,
    budgetExhausted: input.budgetExhausted,
    attemptScore,
    episodeTotal,
    trace,
  };

  return {
    outcome,
    scoreSummary: { score: attemptScore, deductions },
  };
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
