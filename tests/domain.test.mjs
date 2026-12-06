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
import { extractTextFromPdfBytes, parseOcrBlocks, parseTimetableText, syncSlotsWithDays } from '../src/js/domain/timetableImporter.js';
import { CampusStore } from '../src/js/data/store.js';

test('AttendanceCalculator: practical vs theory status restrictions', () => {
  const th = statusesForClassType(ClassType.THEORY.code);
  const pr = statusesForClassType(ClassType.PRACTICAL.code);
  assert.equal(th.length, 5);
  assert.deepEqual(
    pr.map((s) => s.code),
    ['present', 'absent', 'cancelled']
  );
});

test('AttendanceCalculator: safe-to-skip, classes-needed, and 100% target SAFE', () => {
  const safe = projectTargetMetrics(9, 10, 80, 'class', 'classes');
  assert.equal(safe.percentage, 90);
  assert.equal(safe.safeToMiss, 1);
  assert.equal(safe.statusBand.key, StatusBand.SAFE.key);
  assert.equal(safe.guidanceText, 'Safe to skip 1 class');

  const hundred = projectTargetMetrics(10, 10, 100, 'class', 'classes');
  assert.equal(hundred.percentage, 100);
  assert.equal(hundred.statusBand.key, StatusBand.SAFE.key);

  const below = projectTargetMetrics(7, 10, 80, 'practical', 'practicals');
  assert.equal(below.percentage, 70);
  assert.equal(below.classesNeeded, 5);
  assert.equal(below.statusBand.key, StatusBand.WARNING.key);
  assert.equal(below.guidanceText, 'Attend next 5 practicals for 80%');

  const whatIf = simulateWhatIf({
    attendedCount: 8,
    conductedCount: 10,
    targetPercent: 75,
    attendMore: 2,
    missMore: 1,
    classType: ClassType.THEORY.code,
  });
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
  assert.equal(dayOfWeekMon1ToSun7('2026-12-06'), 7);
  assert.equal(isSunday('2026-12-06'), true);
  assert.equal(isSunday('2026-12-07'), false);
  const grid = buildSundayFirstMonthGrid(2026, 12);
  assert.equal(grid.length, 42);
});

test('HolidaySyncService: ICS parsing + regional merge', () => {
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
  const merged = mergeHolidays(parsed, wo, true);
  assert.ok(merged.some((h) => h.title === 'Independence Day'));
  assert.ok(merged.some((h) => h.title.includes('Nuakhai')));
});

test('TimetableImporter: FlateDecode PDF extraction & universal multi-format text parser', async () => {
  const sampleStream = Buffer.from('BT (MON Data Structures (Dr. Rao) LAB) Tj ET', 'latin1');
  const deflated = zlib.deflateSync(sampleStream);
  const fakePdf = Buffer.concat([
    Buffer.from('%PDF-1.4\n1 0 obj << /Filter /FlateDecode >>\nstream\n', 'latin1'),
    deflated,
    Buffer.from('\nendstream\nendobj\n%%EOF', 'latin1'),
  ]);
  const extracted = await extractTextFromPdfBytes(fakePdf);
  assert.ok(extracted.includes('Data Structures (Dr. Rao)'));

  const parsed = parseTimetableText(
    'MON CS101 - Data Structures\nTUE Data Structures Lab (Dr. Rao)\nMA102 | Linear Algebra | Prof. Sen | Tue Thu | Theory',
    75
  );
  assert.ok(parsed.some((d) => d.code === 'CS101'));
  assert.ok(parsed.some((d) => d.name.includes('Data Structures Lab') && d.hasPractical && !d.hasTheory));
  assert.ok(parsed.some((d) => d.code === 'MA102' && d.scheduleDays.includes(2) && d.scheduleDays.includes(4)));
});

test('ExportUtils CSV escaping', () => {
  assert.equal(escapeCsv('hello, "world"'), '"hello, ""world"""');
  const csv = buildAttendanceCsv(
    { name: 'Rohan', rollNumber: '018', semester: 'Semester 3' },
    [{ id: 1, code: 'CS201', name: 'Algorithms' }],
    [{ id: 10, subjectId: 1, date: '2026-12-01', classType: 'theory', status: 'present', note: 'Morning, lecture' }]
  );
  assert.ok(csv.includes('Rohan,018,Semester 3,2026-12-01,CS201,Algorithms,Theory,Present,"Morning, lecture"'));
});

