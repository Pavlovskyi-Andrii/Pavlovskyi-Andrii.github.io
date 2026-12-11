// Builds the static site into dist/: index.html, cv.html and projects/<slug>.html.
// No dependencies. Usage: node scripts/build.mjs
import { readFileSync, writeFileSync, mkdirSync, readdirSync, cpSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const read = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const has = (p) => existsSync(join(ROOT, p));

const site = read('content/site.json');
const cv = read('content/cv.json');
const icons = read('scripts/icons.json');
const contrib = has('data/contributions.json') ? read('data/contributions.json') : { source: 'none', days: {} };
const projects = readdirSync(join(ROOT, 'content/projects'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => read(join('content/projects', f)))
  .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
const TODAY = new Date().toISOString().slice(0, 10);

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inline = (s) => esc(s)
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>');
const paras = (s) => String(s ?? '').split(/\n{2,}/).map((p) => `<p>${inline(p)}</p>`).join('');
const L = (o) => (o == null ? '' : typeof o === 'string' ? inline(o)
  : `<span class="l-en" lang="en">${inline(o.en)}</span><span class="l-uk" lang="uk">${inline(o.uk)}</span>`);
const LB = (o) => `<div class="l-en" lang="en">${paras(o?.en)}</div><div class="l-uk" lang="uk">${paras(o?.uk)}</div>`;
const LIST = (o, cls = 'ticks') => ['en', 'uk'].map((l) => `<ul class="${cls} l-${l}" lang="${l}">${(o?.[l] || []).map((i) => `<li>${inline(i)}</li>`).join('')}</ul>`).join('');
const icon = (n) => icons[n] || '';
const T = (en, uk) => L({ en, uk });
const fmt = (n, d = 0) => Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtUk = (n, d = 0) => Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/,/g, ' ').replace('.', ',');
// Ukrainian plural: 1 зроблений продукт, 2–4 зроблених продукти, 5+ зроблених продуктів
const ukProducts = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'зроблений продукт'
  : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'зроблених продукти' : 'зроблених продуктів');
const N = (n, d = 0) => (fmt(n, d) === fmtUk(n, d) ? fmt(n, d) : T(fmt(n, d), fmtUk(n, d)));

const MON = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  uk: ['січ', 'лют', 'бер', 'кві', 'тра', 'чер', 'лип', 'сер', 'вер', 'жов', 'лис', 'гру'],
  ukGen: ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'],
  enLong: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  ukLong: ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'],
};
const dateL = (k) => {
  const [y, m, d] = k.split('-').map(Number);
  return T(`${d} ${MON.en[m - 1]} ${y}`, `${d} ${MON.ukGen[m - 1]} ${y}`);
};

// 53 Sunday-started weeks ending at `end` (like the GitHub calendar)
function windowDays(end) {
  const e = new Date(end + 'T00:00:00Z');
  const s = new Date(e);
  s.setUTCDate(s.getUTCDate() - 52 * 7 - e.getUTCDay());
  const out = [];
  for (const d = new Date(s); d <= e; d.setUTCDate(d.getUTCDate() + 1)) {
    out.push({ k: d.toISOString().slice(0, 10), dow: d.getUTCDay(), m: d.getUTCMonth(), y: d.getUTCFullYear(), dd: d.getUTCDate() });
  }
  return out;
}
function monthRow(cells) {
  let html = '';
  let lastM = -1;
  cells.forEach((c, i) => {
    const col = Math.floor(i / 7) + 1;
    if (c.dow === 0 && c.m !== lastM && c.dd <= 7) {
      if (col <= 51) html += `<span style="grid-column:${col} / span 3">${T(MON.en[c.m], MON.uk[c.m])}</span>`;
      lastM = c.m;
    }
  });
  return html;
}
const dayLabels = () => `<span></span><span>${T('Mon', 'Пн')}</span><span></span><span>${T('Wed', 'Ср')}</span><span></span><span>${T('Fri', 'Пт')}</span><span></span>`;
function streaks(cells, active) {
  let longest = 0, run = 0;
  for (const c of cells) { run = active(c) ? run + 1 : 0; longest = Math.max(longest, run); }
  let current = 0;
  for (let i = cells.length - 1; i >= 0; i--) {
    if (active(cells[i])) current++;
    else if (i === cells.length - 1) continue; // today may still be empty
    else break;
  }
  return { longest, current };
}
const monthKey = (c) => `${c.y}-${String(c.m + 1).padStart(2, '0')}`;
const monthName = (key) => { const [y, m] = key.split('-').map(Number); return T(`${MON.enLong[m - 1]} ${y}`, `${MON.ukLong[m - 1]} ${y}`); };

function secHead({ id, jp, romaji, title, sub, subHtml, extra = '' }) {
  return `<div class="sec-head"${id ? ` id="${id}-h"` : ''}>
    <p class="eyebrow"><span class="jp" lang="ja">${jp}</span><span class="rom">${romaji}</span></p>
    <h2 class="display">${L(title)}</h2>
    ${sub || subHtml ? `<p class="sec-sub">${subHtml || L(sub)}</p>` : ''}${extra}
  </div>`;
}
const tile = (n, cls = '') => `<span class="tile ${cls}">${icon(n)}</span>`;

