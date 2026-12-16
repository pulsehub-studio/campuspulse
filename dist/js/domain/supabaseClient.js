import { normalizeTargetPercent } from './attendanceCalculator.js';
import { nowIsoTimestamp } from './dateUtils.js';
import { buildAppRecordJson, parseRecordInput } from './exportUtils.js';
import { holidayRegionFromCode } from './models.js';

export const SUPABASE_URL = 'https://uhzguueyxdhtuolekqge.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_Z1LXoUZwQzR36_orMbnunQ_TFspsMQ4';
const TABLE_ENDPOINT = `${SUPABASE_URL}/rest/v1/student_workspaces`;

export class CloudAuthError extends Error {
  constructor(message, { isNetworkError = false, httpCode = 0 } = {}) {
    super(message);
    this.isNetworkError = isNetworkError;
    this.httpCode = httpCode;
  }
}

async function parseError(res, fallback) {
  try {
    const data = await res.json();
    return data?.error_description || data?.msg || data?.message || data?.error || fallback;
  } catch {
    return fallback;
  }
}

async function sbFetch(url, { method = 'GET', body = null, bearerToken = null, extraHeaders = {} } = {}) {
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: {
        apikey: SUPABASE_KEY,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
        ...extraHeaders,
      },
      body: body != null ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new CloudAuthError('No internet connection.', { isNetworkError: true });
  }
  return res;
}

export async function cloudSignUp({
  email,
  password,
  name,
  rollNumber = '',
  college = '',
  semester = 'Semester 1',
  defaultTargetPercent = 75,
  holidayRegion = 'in',
}) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const res = await sbFetch(`${SUPABASE_URL}/auth/v1/signup`, {
    method: 'POST',
    body: {
      email: cleanEmail,
      password,
      data: {
        name: String(name || '').trim(),
        roll_number: String(rollNumber || '').trim(),
        college: String(college || '').trim(),
        semester: String(semester || '').trim() || 'Semester 1',
        default_target_percent: normalizeTargetPercent(defaultTargetPercent),
        holiday_region: holidayRegionFromCode(holidayRegion).code,
      },
    },
  });
  if (!res.ok) {
    const msg = await parseError(res, `Registration failed (HTTP ${res.status})`);
    throw new CloudAuthError(msg, { httpCode: res.status });
  }
  const data = await res.json();
  if (!data?.access_token || !data?.user?.id) {
    throw new CloudAuthError('Account created — verify email if confirmation is enabled, then sign in.');
  }
  return {
    userId: data.user.id,
    email: (data.user.email || cleanEmail).toLowerCase(),
    accessToken: data.access_token,
    refreshToken: data.refresh_token || '',
  };
}

export async function cloudSignIn(email, password) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const res = await sbFetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    body: { email: cleanEmail, password },
  });
  if (!res.ok) {
    const rawMsg = await parseError(res, `Sign in failed (HTTP ${res.status})`);
    const msg = /invalid/i.test(rawMsg) ? 'Incorrect email or password.' : rawMsg;
    throw new CloudAuthError(msg, { httpCode: res.status });
  }
  const data = await res.json();
  return {
    userId: data.user.id,
    email: (data.user.email || cleanEmail).toLowerCase(),
    accessToken: data.access_token,
    refreshToken: data.refresh_token || '',
  };
}

export async function cloudRefreshSession(refreshToken) {
  const res = await sbFetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    body: { refresh_token: refreshToken },
  });
  if (!res.ok) {
    const msg = await parseError(res, 'Session expired. Please sign in again.');
    throw new CloudAuthError(msg, { httpCode: res.status });
  }
  const data = await res.json();
  return {
    userId: data.user?.id || '',
    email: (data.user?.email || '').toLowerCase(),
    accessToken: data.access_token,
    refreshToken: data.refresh_token || refreshToken,
  };
}

export async function cloudUpdatePassword(accessToken, newPassword) {
  const res = await sbFetch(`${SUPABASE_URL}/auth/v1/user`, {
    method: 'PUT',
    bearerToken: accessToken,
    body: { password: newPassword },
  });
  if (!res.ok) {
    const msg = await parseError(res, 'Could not update cloud password.');
    throw new CloudAuthError(msg, { httpCode: res.status });
  }
}

