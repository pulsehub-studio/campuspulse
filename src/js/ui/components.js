import { todayIso } from '../domain/dateUtils.js';
import {
  AttendanceStatus,
  ClassType,
  HolidayKind,
  QUICK_DAILY_STATUSES,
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
  return `
    <div class="quick-row">
      ${QUICK_DAILY_STATUSES.map((st) => {
        const selected = currentStatus === st.code;
        const txt = st.code === 'present' ? 'P · Present' : st.code === 'absent' ? 'A · Absent' : 'Off · Cancel';
        return `<button type="button" class="quick-btn ${selected ? 'selected' : ''}"
          data-action="quick-mark"
          data-subject-id="${subjectId}"
          data-class-type="${classType}"
          data-status="${st.code}"
          style="${selected ? `background:${st.color}` : ''}">${txt}</button>`;
      }).join('')}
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
  let prDays = new Set(initial?.practicalDays || [2, 4]);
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
        <label>Prior Attendance Before App (Optional)</label>
        ${
          hasTheoryChecked
            ? `<div class="grid-2" style="margin-bottom:6px">
                <input id="fBaseThAtt" class="input" type="number" min="0" placeholder="TH Attended" value="${sheet ? sheet.querySelector('#fBaseThAtt')?.value || '' : initial?.baselineTheoryAttended || ''}"/>
                <input id="fBaseThCond" class="input" type="number" min="0" placeholder="TH Conducted" value="${sheet ? sheet.querySelector('#fBaseThCond')?.value || '' : initial?.baselineTheoryConducted || ''}"/>
              </div>`
            : ''
        }
        ${
          hasPracticalChecked
            ? `<div class="grid-2">
                <input id="fBasePrAtt" class="input" type="number" min="0" placeholder="PR Attended" value="${sheet ? sheet.querySelector('#fBasePrAtt')?.value || '' : initial?.baselinePracticalAttended || ''}"/>
                <input id="fBasePrCond" class="input" type="number" min="0" placeholder="PR Conducted" value="${sheet ? sheet.querySelector('#fBasePrCond')?.value || '' : initial?.baselinePracticalConducted || ''}"/>
              </div>`
            : ''
        }
      </div>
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
      const bThAtt = Math.floor(Math.max(0, Number(sheet.querySelector('#fBaseThAtt')?.value) || 0));
      const bThCond = Math.floor(Math.max(0, Number(sheet.querySelector('#fBaseThCond')?.value) || 0));
      const bPrAtt = Math.floor(Math.max(0, Number(sheet.querySelector('#fBasePrAtt')?.value) || 0));
      const bPrCond = Math.floor(Math.max(0, Number(sheet.querySelector('#fBasePrCond')?.value) || 0));
      if ((hasTheory && bThAtt > bThCond) || (hasPractical && bPrAtt > bPrCond)) {
        sheet.querySelector('#fErr').textContent = 'Prior attended cannot exceed conducted sessions.';
        return;
      }
      const safeTh = hasTheory || !hasPractical;
      onSave({
        subjectId: initial?.id ?? null,
        code,
        name,
        instructor: sheet.querySelector('#fInst').value.trim(),
        targetPercent: Number(sheet.querySelector('#fTarget').value) || defaultTarget,
        colorHex,
        hasTheory: safeTh,
        hasPractical,
        scheduleDays: safeTh ? Array.from(days).sort((a, b) => a - b) : [],
        practicalDays: hasPractical ? Array.from(prDays).sort((a, b) => a - b) : [],
        baselineTheoryAttended: safeTh ? bThAtt : 0,
        baselineTheoryConducted: safeTh ? bThCond : 0,
        baselinePracticalAttended: hasPractical ? bPrAtt : 0,
        baselinePracticalConducted: hasPractical ? bPrCond : 0,
      });
      close();
    };
  };

  openModal(modalRoot, '', (sheet, close) => renderModal(sheet, close));
}

export function openLogModal(modalRoot, { subjects, initialLog = null, initialSubjectId = null, initialClassType = null, initialDate = todayIso(), onSave, onRecordSwap, onDelete }) {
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
  let replacingSubjectId = subjects.find((s) => s.id !== subjectId)?.id ?? null;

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
    const otherSubjects = subjects.filter((s) => s.id !== subjectId);
    if (replacingSubjectId === subjectId || !otherSubjects.some((s) => s.id === replacingSubjectId)) {
      replacingSubjectId = otherSubjects[0]?.id ?? null;
    }

    sheet.innerHTML = `
      <div class="row-between">
        <h2 class="h2">${initialLog ? 'Edit Attendance Log' : 'Log Attendance / Swap'}</h2>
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
        <label>Status</label>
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
      ${
        status === AttendanceStatus.REPLACED.code && !initialLog && otherSubjects.length && onRecordSwap
          ? `<div class="field">
              <label>Replaced by which subject? (Auto-marks +1 attended for it)</label>
              <select class="select" id="lReplaceSubj">
                ${otherSubjects.map((s) => `<option value="${s.id}" ${s.id === replacingSubjectId ? 'selected' : ''}>${escapeHtml(s.code)} — ${escapeHtml(s.name)}</option>`).join('')}
              </select>
            </div>`
          : ''
      }
      <div class="field">
        <label>Note (optional)</label>
        <input class="input" id="lNote" placeholder="Topic, lab batch, or remark" value="${escapeHtml(initialLog?.note || '')}"/>
      </div>
      <div class="row" style="gap:8px">
        ${initialLog ? `<button type="button" class="btn btn-danger-outline" id="lDelete">Delete</button>` : ''}
        <button type="button" class="btn btn-primary flex-1" id="lSave">${initialLog ? 'Update Log' : status === AttendanceStatus.REPLACED.code && otherSubjects.length && onRecordSwap ? 'Swap & Save Both' : 'Save Log'}</button>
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
    sheet.querySelector('#lReplaceSubj')?.addEventListener('change', (e) => {
      replacingSubjectId = Number(e.target.value);
    });
    sheet.querySelector('#lSave').onclick = () => {
      const cleanDate = sheet.querySelector('#lDate').value || todayIso();
      const cleanNote = sheet.querySelector('#lNote').value.trim();
      if (status === AttendanceStatus.REPLACED.code && !initialLog && replacingSubjectId && onRecordSwap) {
        onRecordSwap({
          scheduledSubjectId: subjectId,
          replacingSubjectId,
          date: cleanDate,
          note: cleanNote,
        });
        close();
        return;
      }
      onSave({
        logId: initialLog?.id ?? null,
        subjectId,
        date: cleanDate,
        classType,
        status,
        note: cleanNote,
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

export function openPasswordPromptModal(
  modalRoot,
  { title, subtitle, confirmLabel = 'Continue', isDestructive = false, onSubmit }
) {
  const html = `
    <div class="row-between">
      <h2 class="h2">${escapeHtml(title)}</h2>
      <button type="button" class="icon-btn" id="mClose" style="transform:rotate(45deg)">${icon('plus', 18)}</button>
    </div>
    <p class="muted" style="margin:0">${escapeHtml(subtitle)}</p>
    <div class="field">
      <label>Account Password</label>
      <input type="password" class="input" id="pwPromptInput" placeholder="Enter your password" autocomplete="current-password"/>
    </div>
    <div id="pwPromptErr" class="micro" style="color:var(--red)"></div>
    <button type="button" class="btn ${isDestructive ? 'btn-danger' : 'btn-primary'} btn-block" id="pwPromptConfirm">${escapeHtml(confirmLabel)}</button>
  `;
  openModal(modalRoot, html, (sheet, close) => {
    const input = sheet.querySelector('#pwPromptInput');
    const btn = sheet.querySelector('#pwPromptConfirm');
    const err = sheet.querySelector('#pwPromptErr');
    sheet.querySelector('#mClose').onclick = close;
    btn.onclick = async () => {
      const pw = input.value;
      if (!pw) {
        err.textContent = 'Please enter your password.';
        return;
      }
      err.textContent = '';
      btn.disabled = true;
      btn.textContent = 'Working...';
      try {
        await onSubmit(pw);
        close();
      } catch (e) {
        err.textContent = e.message || 'Operation failed.';
        btn.disabled = false;
        btn.textContent = confirmLabel;
      }
    };
  });
}

export function openTermsModal(modalRoot) {
  const html = `
    <div class="row-between">
      <h2 class="h2">Terms, Conditions &amp; Privacy</h2>
      <button type="button" class="icon-btn" id="mClose" style="transform:rotate(45deg)">${icon('plus', 18)}</button>
    </div>
    <div class="col" style="gap:10px;max-height:58vh;overflow:auto;padding-right:4px">
      <div class="micro" style="color:var(--primary);font-weight:700">PulseHub Studio · CampusPulse</div>
      <p class="muted" style="margin:0">CampusPulse is a free student attendance &amp; timetable utility built with AI assistance under PulseHub Studio. By creating an account or using the app, you agree to the following:</p>
      <div style="font-weight:700;font-size:13px">1. Academic Accuracy</div>
      <p class="muted" style="margin:0">Attendance %, safe-skip counts, and holiday calendars are personal tracking aids only. Always verify official records with your college ERP.</p>
      <div style="font-weight:700;font-size:13px">2. Privacy &amp; Cloud Sync</div>
      <p class="muted" style="margin:0">Only the profile fields you enter and your subjects, timetable, logs, and holidays are stored over HTTPS in Supabase so your Android APK &amp; Web PWA stay synced. Zero third-party ads or data sales.</p>
      <div style="font-weight:700;font-size:13px">3. Complete Account Deletion</div>
      <p class="muted" style="margin:0">You can export your data or permanently erase your account and all synced cloud + local data anytime via Profile → Delete Account Permanently.</p>
      <div class="micro">Support: pconline.in@gmail.com</div>
    </div>
    <div class="grid-2">
      <a href="./terms.html" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="text-decoration:none">Full Web Page</a>
      <button type="button" class="btn btn-primary btn-sm" id="termsCloseBtn">Close</button>
    </div>
  `;
  openModal(modalRoot, html, (sheet, close) => {
    sheet.querySelector('#mClose').onclick = close;
    sheet.querySelector('#termsCloseBtn').onclick = close;
  });
}
