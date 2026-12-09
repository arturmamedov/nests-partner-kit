import { readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { data, expect, root, test } from './fixtures';
import { LAYOUTS, PALETTES } from '../scripts/banner-layouts.mjs';

const site = data('site.json');
const { islands, hostels } = data('hostels.json');
const { pages } = data('pages.json');
const { partners } = data('partners.json');
const i18n: Record<string, Record<string, any>> = Object.fromEntries(site.languages.map((l: string) => [l, data(`i18n/${l}.json`)]));
const es = i18n[site.defaultLanguage];

/** Every string, keyed by its dotted path ("islands.tenerife"). */
const flat = (o: Record<string, any>, at = ''): [string, string][] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [[`${at}${k}`, v] as [string, string]] : flat(v, `${at}${k}.`)));
const placeholders = (s: string) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();

test('every language has the same keys as the default language, none empty, with the same placeholders', () => {
  const source = new Map(flat(es));
  for (const [lang, t] of Object.entries(i18n)) {
    const strings = new Map(flat(t));
    expect([...strings.keys()].sort(), lang).toEqual([...source.keys()].sort());
    for (const [key, value] of strings) {
      expect(value.trim(), `${lang}.${key}`).not.toBe('');
      expect(placeholders(value), `${lang}.${key}`).toEqual(placeholders(source.get(key)!));
    }
  }
});

test('the texts use only placeholders the page knows', () => {
  // The page fills these (web/kit.js); {tf}/{gc}-style counts come from site.json islandCounts.
  const known = new Set(['L', 'B', 'N', 'H', 'C', 'P', 'total', 'islands', 'waName', 'mailName', ...Object.keys(site.islandCounts)]);
  for (const [key, value] of flat(es)) for (const p of placeholders(value)) expect(known.has(p), `${key}: {${p}}`).toBe(true);
  for (const island of Object.values(site.islandCounts)) expect(Object.keys(islands)).toContain(island);
});

test('every label the data points at exists in the texts', () => {
  const labels = [
    ...site.banners.formats.map((f: any) => f.label),
    ...site.banners.colours.map((c: any) => c.label),
    ...site.banners.seals.flatMap((s: any) => [s.label, s.alt]),
    ...site.photos.map((p: any) => p.label),
    ...site.logos.map((l: any) => l.label),
    ...pages.map((p: any) => p.label),
  ];
  for (const label of labels) expect(es[label], label).toEqual(expect.any(String));
  for (const island of Object.keys(islands)) expect(es.islands[island], `islands.${island}`).toEqual(expect.any(String));
});

test('the kit never names Ibiza, never says cheap, and shows no price', () => {
  // The brand rules (brief §4) over every file that is uploaded and can be read: page, styles,
  // script, data, .htaccess. "30 %" is fine: it is not a price.
  const banned: [RegExp, string][] = [
    [/ibiza/i, 'Ibiza: the brand firewall'],
    [/\bcheap/i, 'cheap'],
    [/\bbarat[oa]s?\b/i, 'barato'],
    [/\bbillig/i, 'billig'],
    [/(€|\bEUR\b|\$)\s?\d|\d[\d.,]*[\s ]?(€|\bEUR\b)/, 'a price'],
  ];
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
  const texts = walk(join(root, 'web')).filter((f) => ['.html', '.css', '.js', '.json', '.htaccess', ''].includes(extname(f)) || f.endsWith('.htaccess'));
  expect(texts.length).toBeGreaterThan(5);
  for (const file of texts) {
    const body = readFileSync(file, 'utf8');
    for (const [re, rule] of banned) expect(body.match(re)?.[0], `${relative(root, file)}: ${rule}`).toBeUndefined();
  }
});

test('hostels.json holds only the fields the kit uses, one entry per key, on the listed islands', () => {
  const fields = ['key', 'name', 'connector', 'island', 'w_url', 'city', 'only_city', 'status'];
  for (const h of hostels) {
    expect(Object.keys(h), h.key).toEqual(fields); // no contact data, no prices
    expect(Object.keys(islands), h.key).toContain(h.island);
    expect(h.w_url, h.key).toMatch(/^\/[a-z0-9/-]+\/$/);
  }
  expect(new Set(hostels.map((h: any) => h.key)).size).toBe(hostels.length);
});

test('page keys, hostel keys and partner slugs never collide', () => {
  const keys = [...pages.map((p: any) => p.key), ...hostels.map((h: any) => h.key)];
  expect(new Set(keys).size, 'a hostel key equal to a page key would shadow it').toBe(keys.length);
  const slugs = partners.map((p: any) => p.slug);
  expect(new Set(slugs).size).toBe(slugs.length);
  for (const slug of slugs) {
    expect(slug).toMatch(/^[a-z0-9-]+$/);
    // The business select's own values.
    expect(['general', 'custom']).not.toContain(slug);
  }
});

test('every format and colour in site.json has a banner layout and a palette', () => {
  expect(Object.keys(LAYOUTS).sort()).toEqual(site.banners.formats.map((f: any) => f.id).sort());
  expect(Object.keys(PALETTES).sort()).toEqual(site.banners.colours.map((c: any) => c.id).sort());
});

test('every default and every per-language map in the data points at something that exists', () => {
  // The page falls back to these when a stored choice is gone: a typo here would break the fallback.
  expect(site.languages).toContain(site.defaultLanguage);
  expect(site.banners.colours.map((c: any) => c.id)).toContain(site.banners.defaultColour);
  expect(pages.map((p: any) => p.key)).toContain(data('pages.json').default);
  for (const lang of site.languages) {
    expect(site.languageHomes[lang], `languageHomes.${lang}`).toMatch(/^https:\/\/.+\/$/);
    expect(site.languageNames[lang], `languageNames.${lang}`).toEqual(expect.any(String));
  }
});

test('every text key index.html asks for exists', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const keys = [...html.matchAll(/data-i18n(?:-label)?="(\w+)"/g)].map((m) => m[1]);
  expect(keys.length).toBeGreaterThan(20);
  for (const key of keys) expect(es[key], key).toEqual(expect.any(String));
});
