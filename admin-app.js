// Admin single-page app: hash routes #/, #/new, #/env/<id>, #/env/<id>/add, #/contacts, #/users, #/settings, #/invite/<token>.
import { api, session } from './api.js?v=e24cfb50';
import { h, clear, $ } from './util.js?v=e24cfb50';
import { icon } from './icons.js?v=e24cfb50';
import { renderLogin, renderInvite } from './admin-login.js?v=e24cfb50';
import { renderUsers } from './admin-users.js?v=e24cfb50';
import { renderList } from './admin-list.js?v=e24cfb50';
import { renderWizard } from './admin-wizard.js?v=e24cfb50';
import { renderDetail } from './admin-detail.js?v=e24cfb50';
import { renderAddSigners } from './admin-addsigners.js?v=e24cfb50';
import { renderSettings } from './admin-settings.js?v=e24cfb50';
import { renderContacts } from './admin-contacts.js?v=e24cfb50';
import { go, leave, me, isAdmin, onError } from './admin-common.js?v=e24cfb50';

const root = $('#app');

function shell(active) {
  const link = (href, label, key) => h('a', { href, text: label, 'aria-current': key === active ? 'page' : null });
  const main = h('main', { class: 'app', id: 'main' });
  clear(root).append(
    h('header', { class: 'app-top' }, h('div', { class: 'in' },
      h('a', { class: 'brand', href: '#/' }, h('span', { class: 'mark' }, icon('drop')), h('span', { text: 'מערכת חתימות' })),
      h('span', { class: 'spacer' }),
      h('span', { class: 'who', title: me.user.email, text: me.user.name || me.user.email }),
      h('nav', { 'aria-label': 'ראשי' }, link('#/', 'מסמכים', 'list'), link('#/new', 'מסמך חדש', 'new'), link('#/contacts', 'אנשי קשר', 'contacts'),
        isAdmin() ? link('#/users', 'משתמשים', 'users') : null, link('#/settings', 'הגדרות', 'settings'),
        h('button', { type: 'button', text: 'יציאה', onclick: () => { session.clear(); me.user = null; go('#/login'); } })))),
    main);
  return main;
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
