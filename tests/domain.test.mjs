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
import { isEncryptedBackup } from '../src/js/domain/accountBackup.js';
import { buildAppRecordJson, buildAttendanceCsv, escapeCsv, parseRecordInput } from '../src/js/domain/exportUtils.js';
import { isSunday, mergeHolidays, parseIcsHolidays, westernOdishaLocalHolidays } from '../src/js/domain/holidaySyncService.js';
import { AttendanceStatus, ClassType, StatusBand, statusesForClassType } from '../src/js/domain/models.js';
import { syncSlotsWithDays } from '../src/js/domain/timetableImporter.js';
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

test('Timetable slots sync cleanly with manual weekday and timing overrides', () => {
  const initial = syncSlotsWithDays([], true, [1, 3, 5], true, [2], '10:00 - 11:00', '02:00 - 05:00');
  assert.equal(initial.length, 4);
  assert.ok(initial.some((s) => s.dayOfWeek === 1 && s.classType === 'theory' && s.timeRange === '10:00 - 11:00'));
  assert.ok(initial.some((s) => s.dayOfWeek === 2 && s.classType === 'practical' && s.timeRange === '02:00 - 05:00'));

  const updated = syncSlotsWithDays(initial, true, [4, 6], false, []);
  assert.deepEqual(
    updated.map((s) => s.dayOfWeek),
    [4, 6]
  );
  assert.ok(updated.every((s) => s.classType === 'theory' && s.timeRange === '10:00 - 11:00'));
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

  // App Record export -> parse -> importSubjectsOnly & replace_all round-trip
  const recordJson = store.buildRecordExport('2.5.0');
  const parsedRec = parseRecordInput(recordJson);
  assert.equal(parsedRec.subjects.length, 2);
  assert.ok(parsedRec.logs.length >= 2);

  store.clearWorkspace();
  assert.equal(store.getViewState().subjects.length, 0);
  const res = store.importAppRecord(parsedRec, 'replace_all');
  assert.equal(res.subjects, 2);
  assert.equal(store.getViewState().subjects.length, 2);
  assert.ok(store.getViewState().logs.length >= 2);

  // Also test parseRecordInput supporting legacy CSV format
  const csvRec = parseRecordInput(buildAttendanceCsv(store.getViewState().user, store.getViewState().subjects, store.getViewState().logs));
  assert.ok(csvRec.subjects.length >= 1);
  assert.ok(csvRec.logs.length >= 2);

  // Practical-only CSV with blank status must not inject phantom [1, 3, 5] days or fake Present logs
  const prCsv = [
    'Student Name,Roll Number,Semester,Date,Subject Code,Subject Name,Session Type,Status,Note',
    'Rohan,CS01,Sem 3,2026-12-03,CS205L,DSA Lab,Practical,,Batch A',
  ].join('\n');
  const prRec = parseRecordInput(prCsv);
  assert.equal(prRec.subjects.length, 1);
  assert.equal(prRec.subjects[0].hasTheory, false);
  assert.equal(prRec.subjects[0].hasPractical, true);
  assert.deepEqual(prRec.subjects[0].scheduleDays, []);
  assert.deepEqual(prRec.subjects[0].practicalDays, [4]);
  assert.equal(prRec.logs.length, 0);

  // Editing subject with empty practicalDays must NOT copy scheduleDays into practicalDays
  store.upsertSubject({
    code: 'PR99',
    name: 'Embedded Lab',
    hasTheory: true,
    hasPractical: true,
    scheduleDays: [1, 3],
    practicalDays: [],
  });
  const pr99 = store.getViewState().subjects.find((s) => s.code === 'PR99');
  assert.deepEqual(pr99.practicalDays, []);

  // Encrypted Account Backup (.cpbackup): lock with password -> verify ciphertext -> restore into a fresh store -> log back in!
  const backupBlob = await store.exportEncryptedAccountBackup('password123', '2.7.0');
  assert.equal(isEncryptedBackup(backupBlob), true);
  assert.equal(backupBlob.includes('rohan@college.edu'), false);

  await assert.rejects(() => store.exportEncryptedAccountBackup('wrongpass', '2.7.0'));

  const freshStore = new CampusStore();
  await freshStore.init();
  assert.equal(freshStore.getViewState().hasRegisteredAccounts, false);

  await assert.rejects(() => freshStore.restoreEncryptedAccountBackup(backupBlob, 'wrongpass'));

  const restoredUser = await freshStore.restoreEncryptedAccountBackup(backupBlob, 'password123', true);
  assert.equal(restoredUser.email, 'rohan@college.edu');
  assert.equal(freshStore.getViewState().subjects.length, 3);
  assert.ok(freshStore.getViewState().logs.length >= 2);

  // Signing out and logging back in with the original ID & password must work seamlessly
  freshStore.logout();
  assert.equal(freshStore.getViewState().user, null);
  const relogged = await freshStore.login('rohan@college.edu', 'password123', true);
  assert.equal(relogged.email, 'rohan@college.edu');
});

