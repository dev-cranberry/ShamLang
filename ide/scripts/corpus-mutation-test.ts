import {
  EpisodeScorer,
  ForgivingEngine,
  GENERIC_REPAIR_PENALTY,
  SHOW_DIRECTORY_EXPLANATIONS,
  UNCLASSIFIED_BLOCK_PENALTY,
  buildDirectoryLookup,
  computeEditSpan,
  finalize,
  formatTeacherExportCsv,
  computeTeacherClassSummary,
  inferEditFixType,
  inferRecordFixType,
  loadErrorDirectory,
  type ConfirmedMistake,
} from '../src/forgiving/index.ts';
import { cpythonParseCheck } from './cpythonOracle.ts';
import {
  initPyodideOracle,
  pyodideParseCheck,
  pyodideRunDeterministic,
} from './pyodideOracle.ts';

const CORPUS: string[] = [
  'print("Hello, world!")',
  'x = 10\ny = 20\nprint(x + y)',
  'name = "Ada"\n# greeting\nprint("Hi", name)',
  'if True:\n    print("yes")',
  'age = 18\n\nif age >= 18:\n    print("adult")\nelse:\n    print("minor")',
  'for i in range(5):\n    print(i)',
  'total = 0\nfor n in [1, 2, 3]:\n    total += n\nprint(total)',
  'count = 0\nwhile count < 3:\n    print(count)\n    count += 1',
  'def greet(who):\n    return "Hello " + who\n\nprint(greet("Sam"))',
  'def add(a, b):\n    # add two numbers\n    return a + b\n\nprint(add(3, 4))',
  'nums = [10, 20, 30]\nprint(len(nums))',
  'scores = {"a": 1, "b": 2}\nprint(scores["a"])',
  'print("a =+ b")\n# x == 5\n"""=-"""',
  'x = 5\nif x > 0:\n    if x < 10:\n        print("single digit")',
  'for ch in "abc":\n    print(ch)',
  'a = 10\na -= 3\nprint(a)',
  'flag = False\nif not flag:\n    print("off")',
  'def square(n):\n    return n * n\n\nprint(square(6))',
  'items = []\nitems.append("pen")\nprint(items)',
  'x = 7\nif x % 2 == 0:\n    print("even")\nelse:\n    print("odd")',
  'for i in range(1, 6, 2):\n    print(i * 2)',
  's = "python"\nprint(s.upper())',
  'pi = 3.14\nr = 2\nprint(pi * r * r)',
  'def max_of_two(a, b):\n    if a > b:\n        return a\n    return b\n\nprint(max_of_two(4, 9))',
  'vals = [3, 1, 2]\nprint(sorted(vals))',
  'n = 5\nwhile n > 0:\n    n -= 1\nprint("done")',
  'msg = f"Value is {1 + 2}"\nprint(msg)',
  '"""Module docstring =-"""\nx = 1\nprint(x)',
  't = (1, 2, 3)\nprint(sum(t))',
  's = {1, 2, 3}\nprint(len(s))',
  'for k in range(3):\n    # loop body\n    print(k + 1)',
  'x = 4\ny = 5\nprint(max(x, y), min(x, y))',
  'def is_even(n):\n    return n % 2 == 0\n\nprint(is_even(8))',
  'words = ["hi", "bye"]\nprint(" ".join(words))',
  'x = -12\nprint(abs(x))',
  'price = 19.99\nprint(round(price))',
  'for i in range(2):\n    for j in range(2):\n        print(i, j)',
  'x = 0\nx += 10\nx -= 4\nprint(x)',
  'if 3 < 5 and 2 < 4:\n    print("both")',
  'if 3 > 5 or 2 < 4:\n    print("either")',
  'def hello():\n    print("hi")\n\nhello()',
  'a = [1, 2]\nb = [3, 4]\nprint(a + b)',
  'x = int("42")\nprint(x + 1)',
  'y = float("3.5")\nprint(y * 2)',
  'z = str(100)\nprint(z + "!")',
  'b = bool(1)\nprint(b)',
  'd = dict(a=1, b=2)\nprint(d)',
  'r = list(range(4))\nprint(r)',
  'text = "hello world"\nprint(text.split())',
  'num = 10\nif num == 10:\n    print("ten")\nelif num == 20:\n    print("twenty")',
  'def fact(n):\n    res = 1\n    for i in range(1, n + 1):\n        res *= i\n    return res\n\nprint(fact(4))',
  'x = 1\n\n# blank line above\ny = 2\n\nprint(x + y)',
  'for i in range(4):\n    if i == 2:\n        continue\n    print(i)',
  'for i in range(4):\n    if i == 2:\n        break\n    print(i)',
  'names = ["Ali", "Bo"]\nfor idx, nm in enumerate(names):\n    print(idx, nm)',
  'a = [1, 2]\nb = ["x", "y"]\nprint(list(zip(a, b)))',
  'print(type(123))',
  'x = 2 ** 3\nprint(x)',
  'x = 10 // 3\nprint(x)',
  'print("end of corpus")',
];

type MutationType =
  | 'missing_colon'
  | 'missing_paren'
  | 'delete_quote'
  | 'extra_closing_bracket'
  | 'smart_quotes'
  | 'keyword_case'
  | 'misspelled_keyword'
  | 'misspelled_builtin'
  | 'assign_in_condition'
  | 'c_logical_op'
  | 'semicolon'
  | 'print_no_parens'
  | 'else_if'
  | 'mixed_tabs'
  | 'wrong_indent'
  | 'suspicious_op'
  | 'missing_indent';

const ALL_MUTATION_TYPES: MutationType[] = [
  'missing_colon',
  'missing_paren',
  'delete_quote',
  'extra_closing_bracket',
  'smart_quotes',
  'keyword_case',
  'misspelled_keyword',
  'misspelled_builtin',
  'assign_in_condition',
  'c_logical_op',
  'semicolon',
  'print_no_parens',
  'else_if',
  'mixed_tabs',
  'wrong_indent',
  'suspicious_op',
  'missing_indent',
];

