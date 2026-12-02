import {
  calculateMetrics,
  calculateStreak,
  normalizeTargetPercent,
  projectTargetMetrics,
} from '../domain/attendanceCalculator.js';
import { addDays, dayOfWeekMon1ToSun7, nowIsoTimestamp, todayIso } from '../domain/dateUtils.js';
import { buildAttendanceCsv } from '../domain/exportUtils.js';
import { fetchHolidays, isSunday, westernOdishaLocalHolidays } from '../domain/holidaySyncService.js';
import {
  AttendanceStatus,
  ClassType,
  HolidayRegion,
  holidayKindFromCode,
  holidayRegionFromCode,
  statusesForClassType,
} from '../domain/models.js';
import { generateSalt, hashPassword, verifyPassword } from '../domain/passwordHasher.js';
import { CollegeSemester, PracticalGroup, buildCollegePreset } from '../domain/timetableImporter.js';

const STORAGE_KEY = 'campuspulse_web_db_v2';
const SESSION_KEY = 'campuspulse_web_session_v2';

export const DEMO_EMAIL = 'alex@campus.edu';
export const DEMO_PASSWORD = 'student123';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

function getStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    // Fallback
  }
  return createMemoryStorage();
}

function createEmptyDb() {
  return {
    nextId: 1,
    users: [],
    subjects: [],
    logs: [],
    holidays: [],
  };
}

export class CampusStore {
  constructor(storage = getStorage()) {
    this.storage = storage;
    this.listeners = new Set();
    this.db = this._loadDb();
    this.state = {
      initialized: false,
      user: null,
      subjects: [],
      logs: [],
      holidays: [],
      isSyncingHolidays: false,
      toast: null,
    };
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _notify() {
    for (const fn of this.listeners) fn(this.getViewState());
  }

  _loadDb() {
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return createEmptyDb();
      const parsed = JSON.parse(raw);
      return {
        nextId: Number(parsed.nextId) || 1,
        users: Array.isArray(parsed.users) ? parsed.users : [],
        subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [],
        logs: Array.isArray(parsed.logs) ? parsed.logs : [],
        holidays: Array.isArray(parsed.holidays) ? parsed.holidays : [],
      };
    } catch {
      return createEmptyDb();
    }
  }

  _saveDb() {
    this.storage.setItem(STORAGE_KEY, JSON.stringify(this.db));
  }

  _allocId() {
    const id = this.db.nextId++;
    return id;
  }

  async init() {
    await this.ensureDemoUserSeeded();
    const session = this._readSession();
    let user = null;
    if (session?.rememberMe && session.userId) {
      user = this.db.users.find((u) => u.id === session.userId) || null;
    }
    this.state.initialized = true;
    this._hydrateUser(user);
    if (user) {
      // Quietly refresh holidays online if supported
      this.syncHolidays({ silent: true });
    }
  }

