import { SubjectColorPalette } from './models.js';

function bytesToLatin1(bytes) {
  let out = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    out += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return out;
}

function extractPdfTextOperators(streamText, outChunks) {
  const btBlocks = streamText.split('BT');
  for (let i = 1; i < btBlocks.length; i++) {
    const content = btBlocks[i].split('ET')[0];
    const lineParts = [];
    let idx = 0;
    while (idx < content.length) {
      if (content[idx] === '(') {
        let depth = 1;
        let cur = '';
        idx++;
        while (idx < content.length && depth > 0) {
          const ch = content[idx];
          if (ch === '\\' && idx + 1 < content.length) {
            const next = content[idx + 1];
            if (next === '(' || next === ')' || next === '\\') {
              cur += next;
              idx += 2;
              continue;
            }
          }
          if (ch === '(') {
            depth++;
            cur += ch;
          } else if (ch === ')') {
            depth--;
            if (depth > 0) cur += ch;
          } else {
            cur += ch;
          }
          idx++;
        }
        if (cur.trim().length > 0) {
          lineParts.push(cur);
        }
      } else {
        idx++;
      }
    }
    if (lineParts.length > 0) {
      outChunks.push(lineParts.join(' '));
    }
  }
}

async function tryInflateBytes(slice) {
  if (typeof globalThis.DecompressionStream !== 'function') return null;
  for (const format of ['deflate', 'deflate-raw']) {
    try {
      const ds = new globalThis.DecompressionStream(format);
      const stream = new Blob([slice]).stream().pipeThrough(ds);
      const ab = await new Response(stream).arrayBuffer();
      return new Uint8Array(ab);
    } catch {
      // Try next format
    }
  }
  return null;
}

/**
 * Offline PDF text extractor using native DecompressionStream('deflate')
 * + PDF BT..ET text operator parsing.
 */
export async function extractTextFromPdfBytes(pdfBytes) {
  const bytes = pdfBytes instanceof Uint8Array ? pdfBytes : new Uint8Array(pdfBytes);
  const raw = bytesToLatin1(bytes);
  const outChunks = [];

  extractPdfTextOperators(raw, outChunks);

  let searchFrom = 0;
  while (true) {
    const streamIdx = raw.indexOf('stream', searchFrom);
    if (streamIdx < 0) break;
    const headerStart = Math.max(0, streamIdx - 320);
    const dictSlice = raw.slice(headerStart, streamIdx);

    let dataStart = streamIdx + 6;
    if (dataStart < bytes.length && bytes[dataStart] === 13) dataStart++;
    if (dataStart < bytes.length && bytes[dataStart] === 10) dataStart++;

    const endStreamIdx = raw.indexOf('endstream', dataStart);
    if (endStreamIdx < 0) break;

    if (dictSlice.includes('FlateDecode') && endStreamIdx > dataStart) {
      const candidates = [endStreamIdx];
      if (bytes[endStreamIdx - 1] === 10 || bytes[endStreamIdx - 1] === 13) {
        candidates.unshift(endStreamIdx - 1);
      }
      if (endStreamIdx - 2 >= dataStart && bytes[endStreamIdx - 2] === 13 && bytes[endStreamIdx - 1] === 10) {
        candidates.unshift(endStreamIdx - 2);
      }
      let inflated = null;
      for (const candEnd of candidates) {
        if (candEnd > dataStart) {
          inflated = await tryInflateBytes(bytes.subarray(dataStart, candEnd));
          if (inflated) break;
        }
      }
      if (inflated) {
        extractPdfTextOperators(bytesToLatin1(inflated), outChunks);
      }
    }
    searchFrom = endStreamIdx + 9;
  }

  return outChunks.join('\n');
}

function deriveCode(name) {
  const explicit = name.toUpperCase().match(/^[A-Z]{2,5}[- ]?\d{2,4}/);
  if (explicit) return explicit[0].replace(/\s+/g, '');
  return name.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 8) || 'SUB';
}

