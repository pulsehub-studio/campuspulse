import { ClassType, SubjectColorPalette } from './models.js';

const TIME_RANGE_REGEX = /\b(\d{1,2}[:.]\d{2}\s*(?:to|-|–)\s*\d{1,2}[:.]\d{2}(?:\s*[AP]M)?)\b/i;
const SEMESTER_MARKER_REGEX = /^\s*(?:(\d{1,2})(?:ST|ND|RD|TH)?\s*SEM\.?|SEM(?:ESTER)?\s*[-.:]?\s*(\d{1,2}|I{1,3}|IV|VI{0,3}))\s*$/i;
const BATCH_TOKEN_REGEX = /\b(?:GR(?:OUP)?|BATCH)\s*[-.:]?\s*([A-Z](?:\s*\/\s*[A-Z])*)\b/gi;
const NOISE_FRAGMENT_REGEX =
  /PHARMACEUTICAL\s+COLLEGE|SAMALESWARI|TINGIPALI|BARPALI|BARGARH|ODISHA|B\.?\s*PHARM|WITH\s+EFFECTIVE|REF\s*NO|PRINCIPAL|SESSION|B\s*R\s*E\s*A\s*K|TIME\s*TABLE|TIMETABLE|DATE\s*[:\-]|^\s*\d+\s*\/\s*\d+\s*\/\s*\d+\s*$/i;

const IGNORE_NAMES = new Set([
  'BREAK', 'LUNCH', 'RECESS', 'LIBRARY', 'SELF STUDY', 'LIBRARY / SELF STUDY',
  'SEM', 'SEM.', 'DAY', 'DATE', 'REF NO', 'TIMETABLE', 'TIME TABLE', 'INTERVAL',
  'B R E A K', 'PROCTORAL LAB', 'PROCTORAL LAB.',
]);

const DAY_KEYWORDS = [
  ['MONDAY', 1], ['MON', 1],
  ['TUESDAY', 2], ['TUE', 2],
  ['WEDNESDAY', 3], ['WED', 3],
  ['THURSDAY', 4], ['THU', 4],
  ['FRIDAY', 5], ['FRI', 5],
  ['SATURDAY', 6], ['SAT', 6],
];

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
        if (cur.trim().length > 0) lineParts.push(cur);
      } else {
        idx++;
      }
    }
    if (lineParts.length > 0) outChunks.push(lineParts.join(' '));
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
      if (bytes[endStreamIdx - 1] === 10 || bytes[endStreamIdx - 1] === 13) candidates.unshift(endStreamIdx - 1);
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
      if (inflated) extractPdfTextOperators(bytesToLatin1(inflated), outChunks);
    }
    searchFrom = endStreamIdx + 9;
  }

  return outChunks.join('\n');
}

