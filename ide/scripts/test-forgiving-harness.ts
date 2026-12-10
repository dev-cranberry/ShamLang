import { parser as pythonParser } from '@lezer/python';
import {
  ForgivingEngine,
  loadErrorDirectory,
  type ErrorDirectoryRecord,
  type ParseCheckResult,
  type PythonParseError,
} from '../src/forgiving/index.ts';

function lineNumberAtOffset(code: string, offset: number): number {
  let line = 1;
  const limit = Math.min(offset, code.length);
  for (let i = 0; i < limit; i++) {
    if (code[i] === '\n') line += 1;
  }
  return line;
}

function lezerParseCheck(code: string): ParseCheckResult {
  const tree = pythonParser.parse(code);
  let errorPos: number | null = null;

  tree.iterate({
    enter(node) {
      if (node.type.isError && errorPos === null) {
        errorPos = node.from;
        return false;
      }
      return undefined;
    },
  });

  if (errorPos !== null) {
    const line = lineNumberAtOffset(code, errorPos);
    return {
      ok: false,
      error: {
        line,
        errorType: 'SyntaxError',
        message: 'invalid syntax',
        rawTraceback: `File "<user>", line ${line}\nSyntaxError: invalid syntax`,
      },
    };
  }

  return { ok: true };
}

function buildErrorForWrongExample(record: ErrorDirectoryRecord): PythonParseError {
  const parsed = lezerParseCheck(record.wrong_example);
  if (!parsed.ok) {
    if (record.detect_type === 'syntax_error_message') {
      // Provide a representative message matching the record's syntax_error_message pattern
      // when testing in Node without Pyodide's CPython error strings.
      const sampleMsg = record.detect_match.split('|')[0].replace(/\\/g, '');
      return {
        ...parsed.error,
        message: sampleMsg,
        rawTraceback: `${parsed.error.rawTraceback}\n${sampleMsg}`,
      };
    }
    return parsed.error;
  }

  // Some directory rules (e.g. NameError / TypeError / style) are syntactically valid Python.
  return {
    line: 1,
    errorType: 'RuntimeError',
    message:
      record.detect_type === 'syntax_error_message'
        ? record.detect_match.split('|')[0].replace(/\\/g, '')
        : 'runtime or semantic check',
    rawTraceback: '',
  };
}

function main(): void {
  const loadResult = loadErrorDirectory();
  const records = loadResult.records;
  const engine = new ForgivingEngine(records);

  const failedWrong: Array<{ id: string; got: string }> = [];
  const failedRight: Array<{ id: string; reason: string }> = [];
  let passedCount = 0;

  for (const record of records) {
    let recordOk = true;

    // 1. Test wrong_example -> must be detected as its own record.id
    if (!record.wrong_example.trim()) {
      failedWrong.push({ id: record.id, got: 'missing wrong_example' });
      recordOk = false;
    } else {
      const error = buildErrorForWrongExample(record);
      const outcome = engine.evaluateFailure({
        code: record.wrong_example,
        error,
        parseCheck: lezerParseCheck,
        strictness: 'standard',
      });

      if (outcome.kind !== 'directory_match' || outcome.record.id !== record.id) {
        const got =
          outcome.kind === 'directory_match'
            ? `matched ${outcome.record.id}`
            : outcome.kind;
        failedWrong.push({ id: record.id, got });
        recordOk = false;
      }
    }

    // 2. Test right_example -> must parse cleanly with no deviation
    if (!record.right_example.trim()) {
      failedRight.push({ id: record.id, reason: 'missing right_example' });
      recordOk = false;
    } else {
      const rightCheck = lezerParseCheck(record.right_example);
      if (!rightCheck.ok) {
        failedRight.push({
          id: record.id,
          reason: `right_example failed to parse at line ${rightCheck.error.line}`,
        });
        recordOk = false;
      } else if (record.detect_type === 'regex') {
        try {
          const re = new RegExp(record.detect_match, 'm');
          if (re.test(record.right_example)) {
            failedRight.push({
              id: record.id,
              reason: 'right_example falsely matched regex rule',
            });
            recordOk = false;
          }
        } catch {
          // Ignore invalid regex here (already validated at load time)
        }
      }
    }

    if (recordOk) {
      passedCount += 1;
    }
  }

  console.log('\n=== Forgiving Engine Test Harness Report ===');
  console.log(`Total tested records: ${records.length}`);
  console.log(`Passed: ${passedCount}`);
  console.log(`Failed: ${records.length - passedCount}`);

  if (failedWrong.length > 0) {
    console.log(`\nwrong_example failures (${failedWrong.length}):`);
    for (const f of failedWrong) {
      console.log(`  - ${f.id}: ${f.got}`);
    }
  }

  if (failedRight.length > 0) {
    console.log(`\nright_example failures (${failedRight.length}):`);
    for (const f of failedRight) {
      console.log(`  - ${f.id}: ${f.reason}`);
    }
  }

  const failingIds = Array.from(
    new Set([...failedWrong.map((f) => f.id), ...failedRight.map((f) => f.id)])
  );
  console.log(`\nFailing IDs (${failingIds.length}): ${failingIds.join(', ') || 'None'}`);

  runMultiMistakeCases(engine);
}

