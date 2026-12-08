# Project Arche: Brief for the Coding Agent

Read this file fully before writing or changing any code. It explains what we are building, why, the rules you must follow, and what is still undecided. If something is marked OPEN, do not decide it yourself: ask the owner.

"Project Arche" is a codename. The final product name is undecided. Keep the name in one config constant so it can be changed in one place.

---

## 1. What we are building

A browser-based coding environment for beginner programmers. The student writes code in a **more forgiving version of a real programming language**. The tool tolerates a small, defined set of syntax mistakes, runs the program anyway, and **shows exactly what it forgave**. Each deviation costs marks in a syntax score. A teacher controls how forgiving the tool is, and the student is gradually moved to strict, real syntax.

One line: **a forgiving, transparent, scored practice IDE that teaches real syntax gradually, with no AI writing the student's code.**

It is NOT:
- a new programming language (students are learning the real one),
- an AI code generator or auto-fixer,
- a production IDE.

## 2. Why it exists

- Beginners lose time and motivation on punctuation and boilerplate unrelated to the idea they are expressing.
- Block tools (Scratch) teach logic, but the jump to typed text is steep.
- AI coding tools let students skip learning, and everyone's solutions converge on the same design.
- Teachers cannot easily restrict AI or enforce a syntax progression in normal editors.
- Board and university exams are **handwritten**, so students must eventually write correct syntax with no tool.

Goal: students keep their own logic and ideas, and become independent of this tool.

## 3. Who it is for

- Primary: school students (India first, roughly grades 6 to 10) in teacher-led computer labs, and first-year university students.
- Also in scope: self-learners using it directly, with learner-controlled strictness and a free tier.
- Buyer: schools and teachers (class-level controls). Student-facing text must be readable by an 11 to 12 year old.

## 4. Non-negotiable product rules

These override any feature idea or convenience. Do not violate them.

1. **Never silently modify the student's code.** The editor always contains exactly what they typed.
2. **Every accommodation is visible.** Each forgiven deviation appears in the diff/feedback panel and in the output stream with a line number.
3. **Do not guess when meaning is ambiguous.** If more than one fix is plausible, refuse to run and explain what was seen and what the language expects.
4. **Never touch content.** String contents, identifiers, numbers and logic belong to the student. Only syntax is tolerated.
5. **Syntax score and logic correctness are separate numbers.** Never merge them.
6. **No AI in the core pipeline.** Lexer, parser, rule engine, translator, scorer and explanations (templates) are deterministic code. No LLM calls for translating or fixing code, ever. An LLM may later be an optional, rate-limited, cached fallback for explaining an error, and must never output replacement code for the student's program.
7. **Deterministic first, small closed rule list.** Use explicit rule tables and alias tables, not fuzzy matching or heuristics.
8. **Tone for children.** No blame language. Say what was seen, what the language expects, how to fix it. Show marks to recover, not red grades.
9. **Privacy by default.** Students may be minors. Store the minimum, no third-party analytics or tracking SDKs, no ads, no selling data. Prefer school-assigned pseudonymous IDs.

## 5. Core concepts

### 5.1 The three buckets

Every tolerated deviation belongs to one bucket:

| Bucket | Meaning | Behaviour |
|---|---|---|
| Accept | Exactly one possible meaning | Run, show diff, deduct marks |
| Warn | Probably one meaning, student should confirm | Run, show prominent warning |
| Refuse | More than one plausible meaning | Do not run, explain |

Deciding question for every rule: **could the correct fix change what the program does?** No: accept. Maybe: warn or refuse. Yes: refuse.

### 5.2 Strictness levels

| Level | Behaviour |
|---|---|
| 1 Full forgiveness | Accept and warn rules run, boilerplate optional, gentle explanations |
| 2 Guided | Fewer accepted deviations, more warnings, detailed explanations |
| 3 Strict | No tolerance, native syntax required, normal compiler errors |

Higher levels promote rules: Accept becomes Warn, Warn becomes Refuse. Prefer fine-grained steps (switch off one rule family at a time) over only three coarse levels. A teacher sets the level per class; a self-learner sets their own.

### 5.3 Example rules (C, for illustration)

| Id | Student input | Bucket | Action |
|---|---|---|---|
| C-001 | Missing semicolon at end of a simple statement | Accept | Insert in translated code only |
| C-002 | printf used with no stdio include | Accept | Add header in the wrapper |
| C-003 | Top-level statements with no main (zero-boilerplate mode) | Accept at Level 1 | Wrap in main |
| C-004 | `print(...)` instead of `printf(...)` | Warn | Alias via explicit table |
| C-005 | `printf(hello world)` with undeclared words containing a space | Warn | Treat as text, warn, never alter content |
| C-006 | `printf(hello)` single word | Warn or Refuse | If declared identifier, leave it; if undeclared, ask or refuse |
| C-007 | Single `=` inside an `if` condition | Warn | Run as written, flag likely `==` |
| C-008 | Bare text with no construct | Refuse | Explain what the language expects |
| C-009 | Missing closing brace in nested blocks | Refuse | Show where the block seems unclosed |

Decisions like C-005/C-006 need a **symbol table** (is this name declared?). Do not use pattern matching alone for them.

These are examples, not the final spec. Java and Python get their own rule lists.

### 5.4 Scoring

- After a run, the student gets a syntax score out of a fixed total. Each rule has a weight (marks cut).
- Cap deductions per rule per program (e.g. 3) so long programs are not unfairly punished.
- Normalise by program size.
- If the program is refused, show "not run, here is why" plus the syntax score separately.
- Weights should later be calibrated to real exam marking schemes (OPEN, needs teacher input).
- Version the rule set so historical scores stay comparable.
- Scores are educational indicators, not measures of ability.