export function parseTimetableText(text, targetPercent = 75.0) {
  if (!text || !text.trim()) return [];

  const dayKeywords = [
    ['MONDAY', 1], ['MON', 1],
    ['TUESDAY', 2], ['TUE', 2],
    ['WEDNESDAY', 3], ['WED', 3],
    ['THURSDAY', 4], ['THU', 4],
    ['FRIDAY', 5], ['FRI', 5],
    ['SATURDAY', 6], ['SAT', 6],
  ];
  const subjectFacultyRegex = /([A-Za-z][A-Za-z0-9.&/\-\s]{1,32}?)\s*\(([A-Za-z][A-Za-z.\s/]{1,18})\)/g;
  const codeDashNameRegex = /\b([A-Z]{2,6}[- ]?\d{2,4}[A-Z]?)\s*[-:]\s*([A-Za-z][A-Za-z0-9\s&/.-]{2,36})/g;
  const ignoreNames = new Set([
    'BREAK', 'LUNCH', 'RECESS', 'LIBRARY', 'SELF STUDY',
    'SEM', 'DAY', 'DATE', 'REF NO', 'TIMETABLE', 'TIME TABLE',
  ]);

  const detectDays = (lineUpper) => {
    const out = [];
    for (const [kw, d] of dayKeywords) {
      if (new RegExp(`\\b${kw}\\b`).test(lineUpper) && !out.includes(d)) out.push(d);
    }
    return out.sort((a, b) => a - b);
  };

  const collected = new Map();
  let currentDay = 1;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const upper = line.toUpperCase();

    if (line.includes('|') || line.includes(';')) {
      const sep = line.includes('|') ? '|' : ';';
      const parts = line.split(sep).map((p) => p.trim());
      if (parts.length >= 2 && parts[0] && parts[1]) {
        const code = parts[0].toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 10) || 'SUB';
        const name = parts[1];
        if (ignoreNames.has(name.toUpperCase())) continue;
        const instructor = parts[2] || '';
        const rowDays = detectDays((parts[3] || '').toUpperCase());
        const days = rowDays.length ? rowDays : [1, 3, 5];
        const typeCol = (parts[4] || '').toUpperCase();
        const hasPr = typeCol.includes('LAB') || typeCol.includes('PRACT');
        const hasTh = typeCol.includes('THEORY') || !hasPr;
        let entry = collected.get(code);
        if (!entry) {
          entry = { code, name, instructor, theoryDays: new Set(), practicalDays: new Set() };
          collected.set(code, entry);
        }
        if (hasTh) days.forEach((d) => entry.theoryDays.add(d));
        if (hasPr) days.forEach((d) => entry.practicalDays.add(d));
        continue;
      }
    }

    const lineDays = detectDays(upper);
    if (lineDays.length) currentDay = lineDays[0];
    const isLabHint =
      upper.includes('LAB') || upper.includes('PRACTICAL') || upper.includes('PRACT') || upper.includes('WORKSHOP');

    let matchedAny = false;
    for (const match of line.matchAll(subjectFacultyRegex)) {
      const rawSubj = match[1].trim().replace(/\s+/g, ' ');
      const faculty = match[2].trim();
      if (rawSubj.length < 2 || ignoreNames.has(rawSubj.toUpperCase())) continue;
      const cleanCode = deriveCode(rawSubj);
      let entry = collected.get(cleanCode);
      if (!entry) {
        entry = { code: cleanCode, name: rawSubj, instructor: faculty, theoryDays: new Set(), practicalDays: new Set() };
        collected.set(cleanCode, entry);
      }
      if (isLabHint) entry.practicalDays.add(currentDay);
      else entry.theoryDays.add(currentDay);
      matchedAny = true;
    }

    if (!matchedAny) {
      for (const match of line.matchAll(codeDashNameRegex)) {
        const rawCode = match[1].trim().toUpperCase().replace(/\s+/g, '');
        const rawName = match[2].trim().replace(/\s+/g, ' ');
        if (ignoreNames.has(rawName.toUpperCase())) continue;
        let entry = collected.get(rawCode);
        if (!entry) {
          entry = { code: rawCode, name: rawName, instructor: '', theoryDays: new Set(), practicalDays: new Set() };
          collected.set(rawCode, entry);
        }
        const daysToUse = lineDays.length ? lineDays : [currentDay];
        if (isLabHint) daysToUse.forEach((d) => entry.practicalDays.add(d));
        else daysToUse.forEach((d) => entry.theoryDays.add(d));
      }
    }
  }

  return Array.from(collected.values()).map((item, idx) => {
    const hasTh = item.theoryDays.size > 0 || item.practicalDays.size === 0;
    const hasPr = item.practicalDays.size > 0;
    return {
      localId: idx + 1,
      code: item.code,
      name: item.name,
      instructor: item.instructor,
      hasTheory: hasTh,
      hasPractical: hasPr,
      scheduleDays: item.theoryDays.size ? Array.from(item.theoryDays).sort((a, b) => a - b) : hasTh ? [1, 3, 5] : [],
      practicalDays: Array.from(item.practicalDays).sort((a, b) => a - b),
      targetPercent,
      colorHex: SubjectColorPalette[idx % SubjectColorPalette.length],
      selected: true,
    };
  });
}
