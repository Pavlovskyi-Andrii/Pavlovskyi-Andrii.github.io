// Preview data for the activity grid: counts my commits per day in local git clones.
// The live site uses scripts/fetch-contributions.mjs (GitHub's own calendar) instead.
// Usage: node scripts/contributions-from-git.mjs <repoPath> [<repoPath> ...]
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const EMAILS = [
  '88763822+pavlovskyi-andrii@users.noreply.github.com',
  'pavlovskyi-andrii@users.noreply.github.com',
  'pavlovskyiandrii@gmail.com',
  '20825319-andrewpavlovsky@users.noreply.replit.com',
];

const repos = process.argv.slice(2);
const days = {};
let used = 0;
for (const repo of repos) {
  let out = '';
  try {
    out = execFileSync('git', ['-C', repo, 'log', '--format=%ae|%ad', '--date=short', 'HEAD'], { encoding: 'utf8' });
  } catch (e) {
    console.warn('skip', repo);
    continue;
  }
  let n = 0;
  for (const line of out.split('\n')) {
    const [email, date] = line.split('|');
    if (!date || !EMAILS.includes(String(email).toLowerCase())) continue;
    days[date] = (days[date] || 0) + 1;
    n++;
  }
  if (n) used++;
  console.log(repo, n);
}

const today = new Date().toISOString().slice(0, 10);
writeFileSync(new URL('../data/contributions.json', import.meta.url),
  JSON.stringify({ source: 'git', login: 'Pavlovskyi-Andrii', generated: today, repos: used, days }, null, 1));
console.log('days with commits:', Object.keys(days).length);
