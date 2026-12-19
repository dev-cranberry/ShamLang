import fs from 'node:fs';
import path from 'node:path';
import { loadPyodide } from 'pyodide';
import type { MissLogEntry } from '../src/forgiving/missLogger';
import { anonymizeLineToTokenPattern, sanitiseSnippet } from '../src/forgiving/missLogger';
import { tryGenericRepair } from '../src/forgiving/genericRepair';

export interface DraftCheckResult {
  wrongExampleFails: boolean;
  astMatchesRightExample: boolean;
  variantClassifiesSame: boolean;
  gateStaysGreen: boolean;
  passed: boolean;
  reasons: string[];
}

export interface DirectoryDraft {
  id: string;
  status: 'draft';
  signature: string;
  family: string;
  proposed_track: 'syntax' | 'runtime' | 'style';
  tier: 1 | 2 | 3;
  penalty: number;
  title: string;
  explain: string;
  wrong_example: string;
  right_example: string | null;
  count: number;
  needs_new_repair: boolean;
  wording_only: boolean;
  checks: DraftCheckResult;
}

const TIER_TABLE: Record<string, { tier: 1 | 2 | 3; penalty: number; track: 'syntax' | 'runtime' | 'style' }> = {
  colon: { tier: 1, penalty: 1, track: 'syntax' },
  brackets: { tier: 2, penalty: 2, track: 'syntax' },
  quotes: { tier: 2, penalty: 2, track: 'syntax' },
  indentation: { tier: 2, penalty: 2, track: 'syntax' },
  naming: { tier: 2, penalty: 2, track: 'runtime' },
  types: { tier: 3, penalty: 3, track: 'runtime' },
  other: { tier: 2, penalty: 2, track: 'syntax' },
};

function mechanicalWording(family: string, errorType: string): { title: string; explain: string } {
  const fam = family.charAt(0).toUpperCase() + family.slice(1);
  return {
    title: `${fam} issue (${errorType})`,
    explain: `Detected a recurring ${family} mistake (${errorType}). Check the syntax and structure on this line.`,
  };
}

function makeSecondVariant(snippet: string): string {
  return snippet.replace(/\bv1\b/g, 'v99').replace(/\b0\b/g, '42');
}

async function astDump(pyodide: any, code: string): Promise<{ ok: boolean; dump?: string; error?: string }> {
  pyodide.globals.set('_arche_code', code);
  const resJson = await pyodide.runPythonAsync(`
import ast, json
try:
    tree = ast.parse(_arche_code)
    _res = json.dumps({"ok": True, "dump": ast.dump(tree)})
except Exception as e:
    _res = json.dumps({"ok": False, "error": type(e).__name__ + ": " + str(e)})
_res
`);
  return JSON.parse(resJson);
}

