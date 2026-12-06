import { shortWeekdayLabel } from '../domain/dateUtils.js';
import { SubjectColorPalette } from '../domain/models.js';
import { syncSlotsWithDays } from '../domain/timetableImporter.js';
import { icon } from '../icons.js';
import { escapeHtml, openModal } from './components.js';

export function renderTimetableImportView(
  container,
  modalRoot,
  defaultTargetPercent,
  importState,
  { onBack, onImportDrafts }
) {
  if (!importState.drafts) {
    importState.drafts = [
      {
        localId: 1,
        code: '',
        name: '',
        instructor: '',
        hasTheory: true,
        hasPractical: false,
        scheduleDays: [1, 3, 5],
        practicalDays: [],
        theoryTime: '',
        practicalTime: '',
        timetableSlots: syncSlotsWithDays([], true, [1, 3, 5], false, []),
        targetPercent: defaultTargetPercent,
        colorHex: SubjectColorPalette[0],
        selected: true,
      },
    ];
    importState.nextId = 2;
    importState.previewTab = 'subjects';
    importState.gridDay = 1;
    importState.replaceExisting = false;
  }

  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const selectedCount = importState.drafts.filter((d) => d.selected && d.name.trim().length > 0).length;

  const rerender = () =>
    renderTimetableImportView(container, modalRoot, defaultTargetPercent, importState, { onBack, onImportDrafts });

  const renderGridDayCards = () => {
    const day = importState.gridDay || 1;
    const dayDrafts = importState.drafts.filter(
      (d) =>
        d.selected &&
        d.name.trim().length > 0 &&
        (d.scheduleDays.includes(day) || (d.practicalDays || []).includes(day))
    );
    if (!dayDrafts.length) {
      return `<div class="card muted" style="text-align:center">No subjects scheduled on ${shortWeekdayLabel(day)}. Switch to "Add Subjects" to assign weekdays.</div>`;
    }
    return dayDrafts
      .map((d) => {
        const slotsToday = (d.timetableSlots || []).filter((s) => s.dayOfWeek === day);
        const slotDesc = slotsToday.length
          ? slotsToday.map((s) => [s.timeRange, s.classType === 'practical' ? 'Practical' : 'Theory'].filter(Boolean).join(' ')).join(' • ')
          : [d.hasTheory && d.scheduleDays.includes(day) ? 'Theory' : '', d.hasPractical && (d.practicalDays || []).includes(day) ? 'Practical' : '']
              .filter(Boolean)
              .join(' • ');
        return `
          <div class="card row" style="padding:12px 14px;gap:10px">
            <span class="pill" style="background:${d.colorHex}1F;color:${d.colorHex}">${escapeHtml(d.code || 'SUB')}</span>
            <div class="col flex-1" style="gap:2px">
              <div class="h3">${escapeHtml(d.name)}</div>
              <div class="micro">${escapeHtml([slotDesc, d.instructor].filter(Boolean).join(' · '))}</div>
            </div>
          </div>`;
      })
      .join('');
  };

  container.innerHTML = `
    <div class="row" style="gap:10px">
      <button type="button" class="icon-btn" id="impBack" aria-label="Back">${icon('back', 20)}</button>
      <div class="col flex-1" style="gap:1px">
        <h1 class="h2">Timetable Builder</h1>
        <span class="micro">Add your subjects, weekdays & optional class times manually</span>
      </div>
    </div>

    <div class="row-between">
      <h2 class="h2">Manual Schedule (${selectedCount} ready)</h2>
      <button type="button" class="btn btn-outline btn-sm" id="addCustomDraftBtn">${icon('plus', 14)} Add Subject</button>
    </div>

    <div class="segmented" id="impPreviewSeg">
      <button type="button" data-ptab="subjects" class="${importState.previewTab === 'subjects' ? 'active' : ''}">Add Subjects</button>
      <button type="button" data-ptab="grid" class="${importState.previewTab === 'grid' ? 'active' : ''}">Mon–Sat Grid</button>
    </div>

    ${
      importState.previewTab === 'grid'
        ? `
      <div class="chip-scroll" id="impGridDays">
        ${[1, 2, 3, 4, 5, 6]
          .map((d) => {
            const count = importState.drafts.filter(
              (dr) => dr.selected && dr.name.trim() && (dr.scheduleDays.includes(d) || (dr.practicalDays || []).includes(d))
            ).length;
            return `<button type="button" class="chip ${importState.gridDay === d ? 'active' : ''}" data-gday="${d}">${shortWeekdayLabel(d)} (${count})</button>`;
          })
          .join('')}
      </div>
      ${renderGridDayCards()}
    `
        : importState.drafts
            .map(
              (d, idx) => `
              <div class="card col" style="gap:10px" data-draft-idx="${idx}">
                <div class="row-between">
                  <label class="check-row" style="font-weight:700">
                    <input type="checkbox" class="d-select" ${d.selected ? 'checked' : ''}/>
                    <span style="color:${d.colorHex}">${escapeHtml(d.code || `SUB ${idx + 1}`)}</span>
                  </label>
                  <button type="button" class="icon-btn d-remove" title="Remove" style="color:var(--red)">${icon('trash', 15)}</button>
                </div>
                <div class="grid-2">
                  <div class="field"><label>Code</label><input class="input d-code" placeholder="CS101" value="${escapeHtml(d.code)}"/></div>
                  <div class="field"><label>Faculty</label><input class="input d-inst" placeholder="Optional" value="${escapeHtml(d.instructor)}"/></div>
                </div>
                <div class="field"><label>Subject Name *</label><input class="input d-name" placeholder="Data Structures" value="${escapeHtml(d.name)}"/></div>
                <div class="row" style="gap:16px">
                  <label class="check-row"><input type="checkbox" class="d-theory" ${d.hasTheory ? 'checked' : ''}/> Theory</label>
                  <label class="check-row"><input type="checkbox" class="d-practical" ${d.hasPractical ? 'checked' : ''}/> Practical / Lab</label>
                </div>
                ${
                  d.hasTheory
                    ? `<div class="field"><label>Theory Time (Optional)</label><input class="input d-thtime" placeholder="e.g. 10:00 - 11:00" value="${escapeHtml(d.theoryTime || '')}"/></div>
                       <div class="field">
                        <label>${d.hasPractical ? 'Theory Days' : 'Class Days'}</label>
                        <div class="chip-wrap">
                          ${dayNames
                            .map(
                              (dn, dIdx) =>
                                `<button type="button" class="chip d-day ${d.scheduleDays.includes(dIdx + 1) ? 'active' : ''}" data-day="${dIdx + 1}">${dn}</button>`
                            )
                            .join('')}
                        </div>
                      </div>`
                    : ''
                }
                ${
                  d.hasPractical
                    ? `<div class="field"><label>Practical / Lab Time (Optional)</label><input class="input d-prtime" placeholder="e.g. 02:00 - 05:00" value="${escapeHtml(d.practicalTime || '')}"/></div>
                       <div class="field">
                        <label>Practical / Lab Days</label>
                        <div class="chip-wrap">
                          ${dayNames
                            .map(
                              (dn, dIdx) =>
                                `<button type="button" class="chip d-prday ${(d.practicalDays || []).includes(dIdx + 1) ? 'active' : ''}" data-day="${dIdx + 1}">${dn}</button>`
                            )
                            .join('')}
                        </div>
                      </div>`
                    : ''
                }
              </div>`
            )
            .join('')
    }

    <div class="card col" style="gap:12px">
      <label class="check-row">
        <input type="checkbox" id="ttReplaceToggle" ${importState.replaceExisting ? 'checked' : ''}/>
        <span>Replace existing subjects (deletes prior subjects & logs)</span>
      </label>
      <button type="button" class="btn btn-primary btn-block" id="ttImportSubmit" ${selectedCount === 0 ? 'disabled' : ''}>
        ${icon('check', 16)} Save ${selectedCount} Subject${selectedCount === 1 ? '' : 's'} & Schedule
      </button>
    </div>
  `;

  container.querySelector('#impBack').onclick = onBack;
  container.querySelector('#addCustomDraftBtn').onclick = () => {
    const id = importState.nextId++;
    importState.drafts.push({
      localId: id,
      code: '',
      name: '',
      instructor: '',
      hasTheory: true,
      hasPractical: false,
      scheduleDays: [1, 3, 5],
      practicalDays: [],
      theoryTime: '',
      practicalTime: '',
      timetableSlots: syncSlotsWithDays([], true, [1, 3, 5], false, []),
      targetPercent: defaultTargetPercent,
      colorHex: SubjectColorPalette[id % SubjectColorPalette.length],
      selected: true,
    });
    importState.previewTab = 'subjects';
    rerender();
  };

  container.querySelectorAll('#impPreviewSeg button').forEach((b) => {
    b.onclick = () => {
      importState.previewTab = b.dataset.ptab;
      rerender();
    };
  });

  container.querySelectorAll('#impGridDays button').forEach((b) => {
    b.onclick = () => {
      importState.gridDay = Number(b.dataset.gday);
      rerender();
    };
  });

  const syncDraftSlots = (d) => {
    d.timetableSlots = syncSlotsWithDays(
      d.timetableSlots,
      d.hasTheory,
      d.scheduleDays,
      d.hasPractical,
      d.practicalDays,
      d.theoryTime || '',
      d.practicalTime || ''
    );
  };

  container.querySelectorAll('[data-draft-idx]').forEach((card) => {
    const idx = Number(card.dataset.draftIdx);
    const d = importState.drafts[idx];
    card.querySelector('.d-select').onchange = (e) => {
      d.selected = e.target.checked;
      rerender();
    };
    card.querySelector('.d-remove').onclick = () => {
      importState.drafts.splice(idx, 1);
      rerender();
    };
    card.querySelector('.d-code').oninput = (e) => {
      d.code = e.target.value;
    };
    card.querySelector('.d-inst').oninput = (e) => {
      d.instructor = e.target.value;
    };
    card.querySelector('.d-name').oninput = (e) => {
      d.name = e.target.value;
    };
    card.querySelector('.d-thtime')?.addEventListener('input', (e) => {
      d.theoryTime = e.target.value;
      syncDraftSlots(d);
    });
    card.querySelector('.d-prtime')?.addEventListener('input', (e) => {
      d.practicalTime = e.target.value;
      syncDraftSlots(d);
    });
    card.querySelector('.d-theory').onchange = (e) => {
      if (!e.target.checked && !d.hasPractical) {
        e.target.checked = true;
        return;
      }
      d.hasTheory = e.target.checked;
      syncDraftSlots(d);
      rerender();
    };
    card.querySelector('.d-practical').onchange = (e) => {
      if (!e.target.checked && !d.hasTheory) {
        e.target.checked = true;
        return;
      }
      d.hasPractical = e.target.checked;
      if (d.hasPractical && (!d.practicalDays || !d.practicalDays.length)) {
        d.practicalDays = [2, 4];
      }
      syncDraftSlots(d);
      rerender();
    };
    card.querySelectorAll('.d-day').forEach((btn) => {
      btn.onclick = () => {
        const day = Number(btn.dataset.day);
        if (d.scheduleDays.includes(day)) d.scheduleDays = d.scheduleDays.filter((x) => x !== day);
        else d.scheduleDays = [...d.scheduleDays, day].sort((a, b) => a - b);
        syncDraftSlots(d);
        btn.classList.toggle('active', d.scheduleDays.includes(day));
      };
    });
    card.querySelectorAll('.d-prday').forEach((btn) => {
      btn.onclick = () => {
        const day = Number(btn.dataset.day);
        const cur = d.practicalDays || [];
        if (cur.includes(day)) d.practicalDays = cur.filter((x) => x !== day);
        else d.practicalDays = [...cur, day].sort((a, b) => a - b);
        syncDraftSlots(d);
        btn.classList.toggle('active', d.practicalDays.includes(day));
      };
    });
  });

  container.querySelector('#ttReplaceToggle').onchange = (e) => {
    importState.replaceExisting = e.target.checked;
  };

  container.querySelector('#ttImportSubmit').onclick = () => {
    if (importState.replaceExisting) {
      openModal(
        modalRoot,
        `
        <h2 class="h2">Replace Existing Subjects?</h2>
        <p class="muted" style="margin:0">This deletes all current subjects and logs before saving ${selectedCount} subject(s).</p>
        <div class="grid-2">
          <button type="button" class="btn btn-ghost" id="rCancel">Cancel</button>
          <button type="button" class="btn btn-danger" id="rConfirm">Replace All</button>
        </div>
      `,
        (sheet, close) => {
          sheet.querySelector('#rCancel').onclick = close;
          sheet.querySelector('#rConfirm').onclick = () => {
            close();
            onImportDrafts(importState.drafts, true);
          };
        }
      );
    } else {
      onImportDrafts(importState.drafts, false);
    }
  };
}
