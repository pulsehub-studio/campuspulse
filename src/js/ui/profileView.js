import { HolidayRegion } from '../domain/models.js';
import { icon } from '../icons.js';
import { escapeHtml, openModal } from './components.js';

export function renderProfileView(
  container,
  modalRoot,
  state,
  themeMode,
  {
    onUpdateProfile,
    onChangePassword,
    onOpenImport,
    onSyncHolidays,
    onSaveCsv,
    onShareCsv,
    onLoadSample,
    onClearWorkspace,
    onChangeTheme,
    onLogout,
  }
) {
  const user = state.user;
  const initials = (user.name || 'S')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'S';

  const meta = [user.rollNumber, user.semester, user.college].filter(Boolean).join(' • ');

  container.innerHTML = `
    <h1 class="h1">Profile & Settings</h1>

    <div class="card col" style="gap:12px">
      <div class="row" style="gap:14px">
        <div class="avatar-circle">${escapeHtml(initials)}</div>
        <div class="col flex-1" style="gap:2px">
          <div class="h2">${escapeHtml(user.name)}</div>
          <div class="muted">${escapeHtml(user.email)}</div>
          ${meta ? `<div class="micro" style="color:var(--primary);font-weight:600">${escapeHtml(meta)}</div>` : ''}
        </div>
      </div>
      <div class="grid-2">
        <button type="button" class="btn btn-outline btn-sm" id="pEditBtn">${icon('edit', 15)} Edit Profile</button>
        <button type="button" class="btn btn-outline btn-sm" id="pPassBtn">${icon('lock', 15)} Password</button>
      </div>
    </div>

    <div class="card col" style="gap:8px">
      <div class="h3">College Timetable</div>
      <div class="muted">Upload a college timetable PDF/image or load your semester & group schedule.</div>
      <button type="button" class="btn btn-primary btn-block" id="pImportBtn">${icon('upload', 16)} Import Timetable (PDF / Image)</button>
    </div>

    <div class="card col" style="gap:10px">
      <div class="row-between">
        <span class="h3">Safe Percentage Goal</span>
        <span class="h3" style="color:var(--primary)">${Math.round(user.defaultTargetPercent)}%</span>
      </div>
      <div class="chip-wrap" id="pTargetChips">
        ${[75, 80, 85, 90]
          .map((pct) => `<button type="button" class="chip ${Math.round(user.defaultTargetPercent) === pct ? 'active' : ''}" data-pct="${pct}">${pct}%</button>`)
          .join('')}
      </div>
      <input type="range" id="pTargetRange" min="60" max="95" step="1" value="${Math.round(user.defaultTargetPercent)}"/>
    </div>

    <div class="card col" style="gap:10px">
      <div class="row-between">
        <span class="h3">Holiday Sync</span>
        <span class="micro" style="color:var(--primary);font-weight:600">${state.holidays.length} saved • Sundays off</span>
      </div>
      <div class="chip-scroll" id="pRegionChips">
        ${Object.values(HolidayRegion)
          .map(
            (r) =>
              `<button type="button" class="chip ${user.holidayRegion.code === r.code ? 'active' : ''}" data-region="${r.code}">${escapeHtml(r.label)}</button>`
          )
          .join('')}
      </div>
      <label class="row-between" style="cursor:pointer">
        <div class="col flex-1" style="gap:1px">
          <span style="font-size:13.5px;font-weight:500">Include Western Odisha & Local Festivals</span>
          <span class="micro">${user.lastHolidaySync ? `Last synced: ${escapeHtml(user.lastHolidaySync)}` : 'Auto-syncs on internet connection'}</span>
        </div>
        <input type="checkbox" id="pLocalSwitch" ${user.includeLocalHolidays ? 'checked' : ''} style="width:20px;height:20px"/>
      </label>
      <button type="button" class="btn btn-outline btn-block" id="pSyncHolBtn" ${state.isSyncingHolidays ? 'disabled' : ''}>
        ${icon('globe', 16)} ${state.isSyncingHolidays ? 'Syncing Holidays...' : 'Sync Holidays Now'}
      </button>
    </div>

    <div class="card col" style="gap:10px">
      <div class="h3">Appearance</div>
      <div class="segmented" id="pThemeSeg">
        <button type="button" data-theme="auto" class="${themeMode === 'auto' ? 'active' : ''}">System</button>
        <button type="button" data-theme="light" class="${themeMode === 'light' ? 'active' : ''}">Light</button>
        <button type="button" data-theme="dark" class="${themeMode === 'dark' ? 'active' : ''}">Dark</button>
      </div>
    </div>

    <div class="card card-sky col" style="gap:6px">
      <div class="row" style="gap:8px;color:var(--sky)">
        ${icon('smartphone', 18)}
        <span class="h3" style="color:var(--sky)">Install on iPhone 15 & Android</span>
      </div>
      <div class="micro" style="color:var(--text)">
        <b>iPhone (Safari):</b> Tap <b>Share</b> button → <b>Add to Home Screen</b>.<br/>
        <b>Android (Chrome):</b> Tap <b>⋮ Menu</b> → <b>Install App</b>. Runs full-screen offline!
      </div>
    </div>

    <div class="card col" style="gap:10px">
      <div class="h3">Attendance Report</div>
      <div class="muted">${state.logs.length} logged sessions across ${state.subjects.length} subjects.</div>
      <div class="grid-2">
        <button type="button" class="btn btn-outline btn-sm" id="pSaveCsv">${icon('download', 15)} Save CSV</button>
        <button type="button" class="btn btn-outline btn-sm" id="pShareCsv">${icon('share', 15)} Share CSV</button>
      </div>
    </div>

    <div class="card card-primary-soft col" style="gap:8px">
      <div class="h3">About & Developer</div>
      <div class="micro">CampusPulse v2.0.0 · Web App & PWA</div>
      <div class="divider"></div>
      <div style="font-weight:600;font-size:14px">Developer: Premjit Choudhury (PC)</div>
      <a href="mailto:pcworks.in@gmail.com" class="btn btn-outline btn-sm btn-block" style="text-decoration:none">
        ${icon('mail', 15)} pcworks.in@gmail.com
      </a>
    </div>

    <div class="card col" style="gap:10px">
      <button type="button" class="btn btn-outline btn-block" id="pSampleBtn">${icon('refresh', 15)} Load Sample Subjects</button>
      <button type="button" class="btn btn-danger-outline btn-block" id="pClearBtn">${icon('trash', 15)} Clear All Data</button>
      <button type="button" class="btn btn-danger btn-block" id="pLogoutBtn">${icon('logout', 15)} Sign Out</button>
    </div>
  `;

  container.querySelector('#pImportBtn').onclick = onOpenImport;
  container.querySelector('#pSyncHolBtn').onclick = onSyncHolidays;
  container.querySelector('#pSaveCsv').onclick = onSaveCsv;
  container.querySelector('#pShareCsv').onclick = onShareCsv;
  container.querySelector('#pLogoutBtn').onclick = onLogout;

  container.querySelectorAll('#pTargetChips button').forEach((b) => {
    b.onclick = () =>
      onUpdateProfile({
        ...user,
        defaultTargetPercent: Number(b.dataset.pct),
        holidayRegion: user.holidayRegion.code,
      });
  });

  container.querySelector('#pTargetRange').onchange = (e) => {
    onUpdateProfile({
      ...user,
      defaultTargetPercent: Number(e.target.value),
      holidayRegion: user.holidayRegion.code,
    });
  };

  container.querySelectorAll('#pRegionChips button').forEach((b) => {
    b.onclick = () =>
      onUpdateProfile({
        ...user,
        holidayRegion: b.dataset.region,
      });
  });

  container.querySelector('#pLocalSwitch').onchange = (e) => {
    onUpdateProfile({
      ...user,
      holidayRegion: user.holidayRegion.code,
      includeLocalHolidays: e.target.checked,
    });
  };

  container.querySelectorAll('#pThemeSeg button').forEach((b) => {
    b.onclick = () => onChangeTheme(b.dataset.theme);
  });

  container.querySelector('#pEditBtn').onclick = () => {
    openModal(
      modalRoot,
      `
      <div class="row-between"><h2 class="h2">Edit Profile</h2><button type="button" class="icon-btn" id="mClose" style="transform:rotate(45deg)">${icon('plus', 18)}</button></div>
      <div class="field"><label>Full Name</label><input class="input" id="epName" value="${escapeHtml(user.name)}"/></div>
      <div class="grid-2">
        <div class="field"><label>Roll Number</label><input class="input" id="epRoll" value="${escapeHtml(user.rollNumber)}"/></div>
        <div class="field"><label>Semester</label><input class="input" id="epSem" value="${escapeHtml(user.semester)}"/></div>
      </div>
      <div class="field"><label>College</label><input class="input" id="epCol" value="${escapeHtml(user.college)}"/></div>
      <button type="button" class="btn btn-primary btn-block" id="epSave">Save Profile</button>
    `,
      (sheet, close) => {
        sheet.querySelector('#mClose').onclick = close;
        sheet.querySelector('#epSave').onclick = () => {
          onUpdateProfile({
            name: sheet.querySelector('#epName').value,
            rollNumber: sheet.querySelector('#epRoll').value,
            semester: sheet.querySelector('#epSem').value,
            college: sheet.querySelector('#epCol').value,
            defaultTargetPercent: user.defaultTargetPercent,
            holidayRegion: user.holidayRegion.code,
            includeLocalHolidays: user.includeLocalHolidays,
          });
          close();
        };
      }
    );
  };

  container.querySelector('#pPassBtn').onclick = () => {
    openModal(
      modalRoot,
      `
      <div class="row-between"><h2 class="h2">Change Password</h2><button type="button" class="icon-btn" id="mClose" style="transform:rotate(45deg)">${icon('plus', 18)}</button></div>
      <div class="field"><label>Current Password</label><input type="password" class="input" id="cpCur"/></div>
      <div class="field"><label>New Password (min 6 chars)</label><input type="password" class="input" id="cpNew"/></div>
      <div id="cpErr" class="micro" style="color:var(--red)"></div>
      <button type="button" class="btn btn-primary btn-block" id="cpSave">Update Password</button>
    `,
      (sheet, close) => {
        sheet.querySelector('#mClose').onclick = close;
        sheet.querySelector('#cpSave').onclick = async () => {
          try {
            await onChangePassword(sheet.querySelector('#cpCur').value, sheet.querySelector('#cpNew').value);
            close();
          } catch (e) {
            sheet.querySelector('#cpErr').textContent = e.message || 'Failed to update password';
          }
        };
      }
    );
  };

  container.querySelector('#pSampleBtn').onclick = () => {
    openModal(
      modalRoot,
      `
      <h2 class="h2">Load Sample Subjects?</h2>
      <p class="muted" style="margin:0">Append the 5 sample subjects and logs, or replace your current subjects cleanly.</p>
      <div class="col" style="gap:8px">
        <button type="button" class="btn btn-primary btn-block" id="sReplace">Replace Current & Load Sample</button>
        <button type="button" class="btn btn-outline btn-block" id="sAppend">Add Alongside Current</button>
        <button type="button" class="btn btn-ghost btn-block" id="sCancel">Cancel</button>
      </div>
    `,
      (sheet, close) => {
        sheet.querySelector('#sReplace').onclick = () => {
          onLoadSample(true);
          close();
        };
        sheet.querySelector('#sAppend').onclick = () => {
          onLoadSample(false);
          close();
        };
        sheet.querySelector('#sCancel').onclick = close;
      }
    );
  };

  container.querySelector('#pClearBtn').onclick = () => {
    openModal(
      modalRoot,
      `
      <h2 class="h2">Clear All Data?</h2>
      <p class="muted" style="margin:0">This removes all your subjects and attendance logs. Your account stays signed in.</p>
      <div class="grid-2">
        <button type="button" class="btn btn-ghost" id="cCancel">Cancel</button>
        <button type="button" class="btn btn-danger" id="cConfirm">Clear All</button>
      </div>
    `,
      (sheet, close) => {
        sheet.querySelector('#cCancel').onclick = close;
        sheet.querySelector('#cConfirm').onclick = () => {
          onClearWorkspace();
          close();
        };
      }
    );
  };
}
