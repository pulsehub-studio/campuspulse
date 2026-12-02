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

const THEME_KEY = 'campuspulse_theme_mode';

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
    subjectsFilter: { subjectQuery: '', showArchivedSubjects: false },
    detailState: {},
    calState: {},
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
      defaultTarget: st.user?.defaultTargetPercent ?? 80,
      onSave: (payload) => store.upsertSubject(payload),
    });
  };

  const openLogEditor = ({ log = null, subjectId = null, classType = null, date = todayIso() } = {}) => {
    const st = store.getViewState();
    const subjects = st.subjects.filter((s) => !s.isArchived);
    if (!subjects.length) {
      store.showToast('Add or import a subject first');
      return;
    }
    openLogModal(modalRoot, {
      subjects,
      initialLog: log,
      initialSubjectId: subjectId,
      initialClassType: classType,
      initialDate: date,
      onSave: (payload) => {
        store.upsertAttendanceLog(payload);
        store.showToast(payload.logId ? 'Attendance updated' : 'Attendance logged');
      },
      onDelete: (logId) => store.deleteAttendanceLog(logId),
    });
  };

  const renderApp = (state) => {
    renderToast(state.toast);

    if (!state.initialized) return;

    if (!state.user) {
      navState.activeSubjectId = null;
      navState.showingImport = false;
      renderLoginView(appRoot, { store });
      return;
    }

    const detailSummary =
      navState.activeSubjectId != null
        ? state.summaries.find((s) => s.subject.id === navState.activeSubjectId) || null
        : null;
    if (navState.activeSubjectId != null && !detailSummary) {
      navState.activeSubjectId = null;
    }

    const showBottomNav = !navState.showingImport && !detailSummary;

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
        renderApp(store.getViewState());
        window.scrollTo({ top: 0, behavior: 'instant' });
      };
    });

    if (navState.showingImport) {
      renderTimetableImportView(mount, state.user.defaultTargetPercent, navState.importState, {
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
        onSyncHolidays: () => store.syncHolidays({ silent: false }),
        onSaveCsv: () => {
          const csv = store.buildCsvExport();
          downloadFile(`campuspulse_attendance_${todayIso()}.csv`, csv);
          store.showToast('CSV downloaded');
        },
        onShareCsv: async () => {
          const csv = store.buildCsvExport();
          const fileName = `campuspulse_attendance_${todayIso()}.csv`;
          if (navigator.share) {
            try {
              const file = new File([csv], fileName, { type: 'text/csv' });
              if (navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({ title: 'CampusPulse Attendance CSV', files: [file] });
                return;
              }
              await navigator.share({ title: 'CampusPulse Attendance CSV', text: csv });
              return;
            } catch {
              // User cancelled or file share unsupported -> download fallback
            }
          }
          downloadFile(fileName, csv);
          store.showToast('CSV exported');
        },
        onLoadSample: (clear) => store.loadSampleSemester(clear),
        onClearWorkspace: () => store.clearWorkspace(),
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

  setTimeout(() => {
    if (splash) {
      splash.classList.add('hide');
      setTimeout(() => splash.remove(), 450);
    }
  }, 650);
}

boot();
