import { todayIso } from '../domain/dateUtils.js';
import {
  AttendanceStatus,
  ClassType,
  HolidayKind,
  SubjectColorPalette,
  statusesForClassType,
} from '../domain/models.js';
import { icon } from '../icons.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatPercentText(pct) {
  if (pct == null || Number.isNaN(pct)) return '—';
  return pct % 1 === 0 ? `${Math.round(pct)}%` : `${pct.toFixed(1)}%`;
}

export function renderRing({ percentage, color, size = 76, stroke = 7, subtitle = '' }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const frac = percentage == null ? 0 : Math.max(0, Math.min(1, percentage / 100));
  const offset = c * (1 - frac);
  const trackColor = color === '#ffffff' ? 'rgba(255,255,255,0.22)' : 'var(--surface-alt)';
  return `
    <div class="ring-wrap" style="width:${size}px;height:${size}px">
      <svg width="${size}" height="${size}">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${trackColor}" stroke-width="${stroke}"/>
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round"
          stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" style="transition:stroke-dashoffset 0.6s cubic-bezier(0.22,1,0.36,1)"/>
      </svg>
      <div class="ring-center">
        <span style="font-weight:700;font-size:${size < 70 ? 13 : 16}px">${formatPercentText(percentage)}</span>
        ${subtitle ? `<span style="font-size:10px;opacity:0.8">${escapeHtml(subtitle)}</span>` : ''}
      </div>
    </div>
  `;
}

export function renderBandBadge(band) {
  return `<span class="pill" style="background:${band.color}1F;color:${band.color}">${escapeHtml(band.label)}</span>`;
}

export function renderStatusPill(statusCode) {
  const st = Object.values(AttendanceStatus).find((s) => s.code === statusCode) || AttendanceStatus.PRESENT;
  return `<span class="pill" style="background:${st.color}1F;color:${st.color}">${escapeHtml(st.label)}</span>`;
}

export function renderBarFill(percentage, color) {
  const w = percentage == null ? 0 : Math.max(0, Math.min(100, percentage));
  return `<div class="bar-track"><div class="bar-fill" style="width:${w}%;background:${color}"></div></div>`;
}

export function renderQuickButtons({ subjectId, classType, currentStatus }) {
  const options = statusesForClassType(classType);
  return `
    <div class="quick-row">
      ${options
        .map((st) => {
          const selected = currentStatus === st.code;
          return `<button type="button" class="quick-btn ${selected ? 'selected' : ''}"
            data-action="quick-mark"
            data-subject-id="${subjectId}"
            data-class-type="${classType}"
            data-status="${st.code}"
            title="${escapeHtml(st.label)}"
            style="${selected ? `background:${st.color}` : ''}">${st.shortCode}</button>`;
        })
        .join('')}
    </div>
  `;
}

export function openModal(modalRoot, html, onBind) {
  modalRoot.innerHTML = `<div class="modal-backdrop" id="modalBackdrop"><div class="modal-sheet" role="dialog" aria-modal="true">${html}</div></div>`;
  const close = () => {
    modalRoot.innerHTML = '';
  };
  modalRoot.querySelector('#modalBackdrop').addEventListener('click', (e) => {
    if (e.target.id === 'modalBackdrop') close();
  });
  onBind(modalRoot.querySelector('.modal-sheet'), close);
}

