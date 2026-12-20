import { t } from './i18n.js?v=bf5b4f53';
// Shared pieces of the admin app: navigation, error handling, status labels.
import { session } from './api.js?v=bf5b4f53';
import { h, toast } from './util.js?v=bf5b4f53';
import { errorText } from './format.js?v=bf5b4f53';

export const STATUS = {
  pending: [t("ממתין לחתימות"), 'warn'], completing: [t("מכין את הקובץ החתום"), ''], completed: [t("נחתם"), 'ok'],
  declined: [t("סורב"), 'bad'], cancelled: [t("בוטל"), 'mute'], failed: [t("תקלה בהכנת הקובץ"), 'bad'],
};
export const SIGNER_STATUS = { waiting: [t("ממתין/ה לסוף הסבב"), 'mute'], pending: [t("טרם פתח/ה"), 'mute'], opened: [t("פתח/ה, טרם חתם/ה"), 'warn'], signed: [t("חתם/ה"), 'ok'], declined: [t("סירב/ה"), 'bad'] };
export const SIGNER_COLORS = ['#2563eb', '#db2777', '#059669', '#d97706', '#7c3aed', '#0891b2', '#dc2626', '#4d7c0f', '#9333ea', '#0f766e', '#c2410c', '#be185d', '#1d4ed8', '#15803d', '#a16207', '#6d28d9'];
export const FIELD_LABEL = { signature: t("חתימה"), name: t("שם מלא"), date: t("תאריך"), idnum: t("ת״ז"), text: t("טקסט"), checkbox: t("סימון V") };
export const REMINDER_OPTIONS = [[0, t("בלי תזכורות")], [1, t("כל יום")], [2, t("כל יומיים")], [3, t("כל 3 ימים")], [7, t("פעם בשבוע")]];

export function pill(map, status) {
  const [label, kind] = map[status] || [status, ''];
  return h('span', { class: 'pill ' + kind, text: label });
}

// The logged-in user, loaded once per page load.
export const me = { user: null };
export const isAdmin = () => !!me.user && me.user.role === 'admin';
export const LEVELS = [['view', t("צפייה")], ['edit', t("עריכה")], ['full', t("שליטה מלאה")]];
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
