import type { ErrorDirectoryRecord, ParseCheckFn, StrictnessLevel } from './types';

/**
 * Private brand symbol — never exported. Ensures VerifiedEdit instances
 * can ONLY be constructed by createVerifiedEdit() inside this module.
 */
declare const VERIFIED_EDIT_BRAND: unique symbol;

export interface VerifiedEdit {
  readonly [VERIFIED_EDIT_BRAND]: true;
  readonly line: number;
  readonly before: string;
  readonly after: string;
  readonly updatedCode: string;
  readonly signature: string;
  readonly description: string;
}

export interface ConfirmedMistake {
  readonly kind: 'verified_edit' | 'oracle_error';
  readonly line: number;
  readonly signature: string;
  readonly directory_id: string | null;
  readonly applied: boolean;
}

export interface RunTraceCandidate {
  readonly line: number;
  readonly description: string;
  readonly verified: boolean;
}

export interface RunTrace {
  readonly version: 1;
  readonly strictness: StrictnessLevel;
  readonly inputLength: number;
  readonly oracleError: {
    readonly errorType: string;
    readonly line: number | null;
    readonly message: string;
  } | null;
  readonly candidatesTested: number;
  readonly mistakes: readonly ConfirmedMistake[];
  readonly budgetExhausted: boolean;
  readonly attemptScore: number;
  readonly episodeTotal: number;
}

export interface Outcome {
  readonly shouldRun: boolean;
  readonly finalCode: string | null;
  readonly mistakes: readonly ConfirmedMistake[];
  readonly needsConfirmation: readonly VerifiedEdit[];
  readonly budgetExhausted: boolean;
  /** Solely populated by finalize(). */
  readonly attemptScore: number;
  /** Solely populated by finalize(). */
  readonly episodeTotal: number;
  readonly trace: RunTrace;
}

/**
 * Verifies a candidate edit against the oracle parser. This is the ONLY
 * factory capable of constructing a VerifiedEdit.
 */
export function verifyAndCreateEdit(input: {
  code: string;
  updatedCode: string;
  line: number;
  before: string;
  after: string;
  signature: string;
  description: string;
  parseCheck: ParseCheckFn;
  allowPartialProgress?: boolean;
}): VerifiedEdit | null {
  if (input.updatedCode === input.code) {
    return null;
  }
  const check = input.parseCheck(input.updatedCode);
  const ok =
    check.ok ||
    (Boolean(input.allowPartialProgress) &&
      check.error.line !== null &&
      check.error.line > input.line);
  if (!ok) {
    return null;
  }
  return {
    line: input.line,
    before: input.before,
    after: input.after,
    updatedCode: input.updatedCode,
    signature: input.signature,
    description: input.description,
  } as VerifiedEdit;
}

/**
 * Builds a lookup map of directory_id -> record for finalize().
 */
export function buildDirectoryLookup(
  records: readonly ErrorDirectoryRecord[]
): ReadonlyMap<string, ErrorDirectoryRecord> {
  const map = new Map<string, ErrorDirectoryRecord>();
  for (const r of records) {
    map.set(r.id, r);
  }
  return map;
}
