import { shortWeekdayLabel } from '../domain/dateUtils.js';
import { icon } from '../icons.js';
import {
  escapeHtml,
  formatPercentText,
  renderBandBadge,
  renderBarFill,
} from './components.js';

export function renderSubjectsView(
  container,
  state,
  viewState,
  { onOpenSubject, onOpenAddSubject, onOpenImport }
) {
  const query = (viewState.subjectQuery || '').trim().toLowerCase();
  const showArchived = Boolean(viewState.showArchivedSubjects);

  const list = (showArchived ? state.archivedSummaries : state.activeSummaries).filter((s) => {
    if (!query) return true;
    return (
      s.subject.code.toLowerCase().includes(query) ||
      s.subject.name.toLowerCase().includes(query) ||
      s.subject.instructor.toLowerCase().includes(query)
    );
  });

  container.innerHTML = `
    <div class="row-between">
      <h1 class="h1">Subjects</h1>
      <div class="row" style="gap:8px">
        <button type="button" class="btn btn-outline btn-sm" id="subjImportBtn">${icon('timetable', 15)} Import</button>
        <button type="button" class="btn btn-primary btn-sm" id="subjAddBtn">${icon('plus', 15)} Add</button>
      </div>
    </div>

    <div class="row" style="gap:8px">
      <div class="flex-1" style="position:relative">
        <input type="search" id="subjSearch" class="input" placeholder="Search code, subject or faculty..." value="${escapeHtml(viewState.subjectQuery || '')}"/>
      </div>
    </div>

    <div class="segmented" id="subjFilterSeg">
      <button type="button" data-arch="0" class="${!showArchived ? 'active' : ''}">Active (${state.activeSummaries.length})</button>
      <button type="button" data-arch="1" class="${showArchived ? 'active' : ''}">Archived (${state.archivedSummaries.length})</button>
    </div>

    ${
      !list.length
        ? `<div class="card col" style="align-items:center;text-align:center;padding:24px;gap:8px">
            <div class="h3">${showArchived ? 'No archived subjects' : 'No matching subjects'}</div>
            <div class="muted">${showArchived ? 'Archived subjects will appear here.' : 'Add a subject or import your timetable.'}</div>
          </div>`
        : list
            .map((summary) => {
              const s = summary.subject;
              const daysText = s.scheduleDays.map((d) => shortWeekdayLabel(d)).join(', ');
              return `
                <div class="card clickable col" data-subject-id="${s.id}" style="gap:10px">
                  <div class="row-between">
                    <div class="row flex-1">
                      <span style="width:11px;height:11px;border-radius:999px;background:${s.colorHex};flex-shrink:0"></span>
                      <div class="col flex-1" style="gap:1px">
                        <div class="h3">${escapeHtml(s.code)} · ${escapeHtml(s.name)}</div>
                        <div class="micro">${escapeHtml([s.instructor, daysText].filter(Boolean).join(' • '))}</div>
                      </div>
                    </div>
                    ${renderBandBadge(summary.combinedMetrics.statusBand)}
                  </div>

                  ${
                    s.hasTheory
                      ? `<div class="col" style="gap:4px">
                          <div class="row-between">
                            <span class="micro" style="font-weight:600">Theory (${summary.theoryMetrics.attendedCount}/${summary.theoryMetrics.conductedCount})</span>
                            <span class="micro" style="color:${summary.theoryMetrics.statusBand.color};font-weight:700">
                              ${formatPercentText(summary.theoryMetrics.percentage)} · ${escapeHtml(summary.theoryMetrics.guidanceText)}
                            </span>
                          </div>
                          ${renderBarFill(summary.theoryMetrics.percentage, summary.theoryMetrics.statusBand.color)}
                        </div>`
                      : ''
                  }

                  ${
                    s.hasPractical
                      ? `<div class="col" style="gap:4px">
                          <div class="row-between">
                            <span class="micro" style="font-weight:600">Practical (${summary.practicalMetrics.attendedCount}/${summary.practicalMetrics.conductedCount})</span>
                            <span class="micro" style="color:${summary.practicalMetrics.statusBand.color};font-weight:700">
                              ${formatPercentText(summary.practicalMetrics.percentage)} · ${escapeHtml(summary.practicalMetrics.guidanceText)}
                            </span>
                          </div>
                          ${renderBarFill(summary.practicalMetrics.percentage, summary.practicalMetrics.statusBand.color)}
                        </div>`
                      : ''
                  }

                  <div class="row-between" style="padding-top:2px">
                    <span class="micro">Target: ${Math.round(s.targetPercent)}%</span>
                    <span class="micro" style="font-weight:600;color:var(--primary)">Streak: ${summary.currentStreak} (Best ${summary.longestStreak})</span>
                  </div>
                </div>
              `;
            })
            .join('')
    }
  `;

  container.querySelector('#subjImportBtn').onclick = onOpenImport;
  container.querySelector('#subjAddBtn').onclick = onOpenAddSubject;

  const searchInput = container.querySelector('#subjSearch');
  searchInput.oninput = (e) => {
    viewState.subjectQuery = e.target.value;
    const pos = e.target.selectionStart;
    renderSubjectsView(container, state, viewState, { onOpenSubject, onOpenAddSubject, onOpenImport });
    const nextInput = container.querySelector('#subjSearch');
    nextInput.focus();
    nextInput.setSelectionRange(pos, pos);
  };

  container.querySelectorAll('#subjFilterSeg button').forEach((btn) => {
    btn.onclick = () => {
      viewState.showArchivedSubjects = btn.dataset.arch === '1';
      renderSubjectsView(container, state, viewState, { onOpenSubject, onOpenAddSubject, onOpenImport });
    };
  });

  container.querySelectorAll('[data-subject-id]').forEach((card) => {
    card.onclick = () => onOpenSubject(Number(card.dataset.subjectId));
  });
}