export async function deleteCloudAccount({ accessToken, cloudUserId }) {
  const rpcRes = await sbFetch(`${SUPABASE_URL}/rest/v1/rpc/delete_my_account`, {
    method: 'POST',
    bearerToken: accessToken,
    body: {},
  });
  if (rpcRes.ok) {
    return { fullAuthDeleted: true };
  }
  const rpcMsg = await parseError(rpcRes, '');
  const missingRpc = rpcRes.status === 404 || /PGRST202/i.test(rpcMsg);
  if (!missingRpc) {
    throw new CloudAuthError(rpcMsg || `Could not delete cloud account (HTTP ${rpcRes.status}).`, {
      httpCode: rpcRes.status,
    });
  }
  const delRes = await sbFetch(`${TABLE_ENDPOINT}?user_id=eq.${encodeURIComponent(cloudUserId)}`, {
    method: 'DELETE',
    bearerToken: accessToken,
  });
  if (!delRes.ok) {
    const delMsg = await parseError(delRes, `Could not erase cloud workspace (HTTP ${delRes.status}).`);
    throw new CloudAuthError(delMsg, { httpCode: delRes.status });
  }
  return { fullAuthDeleted: false };
}

export async function fetchCloudWorkspace(accessToken, cloudUserId) {
  const res = await sbFetch(`${TABLE_ENDPOINT}?user_id=eq.${encodeURIComponent(cloudUserId)}&select=*&limit=1`, {
    method: 'GET',
    bearerToken: accessToken,
  });
  if (!res.ok) {
    const msg = await parseError(res, `Could not fetch cloud workspace (HTTP ${res.status})`);
    throw new CloudAuthError(msg, { httpCode: res.status });
  }
  const rows = await res.json();
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) return null;
  const recObj = row.record || {};
  let parsedRecord = { schema: 'campuspulse-record-v1', subjects: [], logs: [], holidays: [] };
  if (Array.isArray(recObj.subjects) && (recObj.subjects.length || (recObj.logs || []).length)) {
    parsedRecord = parseRecordInput(JSON.stringify(recObj));
  }
  return {
    userId: row.user_id,
    email: String(row.email || '').trim().toLowerCase(),
    name: String(row.name || '').trim(),
    rollNumber: String(row.roll_number || '').trim(),
    college: String(row.college || '').trim(),
    semester: String(row.semester || '').trim() || 'Semester 1',
    defaultTargetPercent: normalizeTargetPercent(row.default_target_percent ?? 75),
    holidayRegion: holidayRegionFromCode(row.holiday_region).code,
    includeLocalHolidays: typeof row.include_local_holidays === 'boolean' ? row.include_local_holidays : true,
    record: parsedRecord,
    updatedAt: row.updated_at || '',
  };
}

export async function pushCloudWorkspace({ accessToken, cloudUserId, user, subjects, logs, holidays, appVersion = '2.9.0' }) {
  const recJson = JSON.parse(buildAppRecordJson(user, subjects, logs, holidays, appVersion));
  const res = await sbFetch(`${TABLE_ENDPOINT}?on_conflict=user_id`, {
    method: 'POST',
    bearerToken: accessToken,
    extraHeaders: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: {
      user_id: cloudUserId,
      email: String(user.email || '').trim().toLowerCase(),
      name: String(user.name || '').trim(),
      roll_number: String(user.rollNumber || '').trim(),
      college: String(user.college || '').trim(),
      semester: String(user.semester || '').trim() || 'Semester 1',
      default_target_percent: normalizeTargetPercent(user.defaultTargetPercent ?? 75),
      holiday_region: holidayRegionFromCode(user.holidayRegion).code,
      include_local_holidays: user.includeLocalHolidays !== false,
      record: recJson,
      updated_at: nowIsoTimestamp(),
    },
  });
  if (!res.ok) {
    const msg = await parseError(res, `Cloud sync failed (HTTP ${res.status})`);
    throw new CloudAuthError(msg, { httpCode: res.status });
  }
}