// ---------- GitHub activity ----------
function activityData() {
  const days = contrib.days || {};
  const end = contrib.generated || TODAY;
  const cells = windowDays(end).map((c) => ({ ...c, n: days[c.k] || 0 }));
  const nz = cells.map((c) => c.n).filter((n) => n > 0).sort((a, b) => a - b);
  const q = (p) => (nz.length ? nz[Math.min(nz.length - 1, Math.floor(p * nz.length))] : 0);
  const t = [q(0.25), q(0.5), q(0.75)];
  const lvl = (n) => (n === 0 ? 0 : n <= t[0] ? 1 : n <= t[1] ? 2 : n <= t[2] ? 3 : 4);
  const total = cells.reduce((s, c) => s + c.n, 0);
  const active = cells.filter((c) => c.n > 0).length;
  const busiest = cells.reduce((b, c) => (c.n > b.n ? c : b), { n: 0, k: '' });
  return { cells, lvl, total, active, busiest, ...streaks(cells, (c) => c.n > 0) };
}
const ACT = activityData();

function activity() {
  const a = ACT;
  const isGit = contrib.source === 'git';
  const grid = a.cells.map((c) => `<i class="l${a.lvl(c.n)}" data-d="${c.k}" data-n="${c.n}"></i>`).join('');
  const months = {};
  for (const c of a.cells) { const k = monthKey(c); months[k] ??= { n: 0, act: 0 }; months[k].n += c.n; months[k].act += c.n > 0 ? 1 : 0; }
  const table = Object.entries(months).map(([k, v]) => `<tr><th scope="row">${monthName(k)}</th><td>${fmt(v.n)}</td><td>${v.act}</td></tr>`).join('');
  const note = isGit
    ? T(`Counted from my commits in ${contrib.repos} repositories.`, `Пораховано за моїми комітами в ${contrib.repos} репозиторіях.`)
    : T('Source: my GitHub contributions calendar, refreshed every day.', 'Джерело: мій календар внесків на GitHub, оновлюється щодня.');
  return `
  <section class="sec wrap" id="activity">
    ${secHead({ jp: '継続', romaji: 'keizoku', title: { en: 'Consistency is strength', uk: 'Наполегливість — це сила' },
      subHtml: `<span lang="ja" class="jp-inline">継続は力なり</span> — ${T('a Japanese proverb. My GitHub for the last 12 months:', 'японське прислів’я. Мій GitHub за останні 12 місяців:')}` })}
    <div class="panel glass">
      <dl class="tiles t4">
        <div class="stat"><dt>${T('Contributions', 'Внесків')}</dt><dd>${N(a.total)}</dd></div>
        <div class="stat"><dt>${T('Active days', 'Активних днів')}</dt><dd>${a.active}</dd></div>
        <div class="stat"><dt>${T('Longest streak', 'Найдовша серія')}</dt><dd>${a.longest} <small>${T('days', 'дн.')}</small></dd></div>
        <div class="stat"><dt>${T('Busiest day', 'Найактивніший день')}</dt><dd>${a.busiest.n} <small>${dateL(a.busiest.k)}</small></dd></div>
      </dl>
      <div class="hm-wrap" data-scroll-end>
        <div class="hm">
          <div class="hm-months">${monthRow(a.cells)}</div>
          <div class="hm-days" aria-hidden="true">${dayLabels()}</div>
          <div class="hm-grid code" tabindex="0" role="group" data-heat="code"
            aria-label="${esc(`GitHub contributions by day, last 12 months: ${a.total} in total. Use arrow keys to read days.`)}">${grid}</div>
        </div>
      </div>
      <div class="hm-foot">
        <span class="note">${note} <a href="https://github.com/${esc(site.github)}">github.com/${esc(site.github)}</a></span>
        <span class="scale" aria-hidden="true">${T('Less', 'Менше')} <i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i> ${T('More', 'Більше')}</span>
      </div>
      <details class="tv"><summary>${icon('table-2')}${T('Show as a table', 'Показати таблицею')}</summary>
        <table><thead><tr><th scope="col">${T('Month', 'Місяць')}</th><th scope="col">${T('Contributions', 'Внесків')}</th><th scope="col">${T('Active days', 'Активних днів')}</th></tr></thead><tbody>${table}</tbody></table>
      </details>
    </div>
  </section>`;
}

