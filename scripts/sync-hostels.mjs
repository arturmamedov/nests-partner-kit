// Refreshes web/data/hostels.json from the website theme's hostel registry (w_neststw
// db/hostels-directory.json, read by the theme's w_hostels_data()). The registry is public on
// purpose: its data is printed on the website anyway (Artur, 2026-12-09).
//
//   npm run sync-hostels                       from production, the public file
//   npm run sync-hostels -- --file <path>      from a local theme checkout (theme/db/hostels-directory.json)
//
// It keeps only the fields the kit uses, and only the hostels on the islands hostels.json already
// lists: an island joins the kit by adding it there (and its name to each i18n file's "islands").
// No status filter: the website counts every status on purpose (a seasonally closed hostel stays
// in its totals, template-parts/home/home-islas.php), and so does the kit.
// When a count changes, run `npm run banners`: the story banners print it.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REGISTRY = 'https://nestshostels.com/wp-content/themes/w_neststw/db/hostels-directory.json';
const FIELDS = ['key', 'name', 'connector', 'island', 'w_url', 'city', 'only_city', 'status'];
const OPTIONAL = new Set(['connector']);

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'web', 'data', 'hostels.json');

async function load(argv) {
  const at = argv.indexOf('--file');
  if (at >= 0) {
    if (!argv[at + 1]) throw new Error('usage: npm run sync-hostels -- --file <path to hostels-directory.json>');
    return { registry: JSON.parse(readFileSync(argv[at + 1], 'utf8')), from: argv[at + 1] };
  }
  const res = await fetch(REGISTRY, { headers: { 'user-agent': 'nests-partner-kit sync-hostels' } });
  if (!res.ok) throw new Error(`${REGISTRY} answered ${res.status}`);
  return { registry: await res.json(), from: `${REGISTRY} (Last-Modified: ${res.headers.get('last-modified') ?? 'unknown'})` };
}

const { registry, from } = await load(process.argv.slice(2));
const current = JSON.parse(readFileSync(out, 'utf8'));
const islands = Object.keys(current.islands);

const hostels = registry.hostels
  .filter((h) => islands.includes(h.island))
  .map((h) => {
    for (const f of FIELDS) if (!OPTIONAL.has(f) && !h[f]) throw new Error(`registry hostel "${h.key}" has no ${f}`);
    return Object.fromEntries(FIELDS.map((f) => [f, h[f] ?? '']));
  });

const next = {
  _source: current._source,
  islands: Object.fromEntries(islands.map((k) => [k, registry.islands?.[k]?.name ?? current.islands[k]])),
  hostels,
};
const text = `${JSON.stringify(next, null, 2)}\n`;
const before = readFileSync(out, 'utf8').replace(/\r\n/g, '\n');

console.log(`from ${from}`);
if (text === before) {
  console.log(`web/data/hostels.json is up to date: ${hostels.length} hostels.`);
} else {
  const keys = (list) => new Set(list.map((h) => h.key));
  const [was, now] = [keys(current.hostels), keys(hostels)];
  const added = [...now].filter((k) => !was.has(k));
  const removed = [...was].filter((k) => !now.has(k));
  writeFileSync(out, text);
  console.log(`web/data/hostels.json updated: ${hostels.length} hostels${added.length ? `, added ${added.join(', ')}` : ''}${removed.length ? `, removed ${removed.join(', ')}` : ''}.`);
  console.log('Check the diff, then run `npm run banners` if a count changed.');
}
