import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import type { DirectoryDraft } from './digest';

const DIRECTORY_PATH = path.resolve('src/forgiving/error-directory.json');
const BACKUP_PATH = path.resolve('src/forgiving/error-directory.json.bak');
const DRAFTS_PATH = path.resolve('directory-drafts.json');
const CHANGELOG_PATH = path.resolve('DIRECTORY_CHANGELOG.md');

function promptConfirm(question: string): Promise<boolean> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim().toLowerCase() === 'y' || answer.trim().toLowerCase() === 'yes');
    });
  });
}

function draftToDirectoryRecord(draft: DirectoryDraft, indexOffset: number) {
  const id = `PY-${draft.family.toUpperCase()}-D${String(indexOffset).padStart(3, '0')}`;
  return {
    id,
    status: 'tested',
    category: draft.family,
    title: draft.title,
    detect_type: 'syntax_error_message',
    detect_match: draft.signature.split('::')[0] || 'SyntaxError',
    interpretation: draft.explain,
    penalty: draft.penalty,
    levels: {
      gentle: { decision: 'accept' },
      standard: { decision: 'warn' },
      strict: { decision: 'refuse' },
    },
    explain: draft.explain,
    wrong_example: draft.wrong_example,
    right_example: draft.right_example ?? draft.wrong_example,
    source: 'miss-digest',
  };
}

export async function runPromote(draftIds: string[], autoConfirm = false): Promise<void> {
  const autoPromoteWordingOnly = process.env.AUTO_PROMOTE_WORDING_ONLY === 'true';

  if (!fs.existsSync(DRAFTS_PATH)) {
    throw new Error(`Drafts file not found: ${DRAFTS_PATH}`);
  }
  const drafts = JSON.parse(fs.readFileSync(DRAFTS_PATH, 'utf8')) as DirectoryDraft[];

  let selected: DirectoryDraft[] = [];
  if (autoPromoteWordingOnly && draftIds.length === 0) {
    selected = drafts.filter((d) => d.wording_only && d.checks.passed && !d.needs_new_repair);
  } else {
    for (const id of draftIds) {
      const found = drafts.find((d) => d.id === id);
      if (!found) {
        throw new Error(`Draft not found: ${id}`);
      }
      if (!found.checks.passed || found.needs_new_repair) {
        throw new Error(`Refusing to promote ${id}: failed check(s) (${found.checks.reasons.join('; ')})`);
      }
      selected.push(found);
    }
  }

  if (selected.length === 0) {
    console.log('No eligible drafts to promote.');
    return;
  }

  const directory = JSON.parse(fs.readFileSync(DIRECTORY_PATH, 'utf8')) as any[];
  const newRecords = selected.map((d, i) => draftToDirectoryRecord(d, directory.length + i + 1));

  const changelogLines = [
    `## ${new Date().toISOString()}`,
    ...newRecords.map((r, i) => `- **${r.id}** (from \`${selected[i].id}\`, count=${selected[i].count}): ${r.title}`),
    '',
  ];
  const changelogEntry = changelogLines.join('\n');

  console.log('--- Proposed diff to error-directory.json ---');
  for (const rec of newRecords) {
    console.log(`+ ${JSON.stringify(rec, null, 2)}`);
  }
  console.log('--- Proposed DIRECTORY_CHANGELOG.md entry ---');
  console.log(changelogEntry);

  const shouldApply =
    autoConfirm ||
    (autoPromoteWordingOnly && selected.every((d) => d.wording_only)) ||
    (await promptConfirm('Apply these changes? (y/N): '));

  if (!shouldApply) {
    console.log('Promotion cancelled.');
    return;
  }

  fs.copyFileSync(DIRECTORY_PATH, BACKUP_PATH);
  const updated = [...directory, ...newRecords];
  fs.writeFileSync(DIRECTORY_PATH, JSON.stringify(updated, null, 2), 'utf8');

  const prevChangelog = fs.existsSync(CHANGELOG_PATH) ? fs.readFileSync(CHANGELOG_PATH, 'utf8') : '# Directory Changelog\n\n';
  fs.writeFileSync(CHANGELOG_PATH, `${prevChangelog}${changelogEntry}`, 'utf8');

  console.log(`Promoted ${newRecords.length} draft(s). Backup saved to ${BACKUP_PATH}.`);
}

const isMain = process.argv[1] && (process.argv[1].endsWith('promote.mjs') || process.argv[1].endsWith('promote.ts'));
if (isMain) {
  const args = process.argv.slice(2);
  const autoConfirm = args.includes('--yes');
  const ids = args.filter((a) => !a.startsWith('-'));
  runPromote(ids, autoConfirm).catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
