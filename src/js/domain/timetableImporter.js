import { ClassType, SubjectColorPalette } from './models.js';

const TIME_RANGE_REGEX = /\b(\d{1,2}[:.]\d{2}\s*(?:to|-|–)\s*\d{1,2}[:.]\d{2}(?:\s*[AP]M)?)\b/i;
const IGNORE_NAMES = new Set([
  'BREAK', 'LUNCH', 'RECESS', 'LIBRARY', 'SELF STUDY', 'LIBRARY / SELF STUDY',
  'SEM', 'DAY', 'DATE', 'REF NO', 'TIMETABLE', 'TIME TABLE', 'INTERVAL',
]);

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

function deriveCode(name) {
  const explicit = name.toUpperCase().match(/^[A-Z]{2,5}[- ]?\d{2,4}/);
  if (explicit) return explicit[0].replace(/\s+/g, '');
  return name.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 8) || 'SUB';
}

function splitCodeAndName(raw) {
  const m = raw.trim().match(/^([A-Z]{2,6}[- ]?\d{2,4}[A-Z]?)\s*[-:]\s*(.+)$/i);
  if (m) return [m[1].toUpperCase().replace(/\s+/g, ''), m[2].trim()];
  return [deriveCode(raw), raw.trim()];
}

export async function extractWithGeminiVision(apiKey, mimeType, base64Data, targetPercent = 75.0) {
  const cleanKey = String(apiKey || '').trim();
  if (!cleanKey) throw new Error('Enter your free Gemini API key first.');

  const prompt = `Analyze this college timetable image/PDF and extract every taught academic subject (ignore Lunch/Break/Library/Recess).
Return ONLY valid JSON:
{
  "subjects": [
    {
      "code": "CS201",
      "name": "Full Subject Name",
      "instructor": "Faculty initials or name, or empty string",
      "hasTheory": true,
      "hasPractical": false,
      "slots": [{ "dayOfWeek": 1, "timeRange": "10:00 - 11:00", "classType": "theory" }]
    }
  ]
}
Rules: dayOfWeek 1=Mon..6=Sat, classType is "theory" or "practical". Merge repeated occurrences into one subject with all weekly slots.`;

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
    const name = String(item?.name || '').trim();
    if (!name || IGNORE_NAMES.has(name.toUpperCase())) continue;
    const code = String(item?.code || '').trim().toUpperCase() || deriveCode(name);
    const slots = (Array.isArray(item?.slots) ? item.slots : []).map((sl) => ({
      dayOfWeek: Math.max(1, Math.min(6, Number(sl.dayOfWeek) || 1)),
      timeRange: String(sl.timeRange || '').trim(),
      classType: String(sl.classType || '').toLowerCase() === 'practical' ? ClassType.PRACTICAL.code : ClassType.THEORY.code,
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
  const subjectFacultyRegex = /([A-Za-z][A-Za-z0-9.&/\-\s]{1,36}?)\s*\(([A-Za-z][A-Za-z.\s/]{1,20})\)/g;
  const codeDashNameRegex = /\b([A-Z]{2,6}[- ]?\d{2,4}[A-Z]?)\s*[-:]\s*([A-Za-z][A-Za-z0-9\s&/.-]{2,36})/g;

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
        if (IGNORE_NAMES.has(name.toUpperCase())) continue;
        const instructor = parts[2] || '';
        const rowDays = detectDays((parts[3] || '').toUpperCase());
        const days = rowDays.length ? rowDays : [1, 3, 5];
        const typeCol = (parts[4] || '').toUpperCase();
        const timeCol = (parts[5] || '').trim();
        const hasPr = typeCol.includes('LAB') || typeCol.includes('PRACT');
        const hasTh = typeCol.includes('THEORY') || !hasPr;
        let entry = collected.get(code);
        if (!entry) {
          entry = { code, name, instructor, theoryDays: new Set(), practicalDays: new Set(), slots: [] };
          collected.set(code, entry);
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
    const timeMatch = (line.match(TIME_RANGE_REGEX)?.[0] || '').replace(/\s+/g, ' ').trim();
    const lineForSubjects = timeMatch ? line.replace(timeMatch, ' ') : line;
    const isLabHint =
      upper.includes('LAB') || upper.includes('PRACTICAL') || upper.includes('PRACT') || upper.includes('WORKSHOP');

    let matchedAny = false;
    for (const match of lineForSubjects.matchAll(subjectFacultyRegex)) {
      const rawSubj = match[1].trim().replace(/\s+/g, ' ');
      const faculty = match[2].trim();
      if (rawSubj.length < 2 || IGNORE_NAMES.has(rawSubj.toUpperCase())) continue;
      const [cleanCode, cleanName] = splitCodeAndName(rawSubj);
      let entry = collected.get(cleanCode);
      if (!entry) {
        entry = { code: cleanCode, name: cleanName, instructor: faculty, theoryDays: new Set(), practicalDays: new Set(), slots: [] };
        collected.set(cleanCode, entry);
      }
      const daysToAdd = lineDays.length ? lineDays : [currentDay];
      daysToAdd.forEach((d) => {
        if (isLabHint) {
          entry.practicalDays.add(d);
          entry.slots.push({ dayOfWeek: d, timeRange: timeMatch, classType: ClassType.PRACTICAL.code });
        } else {
          entry.theoryDays.add(d);
          entry.slots.push({ dayOfWeek: d, timeRange: timeMatch, classType: ClassType.THEORY.code });
        }
      });
      matchedAny = true;
    }

    if (!matchedAny) {
      for (const match of lineForSubjects.matchAll(codeDashNameRegex)) {
        const rawCode = match[1].trim().toUpperCase().replace(/\s+/g, '');
        const rawName = match[2].trim().replace(/\s+/g, ' ');
        if (IGNORE_NAMES.has(rawName.toUpperCase())) continue;
        let entry = collected.get(rawCode);
        if (!entry) {
          entry = { code: rawCode, name: rawName, instructor: '', theoryDays: new Set(), practicalDays: new Set(), slots: [] };
          collected.set(rawCode, entry);
        }
        const daysToUse = lineDays.length ? lineDays : [currentDay];
        daysToUse.forEach((d) => {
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

  return Array.from(collected.values()).map((item, idx) => {
    const hasTh = item.theoryDays.size > 0 || item.practicalDays.size === 0;
    const hasPr = item.practicalDays.size > 0;
    const seenSlots = new Set();
    const dedupSlots = item.slots.filter((s) => {
      const k = `${s.dayOfWeek}|${s.timeRange}|${s.classType}`;
      if (seenSlots.has(k)) return false;
      seenSlots.add(k);
      return true;
    });
    return {
      localId: idx + 1,
      code: item.code,
      name: item.name,
      instructor: item.instructor,
      hasTheory: hasTh,
      hasPractical: hasPr,
      scheduleDays: item.theoryDays.size ? Array.from(item.theoryDays).sort((a, b) => a - b) : hasTh ? [1, 3, 5] : [],
      practicalDays: Array.from(item.practicalDays).sort((a, b) => a - b),
      timetableSlots: dedupSlots,
      targetPercent,
      colorHex: SubjectColorPalette[idx % SubjectColorPalette.length],
      selected: true,
    };
  });
}
