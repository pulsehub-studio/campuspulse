import { AttendanceStatus, ClassType, StatusBand } from './models.js';

export function normalizeTargetPercent(targetPercent) {
  const n = Number(targetPercent);
  if (!Number.isFinite(n)) return 80.0;
  const clamped = Math.max(1.0, Math.min(100.0, n));
  return Math.round(clamped * 100) / 100;
}

export function calculateMetrics(
  logs,
  targetPercent = 75.0,
  filterType = null,
  baselineAttended = 0,
  baselineConducted = 0
) {
  const target = normalizeTargetPercent(targetPercent);
  const filterCode = typeof filterType === 'string' ? filterType : filterType?.code || null;
  const filtered = filterCode ? logs.filter((l) => l.classType === filterCode) : logs;

  let presentCount = 0;
  let absentCount = 0;
  let cancelledCount = 0;
  let replacedCount = 0;
  let extraClassCount = 0;

  for (const log of filtered) {
    switch (log.status) {
      case AttendanceStatus.PRESENT.code:
        presentCount++;
        break;
      case AttendanceStatus.ABSENT.code:
        absentCount++;
        break;
      case AttendanceStatus.CANCELLED.code:
        cancelledCount++;
        break;
      case AttendanceStatus.REPLACED.code:
        replacedCount++;
        break;
      case AttendanceStatus.EXTRA_CLASS.code:
        extraClassCount++;
        break;
      default:
        break;
    }
  }

  const safeBaseCond = Math.floor(Math.max(0, Number(baselineConducted) || 0));
  const safeBaseAtt = Math.floor(Math.max(0, Math.min(safeBaseCond, Number(baselineAttended) || 0)));
  const attended = safeBaseAtt + presentCount + extraClassCount;
  const conducted = safeBaseCond + presentCount + extraClassCount + absentCount;

  const isPractical = filterCode === ClassType.PRACTICAL.code;
  const singularUnit = isPractical ? 'practical' : 'class';
  const pluralUnit = isPractical ? 'practicals' : 'classes';

  const projection = projectTargetMetrics(attended, conducted, target, singularUnit, pluralUnit);
  return {
    ...projection,
    presentCount: presentCount + safeBaseAtt,
    absentCount: absentCount + (safeBaseCond - safeBaseAtt),
    cancelledCount,
    replacedCount,
    extraClassCount,
  };
}

export function projectTargetMetrics(
  attendedCount,
  conductedCount,
  targetPercent = 80.0,
  singularUnit = 'class',
  pluralUnit = 'classes'
) {
  const target = normalizeTargetPercent(targetPercent);
  const targetBp = Math.round(target * 100);

  if (conductedCount <= 0) {
    return {
      targetPercent: target,
      attendedCount: 0,
      conductedCount: 0,
      presentCount: 0,
      absentCount: 0,
      cancelledCount: 0,
      replacedCount: 0,
      extraClassCount: 0,
      percentage: null,
      statusBand: StatusBand.UNSTARTED,
      safeToMiss: 0,
      classesNeeded: 0,
      recoveryImpossible: false,
      guidanceText: 'No sessions logged yet',
    };
  }

  const pct = Math.round((attendedCount / conductedCount) * 10000) / 100;
  const diffBp = 10000 * attendedCount - targetBp * conductedCount;

  if (diffBp >= 0) {
    const safeToMiss = Math.floor(diffBp / targetBp);
    const statusBand = target < 100 && (safeToMiss === 0 || pct < target + 5.0) ? StatusBand.BORDERLINE : StatusBand.SAFE;
    const noun = safeToMiss === 1 ? singularUnit : pluralUnit;
    const guidanceText =
      safeToMiss > 0
        ? `Safe to skip ${safeToMiss} ${noun}`
        : target >= 100
        ? `On track at 100% — don't miss next ${singularUnit}`
        : `0 skips left — attend next ${singularUnit}`;

    return {
      targetPercent: target,
      attendedCount,
      conductedCount,
      presentCount: 0,
      absentCount: 0,
      cancelledCount: 0,
      replacedCount: 0,
      extraClassCount: 0,
      percentage: pct,
      statusBand,
      safeToMiss,
      classesNeeded: 0,
      recoveryImpossible: false,
      guidanceText,
    };
  }

  if (targetBp >= 10000) {
    return {
      targetPercent: target,
      attendedCount,
      conductedCount,
      presentCount: 0,
      absentCount: 0,
      cancelledCount: 0,
      replacedCount: 0,
      extraClassCount: 0,
      percentage: pct,
      statusBand: StatusBand.CRITICAL,
      safeToMiss: 0,
      classesNeeded: null,
      recoveryImpossible: true,
      guidanceText: '100% target unreachable',
    };
  }

  const num = targetBp * conductedCount - 10000 * attendedCount;
  const den = 10000 - targetBp;
  const classesNeeded = Math.floor((num + den - 1) / den);
  const statusBand = pct < target - 10.0 ? StatusBand.CRITICAL : StatusBand.WARNING;
  const targetDisplay = target % 1 === 0 ? `${Math.round(target)}%` : `${target}%`;
  const noun = classesNeeded === 1 ? singularUnit : pluralUnit;

  return {
    targetPercent: target,
    attendedCount,
    conductedCount,
    presentCount: 0,
    absentCount: 0,
    cancelledCount: 0,
    replacedCount: 0,
    extraClassCount: 0,
    percentage: pct,
    statusBand,
    safeToMiss: 0,
    classesNeeded,
    recoveryImpossible: false,
    guidanceText: `Attend next ${classesNeeded} ${noun} for ${targetDisplay}`,
  };
}

export function simulateWhatIf({
  attendedCount,
  conductedCount,
  targetPercent,
  attendMore = 0,
  missMore = 0,
  classType = ClassType.THEORY.code,
}) {
  const addAttend = Math.max(0, attendMore);
  const addMiss = Math.max(0, missMore);
  const isPractical = classType === ClassType.PRACTICAL.code || classType === ClassType.PRACTICAL;
  return projectTargetMetrics(
    attendedCount + addAttend,
    conductedCount + addAttend + addMiss,
    targetPercent,
    isPractical ? 'practical' : 'class',
    isPractical ? 'practicals' : 'classes'
  );
}

export function calculateStreak(logs) {
  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date) || Number(a.id) - Number(b.id));
  let current = 0;
  let longest = 0;
  for (const log of sorted) {
    if (log.status === AttendanceStatus.CANCELLED.code || log.status === AttendanceStatus.REPLACED.code) {
      continue;
    }
    if (log.status === AttendanceStatus.PRESENT.code || log.status === AttendanceStatus.EXTRA_CLASS.code) {
      current += 1;
      if (current > longest) longest = current;
    } else if (log.status === AttendanceStatus.ABSENT.code) {
      current = 0;
    }
  }
  return { currentStreak: current, longestStreak: longest };
}
