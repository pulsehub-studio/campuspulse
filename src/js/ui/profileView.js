import { isEncryptedBackup } from '../domain/accountBackup.js';
import { HolidayRegion } from '../domain/models.js';
import { parseRecordInput } from '../domain/exportUtils.js';
import { icon } from '../icons.js';
import { escapeHtml, openModal, openPasswordPromptModal, openTermsModal } from './components.js';

export function renderProfileView(
  container,
  modalRoot,
  state,
  themeMode,
  {
    onUpdateProfile,
    onChangePassword,
    onOpenImport,
    onOpenWeeklyTimetable,
    onSyncCloud,
    onCheckForUpdate,
    onSyncHolidays,
    onSaveRecord,
    onShareRecord,
    onImportRecord,
    onExportEncryptedBackup,
    onRestoreEncryptedBackup,
    onClearWorkspace,
    onDeleteAccount,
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
      <div class="h3">Timetable & Schedule</div>
      <div class="muted">Build your manual Mon–Sat subject schedule or inspect your weekly grid.</div>
      <div class="grid-2">
        <button type="button" class="btn btn-primary btn-sm" id="pImportBtn">${icon('plus', 15)} Builder</button>
        <button type="button" class="btn btn-outline btn-sm" id="pWeeklyBtn">${icon('timetable', 15)} Weekly Grid</button>
      </div>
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

    <div class="card col" style="gap:8px">
      <div class="row-between">
        <span class="h3">Cloud Account Sync</span>
        <span class="micro" style="color:${state.isCloudConnected ? 'var(--primary)' : 'var(--muted)'};font-weight:700">${state.isCloudConnected ? 'Connected' : 'Offline Cache'}</span>
      </div>
      <div class="muted">${state.isCloudConnected ? `Signed in as ${escapeHtml(user.email)}. Changes sync automatically between Android APK &amp; Web PWA.` : 'Local session active. Tap Sign Out below and Sign In once while online to link cloud sync &amp; upload your subjects.'}</div>
      ${state.isCloudConnected ? `<button type="button" class="btn btn-outline btn-sm btn-block" id="pCloudSyncBtn" ${state.isSyncingCloud ? 'disabled' : ''}>${icon('refresh', 14)} ${state.isSyncingCloud ? 'Syncing Cloud...' : 'Sync Cloud Now'}</button>` : ''}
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
      <div class="h3">App Record & Data</div>
      <div class="muted">${state.logs.length} logged sessions across ${state.subjects.length} subjects.</div>
      <input type="file" id="pImportFile" accept=".json,.csv,.cpbackup,application/json,text/csv,text/plain,application/octet-stream" hidden/>
      <div class="grid-2">
        <button type="button" class="btn btn-outline btn-sm" id="pExportRecordBtn">${icon('download', 15)} Export Record</button>
        <button type="button" class="btn btn-primary btn-sm" id="pImportRecordBtn">${icon('upload', 15)} Import Record</button>
      </div>
      <div class="divider"></div>
      <button type="button" class="btn btn-outline btn-sm btn-block" id="pExportBackupBtn">${icon('lock', 15)} Encrypted Account Backup (.cpbackup)</button>
      <div class="micro">Locks your login email, password &amp; all data with AES-256 encryption so you can sign right back in anywhere (APK ↔ Web).</div>
      <div id="pRecordErr" class="micro" style="color:var(--red)"></div>
    </div>

    <div class="card card-primary-soft col" style="gap:8px">
      <div class="row-between">
        <span class="h3">About PulseHub Studio</span>
        <span class="micro" style="color:var(--primary);font-weight:700">v2.9.0</span>
      </div>
      <div class="micro">CampusPulse · Universal Student Edition</div>
      <div class="divider"></div>
      <div style="font-weight:700;font-size:15px">PulseHub Studio</div>
      <div class="muted" style="line-height:1.45">Student productivity tools built with AI assistance to make everyday college attendance and timetable tracking effortless.</div>
      <div class="grid-2">
        <a href="mailto:pconline.in@gmail.com" class="btn btn-outline btn-sm" style="text-decoration:none">
          ${icon('mail', 15)} Support
        </a>
        <button type="button" class="btn btn-outline btn-sm" id="pUpdateBtn">${icon('refresh', 15)} Check Update</button>
      </div>
      <button type="button" class="btn btn-outline btn-sm btn-block" id="pTermsBtn">Terms, Conditions &amp; Privacy Policy</button>
      <a href="https://github.com/pulsehub-studio/campuspulse/releases/latest/download/CampusPulse-v2.9.0.apk" target="_blank" rel="noopener" class="btn btn-primary btn-sm btn-block" style="text-decoration:none">
        ${icon('download', 15)} Download Latest Android APK
      </a>
    </div>

    <div class="card col" style="gap:10px">
      <button type="button" class="btn btn-danger-outline btn-block" id="pClearBtn">${icon('trash', 15)} Clear All Subjects & Logs</button>
      <button type="button" class="btn btn-danger-outline btn-block" id="pDeleteAccountBtn">${icon('trash', 15)} Delete Account Permanently</button>
      <button type="button" class="btn btn-danger btn-block" id="pLogoutBtn">${icon('logout', 15)} Sign Out</button>
    </div>
  `;

  container.querySelector('#pImportBtn').onclick = onOpenImport;
  container.querySelector('#pWeeklyBtn').onclick = onOpenWeeklyTimetable;
  container.querySelector('#pCloudSyncBtn')?.addEventListener('click', onSyncCloud);
  container.querySelector('#pUpdateBtn').onclick = onCheckForUpdate;
  container.querySelector('#pTermsBtn').onclick = () => openTermsModal(modalRoot);
  container.querySelector('#pSyncHolBtn').onclick = onSyncHolidays;
  container.querySelector('#pExportRecordBtn').onclick = () => {
    openModal(
      modalRoot,
      `
      <div class="row-between"><h2 class="h2">Export App Record</h2><button type="button" class="icon-btn" id="mClose" style="transform:rotate(45deg)">${icon('plus', 18)}</button></div>
      <p class="muted" style="margin:0">Exports all subjects, Mon–Sat timings, baselines, attendance logs, and holidays as a portable JSON file compatible with Android APK &amp; Web PWA.</p>
      <div class="col" style="gap:8px">
        <button type="button" class="btn btn-primary btn-block" id="expShareBtn">${icon('share', 16)} Share Record File (.json)</button>
        <button type="button" class="btn btn-outline btn-block" id="expSaveBtn">${icon('download', 16)} Save to Device (.json)</button>
      </div>
    `,
      (sheet, close) => {
        sheet.querySelector('#mClose').onclick = close;
        sheet.querySelector('#expShareBtn').onclick = () => {
          close();
          onShareRecord();
        };
        sheet.querySelector('#expSaveBtn').onclick = () => {
          close();
          onSaveRecord();
        };
      }
    );
  };
  container.querySelector('#pExportBackupBtn').onclick = () => {
    openModal(
      modalRoot,
      `
      <div class="row-between"><h2 class="h2">Encrypted Account Backup</h2><button type="button" class="icon-btn" id="mClose" style="transform:rotate(45deg)">${icon('plus', 18)}</button></div>
      <p class="muted" style="margin:0">Creates an AES-256 encrypted <code>.cpbackup</code> file holding your login credentials, profile, subjects, logs &amp; holidays.</p>
      <div class="col" style="gap:8px">
        <button type="button" class="btn btn-primary btn-block" id="bkShareBtn">${icon('share', 16)} Share Backup (.cpbackup)</button>
        <button type="button" class="btn btn-outline btn-block" id="bkSaveBtn">${icon('download', 16)} Save to Device (.cpbackup)</button>
      </div>
    `,
      (sheet, close) => {
        const askPwAndRun = (mode) => {
          close();
          openPasswordPromptModal(modalRoot, {
            title: 'Lock Encrypted Backup',
            subtitle: 'Enter your current login password to verify identity and encrypt this backup.',
            confirmLabel: mode === 'share' ? 'Encrypt & Share' : 'Encrypt & Save',
            onSubmit: async (pw) => onExportEncryptedBackup(pw, mode),
          });
        };
        sheet.querySelector('#mClose').onclick = close;
        sheet.querySelector('#bkShareBtn').onclick = () => askPwAndRun('share');
        sheet.querySelector('#bkSaveBtn').onclick = () => askPwAndRun('save');
      }
    );
  };
  const fileInput = container.querySelector('#pImportFile');
  container.querySelector('#pImportRecordBtn').onclick = () => fileInput.click();
  fileInput.onchange = async (e) => {
    const errEl = container.querySelector('#pRecordErr');
    errEl.textContent = '';
    const file = e.target.files?.[0];
    fileInput.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      if (isEncryptedBackup(text)) {
        openPasswordPromptModal(modalRoot, {
          title: 'Unlock Account Backup',
          subtitle: 'Enter the password used when this .cpbackup file was created to restore login & attendance.',
          confirmLabel: 'Unlock & Restore',
          onSubmit: async (pw) => onRestoreEncryptedBackup(text, pw),
        });
        return;
      }
      const record = parseRecordInput(text);
      openModal(
        modalRoot,
        `
        <div class="row-between"><h2 class="h2">Import App Record</h2><button type="button" class="icon-btn" id="mClose" style="transform:rotate(45deg)">${icon('plus', 18)}</button></div>
        <p class="muted" style="margin:0">Found <b>${record.subjects.length}</b> subject${record.subjects.length === 1 ? '' : 's'} and <b>${record.logs.length}</b> attendance log${record.logs.length === 1 ? '' : 's'}.</p>
        <div class="col" style="gap:8px">
          <button type="button" class="btn btn-outline btn-block" id="impSubjOnly">Import Subjects Only (Keep Logs)</button>
          <button type="button" class="btn btn-primary btn-block" id="impMergeAll">Merge Subjects &amp; Logs</button>
          <button type="button" class="btn btn-danger-outline btn-block" id="impReplaceAll">Replace All Existing Data</button>
        </div>
      `,
        (sheet, close) => {
          sheet.querySelector('#mClose').onclick = close;
          sheet.querySelector('#impSubjOnly').onclick = () => {
            close();
            onImportRecord(record, 'subjects_only');
          };
          sheet.querySelector('#impMergeAll').onclick = () => {
            close();
            onImportRecord(record, 'merge_all');
          };
          sheet.querySelector('#impReplaceAll').onclick = () => {
            close();
            onImportRecord(record, 'replace_all');
          };
        }
      );
    } catch (err) {
      errEl.textContent = err.message || 'Could not parse record file.';
    }
  };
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

  container.querySelector('#pDeleteAccountBtn').onclick = () => {
    openPasswordPromptModal(modalRoot, {
      title: 'Delete Account Permanently?',
      subtitle:
        'This permanently deletes your account, profile, timetable, attendance logs, and cloud data from our database. This cannot be undone.',
      confirmLabel: 'Delete Forever',
      isDestructive: true,
      onSubmit: async (pw) => onDeleteAccount(pw),
    });
  };
}