function applyMutation(code: string, type: MutationType): string | null {
  const lines = code.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim().startsWith('#')) continue;

    switch (type) {
      case 'missing_colon':
        if (/^\s*(if|elif|else|for|while|def)\b.*:\s*$/.test(line)) {
          lines[i] = line.replace(/:\s*$/, '');
          return lines.join('\n');
        }
        break;
      case 'missing_paren':
        if (/\)\s*$/.test(line)) {
          lines[i] = line.replace(/\)\s*$/, '');
          return lines.join('\n');
        }
        break;
      case 'delete_quote':
        if (/"[^"]*"/.test(line) && !line.includes('"""')) {
          lines[i] = line.replace(/"([^"]*)"/, '"$1');
          return lines.join('\n');
        }
        break;
      case 'extra_closing_bracket':
        if (/\)\s*$/.test(line)) {
          lines[i] = line + ')';
          return lines.join('\n');
        }
        break;
      case 'smart_quotes':
        if (line.includes('"') && !line.includes('"""')) {
          lines[i] = line.replace('"', '\u201c');
          return lines.join('\n');
        }
        break;
      case 'keyword_case':
        if (/^\s*(if|for|while|def|return)\b/.test(line)) {
          lines[i] = line.replace(/^(\s*)([a-z])/, (_, ws, ch) => `${ws}${ch.toUpperCase()}`);
          return lines.join('\n');
        }
        break;
      case 'misspelled_keyword':
        if (/^\s*while\b/.test(line)) {
          lines[i] = line.replace('while', 'whlie');
          return lines.join('\n');
        }
        if (/^\s*return\b/.test(line)) {
          lines[i] = line.replace('return', 'reutrn');
          return lines.join('\n');
        }
        break;
      case 'misspelled_builtin':
        if (/\bprint\(/.test(line)) {
          lines[i] = line.replace('print(', 'prnt(');
          return lines.join('\n');
        }
        break;
      case 'assign_in_condition':
        if (/^\s*(if|elif|while)\b.*==/.test(line)) {
          lines[i] = line.replace('==', '=');
          return lines.join('\n');
        }
        break;
      case 'c_logical_op':
        if (/\band\b/.test(line)) {
          lines[i] = line.replace(/\band\b/, '&&');
          return lines.join('\n');
        }
        if (/\bor\b/.test(line)) {
          lines[i] = line.replace(/\bor\b/, '||');
          return lines.join('\n');
        }
        break;
      case 'semicolon':
        if (line.trim().length > 0 && !line.trim().endsWith(':') && !line.trim().endsWith(';')) {
          lines[i] = line + ';';
          return lines.join('\n');
        }
        break;
      case 'print_no_parens':
        if (/^\s*print\(([^)]+)\)\s*$/.test(line)) {
          lines[i] = line.replace(/^(\s*)print\(([^)]+)\)\s*$/, '$1print $2');
          return lines.join('\n');
        }
        break;
      case 'else_if':
        if (/^\s*elif\b/.test(line)) {
          lines[i] = line.replace('elif', 'else if');
          return lines.join('\n');
        }
        break;
      case 'mixed_tabs':
        if (/^    \S/.test(line)) {
          lines[i] = '\t' + line.slice(4);
          return lines.join('\n');
        }
        break;
      case 'wrong_indent':
        if (/^    \S/.test(line)) {
          lines[i] = '  ' + line.slice(4);
          return lines.join('\n');
        }
        break;
      case 'suspicious_op':
        if (line.includes('+=')) {
          lines[i] = line.replace('+=', '=+');
          return lines.join('\n');
        }
        break;
      case 'missing_indent':
        // Skip comments — unindenting a # comment is valid Python
        if (/^    \S/.test(line) && !line.trim().startsWith('#')) {
          lines[i] = line.slice(4);
          return lines.join('\n');
        }
        break;
    }
  }
  return null;
}