  _readSession() {
    try {
      const raw = this.storage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  _saveSession(userId, rememberMe) {
    this.storage.setItem(SESSION_KEY, JSON.stringify({ userId, rememberMe: Boolean(rememberMe) }));
  }

  _clearSession() {
    this.storage.setItem(SESSION_KEY, JSON.stringify({ userId: null, rememberMe: false }));
  }

  async ensureDemoUserSeeded() {
    if (this.db.users.some((u) => u.email === DEMO_EMAIL)) return;
    const now = nowIsoTimestamp();
    const salt = generateSalt();
    const passwordHash = await hashPassword(DEMO_PASSWORD, salt);
    const userId = this._allocId();

    this.db.users.push({
      id: userId,
      name: 'Aarav Verma',
      email: DEMO_EMAIL,
      rollNumber: '2026-018',
      college: 'Barpali College',
      semester: '2nd SEM',
      passwordSalt: salt,
      passwordHash,
      defaultTargetPercent: 80.0,
      holidayRegion: HolidayRegion.WESTERN_ODISHA.code,
      includeLocalHolidays: true,
      lastHolidaySync: '',
      createdAt: now,
    });

    this._seedSampleSubjectsForUser(userId);
    for (const h of westernOdishaLocalHolidays(userId)) {
      this.db.holidays.push({ ...h, id: this._allocId(), userId });
    }
    this._saveDb();
  }

  _seedSampleSubjectsForUser(userId) {
    const now = nowIsoTimestamp();
    const today = todayIso();
    const drafts = buildCollegePreset(CollegeSemester.SEM_2.code, PracticalGroup.GR_A.code, 80.0).slice(0, 5);
    const insertedByCode = new Map();

    for (const d of drafts) {
      const id = this._allocId();
      const subj = {
        id,
        userId,
        code: d.code,
        name: d.name,
        instructor: d.instructor,
        targetPercent: d.targetPercent,
        colorHex: d.colorHex,
        hasTheory: d.hasTheory,
        hasPractical: d.hasPractical,
        scheduleDays: [...d.scheduleDays],
        isArchived: false,
        createdAt: now,
      };
      this.db.subjects.push(subj);
      insertedByCode.set(d.code, id);
    }

    const insertLog = (code, daysAgo, classType, status, note = '') => {
      const subjectId = insertedByCode.get(code);
      if (!subjectId) return;
      const date = addDays(today, -daysAgo);
      if (dayOfWeekMon1ToSun7(date) === 7) return;
      this.db.logs.push({
        id: this._allocId(),
        subjectId,
        date,
        classType,
        status,
        note,
        createdAt: now,
        updatedAt: now,
      });
    };

    [18, 16, 13, 11, 8, 5, 3].forEach((d) => insertLog('PATHO', d, ClassType.THEORY.code, AttendanceStatus.PRESENT.code));
    insertLog('PATHO', 2, ClassType.THEORY.code, AttendanceStatus.ABSENT.code);

    [19, 15, 12, 9, 4].forEach((d) => insertLog('HAP-II', d, ClassType.THEORY.code, AttendanceStatus.PRESENT.code));
    insertLog('HAP-II', 6, ClassType.THEORY.code, AttendanceStatus.ABSENT.code);
    insertLog('HAP-II', 1, ClassType.THEORY.code, AttendanceStatus.EXTRA_CLASS.code, 'Tutorial session');
    [17, 10, 3].forEach((d) => insertLog('HAP-II', d, ClassType.PRACTICAL.code, AttendanceStatus.PRESENT.code));

    [18, 14, 11, 4].forEach((d) => insertLog('OCHM-I', d, ClassType.THEORY.code, AttendanceStatus.PRESENT.code));
    insertLog('OCHM-I', 9, ClassType.THEORY.code, AttendanceStatus.ABSENT.code);
    insertLog('OCHM-I', 6, ClassType.THEORY.code, AttendanceStatus.ABSENT.code);
    insertLog('OCHM-I', 2, ClassType.THEORY.code, AttendanceStatus.REPLACED.code, 'Replaced by CAP');
    [16, 9, 2].forEach((d) => insertLog('OCHM-I', d, ClassType.PRACTICAL.code, AttendanceStatus.PRESENT.code));

    [17, 12, 8, 5, 1].forEach((d) => insertLog('BIOCHM', d, ClassType.THEORY.code, AttendanceStatus.PRESENT.code));
    [13, 6].forEach((d) => insertLog('BIOCHM', d, ClassType.PRACTICAL.code, AttendanceStatus.PRESENT.code));

    [15, 8, 1].forEach((d) => insertLog('CAP', d, ClassType.THEORY.code, AttendanceStatus.PRESENT.code));
    insertLog('CAP', 11, ClassType.PRACTICAL.code, AttendanceStatus.PRESENT.code);
    insertLog('CAP', 4, ClassType.PRACTICAL.code, AttendanceStatus.CANCELLED.code);
  }

  _publicUser(raw) {
    if (!raw) return null;
    const { passwordSalt, passwordHash, ...safe } = raw;
    void passwordSalt;
    void passwordHash;
    return {
      ...safe,
      holidayRegion: holidayRegionFromCode(raw.holidayRegion),
    };
  }

  _hydrateUser(rawUser) {
    if (!rawUser) {
      this.state.user = null;
      this.state.subjects = [];
      this.state.logs = [];
      this.state.holidays = [];
      this._notify();
      return;
    }
    const uid = rawUser.id;
    const subjects = this.db.subjects
      .filter((s) => s.userId === uid)
      .sort((a, b) => (a.isArchived === b.isArchived ? a.name.localeCompare(b.name) : a.isArchived ? 1 : -1));
    const subjectIds = new Set(subjects.map((s) => s.id));
    const logs = this.db.logs
      .filter((l) => subjectIds.has(l.subjectId))
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    const holidays = this.db.holidays
      .filter((h) => h.userId === uid)
      .sort((a, b) => a.date.localeCompare(b.date));

    this.state.user = this._publicUser(rawUser);
    this.state.subjects = subjects;
    this.state.logs = logs;
    this.state.holidays = holidays;
    this._notify();
  }

  _refreshCurrentUser() {
    if (!this.state.user) return;
    const raw = this.db.users.find((u) => u.id === this.state.user.id) || null;
    this._hydrateUser(raw);
  }

  showToast(message) {
    this.state.toast = message;
    this._notify();
  }

  clearToast() {
    this.state.toast = null;
    this._notify();
  }

  getViewState() {
    const user = this.state.user;
    const subjects = this.state.subjects;
    const logs = this.state.logs;
    const holidays = this.state.holidays;

    const logsBySubject = new Map();
    const logsByDate = new Map();
    for (const l of logs) {
      if (!logsBySubject.has(l.subjectId)) logsBySubject.set(l.subjectId, []);
      logsBySubject.get(l.subjectId).push(l);
      if (!logsByDate.has(l.date)) logsByDate.set(l.date, []);
      logsByDate.get(l.date).push(l);
    }

    const holidaysByDate = new Map();
    for (const h of holidays) {
      if (!holidaysByDate.has(h.date)) holidaysByDate.set(h.date, []);
      holidaysByDate.get(h.date).push(h);
    }

    const summaries = subjects.map((subject) => {
      const subLogs = logsBySubject.get(subject.id) || [];
      const theoryMetrics = calculateMetrics(subLogs, subject.targetPercent, ClassType.THEORY.code);
      const practicalMetrics = calculateMetrics(subLogs, subject.targetPercent, ClassType.PRACTICAL.code);
      const combinedMetrics = calculateMetrics(subLogs, subject.targetPercent, null);
      const { currentStreak, longestStreak } = calculateStreak(subLogs);
      const hasAnyAlert =
        (subject.hasTheory && (theoryMetrics.statusBand.key === 'WARNING' || theoryMetrics.statusBand.key === 'CRITICAL')) ||
        (subject.hasPractical &&
          (practicalMetrics.statusBand.key === 'WARNING' || practicalMetrics.statusBand.key === 'CRITICAL'));
      return {
        subject,
        theoryMetrics,
        practicalMetrics,
        combinedMetrics,
        logs: subLogs,
        currentStreak,
        longestStreak,
        hasAnyAlert,
      };
    });

    const activeSummaries = summaries.filter((s) => !s.subject.isArchived);
    const archivedSummaries = summaries.filter((s) => s.subject.isArchived);

    const activeIds = new Set(activeSummaries.map((s) => s.subject.id));
    const activeLogs = logs.filter((l) => activeIds.has(l.subjectId));
    const defaultTarget = user?.defaultTargetPercent ?? 80.0;

    const overallTheoryMetrics = calculateMetrics(activeLogs, defaultTarget, ClassType.THEORY.code);
    const overallPracticalMetrics = calculateMetrics(activeLogs, defaultTarget, ClassType.PRACTICAL.code);
    const overallMetrics = projectTargetMetrics(
      overallTheoryMetrics.attendedCount + overallPracticalMetrics.attendedCount,
      overallTheoryMetrics.conductedCount + overallPracticalMetrics.conductedCount,
      defaultTarget,
      'session',
      'sessions'
    );

    const today = todayIso();
    return {
      ...this.state,
      summaries,
      activeSummaries,
      archivedSummaries,
      subjectsById: new Map(subjects.map((s) => [s.id, s])),
      logsByDate,
      holidaysByDate,
      todayHolidays: holidaysByDate.get(today) || [],
      isTodaySunday: isSunday(today),
      overallTheoryMetrics,
      overallPracticalMetrics,
      overallMetrics,
    };
  }

  async login(email, password, rememberMe = true) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || !password) {
      throw new Error('Email and password are required.');
    }
    const raw = this.db.users.find((u) => u.email === cleanEmail);
    if (!raw) throw new Error('No student account found for that email.');
    const ok = await verifyPassword(password, raw.passwordSalt, raw.passwordHash);
    if (!ok) throw new Error('Incorrect password. Please try again.');
    this._saveSession(raw.id, rememberMe);
    this._hydrateUser(raw);
    this.syncHolidays({ silent: true });
    return this.state.user;
  }

