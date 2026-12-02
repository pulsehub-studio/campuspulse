import { classTypeFromCode, statusFromCode } from './models.js';

export function escapeCsv(value) {
  const s = String(value ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildAttendanceCsv(user, subjects, logs) {
  const subjectsById = new Map(subjects.map((s) => [s.id, s]));
  const sortedLogs = [...logs].sort((a, b) => b.date.localeCompare(a.date) || Number(b.id) - Number(a.id));
  const lines = ['Student,Roll Number,Semester,Date,Subject Code,Subject Name,Type,Status,Note'];
  for (const log of sortedLogs) {
    const subject = subjectsById.get(log.subjectId);
    if (!subject) continue;
    const typeLabel = classTypeFromCode(log.classType).label;
    const statusLabel = statusFromCode(log.status).label;
    const row = [
      user.name,
      user.rollNumber,
      user.semester,
      log.date,
      subject.code,
      subject.name,
      typeLabel,
      statusLabel,
      log.note,
    ]
      .map(escapeCsv)
      .join(',');
    lines.push(row);
  }
  return lines.join('\n') + '\n';
}
