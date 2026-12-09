// Draws every banner and pill from the data the page reads (web/data/), and writes only the files
// whose bytes changed.
//
//   npm run banners                                   all of them; updates banners.lock.json
//   npm run banners -- --lang de --colour cream       a subset, for tuning (the lock is left alone)
//   npm run banners -- --format 300x250               --format pill for the "Partner oficial" pills
//
// Render on the owner's Windows machine only: the pinned Chromium draws the same bytes there every
// time, but another OS or browser draws slightly different pixels. Uploading those would replace
// every partner's banner for nothing.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { LAYOUTS, PALETTES, PHOTO, PILL, SOURCE_PATH, document, esc, pill } from './banner-layouts.mjs';
import { FONTS, target as fontFile } from './fonts.mjs';
import { sealed, serve } from './lib/serve.mjs';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const web = (...parts) => join(root, 'web', ...parts);

/** The public contract's record: every image path ever published, plus the inputs they were drawn from. */
export const LOCK = join(root, 'banners.lock.json');

/** Every face a banner uses: the headline, the sub-line and count, the CTA. */
const FACES = [
  ['Archivo Black', '400'],
  ['Montserrat', '600'],
  ['Montserrat', '700'],
];

const json = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** The data the page reads. */
export function loadKit() {
  const site = json(web('data', 'site.json'));
  const { hostels } = json(web('data', 'hostels.json'));
  const i18n = Object.fromEntries(site.languages.map((lang) => [lang, json(web('data', 'i18n', `${lang}.json`))]));
  return { site, hostels, i18n };
}

/** Fills {name} placeholders. An unknown one is a data error, never a silent blank. */
export function fill(text, vars) {
  return text.replace(/\{(\w+)\}/g, (match, key) => {
    if (!Object.hasOwn(vars, key)) throw new Error(`unknown placeholder ${match} in "${text}"`);
    return String(vars[key]);
  });
}

/** Every banner and pill: its key, file, size, scale, type, the files it loads, and its document. */
export function buildJobs(kit = loadKit()) {
  const { site, hostels, i18n } = kit;
  const counts = { total: hostels.length, islands: new Set(hostels.map((h) => h.island)).size };
  const seal = site.banners.seals.find((s) => s.perLanguage);
  const jobs = [];
  for (const lang of site.languages) {
    const t = i18n[lang];
    const text = { headline: esc(t.bannerHeadline), sub: esc(t.bannerSub), cta: esc(t.bannerCta), count: esc(fill(t.bannerCount, counts)) };
    for (const colour of site.banners.colours) {
      const palette = PALETTES[colour.id];
      if (!palette) throw new Error(`no palette for colour "${colour.id}" in scripts/banner-layouts.mjs`);
      for (const format of site.banners.formats) {
        const layout = LAYOUTS[format.id];
        if (!layout) throw new Error(`no layout for format "${format.id}" in scripts/banner-layouts.mjs`);
        const { css, body } = layout({ ...text, logo: palette.logo });
        jobs.push({
          key: `${lang}/${colour.id}/${format.id}`,
          out: fill(site.banners.file, { format: format.id, colour: colour.id, lang, ext: format.type }),
          w: format.w,
          h: format.h,
          scale: 1,
          type: format.type,
          refs: [PHOTO, palette.logo],
          html: document({ lang, w: format.w, h: format.h, palette: colour.id, css, body }),
        });
      }
    }
    const { css, body } = pill({ label: esc(t.sealTop), brand: esc(site.brand), wing: PILL.wing });
    jobs.push({
      key: `${lang}/pill`,
      out: fill(seal.file, { lang }),
      w: seal.w,
      h: seal.h,
      scale: PILL.scale,
      type: 'png',
      refs: [PILL.wing],
      html: document({ lang, w: seal.w, h: seal.h, palette: PILL.palette, css, body }),
    });
  }
  return jobs;
}

const refFile = (ref) => (ref.startsWith(SOURCE_PATH) ? join(root, 'assets', 'banner-source', ref.slice(SOURCE_PATH.length)) : web(ref));
const text = (path) => readFileSync(path, 'utf8').replace(/\r/g, '');

/**
 * What the banners were drawn from: each document, every file the documents load, and the
 * renderer's own code. A page-only i18n edit leaves it unchanged, so it never marks banners stale.
 * Text is read without \r, so a CRLF checkout hashes the same as LF.
 */
export function inputsHash(jobs = buildJobs()) {
  const hash = createHash('sha256');
  for (const file of ['scripts/banners.mjs', 'scripts/banner-layouts.mjs']) hash.update(text(join(root, file)));
  hash.update(text(web('tokens.css')));
  for (const [, file] of FONTS) hash.update(readFileSync(fontFile(file)));
  for (const ref of [...new Set(jobs.flatMap((j) => j.refs))].sort()) hash.update(readFileSync(refFile(ref)));
  for (const j of jobs) hash.update(`${j.out}\n${j.w}x${j.h}@${j.scale}\n${j.html}\n`);
  return hash.digest('hex');
}

