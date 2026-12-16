// Admin single-page app: hash routes #/, #/new, #/env/<id>, #/settings.
import { api, session } from './api.js';
import { h, clear, $ } from './util.js';
import { icon } from './icons.js';
import { renderLogin } from './admin-login.js';
import { renderList } from './admin-list.js';
import { renderWizard } from './admin-wizard.js';
import { renderDetail } from './admin-detail.js';
import { renderSettings } from './admin-settings.js';
import { go, leave } from './admin-common.js';

const root = $('#app');

function shell(active) {
  const link = (href, label, key) => h('a', { href, text: label, 'aria-current': key === active ? 'page' : null });
  const main = h('main', { class: 'app', id: 'main' });
  clear(root).append(
    h('header', { class: 'app-top' }, h('div', { class: 'in' },
      h('a', { class: 'brand', href: '#/' }, h('span', { class: 'mark' }, icon('drop')), h('span', { text: 'מערכת חתימות' })),
      h('span', { class: 'spacer' }),
      h('nav', { 'aria-label': 'ראשי' }, link('#/', 'מסמכים', 'list'), link('#/new', 'מסמך חדש', 'new'), link('#/settings', 'הגדרות', 'settings'),
        h('button', { type: 'button', text: 'יציאה', onclick: () => { session.clear(); go('#/login'); } })))),
    main);
  return main;
}

function route() {
  leave();
  const [path, id] = location.hash.replace(/^#\/?/, '').split('/');
  if (!session.get() || path === 'login') return renderLogin(root, () => go('#/'));
  if (path === 'new') return renderWizard(shell('new'));
  if (path === 'env' && id) return renderDetail(shell('list'), id);
  if (path === 'settings') return renderSettings(shell('settings'));
  return renderList(shell('list'));
}

window.addEventListener('hashchange', route);
route();