export function syncSlotsWithDays(existingSlots, hasTheory, theoryDays, hasPractical, practicalDays) {
  const slots = Array.isArray(existingSlots) ? existingSlots : [];
  const out = [];
  if (hasTheory) {
    const defTh = slots.find((s) => s.classType === ClassType.THEORY.code && s.timeRange)?.timeRange || '';
    for (const day of Array.from(new Set((theoryDays || []).filter((d) => d >= 1 && d <= 6))).sort((a, b) => a - b)) {
      const kept = slots.filter((s) => s.dayOfWeek === day && s.classType === ClassType.THEORY.code);
      if (kept.length) out.push(...kept);
      else out.push({ dayOfWeek: day, timeRange: defTh, classType: ClassType.THEORY.code });
    }
  }
  if (hasPractical) {
    const defPr = slots.find((s) => s.classType === ClassType.PRACTICAL.code && s.timeRange)?.timeRange || '';
    for (const day of Array.from(new Set((practicalDays || []).filter((d) => d >= 1 && d <= 6))).sort((a, b) => a - b)) {
      const kept = slots.filter((s) => s.dayOfWeek === day && s.classType === ClassType.PRACTICAL.code);
      if (kept.length) out.push(...kept);
      else out.push({ dayOfWeek: day, timeRange: defPr, classType: ClassType.PRACTICAL.code });
    }
  }
  const seen = new Set();
  return out
    .filter((s) => {
      const k = `${s.dayOfWeek}|${s.timeRange || ''}|${s.classType}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek || (a.timeRange || '').localeCompare(b.timeRange || ''));
}

function deriveCode(name) {
  const up = String(name || '').toUpperCase().trim();
  const explicit = up.match(/^[A-Z]{2,5}[- ]?\d{2,4}/);
  if (explicit) return explicit[0].replace(/\s+/g, '');
  return (
    up
      .replace(/ORGANIC CHEM/g, 'ORGCHEM')
      .replace(/TUTORIAL/g, '')
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 8) || 'SUB'
  );
}

function splitCodeAndName(raw) {
  const m = raw.trim().match(/^([A-Z]{2,6}[- ]?\d{2,4}[A-Z]?)\s*[-:]\s*(.+)$/i);
  if (m) return [m[1].toUpperCase().replace(/\s+/g, ''), m[2].trim()];
  return [deriveCode(raw), raw.trim()];
}

function cleanSubjectTitle(raw) {
  let s = String(raw || '')
    .replace(/\b(?:GR(?:OUP)?|BATCH)\s*[-.:]?\s*[A-C](?:\s*\/\s*[A-C])*\b/gi, ' ')
    .replace(/\b(?:BL[- ]?[IVX0-9]+|T&P)\b/gi, ' ')
    .replace(/[,;:\-–]+$/, '')
    .replace(/^[,;:\-–]+/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.endsWith('.') && !s.endsWith('..')) s = s.slice(0, -1).trim();
  s = s.replace(/([a-z])Tutorial\b/g, '$1 Tutorial');
  return s;
}

function extractBatchLetters(text) {
  const letters = new Set();
  for (const m of String(text || '').toUpperCase().matchAll(BATCH_TOKEN_REGEX)) {
    for (const part of m[1].split('/')) {
      const c = part.trim().slice(0, 1);
      if (c === 'A' || c === 'B' || c === 'C' || c === 'D') letters.add(c);
    }
  }
  return letters;
}

function normalizeSemesterToken(raw) {
  const up = String(raw || '').trim().toUpperCase();
  if (!up || up === 'ALL') return '';
  const num = up.match(/\b(\d{1,2})\b/)?.[1];
  if (num) return `SEM${num}`;
  if (up.includes('VIII')) return 'SEM8';
  if (up.includes('VII')) return 'SEM7';
  if (up.includes('VI')) return 'SEM6';
  if (up.includes('IV')) return 'SEM4';
  if (up.includes('V')) return 'SEM5';
  if (up.includes('III')) return 'SEM3';
  if (up.includes('II')) return 'SEM2';
  if (/\bI\b/.test(up)) return 'SEM1';
  return up.replace(/[^A-Z0-9]/g, '');
}

function normalizeBatchToken(raw) {
  const up = String(raw || '').trim().toUpperCase();
  if (!up || up === 'ALL') return '';
  return up.match(/([A-D])\b/)?.[1] || '';
}

function isNoiseText(raw) {
  const up = String(raw || '').trim().toUpperCase();
  return !up || IGNORE_NAMES.has(up) || NOISE_FRAGMENT_REGEX.test(up);
}

function normalizeTimeString(raw) {
  return String(raw || '')
    .replace(/\./g, ':')
    .replace(/\s+to\s+/gi, ' - ')
    .replace(/\s*[-–]\s*/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();
}

function canonicalSubjectKey(code, name) {
  const normName = String(name || '')
    .toUpperCase()
    .replace(/TUTORIAL/g, '')
    .replace(/PRACTICAL/g, '')
    .replace(/ORGANIC CHEM/g, 'ORGCHEM')
    .replace(/PH\.COGNOSY/g, 'PHCOGNOSY')
    .replace(/GEN\. PHARMACY/g, 'GENPHARMACY')
    .replace(/[^A-Z0-9]/g, '');
  if (/^[A-Z]{2,6}\d{2,4}[A-Z]?$/.test(code)) return code;
  return normName || code;
}

function splitTopLevelSlashes(text) {
  const result = [];
  let cur = '';
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '(') {
      depth++;
      cur += ch;
    } else if (ch === ')') {
      if (depth > 0) depth--;
      cur += ch;
    } else if (ch === '\n' || (ch === '/' && depth === 0)) {
      if (ch === '/') {
        const rest = text.slice(i + 1).trimStart();
        const prev = cur.trimEnd().slice(-6).toUpperCase();
        if (/^[A-C](?:\s*\/.*|$)/i.test(rest) && (prev.includes('GR') || prev.endsWith('A') || prev.endsWith('B'))) {
          cur += ch;
          continue;
        }
      }
      if (cur.trim()) result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) result.push(cur.trim());
  return result;
}

function detectDays(lineUpper) {
  const out = [];
  for (const [kw, d] of DAY_KEYWORDS) {
    if (new RegExp(`\\b${kw}\\b`).test(lineUpper) && !out.includes(d)) out.push(d);
  }
  return out.sort((a, b) => a - b);
}

export async function extractWithGeminiVision(
  apiKey,
  mimeType,
  base64Data,
  targetPercent = 75.0,
  semesterFilter = '',
  batchFilter = ''
) {
  const cleanKey = String(apiKey || '').trim();
  if (!cleanKey) throw new Error('Enter your free Gemini API key first.');

  const cleanSem = String(semesterFilter || '').trim();
  const cleanBatch = String(batchFilter || '').trim();
  const filterInstructions = [
    cleanSem
      ? `- IMPORTANT SEMESTER FILTER: This sheet may list multiple semesters (e.g. 1st SEM, 2nd SEM, 7th SEM). Extract ONLY rows belonging to '${cleanSem}'. Ignore other semesters!`
      : '',
    cleanBatch
      ? `- IMPORTANT BATCH FILTER: For split labs (like Gr-A / Gr-B / Gr-C), extract ONLY '${cleanBatch}' sessions (plus common all-group lectures). Ignore other batches!`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const prompt = `Analyze this college timetable carefully (including merged multi-hour cells, vertical BREAK columns, multi-semester rows, and split batch labs).
${filterInstructions}
Rules:
- Ignore college header/banner, date, ref no, principal stamp, Break/Lunch/Recess, and Library/Self Study.
- dayOfWeek MUST be 1=Mon..6=Sat. classType MUST be "theory" or "practical".
- Merge theory, tutorial, and practical of the SAME subject into one entry with all weekly slots.
- Put faculty initials/names in "instructor" and room/block in slot "room", keeping "name" clean.
Return ONLY valid JSON:
{
  "subjects": [
    {
      "code": "ORGCHEM1",
      "name": "Organic Chem I",
      "instructor": "SMD",
      "hasTheory": true,
      "hasPractical": true,
      "slots": [{ "dayOfWeek": 1, "timeRange": "10:00 - 11:00", "classType": "theory", "room": "" }]
    }
  ]
}`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(cleanKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inline_data: { mime_type: mimeType, data: base64Data } },
            ],
          },
        ],
        generationConfig: { temperature: 0.1, response_mime_type: 'application/json' },
      }),
    }
  );
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error?.message || `AI API error HTTP ${res.status}`);

  const rawText = (json?.candidates?.[0]?.content?.parts?.[0]?.text || '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  const parsed = JSON.parse(rawText);
  const arr = Array.isArray(parsed?.subjects) ? parsed.subjects : [];
  const drafts = [];

  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    const name = cleanSubjectTitle(item?.name || '');
    if (!name || isNoiseText(name)) continue;
    const code = String(item?.code || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '') || deriveCode(name);
    const slots = (Array.isArray(item?.slots) ? item.slots : []).map((sl) => ({
      dayOfWeek: Math.max(1, Math.min(6, Number(sl.dayOfWeek) || 1)),
      timeRange: normalizeTimeString(sl.timeRange || ''),
      classType: String(sl.classType || '').toLowerCase() === 'practical' ? ClassType.PRACTICAL.code : ClassType.THEORY.code,
      room: String(sl.room || '').trim(),
    }));
    const thDays = [...new Set(slots.filter((s) => s.classType === ClassType.THEORY.code).map((s) => s.dayOfWeek))].sort((a, b) => a - b);
    const prDays = [...new Set(slots.filter((s) => s.classType === ClassType.PRACTICAL.code).map((s) => s.dayOfWeek))].sort((a, b) => a - b);
    const hasPr = Boolean(item?.hasPractical) || prDays.length > 0;
    const hasTh = Boolean(item?.hasTheory) || thDays.length > 0 || !hasPr;

    drafts.push({
      localId: i + 1,
      code,
      name,
      instructor: String(item?.instructor || '').trim(),
      hasTheory: hasTh,
      hasPractical: hasPr,
      scheduleDays: thDays.length ? thDays : hasTh ? [1, 3, 5] : [],
      practicalDays: prDays,
      timetableSlots: slots,
      targetPercent,
      colorHex: SubjectColorPalette[i % SubjectColorPalette.length],
      selected: true,
    });
  }
  return drafts;
}

export function parseOcrBlocks(boxes, targetPercent = 75.0, semesterFilter = '', batchFilter = '') {
  if (!Array.isArray(boxes) || boxes.length === 0) return [];

  const normBoxes = boxes.map((b) => ({
    text: String(b.text || '').trim(),
    left: Number(b.left) || 0,
    top: Number(b.top) || 0,
    right: Number(b.right) || 0,
    bottom: Number(b.bottom) || 0,
    centerX: ((Number(b.left) || 0) + (Number(b.right) || 0)) / 2,
    centerY: ((Number(b.top) || 0) + (Number(b.bottom) || 0)) / 2,
    width: Math.max(1, (Number(b.right) || 0) - (Number(b.left) || 0)),
    height: Math.max(12, (Number(b.bottom) || 0) - (Number(b.top) || 0)),
  }));

  const maxX = Math.max(1, ...normBoxes.map((b) => b.right));
  const sortedH = [...normBoxes].map((b) => b.height).sort((a, b) => a - b);
  const medianH = sortedH[Math.floor(sortedH.length / 2)] || 12;

  const sortedTop = [...normBoxes].sort((a, b) => a.centerY - b.centerY);
  const timeHeadersRaw = sortedTop
    .slice(0, Math.min(normBoxes.length, 45))
    .map((b) => {
      const m = b.text.match(TIME_RANGE_REGEX);
      return m ? { box: b, label: normalizeTimeString(m[1]) } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.box.centerX - b.box.centerX);

  let timeColumns = [];
  if (timeHeadersRaw.length > 0) {
    const ys = timeHeadersRaw.map((t) => t.box.centerY).sort((a, b) => a - b);
    const headerY = ys[Math.floor(ys.length / 2)];
    timeColumns = timeHeadersRaw.filter((t) => Math.abs(t.box.centerY - headerY) < medianH * 3.5);
  }

  let slope = 0;
  let refX = 0;
  let headerBottomY = 0;
  if (timeColumns.length >= 2) {
    const first = timeColumns[0].box;
    const last = timeColumns[timeColumns.length - 1].box;
    const dx = Math.max(1, last.centerX - first.centerX);
    slope = Math.max(-0.15, Math.min(0.15, (last.centerY - first.centerY) / dx));
    refX = first.centerX;
    headerBottomY = Math.max(...timeColumns.map((t) => t.box.bottom - slope * (t.box.centerX - refX)));
  }
  const deskewY = (b) => b.centerY - slope * (b.centerX - refX);

  let avgColStep = maxX / 6;
  if (timeColumns.length >= 2) {
    const gaps = [];
    for (let i = 0; i < timeColumns.length - 1; i++) {
      const g = timeColumns[i + 1].box.centerX - timeColumns[i].box.centerX;
      if (g > 20) gaps.push(g);
    }
    if (gaps.length) {
      gaps.sort((a, b) => a - b);
      avgColStep = gaps[Math.floor(gaps.length / 2)];
    }
  }

  const timeLabelForBox = (box) => {
    if (!timeColumns.length) return { timeSlot: '', isMergedWide: false };
    if (box.width > avgColStep * 1.65) {
      const covered = timeColumns.filter(
        (t) => t.box.centerX >= box.left - avgColStep * 0.35 && t.box.centerX <= box.right + avgColStep * 0.35
      );
      if (covered.length >= 2) {
        const start = covered[0].label.split('-')[0].trim();
        const end = covered[covered.length - 1].label.split('-')[1]?.trim() || '';
        if (start && end) return { timeSlot: `${start} - ${end}`, isMergedWide: true };
      }
      return { timeSlot: 'Lab / Block', isMergedWide: true };
    }
    let best = timeColumns[0];
    let bestDist = Math.abs(best.box.centerX - box.centerX);
    for (const c of timeColumns) {
      const d = Math.abs(c.box.centerX - box.centerX);
      if (d < bestDist) {
        best = c;
        bestDist = d;
      }
    }
    return { timeSlot: best.label, isMergedWide: false };
  };

  const dayAnchorBoxes = [];
  const seenAnchorDays = new Set();
  for (const b of normBoxes.filter(
    (x) => x.centerX < maxX * 0.25 && deskewY(x) > headerBottomY - medianH * 0.5 && detectDays(x.text.toUpperCase()).length > 0
  )) {
    const d = detectDays(b.text.toUpperCase())[0];
    if (!seenAnchorDays.has(d)) {
      seenAnchorDays.add(d);
      dayAnchorBoxes.push({ day: d, box: b });
    }
  }
  dayAnchorBoxes.sort((a, b) => deskewY(a.box) - deskewY(b.box));

  const targetSemNorm = normalizeSemesterToken(semesterFilter);
  const targetBatchNorm = normalizeBatchToken(batchFilter);
  const collected = new Map();

  const processCell = (cellText, day, timeSlot, isMergedWide) => {
    const rawCell = String(cellText || '').trim();
    if (rawCell.length < 2 || isNoiseText(rawCell)) return;
    const frags = splitTopLevelSlashes(rawCell).filter((f) => f.length >= 2 && !isNoiseText(f) && !SEMESTER_MARKER_REGEX.test(f));
    for (const frag of frags) {
      const groups = extractBatchLetters(frag);
      if (targetBatchNorm && groups.size > 0 && !groups.has(targetBatchNorm)) continue;

      let faculty = '';
      let withoutTags = frag;
      for (const pm of frag.matchAll(/\(([^)]{1,24})\)/g)) {
        const inner = pm[1].trim();
        if (/^(T&P|LAB)$/i.test(inner)) {
          withoutTags = withoutTags.replace(pm[0], ' ');
        } else if (!faculty && /[A-Za-z]/.test(inner)) {
          faculty = inner;
          withoutTags = withoutTags.replace(pm[0], ' ');
        }
      }

      const roomMatch = frag.match(/\b(BL[- ]?[IVX0-9]+|LAB[- ]?\d*|ROOM[- ]?\w+)\b/i);
      const room = roomMatch ? roomMatch[1].trim() : '';
      const up = frag.toUpperCase();
      const isLab =
        isMergedWide ||
        groups.size > 0 ||
        up.includes('LAB') ||
        up.includes('PRACT') ||
        up.includes('WORKSHOP') ||
        up.includes('SEMINAR') ||
        up.includes('PROJECT') ||
        Boolean(room);

      const cleanedTitle = cleanSubjectTitle(withoutTags);
      if (cleanedTitle.length < 2 || isNoiseText(cleanedTitle)) continue;
      const [rawCode, displayName] = splitCodeAndName(cleanedTitle);
      const mergeKey = canonicalSubjectKey(rawCode, displayName);

      let entry = collected.get(mergeKey);
      if (!entry) {
        entry = {
          code: rawCode,
          name: displayName,
          instructor: faculty,
          isTutorialOnly: up.includes('TUTORIAL'),
          theoryDays: new Set(),
          practicalDays: new Set(),
          slots: [],
        };
        collected.set(mergeKey, entry);
      }
      if (!up.includes('TUTORIAL')) entry.isTutorialOnly = false;
      if (displayName.length > entry.name.length && !/Tutorial/i.test(displayName)) entry.name = displayName;
      if (faculty && !entry.instructor.includes(faculty)) {
        entry.instructor = entry.instructor ? `${entry.instructor}, ${faculty}` : faculty;
      }
      const cType = isLab ? ClassType.PRACTICAL.code : ClassType.THEORY.code;
      if (isLab) entry.practicalDays.add(day);
      else entry.theoryDays.add(day);
      entry.slots.push({ dayOfWeek: day, timeRange: timeSlot, classType: cType, room });
    }
  };

  if (dayAnchorBoxes.length >= 2) {
    const anchorsY = dayAnchorBoxes.map((a) => ({ day: a.day, y: deskewY(a.box) }));
    const steps = [];
    for (let i = 0; i < anchorsY.length - 1; i++) {
      const s = anchorsY[i + 1].y - anchorsY[i].y;
      if (s > 10) steps.push(s);
    }
    const medianStep = steps.length ? [...steps].sort((a, b) => a - b)[Math.floor(steps.length / 2)] : medianH * 3;
    const tableBottom = anchorsY[anchorsY.length - 1].y + medianStep * 0.62;

    for (let i = 0; i < anchorsY.length; i++) {
      const yMin = i === 0 ? Math.max(headerBottomY + 2, anchorsY[i].y - medianStep * 0.52) : (anchorsY[i - 1].y + anchorsY[i].y) / 2;
      const yMax = i === anchorsY.length - 1 ? tableBottom : (anchorsY[i].y + anchorsY[i + 1].y) / 2;
      const bandBoxes = normBoxes.filter((b) => {
        const y = deskewY(b);
        return y >= yMin && y <= yMax;
      });
      if (!bandBoxes.length) continue;

      const semAnchors = bandBoxes
        .filter((b) => b.centerX < maxX * 0.34 && SEMESTER_MARKER_REGEX.test(b.text))
        .map((b) => ({ sem: normalizeSemesterToken(b.text), y: deskewY(b), right: b.right }))
        .sort((a, b) => a.y - b.y);

      const dayLimitX = Math.max(
        ...dayAnchorBoxes.map((a) => a.box.right),
        ...(semAnchors.length ? semAnchors.map((s) => s.right) : [0])
      );

      for (const box of bandBoxes) {
        const up = box.text.toUpperCase();
        if (
          box.left < dayLimitX - 12 ||
          box.text.length < 2 ||
          SEMESTER_MARKER_REGEX.test(box.text) ||
          detectDays(up).length > 0 ||
          new RegExp(`^${TIME_RANGE_REGEX.source}$`, 'i').test(box.text) ||
          isNoiseText(box.text)
        ) {
          continue;
        }
        if (targetSemNorm && semAnchors.length) {
          let bestSem = semAnchors[0];
          let minD = Math.abs(bestSem.y - deskewY(box));
          for (const s of semAnchors) {
            const d = Math.abs(s.y - deskewY(box));
            if (d < minD) {
              bestSem = s;
              minD = d;
            }
          }
          if (bestSem.sem !== targetSemNorm) continue;
        }
        const { timeSlot, isMergedWide } = timeLabelForBox(box);
        processCell(box.text, anchorsY[i].day, timeSlot, isMergedWide);
      }
    }
  }

  if (collected.size === 0) {
    const plain = normBoxes.sort((a, b) => deskewY(a) - deskewY(b) || a.left - b.left).map((b) => b.text).join('\n');
    return parseTimetableText(plain, targetPercent, semesterFilter, batchFilter);
  }

  mergeTutorialStems(collected);
  return Array.from(collected.values()).map((item, idx) => finalizeDraft(idx, item, targetPercent));
}

function mergeTutorialStems(collected) {
  for (const [tutKey, tut] of Array.from(collected.entries())) {
    if (!tut.isTutorialOnly) continue;
    const stem = tutKey.replace(/TUTORIAL$/, '');
    if (stem.length < 4) continue;
    const targets = Array.from(collected.entries()).filter(
      ([k]) => k !== tutKey && (k === stem || k.startsWith(stem))
    );
    if (targets.length === 1) {
      const main = targets[0][1];
      tut.theoryDays.forEach((d) => main.theoryDays.add(d));
      tut.practicalDays.forEach((d) => main.practicalDays.add(d));
      main.slots.push(...tut.slots);
      if (tut.instructor && !main.instructor.includes(tut.instructor)) {
        main.instructor = main.instructor ? `${main.instructor}, ${tut.instructor}` : tut.instructor;
      }
      collected.delete(tutKey);
    }
  }
}

export function parseTimetableText(text, targetPercent = 75.0, semesterFilter = '', batchFilter = '') {
  if (!text || !text.trim()) return [];

  const subjectFacultyRegex = /([A-Za-z][A-Za-z0-9.&/\-\s]{1,42}?)\s*\(([A-Za-z][A-Za-z.\s/]{1,22})\)/g;
  const codeDashNameRegex = /\b([A-Z]{2,6}[- ]?\d{2,4}[A-Z]?)\s*[-:]\s*([A-Za-z][A-Za-z0-9\s&/.-]{2,36})/g;
  const targetSemNorm = normalizeSemesterToken(semesterFilter);
  const targetBatchNorm = normalizeBatchToken(batchFilter);

  const collected = new Map();
  let currentDay = 1;
  let activeLineSem = '';

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || isNoiseText(line)) continue;
    const upper = line.toUpperCase();

    if (line.includes('|') || line.includes(';')) {
      const sep = line.includes('|') ? '|' : ';';
      const parts = line.split(sep).map((p) => p.trim());
      if (parts.length >= 2 && parts[0] && parts[1]) {
        const code = parts[0].toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 10) || 'SUB';
        const name = cleanSubjectTitle(parts[1]);
        if (!name || isNoiseText(name)) continue;
        const instructor = parts[2] || '';
        const rowDays = detectDays((parts[3] || '').toUpperCase());
        const days = rowDays.length ? rowDays : [1, 3, 5];
        const typeCol = (parts[4] || '').toUpperCase();
        const timeCol = normalizeTimeString(parts[5] || '');
        const hasPr = typeCol.includes('LAB') || typeCol.includes('PRACT');
        const hasTh = typeCol.includes('THEORY') || !hasPr;
        const mergeKey = canonicalSubjectKey(code, name);
        let entry = collected.get(mergeKey);
        if (!entry) {
          entry = { code, name, instructor, theoryDays: new Set(), practicalDays: new Set(), slots: [] };
          collected.set(mergeKey, entry);
        }
        days.forEach((d) => {
          if (hasTh) {
            entry.theoryDays.add(d);
            entry.slots.push({ dayOfWeek: d, timeRange: timeCol, classType: ClassType.THEORY.code });
          }
          if (hasPr) {
            entry.practicalDays.add(d);
            entry.slots.push({ dayOfWeek: d, timeRange: timeCol, classType: ClassType.PRACTICAL.code });
          }
        });
        continue;
      }
    }

    const lineDays = detectDays(upper);
    if (lineDays.length) currentDay = lineDays[0];

    const semHit = line.match(/\b(\d{1,2}(?:ST|ND|RD|TH)?\s*SEM\.?|SEM(?:ESTER)?\s*[-.:]?\s*\d{1,2})\b/i)?.[1];
    if (semHit) activeLineSem = normalizeSemesterToken(semHit);
    if (targetSemNorm && activeLineSem && activeLineSem !== targetSemNorm) continue;

    const timeMatch = normalizeTimeString(line.match(TIME_RANGE_REGEX)?.[0] || '');
    const lineForSubjects = timeMatch ? line.replace(TIME_RANGE_REGEX, ' ') : line;
    const isLabHint =
      upper.includes('LAB') ||
      upper.includes('PRACTICAL') ||
      upper.includes('PRACT') ||
      upper.includes('WORKSHOP') ||
      upper.includes('SEMINAR') ||
      upper.includes('PROJECT');

    let matchedAny = false;
    for (const frag of splitTopLevelSlashes(lineForSubjects)) {
      const groups = extractBatchLetters(frag);
      if (targetBatchNorm && groups.size > 0 && !groups.has(targetBatchNorm)) continue;
      for (const match of frag.matchAll(subjectFacultyRegex)) {
        const rawSubj = cleanSubjectTitle(match[1]);
        const faculty = match[2].trim();
        if (rawSubj.length < 2 || isNoiseText(rawSubj) || SEMESTER_MARKER_REGEX.test(rawSubj)) continue;
        const [cleanCode, cleanName] = splitCodeAndName(rawSubj);
        const mergeKey = canonicalSubjectKey(cleanCode, cleanName);
        let entry = collected.get(mergeKey);
        if (!entry) {
          entry = { code: cleanCode, name: cleanName, instructor: faculty, theoryDays: new Set(), practicalDays: new Set(), slots: [] };
          collected.set(mergeKey, entry);
        }
        const fragLab = isLabHint || groups.size > 0 || /BL-/i.test(frag);
        const daysToAdd = lineDays.length ? lineDays : [currentDay];
        daysToAdd.forEach((d) => {
          if (fragLab) {
            entry.practicalDays.add(d);
            entry.slots.push({ dayOfWeek: d, timeRange: timeMatch, classType: ClassType.PRACTICAL.code });
          } else {
            entry.theoryDays.add(d);
            entry.slots.push({ dayOfWeek: d, timeRange: timeMatch, classType: ClassType.THEORY.code });
          }
        });
        matchedAny = true;
      }
    }

    if (!matchedAny) {
      for (const match of lineForSubjects.matchAll(codeDashNameRegex)) {
        const rawCode = match[1].trim().toUpperCase().replace(/\s+/g, '');
        const rawName = cleanSubjectTitle(match[2]);
        if (!rawName || isNoiseText(rawName)) continue;
        const mergeKey = canonicalSubjectKey(rawCode, rawName);
        let entry = collected.get(mergeKey);
        if (!entry) {
          entry = { code: rawCode, name: rawName, instructor: '', theoryDays: new Set(), practicalDays: new Set(), slots: [] };
          collected.set(mergeKey, entry);
        }
        const targetDays = lineDays.length ? lineDays : [currentDay];
        targetDays.forEach((d) => {
          if (isLabHint) {
            entry.practicalDays.add(d);
            entry.slots.push({ dayOfWeek: d, timeRange: timeMatch, classType: ClassType.PRACTICAL.code });
          } else {
            entry.theoryDays.add(d);
            entry.slots.push({ dayOfWeek: d, timeRange: timeMatch, classType: ClassType.THEORY.code });
          }
        });
      }
    }
  }

  mergeTutorialStems(collected);
  return Array.from(collected.values()).map((item, idx) => finalizeDraft(idx, item, targetPercent));
}

function finalizeDraft(idx, item, targetPercent) {
  const hasTh = item.theoryDays.size > 0 || item.practicalDays.size === 0;
  const hasPr = item.practicalDays.size > 0;
  const thDays = Array.from(item.theoryDays).sort((a, b) => a - b);
  const prDays = Array.from(item.practicalDays).sort((a, b) => a - b);
  const seen = new Set();
  const dedupSlots = item.slots
    .filter((s) => {
      const k = `${s.dayOfWeek}|${s.timeRange}|${s.classType}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek || (a.timeRange || '').localeCompare(b.timeRange || ''));
  return {
    localId: idx + 1,
    code: item.code,
    name: item.name,
    instructor: item.instructor,
    hasTheory: hasTh,
    hasPractical: hasPr,
    scheduleDays: thDays.length ? thDays : hasTh ? [1, 3, 5] : [],
    practicalDays: prDays,
    timetableSlots: dedupSlots,
    targetPercent,
    colorHex: SubjectColorPalette[idx % SubjectColorPalette.length],
    selected: true,
  };
}