export function openSubjectModal(modalRoot, { initial = null, defaultTarget = 75, onSave }) {
  let colorHex = initial?.colorHex || SubjectColorPalette[0];
  let days = new Set(initial?.scheduleDays || [1, 3, 5]);
  let prDays = new Set(initial?.practicalDays?.length ? initial.practicalDays : initial?.scheduleDays || [2, 4]);
  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const renderModal = (sheet, close) => {
    const hasTheoryChecked = sheet ? sheet.querySelector('#fTheory')?.checked ?? true : initial?.hasTheory ?? true;
    const hasPracticalChecked = sheet ? sheet.querySelector('#fPractical')?.checked ?? false : initial?.hasPractical ?? false;

    const html = `
      <div class="row-between">
        <h2 class="h2">${initial ? 'Edit Subject' : 'Add Subject'}</h2>
        <button type="button" class="icon-btn" id="mClose">${icon('plus', 18)}</button>
      </div>
      <div class="field"><label>Subject Code</label><input id="fCode" class="input" placeholder="e.g. CS201 / MATH101" value="${escapeHtml(sheet ? sheet.querySelector('#fCode').value : initial?.code || '')}"/></div>
      <div class="field"><label>Subject Name</label><input id="fName" class="input" placeholder="e.g. Data Structures / Calculus" value="${escapeHtml(sheet ? sheet.querySelector('#fName').value : initial?.name || '')}"/></div>
      <div class="grid-2">
        <div class="field"><label>Faculty Name / Initials</label><input id="fInst" class="input" placeholder="Dr. Rao" value="${escapeHtml(sheet ? sheet.querySelector('#fInst').value : initial?.instructor || '')}"/></div>
        <div class="field"><label>Target %</label><input id="fTarget" class="input" type="number" min="1" max="100" value="${sheet ? sheet.querySelector('#fTarget').value : initial?.targetPercent ?? defaultTarget}"/></div>
      </div>
      <div class="row" style="gap:16px">
        <label class="check-row"><input type="checkbox" id="fTheory" ${hasTheoryChecked ? 'checked' : ''}/> Theory</label>
        <label class="check-row"><input type="checkbox" id="fPractical" ${hasPracticalChecked ? 'checked' : ''}/> Practical / Lab</label>
      </div>
      ${
        hasTheoryChecked
          ? `<div class="field">
              <label>${hasPracticalChecked ? 'Theory Days (Mon–Sat)' : 'Class Days (Mon–Sat)'}</label>
              <div class="chip-wrap" id="fDays">
                ${dayNames
                  .map((d, idx) => `<button type="button" class="chip ${days.has(idx + 1) ? 'active' : ''}" data-day="${idx + 1}">${d}</button>`)
                  .join('')}
              </div>
            </div>`
          : ''
      }
      ${
        hasPracticalChecked
          ? `<div class="field">
              <label>Practical / Lab Days (Mon–Sat)</label>
              <div class="chip-wrap" id="fPrDays">
                ${dayNames
                  .map((d, idx) => `<button type="button" class="chip ${prDays.has(idx + 1) ? 'active' : ''}" data-day="${idx + 1}">${d}</button>`)
                  .join('')}
              </div>
            </div>`
          : ''
      }
      <div class="field">
        <label>Accent Color</label>
        <div class="row" style="gap:10px" id="fColors">
          ${SubjectColorPalette.map(
            (hex) => `<button type="button" class="color-swatch ${hex === colorHex ? 'active' : ''}" data-color="${hex}" style="background:${hex}"></button>`
          ).join('')}
        </div>
      </div>
      <div id="fErr" class="micro" style="color:var(--red)"></div>
      <button type="button" class="btn btn-primary btn-block" id="mSave">${initial ? 'Save Changes' : 'Add Subject'}</button>
    `;

    sheet.innerHTML = html;
    sheet.querySelector('#mClose').style.transform = 'rotate(45deg)';
    sheet.querySelector('#mClose').onclick = close;
    sheet.querySelector('#fTheory').onchange = () => {
      if (!sheet.querySelector('#fTheory').checked && !sheet.querySelector('#fPractical').checked) {
        sheet.querySelector('#fTheory').checked = true;
      }
      renderModal(sheet, close);
    };
    sheet.querySelector('#fPractical').onchange = () => {
      if (!sheet.querySelector('#fPractical').checked && !sheet.querySelector('#fTheory').checked) {
        sheet.querySelector('#fPractical').checked = true;
      }
      renderModal(sheet, close);
    };
    sheet.querySelectorAll('#fDays button').forEach((btn) => {
      btn.onclick = () => {
        const d = Number(btn.dataset.day);
        if (days.has(d)) days.delete(d);
        else days.add(d);
        btn.classList.toggle('active', days.has(d));
      };
    });
    sheet.querySelectorAll('#fPrDays button').forEach((btn) => {
      btn.onclick = () => {
        const d = Number(btn.dataset.day);
        if (prDays.has(d)) prDays.delete(d);
        else prDays.add(d);
        btn.classList.toggle('active', prDays.has(d));
      };
    });
    sheet.querySelectorAll('#fColors button').forEach((btn) => {
      btn.onclick = () => {
        colorHex = btn.dataset.color;
        sheet.querySelectorAll('#fColors button').forEach((b) => b.classList.toggle('active', b === btn));
      };
    });
    sheet.querySelector('#mSave').onclick = () => {
      const code = sheet.querySelector('#fCode').value.trim();
      const name = sheet.querySelector('#fName').value.trim();
      if (!code || !name) {
        sheet.querySelector('#fErr').textContent = 'Subject code and name are required.';
        return;
      }
      const hasTheory = sheet.querySelector('#fTheory').checked;
      const hasPractical = sheet.querySelector('#fPractical').checked;
      onSave({
        subjectId: initial?.id ?? null,
        code,
        name,
        instructor: sheet.querySelector('#fInst').value.trim(),
        targetPercent: Number(sheet.querySelector('#fTarget').value) || defaultTarget,
        colorHex,
        hasTheory: hasTheory || !hasPractical,
        hasPractical,
        scheduleDays: hasTheory ? Array.from(days).sort((a, b) => a - b) : [],
        practicalDays: hasPractical ? Array.from(prDays).sort((a, b) => a - b) : [],
      });
      close();
    };
  };

  openModal(modalRoot, '', (sheet, close) => renderModal(sheet, close));
}

