// JSON-over-POST client for the Apps Script backend. text/plain avoids a CORS preflight.
import { API_URL } from './config.js?v=bf5b4f53';

export class ApiError extends Error {
  constructor(code, message) { super(message || code); this.code = code; }
}

const KEY = 'esign.session';
export const session = {
  get() { try { return localStorage.getItem(KEY); } catch { return null; } },
  set(v) { try { localStorage.setItem(KEY, v); } catch {} },
  clear() { try { localStorage.removeItem(KEY); } catch {} },
};

// Actions that are safe to repeat after a network failure.
const RETRYABLE = new Set(['admin.status', 'admin.list', 'admin.get', 'admin.getPdf', 'admin.getSettings', 'user.me', 'user.directory', 'admin.users',
  'signer.open', 'signer.getPdf', 'signer.submit']);

export async function api(action, payload = {}) {
  const body = { action, ...payload };
  if ((action.startsWith('admin.') || action.startsWith('user.')) && session.get()) body.session = session.get();
  const text = JSON.stringify(body);
  const tries = RETRYABLE.has(action) ? 3 : 1;
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: text, redirect: 'follow' });
      const data = await res.json();
      if (!data.ok) throw new ApiError(data.code || 'SERVER', data.message);
      return data;
    } catch (e) {
      if (e instanceof ApiError) throw e;
      lastErr = e;
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
  throw new ApiError('NETWORK', String(lastErr && lastErr.message || lastErr));
}
