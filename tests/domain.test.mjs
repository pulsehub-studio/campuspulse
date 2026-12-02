import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';

import {
  calculateMetrics,
  calculateStreak,
  normalizeTargetPercent,
  projectTargetMetrics,
  simulateWhatIf,
} from '../src/js/domain/attendanceCalculator.js';
import {
  buildSundayFirstMonthGrid,
  dayOfWeekMon1ToSun7,
  isValidIsoDate,
  parseIsoDate,
} from '../src/js/domain/dateUtils.js';
import { buildAttendanceCsv, escapeCsv } from '../src/js/domain/exportUtils.js';
import { isSunday, mergeHolidays, parseIcsHolidays, westernOdishaLocalHolidays } from '../src/js/domain/holidaySyncService.js';
import { AttendanceStatus, ClassType, StatusBand, statusesForClassType } from '../src/js/domain/models.js';
import {
  CollegeSemester,
  PracticalGroup,
  buildCollegePreset,
  extractTextFromPdfBytes,
  parseTimetableText,
} from '../src/js/domain/timetableImporter.js';
import { CampusStore, DEMO_EMAIL, DEMO_PASSWORD } from '../src/js/data/store.js';

test('AttendanceCalculator: practical vs theory status restrictions', () => {
  const th = statusesForClassType(ClassType.THEORY.code);
  const pr = statusesForClassType(ClassType.PRACTICAL.code);
  assert.equal(th.length, 5);
  assert.deepEqual(
    pr.map((s) => s.code),
    ['present', 'absent', 'cancelled']
  );
});

test('AttendanceCalculator: safe-to-skip and classes-needed exact math', () => {
  // 9 attended out of 10 conducted with 80% target -> 90%, safe to skip floor((90000 - 80000)/8000) = 1 class
  const safe = projectTargetMetrics(9, 10, 80, 'class', 'classes');
  assert.equal(safe.percentage, 90);
  assert.equal(safe.safeToMiss, 1);
  assert.equal(safe.statusBand.key, StatusBand.SAFE.key);
  assert.equal(safe.guidanceText, 'Safe to skip 1 class');

  // 7 attended out of 10 conducted with 80% target -> need ceil((80000 - 70000)/2000) = 5 classes
  const below = projectTargetMetrics(7, 10, 80, 'practical', 'practicals');
  assert.equal(below.percentage, 70);
  assert.equal(below.classesNeeded, 5);
  assert.equal(below.statusBand.key, StatusBand.WARNING.key);
  assert.equal(below.guidanceText, 'Attend next 5 practicals for 80%');

  // What-If simulator
  const whatIf = simulateWhatIf({
    attendedCount: 8,
    conductedCount: 10,
    targetPercent: 75,
    attendMore: 2,
    missMore: 1,
    classType: ClassType.THEORY.code,
  });
  // 10 / 13 = 76.92% -> safeToMiss = 0 -> BORDERLINE
  assert.equal(whatIf.attendedCount, 10);
  assert.equal(whatIf.conductedCount, 13);
  assert.equal(whatIf.statusBand.key, StatusBand.BORDERLINE.key);
});

test('AttendanceCalculator: cancelled and replaced excluded from denominator', () => {
  const logs = [
    { id: 1, date: '2026-12-01', classType: 'theory', status: AttendanceStatus.PRESENT.code },
    { id: 2, date: '2026-12-02', classType: 'theory', status: AttendanceStatus.CANCELLED.code },
    { id: 3, date: '2026-12-03', classType: 'theory', status: AttendanceStatus.REPLACED.code },
    { id: 4, date: '2026-12-04', classType: 'theory', status: AttendanceStatus.EXTRA_CLASS.code },
  ];
  const m = calculateMetrics(logs, 75, ClassType.THEORY.code);
  assert.equal(m.attendedCount, 2);
  assert.equal(m.conductedCount, 2);
  assert.equal(m.percentage, 100);
  const streak = calculateStreak(logs);
  assert.equal(streak.currentStreak, 2);
  assert.equal(normalizeTargetPercent(150), 100);
});

