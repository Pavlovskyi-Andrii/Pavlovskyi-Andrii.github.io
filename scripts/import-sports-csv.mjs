// Turns a Garmin Connect activities export (CSV) into data/sports.json — the manual way,
// for when the automatic sync is not connected or stops working.
// Garmin Connect on the web → Activities → All Activities → Export CSV.
// Usage: node scripts/import-sports-csv.mjs ~/Downloads/Activities.csv
// Only date, sport, duration and distance are kept.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

export function parseCSV(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((v) => v.trim() !== '')) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v.trim() !== '')) rows.push(row);
  return rows;
}

const classify = (s) => (/swim|плав/i.test(s) ? 'swim' : /run|бег|біг/i.test(s) ? 'run' : /cycl|bik|ride|вело/i.test(s) ? 'bike' : 'other');
const toMinutes = (s) => {
  const p = String(s).trim().split(':').map(Number);
  if (!p.length || p.some(Number.isNaN)) return 0;
  const sec = p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : p[0];
  return Math.round(sec / 60);
};
const toDate = (s) => {
  const v = String(s).trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(v);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
};
const toKm = (s, t) => {
  const v = parseFloat(String(s).replace(/\s/g, '').replace(',', '.'));
  if (!Number.isFinite(v) || v <= 0) return 0;
  return Math.round((t === 'swim' && v > 20 ? v / 1000 : v) * 10) / 10; // pool swims are exported in metres
};

export function convert(text) {
  const rows = parseCSV(text.replace(/^﻿/, ''));
  const head = rows.shift().map((h) => h.trim().toLowerCase());
  const col = (...res) => head.findIndex((h) => res.some((r) => r.test(h)));
  const iType = col(/^activity type$/, /^тип/);
  const iDate = col(/^date$/, /^дата/, /^start time/);
  const iTime = col(/^time$/, /^время$/, /^час$/, /^elapsed time$/, /^moving time$/);
  const iDist = col(/^distance$/, /^дистанц/, /^відстань/, /^расстояние/);
  if (iType < 0 || iDate < 0 || iTime < 0) throw new Error(`unexpected columns: ${head.join(', ')}`);
  const days = {};
  for (const r of rows) {
    const day = toDate(r[iDate]);
    const min = toMinutes(r[iTime]);
    if (!day || min <= 0) continue;
    const t = classify(r[iType] || '');
    const item = { t, min };
    const km = iDist >= 0 && t !== 'other' ? toKm(r[iDist], t) : 0;
    if (km) item.km = km;
    (days[day] ??= []).push(item);
  }
  return Object.fromEntries(Object.entries(days).sort(([a], [b]) => a.localeCompare(b)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = process.argv[2];
  if (!file) { console.error('Usage: node scripts/import-sports-csv.mjs <Activities.csv>'); process.exit(1); }
  const days = convert(readFileSync(file, 'utf8'));
  mkdirSync(new URL('../data/', import.meta.url), { recursive: true });
  writeFileSync(new URL('../data/sports.json', import.meta.url),
    JSON.stringify({ source: 'csv', generated: new Date().toISOString().slice(0, 10), days }));
  console.log(`imported ${Object.values(days).flat().length} workouts on ${Object.keys(days).length} days → data/sports.json`);
}