// ---------- sports ----------
const SPORTS = ['run', 'bike', 'swim', 'other'];
const SPORT_L = {
  run: { en: 'Run', uk: 'Біг' }, bike: { en: 'Bike', uk: 'Вело' },
  swim: { en: 'Swim', uk: 'Плавання' }, other: { en: 'Strength & other', uk: 'Сила та інше' },
};
function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Clearly-labelled sample data, used only until a real export exists in data/sports.json.
function demoSports(end) {
  const rnd = mulberry32(547);
  const r = (a, b) => Math.round(a + rnd() * (b - a));
  const km = { run: (m) => m / 5.6, bike: (m) => (m / 60) * 28, swim: (m) => (m / 60) * 2.4, other: () => 0 };
  const days = {};
  windowDays(end).forEach((c, i) => {
    const week = Math.floor(i / 7);
    const summer = c.m >= 4 && c.m <= 8;
    const easy = week % 4 === 3;
    const w = [];
    const add = (t, a, b) => w.push([t, r(a, b)]);
    switch (c.dow) {
      case 1: if (rnd() < 0.8) add('swim', 35, 55); if (rnd() < 0.55) add('other', 30, 50); if (rnd() < 0.15) add('run', 20, 30); break;
      case 2: add('run', 40, 65); if (rnd() < 0.25) add('other', 25, 40); break;
      case 3: add('bike', summer ? 70 : 55, summer ? 110 : 75); if (summer && rnd() < 0.45) add('run', 15, 25); break;
      case 4: if (rnd() < 0.75) add('swim', 35, 55); if (rnd() < 0.65) add('run', 30, 50); if (rnd() < 0.22) add('other', 25, 40); break;
      case 5: if (rnd() < 0.4) add('other', 30, 50); break;
      case 6: add('bike', summer ? 140 : 80, summer ? 210 : 110); if (rnd() < 0.55) add('run', 15, 30); break;
      default: add('run', 70, summer ? 115 : 100); if (rnd() < 0.18) add('swim', 30, 45);
    }
    if (rnd() < (easy ? 0.4 : 0.1)) w.length = Math.max(0, w.length - 1);
    if (rnd() < 0.06) w.length = 0;
    if (w.length) days[c.k] = w.map(([t, min]) => ({ t, min, km: Math.round(km[t](min) * 10) / 10 }));
  });
  return { source: 'demo', generated: end, days };
}
const SP = (() => {
  const real = has('data/sports.json') ? read('data/sports.json') : null;
  const data = real && real.days && Object.keys(real.days).length ? real : demoSports(contrib.generated || TODAY);
  const cells = windowDays(data.generated || TODAY).map((c) => ({ ...c, w: data.days[c.k] || [] }));
  const all = cells.flatMap((c) => c.w);
  const sum = (t, f) => all.filter((x) => !t || x.t === t).reduce((s, x) => s + (Number(x[f]) || 0), 0);
  const minutes = Object.fromEntries(SPORTS.map((t) => [t, sum(t, 'min')]));
  const totalMin = Object.values(minutes).reduce((a, b) => a + b, 0);
  return {
    data, cells, demo: data.source === 'demo',
    workouts: all.length, hours: totalMin / 60, minutes, totalMin,
    km: Object.fromEntries(SPORTS.map((t) => [t, sum(t, 'km')])),
    multi: cells.filter((c) => c.w.length >= 2).length,
    activeDays: cells.filter((c) => c.w.length).length,
    ...streaks(cells, (c) => c.w.length > 0),
  };
})();

