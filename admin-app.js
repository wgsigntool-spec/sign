// Admin single-page app: hash routes #/, #/new, #/env/<id>, #/env/<id>/add, #/contacts, #/settings.
import { api, session } from './api.js?v=c608926b';
import { h, clear, $ } from './util.js?v=c608926b';
import { icon } from './icons.js?v=c608926b';
import { renderLogin } from './admin-login.js?v=c608926b';
import { renderList } from './admin-list.js?v=c608926b';
import { renderWizard } from './admin-wizard.js?v=c608926b';
import { renderDetail } from './admin-detail.js?v=c608926b';
import { renderAddSigners } from './admin-addsigners.js?v=c608926b';
import { renderSettings } from './admin-settings.js?v=c608926b';
import { renderContacts } from './admin-contacts.js?v=c608926b';
import { go, leave } from './admin-common.js?v=c608926b';

const root = $('#app');

function shell(active) {
  const link = (href, label, key) => h('a', { href, text: label, 'aria-current': key === active ? 'page' : null });
  const main = h('main', { class: 'app', id: 'main' });
  clear(root).append(
    h('header', { class: 'app-top' }, h('div', { class: 'in' },
      h('a', { class: 'brand', href: '#/' }, h('span', { class: 'mark' }, icon('drop')), h('span', { text: 'מערכת חתימות' })),
      h('span', { class: 'spacer' }),
      h('nav', { 'aria-label': 'ראשי' }, link('#/', 'מסמכים', 'list'), link('#/new', 'מסמך חדש', 'new'), link('#/contacts', 'אנשי קשר', 'contacts'), link('#/settings', 'הגדרות', 'settings'),
        h('button', { type: 'button', text: 'יציאה', onclick: () => { session.clear(); go('#/login'); } })))),
    main);
  return main;
}

function route() {
  leave();
  const [path, id, sub] = location.hash.replace(/^#\/?/, '').split('/');
  if (!session.get() || path === 'login') return renderLogin(root, () => go('#/'));
  if (path === 'new') return renderWizard(shell('new'));
  if (path === 'env' && id && sub === 'add') return renderAddSigners(shell('list'), id);
  if (path === 'env' && id) return renderDetail(shell('list'), id);
  if (path === 'contacts') return renderContacts(shell('contacts'));
  if (path === 'settings') return renderSettings(shell('settings'));
  return renderList(shell('list'));
}

window.addEventListener('hashchange', route);
route();
