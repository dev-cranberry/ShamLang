# Directory Changelog

- Backed up previous sheet to `error-directory.backup.json`.
- Migrated all records from per-level penalties to a single top-level `penalty` column (`0`: 9, `1`: 26, `2`: 76, `3`: 85); kept `levels.{gentle,standard,strict}.decision` decision-only.
- Added `PY-SUSP-001`..`PY-SUSP-004` (`track: "suspicious"`, `penalty: 0`).
- Reclassified `PY-OTHER-001` to `track: "suspicious"`, `penalty: 0`.
- Kept `PY-TYPES-001`, `PY-TYPES-005`, `PY-TYPES-008`, `PY-TYPES-010`, and `PY-IO_FILES-005` in MVP (`status: "tested"`); deferred 41 remaining advanced-category entries (`status: "deferred"`).
- **Step 0 (Pyodide 3.14.2 primary oracle):** Installed `pyodide@314.0.8` (Python `3.14.2`) as devDependency, added `ide/scripts/pyodideOracle.ts`, switched `test:corpus` / `test:forgiving` primary oracle to Pyodide `3.14.2`, and kept native CPython `3.12.10` as secondary informational check.
- Marked `PY-BRACKETS-006` (`except ValueError, TypeError:`) as `status: "deprecated_314"` because it is valid syntax on Python 3.14.2 (PEP 758) — the only `3.12` vs `3.14` parse diff across all `196` directory entries.
- **Final Directory Pass:** Updated `test-forgiving-harness.ts` to execute runtime/static examples via Pyodide `3.14.2` (mocked `input()`, `sys.settrace` step guard) → `45` non-deferred MVP entries `100%` reachable (`0` unreachable, `0` failed). Deferred `109` remaining entries (`status: "deferred"`): duplicate `PY-SUSP-*`/`PY-SPELLING-002` aliases, semantic/runtime rules needing dedicated AST analyzers, and syntax cases needing per-entry fixers beyond general Path (a)/(b) rules. Added `1` `deprecated_314` (`PY-BRACKETS-006`).