/** Every path a pasted Copy HTML can point at: the banners, the pills and the round seal. */
export function publicPaths(kit, jobs) {
  const fixed = kit.site.banners.seals.filter((s) => !s.perLanguage).map((s) => s.file);
  return [...jobs.map((j) => j.out), ...fixed];
}

export function readLock() {
  return existsSync(LOCK) ? json(LOCK) : { inputs: null, published: [] };
}

// ---- In the page. These run inside Chromium, so they use nothing from this module.

/** Waits for the faces and images; reports what didn't load. No fixed waits. */
async function whenReady(faces) {
  const sample = `${document.body.textContent} AaÁáÑñÜüÉé·&`;
  await Promise.all(faces.map(([family, weight]) => document.fonts.load(`${weight} 40px "${family}"`, sample)));
  await document.fonts.ready;
  await Promise.all([...document.images].map((img) => img.decode().catch(() => null)));
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  const loaded = [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family.replace(/["']/g, '')} ${f.weight}`);
  return {
    fonts: faces.map(([family, weight]) => `${family} ${weight}`).filter((face) => !loaded.includes(face)),
    images: [...document.images].filter((img) => !img.naturalWidth).map((img) => img.getAttribute('src')),
  };
}

/**
 * Shrinks what has to shrink, then reports every rule still broken (see scripts/banner-layouts.mjs):
 * - a box that sticks out sideways is its own fault;
 * - a box pushed out at the top or bottom, or two boxes that overlap, are the fault of the yielding
 *   boxes (headline, sub-line) in that frame.
 * Each fitter, in data-order, shrinks 0.5 px at a time while a problem blames it, down to its floor.
 */
function fitBanner() {
  const view = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  const boxes = [...document.querySelectorAll('[data-box]')];
  const frameOf = (el) => el.parentElement.closest('[data-frame]');
  const contentBox = (f) => {
    const r = f.getBoundingClientRect();
    const s = getComputedStyle(f);
    const px = (p) => parseFloat(s[p]) || 0;
    return { left: r.left + px('paddingLeft'), top: r.top + px('paddingTop'), right: r.right - px('paddingRight'), bottom: r.bottom - px('paddingBottom') };
  };
  const lines = (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const tops = [];
    for (const q of range.getClientRects()) if (q.width > 0.5 && !tops.some((t) => Math.abs(t - q.top) < q.height / 2)) tops.push(q.top);
    return tops.length;
  };
  const yields = (scope) => boxes.filter((b) => 'yield' in b.dataset && frameOf(b) === scope);
  const name = (el) => el.dataset.box;
  const T = 0.5; // sub-pixel rounding

  function problems() {
    const out = [];
    for (const el of boxes) {
      const r = el.getBoundingClientRect();
      const frame = frameOf(el);
      for (const [label, f] of [[frame ? frame.dataset.frame : null, frame ? contentBox(frame) : null], ['the banner', view]]) {
        if (!f) continue;
        if (r.left < f.left - T || r.right > f.right + T) out.push({ blame: [el], msg: `${name(el)} sticks out of ${label} sideways by ${Math.ceil(Math.max(f.left - r.left, r.right - f.right))}px` });
        if (r.top < f.top - T || r.bottom > f.bottom + T) {
          const y = yields(frame);
          out.push({ blame: y.length ? y : [el], msg: `${name(el)} sticks out of ${label} by ${Math.ceil(Math.max(f.top - r.top, r.bottom - f.bottom))}px` });
        }
      }
      const max = Number(el.dataset.maxLines || 0);
      const n = max ? lines(el) : 0;
      if (max && n > max) out.push({ blame: [el], msg: `${name(el)} takes ${n} lines, max ${max}` });
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const [a, b] = [boxes[i], boxes[j]];
        if (a.contains(b) || b.contains(a)) continue;
        const [p, q] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
        if (p.left < q.right - T && q.left < p.right - T && p.top < q.bottom - T && q.top < p.bottom - T) {
          const y = [a, b].filter((e) => 'yield' in e.dataset);
          out.push({ blame: y.length ? y : [a, b].filter((e) => e.dataset.fit), msg: `${name(a)} overlaps ${name(b)}` });
        }
      }
    }
    return out;
  }

  const fitters = [...document.querySelectorAll('[data-fit]')].sort((a, b) => Number(a.dataset.order) - Number(b.dataset.order));
  const size = (el) => parseFloat(el.style.fontSize);
  for (const el of fitters) {
    const floor = Number(el.dataset.fit.split(' ')[1]);
    while (size(el) - 0.5 >= floor - 1e-9 && problems().some((p) => p.blame.includes(el))) el.style.fontSize = `${size(el) - 0.5}px`;
  }
  return {
    problems: [...new Set(problems().map((p) => p.msg))],
    sizes: fitters.map((el) => ({ box: name(el), px: size(el), base: Number(el.dataset.fit.split(' ')[0]) })),
  };
}

// ---- The run

async function render(jobs, base) {
  const browser = await chromium.launch();
  const contexts = new Map();
  const contextFor = async (scale) => {
    if (!contexts.has(scale)) {
      const ctx = await browser.newContext({ deviceScaleFactor: scale, colorScheme: 'light' });
      await sealed(ctx);
      await serve(ctx, base, web());
      await serve(ctx, `${base}${SOURCE_PATH}`, join(root, 'assets', 'banner-source'));
      contexts.set(scale, ctx);
    }
    return contexts.get(scale);
  };
  const renderUrl = `${base}__render.html`;
  const results = [];
  try {
    for (const job of jobs) {
      const page = await (await contextFor(job.scale)).newPage();
      const broken = [];
      page.on('requestfailed', (r) => broken.push(`request failed: ${r.url()}`));
      page.on('pageerror', (e) => broken.push(`page error: ${e.message}`));
      page.on('response', (r) => r.status() >= 400 && broken.push(`${r.status()}: ${r.url()}`));
      await page.setViewportSize({ width: job.w, height: job.h });
      await page.route(renderUrl, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: job.html }));
      await page.goto(renderUrl, { waitUntil: 'load' });
      const ready = await page.evaluate(whenReady, FACES);
      const fit = await page.evaluate(fitBanner);
      const problems = [
        ...broken,
        ...ready.fonts.map((f) => `font not loaded: ${f}`),
        ...ready.images.map((i) => `image not loaded: ${i}`),
        ...fit.problems,
      ];
      let image = null;
      if (!problems.length) {
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
        const jpeg = job.type === 'jpg';
        image = await page.screenshot({ type: jpeg ? 'jpeg' : 'png', quality: jpeg ? 85 : undefined, omitBackground: !jpeg, animations: 'disabled', caret: 'hide' });
      }
      results.push({ job, problems, sizes: fit.sizes, image });
      await page.close();
    }
  } finally {
    await browser.close();
  }
  return results;
}

