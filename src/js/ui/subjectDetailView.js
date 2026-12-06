import { simulateWhatIf } from '../domain/attendanceCalculator.js';
import { formatDisplayDate } from '../domain/dateUtils.js';
import { ClassType } from '../domain/models.js';
import { icon } from '../icons.js';
import {
  escapeHtml,
  formatPercentText,
  renderBandBadge,
  renderRing,
  renderStatusPill,
} from './components.js';

export function renderSubjectDetailView(
  container,
  summary,
  detailState,
  { onBack, onEditSubject, onToggleArchive, onDeleteSubject, onOpenAddLog, onOpenEditLog }
) {
  const s = summary.subject;
  const m = summary.combinedMetrics;
  const simType = detailState.simType ?? (s.hasTheory ? ClassType.THEORY.code : ClassType.PRACTICAL.code);
  const attendMore = detailState.attendMore ?? 0;
  const missMore = detailState.missMore ?? 0;
  const logFilter = detailState.logFilter ?? null;

  const baseSim = simType === ClassType.PRACTICAL.code ? summary.practicalMetrics : summary.theoryMetrics;
  const simResult = simulateWhatIf({
    attendedCount: baseSim.attendedCount,
    conductedCount: baseSim.conductedCount,
    targetPercent: s.targetPercent,
    attendMore,
    missMore,
    classType: simType,
  });

  const filteredLogs = logFilter ? summary.logs.filter((l) => l.classType === logFilter) : summary.logs;

  const renderMetricCard = (title, metrics, classTypeCode) => `
    <div class="card col" style="align-items:center;text-align:center;gap:8px;padding:14px">
      <div class="row-between" style="width:100%">
        <span class="h3">${title}</span>
        ${renderBandBadge(metrics.statusBand)}
      </div>
      ${renderRing({ percentage: metrics.percentage, color: metrics.statusBand.color, size: 78, stroke: 7 })}
      <div class="micro" style="font-weight:700;color:${metrics.statusBand.color}">${escapeHtml(metrics.guidanceText)}</div>
      <div class="micro">${metrics.attendedCount}/${metrics.conductedCount} sessions</div>
      <button type="button" class="btn btn-outline btn-sm btn-block" data-add-log="${classTypeCode}">+ Log ${title}</button>
    </div>
  `;

  container.innerHTML = `
    <div class="row-between">
      <div class="row flex-1">
        <button type="button" class="icon-btn" id="sdBack" aria-label="Back">${icon('back', 20)}</button>
        <div class="col flex-1" style="gap:1px">
          <span class="micro" style="color:${s.colorHex};font-weight:700">${escapeHtml(s.code)}</span>
          <h1 class="h2" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(s.name)}</h1>
        </div>
      </div>
      <div class="row" style="gap:6px">
        <button type="button" class="icon-btn" id="sdEdit" title="Edit">${icon('edit', 17)}</button>
        <button type="button" class="icon-btn" id="sdArchive" title="Archive">${icon('archive', 17)}</button>
        <button type="button" class="icon-btn" id="sdDelete" title="Delete" style="color:var(--red)">${icon('trash', 17)}</button>
      </div>
    </div>

    <div class="${s.hasTheory && s.hasPractical ? 'grid-2' : 'col'}">
      ${s.hasTheory ? renderMetricCard('Theory', summary.theoryMetrics, ClassType.THEORY.code) : ''}
      ${s.hasPractical ? renderMetricCard('Practical', summary.practicalMetrics, ClassType.PRACTICAL.code) : ''}
    </div>

    <div class="card col" style="gap:10px">
      <div class="h3">Session Breakdown</div>
      <div class="${s.hasTheory ? 'grid-5' : 'grid-2'}" style="${s.hasTheory ? '' : 'grid-template-columns:repeat(3,1fr)'}">
        <div class="metric-box"><div style="font-weight:800;color:#10B981">${m.presentCount}</div><div class="micro">Present</div></div>
        <div class="metric-box"><div style="font-weight:800;color:#EF4444">${m.absentCount}</div><div class="micro">Absent</div></div>
        ${
          s.hasTheory
            ? `<div class="metric-box"><div style="font-weight:800;color:#4F46E5">${m.extraClassCount}</div><div class="micro">Extra</div></div>
               <div class="metric-box"><div style="font-weight:800;color:#F59E0B">${m.replacedCount}</div><div class="micro">Replaced</div></div>`
            : ''
        }
        <div class="metric-box"><div style="font-weight:800;color:#64748B">${m.cancelledCount}</div><div class="micro">Cancel</div></div>
      </div>
      <div class="divider"></div>
      <div class="row-between">
        <span class="micro" style="font-weight:700">Current Streak: ${summary.currentStreak}</span>
        <span class="micro">Best Streak: ${summary.longestStreak}</span>
      </div>
    </div>

    <div class="card col" style="gap:10px">
      <div class="row-between">
        <div class="h3">What-If Skip Calculator</div>
        <span class="pill" style="background:${simResult.statusBand.color}1F;color:${simResult.statusBand.color}">${formatPercentText(simResult.percentage)}</span>
      </div>
      ${
        s.hasTheory && s.hasPractical
          ? `<div class="segmented" id="simTypeSeg">
              <button type="button" data-type="theory" class="${simType === 'theory' ? 'active' : ''}">Theory</button>
              <button type="button" data-type="practical" class="${simType === 'practical' ? 'active' : ''}">Practical</button>
            </div>`
          : ''
      }
      <div class="micro" style="font-weight:600;color:${simResult.statusBand.color}">${escapeHtml(simResult.guidanceText)} (${simResult.attendedCount}/${simResult.conductedCount})</div>
      <div class="grid-2">
        <div class="row-between metric-box" style="padding:8px 10px">
          <span class="micro" style="font-weight:700">Attend +${attendMore}</span>
          <div class="row" style="gap:4px">
            <button type="button" class="btn btn-outline btn-sm" id="simAttMinus">−</button>
            <button type="button" class="btn btn-primary btn-sm" id="simAttPlus">+</button>
          </div>
        </div>
        <div class="row-between metric-box" style="padding:8px 10px">
          <span class="micro" style="font-weight:700">Skip +${missMore}</span>
          <div class="row" style="gap:4px">
            <button type="button" class="btn btn-outline btn-sm" id="simMissMinus">−</button>
            <button type="button" class="btn btn-danger btn-sm" id="simMissPlus">+</button>
          </div>
        </div>
      </div>
      ${
        attendMore > 0 || missMore > 0
          ? `<button type="button" class="btn btn-ghost btn-sm" id="simReset">Reset Simulation</button>`
          : ''
      }
    </div>

    <div class="row-between">
      <h2 class="h2">History (${filteredLogs.length})</h2>
      <button type="button" class="btn btn-outline btn-sm" id="sdLogBtn">${icon('plus', 15)} Log</button>
    </div>

    ${
      s.hasTheory && s.hasPractical
        ? `<div class="chip-wrap" id="histFilter">
            <button type="button" class="chip ${logFilter == null ? 'active' : ''}" data-filter="">All</button>
            <button type="button" class="chip ${logFilter === 'theory' ? 'active' : ''}" data-filter="theory">Theory</button>
            <button type="button" class="chip ${logFilter === 'practical' ? 'active' : ''}" data-filter="practical">Practical</button>
          </div>`
        : ''
    }

    ${
      !filteredLogs.length
        ? `<div class="card muted" style="text-align:center">No sessions logged yet.</div>`
        : filteredLogs
            .map(
              (log) => `
              <div class="card clickable row-between" data-edit-log="${log.id}" style="padding:12px 14px">
                <div class="col" style="gap:2px">
                  <div style="font-weight:600;font-size:13.5px">${escapeHtml(formatDisplayDate(log.date))}</div>
                  <div class="micro">${log.classType === 'practical' ? 'Practical' : 'Theory'}${log.note ? ` · ${escapeHtml(log.note)}` : ''}</div>
                </div>
                ${renderStatusPill(log.status)}
              </div>`
            )
            .join('')
    }
  `;

  const rerender = () =>
    renderSubjectDetailView(container, summary, detailState, {
      onBack,
      onEditSubject,
      onToggleArchive,
      onDeleteSubject,
      onOpenAddLog,
      onOpenEditLog,
    });

  container.querySelector('#sdBack').onclick = onBack;
  container.querySelector('#sdEdit').onclick = () => onEditSubject(s);
  container.querySelector('#sdArchive').onclick = () => onToggleArchive(s, !s.isArchived);
  container.querySelector('#sdDelete').onclick = () => onDeleteSubject(s);
  container.querySelector('#sdLogBtn').onclick = () =>
    onOpenAddLog(s.id, s.hasTheory ? ClassType.THEORY.code : ClassType.PRACTICAL.code);

  container.querySelectorAll('[data-add-log]').forEach((b) => {
    b.onclick = () => onOpenAddLog(s.id, b.dataset.addLog);
  });
  container.querySelectorAll('#simTypeSeg button').forEach((b) => {
    b.onclick = () => {
      if (detailState.simType !== b.dataset.type) {
        detailState.simType = b.dataset.type;
        detailState.attendMore = 0;
        detailState.missMore = 0;
        rerender();
      }
    };
  });
  container.querySelector('#simAttPlus').onclick = () => {
    detailState.attendMore = attendMore + 1;
    rerender();
  };
  container.querySelector('#simAttMinus').onclick = () => {
    detailState.attendMore = Math.max(0, attendMore - 1);
    rerender();
  };
  container.querySelector('#simMissPlus').onclick = () => {
    detailState.missMore = missMore + 1;
    rerender();
  };
  container.querySelector('#simMissMinus').onclick = () => {
    detailState.missMore = Math.max(0, missMore - 1);
    rerender();
  };
  container.querySelector('#simReset')?.addEventListener('click', () => {
    detailState.attendMore = 0;
    detailState.missMore = 0;
    rerender();
  });
  container.querySelectorAll('#histFilter button').forEach((b) => {
    b.onclick = () => {
      detailState.logFilter = b.dataset.filter || null;
      rerender();
    };
  });
  container.querySelectorAll('[data-edit-log]').forEach((row) => {
    row.onclick = () => {
      const log = summary.logs.find((l) => l.id === Number(row.dataset.editLog));
      if (log) onOpenEditLog(log);
    };
  });
}
