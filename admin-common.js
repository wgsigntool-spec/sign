// Shared pieces of the admin app: navigation, error handling, status labels.
import { session } from './api.js?v=e24cfb50';
import { h, toast } from './util.js?v=e24cfb50';
import { errorText } from './format.js?v=e24cfb50';

export const STATUS = {
  pending: ['ממתין לחתימות', 'warn'], completing: ['מכין את הקובץ החתום', ''], completed: ['נחתם', 'ok'],
  declined: ['סורב', 'bad'], cancelled: ['בוטל', 'mute'], failed: ['תקלה בהכנת הקובץ', 'bad'],
};
export const SIGNER_STATUS = { waiting: ['ממתין/ה לסוף הסבב', 'mute'], pending: ['טרם פתח/ה', 'mute'], opened: ['פתח/ה, טרם חתם/ה', 'warn'], signed: ['חתם/ה', 'ok'], declined: ['סירב/ה', 'bad'] };
export const SIGNER_COLORS = ['#2563eb', '#db2777', '#059669', '#d97706', '#7c3aed', '#0891b2', '#dc2626', '#4d7c0f', '#9333ea', '#0f766e', '#c2410c', '#be185d', '#1d4ed8', '#15803d', '#a16207', '#6d28d9'];
export const FIELD_LABEL = { signature: 'חתימה', name: 'שם מלא', date: 'תאריך', idnum: 'ת״ז', text: 'טקסט', checkbox: 'סימון V' };
export const REMINDER_OPTIONS = [[0, 'בלי תזכורות'], [1, 'כל יום'], [2, 'כל יומיים'], [3, 'כל 3 ימים'], [7, 'פעם בשבוע']];

export function pill(map, status) {
  const [label, kind] = map[status] || [status, ''];
  return h('span', { class: 'pill ' + kind, text: label });
}

// The logged-in user, loaded once per page load.
export const me = { user: null };
export const isAdmin = () => !!me.user && me.user.role === 'admin';
export const LEVELS = [['view', 'צפייה'], ['edit', 'עריכה'], ['full', 'שליטה מלאה']];
export const LEVEL_NAME = Object.fromEntries(LEVELS);
export const can = (access, need) => ['view', 'edit', 'full'].indexOf(access) >= ['view', 'edit', 'full'].indexOf(need);

export const go = (hash) => { if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = hash; };

export function onError(e) {
  if (e && e.code === 'UNAUTHORIZED') { session.clear(); me.user = null; go('#/login'); return; }
  toast(errorText(e && e.code), 'error');
}

export function reminderSelect(value) {
  const sel = h('select', { class: 'input' });
  for (const [v, label] of REMINDER_OPTIONS) {
    const o = h('option', { value: v, text: label });
    if (Number(value) === v) o.selected = true;
    sel.append(o);
  }
  return sel;
}

// Pages register a cleanup (timers) that runs on the next navigation.
let cleanup = null;
export function onLeave(fn) { cleanup = fn; }
export function leave() { if (cleanup) { try { cleanup(); } catch {} cleanup = null; } }