## 6. Architecture

Client-heavy web app. Almost everything runs in the browser to keep cost near zero and to work on weak school hardware.

Pipeline (each stage is a separate module):

1. Source input (editor content, never mutated)
2. Lexer (tokens with positions)
3. Tolerant parser (builds intended structure, records where grammar was bent)
4. Rule engine (matches deviations to rules, assigns bucket)
5. Symbol table (declared names, used by rules)
6. Translator (emits valid native code only if no Refuse deviation exists)
7. Syntax evaluator (scores the ORIGINAL text, independent of the translated code)
8. Sandboxed execution (WebAssembly, with time, memory and output limits, no file or network access)
9. Presentation (output panel, diff panel, warnings, score, explanations)

**The translator and the evaluator must stay independent.** A correct translation must never inflate the student's syntax score.

### Language plug-in design

Generic engine: editor, diff panel, output panel, scoring engine, strictness/class settings, logging, sandbox host.

Per-language module: lexer rules/grammar, tolerance rules table (data, e.g. JSON/YAML), translator, explanation templates, runtime.

Adding a language = adding a module and a rules table, not rewriting the engine. **Do not hardcode any single language into the engine.**

### Rule data shape (suggested)

Rules live in data files, not scattered through parser code:

```json
{
  "id": "C-004",
  "language": "c",
  "bucket": "warn",
  "marks": 1,
  "capPerProgram": 3,
  "trigger": "alias:print->printf",
  "message_beginner": "In C the command is printf, not print.",
  "message_advanced": "print is not a C function; use printf from <stdio.h>.",
  "example": { "before": "print(\"Hi\")", "after": "printf(\"Hi\");" }
}
```

## 7. Execution

- Preferred: run in the browser via WebAssembly. No server compute per run, nothing server-side to attack.
- Must handle: timeout, infinite loops, memory ceiling, output size limit, clean termination.
- Python can run through a WASM Python runtime (large download, so cache it).
- Java in the browser is harder: OPEN, needs a feasibility spike before committing.
- Server-side runners are a last-resort fallback only (cost and security risk).
- Make it a PWA: cache the app and runtime after first load, work mostly offline. Keep the first load small. Test on slow connections and old machines.

## 8. MVP scope

Build only this first:

- Web editor with line numbers and a Run button
- ONE language module, small construct set: variables, basic types, input/output, arithmetic and logical operators, conditionals, loops, simple functions, arrays and strings
- Tolerance for a short written list of deviations (5 to 15 rules)
- In-browser execution with limits
- Diff/feedback panel
- Weighted syntax score
- Hand-written template explanations (no AI)
- Strictness levels
- Export of the equivalent valid native code

Out of scope for MVP (do not build unless asked): pointers, structs, dynamic memory, multi-file projects, teacher dashboard, LMS integration, accounts beyond what a pilot needs, multiple languages, AI explanations, gamification, mobile app.

Pilot additions (later): a minimal teacher setting to lock strictness per class, and consent-based per-student logging.

## 9. UI

Three panels: editor, syntax feedback and diff, output. On small screens they stack or tab. Large default font. Keyboard-first (labs). Output shows run status, errors, execution time. The feedback panel shows: affected line, student's original text, expected native syntax, short explanation, marks deducted, and whether it was harmless or ambiguous.

## 10. Suggested stack (proposal, confirm before locking in)

- TypeScript throughout
- Editor: CodeMirror 6 (light and fast; Monaco is heavier)
- Lexer and parser: hand-written, in TypeScript, running in the browser (recursive descent with per-rule recovery), not a heavy parser generator unless justified
- UI framework: React or similar, kept small
- Static hosting plus a CDN; backend deferred until the pilot needs accounts and class settings
- Tests: unit tests per rule (input, expected bucket, expected translation, expected score)

Ask before adding any dependency larger than a few hundred KB, because school machines and connections are weak.

## 11. Open decisions (do not decide these yourself)

1. **First language.** Current lean: Java for Indian ICSE grades 9 to 10 (zero-boilerplate mode helps most there), Python second (CBSE grades 11 to 12), C as a parser test bed and for university courses. Final choice depends on teacher interviews and a Java-in-browser feasibility spike. Keep the engine language-neutral until then.
2. Final product name.
3. Scoring weights (should mirror how exams actually deduct marks).
4. Whether Java can run acceptably in-browser on school lab hardware.
5. Data-protection approach for student progress tracking (needs legal review before any real student data is collected).

## 12. How to work with the owner

- Build small and verifiable. Start with the smallest vertical slice: lexer, 3 rules (missing semicolon, missing boilerplate, print alias), translator, run, diff panel, score.
- Write rule tests before the rule logic.
- When a product decision is unclear, stop and ask. Do not invent tolerance rules, scoring weights, or student-facing wording without confirmation.
- Never add LLM calls to the translate/score path. Never add tracking or analytics SDKs.
- Keep the student-facing text simple, kind, and short.
- Prefer boring, readable code over clever code. The owner needs to understand and maintain it.

## 13. Definition of "working" for the first prototype

A student can type slightly wrong code in the chosen language, press Run, and see: (a) the program's output, (b) a list of exactly what was tolerated with line numbers and explanations, (c) a syntax score, and (d) a clear refusal with an explanation when the code is ambiguous. Their original text is never altered, and the exported native code is valid and matches what actually ran.
