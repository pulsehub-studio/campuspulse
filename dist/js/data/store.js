import {
  calculateMetrics,
  calculateStreak,
  normalizeTargetPercent,
  projectTargetMetrics,
} from '../domain/attendanceCalculator.js';
import { nowIsoTimestamp, todayIso } from '../domain/dateUtils.js';
import {
  buildAccountBackupPayloadJson,
  buildAppRecordJson,
  buildAttendanceCsv,
  parseAccountBackupPayload,
} from '../domain/exportUtils.js';
import { decryptBackupJson, encryptBackupJson } from '../domain/accountBackup.js';
import { fetchHolidays, isSunday, westernOdishaLocalHolidays } from '../domain/holidaySyncService.js';
import {
  AttendanceStatus,
  ClassType,
  HolidayKind,
  HolidayRegion,
  holidayKindFromCode,
  holidayRegionFromCode,
  statusesForClassType,
} from '../domain/models.js';
import { generateSalt, hashPassword, verifyPassword } from '../domain/passwordHasher.js';
import { syncSlotsWithDays } from '../domain/timetableImporter.js';

const STORAGE_KEY = 'campuspulse_web_db_v3';
const SESSION_KEY = 'campuspulse_web_session_v3';
export const EMAIL_REGEX = /^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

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
  return { nextId: 1, users: [], subjects: [], logs: [], holidays: [] };
}

function fallbackNationalHolidays(regionCode, userId, includeLocal) {
  const list =
    regionCode === HolidayRegion.IN.code || regionCode === HolidayRegion.WESTERN_ODISHA.code
      ? [
          ['2026-01-26', 'Republic Day'],
          ['2026-08-15', 'Independence Day'],
          ['2026-10-02', 'Gandhi Jayanti'],
          ['2026-12-25', 'Christmas Day'],
          ['2027-01-26', 'Republic Day'],
          ['2027-08-15', 'Independence Day'],
          ['2027-10-02', 'Gandhi Jayanti'],
          ['2027-12-25', 'Christmas Day'],
        ].map(([date, title]) => ({ id: 0, userId, date, title, kind: HolidayKind.NATIONAL.code, isCustom: false }))
      : [];

  if (regionCode === HolidayRegion.WESTERN_ODISHA.code && includeLocal) {
    return [...westernOdishaLocalHolidays(userId), ...list].sort((a, b) => a.date.localeCompare(b.date));
  }
  return list;
}