function args(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i].replace(/^--/, '');
    if (!['lang', 'colour', 'format'].includes(flag) || !argv[i + 1]) throw new Error(`usage: npm run banners -- [--lang xx] [--colour id] [--format id|pill]`);
    out[flag] = argv[i + 1];
  }
  return out;
}

if (import.meta.main) {
  const filter = args(process.argv.slice(2));
  const kit = loadKit();
  const all = buildJobs(kit);
  const jobs = all.filter((j) => {
    const [lang, a, b] = j.key.split('/');
    const isPill = a === 'pill';
    if (filter.lang && lang !== filter.lang) return false;
    if (filter.format && (isPill ? filter.format !== 'pill' : filter.format !== b)) return false;
    if (filter.colour && (isPill || filter.colour !== a)) return false;
    return true;
  });
  if (!jobs.length) throw new Error('no banner matches those filters');

  const results = await render(jobs, kit.site.baseUrl);
  let updated = 0;
  let unchanged = 0;
  for (const { job, problems, sizes, image } of results) {
    const shrunk = sizes.filter((s) => s.px < s.base).map((s) => `${s.box} ${s.px}/${s.base}px`).join(', ');
    if (problems.length) {
      for (const p of problems) console.log(`FAIL ${job.key}: ${p}`);
      continue;
    }
    const file = web(job.out);
    const same = existsSync(file) && readFileSync(file).equals(image);
    if (!same) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, image); // written in place: a temp-file rename fails on Windows while a viewer holds the file
    }
    same ? unchanged++ : updated++;
    console.log(`${same ? 'same' : 'new '} ${job.key}${shrunk ? `  (shrunk: ${shrunk})` : ''}`);
  }
  const failed = results.filter((r) => r.problems.length).length;
  console.log(`\n${updated} written, ${unchanged} unchanged, ${failed} failed, of ${results.length}`);

  if (failed) {
    console.log('Nothing recorded in banners.lock.json: fix the failures and run again.');
    process.exitCode = 1;
  } else if (jobs.length === all.length) {
    // Append-only: a published path stays listed (and must keep existing) even if the data drops it.
    const lock = readLock();
    const published = [...new Set([...lock.published, ...publicPaths(kit, all)])].sort();
    const next = { inputs: inputsHash(all), published };
    if (JSON.stringify(next) !== JSON.stringify(lock)) writeFileSync(LOCK, `${JSON.stringify(next, null, 2)}\n`);
    console.log(`banners.lock.json: ${published.length} public paths, inputs ${next.inputs.slice(0, 12)}`);
  } else {
    console.log('A subset: banners.lock.json left alone. Run without filters before committing.');
  }
}
