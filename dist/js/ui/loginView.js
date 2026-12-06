import { HolidayRegion } from '../domain/models.js';
import { logoSvg } from '../icons.js';
import { escapeHtml } from './components.js';

export function renderLoginView(root, { store, state }) {
  let mode = state?.hasRegisteredAccounts ? 'login' : 'register';
  let busy = false;
  let errorMsg = '';

  const render = () => {
    root.innerHTML = `
      <div class="auth-scroll">
        <div class="col" style="align-items:center;text-align:center;gap:8px;margin-bottom:4px">
          ${logoSvg(74)}
          <h1 class="h1" style="margin-top:6px">CampusPulse</h1>
          <p class="muted" style="margin:0">Smart Attendance & Timetable for All College Students</p>
        </div>

        <div class="card col" style="gap:14px">
          <div class="segmented" id="authSeg">
            <button type="button" data-mode="login" class="${mode === 'login' ? 'active' : ''}">Sign In</button>
            <button type="button" data-mode="register" class="${mode === 'register' ? 'active' : ''}">Create Account</button>
          </div>

          ${
            mode === 'login'
              ? `
            <div class="field"><label>Email</label><input id="lEmail" class="input" type="email" autocomplete="email" placeholder="you@college.edu"/></div>
            <div class="field"><label>Password</label><input id="lPass" class="input" type="password" autocomplete="current-password" placeholder="Password"/></div>
            <label class="check-row"><input type="checkbox" id="lRemember" checked/> Keep me signed in</label>
          `
              : `
            <div class="field"><label>Full Name *</label><input id="rName" class="input" placeholder="Your full name"/></div>
            <div class="field"><label>Email *</label><input id="rEmail" class="input" type="email" placeholder="you@college.edu"/></div>
            <div class="grid-2">
              <div class="field"><label>Roll / ID No.</label><input id="rRoll" class="input" placeholder="e.g. 2026-018"/></div>
              <div class="field"><label>Semester / Year</label><input id="rSem" class="input" value="Semester 1"/></div>
            </div>
            <div class="grid-2">
              <div class="field"><label>College / University</label><input id="rCollege" class="input" placeholder="Your college"/></div>
              <div class="field"><label>Min Target %</label><input id="rTarget" class="input" type="number" min="1" max="100" value="75"/></div>
            </div>
            <div class="field">
              <label>Holiday Calendar Region</label>
              <select id="rRegion" class="select">
                ${Object.values(HolidayRegion)
                  .map((r) => `<option value="${r.code}">${escapeHtml(r.label)}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="field"><label>Password (min 6 chars) *</label><input id="rPass" class="input" type="password" placeholder="Create password"/></div>
          `
          }

          ${errorMsg ? `<div class="micro" style="color:var(--red);font-weight:600">${escapeHtml(errorMsg)}</div>` : ''}

          <button type="button" class="btn btn-primary btn-block" id="authSubmit" ${busy ? 'disabled' : ''}>
            ${busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Student Account'}
          </button>
        </div>

        <p class="micro" style="text-align:center">
          Developed by Premjit Choudhury · pconline.in@gmail.com
        </p>
      </div>
    `;

    root.querySelectorAll('#authSeg button').forEach((btn) => {
      btn.onclick = () => {
        mode = btn.dataset.mode;
        errorMsg = '';
        render();
      };
    });

    root.querySelector('#authSubmit').onclick = async () => {
      busy = true;
      errorMsg = '';
      try {
        if (mode === 'login') {
          const email = root.querySelector('#lEmail').value;
          const pass = root.querySelector('#lPass').value;
          const remember = root.querySelector('#lRemember').checked;
          await store.login(email, pass, remember);
        } else {
          await store.register({
            name: root.querySelector('#rName').value,
            email: root.querySelector('#rEmail').value,
            rollNumber: root.querySelector('#rRoll').value,
            semester: root.querySelector('#rSem').value,
            college: root.querySelector('#rCollege').value,
            defaultTargetPercent: Number(root.querySelector('#rTarget').value) || 75,
            holidayRegion: root.querySelector('#rRegion').value,
            password: root.querySelector('#rPass').value,
            rememberMe: true,
          });
        }
      } catch (e) {
        errorMsg = e.message || 'Authentication failed';
        busy = false;
        render();
      }
    };
  };

  render();
}