export class CampusStore {
  constructor(storage = getStorage()) {
    this.storage = storage;
    this.listeners = new Set();
    this.db = this._loadDb();
    this.state = {
      initialized: false,
      hasRegisteredAccounts: this.db.users.length > 0,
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
    return this.db.nextId++;
  }

  async init() {
    const session = this._readSession();
    let user = null;
    if (session?.rememberMe && session.userId) {
      user = this.db.users.find((u) => u.id === session.userId) || null;
    }
    this.state.initialized = true;
    this.state.hasRegisteredAccounts = this.db.users.length > 0;
    this._hydrateUser(user);
    if (user) {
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

  _publicUser(raw) {
    if (!raw) return null;
    const { passwordSalt, passwordHash, ...safe } = raw;
    void passwordSalt;
    void passwordHash;
    return { ...safe, holidayRegion: holidayRegionFromCode(raw.holidayRegion) };
  }

  _hydrateUser(rawUser) {
    this.state.hasRegisteredAccounts = this.db.users.length > 0;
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
      .map((s) => ({
        ...s,
        practicalDays: Array.isArray(s.practicalDays) ? s.practicalDays : s.hasPractical ? s.scheduleDays : [],
      }))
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
      const bThAtt = subject.baselineTheoryAttended || 0;
      const bThCond = subject.baselineTheoryConducted || 0;
      const bPrAtt = subject.baselinePracticalAttended || 0;
      const bPrCond = subject.baselinePracticalConducted || 0;

      const theoryMetrics = calculateMetrics(subLogs, subject.targetPercent, ClassType.THEORY.code, bThAtt, bThCond);
      const practicalMetrics = calculateMetrics(subLogs, subject.targetPercent, ClassType.PRACTICAL.code, bPrAtt, bPrCond);
      const combinedMetrics = calculateMetrics(subLogs, subject.targetPercent, null, bThAtt + bPrAtt, bThCond + bPrCond);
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
    const defaultTarget = user?.defaultTargetPercent ?? 75.0;

    const baseThAtt = activeSummaries.reduce((acc, s) => acc + (s.subject.baselineTheoryAttended || 0), 0);
    const baseThCond = activeSummaries.reduce((acc, s) => acc + (s.subject.baselineTheoryConducted || 0), 0);
    const basePrAtt = activeSummaries.reduce((acc, s) => acc + (s.subject.baselinePracticalAttended || 0), 0);
    const basePrCond = activeSummaries.reduce((acc, s) => acc + (s.subject.baselinePracticalConducted || 0), 0);

    const overallTheoryMetrics = calculateMetrics(activeLogs, defaultTarget, ClassType.THEORY.code, baseThAtt, baseThCond);
    const overallPracticalMetrics = calculateMetrics(activeLogs, defaultTarget, ClassType.PRACTICAL.code, basePrAtt, basePrCond);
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
    if (!cleanEmail || !password) throw new Error('Email and password are required.');
    const raw = this.db.users.find((u) => u.email === cleanEmail);
    if (!raw) throw new Error('No student account found for that email.');
    const ok = await verifyPassword(password, raw.passwordSalt, raw.passwordHash);
    if (!ok) throw new Error('Incorrect password. Please try again.');
    this._saveSession(raw.id, rememberMe);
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
    defaultTargetPercent = 75.0,
    holidayRegion = HolidayRegion.IN.code,
    rememberMe = true,
  }) {
    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (cleanName.length < 2) throw new Error('Please enter your full name.');
    if (!EMAIL_REGEX.test(cleanEmail)) throw new Error('Please enter a valid email address.');
    if (String(password || '').length < 6) throw new Error('Password must be at least 6 characters.');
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

    for (const h of fallbackNationalHolidays(region.code, userId, true)) {
      this.db.holidays.push({ ...h, id: this._allocId(), userId });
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
    const prevRegion = raw.holidayRegion;
    const prevLocal = raw.includeLocalHolidays;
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
    if (prevRegion !== raw.holidayRegion || prevLocal !== raw.includeLocalHolidays) {
      this.syncHolidays({ silent: true });
    }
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
    targetPercent = 75,
    colorHex = '#4F46E5',
    hasTheory = true,
    hasPractical = false,
    scheduleDays = [1, 3, 5],
    practicalDays = [],
    baselineTheoryAttended = 0,
    baselineTheoryConducted = 0,
    baselinePracticalAttended = 0,
    baselinePracticalConducted = 0,
  }) {
    if (!this.state.user) return;
    const uid = this.state.user.id;
    const safeTheory = Boolean(hasTheory) || !hasPractical;
    const cleanTh = safeTheory
      ? Array.from(new Set(scheduleDays.filter((d) => d >= 1 && d <= 7))).sort((a, b) => a - b)
      : [];
    const cleanPr = hasPractical
      ? Array.from(new Set((practicalDays || []).filter((d) => d >= 1 && d <= 7))).sort((a, b) => a - b)
      : [];
    const thCond = Math.floor(Math.max(0, Number(baselineTheoryConducted) || 0));
    const thAtt = Math.floor(Math.max(0, Math.min(thCond, Number(baselineTheoryAttended) || 0)));
    const prCond = Math.floor(Math.max(0, Number(baselinePracticalConducted) || 0));
    const prAtt = Math.floor(Math.max(0, Math.min(prCond, Number(baselinePracticalAttended) || 0)));

    if (subjectId == null) {
      this.db.subjects.push({
        id: this._allocId(),
        userId: uid,
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        instructor: String(instructor).trim(),
        targetPercent: normalizeTargetPercent(targetPercent),
        colorHex,
        hasTheory: safeTheory,
        hasPractical: Boolean(hasPractical),
        scheduleDays: cleanTh,
        practicalDays: cleanPr,
        timetableSlots: syncSlotsWithDays([], safeTheory, cleanTh, Boolean(hasPractical), cleanPr),
        baselineTheoryAttended: safeTheory ? thAtt : 0,
        baselineTheoryConducted: safeTheory ? thCond : 0,
        baselinePracticalAttended: hasPractical ? prAtt : 0,
        baselinePracticalConducted: hasPractical ? prCond : 0,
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
        s.hasTheory = safeTheory;
        s.hasPractical = Boolean(hasPractical);
        s.scheduleDays = cleanTh;
        s.practicalDays = cleanPr;
        s.timetableSlots = syncSlotsWithDays(s.timetableSlots || [], safeTheory, cleanTh, Boolean(hasPractical), cleanPr);
        s.baselineTheoryAttended = safeTheory ? thAtt : 0;
        s.baselineTheoryConducted = safeTheory ? thCond : 0;
        s.baselinePracticalAttended = hasPractical ? prAtt : 0;
        s.baselinePracticalConducted = hasPractical ? prCond : 0;
        this.showToast('Subject updated');
      }
    }
    this._saveDb();
    this._refreshCurrentUser();
  }

  recordClassSwap({ scheduledSubjectId, replacingSubjectId, date, note = '' }) {
    if (!this.state.user || scheduledSubjectId === replacingSubjectId) return;
    const uid = this.state.user.id;
    const sched = this.db.subjects.find((s) => s.id === scheduledSubjectId && s.userId === uid);
    const repl = this.db.subjects.find((s) => s.id === replacingSubjectId && s.userId === uid);
    if (!sched || !repl) return;
    const schedType = sched.hasTheory ? ClassType.THEORY.code : ClassType.PRACTICAL.code;
    const replType = repl.hasTheory ? ClassType.THEORY.code : ClassType.PRACTICAL.code;
    const replStatus = replType === ClassType.THEORY.code ? AttendanceStatus.EXTRA_CLASS.code : AttendanceStatus.PRESENT.code;
    const now = nowIsoTimestamp();
    this.db.logs.push({
      id: this._allocId(),
      subjectId: scheduledSubjectId,
      date,
      classType: schedType,
      status: AttendanceStatus.REPLACED.code,
      note: note ? `Replaced by ${repl.code} · ${note}` : `Replaced by ${repl.code}`,
      createdAt: now,
      updatedAt: now,
    });
    this.db.logs.push({
      id: this._allocId(),
      subjectId: replacingSubjectId,
      date,
      classType: replType,
      status: replStatus,
      note: `Took slot of ${sched.code}`,
      createdAt: now,
      updatedAt: now,
    });
    this._saveDb();
    this._refreshCurrentUser();
    this.showToast(`${sched.code} swapped → ${repl.code} (+1 attended)`);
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
    const existing = this.db.logs.find(
      (l) => l.subjectId === subject.id && l.date === today && l.classType === classType
    );
    this.upsertAttendanceLog({
      logId: existing ? existing.id : null,
      subjectId: subject.id,
      date: today,
      classType,
      status,
      note: existing ? existing.note : '',
    });
    const stLabel = statusesForClassType(ClassType.THEORY.code).find((s) => s.code === status)?.label || status;
    this.showToast(`${subject.code} ${existing ? 'updated to' : 'marked'} ${stLabel}`);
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
      this.db.holidays = this.db.holidays.filter((h) => !(h.userId === uid && !h.isCustom));
      for (const h of syncedList) {
        this.db.holidays.push({ ...h, id: this._allocId(), userId: uid, isCustom: false });
      }
      rawUser.lastHolidaySync = `${todayIso()} ${new Date().toTimeString().slice(0, 5)}`;
      this._saveDb();
      this.state.isSyncingHolidays = false;
      this._hydrateUser(rawUser);

      if (!silent) {
        this.showToast(
          sourceMode === 'online'
            ? `Synced ${syncedList.length} holidays from internet`
            : `Loaded ${syncedList.length} regional holidays`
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
    const existingByCode = new Map();
    const existingByNormName = new Map();
    this.db.subjects
      .filter((s) => s.userId === uid)
      .forEach((s) => {
        existingByCode.set(s.code.toUpperCase(), s);
        const normName = String(s.name || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (normName) existingByNormName.set(normName, s);
      });
    let count = 0;
    for (const d of selected) {
      const cleanCode = String(d.code || `SUB${count + 1}`).trim().toUpperCase();
      const cleanName = String(d.name).trim();
      const nameNorm = cleanName.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const safeTheory = Boolean(d.hasTheory) || !d.hasPractical;
      const thDays = safeTheory
        ? Array.from(new Set((d.scheduleDays || []).filter((x) => x >= 1 && x <= 6))).sort((a, b) => a - b)
        : [];
      const prSrc = d.practicalDays?.length ? d.practicalDays : d.scheduleDays || [];
      const prDays = d.hasPractical
        ? Array.from(new Set(prSrc.filter((x) => x >= 1 && x <= 6))).sort((a, b) => a - b)
        : [];
      const syncedSlots = syncSlotsWithDays(d.timetableSlots || [], safeTheory, thDays, Boolean(d.hasPractical), prDays);

      const existing = existingByCode.get(cleanCode) || (nameNorm ? existingByNormName.get(nameNorm) : null);
      if (existing) {
        existing.code = cleanCode;
        existing.name = cleanName;
        existing.instructor = String(d.instructor || '').trim();
        existing.targetPercent = normalizeTargetPercent(d.targetPercent ?? this.state.user.defaultTargetPercent);
        existing.hasTheory = safeTheory;
        existing.hasPractical = Boolean(d.hasPractical);
        existing.scheduleDays = thDays;
        existing.practicalDays = prDays;
        existing.timetableSlots = syncedSlots;
        existingByCode.set(cleanCode, existing);
        if (nameNorm) existingByNormName.set(nameNorm, existing);
      } else {
        const created = {
          id: this._allocId(),
          userId: uid,
          code: cleanCode,
          name: cleanName,
          instructor: String(d.instructor || '').trim(),
          targetPercent: normalizeTargetPercent(d.targetPercent ?? this.state.user.defaultTargetPercent),
          colorHex: d.colorHex || '#4F46E5',
          hasTheory: safeTheory,
          hasPractical: Boolean(d.hasPractical),
          scheduleDays: thDays,
          practicalDays: prDays,
          timetableSlots: syncedSlots,
          baselineTheoryAttended: 0,
          baselineTheoryConducted: 0,
          baselinePracticalAttended: 0,
          baselinePracticalConducted: 0,
          isArchived: false,
          createdAt: now,
        };
        this.db.subjects.push(created);
        existingByCode.set(cleanCode, created);
        if (nameNorm) existingByNormName.set(nameNorm, created);
      }
      count++;
    }

    this._saveDb();
    this._refreshCurrentUser();
    this.showToast(`Imported ${count} ${count === 1 ? 'subject' : 'subjects'}`);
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

  buildRecordExport(appVersion = '2.7.0') {
    if (!this.state.user) return '';
    return buildAppRecordJson(
      this.state.user,
      this.state.subjects,
      this.state.logs,
      this.state.holidays,
      appVersion
    );
  }

  importAppRecord(record, mode = 'merge_all') {
    if (!this.state.user || !record) return { subjects: 0, logs: 0 };
    const uid = this.state.user.id;
    const now = nowIsoTimestamp();

    if (mode === 'replace_all') {
      const removedIds = new Set(this.db.subjects.filter((s) => s.userId === uid).map((s) => s.id));
      this.db.subjects = this.db.subjects.filter((s) => s.userId !== uid);
      this.db.logs = this.db.logs.filter((l) => !removedIds.has(l.subjectId));
      if (Array.isArray(record.holidays) && record.holidays.length) {
        this.db.holidays = this.db.holidays.filter((h) => !(h.userId === uid && h.isCustom));
      }
    }

    const byCode = new Map();
    const byNorm = new Map();
    this.db.subjects
      .filter((s) => s.userId === uid)
      .forEach((s) => {
        byCode.set(s.code.toUpperCase(), s);
        const norm = String(s.name || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (norm) byNorm.set(norm, s);
      });

    let importedSubjects = 0;
    for (const sub of record.subjects || []) {
      const cleanCode = String(sub.code || `SUB${importedSubjects + 1}`).trim().toUpperCase();
      const cleanName = String(sub.name || cleanCode).trim();
      const normName = cleanName.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const safeTheory = Boolean(sub.hasTheory) || !sub.hasPractical;
      const thDays = safeTheory ? Array.from(new Set((sub.scheduleDays || []).filter((d) => d >= 1 && d <= 6))).sort((a, b) => a - b) : [];
      const prDays = sub.hasPractical ? Array.from(new Set((sub.practicalDays || []).filter((d) => d >= 1 && d <= 6))).sort((a, b) => a - b) : [];
      const slots = syncSlotsWithDays(sub.timetableSlots || [], safeTheory, thDays, Boolean(sub.hasPractical), prDays);

      const thCond = mode === 'subjects_only' ? 0 : Math.max(0, Number(sub.baselineTheoryConducted) || 0);
      const thAtt = mode === 'subjects_only' ? 0 : Math.max(0, Math.min(thCond, Number(sub.baselineTheoryAttended) || 0));
      const prCond = mode === 'subjects_only' ? 0 : Math.max(0, Number(sub.baselinePracticalConducted) || 0);
      const prAtt = mode === 'subjects_only' ? 0 : Math.max(0, Math.min(prCond, Number(sub.baselinePracticalAttended) || 0));

      const existing = byCode.get(cleanCode) || (normName ? byNorm.get(normName) : null);
      if (existing) {
        existing.code = cleanCode;
        existing.name = cleanName;
        existing.instructor = String(sub.instructor || '').trim();
        existing.targetPercent = normalizeTargetPercent(sub.targetPercent ?? this.state.user.defaultTargetPercent);
        existing.colorHex = sub.colorHex || existing.colorHex;
        existing.hasTheory = safeTheory;
        existing.hasPractical = Boolean(sub.hasPractical);
        existing.scheduleDays = thDays;
        existing.practicalDays = prDays;
        existing.timetableSlots = slots;
        if (mode !== 'subjects_only') {
          existing.baselineTheoryAttended = safeTheory ? thAtt : 0;
          existing.baselineTheoryConducted = safeTheory ? thCond : 0;
          existing.baselinePracticalAttended = sub.hasPractical ? prAtt : 0;
          existing.baselinePracticalConducted = sub.hasPractical ? prCond : 0;
        }
        existing.isArchived = Boolean(sub.isArchived);
        byCode.set(cleanCode, existing);
        if (normName) byNorm.set(normName, existing);
      } else {
        const created = {
          id: this._allocId(),
          userId: uid,
          code: cleanCode,
          name: cleanName,
          instructor: String(sub.instructor || '').trim(),
          targetPercent: normalizeTargetPercent(sub.targetPercent ?? this.state.user.defaultTargetPercent),
          colorHex: sub.colorHex || '#4F46E5',
          hasTheory: safeTheory,
          hasPractical: Boolean(sub.hasPractical),
          scheduleDays: thDays,
          practicalDays: prDays,
          timetableSlots: slots,
          baselineTheoryAttended: safeTheory ? thAtt : 0,
          baselineTheoryConducted: safeTheory ? thCond : 0,
          baselinePracticalAttended: sub.hasPractical ? prAtt : 0,
          baselinePracticalConducted: sub.hasPractical ? prCond : 0,
          isArchived: Boolean(sub.isArchived),
          createdAt: now,
        };
        this.db.subjects.push(created);
        byCode.set(cleanCode, created);
        if (normName) byNorm.set(normName, created);
      }
      importedSubjects++;
    }

    let importedLogs = 0;
    if (mode !== 'subjects_only') {
      const userSubIds = new Set(this.db.subjects.filter((s) => s.userId === uid).map((s) => s.id));
      const logSigs = new Set(
        this.db.logs
          .filter((l) => userSubIds.has(l.subjectId))
          .map((l) => `${l.subjectId}|${l.date}|${l.classType}|${l.status}`)
      );

      for (const l of record.logs || []) {
        const cKey = String(l.subjectCode || '').trim().toUpperCase();
        const nKey = String(l.subjectName || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        const sub = byCode.get(cKey) || (nKey ? byNorm.get(nKey) : null);
        if (!sub) continue;
        const sig = `${sub.id}|${l.date}|${l.classType}|${l.status}`;
        if (logSigs.has(sig)) continue;
        this.db.logs.push({
          id: this._allocId(),
          subjectId: sub.id,
          date: l.date,
          classType: l.classType,
          status: l.status,
          note: String(l.note || '').trim(),
          createdAt: now,
          updatedAt: now,
        });
        logSigs.add(sig);
        importedLogs++;
      }

      const holKeys = new Set(
        this.db.holidays.filter((h) => h.userId === uid).map((h) => `${h.date}|${h.title.toLowerCase()}`)
      );
      for (const h of (record.holidays || []).filter((x) => x.isCustom)) {
        const hk = `${h.date}|${String(h.title || '').trim().toLowerCase()}`;
        if (holKeys.has(hk)) continue;
        this.db.holidays.push({
          id: this._allocId(),
          userId: uid,
          date: h.date,
          title: String(h.title || '').trim(),
          kind: holidayKindFromCode(h.kind || 'custom').code,
          isCustom: true,
        });
        holKeys.add(hk);
      }
    }

    this._saveDb();
    this._refreshCurrentUser();
    this.showToast(
      mode === 'subjects_only'
        ? `Imported ${importedSubjects} subject${importedSubjects === 1 ? '' : 's'}`
        : `Imported ${importedSubjects} subject${importedSubjects === 1 ? '' : 's'} & ${importedLogs} log${importedLogs === 1 ? '' : 's'}`
    );
    return { subjects: importedSubjects, logs: importedLogs };
  }

  async exportEncryptedAccountBackup(password, appVersion = '2.7.0') {
    if (!this.state.user) throw new Error('Sign in first to export your encrypted account backup.');
    const rawUser = this.db.users.find((u) => u.id === this.state.user.id);
    if (!rawUser) throw new Error('Account credentials not found.');
    const ok = await verifyPassword(password, rawUser.passwordSalt, rawUser.passwordHash);
    if (!ok) {
      throw new Error('Incorrect password. Enter your current login password to lock this backup.');
    }
    const uid = rawUser.id;
    const subjects = this.db.subjects.filter((s) => s.userId === uid);
    const subIds = new Set(subjects.map((s) => s.id));
    const logs = this.db.logs.filter((l) => subIds.has(l.subjectId));
    const holidays = this.db.holidays.filter((h) => h.userId === uid);
    const payloadJson = buildAccountBackupPayloadJson(rawUser, subjects, logs, holidays, appVersion);
    return encryptBackupJson(payloadJson, password);
  }

  async restoreEncryptedAccountBackup(rawBackupText, password, rememberMe = true) {
    const decrypted = await decryptBackupJson(rawBackupText, password);
    const { account, record } = parseAccountBackupPayload(decrypted);
    const valid = await verifyPassword(password, account.passwordSalt, account.passwordHash);
    if (!valid) {
      throw new Error('Password unlocked the file, but did not match stored credentials.');
    }

    const now = nowIsoTimestamp();
    let userRow = this.db.users.find((u) => u.email === account.email);
    if (userRow) {
      userRow.name = account.name;
      userRow.rollNumber = account.rollNumber;
      userRow.college = account.college;
      userRow.semester = account.semester;
      userRow.passwordSalt = account.passwordSalt;
      userRow.passwordHash = account.passwordHash;
      userRow.defaultTargetPercent = account.defaultTargetPercent;
      userRow.holidayRegion = account.holidayRegion;
      userRow.includeLocalHolidays = account.includeLocalHolidays;
    } else {
      userRow = {
        id: this._allocId(),
        name: account.name,
        email: account.email,
        rollNumber: account.rollNumber,
        college: account.college,
        semester: account.semester,
        passwordSalt: account.passwordSalt,
        passwordHash: account.passwordHash,
        defaultTargetPercent: account.defaultTargetPercent,
        holidayRegion: account.holidayRegion,
        includeLocalHolidays: account.includeLocalHolidays,
        lastHolidaySync: '',
        createdAt: now,
      };
      this.db.users.push(userRow);
    }

    const hasHolidays = this.db.holidays.some((h) => h.userId === userRow.id);
    if (!hasHolidays) {
      for (const h of fallbackNationalHolidays(account.holidayRegion, userRow.id, account.includeLocalHolidays)) {
        this.db.holidays.push({ ...h, id: this._allocId(), userId: userRow.id });
      }
    }

    this._saveSession(userRow.id, rememberMe);
    this._hydrateUser(userRow);
    if (record.subjects.length || record.logs.length || record.holidays.length) {
      this.importAppRecord(record, 'replace_all');
    } else {
      this._saveDb();
      this._refreshCurrentUser();
    }
    this.showToast(`Account & attendance restored for ${userRow.name}`);
    return this.state.user;
  }
}