function runMultiMistakeCases(engine: ForgivingEngine): void {
  const cases: Array<{
    name: string;
    code: string;
    strictness: 'gentle' | 'standard' | 'strict';
    expectedLines: number[];
    expectShouldRun: boolean;
  }> = [
    {
      name: 'Age check (3 mistakes: line 1 ), line 3 :, line 6 indent)',
      code: [
        'age = int(input("Enter your age: ")',
        '',
        'if age >= 18',
        '    print("You are an adult.")',
        'else:',
        'print("You are a minor.")',
      ].join('\n'),
      strictness: 'gentle',
      expectedLines: [1, 3, 6],
      expectShouldRun: true,
    },
    {
      name: 'Turtle square (2 mistakes: line 3 :, line 4 ))',
      code: [
        'import turtle',
        't = turtle.Turtle()',
        'for i in range(4)',
        '    t.forward(100',
        '    t.right(90)',
      ].join('\n'),
      strictness: 'gentle',
      expectedLines: [3, 4],
      expectShouldRun: true,
    },
    {
      name: 'Correct program with blank lines (control)',
      code: [
        '',
        'x = 10',
        '',
        'if x > 5:',
        '',
        '    print("ok")',
        '',
      ].join('\n'),
      strictness: 'standard',
      expectedLines: [],
      expectShouldRun: true,
    },
    {
      name: 'Control: strings & comments with !, &&, ||, :, brackets, quotes, keywords',
      code: [
        '# if else for while: ! && || ( ) [ ] { } " \'',
        'msg = "Too low! && || : ( [ { if else } ] )"',
        'fmsg = f"Hello {msg}! : && ||"',
        'triple = """if x = 5: ! && ||"""',
        'print(msg, fmsg, triple)',
      ].join('\n'),
      strictness: 'standard',
      expectedLines: [],
      expectShouldRun: true,
    },
    {
      name: 'Regression: missing indent on line 4 (not ! in string on line 9)',
      code: [
        'import random',
        '',
        'if age >= 18:',
        'guess = 0',
        '',
        'while guess != secret:',
        '    guess = int(input("Guess a number (1-10): "))',
        '    if guess < secret:',
        '        print("Too low!")',
        '    elif guess > secret:',
        '        print("Too high!")',
        '',
        'print("You got it! The number was", secret)',
      ].join('\n'),
      strictness: 'standard',
      expectedLines: [4],
      expectShouldRun: false,
    },
  ];

  console.log('\n=== Multi-Mistake & Line-Number Control Cases ===');
  for (const c of cases) {
    const res = engine.evaluateProgram(c.code, lezerParseCheck, c.strictness);
    const actualLines = res.outcomes.map((o) => o.line).sort((a, b) => (a ?? 0) - (b ?? 0));
    const linesMatch =
      actualLines.length === c.expectedLines.length &&
      actualLines.every((l, idx) => l === c.expectedLines[idx]);
    const runMatch = res.shouldRun === c.expectShouldRun;
    const status = linesMatch && runMatch ? 'PASS' : 'FAIL';
    console.log(
      `  [${status}] ${c.name} -> lines=[${actualLines.join(', ')}] (expected [${c.expectedLines.join(', ')}]), shouldRun=${res.shouldRun}`
    );
  }
}

main();