test('CampusStore cloud signUp, cross-device login & automatic workspace sync', async () => {
  const cloudDb = new Map();
  let pushCount = 0;
  const mockCloud = {
    async signUp({ email }) {
      return { userId: 'cloud-uid-1', email, accessToken: 'tok-1', refreshToken: 'ref-1' };
    },
    async signIn(email, password) {
      if (password && password !== 'password123') {
        throw new Error('Incorrect password.');
      }
      return { userId: 'cloud-uid-1', email, accessToken: 'tok-2', refreshToken: 'ref-2' };
    },
    async refreshSession() {
      return { userId: 'cloud-uid-1', accessToken: 'tok-3', refreshToken: 'ref-3' };
    },
    async updatePassword() {},
    async fetchWorkspace(_tok, uid) {
      return cloudDb.get(uid) || null;
    },
    async pushWorkspace({ cloudUserId, user, subjects, logs, holidays }) {
      pushCount++;
      cloudDb.set(cloudUserId, {
        userId: cloudUserId,
        email: user.email,
        name: user.name,
        rollNumber: user.rollNumber,
        college: user.college,
        semester: user.semester,
        defaultTargetPercent: user.defaultTargetPercent,
        holidayRegion: user.holidayRegion,
        includeLocalHolidays: user.includeLocalHolidays,
        record: {
          schema: 'campuspulse-record-v1',
          subjects: subjects.map((s) => ({ ...s })),
          logs: logs.map((l) => ({
            subjectCode: subjects.find((s) => s.id === l.subjectId)?.code || '',
            subjectName: subjects.find((s) => s.id === l.subjectId)?.name || '',
            date: l.date,
            classType: l.classType,
            status: l.status,
            note: l.note,
          })),
          holidays: holidays.filter((h) => h.isCustom),
        },
        updatedAt: '2026-12-09T12:00:00Z',
      });
    },
  };

  // Device 1: Register and add subject
  const dev1 = new CampusStore(undefined, { enableCloud: true, cloudClient: mockCloud });
  await dev1.init();
  await dev1.register({
    name: 'Premjit',
    email: 'student@college.edu',
    semester: 'Semester 7',
    password: 'password123',
  });
  dev1.upsertSubject({
    code: 'BP701T',
    name: 'Instrumental Methods of Analysis',
    hasTheory: true,
    hasPractical: false,
    scheduleDays: [1, 2, 3, 4],
  });
  await dev1._pushWorkspaceDirect(dev1.getViewState().user.id);
  assert.ok(pushCount >= 2);
  assert.equal(cloudDb.get('cloud-uid-1').record.subjects.length, 1);

  // Device 2 (fresh browser / reinstalled APK): Sign in with exact same ID & password -> gets profile & subjects automatically!
  const dev2 = new CampusStore(undefined, { enableCloud: true, cloudClient: mockCloud });
  await dev2.init();
  const logged = await dev2.login('student@college.edu', 'password123', true);
  assert.equal(logged.name, 'Premjit');
  assert.equal(dev2.getViewState().isCloudConnected, true);
  assert.equal(dev2.getViewState().subjects.length, 1);
  assert.equal(dev2.getViewState().subjects[0].code, 'BP701T');

  // Add deleteAccount mock and verify wrong password blocks deletion while valid password wipes both cloud & local state
  let deletedCloudUid = null;
  mockCloud.deleteAccount = async ({ cloudUserId }) => {
    deletedCloudUid = cloudUserId;
    cloudDb.delete(cloudUserId);
    return { fullAuthDeleted: true };
  };
  await assert.rejects(() => dev2.deleteAccount('wrongpass'), /Incorrect password/);
  assert.ok(dev2.getViewState().user);

  await dev2.deleteAccount('password123');
  assert.equal(deletedCloudUid, 'cloud-uid-1');
  assert.equal(cloudDb.has('cloud-uid-1'), false);
  assert.equal(dev2.getViewState().user, null);
  assert.equal(dev2.getViewState().hasRegisteredAccounts, false);
});