function sportsLegend(withShare = false) {
  return `<ul class="legend">${SPORTS.map((t) => `<li><i class="sw ${t}"></i>${L(SPORT_L[t])}${withShare && SP.totalMin ? ` <b>${Math.round((SP.minutes[t] / SP.totalMin) * 100)}%</b>` : ''}</li>`).join('')}</ul>`;
}
function weekBars() {
  const weeks = [];
  for (let i = 0; i < SP.cells.length; i += 7) weeks.push(SP.cells.slice(i, i + 7));
  const last = weeks.slice(-16).map((wk) => {
    const h = Object.fromEntries(SPORTS.map((t) => [t, wk.flatMap((c) => c.w).filter((x) => x.t === t).reduce((s, x) => s + x.min, 0) / 60]));
    return { k: wk[0].k, h, total: Object.values(h).reduce((a, b) => a + b, 0) };
  });
  const max = Math.max(1, ...last.map((w) => w.total));
  const step = max > 20 ? 10 : 5;
  const top = Math.ceil(max / step) * step;
  const H = 132;
  const ticks = [];
  for (let v = 0; v <= top; v += step) ticks.push(v);
  const maxI = last.reduce((b, w, i) => (w.total > last[b].total ? i : b), 0);
  const cols = last.map((w, i) => {
    const segs = SPORTS.filter((t) => w.h[t] > 0).map((t) => `<b class="${t}" style="height:${Math.max(2, (w.h[t] / top) * H).toFixed(1)}px"></b>`).join('');
    const s = SPORTS.map((t) => `${t}:${w.h[t].toFixed(1)}`).join(';');
    const label = i === maxI || i === last.length - 1 ? `<em>${fmt(w.total, 1)}</em>` : '';
    const x = i % 4 === 0 ? `<span class="wx">${T(`${Number(w.k.slice(8))} ${MON.en[Number(w.k.slice(5, 7)) - 1]}`, `${Number(w.k.slice(8))} ${MON.uk[Number(w.k.slice(5, 7)) - 1]}`)}</span>` : '';
    return `<div class="wcol" data-wk="${w.k}" data-s="${s}" tabindex="-1">${label}<div class="stack">${segs}</div>${x}</div>`;
  }).join('');
  return `<div class="weeks" style="--h:${H}px">
      <div class="wgrid" aria-hidden="true">${ticks.map((v) => `<span style="bottom:${((v / top) * H).toFixed(1)}px"><small>${v}</small></span>`).join('')}</div>
      <div class="wcols" tabindex="0" role="group" data-heat="weeks" aria-label="${esc('Training hours per week, last 16 weeks, stacked by sport. Use arrow keys to read weeks.')}">${cols}</div>
    </div>`;
}
function training() {
  const recs = (site.sports?.records || []).map((r) => `
      <article class="rec glass">
        ${tile(r.icon, 'warm lg')}
        <div>
          <p class="rec-k">${L(r.title)}</p>
          <p class="rec-v">${esc(r.value)}</p>
          <p class="rec-d">${r.date ? `${dateL(r.date)} · ` : ''}${L(r.note)}</p>
        </div>
      </article>`).join('');
  const src = SP.demo
    ? T('Sample data for now: the Garmin sync is not connected yet. Real workouts appear here automatically once it is.', 'Поки що це демо-дані: синхронізацію з Garmin ще не підключено. Щойно підключу, тут з’являться справжні тренування.')
    : T(`Synced from ${SP.data.source === 'csv' ? 'a Garmin Connect export' : 'Garmin Connect'}, updated ${SP.data.generated}.`, `Дані з ${SP.data.source === 'csv' ? 'експорту Garmin Connect' : 'Garmin Connect'}, оновлено ${SP.data.generated}.`);
  const cellsHtml = SP.cells.map((c) => {
    const w = c.w.map((x) => `${x.t},${x.min},${x.km || ''}`).join(';');
    const bars = c.w.slice(0, 3).map((x) => `<b class="${x.t}"></b>`).join('');
    return `<i class="${c.w.length ? 's' : 's e'}" data-d="${c.k}" data-w="${w}">${bars}</i>`;
  }).join('');
  const months = {};
  for (const c of SP.cells) {
    const k = monthKey(c);
    months[k] ??= { n: 0, min: 0, run: 0, bike: 0, swim: 0 };
    for (const x of c.w) { months[k].n++; months[k].min += x.min; if (x.t !== 'other') months[k][x.t] += x.km || 0; }
  }
  const table = Object.entries(months).map(([k, v]) => `<tr><th scope="row">${monthName(k)}</th><td>${v.n}</td><td>${fmt(v.min / 60, 1)}</td><td>${fmt(v.run, 1)}</td><td>${fmt(v.bike, 1)}</td><td>${fmt(v.swim, 1)}</td></tr>`).join('');
  return `
  <section class="sec wrap" id="training">
    ${secHead({ jp: '鍛錬', romaji: 'tanren', title: { en: 'Discipline off the keyboard', uk: 'Дисципліна поза клавіатурою' },
      sub: { en: 'Triathlon taught me to plan, measure and keep going. Records first, then the training log.', uk: 'Тріатлон навчив мене планувати, вимірювати й не зупинятися. Спершу рекорди, далі журнал тренувань.' } })}
    <div class="recs">
      <p class="eyebrow small"><span class="jp" lang="ja">記録</span><span class="rom">kiroku</span></p>
      <div class="rec-grid">${recs}</div>
    </div>
    <div class="panel glass sport">
      <div class="sp-head">
        <h3>${T('Training, last 12 months', 'Тренування за останні 12 місяців')}${SP.demo ? ` <span class="badge demo">${T('Demo data', 'Демо-дані')}</span>` : ''}</h3>
        ${sportsLegend()}
      </div>
      <p class="sp-src">${tile(SP.demo ? 'plug-zap' : 'watch', 'sm')}<span>${src}</span></p>
      <dl class="tiles t6">
        <div class="stat"><dt>${T('Workouts', 'Тренувань')}</dt><dd>${SP.workouts}</dd></div>
        <div class="stat"><dt>${T('Hours', 'Годин')}</dt><dd>${N(Math.round(SP.hours))}</dd></div>
        <div class="stat"><dt>${T('Run', 'Біг')}</dt><dd>${N(Math.round(SP.km.run))} <small>${T('km', 'км')}</small></dd></div>
        <div class="stat"><dt>${T('Bike', 'Вело')}</dt><dd>${N(Math.round(SP.km.bike))} <small>${T('km', 'км')}</small></dd></div>
        <div class="stat"><dt>${T('Swim', 'Плавання')}</dt><dd>${N(Math.round(SP.km.swim))} <small>${T('km', 'км')}</small></dd></div>
        <div class="stat"><dt>${T('Days with 2–3 workouts', 'Днів із 2–3 тренуваннями')}</dt><dd>${SP.multi}</dd></div>
      </dl>
      <div class="share">
        <p class="mini-h">${T('Share of training time', 'Частка часу тренувань')}</p>
        <div class="seg" role="img" aria-label="${esc(SPORTS.map((t) => `${SPORT_L[t].en} ${Math.round((SP.minutes[t] / (SP.totalMin || 1)) * 100)}%`).join(', '))}">${SPORTS.filter((t) => SP.minutes[t] > 0).map((t) => `<b class="${t}" style="flex:${SP.minutes[t]}"></b>`).join('')}</div>
        ${sportsLegend(true)}
      </div>
      <p class="mini-h">${T('Every day — one stripe per workout', 'Кожен день — одна смужка на тренування')}</p>
      <div class="hm-wrap" data-scroll-end>
        <div class="hm">
          <div class="hm-months">${monthRow(SP.cells)}</div>
          <div class="hm-days" aria-hidden="true">${dayLabels()}</div>
          <div class="hm-grid sport" tabindex="0" role="group" data-heat="sport"
            aria-label="${esc(`Workouts by day, last 12 months: ${SP.workouts} in total. Use arrow keys to read days.`)}">${cellsHtml}</div>
        </div>
      </div>
      <p class="mini-h">${T('Hours per week, last 16 weeks', 'Годин на тиждень, останні 16 тижнів')}</p>
      ${weekBars()}
      <details class="tv"><summary>${icon('table-2')}${T('Show as a table', 'Показати таблицею')}</summary>
        <table><thead><tr><th scope="col">${T('Month', 'Місяць')}</th><th scope="col">${T('Workouts', 'Тренувань')}</th><th scope="col">${T('Hours', 'Годин')}</th><th scope="col">${T('Run, km', 'Біг, км')}</th><th scope="col">${T('Bike, km', 'Вело, км')}</th><th scope="col">${T('Swim, km', 'Плавання, км')}</th></tr></thead><tbody>${table}</tbody></table>
      </details>
    </div>
  </section>`;
}

