const DAY_NAMES_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_NAMES_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTH_NAMES_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function todayIso(now = new Date()) {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function nowIsoTimestamp(now = new Date()) {
  return now.toISOString();
}

export function parseIsoDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== m || dt.getUTCDate() !== d) {
    return null;
  }
  return { year: y, month: m, day: d };
}

export function isValidIsoDate(iso) {
  return parseIsoDate(iso) !== null;
}

/** 1=Mon .. 7=Sun */
export function dayOfWeekMon1ToSun7(iso) {
  const p = parseIsoDate(iso);
  if (!p) return 1;
  const jsDow = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay(); // 0=Sun..6=Sat
  return jsDow === 0 ? 7 : jsDow;
}

export function shortWeekdayLabel(dowMon1ToSun7) {
  return DAY_NAMES_SHORT[(dowMon1ToSun7 - 1 + 7) % 7];
}

export function addDays(iso, delta) {
  const p = parseIsoDate(iso);
  if (!p) return iso;
  const dt = new Date(Date.UTC(p.year, p.month - 1, p.day + delta));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Builds 42-cell Sunday-first month grid */
export function buildSundayFirstMonthGrid(year, month) {
  const firstIso = `${year}-${pad2(month)}-01`;
  const firstDowMon1 = dayOfWeekMon1ToSun7(firstIso); // 1=Mon..7=Sun
  const leadingBlanks = firstDowMon1 === 7 ? 0 : firstDowMon1;
  const totalDays = daysInMonth(year, month);
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const dayNum = i - leadingBlanks + 1;
    if (dayNum >= 1 && dayNum <= totalDays) {
      cells.push(`${year}-${pad2(month)}-${pad2(dayNum)}`);
    } else {
      cells.push(null);
    }
  }
  return cells;
}

export function formatDisplayDate(iso) {
  const p = parseIsoDate(iso);
  if (!p) return iso;
  const dow = shortWeekdayLabel(dayOfWeekMon1ToSun7(iso));
  return `${dow}, ${p.day} ${MONTH_NAMES_SHORT[p.month - 1]} ${p.year}`;
}

export function formatShortDate(iso) {
  const p = parseIsoDate(iso);
  if (!p) return iso;
  return `${p.day} ${MONTH_NAMES_SHORT[p.month - 1]}`;
}

export function formatMonthTitle(year, month) {
  return `${MONTH_NAMES_FULL[(month - 1 + 12) % 12]} ${year}`;
}
