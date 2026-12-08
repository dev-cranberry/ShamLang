# Project Arche: Tech Stack & Demo Architecture

> Build instructions for the **demo version only**. Keep it small, fast to build, and structured so more features can be added later without rewrites.

## 1. What we are building

A browser-based code editor (IDE) for beginners with **forgiving syntax**:

- The student types slightly wrong code and it **still runs**.
- The student's original code is **never silently changed or auto-corrected**.
- The tool lists each deviation from real syntax and gives a **score** out of a total, with each deviation type costing a different number of marks.
- Strictness is configurable (the demo has a lenient / strict toggle).

**Out of scope for the demo:** AI features, login/accounts, database, teacher dashboard, multiple languages, offline PWA, backend of any kind. Do not build these.

## 2. Tech stack

| Layer | Choice | Notes |
|---|---|---|
| Language | **TypeScript** (strict mode) | Everything in one language |
| Build tool | **Vite** | Fast dev server, static build output |
| UI | **Svelte** (preferred) or plain HTML/CSS + TS | Small bundle, fast updates. No heavy frameworks |
| Code editor | **CodeMirror 6** | Do NOT use Monaco (too heavy for low-end school devices) |
| Execution | **Web Worker** | Parsing + running code happens off the main thread so the UI never freezes |
| Hosting | Static files (Netlify / Vercel / GitHub Pages) | No server, no database |
| Testing | **Vitest** | Unit tests for parser, tolerance rules, scoring |

No backend. No external API calls. Must work as a purely static site.

## 3. Folder structure

```
project-arche/
  index.html
  package.json
  vite.config.ts
  src/
    main.ts
    ui/
      Editor.svelte        # CodeMirror editor
      OutputPanel.svelte   # program output
      ScorePanel.svelte    # score + list of deviations
      StrictnessToggle.svelte
    parser/
      lexer.ts             # tokenizer
      parser.ts            # tolerant parser -> AST + deviations
      ast.ts               # AST type definitions
    tolerance/
      rules.ts             # DATA, not logic: which deviations are accepted/flagged/refused + mark cost
      levels.ts            # strictness level definitions (lenient / strict)
    interpreter/
      interpreter.ts       # executes the AST
    scoring/
      score.ts             # computes score from deviations
    worker/
      runner.worker.ts     # runs parse + interpret + score off the main thread
  tests/
```

## 4. Core design rules (important)

1. **The parser never modifies the source text.** It outputs two things: an AST and a list of deviations, e.g. `{ line, column, type, marksLost, message }`.
2. **Tolerance rules are data, not hardcoded logic.** `rules.ts` is a plain object mapping each deviation type to `{ allowed: boolean, marksLost: number }` per strictness level. Adding a new language, level, or teacher setting later means editing data, not rewriting the parser.
3. **Parser, interpreter, and scoring are separate modules** with clear interfaces (`parse(source, level) -> { ast, deviations }`, `run(ast) -> output`, `score(deviations, total) -> number`). The UI only talks to the worker.
4. **All execution happens in a Web Worker** with a timeout so infinite loops in student code can be killed.
5. **Write the interpreter ourselves.** Do not use off-the-shelf compilers or runtimes (Pyodide, emscripten, etc.), because they reject the very mistakes we need to tolerate and don't report deviations.

## 5. Demo scope

**Language subset (keep tiny):**
- Variables, `print`, arithmetic, `if`/`else`, one loop type.
- The demo language is a **C-like subset** by default. The language must stay swappable: keep language-specific details in the lexer/parser/rules, not in the UI or scoring.

**Tolerated deviations (4 to 6 only), for example:**
- Missing semicolon
- Wrong keyword case (`IF` / `If` instead of `if`)
- Missing brackets or braces where unambiguous
- `=` used where `==` is meant in a condition
- Inconsistent spacing/indentation

Each has a mark cost defined in `rules.ts`. Score is out of 10.

**Strictness:** one toggle, lenient vs strict. In strict mode some deviations are refused (error) instead of tolerated.

## 6. Build order

1. Editor + output panel with a hardcoded program.
2. Interpreter for the tiny subset on **correct** code.
3. Tolerant parser that records deviations without changing the source.
4. Score panel showing score and deviation list (click a deviation to highlight the line).
5. Strictness toggle wired to `levels.ts`.
6. Basic unit tests for parser, rules, and scoring.

## 7. Performance requirements

- Initial load as small as possible: no large libraries, no Monaco, no unneeded dependencies.
- Typing must never lag: parse in the worker, debounce re-parsing (about 250 ms).
- Must run well on low-end laptops and school lab PCs.

## 8. Future expansion (do NOT build now, but do not block it)

Teacher controls over strictness, AI explanations (explain only, never generate solutions), more languages (Python, Java), accounts/classes, offline PWA, per-student score history. The module boundaries and data-driven rules above exist to make these additions easy.