// ---------- shared pieces ----------
const STATUS = { live: 's-live', beta: 's-beta', dev: 's-dev' };
const img = (root, slug, kind, alt, small, eager) => {
  const sfx = small ? '-sm' : '';
  const a = esc(alt?.en || '');
  const ld = eager ? 'eager' : 'lazy';
  return `<img class="th-dark" src="${root}img/projects/${slug}/${kind}-dark${sfx}.webp" alt="${a}" loading="${ld}" width="1600" height="1200">`
    + `<img class="th-light" src="${root}img/projects/${slug}/${kind}-light${sfx}.webp" alt="${a}" loading="${ld}" width="1600" height="1200">`;
};
const linkIcon = { site: 'globe', repo: 'code-2', releases: 'download' };

function head({ title, desc, root, image }) {
  const ogImg = image ? `${site.url}/${image}` : '';
  return `<!DOCTYPE html>
<html lang="en" data-lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#05060a">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
${ogImg ? `<meta property="og:image" content="${esc(ogImg)}">` : ''}
<link rel="icon" href="${root}favicon.svg" type="image/svg+xml">
<link rel="preload" href="${root}fonts/inter-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${root}fonts/cond-700i.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${root}css/style.css">
<script>(function(){var d=document.documentElement,l,t;try{l=localStorage.getItem('lang');t=localStorage.getItem('theme')}catch(e){}if(l!=='en'&&l!=='uk'){var n=(navigator.language||'en').toLowerCase();l=(n.indexOf('uk')===0||n.indexOf('ru')===0)?'uk':'en'}d.setAttribute('data-lang',l);d.lang=l;d.setAttribute('data-theme',t==='light'?'light':'dark')})();</script>
</head>
<body>
<div class="bg" aria-hidden="true"></div>`;
}

function topbar(root) {
  const nav = [['activity', 'Activity', 'Активність'], ['projects', 'Projects', 'Проєкти'], ['training', 'Sport', 'Спорт'], ['skills', 'Skills', 'Навички'], ['contact', 'Contact', 'Контакти']];
  return `
<header class="top">
  <div class="top-in wrap">
    <a class="brand" href="${root}index.html"><span class="mark" aria-hidden="true">${esc(site.initials)}</span><span class="bname">${L(site.name)}</span></a>
    <nav class="nav" aria-label="Sections">${nav.map(([id, en, uk]) => `<a href="${root}index.html#${id}">${T(en, uk)}</a>`).join('')}<a class="nav-cv" href="${root}cv.html">${icon('file-user')}${T('Résumé', 'Резюме')}</a></nav>
    <div class="tools">
      <div class="seg-btn" role="group" aria-label="Language"><button type="button" data-set-lang="en" aria-label="English">EN</button><button type="button" data-set-lang="uk" aria-label="Українська">UK</button></div>
      <button type="button" class="theme-btn" data-toggle-theme aria-label="Switch light / dark theme" title="Light / dark">${icon('sun')}${icon('moon')}</button>
    </div>
  </div>
</header>`;
}

function footer(root) {
  const year = new Date().getUTCFullYear();
  return `
<footer class="foot">
  <div class="foot-in wrap">
    <span>© ${year} ${L(site.name)} <span class="jp" lang="ja">改善</span></span>
    <span class="foot-links">${site.contacts.filter((c) => c.kind !== 'cv').map((c) => `<a href="${esc(c.url)}">${L(c.label)}</a>`).join('')}</span>
    <span class="muted">${T('Static HTML on GitHub Pages · data refreshed daily', 'Статичний HTML на GitHub Pages · дані оновлюються щодня')}</span>
  </div>
</footer>
<div class="tip" role="status" aria-live="polite" hidden></div>
<script src="${root}js/app.js"></script>
</body>
</html>`;
}

