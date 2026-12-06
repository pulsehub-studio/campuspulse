import { dayOfWeekMon1ToSun7, formatDisplayDate, todayIso } from '../domain/dateUtils.js';
import { ClassType } from '../domain/models.js';
import { icon } from '../icons.js';
import {
  escapeHtml,
  formatPercentText,
  renderBandBadge,
  renderQuickButtons,
  renderRing,
} from './components.js';

export function renderDashboardView(
  container,
  state,
  {
    onQuickMark,
    onOpenLogModal,
    onOpenAddSubject,
    onOpenImport,
    onOpenWeeklyTimetable,
    onOpenSubject,
    onGoToSubjects,
    onGoToCalendar,
  }
) {
  const user = state.user;
  const today = todayIso();
  const todayDow = dayOfWeekMon1ToSun7(today);
  const active = state.activeSummaries;

  const scheduledToday =
    todayDow === 7
      ? []
      : active.filter((s) => {
          const sub = s.subject;
          const thMatch = sub.hasTheory && sub.scheduleDays.includes(todayDow);
          const prMatch = sub.hasPractical && (sub.practicalDays || sub.scheduleDays).includes(todayDow);
          return thMatch || prMatch;
        });

  const todayLogs = state.logsByDate.get(today) || [];
  const todayLogFor = (subjectId, classType) =>
    todayLogs.find((l) => l.subjectId === subjectId && l.classType === classType)?.status || null;

  const atRisk = active.filter((s) => s.hasAnyAlert);
  const firstName = (user.name || 'Student').split(' ')[0];
  const metaLine = [user.semester, formatDisplayDate(today)].filter(Boolean).join(' • ');

  const hero = state.overallMetrics;
  const th = state.overallTheoryMetrics;
  const pr = state.overallPracticalMetrics;

  const holidayTitleParts = [];
  if (state.isTodaySunday) holidayTitleParts.push('Sunday • Weekly Holiday');
  if (state.todayHolidays.length) {
    holidayTitleParts.push(state.todayHolidays.map((h) => h.title).join(' / '));
  }

  container.innerHTML = `
    <div class="row-between">
      <div class="col flex-1" style="gap:2px">
        <h1 class="h1">Hi, ${escapeHtml(firstName)}</h1>
        <span class="muted">${escapeHtml(metaLine)}</span>
      </div>
      <div class="row" style="gap:8px">
        <button type="button" class="btn btn-outline btn-sm" id="dashScheduleBtn">${icon('timetable', 15)} Schedule</button>
        <button type="button" class="btn btn-primary btn-sm" id="dashLogBtn">${icon('plus', 15)} Log / Swap</button>
      </div>
    </div>

    ${
      holidayTitleParts.length
        ? `<div class="card card-sky clickable row" id="dashHolidayCard" style="gap:12px">
            <span style="color:var(--sky)">${icon('sun', 22)}</span>
            <div class="col flex-1" style="gap:2px">
              <div class="h3" style="color:var(--sky)">${escapeHtml(holidayTitleParts.join('  •  '))}</div>
              <div class="micro">No regular classes today — tap to view calendar</div>
            </div>
          </div>`
        : ''
    }

    ${
      !active.length
        ? `<div class="card col" style="align-items:center;text-align:center;padding:26px;gap:12px">
            <span style="color:var(--primary)">${icon('timetable', 34)}</span>
            <div class="h2">Set up your timetable</div>
            <p class="muted" style="margin:0">Scan your timetable photo/PDF with AI, paste your schedule, or add subjects manually.</p>
            <div class="row" style="gap:8px">
              <button type="button" class="btn btn-primary btn-sm" id="emptyImportBtn">Scan / Import</button>
              <button type="button" class="btn btn-outline btn-sm" id="emptyAddSubjBtn">Add Subject</button>
            </div>
          </div>`
        : `
    <div class="hero-card col" style="gap:14px">
      <div class="row-between">
        <div class="col" style="gap:2px">
          <span style="font-size:12px;opacity:0.8">Overall Attendance</span>
          <span style="font-size:34px;font-weight:800;letter-spacing:-1px">${formatPercentText(hero.percentage)}</span>
          <span style="font-size:12px;opacity:0.85">${hero.attendedCount} of ${hero.conductedCount} sessions · Safe target ${Math.round(user.defaultTargetPercent)}%</span>
        </div>
        <span class="pill hero-pill">${escapeHtml(hero.guidanceText)}</span>
      </div>
      <div class="grid-2" style="padding-top:4px">
        <div class="row" style="background:rgba(255,255,255,0.11);padding:10px;border-radius:14px">
          ${renderRing({ percentage: th.percentage, color: '#ffffff', size: 58, stroke: 6 })}
          <div class="col" style="gap:2px">
            <span style="font-size:13px;font-weight:700">Theory</span>
            <span style="font-size:11px;opacity:0.88">${th.attendedCount}/${th.conductedCount}</span>
            <span style="font-size:10.5px;opacity:0.85">${escapeHtml(th.guidanceText)}</span>
          </div>
        </div>
        <div class="row" style="background:rgba(255,255,255,0.11);padding:10px;border-radius:14px">
          ${renderRing({ percentage: pr.percentage, color: '#34d399', size: 58, stroke: 6 })}
          <div class="col" style="gap:2px">
            <span style="font-size:13px;font-weight:700">Practical</span>
            <span style="font-size:11px;opacity:0.88">${pr.attendedCount}/${pr.conductedCount}</span>
            <span style="font-size:10.5px;opacity:0.85">${escapeHtml(pr.guidanceText)}</span>
          </div>
        </div>
      </div>
    </div>

    ${
      atRisk.length
        ? `<div class="card card-danger-soft col" style="gap:8px">
            <div class="row" style="color:var(--red)">
              ${icon('alert', 17)}
              <span class="h3" style="color:var(--red)">Needs Attention (${atRisk.length})</span>
            </div>
            ${atRisk
              .slice(0, 3)
              .map(
                (s) => `
                <div class="row-between clickable" data-open-subject="${s.subject.id}" style="padding:4px 0">
                  <span style="font-weight:600;font-size:13.5px">${escapeHtml(s.subject.code)} · ${escapeHtml(s.subject.name)}</span>
                  <span class="micro" style="color:var(--red);font-weight:600">${escapeHtml(
                    s.subject.hasTheory && (s.theoryMetrics.statusBand.key === 'WARNING' || s.theoryMetrics.statusBand.key === 'CRITICAL')
                      ? s.theoryMetrics.guidanceText
                      : s.practicalMetrics.guidanceText
                  )}</span>
                </div>`
              )
              .join('')}
          </div>`
        : ''
    }

    <div class="row-between">
      <h2 class="h2">${todayDow === 7 ? 'Your Subjects' : "Today's Classes"}</h2>
      <button type="button" class="micro" id="dashSeeAll" style="color:var(--primary);font-weight:600">All (${active.length})</button>
    </div>

    ${
      todayDow === 7
        ? `<div class="card col" style="gap:6px">
            <div class="h3">Sunday Off</div>
            <div class="muted">Sundays are automatically marked as weekly holidays. Tap "All (${active.length})" or Log above to review attendance.</div>
          </div>`
        : !scheduledToday.length
        ? `<div class="card row-between">
            <div class="col" style="gap:2px">
              <div class="h3">No classes scheduled today</div>
              <div class="micro">Tap Log / Swap above for an extra class, or tap Schedule to inspect Mon–Sat.</div>
            </div>
          </div>`
        : scheduledToday
            .map((summary) => {
              const s = summary.subject;
              const thToday = s.hasTheory && s.scheduleDays.includes(todayDow);
              const prToday = s.hasPractical && (s.practicalDays || s.scheduleDays).includes(todayDow);
              return `
                <div class="card col" style="gap:10px">
                  <div class="row-between clickable" data-open-subject="${s.id}">
                    <div class="row flex-1">
                      <span style="width:10px;height:10px;border-radius:999px;background:${s.colorHex};flex-shrink:0"></span>
                      <div class="col flex-1" style="gap:1px">
                        <div class="h3">${escapeHtml(s.code)} · ${escapeHtml(s.name)}</div>
                        <div class="micro">${escapeHtml(s.instructor || 'Scheduled today')}</div>
                      </div>
                    </div>
                    ${renderBandBadge(summary.combinedMetrics.statusBand)}
                  </div>

                  ${
                    thToday
                      ? `<div class="col" style="gap:5px">
                          <div class="row-between">
                            <span class="micro" style="font-weight:600">Theory · ${formatPercentText(summary.theoryMetrics.percentage)}</span>
                            <span class="micro" style="color:${summary.theoryMetrics.statusBand.color};font-weight:600">${escapeHtml(summary.theoryMetrics.guidanceText)}</span>
                          </div>
                          ${renderQuickButtons({
                            subjectId: s.id,
                            classType: ClassType.THEORY.code,
                            currentStatus: todayLogFor(s.id, ClassType.THEORY.code),
                          })}
                        </div>`
                      : ''
                  }

                  ${
                    prToday
                      ? `<div class="col" style="gap:5px">
                          <div class="row-between">
                            <span class="micro" style="font-weight:600">Practical · ${formatPercentText(summary.practicalMetrics.percentage)}</span>
                            <span class="micro" style="color:${summary.practicalMetrics.statusBand.color};font-weight:600">${escapeHtml(summary.practicalMetrics.guidanceText)}</span>
                          </div>
                          ${renderQuickButtons({
                            subjectId: s.id,
                            classType: ClassType.PRACTICAL.code,
                            currentStatus: todayLogFor(s.id, ClassType.PRACTICAL.code),
                          })}
                        </div>`
                      : ''
                  }
                </div>
              `;
            })
            .join('')
    }`
    }
  `;

  container.querySelector('#dashScheduleBtn').onclick = onOpenWeeklyTimetable;
  container.querySelector('#dashLogBtn').onclick = () => onOpenLogModal(null, null);
  container.querySelector('#dashSeeAll')?.addEventListener('click', onGoToSubjects);
  container.querySelector('#dashHolidayCard')?.addEventListener('click', onGoToCalendar);
  container.querySelector('#emptyImportBtn')?.addEventListener('click', onOpenImport);
  container.querySelector('#emptyAddSubjBtn')?.addEventListener('click', onOpenAddSubject);

  container.querySelectorAll('[data-open-subject]').forEach((el) => {
    el.onclick = () => onOpenSubject(Number(el.dataset.openSubject));
  });

  container.querySelectorAll('[data-action="quick-mark"]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const subjId = Number(btn.dataset.subjectId);
      const subj = state.subjectsById.get(subjId);
      if (subj) {
        onQuickMark(subj, btn.dataset.classType, btn.dataset.status);
      }
    };
  });
}