test('CampusStore: zero preloaded accounts/subjects, quickMark updates in place, practical constraint', async () => {
  const store = new CampusStore();
  await store.init();
  assert.equal(store.getViewState().hasRegisteredAccounts, false);
  assert.equal(store.getViewState().user, null);

  await store.register({
    name: 'Rohan Das',
    email: 'rohan@college.edu',
    rollNumber: 'CS-2026-01',
    college: 'National Engineering College',
    semester: 'Semester 3',
    password: 'password123',
  });
  assert.equal(store.getViewState().activeSummaries.length, 0);

  store.upsertSubject({
    code: 'CS201',
    name: 'Data Structures',
    instructor: 'Dr. Rao',
    hasTheory: true,
    hasPractical: true,
    scheduleDays: [1, 3, 5],
    practicalDays: [2],
  });
  const subj = store.getViewState().subjects[0];
  store.quickMarkToday(subj, 'theory', 'absent');
  store.quickMarkToday(subj, 'theory', 'present');
  // Quick mark must update today's entry in-place rather than creating duplicate rows
  assert.equal(store.getViewState().logs.length, 1);
  assert.equal(store.getViewState().logs[0].status, 'present');

  // Practical rejects 'extra_class' -> sanitizes to 'present'
  store.upsertAttendanceLog({
    subjectId: subj.id,
    date: '2026-12-01',
    classType: 'practical',
    status: 'extra_class',
    note: 'Sanitize test',
  });
  const latest = store.getViewState().logs.find((l) => l.note === 'Sanitize test');
  assert.equal(latest.status, 'present');

  // Class Swap updates both scheduled subject (replaced) and replacing subject (+1 extra_class)
  store.upsertSubject({
    code: 'MA102',
    name: 'Linear Algebra',
    hasTheory: true,
    hasPractical: false,
    scheduleDays: [2, 4],
    baselineTheoryAttended: 4,
    baselineTheoryConducted: 5,
  });
  const ma = store.getViewState().subjects.find((s) => s.code === 'MA102');
  store.recordClassSwap({
    scheduledSubjectId: subj.id,
    replacingSubjectId: ma.id,
    date: '2026-12-04',
    note: 'Faculty swap',
  });
  const maSummary = store.getViewState().summaries.find((s) => s.subject.id === ma.id);
  // Baseline 4/5 + 1 extra attended = 5/6 = 83.33%
  assert.equal(maSummary.theoryMetrics.attendedCount, 5);
  assert.equal(maSummary.theoryMetrics.conductedCount, 6);

  // Editing scheduleDays must reconcile timetableSlots automatically
  store.upsertSubject({
    subjectId: ma.id,
    code: 'MA102',
    name: 'Linear Algebra',
    hasTheory: true,
    hasPractical: false,
    scheduleDays: [1, 5],
  });
  const updatedMa = store.getViewState().subjects.find((s) => s.id === ma.id);
  assert.deepEqual(
    updatedMa.timetableSlots.map((sl) => sl.dayOfWeek),
    [1, 5]
  );
});

test('TimetableImporter: skew-tolerant multi-semester photo OCR & batch filtering', () => {
  const boxes = [
    { text: 'THE PHARMACEUTICAL COLLEGE, BARPALI', left: 200, top: 5, right: 950, bottom: 25 },
    { text: 'DAY', left: 10, top: 40, right: 60, bottom: 62 },
    { text: 'Sem.', left: 70, top: 40, right: 125, bottom: 62 },
    { text: '10.00 - 11.00', left: 160, top: 42, right: 300, bottom: 64 },
    { text: '11.00 - 12.00', left: 340, top: 45, right: 480, bottom: 67 },
    { text: '12.00 - 01.00', left: 520, top: 48, right: 660, bottom: 70 },
    { text: '2.00 - 3.00', left: 720, top: 52, right: 850, bottom: 74 },
    { text: '4.00 - 5.00', left: 1040, top: 58, right: 1170, bottom: 80 },

    { text: '1st SEM', left: 70, top: 85, right: 130, bottom: 105 },
    { text: 'HAP-I (TCS) Gr-A, BL-IV / PI&AC (SMD) Gr-B, BL-VIII', left: 160, top: 88, right: 660, bottom: 110 },
    { text: 'MON', left: 10, top: 120, right: 60, bottom: 145 },
    { text: '2nd SEM', left: 70, top: 120, right: 130, bottom: 142 },
    { text: 'Patho (SNM)', left: 160, top: 122, right: 300, bottom: 144 },
    { text: 'Org. ChemTutorial(SMD)', left: 520, top: 128, right: 660, bottom: 150 },
    { text: 'Organic chem.I Gr-A (SMD) BL-VI / C.A.P Gr-B (SM) / SEMINAR-Gr C (TKB / SP)', left: 720, top: 134, right: 1170, bottom: 156 },
    { text: '7th SEM', left: 70, top: 155, right: 130, bottom: 177 },
    { text: 'Ind.Phcy-II (TKB)', left: 160, top: 157, right: 300, bottom: 179 },

    { text: '1st SEM', left: 70, top: 195, right: 130, bottom: 215 },
    { text: 'TUE', left: 10, top: 230, right: 60, bottom: 255 },
    { text: '2nd SEM', left: 70, top: 230, right: 130, bottom: 252 },
    { text: 'Org. Chem.I (SMD)', left: 340, top: 235, right: 480, bottom: 257 },
  ];

  const sem2GrA = parseOcrBlocks(boxes, 75, '2nd SEM', 'Gr-A');
  assert.ok(!sem2GrA.some((d) => /Ind\.Phcy|SEMINAR|C\.A\.P|SP\)/i.test(d.name)));
  const orgChem = sem2GrA.find((d) => /Chem/i.test(d.name));
  assert.ok(orgChem && orgChem.hasTheory && orgChem.hasPractical);
  assert.ok(orgChem.practicalDays.includes(1) && orgChem.scheduleDays.includes(2));

  const sem1GrA = parseOcrBlocks(boxes, 75, '1st SEM', 'Gr-A');
  assert.ok(sem1GrA.some((d) => /HAP/i.test(d.code) && d.practicalDays.includes(1)));
  assert.ok(!sem1GrA.some((d) => /PI&AC/i.test(d.name)));

  const synced = syncSlotsWithDays(orgChem.timetableSlots, true, [4], false, []);
  assert.deepEqual(synced.map((s) => s.dayOfWeek), [4]);
});
