import { dayOfWeekMon1ToSun7, shortWeekdayLabel, todayIso } from '../domain/dateUtils.js';
import { ClassType } from '../domain/models.js';
import { icon } from '../icons.js';
import { escapeHtml } from './components.js';

export function renderWeeklyTimetableView(
  container,
  state,
  timetableState,
  { onBack, onOpenImport, onOpenSubject, onLogSlot }
) {
  const activeSubjects = state.activeSummaries.map((s) => s.subject);
  if (timetableState.selectedDay == null) {
    const todayDow = dayOfWeekMon1ToSun7(todayIso());
    timetableState.selectedDay = todayDow >= 1 && todayDow <= 6 ? todayDow : 1;
  }
  const day = timetableState.selectedDay;

  const rows = [];
  for (const sub of activeSubjects) {
    const slots = (sub.timetableSlots || []).filter((sl) => sl.dayOfWeek === day);
    if (slots.length) {
      slots.forEach((sl) =>
        rows.push({
          subject: sub,
          classType: sl.classType || ClassType.THEORY.code,
          timeRange: sl.timeRange || 'Scheduled',
        })
      );
    } else {
      if (sub.hasTheory && sub.scheduleDays.includes(day)) {
        rows.push({ subject: sub, classType: ClassType.THEORY.code, timeRange: 'Theory' });
      }
      if (sub.hasPractical && (sub.practicalDays || sub.scheduleDays).includes(day)) {
        rows.push({ subject: sub, classType: ClassType.PRACTICAL.code, timeRange: 'Practical / Lab' });
      }
    }
  }
  const isUntimed = (t) => !t || t === 'Scheduled' || t === 'Theory' || t === 'Practical / Lab';
  rows.sort(
    (a, b) =>
      Number(isUntimed(a.timeRange)) - Number(isUntimed(b.timeRange)) ||
      a.timeRange.localeCompare(b.timeRange) ||
      a.subject.code.localeCompare(b.subject.code)
  );

  const rerender = () =>
    renderWeeklyTimetableView(container, state, timetableState, {
      onBack,
      onOpenImport,
      onOpenSubject,
      onLogSlot,
    });

  container.innerHTML = `
    <div class="row-between">
      <div class="row flex-1">
        <button type="button" class="icon-btn" id="wtBack" aria-label="Back">${icon('back', 20)}</button>
        <div class="col flex-1" style="gap:1px">
          <h1 class="h2">Weekly Timetable</h1>
          <span class="micro">Mon – Sat class & lab schedule</span>
        </div>
      </div>
      <button type="button" class="btn btn-outline btn-sm" id="wtImport">${icon('plus', 15)} Builder</button>
    </div>

    <div class="chip-scroll" id="wtDays">
      ${[1, 2, 3, 4, 5, 6]
        .map((d) => {
          const count = activeSubjects.filter(
            (sub) =>
              (sub.hasTheory && sub.scheduleDays.includes(d)) ||
              (sub.hasPractical && (sub.practicalDays || sub.scheduleDays).includes(d)) ||
              (sub.timetableSlots || []).some((sl) => sl.dayOfWeek === d)
          ).length;
          return `<button type="button" class="chip ${day === d ? 'active' : ''}" data-day="${d}">${shortWeekdayLabel(d)} (${count})</button>`;
        })
        .join('')}
    </div>

    ${
      !rows.length
        ? `<div class="card col" style="align-items:center;text-align:center;padding:24px;gap:10px">
            <span style="color:var(--primary)">${icon('timetable', 28)}</span>
            <div class="h3">${activeSubjects.length ? `No classes on ${shortWeekdayLabel(day)}` : 'No timetable set up yet'}</div>
            <div class="muted">${activeSubjects.length ? 'Assign subjects to this day or pick another weekday.' : 'Add your subjects and Mon–Sat timings manually in Timetable Builder.'}</div>
            ${!activeSubjects.length ? `<button type="button" class="btn btn-primary btn-sm" id="wtEmptyImp">Open Timetable Builder</button>` : ''}
          </div>`
        : rows
            .map(
              (r) => `
              <div class="card clickable row-between" data-wt-subj="${r.subject.id}" style="padding:14px">
                <div class="row flex-1">
                  <span style="width:4px;height:40px;border-radius:4px;background:${r.subject.colorHex};flex-shrink:0"></span>
                  <div class="col flex-1" style="gap:3px">
                    <div class="row" style="gap:6px;flex-wrap:wrap">
                      <span class="pill" style="background:${r.subject.colorHex}1F;color:${r.subject.colorHex}">${escapeHtml(r.subject.code)}</span>
                      <span class="pill" style="background:var(--mint-soft);color:var(--mint-on-soft)">${r.classType === 'practical' ? 'Practical' : 'Theory'}</span>
                      <span class="micro" style="color:var(--primary);font-weight:700">${escapeHtml(r.timeRange)}</span>
                    </div>
                    <div class="h3">${escapeHtml(r.subject.name)}</div>
                    ${r.subject.instructor ? `<div class="micro">Faculty: ${escapeHtml(r.subject.instructor)}</div>` : ''}
                  </div>
                </div>
                <button type="button" class="btn btn-outline btn-sm" data-wt-log="${r.subject.id}" data-wt-type="${r.classType}">Log</button>
              </div>`
            )
            .join('')
    }
  `;

  container.querySelector('#wtBack').onclick = onBack;
  container.querySelector('#wtImport').onclick = onOpenImport;
  container.querySelector('#wtEmptyImp')?.addEventListener('click', onOpenImport);
  container.querySelectorAll('#wtDays button').forEach((b) => {
    b.onclick = () => {
      timetableState.selectedDay = Number(b.dataset.day);
      rerender();
    };
  });
  container.querySelectorAll('[data-wt-subj]').forEach((el) => {
    el.onclick = () => onOpenSubject(Number(el.dataset.wtSubj));
  });
  container.querySelectorAll('[data-wt-log]').forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      onLogSlot(Number(b.dataset.wtLog), b.dataset.wtType);
    };
  });
}
