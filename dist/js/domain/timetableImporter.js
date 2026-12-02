import { SubjectColorPalette } from './models.js';

export const CollegeSemester = Object.freeze({
  SEM_1: { code: 'SEM_1', label: '1st SEM' },
  SEM_2: { code: 'SEM_2', label: '2nd SEM' },
  SEM_7: { code: 'SEM_7', label: '7th SEM' },
});

export const PracticalGroup = Object.freeze({
  GR_A: { code: 'GR_A', label: 'Group A' },
  GR_B: { code: 'GR_B', label: 'Group B' },
  GR_C: { code: 'GR_C', label: 'Group C' },
});

/**
 * Built-in schedule presets transcribed from The Pharmaceutical College, Barpali
 * (Session 2026-27, w.e.f. 04/12/2026) across 1st, 2nd & 7th SEM and Groups A/B/C.
 */
export function buildCollegePreset(semCode, groupCode, targetPercent = 80.0) {
  const color = (idx) => SubjectColorPalette[idx % SubjectColorPalette.size || SubjectColorPalette.length];
  const colorAt = (idx) => SubjectColorPalette[idx % SubjectColorPalette.length];
  const sem = typeof semCode === 'string' ? semCode : semCode?.code;
  const grp = typeof groupCode === 'string' ? groupCode : groupCode?.code;

  if (sem === CollegeSemester.SEM_1.code) {
    return [
      {
        localId: 1,
        code: 'HAP-I',
        name: 'Human Anatomy & Physiology I',
        instructor: 'TCS',
        hasTheory: true,
        hasPractical: true,
        scheduleDays:
          grp === PracticalGroup.GR_A.code
            ? [1, 2, 3, 4, 5]
            : grp === PracticalGroup.GR_B.code
            ? [2, 3, 4, 5, 6]
            : [2, 3, 4, 5],
        targetPercent,
        colorHex: colorAt(0),
        selected: true,
      },
      {
        localId: 2,
        code: 'PI&AC',
        name: 'Pharm. Inorganic & Analytical Chem.',
        instructor: 'HD / SMD',
        hasTheory: true,
        hasPractical: true,
        scheduleDays:
          grp === PracticalGroup.GR_A.code
            ? [1, 3, 5, 6]
            : grp === PracticalGroup.GR_B.code
            ? [1, 3, 5]
            : [1, 2, 3, 5],
        targetPercent,
        colorHex: colorAt(1),
        selected: true,
      },
      {
        localId: 3,
        code: 'G.PHARM',
        name: 'General Pharmacy',
        instructor: 'ASK',
        hasTheory: true,
        hasPractical: true,
        scheduleDays: grp === PracticalGroup.GR_B.code ? [1, 2, 3, 4] : [1, 2, 4],
        targetPercent,
        colorHex: colorAt(2),
        selected: true,
      },
      {
        localId: 4,
        code: 'P.COG',
        name: 'Pharmacognosy',
        instructor: 'PB / MB',
        hasTheory: true,
        hasPractical: true,
        scheduleDays: grp === PracticalGroup.GR_C.code ? [1, 2, 3, 6] : [1, 2, 3],
        targetPercent,
        colorHex: colorAt(3),
        selected: true,
      },
      {
        localId: 5,
        code: 'HP&CS',
        name: 'Health Education & Comm. Skills',
        instructor: 'SD',
        hasTheory: true,
        hasPractical: true,
        scheduleDays: [4],
        targetPercent,
        colorHex: colorAt(4),
        selected: true,
      },
      {
        localId: 6,
        code: 'PPPS',
        name: 'PPPS & Proctoral Lab',
        instructor: 'SM',
        hasTheory: true,
        hasPractical: true,
        scheduleDays: [6],
        targetPercent,
        colorHex: colorAt(5),
        selected: true,
      },
    ];
  }

  if (sem === CollegeSemester.SEM_7.code) {
    return [
      {
        localId: 1,
        code: 'IND-II',
        name: 'Industrial Pharmacy II',
        instructor: 'TKB / SP',
        hasTheory: true,
        hasPractical: false,
        scheduleDays: [1, 3, 4, 5],
        targetPercent,
        colorHex: colorAt(0),
        selected: true,
      },
      {
        localId: 2,
        code: 'NDDS',
        name: 'Novel Drug Delivery Systems',
        instructor: 'SKD',
        hasTheory: true,
        hasPractical: false,
        scheduleDays: [1, 2, 3, 6],
        targetPercent,
        colorHex: colorAt(1),
        selected: true,
      },
      {
        localId: 3,
        code: 'IMA',
        name: 'Instrumental Methods of Analysis',
        instructor: 'SMK / PLM',
        hasTheory: true,
        hasPractical: true,
        scheduleDays:
          grp === PracticalGroup.GR_A.code
            ? [1, 2, 3, 4]
            : grp === PracticalGroup.GR_B.code
            ? [1, 2, 3, 4, 5]
            : [1, 2, 3, 4, 6],
        targetPercent,
        colorHex: colorAt(2),
        selected: true,
      },
      {
        localId: 4,
        code: 'P.PRAC',
        name: 'Pharmacy Practice',
        instructor: 'SD',
        hasTheory: true,
        hasPractical: false,
        scheduleDays: [2, 4, 5, 6],
        targetPercent,
        colorHex: colorAt(3),
        selected: true,
      },
      {
        localId: 5,
        code: 'PROJ',
        name: 'Project Work',
        instructor: 'Faculty Guide',
        hasTheory: false,
        hasPractical: true,
        scheduleDays: [1, 2, 3],
        targetPercent,
        colorHex: colorAt(4),
        selected: true,
      },
    ];
  }

  // Default SEM_2
  void color;
  return [
    {
      localId: 1,
      code: 'PATHO',
      name: 'Pathophysiology',
      instructor: 'SNM / ADM',
      hasTheory: true,
      hasPractical: false,
      scheduleDays: [1, 2, 5, 6],
      targetPercent,
      colorHex: colorAt(0),
      selected: true,
    },
    {
      localId: 2,
      code: 'HAP-II',
      name: 'Human Anatomy & Physiology II',
      instructor: 'RNH / MS',
      hasTheory: true,
      hasPractical: true,
      scheduleDays: grp === PracticalGroup.GR_A.code ? [1, 3, 4, 5, 6] : [1, 3, 4, 5],
      targetPercent,
      colorHex: colorAt(1),
      selected: true,
    },
    {
      localId: 3,
      code: 'OCHM-I',
      name: 'Organic Chemistry I',
      instructor: 'SMD',
      hasTheory: true,
      hasPractical: true,
      scheduleDays: [1, 2, 3, 4],
      targetPercent,
      colorHex: colorAt(2),
      selected: true,
    },
    {
      localId: 4,
      code: 'BIOCHM',
      name: 'Biochemistry',
      instructor: 'PLM / SMK',
      hasTheory: true,
      hasPractical: true,
      scheduleDays: [2, 4, 5, 6],
      targetPercent,
      colorHex: colorAt(3),
      selected: true,
    },
    {
      localId: 5,
      code: 'CAP',
      name: 'Computer Applications in Pharm.',
      instructor: 'SM',
      hasTheory: true,
      hasPractical: true,
      scheduleDays:
        grp === PracticalGroup.GR_A.code
          ? [3, 6]
          : grp === PracticalGroup.GR_B.code
          ? [1, 6]
          : [2, 6],
      targetPercent,
      colorHex: colorAt(4),
      selected: true,
    },
    {
      localId: 6,
      code: 'ENV',
      name: 'Environmental Sciences',
      instructor: 'SP',
      hasTheory: true,
      hasPractical: false,
      scheduleDays: [3],
      targetPercent,
      colorHex: colorAt(5),
      selected: true,
    },
    {
      localId: 7,
      code: 'SEM',
      name: 'Seminar',
      instructor: 'TKB / SP',
      hasTheory: false,
      hasPractical: true,
      scheduleDays:
        grp === PracticalGroup.GR_A.code
          ? [2, 5]
          : grp === PracticalGroup.GR_B.code
          ? [3, 6]
          : [1, 4],
      targetPercent,
      colorHex: colorAt(6),
      selected: true,
    },
  ];
}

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

    let dataEnd = endStreamIdx;
    while (dataEnd > dataStart && (bytes[dataEnd - 1] === 10 || bytes[dataEnd - 1] === 13)) {
      dataEnd--;
    }

    if (dictSlice.includes('FlateDecode') && dataEnd > dataStart) {
      const inflated = await tryInflateBytes(bytes.subarray(dataStart, dataEnd));
      if (inflated) {
        extractPdfTextOperators(bytesToLatin1(inflated), outChunks);
      }
    }
    searchFrom = endStreamIdx + 9;
  }

  return outChunks.join('\n');
}

