import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { data, expect, root, test } from './fixtures';
import { FONTS, LICENSES, source, target } from '../scripts/fonts.mjs';
import { LOCK, buildJobs, inputsHash } from '../scripts/banners.mjs';
import { PILL } from '../scripts/banner-layouts.mjs';

const web = (...parts: string[]) => join(root, 'web', ...parts);
const site = data('site.json');

/** Pixel size and type from the file's own header: PNG IHDR, or the JPEG frame header (SOFn). */
function imageInfo(file: string): { type: 'png' | 'jpg'; w: number; h: number } {
  const b = readFileSync(file);
  if (b.readUInt32BE(0) === 0x89504e47) return { type: 'png', w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b[0] !== 0xff || b[1] !== 0xd8) throw new Error(`${file} is neither PNG nor JPEG`);
  for (let i = 2; i < b.length; ) {
    const marker = b[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { type: 'jpg', h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error(`${file}: no JPEG frame header`);
}

/** The test's own reading of the contract, independent of the renderer's code. */
const named = (template: string, vars: Record<string, string>) => template.replace(/\{(\w+)\}/g, (_, k) => vars[k]);

test('web/fonts holds exactly the pinned @fontsource files (npm run fonts)', () => {
  for (const [pkg, file] of FONTS) expect(readFileSync(target(file)).equals(readFileSync(source(pkg, file))), file).toBe(true);
  for (const [pkg, file, as] of LICENSES) expect(readFileSync(target(as)).equals(readFileSync(source(pkg, file))), as).toBe(true);
  // Every copied face is declared in tokens.css, and nothing else is referenced.
  expect(readFileSync(web('tokens.css'), 'utf8').match(/url\(fonts\/[^)]+\)/g)?.length).toBe(FONTS.length);
});

test('every banner and pill the data names exists, with its type and pixel size', () => {
  for (const lang of site.languages) {
    for (const colour of site.banners.colours) {
      for (const f of site.banners.formats) {
        const path = named(site.banners.file, { format: f.id, colour: colour.id, lang, ext: f.type });
        expect(existsSync(web(path)), path).toBe(true);
        expect(imageInfo(web(path)), path).toEqual({ type: f.type, w: f.w, h: f.h });
      }
    }
    for (const seal of site.banners.seals) {
      const path = named(seal.file, { lang });
      const scale = seal.perLanguage ? PILL.scale : undefined;
      const info = imageInfo(web(path));
      expect(info.type, path).toBe('png');
      // The pill is drawn at 2x its display size; the round seal is a fixed 800 px file shown at 200.
      if (scale) expect([info.w, info.h], path).toEqual([seal.w * scale, seal.h * scale]);
      else expect(info.w / info.h, path).toBe(seal.w / seal.h);
    }
  }
});

test('every path ever published still exists: a pasted Copy HTML keeps loading it', () => {
  const lock = JSON.parse(readFileSync(LOCK, 'utf8'));
  expect(lock.published.length).toBeGreaterThan(0);
  for (const path of lock.published) expect(existsSync(web(path)), path).toBe(true);
});

test('the banners were drawn from the current data and layouts (npm run banners)', () => {
  const lock = JSON.parse(readFileSync(LOCK, 'utf8'));
  expect(lock.inputs, 'the banners are stale: run npm run banners').toBe(inputsHash(buildJobs()));
});

test('the folder .htaccess holds only lines the IONOS host accepts', () => {
  // Options, php_flag, php_value or <If> make IONOS answer 403 on every page of the folder.
  const lines = readFileSync(web('.htaccess'), 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  for (const line of lines) expect(line, line).toMatch(/^(<\/?IfModule\b|<\/?FilesMatch\b|Header\s|Rewrite(Engine|Cond|Rule)\s)/);
});

test('web/ ships no robots.txt: the one at the domain root belongs to nestpass-tools', () => {
  expect(readdirSync(web())).not.toContain('robots.txt');
});
