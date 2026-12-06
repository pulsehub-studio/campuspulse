export const ClassType = Object.freeze({
  THEORY: { code: 'theory', label: 'Theory', shortLabel: 'TH' },
  PRACTICAL: { code: 'practical', label: 'Practical', shortLabel: 'PR' },
});

export function classTypeFromCode(code) {
  const clean = String(code || '').toLowerCase();
  return clean === 'practical' || clean === 'lab' ? ClassType.PRACTICAL : ClassType.THEORY;
}

export const AttendanceStatus = Object.freeze({
  PRESENT: { code: 'present', label: 'Present', shortCode: 'P', color: '#10B981' },
  ABSENT: { code: 'absent', label: 'Absent', shortCode: 'A', color: '#EF4444' },
  CANCELLED: { code: 'cancelled', label: 'Cancelled', shortCode: 'C', color: '#64748B' },
  REPLACED: { code: 'replaced', label: 'Replaced by Other Subject', shortCode: 'R', color: '#F59E0B' },
  EXTRA_CLASS: { code: 'extra_class', label: 'Extra Class', shortCode: 'E', color: '#4F46E5' },
});

export const ALL_STATUSES = [
  AttendanceStatus.PRESENT,
  AttendanceStatus.ABSENT,
  AttendanceStatus.CANCELLED,
  AttendanceStatus.REPLACED,
  AttendanceStatus.EXTRA_CLASS,
];

export const QUICK_DAILY_STATUSES = [
  AttendanceStatus.PRESENT,
  AttendanceStatus.ABSENT,
  AttendanceStatus.CANCELLED,
];

export function statusesForClassType(classType) {
  const code = typeof classType === 'string' ? classType : classType?.code;
  if (code === ClassType.PRACTICAL.code) {
    return [AttendanceStatus.PRESENT, AttendanceStatus.ABSENT, AttendanceStatus.CANCELLED];
  }
  return ALL_STATUSES;
}

export function statusFromCode(code) {
  const clean = String(code || '').toLowerCase();
  return ALL_STATUSES.find((s) => s.code === clean) || AttendanceStatus.PRESENT;
}

export const StatusBand = Object.freeze({
  UNSTARTED: { key: 'UNSTARTED', label: 'No Logs', color: '#64748B' },
  SAFE: { key: 'SAFE', label: 'Safe', color: '#10B981' },
  BORDERLINE: { key: 'BORDERLINE', label: 'On Edge', color: '#F59E0B' },
  WARNING: { key: 'WARNING', label: 'Below Target', color: '#F97316' },
  CRITICAL: { key: 'CRITICAL', label: 'Shortage', color: '#EF4444' },
});

export const HolidayKind = Object.freeze({
  NATIONAL: { code: 'national', label: 'National Holiday', color: '#4F46E5' },
  LOCAL: { code: 'local', label: 'Western Odisha / Local', color: '#10B981' },
  CUSTOM: { code: 'custom', label: 'College / Custom', color: '#8B5CF6' },
  SUNDAY: { code: 'sunday', label: 'Sunday • Weekly Holiday', color: '#0EA5E9' },
});

export function holidayKindFromCode(code) {
  return Object.values(HolidayKind).find((k) => k.code === code) || HolidayKind.LOCAL;
}

export const HolidayRegion = Object.freeze({
  IN: {
    code: 'IN',
    label: 'India (National)',
    calendarId: 'en.indian%23holiday%40group.v.calendar.google.com',
  },
  WESTERN_ODISHA: {
    code: 'WESTERN_ODISHA',
    label: 'Odisha / Regional + National',
    calendarId: 'en.indian%23holiday%40group.v.calendar.google.com',
  },
  US: {
    code: 'US',
    label: 'United States',
    calendarId: 'en.usa%23holiday%40group.v.calendar.google.com',
  },
  GB: {
    code: 'GB',
    label: 'United Kingdom',
    calendarId: 'en.uk%23holiday%40group.v.calendar.google.com',
  },
  CA: {
    code: 'CA',
    label: 'Canada',
    calendarId: 'en.canadian%23holiday%40group.v.calendar.google.com',
  },
  AU: {
    code: 'AU',
    label: 'Australia',
    calendarId: 'en.australian%23holiday%40group.v.calendar.google.com',
  },
});

export function holidayRegionFromCode(code) {
  const clean = String(code || '').toUpperCase();
  return Object.values(HolidayRegion).find((r) => r.code === clean) || HolidayRegion.IN;
}

export const SubjectColorPalette = [
  '#4F46E5', // Aurora Indigo
  '#10B981', // Mint Emerald
  '#0EA5E9', // Sky
  '#8B5CF6', // Violet
  '#F59E0B', // Amber
  '#EC4899', // Rose
  '#0D9488', // Teal
  '#475569', // Graphite
];