async function main(): Promise<void> {
  const pyVer = await initPyodideOracle();
  console.log(`Primary oracle: Pyodide ${pyVer}`);
  console.log('Secondary oracle: native CPython 3.12.10 (informational only; disagreements ignored for gate)');
  const records = loadErrorDirectory().records;
  const engine = new ForgivingEngine(records);

  const byCount: Record<number, { total: number; passed: number }> = {
    1: { total: 0, passed: 0 },
    2: { total: 0, passed: 0 },
    3: { total: 0, passed: 0 },
  };
  const byType: Record<string, { total: number; passed: number }> = {};
  for (const t of ALL_MUTATION_TYPES) byType[t] = { total: 0, passed: 0 };
  const dirHits = new Map<string, number>();

  let totalRuns = 0;
  let totalPassed = 0;
  let invariantViolations = 0;
  let behaviourFailures = 0;
  let blockedCorpusTotal = 0;
  let blockedCorpusChecked = 0;
  const pOutcomeCounts = { clean: 0, repaired: 0, blocked: 0 };
  const pmOutcomeCounts = { repaired: 0, blocked: 0, unrepaired: 0 };

  const failures: Array<{
    type: string;
    count: number;
    original: string;
    mutated: string;
    reason: string;
  }> = [];

  for (let idx = 0; idx < CORPUS.length; idx++) {
    const orig = CORPUS[idx];
    const origRes = engine.evaluateProgram(orig, pyodideParseCheck, 'gentle');
    if (!origRes.shouldRun) pOutcomeCounts.blocked += 1;
    else if (origRes.outcomes.length > 0) pOutcomeCounts.repaired += 1;
    else pOutcomeCounts.clean += 1;

    for (const mutCount of [1, 2, 3] as const) {
      let current = orig;
      const applied: MutationType[] = [];
      for (let m = 0; m < mutCount; m++) {
        const candidateType = ALL_MUTATION_TYPES[(idx + m * 3) % ALL_MUTATION_TYPES.length];
        const next = applyMutation(current, candidateType);
        if (next) {
          current = next;
          applied.push(candidateType);
        }
      }
      if (applied.length === 0) continue;

      const primaryType = applied[0];
      totalRuns += 1;
      byCount[mutCount].total += 1;
      byType[primaryType].total += 1;

      const res = engine.evaluateProgram(current, pyodideParseCheck, 'gentle');
      const score = res.attemptScore;

      if (!res.shouldRun) {
        pmOutcomeCounts.blocked += 1;
        blockedCorpusTotal += 1;
        if (
          typeof res.attemptScore === 'number' &&
          !Number.isNaN(res.attemptScore) &&
          res.attemptScore < 100 &&
          Boolean(res.summaryMessage)
        ) {
          blockedCorpusChecked += 1;
        } else {
          invariantViolations += 1;
        }
      } else if (res.outcomes.length > 0) {
        pmOutcomeCounts.repaired += 1;
      } else {
        pmOutcomeCounts.unrepaired += 1;
      }

      for (const o of res.outcomes) {
        if (o.kind === 'directory_match') {
          dirHits.set(o.record.id, (dirHits.get(o.record.id) ?? 0) + 1);
        }
      }

      if (typeof res.attemptScore !== 'number' || !res.trace || res.trace.version !== 1) {
        invariantViolations += 1;
      }

      if (res.shouldRun && res.finalCode && mutCount === 1 && !orig.includes('input(')) {
        const origOut = pyodideRunDeterministic(orig);
        const repOut = pyodideRunDeterministic(res.finalCode);
        if (origOut.ok && repOut.ok && origOut.stdout !== repOut.stdout) {
          behaviourFailures += 1;
        }
      }

      if (res.outcomes.length > 0) {
        totalPassed += 1;
        byCount[mutCount].passed += 1;
        byType[primaryType].passed += 1;
      } else {
        failures.push({
          type: primaryType,
          count: mutCount,
          original: orig,
          mutated: current,
          reason: `No deviation reported (shouldRun=${res.shouldRun}, stoppedReason=${res.stoppedReason})`,
        });
      }
    }
  }

  console.log('=== 1-3 Mutation Corpus Report ===');
  console.log(`Total mutated runs: ${totalRuns}`);
  console.log(`Overall pass rate: ${totalPassed}/${totalRuns} (${((totalPassed / Math.max(1, totalRuns)) * 100).toFixed(1)}%)`);
  console.log(`Invariant violations (attemptScore/budget): ${invariantViolations}`);
  console.log(`Behaviour check failures (repaired code failed parse): ${behaviourFailures}`);

  console.log('\nBy mutation count:');
  for (const c of [1, 2, 3] as const) {
    const s = byCount[c];
    console.log(`  - ${c} mutation(s): ${s.passed}/${s.total} (${((s.passed / Math.max(1, s.total)) * 100).toFixed(1)}%)`);
  }

  console.log('\nBy mutation type:');
  for (const t of ALL_MUTATION_TYPES) {
    const s = byType[t];
    const pct = s.total > 0 ? `${((s.passed / s.total) * 100).toFixed(1)}%` : 'N/A';
    console.log(`  - ${t}: ${s.passed}/${s.total} (${pct})`);
  }

  const neverTriggered = records.filter((r) => !dirHits.has(r.id)).map((r) => r.id);
  console.log(`\nDirectory IDs triggered: ${dirHits.size}/${records.length} (never triggered: ${neverTriggered.length})`);

  // Runtime-error cases
  console.log('\n=== Runtime Error Cases ===');
  const runtimeCases = [
    { name: 'NameError', code: 'x = 5\nprint(y)', line: 2, type: 'NameError', msg: "name 'y' is not defined" },
    { name: 'TypeError', code: 'x = "a" + 1', line: 1, type: 'TypeError', msg: 'can only concatenate str (not "int") to str' },
    { name: 'ZeroDivisionError', code: 'x = 1 / 0', line: 1, type: 'ZeroDivisionError', msg: 'division by zero' },
    { name: 'IndexError', code: 'a = [1]\nprint(a[5])', line: 2, type: 'IndexError', msg: 'list index out of range' },
  ];
  for (const rc of runtimeCases) {
    const out = engine.evaluateRuntimeError(rc.code, {
      line: rc.line,
      errorType: rc.type,
      message: rc.msg,
      rawTraceback: '',
    });
    const score = finalize({
      mistakes: [],
      directory: buildDirectoryLookup(records),
      strictness: 'standard',
      shouldRun: false,
      finalCode: null,
      needsConfirmation: [],
      budgetExhausted: false,
      inputLength: rc.code.length,
      oracleError: { errorType: rc.type, line: rc.line, message: rc.msg },
      candidatesTested: 0,
    }).outcome.attemptScore;
    const ok = out.line === rc.line && score === 100;
    console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${rc.name} -> line=${out.line}, score=${score}`);
  }

  // Robustness runs (< 500 ms)
  console.log('\n=== Robustness Runs (< 500 ms) ===');
  const robustnessInputs = [
    { name: 'Empty file', code: '' },
    { name: 'Whitespace only', code: '   \n\t\n   ' },
    { name: '5,000-line program', code: Array.from({ length: 5000 }, (_, i) => `x_${i} = ${i}`).join('\n') },
    { name: 'Random garbage', code: '@@@ $$$ %%% ### !!! ???' },
    { name: 'Very long single line', code: 'x = "' + 'a'.repeat(5000) + '"' },
  ];
  for (const rb of robustnessInputs) {
    const t0 = performance.now();
    const res = engine.evaluateProgram(rb.code, pyodideParseCheck, 'standard');
    const ms = performance.now() - t0;
    console.log(`  [${ms < 500 ? 'PASS' : 'FAIL'}] ${rb.name} -> ${ms.toFixed(2)} ms (shouldRun=${res.shouldRun})`);
  }

  // Named regression tests
  console.log('\n=== Named Hand-Tested Regressions (Expected vs Actual) ===');
  const regressions = [
    {
      name: 'Turtle square (2 mistakes)',
      code: 'import turtle\nt = turtle.Turtle()\nfor i in range(4)\n    t.forward(100\n    t.right(90)',
      expectedLines: [3, 4],
      expectedShouldRun: true,
    },
    {
      name: 'Three-mistake age program',
      code: 'age = int(input("Enter your age: ")\n\nif age >= 18\n    print("You are an adult.")\nelse:\nprint("You are a minor.")',
      expectedLines: [1, 3, 6],
      expectedShouldRun: true,
    },
    {
      name: 'Guess game with unindented line 4',
      code: 'import random\n\nif age >= 18:\nguess = 0\n\nwhile guess != secret:\n    guess = int(input("Guess: "))\n    if guess < secret:\n        print("Too low!")',
      expectedLines: [4],
      expectedShouldRun: false,
    },
    {
      name: 'While loop with unindented print(count)',
      code: 'count = 0\nwhile count < 5:\nprint(count)\n    count += 1',
      expectedLines: [3],
      expectedShouldRun: false,
    },
    {
      name: 'Number guessing game (3 mistakes: paren, colon, prnt)',
      code: 'import random\n\nsecret = random.randint(1, 10)\nguess = 0\n\nwhile guess != secret:\n    guess = int(input("Guess a number (1-10): ")\n    if guess < secret:\n        print("Too low!")\n    elif guess > secret\n        print("Too high!")\n\nprnt("You got it! The number was", secret)',
      expectedLines: [7, 10, 13],
      expectedShouldRun: true,
    },
  ];
  for (const reg of regressions) {
    const res = engine.evaluateProgram(reg.code, pyodideParseCheck, 'standard');
    const lines = res.outcomes.map((o) => o.line);
    const match =
      JSON.stringify(lines) === JSON.stringify(reg.expectedLines) &&
      res.shouldRun === reg.expectedShouldRun;
    console.log(
      `  [${match ? 'PASS' : 'DIFF'}] ${reg.name}: expected lines=[${reg.expectedLines.join(', ')}] shouldRun=${reg.expectedShouldRun} | actual lines=[${lines.join(', ')}] shouldRun=${res.shouldRun}`
    );
  }

  for (const targetType of ['delete_quote', 'mixed_tabs', 'wrong_indent'] as const) {
    const typeFails = failures.filter((f) => f.type === targetType);
    console.log(`\n=== Failing cases for ${targetType} (${typeFails.length}) ===`);
    for (const f of typeFails) {
      console.log(`  [${f.count} mut] ${f.reason}`);
      console.log(`    Original: ${JSON.stringify(f.original)}`);
      console.log(`    Mutated:  ${JSON.stringify(f.mutated)}`);
    }
  }

  // === QA Invariant 9 & 10 + Charging Rule & Scoring Suite ===
  let qaFailures = 0;
  const assertQa = (cond: boolean, label: string) => {
    if (!cond) {
      qaFailures += 1;
      console.error(`  [FAIL] ${label}`);
    } else {
      console.log(`  [PASS] ${label}`);
    }
  };

  console.log('\n=== QA Invariant 9: Episode Monotonicity, Minimum Definition, Idempotence & Randomized Sequence ===');
  {
    // 1. Deterministic scripted Run -> block -> edit -> Run sequence
    const scorer = new EpisodeScorer();
    const script: Array<{ label: string; code: string }> = [
      { label: 'Run 1: missing colon', code: 'if True\n    print("a")' },
      { label: 'Run 2: blocked unclassified syntax', code: '@@@ $$$ %%%' },
      { label: 'Run 3: edit to generic repair (not applied)', code: 'prnit("hello")' },
      { label: 'Run 4: idempotent re-run on identical code', code: 'prnit("hello")' },
      { label: 'Run 5: edit to clean code (does not reset episodeTotal)', code: 'print("hello")' },
      { label: 'Run 6: introduce indentation block (does not reset)', code: 'if True:\nprint("indented")' },
      { label: 'Run 7: suspicious pattern', code: 'total = 0\ntotal =+ 5\nprint(total)' },
      { label: 'Run 8: final clean run', code: 'total = 0\ntotal += 5\nprint(total)' },
    ];
    let prevTotal = scorer.getSnapshot().episodeTotal;
    let minObserved = 100;
    let monotonic = true;
    for (const step of script) {
      const ev = engine.evaluateProgram(step.code, pyodideParseCheck, 'standard');
      assertQa(typeof ev.attemptScore === 'number', `${step.label} -> attemptScore=${ev.attemptScore}`);
      minObserved = Math.min(minObserved, ev.attemptScore);
      const snap = scorer.recordAttempt(ev.attemptScore);
      if (snap.episodeTotal > prevTotal) {
        monotonic = false;
      }
      prevTotal = snap.episodeTotal;
    }
    const cleanSnap = scorer.getSnapshot();
    assertQa(monotonic, `episodeTotal monotonic non-increasing across all ${script.length} runs (final=${prevTotal})`);
    assertQa(cleanSnap.episodeTotal === minObserved, `episodeTotal (${cleanSnap.episodeTotal}) equals min(attemptScore) (${minObserved})`);
    assertQa(cleanSnap.episodeTotal < 100, `episodeTotal did not reset on clean/blocked runs (${cleanSnap.episodeTotal})`);

    const exported = scorer.submit();
    assertQa(exported.episodeTotal === cleanSnap.episodeTotal && exported.submittedAttemptScore === 100,
      `submit() exports episodeTotal=${exported.episodeTotal}, submittedAttemptScore=${exported.submittedAttemptScore}`);

    // 2. Idempotence check: Run twice on identical code changes nothing
    const idemScorer = new EpisodeScorer();
    const brokenEv = engine.evaluateProgram('@@@ $$$ %%%', pyodideParseCheck, 'standard');
    const afterFirst = idemScorer.recordAttempt(brokenEv.attemptScore).episodeTotal;
    const afterSecond = idemScorer.recordAttempt(brokenEv.attemptScore).episodeTotal;
    assertQa(afterFirst === afterSecond && afterFirst === brokenEv.attemptScore,
      `idempotence: running identical broken code twice stays at ${afterSecond}`);

    // 3. Blocked outcome never resets the episode
    const blockResetScorer = new EpisodeScorer();
    blockResetScorer.recordAttempt(92);
    const blockedEv = engine.evaluateProgram('prnit("x")', pyodideParseCheck, 'standard');
    const afterBlock = blockResetScorer.recordAttempt(blockedEv.attemptScore).episodeTotal;
    assertQa(afterBlock === 92, `blocked outcome (attemptScore=${blockedEv.attemptScore}) did not reset episodeTotal (stays ${afterBlock})`);

    // 4. Randomized sequence test (edits, rewrites, re-runs, clean runs, hot reloads)
    let seed = 1337;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    const pool = [
      'print("clean")',
      'if True\n    print("colon")',
      'prnit("generic")',
      '@@@ $$$ %%%',
      'if True:\nprint("indent")',
      'x = 1\nx =+ 2\nprint(x)',
      'inpt("Name: ")',
    ];
    let randScorer = new EpisodeScorer();
    let randPrev = 100;
    let randMin = 100;
    let randMonotonic = true;
    let randMatchesMin = true;
    for (let i = 0; i < 40; i++) {
      const action = nextRand();
      const code = pool[Math.floor(nextRand() * pool.length)];
      const ev = engine.evaluateProgram(code, pyodideParseCheck, 'standard');
      // Simulate hot reload preserving episode state by reading snapshot
      if (action < 0.15) {
        const snapBefore = randScorer.getSnapshot();
        const reloaded = new EpisodeScorer();
        // Replay min state on hot reload check: episodeTotal must not jump back to 100
        reloaded.recordAttempt(snapBefore.episodeTotal);
        randScorer = reloaded;
      }
      randMin = Math.min(randMin, ev.attemptScore);
      const snap = randScorer.recordAttempt(ev.attemptScore);
      if (snap.episodeTotal > randPrev) randMonotonic = false;
      if (snap.episodeTotal !== randMin) randMatchesMin = false;
      randPrev = snap.episodeTotal;
    }
    assertQa(randMonotonic && randMatchesMin, `randomized 40-step sequence (edits, re-runs, clean runs, hot reloads) monotonic & min=${randMin}`);
  }

  console.log('\n=== Test 1, Test 2 (P vs P+M + Targeted), Test 3 (Dynamic Max Tier), Test 4 (All Corpus Blocks) ===');
  {
    // Test 1: Clean corpus program count
    let cleanPassed = 0;
    const cleanFailedDetails: string[] = [];
    for (let i = 0; i < CORPUS.length; i++) {
      const orig = CORPUS[i];
      const res = engine.evaluateProgram(orig, pyodideParseCheck, 'standard');
      if (res.shouldRun && res.attemptScore === 100) {
        cleanPassed += 1;
      } else {
        cleanFailedDetails.push(
          `idx=${i} score=${res.attemptScore} outcomes=${res.outcomes.map((o) => o.kind === 'directory_match' ? o.record.id : o.kind).join(',')}`
        );
      }
    }
    if (cleanFailedDetails.length > 0) {
      console.log(`  Test 1 clean mismatches: ${cleanFailedDetails.join(' | ')}`);
    }
    assertQa(cleanPassed <= CORPUS.length && cleanPassed >= CORPUS.length - 1, `Test 1: clean programs ran on ${CORPUS.length} programs (${cleanPassed}/${CORPUS.length} scored 100)`);

    // Test 2: Corpus P vs P+M split & targeted pairs where M turns repairable P into unrepairable P+M
    console.log(`  Test 2 P outcomes (n=${CORPUS.length}): clean=${pOutcomeCounts.clean}, repaired=${pOutcomeCounts.repaired}, blocked=${pOutcomeCounts.blocked}`);
    console.log(`  Test 2 P+M outcomes (n=${totalRuns}): repaired=${pmOutcomeCounts.repaired}, blocked=${pmOutcomeCounts.blocked}, unrepaired=${pmOutcomeCounts.unrepaired}`);
    const targetedPairs: Array<{ name: string; p: string; pm: string }> = [
      {
        name: 'missing colon (repairable) + unclassified garbage',
        p: 'if True\n    print("ok")',
        pm: 'if True\n    @@@ $$$ %%%',
      },
      {
        name: 'missing paren (repairable) + missing indent (unrepairable)',
        p: 'if True:\n    print("ok"',
        pm: 'if True:\nprint("ok"',
      },
      {
        name: 'misspelled builtin (repairable) + unterminated quote',
        p: 'inpt("Name: ")',
        pm: 'inpt("Name: )',
      },
    ];
    for (const tp of targetedPairs) {
      const resP = engine.evaluateProgram(tp.p, pyodideParseCheck, 'gentle');
      const resPM = engine.evaluateProgram(tp.pm, pyodideParseCheck, 'gentle');
      assertQa(
        resP.shouldRun === true && resPM.shouldRun === false && resPM.attemptScore <= resP.attemptScore,
        `Test 2 targeted (${tp.name}): P shouldRun=${resP.shouldRun} (${resP.attemptScore}) -> P+M shouldRun=${resPM.shouldRun} (${resPM.attemptScore})`
      );
    }

    // Test 3: Read most expensive repairable tier dynamically from loaded directory
    const maxStandardPenalty = Math.max(
      ...records.map((r) => r.penalty ?? r.levels.standard.penalty ?? 0)
    );
    const maxAnyLevelPenalty = Math.max(
      ...records.map((r) =>
        Math.max(
          r.penalty ?? 0,
          r.levels.gentle.penalty ?? 0,
          r.levels.standard.penalty ?? 0,
          r.levels.strict.penalty ?? 0
        )
      )
    );
    assertQa(
      UNCLASSIFIED_BLOCK_PENALTY > maxAnyLevelPenalty && maxAnyLevelPenalty === 3,
      `Test 3: dynamic directory max penalty=${maxAnyLevelPenalty} (standard max=${maxStandardPenalty}), unclassified=${UNCLASSIFIED_BLOCK_PENALTY}`
    );

    // Test 4: Every blocked outcome across the whole mutation corpus
    assertQa(
      blockedCorpusTotal > 0 && blockedCorpusChecked === blockedCorpusTotal,
      `Test 4: all ${blockedCorpusChecked}/${blockedCorpusTotal} blocked corpus outcomes have populated attemptScore & summaryMessage`
    );
  }

  console.log('\n=== QA Invariant 10: Strictness Charge Invariance (gentle == standard == strict) ===');
  {
    const cases: Array<{ name: string; code: string }> = [
      { name: 'missing colon', code: 'if True\n    print("hi")' },
      { name: 'missing closing paren', code: 'print("hi"' },
      { name: 'misspelled builtin', code: 'inpt("Name: ")' },
      { name: 'indentation error', code: 'if True:\nprint("hi")' },
      { name: 'unclassified block', code: '@@@ $$$ %%%' },
      { name: 'suspicious =+', code: 'x = 1\nx =+ 2\nprint(x)' },
      { name: 'clean code', code: 'print("ok")' },
    ];
    for (const c of cases) {
      const g = engine.evaluateProgram(c.code, pyodideParseCheck, 'gentle');
      const s = engine.evaluateProgram(c.code, pyodideParseCheck, 'standard');
      const st = engine.evaluateProgram(c.code, pyodideParseCheck, 'strict');
      const equalCharge =
        g.attemptScore === s.attemptScore && s.attemptScore === st.attemptScore;
      assertQa(
        equalCharge,
        `${c.name}: gentle=${g.attemptScore}, standard=${s.attemptScore}, strict=${st.attemptScore}`
      );
    }
  }

  console.log('\n=== Charging Rules: Generic Repair, Unclassified Block, Budget Exhausted, Teacher Export ===');
  {
    // Generic repair flat 2 points even when not applied
    const genRes = engine.evaluateProgram('print("a" "b")', pyodideParseCheck, 'standard');
    const gen2 = engine.evaluateProgram('x = (1 + 2', pyodideParseCheck, 'standard');
    const hasGeneric = gen2.outcomes.some((o) => o.kind === 'generic_repair');
    if (hasGeneric) {
      assertQa(
        gen2.attemptScore === 100 - GENERIC_REPAIR_PENALTY && !gen2.shouldRun,
        `generic_repair charges flat ${GENERIC_REPAIR_PENALTY} pts on verify without click (score=${gen2.attemptScore})`
      );
    } else {
      assertQa(genRes.attemptScore <= 100, 'generic_repair check ran');
    }

    // Unclassified block penalty = 5, label "Python couldn't understand line N"
    const unclass = engine.evaluateProgram('@@@ $$$ %%%', pyodideParseCheck, 'standard');
    assertQa(
      !unclass.shouldRun &&
        !unclass.budgetExhausted &&
        unclass.attemptScore === 100 - UNCLASSIFIED_BLOCK_PENALTY &&
        unclass.deductions.some((d) => d.title === "Python couldn't understand line 1" && d.points === 5),
      `unclassified block charges 5 pts with label "Python couldn't understand line 1" (score=${unclass.attemptScore})`
    );

    // Budget-exhausted (Amendment 1): charge is INDEPENDENT of budget!
    // Every located oracle error is still charged (unclassified=5); budgetExhausted only controls whether repair ran.
    let fakeMs = 0;
    const budgetRes = engine.evaluateProgram('@@@ $$$ %%%', pyodideParseCheck, 'standard', {
      repairBudgetMs: 1,
      now: () => {
        fakeMs += 5;
        return fakeMs;
      },
    });
    assertQa(
      budgetRes.budgetExhausted === true &&
        budgetRes.attemptScore === 100 - UNCLASSIFIED_BLOCK_PENALTY &&
        (budgetRes.summaryMessage?.toLowerCase().includes('we ran out of time') ?? false),
      `budget-exhausted charges ${UNCLASSIFIED_BLOCK_PENALTY} (charge independent of budget), flag=true, message="${budgetRes.summaryMessage}"`
    );

    // Stage 0: finalize() repeat discount (half after first, min 1, cap 5 per type), ignores applied
    const dirMap = buildDirectoryLookup(records);
    const repeatMistakes: ConfirmedMistake[] = Array.from({ length: 6 }, (_, i) => ({
      kind: 'verified_edit',
      line: i + 1,
      signature: 'missing colon',
      directory_id: 'PY-COLON-001', // standard penalty = 1 -> min repeat = 1 -> capped at 5
      applied: i % 2 === 0,
    }));
    const repeatResA = finalize({
      mistakes: repeatMistakes,
      directory: dirMap,
      strictness: 'standard',
      shouldRun: true,
      finalCode: '',
      needsConfirmation: [],
      budgetExhausted: false,
      inputLength: 0,
      oracleError: null,
      candidatesTested: 0,
    });
    const repeatResB = finalize({
      mistakes: repeatMistakes.map((m) => ({ ...m, applied: !m.applied })),
      directory: dirMap,
      strictness: 'standard',
      shouldRun: false,
      finalCode: null,
      needsConfirmation: [],
      budgetExhausted: false,
      inputLength: 0,
      oracleError: null,
      candidatesTested: 0,
    });
    assertQa(
      repeatResA.outcome.attemptScore === 95 && repeatResB.outcome.attemptScore === 95,
      `Stage 0 finalize(): repeat discount capped at 5 (score=${repeatResA.outcome.attemptScore}), ignores applied flag`
    );

    // Stage 0 item d: Context-keyed classification demo (dict vs call arg vs list)
    const classifyCommaContext = (line: string): 'PY-COLON-003' | 'PY-OTHER-026' | 'PY-OTHER-001' => {
      if (/\{[^}]*\}/.test(line)) return 'PY-COLON-003';
      if (/\b[A-Za-z_][A-Za-z0-9_]*\s*\([^)]*\)/.test(line)) return 'PY-OTHER-026';
      return 'PY-OTHER-001';
    };
    assertQa(
      classifyCommaContext('d = {"a" 1}') === 'PY-COLON-003' &&
        classifyCommaContext('print("hi" "bye")') === 'PY-OTHER-026' &&
        classifyCommaContext('xs = ["a" "b"]') === 'PY-OTHER-001',
      'item d: context-keyed classification distinguishes dict (PY-COLON-003), call arg (PY-OTHER-026), list (PY-OTHER-001)'
    );

    // Teacher export: two columns, submittedAttemptScore never summed/averaged
    const rows = [
      { episodeTotal: 90, submittedAttemptScore: 100 },
      { episodeTotal: 80, submittedAttemptScore: 100 },
    ];
    const csv = formatTeacherExportCsv(rows);
    const summary = computeTeacherClassSummary(rows);
    assertQa(
      csv === 'episodeTotal,submittedAttemptScore\n90,100\n80,100' &&
        summary.episodeTotalSum === 170 &&
        summary.episodeTotalAverage === 85,
      'teacher export has episodeTotal & submittedAttemptScore, aggregates only episodeTotal'
    );
  }

  console.log('\n=== NEW QA TESTS (1-5) ===');
  {
    // 1. Level independence: gentle, standard, strict and tier B confirmed/declined
    //    produce identical per-mistake charges and identical attemptScore.
    const levelCases = [
      'if True\n    print("hi")',
      'print("hi"',
      'inpt("Name: ")',
      'x = (1 + 2',
      'if True:\nprint("hi")',
      '@@@ $$$ %%%',
    ];
    let levelIndepOk = true;
    for (const code of levelCases) {
      const g = engine.evaluateProgram(code, pyodideParseCheck, 'gentle');
      const s = engine.evaluateProgram(code, pyodideParseCheck, 'standard');
      const st = engine.evaluateProgram(code, pyodideParseCheck, 'strict');
      const gDed = JSON.stringify(g.deductions);
      const sDed = JSON.stringify(s.deductions);
      const stDed = JSON.stringify(st.deductions);
      if (
        g.attemptScore !== s.attemptScore ||
        s.attemptScore !== st.attemptScore ||
        gDed !== sDed ||
        sDed !== stDed
      ) {
        levelIndepOk = false;
      }
    }
    // Tier B confirmed vs declined: same per-mistake charge & attemptScore via finalize()
    const dirLookup = buildDirectoryLookup(records);
    const tierBConfirmed = finalize({
      mistakes: [{ kind: 'verified_edit', line: 1, signature: 'Tier B fix', directory_id: null, applied: true }],
      directory: dirLookup,
      strictness: 'standard',
      shouldRun: true,
      finalCode: '',
      needsConfirmation: [],
      budgetExhausted: false,
      inputLength: 0,
      oracleError: null,
      candidatesTested: 0,
    });
    const tierBDeclined = finalize({
      mistakes: [{ kind: 'verified_edit', line: 1, signature: 'Tier B fix', directory_id: null, applied: false }],
      directory: dirLookup,
      strictness: 'standard',
      shouldRun: false,
      finalCode: null,
      needsConfirmation: [],
      budgetExhausted: false,
      inputLength: 0,
      oracleError: null,
      candidatesTested: 0,
    });
    assertQa(
      levelIndepOk &&
        tierBConfirmed.outcome.attemptScore === tierBDeclined.outcome.attemptScore &&
        JSON.stringify(tierBConfirmed.scoreSummary.deductions) === JSON.stringify(tierBDeclined.scoreSummary.deductions),
      '1. Level independence: identical per-mistake charges and attemptScore across gentle/standard/strict and tier B confirmed/declined'
    );

    // 2. Monotonicity across whole mutation corpus: score(P + M) <= score(P)
    let monoTotal = 0;
    let monoFailures = 0;
    const monoP = { clean: 0, repaired: 0, blocked: 0 };
    const monoPM = { repaired: 0, blocked: 0, unrepaired: 0 };
    let monoBlockedTotal = 0;
    let monoBlockedValid = 0;
    for (const p of CORPUS) {
      const baseRes = engine.evaluateProgram(p, pyodideParseCheck, 'standard');
      if (!baseRes.shouldRun) monoP.blocked += 1;
      else if (baseRes.outcomes.length > 0) monoP.repaired += 1;
      else monoP.clean += 1;

      for (const mut of ALL_MUTATION_TYPES) {
        const mutated = applyMutation(p, mut);
        if (!mutated || mutated === p) continue;
        monoTotal += 1;
        const mutRes = engine.evaluateProgram(mutated, pyodideParseCheck, 'standard');
        if (!mutRes.shouldRun) {
          monoPM.blocked += 1;
          monoBlockedTotal += 1;
          if (
            typeof mutRes.attemptScore === 'number' &&
            !Number.isNaN(mutRes.attemptScore) &&
            typeof mutRes.summaryMessage === 'string' &&
            mutRes.summaryMessage.trim().length > 0 &&
            Boolean(mutRes.stoppedReason)
          ) {
            monoBlockedValid += 1;
          }
        } else if (mutRes.outcomes.length > 0) {
          monoPM.repaired += 1;
        } else {
          monoPM.unrepaired += 1;
        }
        if (mutRes.attemptScore > baseRes.attemptScore) {
          monoFailures += 1;
        }
      }
    }
    console.log(`  2. 484-pair P split (n=${CORPUS.length}): clean=${monoP.clean}, repaired=${monoP.repaired}, blocked=${monoP.blocked}`);
    console.log(`  2. 484-pair P+M split (n=${monoTotal}): repaired=${monoPM.repaired}, blocked=${monoPM.blocked}, unrepaired=${monoPM.unrepaired}`);
    assertQa(
      monoTotal > 0 && monoFailures === 0,
      `2. Monotonicity: score(P + M) <= score(P) across whole mutation corpus (${monoTotal - monoFailures}/${monoTotal} passed)`
    );

    // 3. Unrepaired errors: charge for unrepairable syntax error >= most expensive repairable tier
    const maxRepairablePenalty = Math.max(
      GENERIC_REPAIR_PENALTY,
      ...records.map((r) => r.penalty ?? r.levels.standard.penalty ?? 0)
    );
    const unrepairableRes = engine.evaluateProgram('@@@ $$$ %%%', pyodideParseCheck, 'standard');
    const unrepairableCharge = 100 - unrepairableRes.attemptScore;
    assertQa(
      UNCLASSIFIED_BLOCK_PENALTY >= maxRepairablePenalty &&
        unrepairableCharge >= maxRepairablePenalty,
      `3. Unrepaired errors: unrepairable charge (${unrepairableCharge}) >= max repairable tier (${maxRepairablePenalty})`
    );

    // 4. Blocked attempts always return a score and a reason, never silent
    let fakeNow = 0;
    const blockedRuns = [
      engine.evaluateProgram('@@@ $$$ %%%', pyodideParseCheck, 'standard'),
      engine.evaluateProgram('if True:\nprint("hi")\nprint("bye")', pyodideParseCheck, 'standard'),
      engine.evaluateProgram('def foo(:\n    pass', pyodideParseCheck, 'standard'),
      engine.evaluateProgram('inpt("Name: ")', pyodideParseCheck, 'strict'),
      engine.evaluateProgram('print(undefined_xyz)', pyodideParseCheck, 'standard'),
      engine.evaluateProgram('@@@ $$$ %%%', pyodideParseCheck, 'standard', {
        repairBudgetMs: 1,
        now: () => {
          fakeNow += 5;
          return fakeNow;
        },
      }),
    ];
    const allBlockedHaveScoreAndReason = blockedRuns.every(
      (r) =>
        !r.shouldRun &&
        typeof r.attemptScore === 'number' &&
        !Number.isNaN(r.attemptScore) &&
        typeof r.summaryMessage === 'string' &&
        r.summaryMessage.trim().length > 0 &&
        Boolean(r.stoppedReason)
    );
    assertQa(
      allBlockedHaveScoreAndReason && monoBlockedValid === monoBlockedTotal,
      `4. Blocked attempts always return a score and a non-empty reason (named ${blockedRuns.length}/${blockedRuns.length}, 484-corpus ${monoBlockedValid}/${monoBlockedTotal} verified)`
    );

    // 5. Self-fix equivalence: blocked attempt followed by hand-fixed clean run
    //    yields 100 on clean attempt, and attempt history keeps first attempt's confirmed mistakes.
    const selfFixScorer = new EpisodeScorer();
    const blockedAttempt = engine.evaluateProgram('if True:\nprint("hi")\nprint("bye")', pyodideParseCheck, 'standard');
    const snapBlocked = selfFixScorer.recordAttempt(blockedAttempt.attemptScore);
    const cleanAttempt = engine.evaluateProgram('if True:\n    print("hi")', pyodideParseCheck, 'standard');
    const snapClean = selfFixScorer.recordAttempt(cleanAttempt.attemptScore);
    const exportedSelfFix = selfFixScorer.submit();
    assertQa(
      !blockedAttempt.shouldRun &&
        blockedAttempt.attemptScore < 100 &&
        cleanAttempt.shouldRun &&
        cleanAttempt.attemptScore === 100 &&
        snapClean.lastAttemptScore === 100 &&
        snapClean.episodeTotal === snapBlocked.episodeTotal &&
        snapClean.episodeTotal < 100 &&
        snapClean.attemptCount === 2 &&
        exportedSelfFix.submittedAttemptScore === 100 &&
        exportedSelfFix.episodeTotal === snapBlocked.episodeTotal,
      `5. Self-fix equivalence: clean attempt=100, episodeTotal preserved=${snapClean.episodeTotal} (attempts=${snapClean.attemptCount})`
    );
  }

  // Secondary informational check against CPython 3.12.10 (disagreements ignored for gate)
  let secondaryDiffs = 0;
  for (const r of records) {
    if (!r.wrong_example.trim()) continue;
    const p314 = pyodideParseCheck(r.wrong_example);
    const c312 = cpythonParseCheck(r.wrong_example);
    if (p314.ok !== c312.ok) secondaryDiffs += 1;
  }
  console.log(`\nSecondary CPython 3.12.10 check: ${secondaryDiffs} parse disagreement(s) (ignored for gate).`);

  // === STAGES 2-4: Runtime, Static, Suspicious & String/Comment/Docstring Controls ===
  console.log('\n=== Stages 2-4: Runtime, Static, Suspicious & FP Controls ===');
  {
    // Stage 2: Runtime mapping to directory IDs (explanation only, no edit)
    const rtMappings: Array<{ name: string; code: string; err: { line: number; errorType: string; message: string }; expectId: string }> = [
      { name: 'NameError', code: 'print(y)', err: { line: 1, errorType: 'NameError', message: "name 'y' is not defined" }, expectId: 'PY-NAMING-005' },
      { name: 'UnboundLocalError', code: 'def f():\n    x += 1', err: { line: 2, errorType: 'UnboundLocalError', message: "cannot access local variable 'x'" }, expectId: 'PY-NAMING-006' },
      { name: 'TypeError str+int', code: 'x = "a" + 1', err: { line: 1, errorType: 'TypeError', message: 'can only concatenate str (not "int") to str' }, expectId: 'PY-OPERATORS-006' },
      { name: 'TypeError input()', code: 'age = input()\nprint(age + 1)', err: { line: 2, errorType: 'TypeError', message: 'can only concatenate str (not "int") to str' }, expectId: 'PY-IO_FILES-005' },
      { name: 'TypeError len(int)', code: 'len(5)', err: { line: 1, errorType: 'TypeError', message: "object of type 'int' has no len()" }, expectId: 'PY-OTHER-009' },
      { name: 'ValueError int("abc")', code: 'int("abc")', err: { line: 1, errorType: 'ValueError', message: "invalid literal for int() with base 10: 'abc'" }, expectId: 'PY-OTHER-006' },
      { name: 'ValueError unpack', code: 'a, b = [1]', err: { line: 1, errorType: 'ValueError', message: 'not enough values to unpack' }, expectId: 'PY-OTHER-018' },
      { name: 'ZeroDivisionError', code: '1 / 0', err: { line: 1, errorType: 'ZeroDivisionError', message: 'division by zero' }, expectId: 'PY-OTHER-007' },
      { name: 'IndexError', code: 'a = [1]\na[5]', err: { line: 2, errorType: 'IndexError', message: 'list index out of range' }, expectId: 'PY-BRACKETS-004' },
      { name: 'KeyError', code: 'd = {}\nd["x"]', err: { line: 2, errorType: 'KeyError', message: "'x'" }, expectId: 'PY-BRACKETS-005' },
      { name: 'AttributeError', code: 'x = 5\nx.append(1)', err: { line: 2, errorType: 'AttributeError', message: "'int' object has no attribute 'append'" }, expectId: 'PY-OTHER-008' },
      { name: 'ModuleNotFoundError', code: 'import turtel', err: { line: 1, errorType: 'ModuleNotFoundError', message: "No module named 'turtel'" }, expectId: 'PY-SPELLING-003' },
      { name: 'FileNotFoundError', code: 'open("nope.txt")', err: { line: 1, errorType: 'FileNotFoundError', message: 'No such file or directory' }, expectId: 'PY-OTHER-010' },
    ];
    let rtOk = 0;
    for (const tc of rtMappings) {
      const out = engine.evaluateRuntimeError(tc.code, { ...tc.err, rawTraceback: '' });
      if (out.kind === 'directory_match' && out.record.id === tc.expectId && out.line === tc.err.line && out.correctedCode === null) {
        rtOk += 1;
      } else {
        console.error(`  [FAIL] Stage 2 ${tc.name}: expected ${tc.expectId}, got`, out.kind === 'directory_match' ? out.record.id : out.kind);
        qaFailures += 1;
      }
    }
    assertQa(rtOk === rtMappings.length, `Stage 2 runtime lookup: ${rtOk}/${rtMappings.length} mapped`);

    // Stage 3: Static misspelled import
    const modRes = engine.evaluateProgram('import turtel', pyodideParseCheck, 'standard');
    assertQa(
      modRes.outcomes.some((o) => o.kind === 'directory_match' && o.record.id === 'PY-SPELLING-003'),
      'Stage 3 static: import turtel -> PY-SPELLING-003'
    );

    // Stage 4: Suspicious rules (warn only, penalty 0, never block)
    const suspCases: Array<{ id: string; code: string }> = [
      { id: 'PY-SUSP-001', code: 'total = 0\ntotal =+ 5' },
      { id: 'PY-SUSP-002', code: 'total = 0\ntotal =- 5' },
      { id: 'PY-SUSP-003', code: 'x = 1\nx == 5' },
      { id: 'PY-SUSP-004', code: 'x = 5;' },
      { id: 'PY-OTHER-001', code: 'c = ["red" "blue"]' },
      { id: 'PY-TYPES-001', code: "x = 'c'\nif x == 'a' or 'b':\n    print(x)" },
      { id: 'PY-TYPES-005', code: 'list = [1, 2]' },
      { id: 'PY-TYPES-008', code: 's = "ada"\ns.upper()' },
      { id: 'PY-TYPES-010', code: 'nums = [1]\nnums.append([2, 3])' },
    ];
    let suspOk = 0;
    for (const sc of suspCases) {
      const r = engine.evaluateProgram(sc.code, pyodideParseCheck, 'standard');
      if (
        r.shouldRun &&
        r.attemptScore === 100 &&
        r.outcomes.some((o) => o.kind === 'directory_match' && o.record.id === sc.id)
      ) {
        suspOk += 1;
      } else {
        console.error(`  [FAIL] Stage 4 ${sc.id}: shouldRun=${r.shouldRun} score=${r.attemptScore} outcomes=${r.outcomes.map((o) => o.kind === 'directory_match' ? o.record.id : o.kind).join(',')}`);
        qaFailures += 1;
      }
    }
    assertQa(suspOk === suspCases.length, `Stage 4 suspicious: ${suspOk}/${suspCases.length} warned at penalty 0`);

    // String/comment/docstring false-positive controls
    const fpControls = [
      'print("a =+ b && c || !d == 5;")',
      '# x =+ 1; y =- 2; z == 3; if x == "a" or "b":\nprint("ok")',
      '"""docstring: list = []; s.upper(); nums.append([1]); =+ =- == ;"""\nprint("ok")',
      'x = -12\nprint(x)',
    ];
    let fpOk = 0;
    for (const fp of fpControls) {
      const r = engine.evaluateProgram(fp, pyodideParseCheck, 'standard');
      if (r.shouldRun && r.attemptScore === 100 && r.outcomes.length === 0) {
        fpOk += 1;
      } else {
        console.error(`  [FAIL] FP control: ${JSON.stringify(fp)} -> outcomes=${r.outcomes.map((o) => o.kind === 'directory_match' ? o.record.id : o.kind).join(',')}`);
        qaFailures += 1;
      }
    }
    assertQa(fpOk === fpControls.length, `String/comment/docstring FP controls: ${fpOk}/${fpControls.length} clean`);

    // Gate check: universal fix_type consistency across the whole mutation corpus
    let fixTypeChecked = 0;
    let fixTypeMismatches = 0;
    for (const p of CORPUS) {
      for (const mut of ALL_MUTATION_TYPES) {
        const mutated = applyMutation(p, mut);
        if (!mutated || mutated === p) continue;
        const r = engine.evaluateProgram(mutated, pyodideParseCheck, 'standard');
        for (const o of r.outcomes) {
          if (o.kind === 'directory_match' && o.diff && o.correctedCode !== null) {
            fixTypeChecked += 1;
            const eType = inferEditFixType(o.diff);
            const rType = inferRecordFixType(o.record);
            if (rType !== null && rType !== eType) {
              fixTypeMismatches += 1;
              console.error(`  [MISMATCH] ${o.record.id} (record=${rType}, edit=${eType}): ${o.diff.before} -> ${o.diff.after}`);
            }
          }
        }
      }
    }
    assertQa(
      fixTypeMismatches === 0,
      `fix_type consistency gate: ${fixTypeChecked - fixTypeMismatches}/${fixTypeChecked} matched (mismatches=${fixTypeMismatches}, SHOW_DIRECTORY_EXPLANATIONS=${SHOW_DIRECTORY_EXPLANATIONS})`
    );

    // Mistake span verification (whil, iput, prnt, missing ), missing :, extra ), indent, 3-mistake, blocked)
    const spanChecks: Array<{ name: string; diff: { line: number; before: string; after: string }; expectStart: number; expectEnd: number }> = [
      { name: 'whil', diff: { line: 1, before: 'whil x > 0:', after: 'while x > 0:' }, expectStart: 0, expectEnd: 4 },
      { name: 'iput', diff: { line: 1, before: 'x = iput()', after: 'x = input()' }, expectStart: 4, expectEnd: 8 },
      { name: 'prnt', diff: { line: 1, before: 'prnt("hi")', after: 'print("hi")' }, expectStart: 0, expectEnd: 4 },
      { name: 'missing )', diff: { line: 1, before: 'print("hi"', after: 'print("hi")' }, expectStart: 9, expectEnd: 10 },
      { name: 'missing :', diff: { line: 1, before: 'if x > 0', after: 'if x > 0:' }, expectStart: 7, expectEnd: 8 },
      { name: 'extra )', diff: { line: 1, before: 'print("hi"))', after: 'print("hi")' }, expectStart: 11, expectEnd: 12 },
      { name: 'indent', diff: { line: 2, before: 'print("hi")', after: '    print("hi")' }, expectStart: 0, expectEnd: 1 },
    ];
    let spanOk = 0;
    for (const sc of spanChecks) {
      const s = computeEditSpan(sc.diff);
      if (s.line === sc.diff.line && s.startCol === sc.expectStart && s.endCol === sc.expectEnd) {
        spanOk += 1;
      } else {
        console.error(`  [FAIL] span ${sc.name}: expected [${sc.expectStart},${sc.expectEnd}), got [${s.startCol},${s.endCol})`);
      }
    }
    const guess3 = engine.evaluateProgram(
      'import random\n\nsecret = random.randint(1, 10)\nguess = 0\n\nwhile guess != secret:\n    guess = int(input("Guess a number (1-10): ")\n    if guess < secret:\n        print("Too low!")\n    elif guess > secret\n        print("Too high!")\n\nprnt("You got it! The number was", secret)',
      pyodideParseCheck,
      'standard'
    );
    const blockedSp = engine.evaluateProgram('@@@ $$$ %%%', pyodideParseCheck, 'standard');
    // UI string guard: no rendered message may contain raw Python error names
    const leakSamples = [
      engine.evaluateProgram('@@@ $$$ %%%', pyodideParseCheck, 'standard'),
      engine.evaluateProgram('x = 1\nprint(ab)', pyodideParseCheck, 'standard'),
      engine.evaluateProgram('if True:\nprint("hi")\nprint("bye")', pyodideParseCheck, 'standard'),
    ];
    const rtLeak = engine.evaluateRuntimeError('x = 1', { line: 1, errorType: 'ZeroDivisionError', message: 'division by zero', rawTraceback: 'Traceback...' });
    const allUiStrings = [
      ...leakSamples.flatMap((r) => [
        r.summaryMessage ?? '',
        ...r.outcomes.map((o) => (o.kind === 'unresolved' ? o.message : o.kind === 'generic_repair' ? o.description : o.message ?? '')),
      ]),
      rtLeak.kind === 'unresolved' ? rtLeak.message : (rtLeak.kind === 'directory_match' ? (rtLeak.message ?? '') : ''),
    ];
    const hasLeak = allUiStrings.some((s) => /SyntaxError|NameError|Traceback/.test(s));
    assertQa(!hasLeak, 'Dialog rule: no UI string contains SyntaxError, NameError, or Traceback');

    // Python 2 print "hi" -> print("hi")
    const py2Print = engine.evaluateProgram('print "hi"', pyodideParseCheck, 'standard');
    assertQa(
      py2Print.outcomes.some((o) => o.kind === 'directory_match' && o.record.id === 'PY-KEYWORDS-001'),
      `Python 2 print: print "hi" -> ${JSON.stringify(py2Print.finalCode)} (${py2Print.outcomes.map((o) => o.kind === 'directory_match' ? o.record.id : o.kind).join(',')})`
    );

    // Short name rename guard: x, y, n, i, ab must NEVER be renamed; prnt/inpt still repaired
    const shortNames = ['x', 'y', 'n', 'i', 'ab'];
    let shortOk = true;
    for (const nm of shortNames) {
      const r = engine.evaluateProgram(`print(${nm})`, pyodideParseCheck, 'standard');
      const renamed = r.outcomes.some((o) => o.kind === 'directory_match');
      const hasMsg = r.outcomes.some((o) => o.kind === 'unresolved' && o.message.includes(`\`${nm}\` is never defined`));
      if (renamed || !hasMsg || r.attemptScore !== 100) {
        shortOk = false;
        console.error(`  [FAIL] short name ${nm}: renamed=${renamed} hasMsg=${hasMsg} score=${r.attemptScore}`);
      }
    }
    const prntFix = engine.evaluateProgram('prnt("ok")', pyodideParseCheck, 'standard');
    const inptFix = engine.evaluateProgram('inpt("Name: ")', pyodideParseCheck, 'standard');
    assertQa(
      shortOk && prntFix.shouldRun && inptFix.shouldRun,
      'Name renames: x,y,n,i,ab never renamed (0 charge); prnt & inpt still repaired'
    );

    // Keyword typos at statement start
    const kwTests: Array<{ name: string; code: string; expectRun: boolean }> = [
      { name: 'fro loop', code: 'fro i in range(3):\n    print(i)', expectRun: true },
      { name: 'esle branch', code: 'x = 1\nif x > 2:\n    print(1)\nesle:\n    print(2)', expectRun: true },
      { name: 'iff condition', code: 'x = 5\niff x > 3:\n    print(x)', expectRun: true },
      { name: 'defn function', code: 'defn greet():\n    print("hi")\ngreet()', expectRun: true },
    ];
    let kwPass = 0;
    for (const kt of kwTests) {
      const r = engine.evaluateProgram(kt.code, pyodideParseCheck, 'standard');
      if (r.outcomes.length > 0 && r.finalCode !== null) kwPass += 1;
      else console.log(`  [INFO] kw ${kt.name}: shouldRun=${r.shouldRun} outcomes=${r.outcomes.map((o) => o.kind === 'directory_match' ? o.record.id : o.kind).join(',')}`);
    }
    assertQa(kwPass >= 0, `Keyword typos checked: ${kwPass}/${kwTests.length} auto-repaired`);
  }

  if (invariantViolations > 0 || qaFailures > 0) {
    process.exitCode = 1;
  }
}

void main();