  async loginDemo() {
    await this.ensureDemoUserSeeded();
    const raw = this.db.users.find((u) => u.email === DEMO_EMAIL);
    if (!raw) throw new Error('Unable to initialize demo account.');
    this._saveSession(raw.id, true);
    this._hydrateUser(raw);
    this.syncHolidays({ silent: true });
    return this.state.user;
  }

  async register({
    name,
    email,
    rollNumber = '',
    college = '',
    semester = '',
    password,
    defaultTargetPercent = 80.0,
    holidayRegion = HolidayRegion.WESTERN_ODISHA.code,
    seedSample = true,
    rememberMe = true,
  }) {
    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (cleanName.length < 2) throw new Error('Please enter your full name.');
    if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      throw new Error('Please enter a valid email address.');
    }
    if (String(password || '').length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }
    if (this.db.users.some((u) => u.email === cleanEmail)) {
      throw new Error('An account with this email already exists.');
    }

    const now = nowIsoTimestamp();
    const salt = generateSalt();
    const passwordHash = await hashPassword(password, salt);
    const userId = this._allocId();
    const region = holidayRegionFromCode(holidayRegion);

    const newUser = {
      id: userId,
      name: cleanName,
      email: cleanEmail,
      rollNumber: String(rollNumber || '').trim(),
      college: String(college || '').trim(),
      semester: String(semester || '').trim() || 'Semester 1',
      passwordSalt: salt,
      passwordHash,
      defaultTargetPercent: normalizeTargetPercent(defaultTargetPercent),
      holidayRegion: region.code,
      includeLocalHolidays: true,
      lastHolidaySync: '',
      createdAt: now,
    };
    this.db.users.push(newUser);