// ---------- index ----------
function projectCard(p) {
  const links = (p.links || []).map((l) => `<a class="ext" href="${esc(l.url)}">${icon(linkIcon[l.kind] || 'external-link')}${L(l.label)}</a>`).join('');
  return `
    <article class="proj glass">
      <div class="shot">${img('', p.slug, 'cover', p.images?.cover, true)}</div>
      <div class="pbody">
        <div class="ptop">${tile(p.icon || 'sparkles')}<span class="status ${STATUS[p.statusKind] || ''}">${L(p.status)}</span><span class="period">${L(p.period)}</span></div>
        <h3><a class="stretch" href="projects/${esc(p.slug)}.html">${esc(p.title)}</a></h3>
        <p class="ptag">${L(p.tagline)}</p>
        <ul class="chips">${p.stack.slice(0, 4).map((s) => `<li>${esc(s)}</li>`).join('')}${p.stack.length > 4 ? `<li class="more-chip">+${p.stack.length - 4}</li>` : ''}</ul>
        <div class="pfoot"><span class="details">${T('Details', 'Детальніше')}${icon('arrow-right')}</span><span class="exts">${links}</span></div>
      </div>
    </article>`;
}

function hero() {
  const photo = existsSync(join(ROOT, 'static', site.photo))
    ? `<img src="${esc(site.photo)}" alt="${esc(site.name.en)}" width="168" height="168">`
    : `<span class="ph-initials" aria-hidden="true">${esc(site.initials)}</span>`;
  const menu = site.contacts.map((c, i) => `<a class="pm${i === 0 ? ' on' : ''}${c.kind === 'cv' ? ' neon' : ''}" href="${esc(c.url)}">${tile(c.icon, 'sm')}<span class="pm-t"><b>${L(c.label)}</b><small>${L(c.sub)}</small></span>${icon('chevron-right')}</a>`).join('');
  const ironman = (site.sports?.records || [])[0];
  const tg = site.contacts.find((c) => c.kind === 'telegram');
  const hl = site.headline;
  return `
  <section class="hero wrap" id="top">
    <div class="profile glass">
      <p class="eyebrow center"><span class="rom">${T('Profile', 'Профіль')}</span></p>
      <div class="avatar">
        <svg class="enso" viewBox="0 0 200 200" aria-hidden="true"><defs><linearGradient id="eg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4f8bff"/><stop offset=".62" stop-color="#8b5cf6"/><stop offset="1" stop-color="#f97316"/></linearGradient></defs><circle cx="100" cy="100" r="93" fill="none" stroke="url(#eg)" stroke-width="3" stroke-linecap="round" stroke-dasharray="536 48" transform="rotate(-58 100 100)"/></svg>
        ${photo}
      </div>
      <h1 class="pname">${L(site.name)}</h1>
      <p class="ptags">${L(site.tags)}</p>
      <span class="avail"><i></i>${L(site.available)}</span>
      <dl class="pstats">
        <div><dd>${N(ACT.total)}</dd><dt>${T('GitHub contributions', 'внесків на GitHub')}</dt></div>
        <div><dd>${projects.length}</dd><dt>${T('products built', ukProducts(projects.length))}</dt></div>
        ${ironman ? `<div><dd>${esc(ironman.value)}</dd><dt>${L(ironman.title)}</dt></div>` : ''}
      </dl>
      <nav class="pmenu" aria-label="${esc('Résumé and contacts')}">${menu}</nav>
    </div>
    <div class="manifesto glass">
      <div class="kanji-v" aria-hidden="true"><span lang="ja">改</span><span lang="ja">善</span><small>kaizen</small></div>
      <p class="eyebrow"><span class="rom">${L(site.kaizen)}</span></p>
      <h2 class="display big"><span class="l-en" lang="en">${esc(hl.en[0])} <em>${esc(hl.en[1])}</em></span><span class="l-uk" lang="uk">${esc(hl.uk[0])} <em>${esc(hl.uk[1])}</em></span></h2>
      <p class="role">${L(site.role)}</p>
      <p class="pitch">${L(site.pitch)}</p>
      <p class="loc">${icon('map-pin')}${L(site.location)}</p>
      <div class="actions">
        <a class="btn primary" href="#projects">${T('See projects', 'Дивитися проєкти')}${icon('arrow-right')}</a>
        ${tg ? `<a class="btn" href="${esc(tg.url)}">${icon('send')}${T('Write in Telegram', 'Написати в Telegram')}</a>` : ''}
        <a class="btn neon" href="cv.html">${icon('file-user')}${T('Go to résumé', 'Перейти до резюме')}</a>
      </div>
      <ul class="focus-mini">${site.focus.map((f) => `<li>${tile(f.icon, 'xs')}${L(f.title)}</li>`).join('')}</ul>
    </div>
  </section>`;
}

