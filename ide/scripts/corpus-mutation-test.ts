import {
  ForgivingEngine,
  computeRunScore,
  loadErrorDirectory,
} from '../src/forgiving/index.ts';
import { cpythonParseCheck, cpythonRunDeterministic } from './cpythonOracle.ts';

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

function main(): void {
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

  const failures: Array<{
    type: string;
    count: number;
    original: string;
    mutated: string;
    reason: string;
  }> = [];

  for (let idx = 0; idx < CORPUS.length; idx++) {
    const orig = CORPUS[idx];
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

      const res = engine.evaluateProgram(current, cpythonParseCheck, 'gentle');
      const score = computeRunScore(res.outcomes).score;

      for (const o of res.outcomes) {
        if (o.kind === 'directory_match') {
          dirHits.set(o.record.id, (dirHits.get(o.record.id) ?? 0) + 1);
        }
      }

      const hasAppliedEdit = res.outcomes.some(
        (o) =>
          (o.kind === 'directory_match' && o.shouldRun && o.correctedCode !== null) ||
          (o.kind === 'directory_match' && o.record.id.startsWith('PY-SUSP-'))
      );
      if (!hasAppliedEdit && score !== 100) {
        invariantViolations += 1;
      }

      if (res.shouldRun && res.finalCode && mutCount === 1 && !orig.includes('input(')) {
        const origOut = cpythonRunDeterministic(orig);
        const repOut = cpythonRunDeterministic(res.finalCode);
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
  console.log(`Invariant violations (no edit -> deduction != 0): ${invariantViolations}`);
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
    const score = computeRunScore([out]).score;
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
    const res = engine.evaluateProgram(rb.code, cpythonParseCheck, 'standard');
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
  ];
  for (const reg of regressions) {
    const res = engine.evaluateProgram(reg.code, cpythonParseCheck, 'standard');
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
}

main();
