// Regenerates scripts/icons.json from lucide-static (ISC license). Dev-only helper.
// Usage: node scripts/gen-icons.mjs <path-to-lucide-static>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const LS = process.argv[2];
const NAMES = ['bot', 'mic', 'cloud-cog', 'scan-search', 'headphones', 'watch', 'map-pin', 'arrow-left', 'arrow-right',
  'external-link', 'code-2', 'send', 'download', 'globe', 'layers', 'git-pull-request', 'calendar-days', 'flame', 'activity',
  'sparkles', 'check', 'folder-git-2', 'list-checks', 'cpu', 'wrench', 'heart', 'sun', 'moon', 'file-text', 'file-user', 'mail',
  'briefcase-business', 'chevron-right', 'footprints', 'bike', 'waves', 'dumbbell', 'trophy', 'medal', 'timer', 'plug-zap',
  'printer', 'circle-dot', 'git-commit-horizontal', 'table-2', 'user-round', 'clock-3', 'route', 'target',
  'graduation-cap', 'languages', 'megaphone', 'terminal', 'radio', 'brain-circuit'];
const out = {};
for (const n of NAMES) {
  const svg = readFileSync(join(LS, 'icons', `${n}.svg`), 'utf8')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<svg[^>]*>/, (tag) => tag.replace(/\s(class|width|height)="[^"]*"/g, '').replace('<svg', '<svg class="i" aria-hidden="true"'))
    .replace(/\s+/g, ' ').trim();
  out[n] = svg;
}
writeFileSync(new URL('./icons.json', import.meta.url), JSON.stringify(out, null, 0));
console.log(Object.keys(out).length, 'icons');
