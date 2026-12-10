#!/usr/bin/env node
/**
 * Converts the Forgiving Python IDE Error Directory (.xlsx) into a normalized JSON file
 * for runtime loading by the IDE. Never loaded from .xlsx at runtime.
 *
 * Usage:
 *   node scripts/convert-error-directory.mjs [inputXlsxPath] [outputJsonPath]
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_INPUT = path.resolve(
  __dirname,
  '../../../Error Directory [Python]/forgiving_python_ide_errors_v9.xlsx'
);
const DEFAULT_OUTPUT = path.resolve(__dirname, '../src/forgiving/error-directory.json');

const STRICTNESS_LEVELS = ['gentle', 'standard', 'strict'];

// ---------------------------------------------------------------------------
// Minimal zero-dependency ZIP reader (for .xlsx OpenXML packages)
// ---------------------------------------------------------------------------

function readZipEntries(buffer) {
  // Locate End of Central Directory (EOCD) signature: 0x06054b50
  let eocdOffset = -1;
  const minOffset = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= minOffset; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Invalid .xlsx file: End of Central Directory not found.');
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const centralDirOffset = buffer.readUInt32LE(eocdOffset + 16);

  const entries = new Map();
  let offset = centralDirOffset;

  for (let i = 0; i < totalEntries; i++) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error('Invalid .xlsx file: Corrupt Central Directory header.');
    }

    const compressionMethod = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const fileNameLen = buffer.readUInt16LE(offset + 28);
    const extraLen = buffer.readUInt16LE(offset + 30);
    const commentLen = buffer.readUInt16LE(offset + 32);
    const localHeaderOffset = buffer.readUInt32LE(offset + 42);

    const fileName = buffer.toString('utf8', offset + 46, offset + 46 + fileNameLen);
    offset += 46 + fileNameLen + extraLen + commentLen;

    entries.set(fileName, () => {
      if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
        throw new Error(`Invalid local file header for ${fileName}`);
      }
      const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
      const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const compressed = buffer.subarray(dataStart, dataStart + compressedSize);

      if (compressionMethod === 0) {
        return compressed.toString('utf8');
      }
      if (compressionMethod === 8) {
        return zlib.inflateRawSync(compressed).toString('utf8');
      }
      throw new Error(`Unsupported ZIP compression method ${compressionMethod} for ${fileName}`);
    });
  }

  return entries;
}

// ---------------------------------------------------------------------------
// Minimal OpenXML worksheet parser
// ---------------------------------------------------------------------------

function decodeXmlEntities(text) {
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/_x000D_/g, '\r')
    .replace(/\r\n/g, '\n');
}

function extractTextElements(xmlFragment) {
  const parts = [];
  const tRegex = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
  let match;
  while ((match = tRegex.exec(xmlFragment)) !== null) {
    parts.push(decodeXmlEntities(match[1]));
  }
  return parts.join('');
}

function parseSharedStrings(xml) {
  if (!xml) return [];
  const strings = [];
  const siRegex = /<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g;
  let match;
  while ((match = siRegex.exec(xml)) !== null) {
    strings.push(extractTextElements(match[1]));
  }
  return strings;
}

function colLettersToIndex(letters) {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function resolveTargetSheetPath(entries, sheetName = 'Errors') {
  const workbookXml = entries.get('xl/workbook.xml')?.();
  const relsXml = entries.get('xl/_rels/workbook.xml.rels')?.();
  if (!workbookXml || !relsXml) {
    return 'xl/worksheets/sheet1.xml';
  }

  const sheetRegex = /<sheet\b([^>]*)\/?>/g;
  let targetRid = null;
  let firstRid = null;
  let match;
  while ((match = sheetRegex.exec(workbookXml)) !== null) {
    const attrs = match[1];
    const nameMatch = /\bname="([^"]*)"/.exec(attrs);
    const ridMatch = /\br:id="([^"]*)"/.exec(attrs);
    if (!ridMatch) continue;
    if (!firstRid) firstRid = ridMatch[1];
    if (nameMatch && nameMatch[1] === sheetName) {
      targetRid = ridMatch[1];
      break;
    }
  }

  const rid = targetRid ?? firstRid;
  if (!rid) return 'xl/worksheets/sheet1.xml';

  const relRegex = /<Relationship\b([^>]*)\/?>/g;
  while ((match = relRegex.exec(relsXml)) !== null) {
    const attrs = match[1];
    const idMatch = /\bId="([^"]*)"/.exec(attrs);
    const targetMatch = /\bTarget="([^"]*)"/.exec(attrs);
    if (idMatch && idMatch[1] === rid && targetMatch) {
      const target = targetMatch[1].replace(/^\/+/, '');
      return target.startsWith('xl/') ? target : `xl/${target}`;
    }
  }

  return 'xl/worksheets/sheet1.xml';
}

function parseWorksheetRows(sheetXml, sharedStrings) {
  const rows = [];
  const rowRegex = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let rowMatch;

  while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
    const rowContent = rowMatch[1];
    const cells = [];
    const cellRegex = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cellMatch;

    while ((cellMatch = cellRegex.exec(rowContent)) !== null) {
      const attrs = cellMatch[1];
      const inner = cellMatch[2] ?? '';
      const refMatch = /\br="([A-Z]+)\d+"/.exec(attrs);
      if (!refMatch) continue;

      const colIndex = colLettersToIndex(refMatch[1]);
      const typeMatch = /\bt="([^"]*)"/.exec(attrs);
      const cellType = typeMatch ? typeMatch[1] : 'n';

      let value = '';
      if (cellType === 'inlineStr') {
        value = extractTextElements(inner);
      } else if (cellType === 's') {
        const vMatch = /<v>([\s\S]*?)<\/v>/.exec(inner);
        const idx = vMatch ? parseInt(vMatch[1], 10) : -1;
        value = sharedStrings[idx] ?? '';
      } else if (cellType === 'str' || cellType === 'e') {
        const vMatch = /<v>([\s\S]*?)<\/v>/.exec(inner);
        value = vMatch ? decodeXmlEntities(vMatch[1]) : '';
      } else if (cellType === 'b') {
        const vMatch = /<v>([\s\S]*?)<\/v>/.exec(inner);
        value = vMatch?.[1] === '1';
      } else {
        const vMatch = /<v>([\s\S]*?)<\/v>/.exec(inner);
        if (vMatch) {
          const num = Number(vMatch[1]);
          value = Number.isNaN(num) ? decodeXmlEntities(vMatch[1]) : num;
        }
      }

      cells[colIndex] = value;
    }

    rows.push(cells);
  }

  return rows;
}

// ---------------------------------------------------------------------------
// Conversion to normalized directory JSON
// ---------------------------------------------------------------------------

function normalizeRow(headers, rowCells) {
  const raw = {};
  for (let i = 0; i < headers.length; i++) {
    const header = String(headers[i] ?? '').trim();
    if (!header) continue;
    raw[header] = rowCells[i] ?? '';
  }

  // Skip completely empty rows
  const hasAnyValue = Object.values(raw).some((v) => String(v).trim() !== '');
  if (!hasAnyValue) return null;

  const levels = {};
  for (const level of STRICTNESS_LEVELS) {
    const decisionKey = `${level}_decision`;
    const penaltyKey = `${level}_penalty`;
    const rawDecision = raw[decisionKey];
    const rawPenalty = raw[penaltyKey];
    const parsedPenalty =
      rawPenalty === '' || rawPenalty === null || rawPenalty === undefined
        ? NaN
        : Number(rawPenalty);

    levels[level] = {
      decision: typeof rawDecision === 'string' ? rawDecision.trim() : String(rawDecision ?? ''),
      penalty: parsedPenalty,
    };
  }

  const record = {
    id: String(raw.id ?? '').trim(),
    status: String(raw.status ?? '').trim(),
    category: String(raw.category ?? '').trim(),
    title: String(raw.title ?? '').trim(),
    detect_type: String(raw.detect_type ?? '').trim(),
    detect_match: String(raw.detect_match ?? ''),
    interpretation: String(raw.interpretation ?? '').trim(),
    levels,
    explain: String(raw.explain ?? '').trim(),
    wrong_example: String(raw.wrong_example ?? ''),
    right_example: String(raw.right_example ?? ''),
    source: String(raw.source ?? '').trim(),
  };

  return record;
}

function main() {
  const inputPath = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_INPUT;
  const outputPath = process.argv[3] ? path.resolve(process.argv[3]) : DEFAULT_OUTPUT;

  if (!fs.existsSync(inputPath)) {
    console.error(`Error: Input .xlsx file not found at: ${inputPath}`);
    process.exit(1);
  }

  const xlsxBuffer = fs.readFileSync(inputPath);
  const entries = readZipEntries(xlsxBuffer);
  const sharedStringsXml = entries.get('xl/sharedStrings.xml')?.() ?? null;
  const sharedStrings = parseSharedStrings(sharedStringsXml);

  const sheetPath = resolveTargetSheetPath(entries, 'Errors');
  const sheetXml = entries.get(sheetPath)?.();
  if (!sheetXml) {
    console.error(`Error: Could not read worksheet at ${sheetPath}`);
    process.exit(1);
  }

  const rows = parseWorksheetRows(sheetXml, sharedStrings);
  if (rows.length < 2) {
    console.error('Error: Worksheet has no data rows.');
    process.exit(1);
  }

  const headers = rows[0];
  const records = [];
  for (let i = 1; i < rows.length; i++) {
    const normalized = normalizeRow(headers, rows[i]);
    if (normalized) {
      records.push(normalized);
    }
  }

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(records, null, 2) + '\n', 'utf8');

  const statusCounts = records.reduce((acc, r) => {
    acc[r.status] = (acc[r.status] ?? 0) + 1;
    return acc;
  }, {});

  console.log(`Converted ${records.length} records from "${path.basename(inputPath)}" -> "${outputPath}"`);
  console.log('Status breakdown:', statusCounts);
}

main();
