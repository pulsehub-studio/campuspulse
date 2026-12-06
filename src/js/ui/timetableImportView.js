import { shortWeekdayLabel } from '../domain/dateUtils.js';
import { SubjectColorPalette } from '../domain/models.js';
import {
  extractTextFromPdfBytes,
  extractWithGeminiVision,
  parseOcrBlocks,
  parseTimetableText,
  syncSlotsWithDays,
} from '../domain/timetableImporter.js';
import { icon } from '../icons.js';
import { escapeHtml, openModal } from './components.js';

const AI_KEY_STORAGE = 'campuspulse_gemini_api_key';

async function runBrowserOcrFallback(imageDataUrl) {
  if (typeof window === 'undefined') return [];
  try {
    if (!window.Tesseract) {
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
        s.onload = resolve;
        s.onerror = reject;
        document.head.appendChild(s);
      });
    }
    if (!window.Tesseract?.recognize) return [];
    const res = await window.Tesseract.recognize(imageDataUrl, 'eng');
    const lines = res?.data?.lines || [];
    return lines
      .filter((l) => l.text && l.text.trim().length > 1 && l.bbox)
      .map((l) => ({
        text: l.text.trim(),
        left: l.bbox.x0,
        top: l.bbox.y0,
        right: l.bbox.x1,
        bottom: l.bbox.y1,
      }));
  } catch {
    return [];
  }
}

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
        timetableSlots: [],
        targetPercent: defaultTargetPercent,
        colorHex: SubjectColorPalette[0],
        selected: true,
      },
    ];
    importState.nextId = 2;
    importState.pastedText = '';
    importState.previewTab = 'subjects'; // 'subjects' | 'grid'
    importState.gridDay = 1;
    importState.showAiBox = false;
    importState.apiKey = typeof window !== 'undefined' ? window.localStorage?.getItem(AI_KEY_STORAGE) || '' : '';
    importState.semesterFilter = '';
    importState.batchFilter = '';
    importState.lastFileBase64 = null;
    importState.lastFileMime = null;
    importState.lastOcrBoxes = [];
    importState.lastPdfText = '';
    importState.replaceExisting = false;
    importState.previewImageUrl = null;
    importState.statusMessage = '';
    importState.isProcessing = false;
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
      return `<div class="card muted" style="text-align:center">No classes scheduled on ${shortWeekdayLabel(day)}. Switch to "Edit Subjects" to adjust weekdays.</div>`;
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

  const hasOfflineCachedSource =
    (Array.isArray(importState.lastOcrBoxes) && importState.lastOcrBoxes.length > 0) ||
    Boolean(importState.lastPdfText);

  container.innerHTML = `
    <div class="row" style="gap:10px">
      <button type="button" class="icon-btn" id="impBack" aria-label="Back">${icon('back', 20)}</button>
      <div class="col flex-1" style="gap:1px">
        <h1 class="h2">Import Timetable</h1>
        <span class="micro">AI Vision + Multi-Sem Table OCR + Weekly Mon–Sat Grid</span>
      </div>
    </div>

    <div class="card col" style="gap:10px">
      <div class="row" style="gap:10px">
        <span style="color:var(--primary)">${icon('upload', 20)}</span>
        <div class="col flex-1" style="gap:2px">
          <span class="h3">Scan Timetable Photo or PDF</span>
          <span class="micro">Filter by Semester/Batch if your college timetable lists multiple semesters or lab groups together.</span>
        </div>
      </div>
      <div class="grid-2">
        <div class="field">
          <label>Semester (Optional)</label>
          <input id="ttSemFilter" class="input" placeholder="e.g. 2nd SEM" value="${escapeHtml(importState.semesterFilter || '')}"/>
        </div>
        <div class="field">
          <label>Batch / Group</label>
          <input id="ttBatchFilter" class="input" placeholder="e.g. Gr-A" value="${escapeHtml(importState.batchFilter || '')}"/>
        </div>
      </div>
      ${
        hasOfflineCachedSource
          ? `<button type="button" class="btn btn-outline btn-sm btn-block" id="ttApplyOfflineFilter" ${importState.isProcessing ? 'disabled' : ''}>Apply Semester / Batch Filter</button>`
          : ''
      }
      <input type="file" id="ttFileInput" accept="application/pdf,image/*" hidden/>
      <div class="row" style="gap:8px">
        <button type="button" class="btn btn-primary flex-1" id="ttChooseBtn" ${importState.isProcessing ? 'disabled' : ''}>
          ${icon('upload', 16)} ${importState.isProcessing ? 'Scanning...' : 'Upload PDF / Photo'}
        </button>
        <button type="button" class="btn btn-outline" id="ttAiToggle">${importState.apiKey ? 'AI On' : 'AI Key'}</button>
      </div>
      ${
        importState.showAiBox
          ? `<div class="col" style="gap:8px;padding-top:4px">
              <div class="field">
                <label>Free Gemini API Key (Google AI Studio)</label>
                <input id="ttApiKey" type="password" class="input" placeholder="AIza..." value="${escapeHtml(importState.apiKey || '')}"/>
              </div>
              <div class="micro">Stored locally on your device. Enables Gemini Vision reading of complex multi-semester photos & scanned PDFs.</div>
              ${
                importState.lastFileBase64 && importState.apiKey
                  ? `<button type="button" class="btn btn-outline btn-sm btn-block" id="ttReScanAi" ${importState.isProcessing ? 'disabled' : ''}>Re-Scan Attached File with Gemini AI</button>`
                  : ''
              }
            </div>`
          : ''
      }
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
        <span class="h3">Paste Schedule Text (Optional)</span>
      </div>
      <textarea id="ttPasteArea" class="input" rows="3" placeholder="MON 10:00-11:00 CS101 - Data Structures&#10;TUE CS101 Lab (Dr. Rao)&#10;MA102 | Linear Algebra | Prof. Sen | Tue Thu | Theory">${escapeHtml(importState.pastedText || '')}</textarea>
      <button type="button" class="btn btn-outline btn-block" id="ttParseBtn">Extract & Arrange Timetable</button>
    </div>

    <div class="row-between">
      <h2 class="h2">Arranged (${selectedCount} ready)</h2>
      <button type="button" class="btn btn-outline btn-sm" id="addCustomDraftBtn">${icon('plus', 14)} Add Row</button>
    </div>

    <div class="segmented" id="impPreviewSeg">
      <button type="button" data-ptab="subjects" class="${importState.previewTab === 'subjects' ? 'active' : ''}">Edit Subjects</button>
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
  container.querySelector('#ttChooseBtn').onclick = () => container.querySelector('#ttFileInput').click();
  container.querySelector('#ttSemFilter').oninput = (e) => {
    importState.semesterFilter = e.target.value;
  };
  container.querySelector('#ttBatchFilter').oninput = (e) => {
    importState.batchFilter = e.target.value;
  };
  container.querySelector('#ttAiToggle').onclick = () => {
    importState.showAiBox = !importState.showAiBox;
    rerender();
  };
  container.querySelector('#ttApiKey')?.addEventListener('input', (e) => {
    importState.apiKey = e.target.value.trim();
    try {
      window.localStorage?.setItem(AI_KEY_STORAGE, importState.apiKey);
    } catch {
      // ignore
    }
  });

  const applyCachedOfflineFilter = () => {
    const sem = importState.semesterFilter || '';
    const batch = importState.batchFilter || '';
    const filtered = importState.lastOcrBoxes?.length
      ? parseOcrBlocks(importState.lastOcrBoxes, defaultTargetPercent, sem, batch)
      : parseTimetableText(importState.lastPdfText || '', defaultTargetPercent, sem, batch);
    if (filtered.length > 0) {
      importState.drafts = filtered;
      importState.nextId = filtered.length + 1;
      importState.previewTab = 'grid';
      importState.statusMessage = `Filtered ${filtered.length} subjects cleanly into Mon–Sat grid!`;
    } else {
      importState.statusMessage = `No subjects matched '${sem}' / '${batch}' — clear filter or use Gemini AI.`;
    }
    rerender();
  };

  container.querySelector('#ttApplyOfflineFilter')?.addEventListener('click', applyCachedOfflineFilter);

  const runAiOnAttached = async () => {
    if (!importState.lastFileBase64 || !importState.apiKey) return { ok: false, error: 'Missing file or API key' };
    importState.isProcessing = true;
    importState.statusMessage = 'Running Gemini AI table extraction...';
    rerender();
    try {
      const drafts = await extractWithGeminiVision(
        importState.apiKey,
        importState.lastFileMime || 'image/jpeg',
        importState.lastFileBase64,
        defaultTargetPercent,
        importState.semesterFilter,
        importState.batchFilter
      );
      if (drafts.length > 0) {
        importState.drafts = drafts;
        importState.nextId = drafts.length + 1;
        importState.previewTab = 'grid';
        importState.statusMessage = `Gemini AI extracted ${drafts.length} subjects and arranged your Mon–Sat grid!`;
        importState.isProcessing = false;
        rerender();
        return { ok: true };
      }
      importState.statusMessage = 'AI returned 0 subjects — check Semester/Batch filter or crop clearly to the grid.';
      importState.isProcessing = false;
      rerender();
      return { ok: false, error: 'AI returned 0 subjects' };
    } catch (err) {
      importState.statusMessage = `Gemini AI error: ${err.message}`;
      importState.isProcessing = false;
      rerender();
      return { ok: false, error: err.message };
    }
  };

  container.querySelector('#ttReScanAi')?.addEventListener('click', runAiOnAttached);
  container.querySelector('#ttPasteArea').oninput = (e) => {
    importState.pastedText = e.target.value;
  };
  container.querySelector('#ttParseBtn').onclick = () => {
    const parsed = parseTimetableText(
      importState.pastedText || '',
      defaultTargetPercent,
      importState.semesterFilter,
      importState.batchFilter
    );
    if (parsed.length > 0) {
      importState.drafts = parsed;
      importState.nextId = parsed.length + 1;
      importState.previewTab = 'grid';
      importState.statusMessage = `Arranged ${parsed.length} subjects from text!`;
    } else {
      importState.statusMessage = 'No matching pattern found — use CODE - Subject, Subject (Faculty), or pipe rows.';
    }
    rerender();
  };

  container.querySelector('#ttFileInput').onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    importState.isProcessing = true;
    importState.lastOcrBoxes = [];
    importState.lastPdfText = '';
    importState.statusMessage = 'Scanning timetable...';
    rerender();

    let aiNote = '';
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let b64 = '';
      for (let i = 0; i < bytes.length; i += 0x8000) {
        b64 += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      importState.lastFileBase64 = btoa(b64);
      importState.lastFileMime = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');

      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        importState.previewImageUrl = null;
        if (importState.apiKey) {
          const aiRes = await runAiOnAttached();
          if (aiRes.ok) return;
          aiNote = `Gemini AI (${aiRes.error}); `;
        }
        const text = await extractTextFromPdfBytes(bytes);
        importState.lastPdfText = text;
        const parsed = parseTimetableText(text, defaultTargetPercent, importState.semesterFilter, importState.batchFilter);
        if (parsed.length > 0) {
          importState.drafts = parsed;
          importState.nextId = parsed.length + 1;
          importState.previewTab = 'grid';
          importState.statusMessage = `${aiNote}Extracted ${parsed.length} subjects from PDF (${file.name}).`;
        } else {
          importState.statusMessage = `${aiNote}Scanned PDF detected — tap "AI Key" for Gemini Vision or paste text below.`;
        }
      } else {
        importState.previewImageUrl = `data:${importState.lastFileMime};base64,${importState.lastFileBase64}`;
        if (importState.apiKey) {
          const aiRes = await runAiOnAttached();
          if (aiRes.ok) return;
          aiNote = `Gemini AI (${aiRes.error}); `;
        }
        const boxes = await runBrowserOcrFallback(importState.previewImageUrl);
        importState.lastOcrBoxes = boxes;
        const ocrDrafts = boxes.length
          ? parseOcrBlocks(boxes, defaultTargetPercent, importState.semesterFilter, importState.batchFilter)
          : [];
        if (ocrDrafts.length > 0) {
          importState.drafts = ocrDrafts;
          importState.nextId = ocrDrafts.length + 1;
          importState.previewTab = 'grid';
          importState.statusMessage = `${aiNote}Browser OCR detected ${ocrDrafts.length} subjects and arranged your Mon–Sat grid!`;
        } else {
          importState.showAiBox = true;
          importState.statusMessage = `${aiNote}Photo attached! Add a free Gemini API key above (or fill Semester/Batch filter) to extract complex tables cleanly.`;
        }
      }
    } catch {
      importState.statusMessage = 'Could not auto-read file; try AI Key or manual entry.';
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
      timetableSlots: [],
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
    d.timetableSlots = syncSlotsWithDays(d.timetableSlots, d.hasTheory, d.scheduleDays, d.hasPractical, d.practicalDays);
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
        <p class="muted" style="margin:0">This deletes all current subjects and logs before importing ${selectedCount} subject(s).</p>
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
