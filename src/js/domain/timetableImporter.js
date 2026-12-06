import { ClassType } from './models.js';

export function syncSlotsWithDays(
  existingSlots,
  hasTheory,
  theoryDays,
  hasPractical,
  practicalDays,
  theoryTimeOverride = null,
  practicalTimeOverride = null
) {
  const slots = Array.isArray(existingSlots) ? existingSlots : [];
  const out = [];
  if (hasTheory) {
    const thTime =
      theoryTimeOverride !== null
        ? String(theoryTimeOverride).trim()
        : slots.find((s) => s.classType === ClassType.THEORY.code && s.timeRange)?.timeRange || '';
    for (const day of Array.from(new Set((theoryDays || []).filter((d) => d >= 1 && d <= 6))).sort((a, b) => a - b)) {
      const kept = theoryTimeOverride === null ? slots.filter((s) => s.dayOfWeek === day && s.classType === ClassType.THEORY.code) : [];
      if (kept.length) out.push(...kept);
      else out.push({ dayOfWeek: day, timeRange: thTime, classType: ClassType.THEORY.code });
    }
  }
  if (hasPractical) {
    const prTime =
      practicalTimeOverride !== null
        ? String(practicalTimeOverride).trim()
        : slots.find((s) => s.classType === ClassType.PRACTICAL.code && s.timeRange)?.timeRange || '';
    for (const day of Array.from(new Set((practicalDays || []).filter((d) => d >= 1 && d <= 6))).sort((a, b) => a - b)) {
      const kept = practicalTimeOverride === null ? slots.filter((s) => s.dayOfWeek === day && s.classType === ClassType.PRACTICAL.code) : [];
      if (kept.length) out.push(...kept);
      else out.push({ dayOfWeek: day, timeRange: prTime, classType: ClassType.PRACTICAL.code });
    }
  }
  const seen = new Set();
  return out
    .filter((s) => {
      const k = `${s.dayOfWeek}|${s.timeRange || ''}|${s.classType}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek || (a.timeRange || '').localeCompare(b.timeRange || ''));
}
