import { t, lang, setLang, langSelect, pendingLang } from './i18n.js?v=fa046c71';
// IDE-Sign admin single-page app: hash routes #/, #/new, #/env/<id>, #/env/<id>/add, #/contacts, #/users, #/settings, #/invite/<token>.
import { api, session } from './api.js?v=fa046c71';
import { h, clear, $ } from './util.js?v=fa046c71';
import { icon } from './icons.js?v=fa046c71';
import { renderLogin, renderInvite } from './admin-login.js?v=fa046c71';
import { renderUsers } from './admin-users.js?v=fa046c71';
import { renderList } from './admin-list.js?v=fa046c71';
import { renderWizard } from './admin-wizard.js?v=fa046c71';
import { renderDetail } from './admin-detail.js?v=fa046c71';
import { renderAddSigners } from './admin-addsigners.js?v=fa046c71';
import { renderSettings } from './admin-settings.js?v=fa046c71';
import { renderContacts } from './admin-contacts.js?v=fa046c71';
import { go, leave, me, isAdmin, onError } from './admin-common.js?v=fa046c71';

const root = $('#app');

function shell(active) {
  const link = (href, label, key) => h('a', { href, text: label, 'aria-current': key === active ? 'page' : null });
  const main = h('main', { class: 'app', id: 'main' });
  clear(root).append(
    h('header', { class: 'app-top' }, h('div', { class: 'in' },
      h('a', { class: 'brand', href: '#/', 'aria-label': 'IDE-Sign' }, h('img', { class: 'logo', src: 'ide-logo.png', alt: 'IDE Technologies' }), h('span', { class: 'prod', text: t('חתימה דיגיטלית') })),
      h('span', { class: 'spacer' }),
      langSelect(pickLang),
      h('span', { class: 'who', title: me.user.email, text: me.user.name || me.user.email }),
      h('nav', { 'aria-label': t("ראשי") }, link('#/', t("מסמכים"), 'list'), link('#/new', t("מסמך חדש"), 'new'), link('#/contacts', t("אנשי קשר"), 'contacts'),
        isAdmin() ? link('#/users', t("משתמשים"), 'users') : null, link('#/settings', t("הגדרות"), 'settings'),
        h('button', { type: 'button', text: t("יציאה"), onclick: () => { session.clear(); me.user = null; go('#/login'); } })))),
    main);
  return main;
}

// The interface language belongs to the user: saved on the server, so it follows them to other devices.
async function pickLang(code) {
  try { await api('user.setLang', { lang: code }); me.user.lang = code; } catch (e) { return onError(e); }
  setLang(code);
}

// After sign-in the user's saved language wins, unless they have just picked one on the sign-in screen.
async function syncLang() {
  const picked = pendingLang();
  if (picked) {
    if (picked !== me.user.lang) { try { await api('user.setLang', { lang: picked }); me.user.lang = picked; } catch {} }
    return false;
  }
  if (me.user.lang && me.user.lang !== lang) { setLang(me.user.lang); return true; }
  return false;
}

async function route() {
  leave();
  const [path, id, sub] = location.hash.replace(/^#\/?/, '').split('/');
  if (path === 'invite' && id) return renderInvite(root, id, () => { me.user = null; go('#/'); });
  if (!session.get() || path === 'login') return renderLogin(root, () => { me.user = null; go('#/'); });
  if (!me.user) {
    try { me.user = (await api('user.me')).user; } catch (e) {
      if (e.code === 'UNAUTHORIZED') { session.clear(); return renderLogin(root, () => go('#/')); }
      return onError(e);
    }
    if (await syncLang()) return;
  }
  if (path === 'users') return isAdmin() ? renderUsers(shell('users')) : go('#/');
  if (path === 'new') return renderWizard(shell('new'));
  if (path === 'env' && id && sub === 'add') return renderAddSigners(shell('list'), id);
  if (path === 'env' && id) return renderDetail(shell('list'), id);
  if (path === 'contacts') return renderContacts(shell('contacts'));
  if (path === 'settings') return renderSettings(shell('settings'));
  return renderList(shell('list'));
}

window.addEventListener('hashchange', route);
route();
