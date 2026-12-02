import { SubjectColorPalette } from '../domain/models.js';
import {
  CollegeSemester,
  PracticalGroup,
  buildCollegePreset,
  extractTextFromPdfBytes,
  parseTimetableText,
} from '../domain/timetableImporter.js';
import { icon } from '../icons.js';
import { escapeHtml } from './components.js';

export function renderTimetableImportView(
  container,
  defaultTargetPercent,
  importState,
  { onBack, onImportDrafts }
) {
  if (!importState.drafts) {
    importState.selectedSem = CollegeSemester.SEM_2.code;
    importState.selectedGroup = PracticalGroup.GR_A.code;
    importState.drafts = buildCollegePreset(importState.selectedSem, importState.selectedGroup, defaultTargetPercent);
    importState.nextId = 100;
    importState.replaceExisting = false;
    importState.previewImageUrl = null;
    importState.statusMessage = '';
    importState.isProcessing = false;
  }

  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const selectedCount = importState.drafts.filter((d) => d.selected && d.name.trim().length > 0).length;

  const rerender = () =>
    renderTimetableImportView(container, defaultTargetPercent, importState, { onBack, onImportDrafts });

  container.innerHTML = `
    <div class="row" style="gap:10px">
      <button type="button" class="icon-btn" id="impBack" aria-label="Back">${icon('back', 20)}</button>
      <div class="col flex-1" style="gap:1px">
        <h1 class="h2">Import Timetable</h1>
        <span class="micro">Upload PDF / Image or pick semester schedule</span>
      </div>
    </div>

    <div class="card col" style="gap:10px">
      <div class="row" style="gap:10px">
        <span style="color:var(--primary)">${icon('upload', 20)}</span>
        <div class="col flex-1" style="gap:2px">
          <span class="h3">Upload College Timetable</span>
          <span class="micro">PDF files auto-extract subjects offline; photos preview above the editor.</span>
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
        <span class="h3">Quick Semester & Group Grid</span>
      </div>
      <span class="micro">Select your semester and practical group to load Mon–Sat schedule automatically:</span>
      <div class="segmented" id="semSeg">
        ${Object.values(CollegeSemester)
          .map((sem) => `<button type="button" data-sem="${sem.code}" class="${importState.selectedSem === sem.code ? 'active' : ''}">${sem.label}</button>`)
          .join('')}
      </div>
      <div class="segmented" id="grpSeg">
        ${Object.values(PracticalGroup)
          .map((grp) => `<button type="button" data-grp="${grp.code}" class="${importState.selectedGroup === grp.code ? 'active' : ''}">${grp.label}</button>`)
          .join('')}
      </div>
    </div>

    <div class="row-between">
      <h2 class="h2">Subjects (${selectedCount} selected)</h2>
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
            <div class="field"><label>Code</label><input class="input d-code" value="${escapeHtml(d.code)}"/></div>
            <div class="field"><label>Faculty</label><input class="input d-inst" value="${escapeHtml(d.instructor)}"/></div>
          </div>
          <div class="field"><label>Subject Name</label><input class="input d-name" value="${escapeHtml(d.name)}"/></div>
          <div class="row" style="gap:16px">
            <label class="check-row"><input type="checkbox" class="d-theory" ${d.hasTheory ? 'checked' : ''}/> Theory</label>
            <label class="check-row"><input type="checkbox" class="d-practical" ${d.hasPractical ? 'checked' : ''}/> Practical</label>
          </div>
          <div class="chip-wrap">
            ${dayNames
              .map(
                (dn, dIdx) =>
                  `<button type="button" class="chip d-day ${d.scheduleDays.includes(dIdx + 1) ? 'active' : ''}" data-day="${dIdx + 1}">${dn}</button>`
              )
              .join('')}
          </div>
        </div>`
      )
      .join('')}

    <div class="card col" style="gap:12px">
      <label class="check-row">
        <input type="checkbox" id="ttReplaceToggle" ${importState.replaceExisting ? 'checked' : ''}/>
        <span>Replace existing subjects before importing</span>
      </label>
      <button type="button" class="btn btn-primary btn-block" id="ttImportSubmit" ${selectedCount === 0 ? 'disabled' : ''}>
        ${icon('check', 16)} Import ${selectedCount} Subject${selectedCount === 1 ? '' : 's'}
      </button>
    </div>
  `;

  container.querySelector('#impBack').onclick = onBack;
  container.querySelector('#ttChooseBtn').onclick = () => container.querySelector('#ttFileInput').click();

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
          importState.statusMessage = `Extracted ${parsed.length} subjects from PDF (${file.name}). Review & edit below.`;
        } else {
          importState.statusMessage =
            'PDF loaded (scanned/image PDF). Pick your semester grid below or edit the subjects manually.';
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
        importState.statusMessage = `Timetable image "${file.name}" attached! Pick your semester & group below or customize any subject.`;
      }
    } catch {
      importState.statusMessage = 'Could not auto-read file; select your semester preset or add subjects below.';
    }
    importState.isProcessing = false;
    rerender();
  };

  container.querySelectorAll('#semSeg button').forEach((b) => {
    b.onclick = () => {
      importState.selectedSem = b.dataset.sem;
      importState.drafts = buildCollegePreset(importState.selectedSem, importState.selectedGroup, defaultTargetPercent);
      rerender();
    };
  });

  container.querySelectorAll('#grpSeg button').forEach((b) => {
    b.onclick = () => {
      importState.selectedGroup = b.dataset.grp;
      importState.drafts = buildCollegePreset(importState.selectedSem, importState.selectedGroup, defaultTargetPercent);
      rerender();
    };
  });

  container.querySelector('#addCustomDraftBtn').onclick = () => {
    const id = importState.nextId++;
    importState.drafts.push({
      localId: id,
      code: 'NEW',
      name: 'New Subject',
      instructor: '',
      hasTheory: true,
      hasPractical: false,
      scheduleDays: [1, 3, 5],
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
      d.hasTheory = e.target.checked;
    };
    card.querySelector('.d-practical').onchange = (e) => {
      d.hasPractical = e.target.checked;
    };
    card.querySelectorAll('.d-day').forEach((btn) => {
      btn.onclick = () => {
        const day = Number(btn.dataset.day);
        if (d.scheduleDays.includes(day)) d.scheduleDays = d.scheduleDays.filter((x) => x !== day);
        else d.scheduleDays = [...d.scheduleDays, day].sort((a, b) => a - b);
        btn.classList.toggle('active', d.scheduleDays.includes(day));
      };
    });
  });

  container.querySelector('#ttReplaceToggle').onchange = (e) => {
    importState.replaceExisting = e.target.checked;
  };

  container.querySelector('#ttImportSubmit').onclick = () => {
    onImportDrafts(importState.drafts, importState.replaceExisting);
  };
}
