import assert from 'node:assert/strict';
import { clearMissLog, exportMissLogJson, getMissLog, logMiss } from '../src/forgiving/missLogger';

clearMissLog();

const studentCodeWithPii = [
  '# Contact alice_smith at alice@example.com or 555-123-4567',
  'alice_smith = "alice@example.com"',
  'if alice_smith == "555-123-4567"',
  '    print("Call alice_smith at 555-123-4567") # alice@example.com',
].join('\n');

const entry = logMiss({
  errorType: 'SyntaxError',
  lineText: studentCodeWithPii,
  reachedStage: 'final_message',
});

const exported = exportMissLogJson();
const entries = getMissLog();

assert.equal(entries.length, 1, 'Expected 1 miss log entry');
assert.ok(entry.signature.startsWith('SyntaxError::'), 'Expected signature with errorType');
assert.ok(entry.family.length > 0, 'Expected non-empty family');
assert.equal(entry.outcome, 'blocked', 'Expected blocked outcome');
assert.ok(entry.timestamp.length > 0, 'Expected timestamp');
assert.ok(entry.sanitisedSnippet.includes('v1'), 'Expected identifier renamed to v1');
assert.ok(entry.sanitisedSnippet.includes('"<STR>"'), 'Expected string literal replaced');
assert.ok(entry.sanitisedSnippet.includes('# <COMMENT>'), 'Expected comment replaced');

for (const pii of ['alice_smith', 'alice@example.com', '555-123-4567', 'Call']) {
  assert.ok(!exported.includes(pii), `PII leaked into miss log: ${pii}`);
}

console.log('test-miss-digest: PASS (0 PII leaks, all fields verified)');
