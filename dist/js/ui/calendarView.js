import {
  buildSundayFirstMonthGrid,
  formatDisplayDate,
  formatMonthTitle,
  parseIsoDate,
  todayIso,
} from '../domain/dateUtils.js';
import { isSunday } from '../domain/holidaySyncService.js';
import { ALL_STATUSES, holidayKindFromCode, statusFromCode } from '../domain/models.js';
import { icon } from '../icons.js';
import { escapeHtml, renderStatusPill } from './components.js';

export function renderCalendarView(
  container,
  state,
  calState,
  { onSyncHolidays, onOpenAddHoliday, onDeleteHoliday, onAddLogForDate, onEditLog }
) {
  const today = todayIso();
  const parsedToday = parseIsoDate(today) || { year: 2026, month: 12, day: 2 };

  const mode = calState.mode || 'calendar'; // 'calendar' | 'holidays' | 'history'
  const viewYear = calState.viewYear ?? parsedToday.year;
  const viewMonth = calState.viewMonth ?? parsedToday.month;
  const selectedDate = calState.selectedDate || today;
  const historyFilter = calState.historyStatusFilter || null;

  const cells = buildSundayFirstMonthGrid(viewYear, viewMonth);
  const selectedLogs = state.logsByDate.get(selectedDate) || [];
  const selectedHolidays = state.holidaysByDate.get(selectedDate) || [];
  const selectedIsSunday = isSunday(selectedDate);

  const upcomingHolidays = state.holidays.filter((h) => h.date >= today);
  const holidaysList = upcomingHolidays.length ? upcomingHolidays : state.holidays;
  const filteredHistory = historyFilter ? state.logs.filter((l) => l.status === historyFilter) : state.logs;

  const rerender = () =>
    renderCalendarView(container, state, calState, {
      onSyncHolidays,
      onOpenAddHoliday,
      onDeleteHoliday,
      onAddLogForDate,
      onEditLog,
    });

  container.innerHTML = `
    <div class="row-between">
      <h1 class="h1">Calendar & Holidays</h1>
      <div class="row" style="gap:6px">
        <button type="button" class="btn btn-outline btn-sm" id="calSyncBtn" ${state.isSyncingHolidays ? 'disabled' : ''}>
          ${icon('refresh', 14)} ${state.isSyncingHolidays ? 'Syncing' : 'Sync'}
        </button>
        <button type="button" class="btn btn-outline btn-sm" id="calAddHolBtn">
          ${icon('plus', 14)} Holiday
        </button>
      </div>
    </div>

    <div class="segmented" id="calModeSeg">
      <button type="button" data-mode="calendar" class="${mode === 'calendar' ? 'active' : ''}">Month</button>
      <button type="button" data-mode="holidays" class="${mode === 'holidays' ? 'active' : ''}">Holidays (${state.holidays.length})</button>
      <button type="button" data-mode="history" class="${mode === 'history' ? 'active' : ''}">Logs (${state.logs.length})</button>
    </div>

    ${
      mode === 'calendar'
        ? `
      <div class="card col" style="gap:10px">
        <div class="row-between">
          <button type="button" class="icon-btn" id="calPrev">${icon('chevronLeft', 18)}</button>
          <span class="h3">${escapeHtml(formatMonthTitle(viewYear, viewMonth))}</span>
          <button type="button" class="icon-btn" id="calNext">${icon('chevronRight', 18)}</button>
        </div>

        <div class="cal-weekdays">
          <span style="color:var(--sky)">Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span>
        </div>

        <div class="cal-grid">
          ${cells
            .map((iso) => {
              if (!iso) return `<div></div>`;
              const dayNum = Number(iso.slice(-2));
              const sun = isSunday(iso);
              const hols = state.holidaysByDate.get(iso) || [];
              const dayLogs = state.logsByDate.get(iso) || [];
              const cls = [
                'cal-cell',
                sun ? 'sunday' : hols.length ? 'holiday' : '',
                iso === today ? 'today' : '',
                iso === selectedDate ? 'selected' : '',
              ]
                .filter(Boolean)
                .join(' ');
              return `
                <button type="button" class="${cls}" data-cal-date="${iso}">
                  <span>${dayNum}</span>
                  <div class="cal-dots">
                    ${dayLogs
                      .slice(0, 3)
                      .map((l) => `<span class="cal-dot" style="background:${iso === selectedDate ? '#ffffff' : statusFromCode(l.status).color}"></span>`)
                      .join('')}
                  </div>
                </button>`;
            })
            .join('')}
        </div>

        <div class="row" style="gap:14px;flex-wrap:wrap;padding-top:4px">
          <span class="micro row" style="gap:5px"><span style="width:8px;height:8px;border-radius:999px;background:var(--sky)"></span>Sunday Off</span>
          <span class="micro row" style="gap:5px"><span style="width:8px;height:8px;border-radius:999px;background:var(--mint)"></span>Holiday / Festival</span>
          <span class="micro row" style="gap:5px"><span style="width:8px;height:8px;border-radius:999px;background:var(--primary)"></span>Logged Sessions</span>
        </div>
      </div>

      <div class="card col" style="gap:10px">
        <div class="row-between">
          <div class="col" style="gap:2px">
            <span class="h3">${escapeHtml(formatDisplayDate(selectedDate))}</span>
            <span class="micro">${selectedLogs.length} session(s) logged</span>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="calAddLogForDate">${icon('plus', 14)} Log Class</button>
        </div>

        ${
          selectedIsSunday
            ? `<div class="pill" style="background:rgba(14,165,233,0.14);color:var(--sky);align-self:flex-start">Sunday • Weekly Holiday</div>`
            : ''
        }

        ${selectedHolidays
          .map((h) => {
            const hk = holidayKindFromCode(h.kind);
            return `
              <div class="row-between" style="background:${hk.color}16;padding:9px 12px;border-radius:12px">
                <div class="col" style="gap:1px">
                  <span style="font-weight:700;font-size:13px;color:${hk.color}">${escapeHtml(h.title)}</span>
                  <span class="micro">${escapeHtml(hk.label)}</span>
                </div>
                ${
                  h.isCustom
                    ? `<button type="button" class="icon-btn" data-del-holiday="${h.id}" style="color:var(--red)">${icon('trash', 15)}</button>`
                    : ''
                }
              </div>`;
          })
          .join('')}

        ${
          !selectedLogs.length && !selectedHolidays.length && !selectedIsSunday
            ? `<div class="muted">No classes or holidays recorded on this date.</div>`
            : selectedLogs
                .map((log) => {
                  const subj = state.subjectsById.get(log.subjectId);
                  return `
                    <div class="row-between clickable" data-edit-log="${log.id}" style="padding:8px 0;border-top:1px solid var(--border)">
                      <div class="col" style="gap:1px">
                        <span style="font-weight:600;font-size:13.5px">${escapeHtml(subj?.code || 'SUB')} · ${escapeHtml(subj?.name || '')}</span>
                        <span class="micro">${log.classType === 'practical' ? 'Practical' : 'Theory'}${log.note ? ` · ${escapeHtml(log.note)}` : ''}</span>
                      </div>
                      ${renderStatusPill(log.status)}
                    </div>`;
                })
                .join('')
        }
      </div>
    `
        : mode === 'holidays'
        ? `
      <div class="card card-primary-soft row-between">
        <div class="col" style="gap:2px">
          <span class="h3">${escapeHtml(state.user.holidayRegion.label)}</span>
          <span class="micro">All Sundays auto-marked off · ${holidaysList.length} upcoming/saved holidays</span>
        </div>
      </div>
      ${
        !holidaysList.length
          ? `<div class="card muted" style="text-align:center">Tap Sync above to fetch holidays.</div>`
          : holidaysList
              .map((h) => {
                const hk = holidayKindFromCode(h.kind);
                return `
                  <div class="card row-between" style="padding:12px 14px">
                    <div class="col" style="gap:2px">
                      <span style="font-weight:600;font-size:14px">${escapeHtml(h.title)}</span>
                      <span class="micro">${escapeHtml(formatDisplayDate(h.date))} · <span style="color:${hk.color};font-weight:600">${escapeHtml(hk.label)}</span></span>
                    </div>
                    ${
                      h.isCustom
                        ? `<button type="button" class="icon-btn" data-del-holiday="${h.id}" style="color:var(--red)">${icon('trash', 15)}</button>`
                        : ''
                    }
                  </div>`;
              })
              .join('')
      }
    `
        : `
      <div class="chip-scroll" id="calHistFilter">
        <button type="button" class="chip ${historyFilter == null ? 'active' : ''}" data-status="">All</button>
        ${ALL_STATUSES.map(
          (st) =>
            `<button type="button" class="chip ${historyFilter === st.code ? 'active' : ''}" data-status="${st.code}">${escapeHtml(st.label)}</button>`
        ).join('')}
      </div>
      ${
        !filteredHistory.length
          ? `<div class="card muted" style="text-align:center">No matching attendance logs.</div>`
          : filteredHistory
              .slice(0, 120)
              .map((log) => {
                const subj = state.subjectsById.get(log.subjectId);
                return `
                  <div class="card clickable row-between" data-edit-log="${log.id}" style="padding:12px 14px">
                    <div class="col" style="gap:2px">
                      <span style="font-weight:600;font-size:13.5px">${escapeHtml(subj?.code || 'SUB')} · ${escapeHtml(subj?.name || '')}</span>
                      <span class="micro">${escapeHtml(formatDisplayDate(log.date))} · ${log.classType === 'practical' ? 'Practical' : 'Theory'}${log.note ? ` · ${escapeHtml(log.note)}` : ''}</span>
                    </div>
                    ${renderStatusPill(log.status)}
                  </div>`;
              })
              .join('')
      }
    `
    }
  `;

  container.querySelector('#calSyncBtn').onclick = onSyncHolidays;
  container.querySelector('#calAddHolBtn').onclick = () => onOpenAddHoliday(selectedDate);

  container.querySelectorAll('#calModeSeg button').forEach((b) => {
    b.onclick = () => {
      calState.mode = b.dataset.mode;
      rerender();
    };
  });

  container.querySelector('#calPrev')?.addEventListener('click', () => {
    if (viewMonth === 1) {
      calState.viewYear = viewYear - 1;
      calState.viewMonth = 12;
    } else {
      calState.viewMonth = viewMonth - 1;
    }
    rerender();
  });

  container.querySelector('#calNext')?.addEventListener('click', () => {
    if (viewMonth === 12) {
      calState.viewYear = viewYear + 1;
      calState.viewMonth = 1;
    } else {
      calState.viewMonth = viewMonth + 1;
    }
    rerender();
  });

  container.querySelectorAll('[data-cal-date]').forEach((el) => {
    el.onclick = () => {
      calState.selectedDate = el.dataset.calDate;
      rerender();
    };
  });

  container.querySelector('#calAddLogForDate')?.addEventListener('click', () => onAddLogForDate(selectedDate));

  container.querySelectorAll('[data-del-holiday]').forEach((b) => {
    b.onclick = () => onDeleteHoliday(Number(b.dataset.delHoliday));
  });

  container.querySelectorAll('#calHistFilter button').forEach((b) => {
    b.onclick = () => {
      calState.historyStatusFilter = b.dataset.status || null;
      rerender();
    };
  });

  container.querySelectorAll('[data-edit-log]').forEach((row) => {
    row.onclick = () => {
      const log = state.logs.find((l) => l.id === Number(row.dataset.editLog));
      if (log) onEditLog(log);
    };
  });
}
