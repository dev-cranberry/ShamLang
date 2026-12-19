import {
  ForgivingEngine,
  loadErrorDirectory,
  type ErrorDirectoryRecord,
} from '../src/forgiving/index.ts';
import {
  initPyodideOracle,
  pyodideParseCheck,
  pyodideRunDeterministic,
} from './pyodideOracle.ts';

async function main(): Promise<void> {
  const pyVer = await initPyodideOracle();
  console.log(`Primary oracle: Pyodide ${pyVer}`);
  const { records } = loadErrorDirectory();
  const engine = new ForgivingEngine(records);

  const tableRows: Array<{
    id: string;
    expected: string;
    got: string;
    status: 'PASS' | 'FAIL' | 'UNREACHABLE';
  }> = [];

  for (const record of records) {
    if (!record.wrong_example.trim() || !record.right_example.trim()) {
      tableRows.push({
        id: record.id,
        expected: record.id,
        got: 'missing example',
        status: 'UNREACHABLE',
      });
      continue;
    }

    const res = engine.evaluateProgram(record.wrong_example, pyodideParseCheck, 'standard');
    const rightRes = engine.evaluateProgram(record.right_example, pyodideParseCheck, 'standard');

    const matchedIds = res.outcomes
      .filter((o) => o.kind === 'directory_match')
      .map((o) => o.record.id);

    // Execute through real run path (mocked input(), Pyodide 3.14.2) when code parses
    if (res.shouldRun && res.finalCode && !matchedIds.includes(record.id)) {
      const execRes = pyodideRunDeterministic(res.finalCode);
      if (!execRes.ok && execRes.error) {
        const rtOut = engine.evaluateRuntimeError(res.finalCode, execRes.error);
        if (rtOut.kind === 'directory_match') {
          matchedIds.push(rtOut.record.id);
        }
      }
    }

    const got =
      matchedIds.length > 0
        ? matchedIds.join(', ')
        : res.outcomes[0]?.kind ?? 'none (parsed)';

    const rightHasDeviation = rightRes.outcomes.length > 0;
    if (matchedIds.includes(record.id) && !rightHasDeviation) {
      tableRows.push({ id: record.id, expected: record.id, got, status: 'PASS' });
    } else if (res.outcomes.length === 0 && matchedIds.length === 0) {
      tableRows.push({ id: record.id, expected: record.id, got, status: 'UNREACHABLE' });
    } else {
      tableRows.push({
        id: record.id,
        expected: record.id,
        got: rightHasDeviation ? `${got} (right_example also flagged)` : got,
        status: 'FAIL',
      });
    }
  }

  const passCount = tableRows.filter((r) => r.status === 'PASS').length;
  const failCount = tableRows.filter((r) => r.status === 'FAIL').length;
  const unreachableCount = tableRows.filter((r) => r.status === 'UNREACHABLE').length;

  console.log('\n=== Directory Coverage Table (Pyodide 3.14.2 ast.parse) ===');
  console.log(`Total: ${tableRows.length} | PASS: ${passCount} | FAIL: ${failCount} | UNREACHABLE: ${unreachableCount}`);
  console.log('id | expected | got | status');
  for (const row of tableRows) {
    console.log(`${row.id} | ${row.expected} | ${row.got} | ${row.status}`);
  }

  // Competing records: same detect_type + detect_match
  const bySignature = new Map<string, ErrorDirectoryRecord[]>();
  for (const r of records) {
    const key = `${r.detect_type}::${r.detect_match}`;
    const list = bySignature.get(key) ?? [];
    list.push(r);
    bySignature.set(key, list);
  }
  console.log('\n=== Competing Directory Records (identical detect_type + detect_match) ===');
  let competingPairs = 0;
  for (const [sig, list] of bySignature.entries()) {
    if (list.length > 1) {
      competingPairs += 1;
      console.log(`  - ${list.map((r) => r.id).join(' vs ')} (${sig})`);
    }
  }
  if (competingPairs === 0) {
    console.log('  None');
  }
}

void main();
