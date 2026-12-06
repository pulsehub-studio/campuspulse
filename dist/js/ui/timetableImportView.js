import { SubjectColorPalette } from '../domain/models.js';
import { extractTextFromPdfBytes, parseTimetableText } from '../domain/timetableImporter.js';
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
        targetPercent: defaultTargetPercent,
        colorHex: SubjectColorPalette[0],
        selected: true,
      },
    ];
    importState.nextId = 2;
    importState.pastedText = '';
    importState.replaceExisting = false;
    importState.previewImageUrl = null;
    importState.statusMessage = '';
    importState.isProcessing = false;
  }

  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const selectedCount = importState.drafts.filter((d) => d.selected && d.name.trim().length > 0).length;

  const rerender = () =>
    renderTimetableImportView(container, modalRoot, defaultTargetPercent, importState, { onBack, onImportDrafts });

  container.innerHTML = `
    <div class="row" style="gap:10px">
      <button type="button" class="icon-btn" id="impBack" aria-label="Back">${icon('back', 20)}</button>
      <div class="col flex-1" style="gap:1px">
        <h1 class="h2">Import Timetable</h1>
        <span class="micro">Upload PDF / Image, paste schedule text, or add rows</span>
      </div>
    </div>

    <div class="card col" style="gap:10px">
      <div class="row" style="gap:10px">
        <span style="color:var(--primary)">${icon('upload', 20)}</span>
        <div class="col flex-1" style="gap:2px">
          <span class="h3">Upload Timetable PDF or Photo</span>
          <span class="micro">Selectable PDFs auto-extract subjects offline; photos stay pinned above the editor for easy reference.</span>
        </div>
      </div>
      <input type="file" id="ttFileInput" accept="application/pdf,image/*" hidden/>
      <button type="button" class="btn btn-primary btn-block" id="ttChooseBtn" ${importState.isProcessing ? 'disabled' : ''}>
        ${icon('upload', 16)} ${importState.isProcessing ? 'Reading Timetable...' : 'Choose PDF or Image'}
      </button>
      ${
        importState.statusMessage
          ? `<div class="micro" style="color:var(--primary);font-weight:600">${escapeHtml(importState.statusMessage)}</div>`
          : ''
      }
      ${
        importState.previewImageUrl
          ? `<img src="${escapeHtml(importState.previewImageUrl)}" alt="Uploaded timetable preview" class="preview-img"/>`
          : ''
      }
    </div>

    <div class="card col" style="gap:10px">
      <div class="row" style="gap:8px">
        <span style="color:var(--mint)">${icon('timetable', 18)}</span>
        <span class="h3">Paste Timetable Text</span>
      </div>
      <span class="micro">Universal format support: e.g. "MON CS101 - Data Structures", "Calculus (Dr. Sen)", or "CS102 | Algorithms | Prof. Roy | Mon Wed | Theory, Lab"</span>
      <textarea id="ttPasteArea" class="input" rows="3" placeholder="MON CS101 - Data Structures&#10;TUE Data Structures Lab (Dr. Rao)&#10;MA102 | Linear Algebra | Prof. Sen | Tue Thu | Theory">${escapeHtml(importState.pastedText || '')}</textarea>
      <button type="button" class="btn btn-outline btn-block" id="ttParseBtn">Extract Subjects from Text</button>
    </div>

    <div class="row-between">
      <h2 class="h2">Subjects (${selectedCount} ready)</h2>
      <button type="button" class="btn btn-outline btn-sm" id="addCustomDraftBtn">${icon('plus', 14)} Add Subject</button>
    </div>

    ${importState.drafts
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
            <div class="field"><label>Faculty</label><input class="input d-inst" placeholder="Dr. Rao" value="${escapeHtml(d.instructor)}"/></div>
          </div>
          <div class="field"><label>Subject Name *</label><input class="input d-name" placeholder="Data Structures" value="${escapeHtml(d.name)}"/></div>
          <div class="row" style="gap:16px">
            <label class="check-row"><input type="checkbox" class="d-theory" ${d.hasTheory ? 'checked' : ''}/> Theory</label>
            <label class="check-row"><input type="checkbox" class="d-practical" ${d.hasPractical ? 'checked' : ''}/> Practical / Lab</label>
          </div>
          ${
            d.hasTheory
              ? `<div class="field">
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
              ? `<div class="field">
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
      .join('')}

    <div class="card col" style="gap:12px">
      <label class="check-row">
        <input type="checkbox" id="ttReplaceToggle" ${importState.replaceExisting ? 'checked' : ''}/>
        <span>Replace existing subjects (deletes prior subjects & logs)</span>
      </label>
      <button type="button" class="btn btn-primary btn-block" id="ttImportSubmit" ${selectedCount === 0 ? 'disabled' : ''}>
        ${icon('check', 16)} Import ${selectedCount} Subject${selectedCount === 1 ? '' : 's'}
      </button>
    </div>
  `;

  container.querySelector('#impBack').onclick = onBack;
  container.querySelector('#ttChooseBtn').onclick = () => container.querySelector('#ttFileInput').click();

  container.querySelector('#ttPasteArea').oninput = (e) => {
    importState.pastedText = e.target.value;
  };

  container.querySelector('#ttParseBtn').onclick = () => {
    const parsed = parseTimetableText(importState.pastedText || '', defaultTargetPercent);
    if (parsed.length > 0) {
      importState.drafts = parsed;
      importState.nextId = parsed.length + 1;
      importState.statusMessage = `Extracted ${parsed.length} subjects from text. Review & import below.`;
    } else {
      importState.statusMessage =
        'No matching pattern found — try "CODE - Subject", "Subject (Faculty)", or "CODE | Name | Faculty | Days | Type".';
    }
    rerender();
  };

  container.querySelector('#ttFileInput').onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    importState.isProcessing = true;
    importState.statusMessage = 'Reading file...';
    rerender();

    try {
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        importState.previewImageUrl = null;
        const buf = await file.arrayBuffer();
        const text = await extractTextFromPdfBytes(new Uint8Array(buf));
        const parsed = parseTimetableText(text, defaultTargetPercent);
        if (parsed.length > 0) {
          importState.drafts = parsed;
          importState.nextId = parsed.length + 1;
          importState.statusMessage = `Extracted ${parsed.length} subjects from PDF (${file.name}). Review & edit below.`;
        } else {
          importState.statusMessage =
            'PDF loaded (scanned/image PDF). Paste schedule text above or add subjects manually below.';
        }
      } else {
        const reader = new FileReader();
        await new Promise((resolve) => {
          reader.onload = () => {
            importState.previewImageUrl = reader.result;
            resolve();
          };
          reader.readAsDataURL(file);
        });
        importState.statusMessage = `Timetable photo "${file.name}" attached! Enter subjects below while viewing it.`;
      }
    } catch {
      importState.statusMessage = 'Could not auto-read file; paste schedule text or add subjects manually below.';
    }
    importState.isProcessing = false;
    rerender();
  };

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
      targetPercent: defaultTargetPercent,
      colorHex: SubjectColorPalette[id % SubjectColorPalette.length],
      selected: true,
    });
    rerender();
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
    card.querySelector('.d-theory').onchange = (e) => {
      if (!e.target.checked && !d.hasPractical) {
        e.target.checked = true;
        return;
      }
      d.hasTheory = e.target.checked;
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
      rerender();
    };
    card.querySelectorAll('.d-day').forEach((btn) => {
      btn.onclick = () => {
        const day = Number(btn.dataset.day);
        if (d.scheduleDays.includes(day)) d.scheduleDays = d.scheduleDays.filter((x) => x !== day);
        else d.scheduleDays = [...d.scheduleDays, day].sort((a, b) => a - b);
        btn.classList.toggle('active', d.scheduleDays.includes(day));
      };
    });
    card.querySelectorAll('.d-prday').forEach((btn) => {
      btn.onclick = () => {
        const day = Number(btn.dataset.day);
        const cur = d.practicalDays || [];
        if (cur.includes(day)) d.practicalDays = cur.filter((x) => x !== day);
        else d.practicalDays = [...cur, day].sort((a, b) => a - b);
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
        <p class="muted" style="margin:0">This will delete all current subjects and their attendance logs before importing ${selectedCount} new subject(s).</p>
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