export function parseTimetableText(text, targetPercent = 80.0) {
  if (!text || !text.trim()) return [];

  const dayKeywords = [
    ['MONDAY', 1], ['MON', 1],
    ['TUESDAY', 2], ['TUE', 2],
    ['WEDNESDAY', 3], ['WED', 3],
    ['THURSDAY', 4], ['THU', 4],
    ['FRIDAY', 5], ['FRI', 5],
    ['SATURDAY', 6], ['SAT', 6],
  ];
  const subjectFacultyRegex = /([A-Za-z][A-Za-z0-9.&/\-\s]{1,26})\(([A-Z]{2,5}(?:\s*\/\s*[A-Z]{2,5})?)\)/g;
  const ignoreNames = new Set(['BREAK', 'LIBRARY', 'SELF STUDY', 'SEM', 'DAY', 'DATE', 'REF NO']);

  const collected = new Map();
  let currentDay = 1;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const upper = line.toUpperCase();
    for (const [kw, d] of dayKeywords) {
      if (upper.includes(kw)) {
        currentDay = d;
        break;
      }
    }
    const isLabHint =
      upper.includes('LAB') || upper.includes('GR-') || upper.includes('PRACT') || upper.includes('BL-');

    for (const match of line.matchAll(subjectFacultyRegex)) {
      const rawSubj = match[1].trim().replace(/\s+/g, ' ');
      const faculty = match[2].trim();
      if (rawSubj.length < 2 || ignoreNames.has(rawSubj.toUpperCase())) continue;
      const cleanCode =
        rawSubj
          .toUpperCase()
          .replace(/[^A-Z0-9-]/g, '')
          .slice(0, 8) || 'SUB';

      let entry = collected.get(cleanCode);
      if (!entry) {
        entry = {
          code: cleanCode,
          name: rawSubj,
          instructor: faculty,
          hasTheory: !isLabHint,
          hasPractical: isLabHint,
          days: new Set(),
        };
        collected.set(cleanCode, entry);
      }
      entry.days.add(currentDay);
      if (isLabHint) entry.hasPractical = true;
      else entry.hasTheory = true;
    }
  }

  return Array.from(collected.values()).map((item, idx) => ({
    localId: idx + 1,
    code: item.code,
    name: item.name,
    instructor: item.instructor,
    hasTheory: item.hasTheory || !item.hasPractical,
    hasPractical: item.hasPractical,
    scheduleDays: item.days.size > 0 ? Array.from(item.days).sort((a, b) => a - b) : [1, 3, 5],
    targetPercent,
    colorHex: SubjectColorPalette[idx % SubjectColorPalette.length],
    selected: true,
  }));
}
