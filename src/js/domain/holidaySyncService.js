import { dayOfWeekMon1ToSun7, isValidIsoDate } from './dateUtils.js';
import { HolidayKind, HolidayRegion, holidayRegionFromCode } from './models.js';

export function isSunday(isoDate) {
  return dayOfWeekMon1ToSun7(isoDate) === 7;
}

function unescapeIcs(text) {
  return String(text || '')
    .replace(/\\n/g, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');
}

function extractIsoDate(raw) {
  const digits = String(raw || '').slice(0, 8);
  if (!/^\d{8}$/.test(digits)) return null;
  const iso = `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  return isValidIsoDate(iso) ? iso : null;
}

export function parseIcsHolidays(icsText, userId, includeLocal, minYear, maxYear) {
  const unfolded = String(icsText || '')
    .replace(/\r\n[ \t]/g, '')
    .replace(/\n[ \t]/g, '');

  const results = [];
  const seen = new Set();

  let inEvent = false;
  let dtStart = '';
  let summary = '';
  let description = '';

  for (const rawLine of unfolded.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      dtStart = '';
      summary = '';
      description = '';
    } else if (line === 'END:VEVENT') {
      if (inEvent && dtStart && summary) {
        const isoDate = extractIsoDate(dtStart);
        if (isoDate) {
          const year = Number(isoDate.slice(0, 4));
          if (year >= minYear && year <= maxYear) {
            const isPublic = /public holiday/i.test(description);
            const kind = isPublic ? HolidayKind.NATIONAL.code : HolidayKind.LOCAL.code;
            if (isPublic || includeLocal) {
              const cleanTitle = unescapeIcs(summary).trim();
              const key = `${isoDate}|${cleanTitle}`;
              if (cleanTitle && !seen.has(key)) {
                seen.add(key);
                results.push({
                  id: 0,
                  userId,
                  date: isoDate,
                  title: cleanTitle,
                  kind,
                  isCustom: false,
                });
              }
            }
          }
        }
      }
      inEvent = false;
    } else if (inEvent) {
      if (line.startsWith('DTSTART')) dtStart = line.split(':').slice(1).join(':');
      else if (line.startsWith('SUMMARY')) summary = line.split(':').slice(1).join(':');
      else if (line.startsWith('DESCRIPTION')) description = line.split(':').slice(1).join(':');
    }
  }
  return results.sort((a, b) => a.date.localeCompare(b.date));
}

export function westernOdishaLocalHolidays(userId) {
  const raw = [
    // 2025 Western Odisha & Odisha State Holidays
    ['2025-01-14', 'Makar Sankranti'],
    ['2025-01-23', 'Veer Surendra Sai & Netaji Jayanti'],
    ['2025-02-02', 'Vasant Panchami (Saraswati Puja)'],
    ['2025-02-26', 'Maha Shivaratri'],
    ['2025-03-05', 'Panchayati Raj Divas'],
    ['2025-03-14', 'Dola Purnima'],
    ['2025-04-01', 'Utkala Dibasa (Odisha Day)'],
    ['2025-04-14', 'Maha Vishuba Pana Sankranti'],
    ['2025-05-26', 'Savitri Brata'],
    ['2025-06-01', 'Sital Sasthi (Western Odisha)'],
    ['2025-06-14', 'Pahili Raja'],
    ['2025-06-15', 'Raja Sankranti'],
    ['2025-06-27', 'Rath Yatra'],
    ['2025-07-05', 'Bahuda Yatra'],
    ['2025-08-27', 'Ganesh Puja'],
    ['2025-08-28', 'Nuakhai (Western Odisha)'],
    ['2025-08-29', 'Nuakhai Bhetghat'],
    ['2025-09-29', 'Maha Saptami (Durga Puja)'],
    ['2025-09-30', 'Maha Ashtami'],
    ['2025-10-01', 'Maha Navami'],
    ['2025-10-06', 'Kumar Purnima'],
    ['2025-11-05', 'Kartika Purnima / Boita Bandana'],
    ['2025-11-12', 'Prathamastami'],
    // 2026 Western Odisha & Odisha State Holidays
    ['2026-01-14', 'Makar Sankranti'],
    ['2026-01-23', 'Veer Surendra Sai & Netaji Jayanti'],
    ['2026-01-26', 'Republic Day'],
    ['2026-02-15', 'Maha Shivaratri'],
    ['2026-03-03', 'Dola Purnima'],
    ['2026-03-05', 'Panchayati Raj Divas'],
    ['2026-04-01', 'Utkala Dibasa (Odisha Day)'],
    ['2026-04-14', 'Maha Vishuba Pana Sankranti'],
    ['2026-05-16', 'Savitri Brata'],
    ['2026-06-14', 'Pahili Raja'],
    ['2026-06-15', 'Raja Sankranti'],
    ['2026-06-21', 'Sital Sasthi (Western Odisha)'],
    ['2026-07-16', 'Rath Yatra'],
    ['2026-07-24', 'Bahuda Yatra'],
    ['2026-09-14', 'Ganesh Puja'],
    ['2026-09-15', 'Nuakhai (Western Odisha)'],
    ['2026-09-16', 'Nuakhai Bhetghat'],
    ['2026-10-18', 'Maha Saptami (Durga Puja)'],
    ['2026-10-19', 'Maha Ashtami'],
    ['2026-10-20', 'Maha Navami'],
    ['2026-10-21', 'Vijaya Dashami (Dussehra)'],
    ['2026-10-25', 'Kumar Purnima'],
    ['2026-11-08', 'Diwali / Kali Puja'],
    ['2026-11-24', 'Kartika Purnima / Boita Bandana'],
    ['2026-12-01', 'Prathamastami'],
    ['2026-12-25', 'Christmas Day'],
    ['2026-12-29', 'Bargarh Dhanu Jatra Opening'],
    // 2027 Western Odisha & Odisha State Holidays
    ['2027-01-14', 'Makar Sankranti'],
    ['2027-01-23', 'Veer Surendra Sai & Netaji Jayanti'],
    ['2027-01-26', 'Republic Day'],
    ['2027-03-05', 'Panchayati Raj Divas'],
    ['2027-03-06', 'Maha Shivaratri'],
    ['2027-03-22', 'Dola Purnima'],
    ['2027-04-01', 'Utkala Dibasa (Odisha Day)'],
    ['2027-04-14', 'Maha Vishuba Pana Sankranti'],
    ['2027-06-10', 'Sital Sasthi (Western Odisha)'],
    ['2027-06-14', 'Pahili Raja'],
    ['2027-06-15', 'Raja Sankranti'],
    ['2027-07-06', 'Rath Yatra'],
    ['2027-09-04', 'Ganesh Puja'],
    ['2027-09-05', 'Nuakhai (Western Odisha)'],
    ['2027-09-06', 'Nuakhai Bhetghat'],
    ['2027-10-08', 'Maha Ashtami'],
    ['2027-10-10', 'Vijaya Dashami (Dussehra)'],
    ['2027-10-15', 'Kumar Purnima'],
    ['2027-10-29', 'Diwali / Kali Puja'],
    ['2027-11-14', 'Kartika Purnima / Boita Bandana'],
    ['2027-12-25', 'Christmas Day'],
  ];

  return raw.map(([date, title]) => ({
    id: 0,
    userId,
    date,
    title,
    kind: HolidayKind.LOCAL.code,
    isCustom: false,
  }));
}

function indiaNationalFallback(userId) {
  return [
    ['2025-01-26', 'Republic Day'],
    ['2025-08-15', 'Independence Day'],
    ['2025-10-02', 'Gandhi Jayanti'],
    ['2025-12-25', 'Christmas Day'],
    ['2026-01-26', 'Republic Day'],
    ['2026-08-15', 'Independence Day'],
    ['2026-10-02', 'Gandhi Jayanti'],
    ['2026-12-25', 'Christmas Day'],
    ['2027-01-26', 'Republic Day'],
    ['2027-08-15', 'Independence Day'],
    ['2027-10-02', 'Gandhi Jayanti'],
    ['2027-12-25', 'Christmas Day'],
  ].map(([date, title]) => ({
    id: 0,
    userId,
    date,
    title,
    kind: HolidayKind.NATIONAL.code,
    isCustom: false,
  }));
}

export function mergeHolidays(online, localRegional, includeLocal) {
  if (!includeLocal) return online;
  const byKey = new Map();
  for (const h of localRegional) {
    byKey.set(`${h.date}|${h.title.toLowerCase()}`, h);
  }
  for (const h of online) {
    const lowerTitle = h.title.toLowerCase();
    const sameDateExists = Array.from(byKey.values()).some(
      (existing) =>
        existing.date === h.date &&
        (existing.title.toLowerCase().includes(lowerTitle) || lowerTitle.includes(existing.title.toLowerCase()))
    );
    if (!sameDateExists) {
      byKey.set(`${h.date}|${lowerTitle}`, h);
    }
  }
  return Array.from(byKey.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export async function fetchHolidays(regionInput, userId, includeLocal) {
  const region = typeof regionInput === 'string' ? holidayRegionFromCode(regionInput) : regionInput;
  const currentYear = new Date().getFullYear();
  const directUrl = `https://calendar.google.com/calendar/ical/${region.calendarId}/public/basic.ics`;
  const endpoints = [
    directUrl,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(directUrl)}`,
  ];

  let onlineList = null;
  let sourceMode = 'online';

  for (const url of endpoints) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6500);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        const text = await res.text();
        if (text.includes('BEGIN:VCALENDAR')) {
          onlineList = parseIcsHolidays(text, userId, includeLocal, currentYear - 1, currentYear + 1);
          break;
        }
      }
    } catch {
      // Try next endpoint / fallback
    }
  }

  if (!onlineList) {
    sourceMode = 'offline-curated';
    onlineList =
      region.code === HolidayRegion.WESTERN_ODISHA.code || region.code === HolidayRegion.IN.code
        ? indiaNationalFallback(userId)
        : [];
  }

  const holidays =
    region.code === HolidayRegion.WESTERN_ODISHA.code
      ? mergeHolidays(onlineList, westernOdishaLocalHolidays(userId), includeLocal)
      : onlineList;

  return { holidays, sourceMode };
}
