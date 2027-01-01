// Spendings: what you spent today and this week. The last 40 days are kept.
// Shared pieces come from js/widget-kit.js. Its look is in widget.css.
import { ymd, addDays, uid, esc, lastDays, live, I, ico, big, cap, field, list, frame, numberRow } from '../../js/widget-kit.js';
import { CURRENCIES, hereCurrency, money, readMoney } from './money.js';

const KEEP = 40; // days

const shake = (el) => el?.animate([{ translate: '0' }, { translate: '-6px' }, { translate: '6px' }, { translate: '0' }], 240);

export default {
  name: 'Spendings',
  description: 'Type “coffee 3” and it’s added to today.',
  icon: ico('<path d="M6 3.5h12v17l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5zM9 8h6M9 11.5h6"/>'),
  theme: {}, size: '2x2', sizes: ['2x2', '4x2', '4x4'],
  create: () => ({ limit: 0, list: [] }),
  mount(body, w, api) {
    const d = w.data, S = w.size;
    d.cur ||= hereCurrency();
    d.list = (Array.isArray(d.list) ? d.list : []).filter((x) => x && x.v > 0 && x.day >= addDays(ymd(), -KEEP));
    const v = live(body, w, api, () => {
      const day = ymd(), cur = d.cur, l = d.list.filter((x) => x.day === day), sum = (k) => d.list.reduce((n, x) => n + (x.day === k && !x.in ? x.v : 0), 0), today = sum(day), m = (n) => esc(money(n, cur)), left = d.limit - today;
      const week = lastDays(7).reduce((n, k) => n + sum(k), 0);
      const under = d.limit ? (left < 0 ? `<b class="bad">${m(-left)} over</b>` : `${m(left)} left`) : week ? `${m(week)} in 7 days` : 'Nothing yet';
      const main = big(money(today, cur)) + cap(under), add = field('add', 'coffee 3');
      const rows = [...l].reverse().map((x) => `<div class="dw-r" data-k="${x.id}"><b>${esc(x.n)}</b><span>${x.in ? '+' : ''}${m(x.v)}</span><button type="button" class="dw-del" data-a="del" data-id="${x.id}" aria-label="Remove ${esc(x.n)}">${I.x}</button></div>`).join('');
      return frame(S, { title: 'Spent today', main: S === '2x2' ? main + add : main, side: list(rows) + add });
    }, {
      add: (text) => {
        const x = readMoney(text);
        if (!x) { shake(v.root.querySelector('form')); return false; }
        d.list.push({ id: uid(), ...x });
      },
      del: (b) => { d.list = d.list.filter((x) => x.id !== b.dataset.id); },
    }, { every: 0 });
  },
  settings: (w) => [
    numberRow('Budget a day', w.data, 'limit', 'Shows what’s left. Empty for none'),
    { label: 'Currency', custom: (box, changed) => {
      const s = document.createElement('select');
      s.className = 'w-input';
      s.setAttribute('aria-label', 'Currency');
      for (const c of CURRENCIES) s.append(new Option(c.trim(), c, false, c === w.data.cur));
      s.addEventListener('change', () => { w.data.cur = s.value; changed(); });
      box.append(s);
    } },
  ],
};
