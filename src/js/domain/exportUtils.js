import { normalizeTargetPercent } from './attendanceCalculator.js';
import { dayOfWeekMon1ToSun7, isValidIsoDate, nowIsoTimestamp } from './dateUtils.js';
import {
  AttendanceStatus,
  ClassType,
  SubjectColorPalette,
  classTypeFromCode,
  holidayKindFromCode,
  holidayRegionFromCode,
  statusFromCode,
} from './models.js';
import { syncSlotsWithDays } from './timetableImporter.js';

export function escapeCsv(value) {
  const s = String(value ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildAttendanceCsv(user, subjects, logs) {
  const subjectsById = new Map(subjects.map((s) => [s.id, s]));
  const sortedLogs = [...logs].sort((a, b) => b.date.localeCompare(a.date) || Number(b.id) - Number(a.id));
  const lines = ['Student,Roll Number,Semester,Date,Subject Code,Subject Name,Type,Status,Note'];
  for (const log of sortedLogs) {
    const subject = subjectsById.get(log.subjectId);
    if (!subject) continue;
    const typeLabel = classTypeFromCode(log.classType).label;
    const statusLabel = statusFromCode(log.status).label;
    const row = [
      user.name,
      user.rollNumber,
      user.semester,
      log.date,
      subject.code,
      subject.name,
      typeLabel,
      statusLabel,
      log.note,
    ]
      .map(escapeCsv)
      .join(',');
    lines.push(row);
  }
  return lines.join('\n') + '\n';
}

export function buildAppRecordJson(user, subjects, logs, holidays = [], appVersion = '2.7.0') {
  const subjectsById = new Map(subjects.map((s) => [s.id, s]));
  const payload = {
    schema: 'campuspulse-record-v1',
    exportedAt: nowIsoTimestamp(),
    appVersion,
    student: {
      name: user.name || '',
      rollNumber: user.rollNumber || '',
      semester: user.semester || '',
      college: user.college || '',
    },
    subjects: subjects.map((s) => ({
      code: s.code,
      name: s.name,
      instructor: s.instructor || '',
      targetPercent: s.targetPercent ?? 75,
      colorHex: s.colorHex || '#4F46E5',
      hasTheory: Boolean(s.hasTheory),
      hasPractical: Boolean(s.hasPractical),
      scheduleDays: Array.isArray(s.scheduleDays) ? s.scheduleDays : [],
      practicalDays: Array.isArray(s.practicalDays) ? s.practicalDays : [],
      timetableSlots: Array.isArray(s.timetableSlots) ? s.timetableSlots : [],
      baselineTheoryAttended: Number(s.baselineTheoryAttended) || 0,
      baselineTheoryConducted: Number(s.baselineTheoryConducted) || 0,
      baselinePracticalAttended: Number(s.baselinePracticalAttended) || 0,
      baselinePracticalConducted: Number(s.baselinePracticalConducted) || 0,
      isArchived: Boolean(s.isArchived),
    })),
    logs: logs
      .map((l) => {
        const sub = subjectsById.get(l.subjectId);
        if (!sub) return null;
        return {
          subjectCode: sub.code,
          subjectName: sub.name,
          date: l.date,
          classType: l.classType,
          status: l.status,
          note: l.note || '',
        };
      })
      .filter(Boolean),
    holidays: holidays.map((h) => ({
      date: h.date,
      title: h.title,
      kind: h.kind || 'custom',
      isCustom: Boolean(h.isCustom),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function parseRecordRoot(root, { allowEmpty = false } = {}) {
  const rawSubs = Array.isArray(root?.subjects) ? root.subjects : [];
  const rawLogs = Array.isArray(root?.logs) ? root.logs : [];
  const rawHols = Array.isArray(root?.holidays) ? root.holidays : [];

  const subjects = rawSubs
    .map((item, idx) => {
      const name = String(item?.name || '').trim();
      if (!name) return null;
      const code =
        String(item?.code || '').trim().toUpperCase() ||
        name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) ||
        `SUB${idx + 1}`;
      const thDays = Array.isArray(item?.scheduleDays)
        ? Array.from(new Set(item.scheduleDays.map(Number).filter((d) => d >= 1 && d <= 6))).sort((a, b) => a - b)
        : [1, 3, 5];
      const prDays = Array.isArray(item?.practicalDays)
        ? Array.from(new Set(item.practicalDays.map(Number).filter((d) => d >= 1 && d <= 6))).sort((a, b) => a - b)
        : [];
      const slots = Array.isArray(item?.timetableSlots)
        ? item.timetableSlots
            .map((sl) => {
              const d = Number(sl.dayOfWeek ?? sl.d);
              if (!Number.isFinite(d)) return null;
              return {
                dayOfWeek: Math.max(1, Math.min(6, d)),
                timeRange: String(sl.timeRange ?? sl.t ?? '').trim(),
                classType: classTypeFromCode(sl.classType ?? sl.c ?? 'theory').code,
                room: String(sl.room ?? sl.r ?? '').trim(),
              };
            })
            .filter(Boolean)
        : [];
      const hasPr = typeof item?.hasPractical === 'boolean' ? item.hasPractical : prDays.length > 0;
      const hasTh = typeof item?.hasTheory === 'boolean' ? item.hasTheory : !hasPr || thDays.length > 0;
      return {
        code,
        name,
        instructor: String(item?.instructor || '').trim(),
        targetPercent: normalizeTargetPercent(item?.targetPercent ?? 75),
        colorHex: String(item?.colorHex || '').trim() || SubjectColorPalette[idx % SubjectColorPalette.length],
        hasTheory: hasTh,
        hasPractical: hasPr,
        scheduleDays: hasTh ? thDays : [],
        practicalDays: hasPr ? prDays : [],
        timetableSlots: syncSlotsWithDays(slots, hasTh, hasTh ? thDays : [], hasPr, hasPr ? prDays : []),
        baselineTheoryAttended: Math.max(0, Number(item?.baselineTheoryAttended) || 0),
        baselineTheoryConducted: Math.max(0, Number(item?.baselineTheoryConducted) || 0),
        baselinePracticalAttended: Math.max(0, Number(item?.baselinePracticalAttended) || 0),
        baselinePracticalConducted: Math.max(0, Number(item?.baselinePracticalConducted) || 0),
        isArchived: Boolean(item?.isArchived),
      };
    })
    .filter(Boolean);

  const logs = rawLogs
    .map((l) => {
      const subjectCode = String(l?.subjectCode || '').trim().toUpperCase();
      const subjectName = String(l?.subjectName || '').trim();
      const date = String(l?.date || '').trim();
      if ((!subjectCode && !subjectName) || !isValidIsoDate(date)) return null;
      const cType = classTypeFromCode(l?.classType || 'theory').code;
      let st = statusFromCode(l?.status || 'present').code;
      if (cType === ClassType.PRACTICAL.code && st === AttendanceStatus.EXTRA_CLASS.code) {
        st = AttendanceStatus.PRESENT.code;
      }
      return {
        subjectCode,
        subjectName,
        date,
        classType: cType,
        status: st,
        note: String(l?.note || '').trim(),
      };
    })
    .filter(Boolean);

  const holidays = rawHols
    .map((h) => {
      const date = String(h?.date || '').trim();
      const title = String(h?.title || '').trim();
      if (!isValidIsoDate(date) || !title) return null;
      return {
        date,
        title,
        kind: holidayKindFromCode(h?.kind || 'custom').code,
        isCustom: typeof h?.isCustom === 'boolean' ? h.isCustom : true,
      };
    })
    .filter(Boolean);

  if (!allowEmpty && !subjects.length && !logs.length) {
    throw new Error('No subjects or attendance logs found in record file.');
  }
  return { schema: root?.schema || 'campuspulse-record-v1', subjects, logs, holidays };
}

export function buildAccountBackupPayloadJson(rawUser, subjects, logs, holidays = [], appVersion = '2.7.0') {
  const recordObj = JSON.parse(buildAppRecordJson(rawUser, subjects, logs, holidays, appVersion));
  return JSON.stringify(
    {
      schema: 'campuspulse-account-payload-v1',
      exportedAt: nowIsoTimestamp(),
      account: {
        name: rawUser.name,
        email: rawUser.email,
        rollNumber: rawUser.rollNumber || '',
        college: rawUser.college || '',
        semester: rawUser.semester || 'Semester 1',
        defaultTargetPercent: normalizeTargetPercent(rawUser.defaultTargetPercent ?? 75),
        holidayRegion: holidayRegionFromCode(rawUser.holidayRegion).code,
        includeLocalHolidays: rawUser.includeLocalHolidays !== false,
        passwordSalt: rawUser.passwordSalt,
        passwordHash: rawUser.passwordHash,
      },
      record: recordObj,
    },
    null,
    2
  );
}

export function parseAccountBackupPayload(decryptedJson) {
  const trimmed = String(decryptedJson || '').trim().replace(/^\uFEFF/, '');
  const root = JSON.parse(trimmed);
  const acc = root?.account;
  if (!acc) throw new Error('Backup is missing account credentials.');
  const email = String(acc.email || '').trim().toLowerCase();
  const name = String(acc.name || '').trim();
  const passwordSalt = String(acc.passwordSalt || '').trim();
  const passwordHash = String(acc.passwordHash || '').trim();
  if (!email || !name || !passwordSalt || !passwordHash) {
    throw new Error('Backup account credentials are incomplete.');
  }
  const account = {
    name,
    email,
    rollNumber: String(acc.rollNumber || '').trim(),
    college: String(acc.college || '').trim(),
    semester: String(acc.semester || '').trim() || 'Semester 1',
    defaultTargetPercent: normalizeTargetPercent(acc.defaultTargetPercent ?? 75),
    holidayRegion: holidayRegionFromCode(acc.holidayRegion).code,
    includeLocalHolidays: typeof acc.includeLocalHolidays === 'boolean' ? acc.includeLocalHolidays : true,
    passwordSalt,
    passwordHash,
  };
  const recRoot = root?.record;
  if (!recRoot) throw new Error('Backup is missing record data.');
  return {
    account,
    record: parseRecordRoot(recRoot, { allowEmpty: true }),
  };
}

export function parseRecordInput(rawText) {
  const trimmed = String(rawText || '').trim().replace(/^\uFEFF/, '');
  if (!trimmed) throw new Error('Selected file is empty.');

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return parseRecordRoot(JSON.parse(trimmed), { allowEmpty: false });
  }

  // Fallback CSV import for older CampusPulse CSV spreadsheets
  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) throw new Error('CSV file contains no attendance rows.');
  const subMap = new Map();
  const logs = [];
  for (const line of lines.slice(1)) {
    const cols = parseCsvLine(line);
    if (cols.length < 8) continue;
    const date = cols[3].trim();
    const code = cols[4].trim().toUpperCase();
    const name = cols[5].trim();
    const typeStr = cols[6].trim().toLowerCase();
    const statusStr = cols[7].trim();
    const note = (cols[8] || '').trim();
    if (!isValidIsoDate(date) || (!code && !name)) continue;

    const key = code || name.toUpperCase();
    const cType = typeStr.includes('pract') ? ClassType.PRACTICAL.code : ClassType.THEORY.code;
    const dow = dayOfWeekMon1ToSun7(date);
    const validDow = dow >= 1 && dow <= 6 ? dow : null;
    if (!subMap.has(key)) {
      subMap.set(key, {
        code: code || name.slice(0, 8).toUpperCase(),
        name: name || code,
        instructor: '',
        targetPercent: 75,
        colorHex: SubjectColorPalette[subMap.size % SubjectColorPalette.length],
        hasTheory: cType === ClassType.THEORY.code,
        hasPractical: cType === ClassType.PRACTICAL.code,
        scheduleDays: cType === ClassType.THEORY.code && validDow ? [validDow] : [],
        practicalDays: cType === ClassType.PRACTICAL.code && validDow ? [validDow] : [],
        timetableSlots: [],
        baselineTheoryAttended: 0,
        baselineTheoryConducted: 0,
        baselinePracticalAttended: 0,
        baselinePracticalConducted: 0,
        isArchived: false,
      });
    } else {
      const ex = subMap.get(key);
      if (cType === ClassType.THEORY.code) {
        ex.hasTheory = true;
        if (validDow && !ex.scheduleDays.includes(validDow)) {
          ex.scheduleDays = [...ex.scheduleDays, validDow].sort((a, b) => a - b);
        }
      } else {
        ex.hasPractical = true;
        if (validDow && !ex.practicalDays.includes(validDow)) {
          ex.practicalDays = [...ex.practicalDays, validDow].sort((a, b) => a - b);
        }
      }
    }
    if (statusStr) {
      const low = statusStr.toLowerCase();
      let st = AttendanceStatus.PRESENT.code;
      if (low.includes('abs')) st = AttendanceStatus.ABSENT.code;
      else if (low.includes('cancel')) st = AttendanceStatus.CANCELLED.code;
      else if (low.includes('replac')) st = AttendanceStatus.REPLACED.code;
      else if (low.includes('extra')) st = cType === ClassType.PRACTICAL.code ? AttendanceStatus.PRESENT.code : AttendanceStatus.EXTRA_CLASS.code;
      logs.push({ subjectCode: key, subjectName: name, date, classType: cType, status: st, note });
    }
  }
  const subjects = Array.from(subMap.values());
  if (!subjects.length && !logs.length) throw new Error('Could not recognize CampusPulse CSV columns.');
  return { schema: 'campuspulse-csv-import', subjects, logs, holidays: [] };
}