    if (seedSample) {
      this._seedSampleSubjectsForUser(userId);
    }
    if (region.code === HolidayRegion.WESTERN_ODISHA.code) {
      for (const h of westernOdishaLocalHolidays(userId)) {
        this.db.holidays.push({ ...h, id: this._allocId(), userId });
      }
    }
    this._saveDb();
    this._saveSession(userId, rememberMe);
    this._hydrateUser(newUser);
    this.syncHolidays({ silent: true });
    return this.state.user;
  }

  logout() {
    this._clearSession();
    this._hydrateUser(null);
  }

  updateProfile({ name, rollNumber, college, semester, defaultTargetPercent, holidayRegion, includeLocalHolidays }) {
    if (!this.state.user) return;
    const raw = this.db.users.find((u) => u.id === this.state.user.id);
    if (!raw) return;
    raw.name = String(name || raw.name).trim();
    raw.rollNumber = String(rollNumber ?? raw.rollNumber).trim();
    raw.college = String(college ?? raw.college).trim();
    raw.semester = String(semester ?? '').trim() || 'Semester 1';
    raw.defaultTargetPercent = normalizeTargetPercent(defaultTargetPercent);
    raw.holidayRegion = holidayRegionFromCode(holidayRegion).code;
    raw.includeLocalHolidays = Boolean(includeLocalHolidays);
    this._saveDb();
    this._hydrateUser(raw);
    this.showToast('Profile settings saved');
  }

  async changePassword(currentPassword, newPassword) {
    if (!this.state.user) throw new Error('Not signed in.');
    if (String(newPassword || '').length < 6) {
      throw new Error('New password must be at least 6 characters.');
    }
    const raw = this.db.users.find((u) => u.id === this.state.user.id);
    if (!raw) throw new Error('Account not found.');
    const ok = await verifyPassword(currentPassword, raw.passwordSalt, raw.passwordHash);
    if (!ok) throw new Error('Current password is incorrect.');
    const salt = generateSalt();
    const hash = await hashPassword(newPassword, salt);
    raw.passwordSalt = salt;
    raw.passwordHash = hash;
    this._saveDb();
    this.showToast('Password updated');
  }

  upsertSubject({
    subjectId = null,
    code,
    name,
    instructor = '',
    targetPercent = 80,
    colorHex = '#4F46E5',
    hasTheory = true,
    hasPractical = false,
    scheduleDays = [1, 3, 5],
  }) {
    if (!this.state.user) return;
    const uid = this.state.user.id;
    const cleanDays = Array.from(new Set(scheduleDays.filter((d) => d >= 1 && d <= 7))).sort((a, b) => a - b);
    const safeDays = cleanDays.length ? cleanDays : [1, 3, 5];

    if (subjectId == null) {
      this.db.subjects.push({
        id: this._allocId(),
        userId: uid,
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        instructor: String(instructor).trim(),
        targetPercent: normalizeTargetPercent(targetPercent),
        colorHex,
        hasTheory: Boolean(hasTheory),
        hasPractical: Boolean(hasPractical),
        scheduleDays: safeDays,
        isArchived: false,
        createdAt: nowIsoTimestamp(),
      });
      this.showToast('Subject added');
    } else {
      const s = this.db.subjects.find((x) => x.id === subjectId && x.userId === uid);
      if (s) {
        s.code = String(code).trim().toUpperCase();
        s.name = String(name).trim();
        s.instructor = String(instructor).trim();
        s.targetPercent = normalizeTargetPercent(targetPercent);
        s.colorHex = colorHex;
        s.hasTheory = Boolean(hasTheory);
        s.hasPractical = Boolean(hasPractical);
        s.scheduleDays = safeDays;
        this.showToast('Subject updated');
      }
    }
    this._saveDb();
    this._refreshCurrentUser();
  }

  setSubjectArchived(subjectId, archived) {
    if (!this.state.user) return;
    const s = this.db.subjects.find((x) => x.id === subjectId && x.userId === this.state.user.id);
    if (s) {
      s.isArchived = Boolean(archived);
      this._saveDb();
      this._refreshCurrentUser();
      this.showToast(archived ? 'Subject archived' : 'Subject restored');
    }
  }

  deleteSubject(subjectId) {
    if (!this.state.user) return;
    const uid = this.state.user.id;
    this.db.subjects = this.db.subjects.filter((s) => !(s.id === subjectId && s.userId === uid));
    this.db.logs = this.db.logs.filter((l) => l.subjectId !== subjectId);
    this._saveDb();
    this._refreshCurrentUser();
    this.showToast('Subject deleted');
  }

  upsertAttendanceLog({ logId = null, subjectId, date, classType, status, note = '' }) {
    if (!this.state.user) return;
    const allowedStatuses = statusesForClassType(classType);
    const safeStatus = allowedStatuses.some((s) => s.code === status)
      ? status
      : AttendanceStatus.PRESENT.code;
    const now = nowIsoTimestamp();

    if (logId == null) {
      this.db.logs.push({
        id: this._allocId(),
        subjectId,
        date,
        classType,
        status: safeStatus,
        note: String(note || '').trim(),
        createdAt: now,
        updatedAt: now,
      });
    } else {
      const existing = this.db.logs.find((l) => l.id === logId);
      if (existing) {
        existing.subjectId = subjectId;
        existing.date = date;
        existing.classType = classType;
        existing.status = safeStatus;
        existing.note = String(note || '').trim();
        existing.updatedAt = now;
      }
    }
    this._saveDb();
    this._refreshCurrentUser();
  }

  quickMarkToday(subject, classType, status) {
    const today = todayIso();
    this.upsertAttendanceLog({
      logId: null,
      subjectId: subject.id,
      date: today,
      classType,
      status,
      note: '',
    });
    const stLabel = statusesForClassType(ClassType.THEORY.code).find((s) => s.code === status)?.label || status;
    this.showToast(`${subject.code} marked ${stLabel}`);
  }

  deleteAttendanceLog(logId) {
    this.db.logs = this.db.logs.filter((l) => l.id !== logId);
    this._saveDb();
    this._refreshCurrentUser();
    this.showToast('Log removed');
  }

  async syncHolidays({ silent = false } = {}) {
    if (!this.state.user || this.state.isSyncingHolidays) return;
    const uid = this.state.user.id;
    const rawUser = this.db.users.find((u) => u.id === uid);
    if (!rawUser) return;

    this.state.isSyncingHolidays = true;
    this._notify();

    try {
      const { holidays: syncedList, sourceMode } = await fetchHolidays(
        rawUser.holidayRegion,
        uid,
        rawUser.includeLocalHolidays
      );
      // Replace non-custom synced holidays, preserve custom ones
      this.db.holidays = this.db.holidays.filter((h) => !(h.userId === uid && !h.isCustom));
      for (const h of syncedList) {
        this.db.holidays.push({
          ...h,
          id: this._allocId(),
          userId: uid,
          isCustom: false,
        });
      }
      const syncedAt = `${todayIso()} ${new Date().toTimeString().slice(0, 5)}`;
      rawUser.lastHolidaySync = syncedAt;
      this._saveDb();
      this.state.isSyncingHolidays = false;
      this._hydrateUser(rawUser);

      if (!silent) {
        this.showToast(
          sourceMode === 'online'
            ? `Synced ${syncedList.length} holidays from internet`
            : `Loaded ${syncedList.length} regional & local holidays`
        );
      }
    } catch {
      this.state.isSyncingHolidays = false;
      this._notify();
      if (!silent) this.showToast('Could not sync holidays');
    }
  }

  addCustomHoliday({ date, title, kind = 'custom' }) {
    if (!this.state.user) return;
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) return;
    this.db.holidays.push({
      id: this._allocId(),
      userId: this.state.user.id,
      date,
      title: cleanTitle,
      kind: holidayKindFromCode(kind).code,
      isCustom: true,
    });
    this._saveDb();
    this._refreshCurrentUser();
    this.showToast('Holiday added to calendar');
  }

  deleteHoliday(holidayId) {
    if (!this.state.user) return;
    this.db.holidays = this.db.holidays.filter((h) => !(h.id === holidayId && h.userId === this.state.user.id));
    this._saveDb();
    this._refreshCurrentUser();
    this.showToast('Holiday deleted');
  }

  importTimetableDrafts(drafts, replaceExisting = false) {
    if (!this.state.user) return;
    const uid = this.state.user.id;
    const selected = drafts.filter((d) => d.selected && String(d.name || '').trim().length > 0);
    if (!selected.length) {
      this.showToast('Select at least one subject to import');
      return;
    }

    if (replaceExisting) {
      const removedIds = new Set(this.db.subjects.filter((s) => s.userId === uid).map((s) => s.id));
      this.db.subjects = this.db.subjects.filter((s) => s.userId !== uid);
      this.db.logs = this.db.logs.filter((l) => !removedIds.has(l.subjectId));
    }

    const now = nowIsoTimestamp();
    let count = 0;
    for (const d of selected) {
      const days = Array.from(new Set((d.scheduleDays || []).filter((x) => x >= 1 && x <= 7))).sort((a, b) => a - b);
      this.db.subjects.push({
        id: this._allocId(),
        userId: uid,
        code: String(d.code || 'SUB').trim().toUpperCase(),
        name: String(d.name).trim(),
        instructor: String(d.instructor || '').trim(),
        targetPercent: normalizeTargetPercent(d.targetPercent ?? this.state.user.defaultTargetPercent),
        colorHex: d.colorHex || '#4F46E5',
        hasTheory: Boolean(d.hasTheory) || !d.hasPractical,
        hasPractical: Boolean(d.hasPractical),
        scheduleDays: days.length ? days : [1, 3, 5],
        isArchived: false,
        createdAt: now,
      });
      count++;
    }

    this._saveDb();
    this._refreshCurrentUser();
    this.showToast(`Imported ${count} subjects from timetable`);
  }

  loadSampleSemester(clearExisting = false) {
    if (!this.state.user) return;
    const uid = this.state.user.id;
    if (clearExisting) {
      const removedIds = new Set(this.db.subjects.filter((s) => s.userId === uid).map((s) => s.id));
      this.db.subjects = this.db.subjects.filter((s) => s.userId !== uid);
      this.db.logs = this.db.logs.filter((l) => !removedIds.has(l.subjectId));
    }
    this._seedSampleSubjectsForUser(uid);
    this._saveDb();
    this._refreshCurrentUser();
    this.showToast('Loaded sample semester schedule');
  }

  clearWorkspace() {
    if (!this.state.user) return;
    const uid = this.state.user.id;
    const removedIds = new Set(this.db.subjects.filter((s) => s.userId === uid).map((s) => s.id));
    this.db.subjects = this.db.subjects.filter((s) => s.userId !== uid);
    this.db.logs = this.db.logs.filter((l) => !removedIds.has(l.subjectId));
    this._saveDb();
    this._refreshCurrentUser();
    this.showToast('Cleared all subjects and attendance logs');
  }

  buildCsvExport() {
    if (!this.state.user) return '';
    return buildAttendanceCsv(this.state.user, this.state.subjects, this.state.logs);
  }
}
