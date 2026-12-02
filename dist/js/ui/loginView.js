import { DEMO_EMAIL, DEMO_PASSWORD } from '../data/store.js';
import { HolidayRegion } from '../domain/models.js';
import { logoSvg } from '../icons.js';
import { escapeHtml } from './components.js';

export function renderLoginView(root, { store }) {
  let mode = 'login'; // 'login' | 'register'
  let busy = false;
  let errorMsg = '';

  const render = () => {
    root.innerHTML = `
      <div class="auth-scroll">
        <div class="col" style="align-items:center;text-align:center;gap:8px;margin-bottom:4px">
          ${logoSvg(74)}
          <h1 class="h1" style="margin-top:6px">CampusPulse</h1>
          <p class="muted" style="margin:0">Smart class & practical attendance tracker</p>
        </div>

        <div class="card col" style="gap:14px">
          <div class="segmented" id="authSeg">
            <button type="button" data-mode="login" class="${mode === 'login' ? 'active' : ''}">Sign In</button>
            <button type="button" data-mode="register" class="${mode === 'register' ? 'active' : ''}">Create Account</button>
          </div>

          ${
            mode === 'login'
              ? `
            <div class="field"><label>Email</label><input id="lEmail" class="input" type="email" autocomplete="email" placeholder="student@campus.edu" value="${escapeHtml(DEMO_EMAIL)}"/></div>
            <div class="field"><label>Password</label><input id="lPass" class="input" type="password" autocomplete="current-password" placeholder="Password" value="${escapeHtml(DEMO_PASSWORD)}"/></div>
            <label class="check-row"><input type="checkbox" id="lRemember" checked/> Keep me signed in</label>
          `
              : `
            <div class="field"><label>Full Name</label><input id="rName" class="input" placeholder="e.g. Aarav Verma"/></div>
            <div class="field"><label>Email</label><input id="rEmail" class="input" type="email" placeholder="student@campus.edu"/></div>
            <div class="grid-2">
              <div class="field"><label>Roll Number</label><input id="rRoll" class="input" placeholder="2026-018"/></div>
              <div class="field"><label>Semester</label><input id="rSem" class="input" placeholder="2nd SEM"/></div>
            </div>
            <div class="grid-2">
              <div class="field"><label>College</label><input id="rCollege" class="input" placeholder="Barpali College"/></div>
              <div class="field"><label>Safe Target %</label><input id="rTarget" class="input" type="number" min="1" max="100" value="80"/></div>
            </div>
            <div class="field">
              <label>Holiday Region</label>
              <select id="rRegion" class="select">
                ${Object.values(HolidayRegion)
                  .map((r) => `<option value="${r.code}">${escapeHtml(r.label)}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="field"><label>Password (min 6 chars)</label><input id="rPass" class="input" type="password" placeholder="Create password"/></div>
            <label class="check-row"><input type="checkbox" id="rSample" checked/> Load sample semester subjects</label>
          `
          }

          ${errorMsg ? `<div class="micro" style="color:var(--red);font-weight:600">${escapeHtml(errorMsg)}</div>` : ''}

          <button type="button" class="btn btn-primary btn-block" id="authSubmit" ${busy ? 'disabled' : ''}>
            ${busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Student Account'}
          </button>

          <div class="divider"></div>

          <button type="button" class="btn btn-outline btn-block" id="demoLoginBtn" ${busy ? 'disabled' : ''}>
            Try Demo Student (${escapeHtml(DEMO_EMAIL)})
          </button>
        </div>

        <p class="micro" style="text-align:center">
          Developer: Premjit Choudhury (PC) · pcworks.in@gmail.com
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

    root.querySelector('#demoLoginBtn').onclick = async () => {
      busy = true;
      errorMsg = '';
      render();
      try {
        await store.loginDemo();
      } catch (e) {
        errorMsg = e.message || 'Demo login failed';
        busy = false;
        render();
      }
    };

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
            defaultTargetPercent: Number(root.querySelector('#rTarget').value) || 80,
            holidayRegion: root.querySelector('#rRegion').value,
            password: root.querySelector('#rPass').value,
            seedSample: root.querySelector('#rSample').checked,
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