test('DateUtils & Sunday holidays', () => {
  assert.equal(isValidIsoDate('2026-02-29'), false);
  assert.equal(isValidIsoDate('2026-12-06'), true);
  assert.deepEqual(parseIsoDate('2026-12-06'), { year: 2026, month: 12, day: 6 });
  assert.equal(dayOfWeekMon1ToSun7('2026-12-06'), 7); // Sunday
  assert.equal(isSunday('2026-12-06'), true);
  assert.equal(isSunday('2026-12-07'), false);
  const grid = buildSundayFirstMonthGrid(2026, 12);
  assert.equal(grid.length, 42);
});

test('HolidaySyncService: ICS parsing + Western Odisha merge', () => {
  const ics = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'DTSTART;VALUE=DATE:20260815',
    'SUMMARY:Independence Day',
    'DESCRIPTION:Public holiday',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const parsed = parseIcsHolidays(ics, 1, true, 2025, 2027);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].date, '2026-08-15');
  assert.equal(parsed[0].kind, 'national');

  const wo = westernOdishaLocalHolidays(1);
  assert.ok(wo.some((h) => h.title.includes('Nuakhai')));
  assert.ok(wo.some((h) => h.title.includes('Sital Sasthi')));

  const merged = mergeHolidays(parsed, wo, true);
  assert.ok(merged.some((h) => h.title === 'Independence Day'));
  assert.ok(merged.some((h) => h.title.includes('Nuakhai')));
});

test('TimetableImporter: college presets, FlateDecode PDF extraction & parser', async () => {
  const sem2 = buildCollegePreset(CollegeSemester.SEM_2.code, PracticalGroup.GR_B.code, 75);
  assert.equal(sem2.length, 7);
  const sampleStream = Buffer.from('BT (MON Patho (SNM) Organic Chem (SMD) LAB) Tj ET', 'latin1');
  const deflated = zlib.deflateSync(sampleStream);
  const fakePdf = Buffer.concat([
    Buffer.from('%PDF-1.4\n1 0 obj << /Filter /FlateDecode >>\nstream\n', 'latin1'),
    deflated,
    Buffer.from('\nendstream\nendobj\n%%EOF', 'latin1'),
  ]);
  const extracted = await extractTextFromPdfBytes(fakePdf);
  assert.ok(extracted.includes('Patho (SNM)'));

  const parsed = parseTimetableText(extracted, 80);
  assert.ok(parsed.length >= 1);
});

test('ExportUtils CSV escaping', () => {
  assert.equal(escapeCsv('hello, "world"'), '"hello, ""world"""');
  const csv = buildAttendanceCsv(
    { name: 'Aarav', rollNumber: '018', semester: '2nd SEM' },
    [{ id: 1, code: 'PATHO', name: 'Pathophysiology' }],
    [{ id: 10, subjectId: 1, date: '2026-12-01', classType: 'theory', status: 'present', note: 'Morning, 1st hr' }]
  );
  assert.ok(csv.includes('Aarav,018,2nd SEM,2026-12-01,PATHO,Pathophysiology,Theory,Present,"Morning, 1st hr"'));
});

test('CampusStore: demo login, practical log constraint & timetable import', async () => {
  const store = new CampusStore();
  await store.init();
  const user = await store.login(DEMO_EMAIL, DEMO_PASSWORD, true);
  assert.equal(user.email, DEMO_EMAIL);
  const st = store.getViewState();
  assert.equal(st.activeSummaries.length, 5);
  assert.ok(st.holidays.length > 20);

  // Practical rejects 'extra_class' -> falls back to 'present'
  const hap = st.subjects.find((s) => s.code === 'HAP-II');
  store.upsertAttendanceLog({
    subjectId: hap.id,
    date: '2026-12-01',
    classType: ClassType.PRACTICAL.code,
    status: AttendanceStatus.EXTRA_CLASS.code,
    note: 'Sanitize test',
  });
  const latest = store.getViewState().logs.find((l) => l.note === 'Sanitize test');
  assert.equal(latest.status, AttendanceStatus.PRESENT.code);
});
