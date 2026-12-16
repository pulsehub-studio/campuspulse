import { CampusStore } from './data/store.js';
import { todayIso } from './domain/dateUtils.js';
import { icon, logoSvg } from './icons.js';
import { renderCalendarView } from './ui/calendarView.js';
import {
  escapeHtml,
  openAddHolidayModal,
  openLogModal,
  openModal,
  openSubjectModal,
} from './ui/components.js';
import { renderDashboardView } from './ui/dashboardView.js';
import { renderLoginView } from './ui/loginView.js';
import { renderProfileView } from './ui/profileView.js';
import { renderSubjectDetailView } from './ui/subjectDetailView.js';
import { renderSubjectsView } from './ui/subjectsView.js';
import { renderTimetableImportView } from './ui/timetableImportView.js';
import { renderWeeklyTimetableView } from './ui/weeklyTimetableView.js';

const THEME_KEY = 'campuspulse_theme_mode';
const WEB_VERSION_CODE = 15;

function applyTheme(mode) {
  const root = document.documentElement;
  if (mode === 'light' || mode === 'dark') {
    root.setAttribute('data-theme', mode);
  } else {
    root.removeAttribute('data-theme');
  }
  localStorage.setItem(THEME_KEY, mode);
}

function downloadFile(filename, content, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function boot() {
  const appRoot = document.getElementById('app');
  const modalRoot = document.getElementById('modalRoot');
  const toastRoot = document.getElementById('toastRoot');
  const splash = document.getElementById('splash');

  let themeMode = localStorage.getItem(THEME_KEY) || 'auto';
  applyTheme(themeMode);

  if (splash) {
    splash.querySelector('.splash-logo-slot').innerHTML = logoSvg(88);
  }

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  const store = new CampusStore();

  const navState = {
    tab: 'dashboard', // 'dashboard' | 'subjects' | 'calendar' | 'profile'
    activeSubjectId: null,
    showingImport: false,
    showingWeeklyTimetable: false,
    subjectsFilter: { subjectQuery: '', showArchivedSubjects: false },
    detailState: {},
    calState: {},
    timetableState: {},
    importState: {},
  };

  let toastTimer = null;

  const renderToast = (msg) => {
    if (!msg) {
      toastRoot.innerHTML = '';
      return;
    }
    toastRoot.innerHTML = `<div class="toast">${escapeHtml(msg)}</div>`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      store.clearToast();
    }, 2600);
  };

  const openSubjectEditor = (initial = null) => {
    const st = store.getViewState();
    openSubjectModal(modalRoot, {
      initial,
      defaultTarget: st.user?.defaultTargetPercent ?? 75,
      onSave: (payload) => store.upsertSubject(payload),
    });
  };

  const openLogEditor = ({ log = null, subjectId = null, classType = null, date = todayIso() } = {}) => {
    const st = store.getViewState();
    const subjects = st.subjects.filter((s) => !s.isArchived);
    if (!subjects.length) {
      store.showToast('Add a subject or build your timetable first');
      return;
    }
    openLogModal(modalRoot, {
      subjects,
      initialLog: log,
      initialSubjectId: subjectId,
      initialClassType: classType,
      initialDate: date,
      onRecordSwap: (swap) => store.recordClassSwap(swap),
      onSave: (payload) => {
        store.upsertAttendanceLog(payload);
        store.showToast(payload.logId ? 'Attendance updated' : 'Attendance logged');
      },
      onDelete: (logId) => store.deleteAttendanceLog(logId),
    });
  };

  const checkForUpdate = async ({ silent = false } = {}) => {
    try {
      const res = await fetch(`./version.json?ts=${Date.now()}`);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const info = await res.json();
      if (Number(info.latestVersionCode) > WEB_VERSION_CODE) {
        openModal(
          modalRoot,
          `
          <h2 class="h2">Update Available · v${escapeHtml(info.latestVersionName)}</h2>
          <p class="muted" style="margin:0">${escapeHtml(info.releaseNotes || 'Improvements and fixes available.')}</p>
          <div class="grid-2">
            <button type="button" class="btn btn-ghost" id="updLater">Later</button>
            <button type="button" class="btn btn-primary" id="updRefresh">Refresh Web App</button>
          </div>
          ${info.apkUrl ? `<a href="${escapeHtml(info.apkUrl)}" target="_blank" rel="noopener" class="btn btn-outline btn-block" style="text-decoration:none">Download Android APK</a>` : ''}
        `,
          (sheet, close) => {
            sheet.querySelector('#updLater').onclick = close;
            sheet.querySelector('#updRefresh').onclick = async () => {
              if ('caches' in window) {
                const keys = await caches.keys();
                await Promise.all(keys.map((k) => caches.delete(k)));
              }
              if ('serviceWorker' in navigator) {
                const regs = await navigator.serviceWorker.getRegistrations();
                await Promise.all(regs.map((r) => r.update().catch(() => {})));
              }
              window.location.reload();
            };
          }
        );
      } else if (!silent) {
        store.showToast(`You are on latest v2.8.1`);
      }
    } catch {
      if (!silent) store.showToast('Unable to check updates');
    }
  };

  const renderApp = (state) => {
    renderToast(state.toast);

    if (!state.initialized) return;

    if (!state.user) {
      navState.activeSubjectId = null;
      navState.showingImport = false;
      navState.showingWeeklyTimetable = false;
      renderLoginView(appRoot, modalRoot, { store, state });
      return;
    }

    const detailSummary =
      navState.activeSubjectId != null
        ? state.summaries.find((s) => s.subject.id === navState.activeSubjectId) || null
        : null;
    if (navState.activeSubjectId != null && !detailSummary) {
      navState.activeSubjectId = null;
    }

    const showBottomNav = !navState.showingImport && !navState.showingWeeklyTimetable && !detailSummary;

    appRoot.innerHTML = `
      <div class="app-shell">
        <main class="main-scroll" id="screenMount"></main>
        ${
          showBottomNav
            ? `<nav class="bottom-nav" aria-label="Primary Navigation">
                <button type="button" class="nav-item ${navState.tab === 'dashboard' ? 'active' : ''}" data-tab="dashboard">${icon('home', 20)}<span>Today</span></button>
                <button type="button" class="nav-item ${navState.tab === 'subjects' ? 'active' : ''}" data-tab="subjects">${icon('book', 20)}<span>Subjects</span></button>
                <button type="button" class="nav-item ${navState.tab === 'calendar' ? 'active' : ''}" data-tab="calendar">${icon('calendar', 20)}<span>Calendar</span></button>
                <button type="button" class="nav-item ${navState.tab === 'profile' ? 'active' : ''}" data-tab="profile">${icon('user', 20)}<span>Profile</span></button>
              </nav>`
            : ''
        }
      </div>
    `;

    const mount = appRoot.querySelector('#screenMount');

    appRoot.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.onclick = () => {
        navState.tab = btn.dataset.tab;
        navState.activeSubjectId = null;
        navState.showingImport = false;
        navState.showingWeeklyTimetable = false;
        renderApp(store.getViewState());
        window.scrollTo({ top: 0, behavior: 'instant' });
      };
    });

    if (navState.showingWeeklyTimetable) {
      renderWeeklyTimetableView(mount, state, navState.timetableState, {
        onBack: () => {
          navState.showingWeeklyTimetable = false;
          renderApp(store.getViewState());
        },
        onOpenImport: () => {
          navState.showingWeeklyTimetable = false;
          navState.showingImport = true;
          renderApp(store.getViewState());
        },
        onOpenSubject: (id) => {
          navState.showingWeeklyTimetable = false;
          navState.activeSubjectId = id;
          navState.detailState = {};
          renderApp(store.getViewState());
        },
        onLogSlot: (subjectId, classType) => openLogEditor({ subjectId, classType }),
      });
      return;
    }

    if (navState.showingImport) {
      renderTimetableImportView(mount, modalRoot, state.user.defaultTargetPercent, navState.importState, {
        onBack: () => {
          navState.showingImport = false;
          renderApp(store.getViewState());
        },
        onImportDrafts: (drafts, replaceExisting) => {
          store.importTimetableDrafts(drafts, replaceExisting);
          navState.showingImport = false;
          navState.tab = 'subjects';
          renderApp(store.getViewState());
        },
      });
      return;
    }

    if (detailSummary) {
      renderSubjectDetailView(mount, detailSummary, navState.detailState, {
        onBack: () => {
          navState.activeSubjectId = null;
          renderApp(store.getViewState());
        },
        onEditSubject: (s) => openSubjectEditor(s),
        onToggleArchive: (s, archived) => store.setSubjectArchived(s.id, archived),
        onDeleteSubject: (s) => {
          openModal(
            modalRoot,
            `
            <h2 class="h2">Delete ${escapeHtml(s.code)}?</h2>
            <p class="muted" style="margin:0">Remove "${escapeHtml(s.name)}" and all logged attendance sessions?</p>
            <div class="grid-2">
              <button type="button" class="btn btn-ghost" id="dCancel">Cancel</button>
              <button type="button" class="btn btn-danger" id="dConfirm">Delete</button>
            </div>
          `,
            (sheet, close) => {
              sheet.querySelector('#dCancel').onclick = close;
              sheet.querySelector('#dConfirm').onclick = () => {
                navState.activeSubjectId = null;
                store.deleteSubject(s.id);
                close();
              };
            }
          );
        },
        onOpenAddLog: (subjectId, classType) => openLogEditor({ subjectId, classType }),
        onOpenEditLog: (log) => openLogEditor({ log }),
      });
      return;
    }

    if (navState.tab === 'dashboard') {
      renderDashboardView(mount, state, {
        onQuickMark: (subj, classType, status) => store.quickMarkToday(subj, classType, status),
        onOpenLogModal: (subjectId, classType) => openLogEditor({ subjectId, classType }),
        onOpenAddSubject: () => openSubjectEditor(null),
        onOpenImport: () => {
          navState.showingImport = true;
          renderApp(store.getViewState());
        },
        onOpenWeeklyTimetable: () => {
          navState.showingWeeklyTimetable = true;
          renderApp(store.getViewState());
        },
        onOpenSubject: (id) => {
          navState.activeSubjectId = id;
          navState.detailState = {};
          renderApp(store.getViewState());
        },
        onGoToSubjects: () => {
          navState.tab = 'subjects';
          renderApp(store.getViewState());
        },
        onGoToCalendar: () => {
          navState.tab = 'calendar';
          renderApp(store.getViewState());
        },
      });
    } else if (navState.tab === 'subjects') {
      renderSubjectsView(mount, state, navState.subjectsFilter, {
        onOpenSubject: (id) => {
          navState.activeSubjectId = id;
          navState.detailState = {};
          renderApp(store.getViewState());
        },
        onOpenAddSubject: () => openSubjectEditor(null),
        onOpenImport: () => {
          navState.showingImport = true;
          renderApp(store.getViewState());
        },
      });
    } else if (navState.tab === 'calendar') {
      renderCalendarView(mount, state, navState.calState, {
        onSyncHolidays: () => store.syncHolidays({ silent: false }),
        onOpenAddHoliday: (initialDate) =>
          openAddHolidayModal(modalRoot, {
            initialDate,
            onSave: (p) => store.addCustomHoliday(p),
          }),
        onDeleteHoliday: (id) => store.deleteHoliday(id),
        onAddLogForDate: (date) => openLogEditor({ date }),
        onEditLog: (log) => openLogEditor({ log }),
      });
    } else if (navState.tab === 'profile') {
      renderProfileView(mount, modalRoot, state, themeMode, {
        onUpdateProfile: (p) => store.updateProfile(p),
        onChangePassword: (cur, nxt) => store.changePassword(cur, nxt),
        onOpenImport: () => {
          navState.showingImport = true;
          renderApp(store.getViewState());
        },
        onOpenWeeklyTimetable: () => {
          navState.showingWeeklyTimetable = true;
          renderApp(store.getViewState());
        },
        onSyncCloud: () => store.syncCloudNow({ silent: false }),
        onCheckForUpdate: () => checkForUpdate({ silent: false }),
        onSyncHolidays: () => store.syncHolidays({ silent: false }),
        onSaveRecord: () => {
          const json = store.buildRecordExport('2.8.0');
          downloadFile(`campuspulse_record_${todayIso()}.json`, json, 'application/json');
          store.showToast('App record saved');
        },
        onShareRecord: async () => {
          const json = store.buildRecordExport('2.8.0');
          const fileName = `campuspulse_record_${todayIso()}.json`;
          if (navigator.share) {
            try {
              const file = new File([json], fileName, { type: 'application/json' });
              if (navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({ title: 'CampusPulse App Record', files: [file] });
                return;
              }
              await navigator.share({ title: 'CampusPulse App Record', text: json });
              return;
            } catch {
              // User cancelled or file share unsupported -> download fallback
            }
          }
          downloadFile(fileName, json, 'application/json');
          store.showToast('App record exported');
        },
        onImportRecord: (record, mode) => store.importAppRecord(record, mode),
        onExportEncryptedBackup: async (password, mode) => {
          const cipherJson = await store.exportEncryptedAccountBackup(password, '2.7.0');
          const fileName = `campuspulse-account-${todayIso()}.cpbackup`;
          if (mode === 'share' && navigator.share) {
            try {
              const file = new File([cipherJson], fileName, { type: 'application/octet-stream' });
              if (navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({ title: 'CampusPulse Encrypted Account Backup', files: [file] });
                store.showToast('Encrypted backup shared');
                return;
              }
              await navigator.share({ title: 'CampusPulse Encrypted Account Backup', text: cipherJson });
              return;
            } catch {
              // Fall back to direct file download
            }
          }
          downloadFile(fileName, cipherJson, 'application/octet-stream');
          store.showToast('Encrypted backup saved (.cpbackup)');
        },
        onRestoreEncryptedBackup: (rawText, password) => store.restoreEncryptedAccountBackup(rawText, password, true),
        onClearWorkspace: () => store.clearWorkspace(),
        onDeleteAccount: (password) => store.deleteAccount(password),
        onChangeTheme: (mode) => {
          themeMode = mode;
          applyTheme(mode);
          renderApp(store.getViewState());
        },
        onLogout: () => store.logout(),
      });
    }
  };

  store.subscribe(renderApp);
  await store.init();
  if (typeof window !== 'undefined' && location.protocol?.startsWith('http')) {
    checkForUpdate({ silent: true });
    let lastResumeSyncMs = 0;
    const syncOnFocus = () => {
      const now = Date.now();
      if (now - lastResumeSyncMs < 12000) return;
      lastResumeSyncMs = now;
      store.syncCloudNow({ silent: true });
    };
    window.addEventListener('focus', syncOnFocus);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) syncOnFocus();
    });
  }

  setTimeout(() => {
    if (splash) {
      splash.classList.add('hide');
      setTimeout(() => splash.remove(), 450);
    }
  }, 650);
}

boot();