function indexPage() {
  const tg = site.contacts.find((c) => c.kind === 'telegram');
  const mail = site.contacts.find((c) => c.kind === 'email');
  return head({ title: `${site.name.en} · AI integration & automation`, desc: site.pitch.en, root: '', image: `img/projects/${projects[0]?.slug}/cover-dark.webp` })
    + topbar('') + `
<main>
  ${hero()}
  ${activity()}

  <section class="sec wrap" id="projects">
    ${secHead({ jp: '作品', romaji: 'sakuhin', title: { en: 'Projects', uk: 'Проєкти' },
      sub: { en: 'Products I designed and built. Open one to see how it works and what it is made of.', uk: 'Продукти, які я спроєктував і зробив. Відкрийте будь-який, щоб побачити, як він працює і з чого зроблений.' } })}
    <div class="pgrid">${projects.map(projectCard).join('')}</div>
  </section>

  ${training()}

  <section class="sec wrap" id="focus">
    ${secHead({ jp: '焦点', romaji: 'shōten', title: { en: 'What I focus on', uk: 'На чому я фокусуюсь' } })}
    <div class="fgrid">${site.focus.map((f) => `<div class="fcard glass">${tile(f.icon, 'lg')}<h3>${L(f.title)}</h3><p>${L(f.text)}</p></div>`).join('')}</div>
  </section>

  <section class="sec wrap" id="skills">
    <div class="skills-grid">
      <div>
        ${secHead({ jp: '技術', romaji: 'gijutsu', title: { en: 'Skills and tools', uk: 'Навички та інструменти' } })}
        <div class="glass panel tight">
          <table class="sk"><tbody>${site.skills.map((s) => `<tr><th scope="row"><span class="sk-h">${tile(s.icon || 'sparkles', 'xs')}${L(s.area)}</span></th><td><ul class="chips">${s.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></td></tr>`).join('')}</tbody></table>
        </div>
      </div>
      <aside>
        ${secHead({ jp: '興味', romaji: 'kyōmi', title: { en: 'Main interests', uk: 'Головні інтереси' } })}
        <div class="glass panel tight"><ul class="ticks">${site.interests.map((i) => `<li>${L(i)}</li>`).join('')}</ul></div>
      </aside>
    </div>
  </section>

  <section class="sec wrap" id="contact">
    <div class="contact glass">
      <div>
        <p class="eyebrow"><span class="jp" lang="ja">連絡</span><span class="rom">renraku</span></p>
        <h2 class="display">${L(site.cta.title)}</h2>
        <p>${L(site.cta.text)}</p>
      </div>
      <div class="actions">
        ${tg ? `<a class="btn primary big" href="${esc(tg.url)}">${icon('send')}${L(site.cta.button)}</a>` : ''}
        ${mail ? `<a class="btn big" href="${esc(mail.url)}">${icon('mail')}Email</a>` : ''}
        <a class="btn big neon" href="cv.html">${icon('file-user')}${T('Résumé', 'Резюме')}</a>
      </div>
    </div>
  </section>
</main>` + footer('');
}

// ---------- project page ----------
function projectPage(p, i) {
  const prev = projects[(i - 1 + projects.length) % projects.length];
  const next = projects[(i + 1) % projects.length];
  const links = (p.links || []).map((l, k) => `<a class="btn${k === 0 ? ' primary' : ''}" href="${esc(l.url)}">${icon(linkIcon[l.kind] || 'external-link')}${L(l.label)}${icon('external-link')}</a>`).join('');
  const sections = (p.sections || []).map((s) => `
      <section class="psec">
        <h2>${L(s.title)}</h2>
        ${s.body ? LB(s.body) : ''}
        ${s.items ? LIST(s.items) : ''}
        ${s.image && p.images?.[s.image] ? `<figure class="pfig glass">${img('../', p.slug, s.image, p.images[s.image])}<figcaption>${L(p.images[s.image])}</figcaption></figure>` : ''}
      </section>`).join('');

  return head({ title: `${p.title} · ${site.name.en}`, desc: p.summary.en, root: '../', image: `img/projects/${p.slug}/cover-dark.webp` })
    + topbar('../') + `
<main class="wrap page">
  <a class="back" href="../index.html#projects">${icon('arrow-left')}${T('All projects', 'Усі проєкти')}</a>
  <section class="phead glass">
    <div>
      <div class="ptop">${tile(p.icon || 'sparkles', 'lg')}<span class="status ${STATUS[p.statusKind] || ''}">${L(p.status)}</span><span class="period">${L(p.period)}</span></div>
      <h1 class="display big">${esc(p.title)}</h1>
      <p class="lead">${L(p.tagline)}</p>
      <div class="summary">${LB(p.summary)}</div>
      <div class="actions">${links}</div>
    </div>
    <dl class="facts">${(p.facts || []).map((f) => `<div><dd>${esc(f.value)}</dd><dt>${L(f.label)}</dt></div>`).join('')}</dl>
  </section>

  <figure class="pfig big glass">${img('../', p.slug, 'cover', p.images?.cover, false, true)}<figcaption>${L(p.images?.cover)}</figcaption></figure>

  <div class="pmain-grid">
    <div class="psecs">${sections}</div>
    <aside class="stackbox glass">
      <h2>${T('Stack', 'Стек')}</h2>
      <ul class="chips">${p.stack.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
      <h2>${T('Links', 'Посилання')}</h2>
      <ul class="plinks">${(p.links || []).map((l) => `<li><a href="${esc(l.url)}">${icon(linkIcon[l.kind] || 'external-link')}${L(l.label)}</a><span>${esc(l.url.replace(/^https?:\/\//, ''))}</span></li>`).join('')}</ul>
    </aside>
  </div>

  <nav class="pnav" aria-label="More projects">
    <a class="glass" href="${esc(prev.slug)}.html"><small>${T('Previous', 'Попередній')}</small><b>${icon('arrow-left')}${esc(prev.title)}</b></a>
    <a class="glass all" href="../index.html#projects">${T('All projects', 'Усі проєкти')}</a>
    <a class="glass nx" href="${esc(next.slug)}.html"><small>${T('Next', 'Наступний')}</small><b>${esc(next.title)}${icon('arrow-right')}</b></a>
  </nav>
</main>` + footer('../');
}

// ---------- CV page ----------
function cvPage() {
  const c = (k) => site.contacts.find((x) => x.kind === k);
  const contacts = [
    [icon('map-pin'), L(site.location)],
    [icon('mail'), `<a href="${esc(c('email').url)}">${esc(c('email').sub)}</a>`],
    [icon('briefcase-business'), `<a href="${esc(c('linkedin').url)}">linkedin.com/in/andrii-pavlovskyi</a>`],
    [icon('code-2'), `<a href="${esc(c('github').url)}">github.com/${esc(site.github)}</a>`],
    [icon('send'), `<a href="${esc(c('telegram').url)}">Telegram</a>`],
    [icon('globe'), `<a href="${esc(site.url)}">${esc(site.url.replace(/^https?:\/\//, ''))}</a>`],
  ].map(([i, h]) => `<li>${i}<span>${h}</span></li>`).join('');
  const exp = cv.experience.map((e) => `
      <div class="job">
        <div class="job-h"><h3>${L(e.title)}</h3><span class="period">${L(e.period)}</span></div>
        <p class="org">${L(e.org)}</p>
        ${LIST(e.items, 'dots')}
      </div>`).join('');
  const proj = projects.map((p) => `<li><a href="projects/${esc(p.slug)}.html"><b>${esc(p.title)}</b></a> — ${L(p.tagline)} <span class="muted">· ${L(p.period)}</span></li>`).join('');
  return head({ title: `${site.name.en} · Résumé`, desc: cv.summary.en, root: '' }) + topbar('') + `
<main class="wrap page cvpage">
  <div class="cv-bar">
    <a class="back" href="index.html">${icon('arrow-left')}${T('Back to the site', 'Назад на сайт')}</a>
    <button type="button" class="btn primary" data-print>${icon('printer')}${T('Save as PDF', 'Зберегти в PDF')}</button>
  </div>
  <article class="paper glass">
    <header class="cv-head">
      <img src="${esc(site.photo)}" alt="" width="96" height="96">
      <div>
        <p class="eyebrow"><span class="jp" lang="ja">履歴書</span><span class="rom">rirekisho</span></p>
        <h1>${L(site.name)}</h1>
        <p class="role">${L(cv.role)}</p>
      </div>
    </header>
    <ul class="cv-contacts">${contacts}</ul>
    <section><h2>${tile('user-round', 'xs')}${T('Summary', 'Коротко')}</h2>${LB(cv.summary)}</section>
    <section><h2>${tile('briefcase-business', 'xs')}${T('Experience', 'Досвід')}</h2>${exp}</section>
    <section><h2>${tile('folder-git-2', 'xs')}${T('Selected projects', 'Вибрані проєкти')}</h2><ul class="dots">${proj}</ul></section>
    <section><h2>${tile('wrench', 'xs')}${T('Skills', 'Навички')}</h2>
      <table class="sk"><tbody>${site.skills.map((s) => `<tr><th scope="row"><span class="sk-h">${tile(s.icon || 'sparkles', 'xs')}${L(s.area)}</span></th><td>${s.items.map(esc).join(' · ')}</td></tr>`).join('')}</tbody></table>
    </section>
    <div class="cv-two">
      <section><h2>${tile('graduation-cap', 'xs')}${T('Education', 'Освіта')}</h2><ul class="dots">${cv.education.map((x) => `<li>${L(x)}</li>`).join('')}</ul></section>
      <section><h2>${tile('languages', 'xs')}${T('Languages', 'Мови')}</h2><ul class="dots">${cv.languages.map((x) => `<li>${L(x)}</li>`).join('')}</ul></section>
    </div>
    <section><h2>${tile('heart', 'xs')}${T('Beyond work', 'Поза роботою')}</h2><ul class="dots">${cv.beyond.map((x) => `<li>${L(x)}</li>`).join('')}</ul></section>
  </article>
</main>` + footer('');
}

// ---------- write ----------
rmSync(DIST, { recursive: true, force: true });
mkdirSync(join(DIST, 'projects'), { recursive: true });
cpSync(join(ROOT, 'static'), DIST, { recursive: true });
writeFileSync(join(DIST, 'index.html'), indexPage());
writeFileSync(join(DIST, 'cv.html'), cvPage());
projects.forEach((p, i) => writeFileSync(join(DIST, 'projects', `${p.slug}.html`), projectPage(p, i)));
writeFileSync(join(DIST, '.nojekyll'), '');
if (site.cname) writeFileSync(join(DIST, 'CNAME'), site.cname + '\n');
console.log(`built ${projects.length} projects + cv → dist/ · github ${ACT.total} (${contrib.source}) · sport ${SP.workouts} workouts (${SP.data.source})`);