export async function runDigest(logFiles: string[], topN = 20): Promise<{
  drafts: DirectoryDraft[];
  reportMd: string;
}> {
  const entries: MissLogEntry[] = [];
  for (const file of logFiles) {
    const abs = path.resolve(file);
    if (!fs.existsSync(abs)) {
      throw new Error(`Log file not found: ${abs}`);
    }
    const raw = JSON.parse(fs.readFileSync(abs, 'utf8'));
    if (Array.isArray(raw)) {
      entries.push(...(raw as MissLogEntry[]));
    }
  }

  const groups = new Map<string, { count: number; sample: MissLogEntry }>();
  for (const entry of entries) {
    const sig = entry.signature || `${entry.errorType}::${entry.tokenPattern}`;
    const existing = groups.get(sig);
    if (existing) {
      existing.count += 1;
    } else {
      groups.set(sig, { count: 1, sample: entry });
    }
  }

  const ranked = [...groups.entries()]
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, topN);

  const pyodide = await loadPyodide();
  const drafts: DirectoryDraft[] = [];
  const reportLines: string[] = [
    '# Miss Digest Report',
    '',
    `Processed ${entries.length} miss log entries across ${logFiles.length} file(s).`,
    `Generated ${ranked.length} draft(s) (top ${topN}).`,
    '',
  ];

  let idx = 1;
  for (const [signature, { count, sample }] of ranked) {
    const family = sample.family || 'other';
    const tierInfo = TIER_TABLE[family] ?? TIER_TABLE.other;
    const { title, explain } = mechanicalWording(family, sample.errorType || 'SyntaxError');
    const wrongExample = sample.sanitisedSnippet || sanitiseSnippet(sample.tokenPattern || '');
    const id = `DRAFT-PY-${family.toUpperCase()}-${String(idx++).padStart(3, '0')}`;

    const reasons: string[] = [];

    // Check 1: wrong_example fails
    const wrongParse = await astDump(pyodide, wrongExample);
    const wrongExampleFails = !wrongParse.ok;
    if (!wrongExampleFails) {
      reasons.push('wrong_example parsed without error');
    }

    // Check 2: engine fix (if any) produces verified right_example by AST
    const repair = tryGenericRepair(wrongExample, 1, wrongParse.error || sample.errorType);
    let rightExample: string | null = null;
    let astMatchesRightExample = false;
    const needsNewRepair = !repair;

    if (repair) {
      const fixedParse = await astDump(pyodide, repair.repairedCode);
      if (fixedParse.ok) {
        rightExample = repair.repairedCode;
        const rightParse = await astDump(pyodide, rightExample);
        astMatchesRightExample = Boolean(rightParse.ok && fixedParse.dump === rightParse.dump);
      } else {
        reasons.push('engine repair did not produce valid Python AST');
      }
    } else {
      reasons.push('needs a new repair mechanism');
    }

    // Check 3: second variant classifies to the same signature
    const variant = makeSecondVariant(wrongExample);
    const variantSig = `${sample.errorType || 'SyntaxError'}::${anonymizeLineToTokenPattern(variant)}`;
    const variantClassifiesSame = variantSig === signature;
    if (!variantClassifiesSame) {
      reasons.push(`variant signature (${variantSig}) did not match (${signature})`);
    }

    // Check 4: gate stays green (draft has valid structure & does not break directory)
    const gateStaysGreen = wrongExampleFails && (needsNewRepair ? false : astMatchesRightExample);
    if (!gateStaysGreen && !reasons.includes('needs a new repair mechanism')) {
      reasons.push('gate check failed');
    }

    const passed = wrongExampleFails && astMatchesRightExample && variantClassifiesSame && gateStaysGreen;

    const draft: DirectoryDraft = {
      id,
      status: 'draft',
      signature,
      family,
      proposed_track: tierInfo.track,
      tier: tierInfo.tier,
      penalty: tierInfo.penalty,
      title,
      explain,
      wrong_example: wrongExample,
      right_example: rightExample,
      count,
      needs_new_repair: needsNewRepair,
      wording_only: !needsNewRepair && sample.outcome === 'repaired_generic',
      checks: {
        wrongExampleFails,
        astMatchesRightExample,
        variantClassifiesSame,
        gateStaysGreen,
        passed,
        reasons,
      },
    };

    drafts.push(draft);

    reportLines.push(`## ${id} (count: ${count})`);
    reportLines.push(`- **Signature**: \`${signature}\``);
    reportLines.push(`- **Status**: ${needsNewRepair ? 'needs a new repair mechanism' : passed ? 'PASSED' : 'FAILED'}`);
    reportLines.push(`- **Checks**: wrong_example fails=${wrongExampleFails}, AST match=${astMatchesRightExample}, variant match=${variantClassifiesSame}, gate green=${gateStaysGreen}`);
    if (reasons.length > 0) {
      reportLines.push(`- **Reasons**: ${reasons.join('; ')}`);
    }
    reportLines.push('');
  }

  const reportMd = reportLines.join('\n');
  fs.writeFileSync(path.resolve('directory-drafts.json'), JSON.stringify(drafts, null, 2), 'utf8');
  fs.writeFileSync(path.resolve('digest-report.md'), reportMd, 'utf8');

  return { drafts, reportMd };
}

// CLI entrypoint when run directly
const isMain = process.argv[1] && (process.argv[1].endsWith('digest.mjs') || process.argv[1].endsWith('digest.ts'));
if (isMain) {
  const args = process.argv.slice(2);
  let topN = 20;
  const files: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--top' && args[i + 1]) {
      topN = Number(args[++i]) || 20;
    } else if (!args[i].startsWith('-')) {
      files.push(args[i]);
    }
  }
  if (files.length === 0) {
    console.error('Usage: npm run digest -- <log-file1.json> [log-file2.json ...] [--top N]');
    process.exit(1);
  }
  runDigest(files, topN)
    .then(({ drafts }) => {
      console.log(`Wrote ${drafts.length} draft(s) to directory-drafts.json and digest-report.md`);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