export function openLogModal(modalRoot, { subjects, initialLog = null, initialSubjectId = null, initialClassType = null, initialDate = todayIso(), onSave, onDelete }) {
  if (!subjects.length) return;
  let subjectId = initialLog?.subjectId ?? initialSubjectId ?? subjects[0].id;
  const pickDefaultClassType = (sid) => {
    const s = subjects.find((x) => x.id === sid);
    if (!s) return ClassType.THEORY.code;
    if (s.hasTheory) return ClassType.THEORY.code;
    return s.hasPractical ? ClassType.PRACTICAL.code : ClassType.THEORY.code;
  };
  let classType = initialLog?.classType ?? initialClassType ?? pickDefaultClassType(subjectId);
  let status = initialLog?.status ?? AttendanceStatus.PRESENT.code;
  let date = initialLog?.date ?? initialDate;

  const renderInner = (sheet, close) => {
    const selectedSubject = subjects.find((s) => s.id === subjectId) || subjects[0];
    if (classType === ClassType.THEORY.code && !selectedSubject.hasTheory && selectedSubject.hasPractical) {
      classType = ClassType.PRACTICAL.code;
    } else if (classType === ClassType.PRACTICAL.code && !selectedSubject.hasPractical && selectedSubject.hasTheory) {
      classType = ClassType.THEORY.code;
    }

    const allowedStatuses = statusesForClassType(classType);
    if (!allowedStatuses.some((x) => x.code === status)) {
      status = AttendanceStatus.PRESENT.code;
    }

    sheet.innerHTML = `
      <div class="row-between">
        <h2 class="h2">${initialLog ? 'Edit Attendance Log' : 'Log Attendance'}</h2>
        <button type="button" class="icon-btn" id="mClose" style="transform:rotate(45deg)">${icon('plus', 18)}</button>
      </div>
      <div class="field">
        <label>Subject</label>
        <select class="select" id="lSubj">
          ${subjects.map((s) => `<option value="${s.id}" ${s.id === subjectId ? 'selected' : ''}>${escapeHtml(s.code)} — ${escapeHtml(s.name)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>Date</label>
        <input type="date" class="input" id="lDate" value="${escapeHtml(date)}"/>
      </div>
      <div class="field">
        <label>Session Type</label>
        <div class="segmented" id="lTypeSeg">
          ${selectedSubject.hasTheory ? `<button type="button" data-type="theory" class="${classType === 'theory' ? 'active' : ''}">Theory</button>` : ''}
          ${selectedSubject.hasPractical ? `<button type="button" data-type="practical" class="${classType === 'practical' ? 'active' : ''}">Practical</button>` : ''}
        </div>
      </div>
      <div class="field">
        <label>Status (${classType === 'practical' ? 'Practical: P / A / C only' : 'Theory: P / A / C / R / E'})</label>
        <div class="chip-wrap" id="lStatusWrap">
          ${allowedStatuses
            .map(
              (st) => `<button type="button" class="chip ${status === st.code ? 'active' : ''}"
                data-status="${st.code}"
                style="${status === st.code ? `background:${st.color};border-color:${st.color}` : ''}">${escapeHtml(st.label)}</button>`
            )
            .join('')}
        </div>
      </div>
      <div class="field">
        <label>Note (optional)</label>
        <input class="input" id="lNote" placeholder="e.g. Replaced by CAP / Extra session" value="${escapeHtml(initialLog?.note || '')}"/>
      </div>
      <div class="row" style="gap:8px">
        ${initialLog ? `<button type="button" class="btn btn-danger-outline" id="lDelete">Delete</button>` : ''}
        <button type="button" class="btn btn-primary flex-1" id="lSave">${initialLog ? 'Update Log' : 'Save Log'}</button>
      </div>
    `;

    sheet.querySelector('#mClose').onclick = close;
    sheet.querySelector('#lSubj').onchange = (e) => {
      subjectId = Number(e.target.value);
      classType = pickDefaultClassType(subjectId);
      renderInner(sheet, close);
    };
    sheet.querySelector('#lDate').onchange = (e) => {
      date = e.target.value || todayIso();
    };
    sheet.querySelectorAll('#lTypeSeg button').forEach((btn) => {
      btn.onclick = () => {
        classType = btn.dataset.type;
        renderInner(sheet, close);
      };
    });
    sheet.querySelectorAll('#lStatusWrap button').forEach((btn) => {
      btn.onclick = () => {
        status = btn.dataset.status;
        renderInner(sheet, close);
      };
    });
    sheet.querySelector('#lSave').onclick = () => {
      onSave({
        logId: initialLog?.id ?? null,
        subjectId,
        date: sheet.querySelector('#lDate').value || todayIso(),
        classType,
        status,
        note: sheet.querySelector('#lNote').value.trim(),
      });
      close();
    };
    sheet.querySelector('#lDelete')?.addEventListener('click', () => {
      onDelete(initialLog.id);
      close();
    });
  };

  openModal(modalRoot, '', renderInner);
}

export function openAddHolidayModal(modalRoot, { initialDate = todayIso(), onSave }) {
  let kind = HolidayKind.CUSTOM.code;
  const html = `
    <div class="row-between">
      <h2 class="h2">Add Custom Holiday</h2>
      <button type="button" class="icon-btn" id="mClose" style="transform:rotate(45deg)">${icon('plus', 18)}</button>
    </div>
    <div class="field"><label>Date</label><input type="date" class="input" id="hDate" value="${escapeHtml(initialDate)}"/></div>
    <div class="field"><label>Holiday Title</label><input class="input" id="hTitle" placeholder="e.g. College Annual Day"/></div>
    <div class="field">
      <label>Category</label>
      <div class="chip-wrap" id="hKindWrap">
        <button type="button" class="chip active" data-kind="${HolidayKind.CUSTOM.code}">College / Custom</button>
        <button type="button" class="chip" data-kind="${HolidayKind.LOCAL.code}">Western Odisha / Local</button>
        <button type="button" class="chip" data-kind="${HolidayKind.NATIONAL.code}">National</button>
      </div>
    </div>
    <div id="hErr" class="micro" style="color:var(--red)"></div>
    <button type="button" class="btn btn-primary btn-block" id="hSave">Add Holiday</button>
  `;
  openModal(modalRoot, html, (sheet, close) => {
    sheet.querySelector('#mClose').onclick = close;
    sheet.querySelectorAll('#hKindWrap button').forEach((btn) => {
      btn.onclick = () => {
        kind = btn.dataset.kind;
        sheet.querySelectorAll('#hKindWrap button').forEach((b) => b.classList.toggle('active', b === btn));
      };
    });
    sheet.querySelector('#hSave').onclick = () => {
      const title = sheet.querySelector('#hTitle').value.trim();
      const date = sheet.querySelector('#hDate').value || todayIso();
      if (!title) {
        sheet.querySelector('#hErr').textContent = 'Please enter a holiday name.';
        return;
      }
      onSave({ date, title, kind });
      close();
    };
  });
}
