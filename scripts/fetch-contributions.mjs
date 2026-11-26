// Refreshes data/contributions.json for the activity grid (runs daily in GitHub Actions).
// 1) Reads the public calendar at github.com/users/<login>/contributions: exactly what the
//    profile shows, private contributions included when the profile shows them. No token needed.
// 2) Falls back to the GraphQL API (needs GITHUB_TOKEN).
// On any failure the existing data file is kept, so the site still builds.
import { writeFileSync } from 'node:fs';

const login = process.env.GH_LOGIN || 'Pavlovskyi-Andrii';
const OUT = new URL('../data/contributions.json', import.meta.url);
const today = new Date().toISOString().slice(0, 10);
const sum = (days) => Object.values(days).reduce((a, b) => a + b, 0);

async function fromProfile() {
  const res = await fetch(`https://github.com/users/${login}/contributions`, { headers: { 'User-Agent': 'portfolio-build', Accept: 'text/html' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const ids = {};
  for (const m of html.matchAll(/<td\b[^>]*>/g)) {
    const date = /data-date="(\d{4}-\d{2}-\d{2})"/.exec(m[0])?.[1];
    const id = /\bid="([^"]+)"/.exec(m[0])?.[1];
    if (date && id) ids[id] = date;
  }
  if (!Object.keys(ids).length) throw new Error('calendar markup not found');
  const days = {};
  for (const m of html.matchAll(/<tool-tip\b[^>]*\bfor="([^"]+)"[^>]*>([^<]*)<\/tool-tip>/g)) {
    const n = /^\s*([\d,]+)\s+contributions?/i.exec(m[2]);
    if (ids[m[1]] && n) days[ids[m[1]]] = Number(n[1].replace(/,/g, ''));
  }
  const total = Number((/([\d,]+)\s+contributions?\s+in the last year/i.exec(html)?.[1] || '').replace(/,/g, '')) || sum(days);
  if (Math.abs(sum(days) - total) > Math.max(5, total * 0.01)) throw new Error(`days add up to ${sum(days)}, heading says ${total}`);
  return { days, total };
}

async function fromGraphQL() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error('GITHUB_TOKEN is not set');
  const query = `query($login: String!) { user(login: $login) { contributionsCollection {
    contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } } } } }`;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'portfolio-build' },
    body: JSON.stringify({ query, variables: { login } }),
  });
  const cal = (await res.json())?.data?.user?.contributionsCollection?.contributionCalendar;
  if (!cal) throw new Error(`GraphQL HTTP ${res.status}`);
  const days = {};
  for (const w of cal.weeks) for (const d of w.contributionDays) if (d.contributionCount > 0) days[d.date] = d.contributionCount;
  return { days, total: cal.totalContributions };
}

for (const [name, get] of [['profile page', fromProfile], ['GraphQL', fromGraphQL]]) {
  try {
    const { days, total } = await get();
    writeFileSync(OUT, JSON.stringify({ source: 'github', login, generated: today, total, days }, null, 0));
    console.log(`contributions from ${name}: ${total} on ${Object.keys(days).length} days`);
    process.exit(0);
  } catch (e) {
    console.warn(`contributions from ${name} failed: ${e.message}`);
  }
}
console.warn('keeping the existing data/contributions.json');
