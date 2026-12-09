import type { Page } from '@playwright/test';
import { KIT, data, expect, fill, i18n, open, test } from './fixtures';

const site = data('site.json');
const { hostels } = data('hostels.json');
const [es, en, de, fr] = ['es', 'en', 'de', 'fr'].map(i18n);
const waName = site.contact.whatsapp.who;

/** The tracking contract GA4 reads, written out here rather than read from site.json. */
const tracked = (url: string, source = 'parexp-general') => `${url}?utm_source=${source}&utm_medium=referral&utm_campaign=partner-kit`;
const EXPERIENCIAS = tracked('https://nestshostels.com/experiencias/');
const DUQUE_ES = tracked('https://nestshostels.com/hostel/duque-nest-hostel/');
/** An href as it appears inside copied HTML. */
const attr = (url: string) => url.replace(/&/g, '&amp;');

const link = (page: Page) => page.locator('#link');
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const card = (page: Page, id: string) => page.locator(`.text-card[data-text="${id}"]`);
const body = (page: Page, id: string) => card(page, id).locator('.text-body');
const tab = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
// Windows' clipboard hands line ends back as \r\n, whatever was written.
const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText()).then((s) => s.replace(/\r\n/g, '\n'));
const waText = async (page: Page) => new URL((await page.locator('#wa').getAttribute('href'))!).searchParams.get('text');

test('the default link is Experiencias with the parexp-general source', async ({ page }) => {
  await open(page);
  await expect(field(page, es.fDest)).toHaveValue('experiencias');
  await expect(field(page, es.fPartner)).toHaveValue('general');
  await expect(field(page, es.fCustom)).toBeHidden();
  await expect(link(page)).toHaveText(EXPERIENCIAS);
});

test('a preset partner gives its own slug, and the WhatsApp message names it', async ({ page }) => {
  await open(page);
  await expect(page.locator('#wa')).toHaveAttribute('href', new RegExp(`^https://wa\\.me/${site.contact.whatsapp.number}\\?text=`));
  await expect.poll(() => waText(page)).toBe(fill(es.waMsg, { waName }));
  await field(page, es.fPartner).selectOption({ label: 'Martianez Adventures' });
  await expect(link(page)).toHaveText(tracked('https://nestshostels.com/experiencias/', 'martianez'));
  await expect.poll(() => waText(page)).toBe(fill(es.waMsgP, { waName, P: 'Martianez Adventures' }));
});

// [typed name, expected utm_source]
const NAMES: [string, string][] = [
  ['Bar Ñandú Surf', 'parexp-bar-nandu-surf'],
  ['', 'parexp-general'],
  ['  ¡¡ ?? ', 'parexp-general'],
  ['Café Straße Bølge', 'parexp-cafe-strasse-bolge'],
  ['Ærø Łódź Œuvre Đakovo', 'parexp-aero-lodz-oeuvre-dakovo'],
  ['  --Surf & Yoga 2.0!! ', 'parexp-surf-yoga-2-0'],
  // 46 characters: the cut at 40 ends on a hyphen, which goes too.
  ['Escuela de Surf y Buceo del Sur de Teno Activo', 'parexp-escuela-de-surf-y-buceo-del-sur-de-teno'],
];

test('a custom name becomes parexp-{slug}: lowercase, no accents, at most 40 characters', async ({ page }) => {
  await open(page);
  await field(page, es.fPartner).selectOption('custom');
  const input = field(page, es.fCustom);
  await expect(input).toBeVisible();
  for (const [name, source] of NAMES) {
    await input.fill(name);
    await expect(link(page), JSON.stringify(name)).toHaveText(tracked('https://nestshostels.com/experiencias/', source));
  }
});

test('the WhatsApp message carries a custom name as typed, $& included', async ({ page }) => {
  await open(page);
  await field(page, es.fPartner).selectOption('custom');
  await field(page, es.fCustom).fill('Surf $& Co $1');
  await expect.poll(() => waText(page)).toBe(fill(es.waMsgP, { waName, P: 'Surf $& Co $1' }));
  await field(page, es.fCustom).fill('   ');
  await expect.poll(() => waText(page)).toBe(fill(es.waMsg, { waName }));
});

test('a hostel destination links its page in the page language, and the texts name it', async ({ page }) => {
  await open(page);
  const dest = field(page, es.fDest);
  await expect(dest.locator('optgroup', { has: page.locator('option[value="duque"]') })).toHaveAttribute('label', es.islands.tenerife);
  await expect(dest.locator('option[value="duque"]')).toHaveText('Duque Nest Hostel · Costa Adeje (Playa Duque)');
  await expect(dest.locator('option[value="pura-vida"]')).toHaveText('Pura Vida by Nest · Las Palmas (Guanarteme)');
  await dest.selectOption('duque');
  await expect(link(page)).toHaveText(DUQUE_ES);
  // {L} is always the brand (Q4), linked to the hostel.
  await expect(body(page, 'short').getByRole('link')).toHaveText('Nests Hostels');
  await expect(body(page, 'short').getByRole('link')).toHaveAttribute('href', DUQUE_ES);
  // {B} links the home, since the hostel gets its own link in {N}, with its only_city.
  await expect(body(page, 'long').getByRole('link', { name: 'Nests Hostels' })).toHaveAttribute('href', tracked('https://nestshostels.com/'));
  await expect(body(page, 'long').getByRole('link', { name: 'Duque Nest Hostel' })).toHaveAttribute('href', DUQUE_ES);
  await expect(body(page, 'long')).toContainText('El más cercano a nosotros es Duque Nest Hostel, en Costa Adeje.');
  // In English, the English page of the same hostel (Q1).
  await tab(page, 'English').click();
  await expect(field(page, en.fDest)).toHaveValue('duque');
  await expect(link(page)).toHaveText(tracked('https://nestshostels.com/en/hostel/duque-nest-hostel/'));
  await expect(body(page, 'long')).toContainText('The closest one to us is Duque Nest Hostel, in Costa Adeje.');
});

test('the language tabs switch the texts, the home prefix, html lang and the hash', async ({ page }) => {
  await open(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  const english = tab(page, 'English');
  await expect(english).toHaveText('EN');
  await expect(english).toHaveAttribute('lang', 'en');
  await expect(english).toHaveAttribute('aria-pressed', 'false');
  await english.click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page).toHaveURL(`${KIT}#en`);
  await expect(page).toHaveTitle(en.title);
  await expect(page.locator('h1')).toHaveText(en.title);
  await expect(page.locator('header')).toContainText(en.leadA);
  await expect(english).toHaveAttribute('aria-pressed', 'true');
  await expect(tab(page, 'Español')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('group', { name: en.lLabel })).toBeVisible();
  await expect(body(page, 'slogan')).toHaveText(en.tSlogan);
  await field(page, en.fDest).selectOption('home');
  await expect(link(page)).toHaveText(tracked('https://nestshostels.com/en/'));
  await tab(page, 'Español').click();
  await expect(link(page)).toHaveText(tracked('https://nestshostels.com/'));
  // A hash typed into the address bar switches too.
  await page.evaluate(() => (location.hash = 'fr'));
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.locator('h1')).toHaveText(fr.title);
});

test('switching language keeps focus on the tab, and typing a name redraws no image', async ({ page }) => {
  await open(page);
  const deutsch = tab(page, 'Deutsch');
  await deutsch.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(deutsch).toBeFocused();
  // The island groups follow the language (DE "Teneriffa").
  await expect(field(page, de.fDest).locator('optgroup').nth(1)).toHaveAttribute('label', de.islands.tenerife);
  await page.evaluate(() => document.querySelectorAll('#banners img').forEach((img) => img.setAttribute('data-probe', '')));
  await field(page, de.fPartner).selectOption('custom');
  const input = field(page, de.fCustom);
  await input.pressSequentially('Bar Ñandú');
  await expect(input).toBeFocused();
  await expect(link(page)).toContainText('utm_source=parexp-bar-nandu&');
  expect(await page.locator('#banners img').count()).toBeGreaterThan(0);
  await expect(page.locator('#banners img:not([data-probe])')).toHaveCount(0);
});

test('the colour tabs change every banner file; the pill follows the language only', async ({ page }) => {
  await open(page);
  const files = (colour: string, lang: string) => site.banners.formats.map((f: any) => fill(site.banners.file, { format: f.id, colour, lang, ext: f.type }));
  const srcs = () => page.locator('#banners .banner img').evaluateAll((imgs) => imgs.map((i) => i.getAttribute('src')));
  const hrefs = () => page.locator('#banners .banner a[download]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  await expect.poll(srcs).toEqual(files(site.banners.defaultColour, 'es'));
  const cream = tab(page, es.cCream);
  await cream.click();
  await expect(cream).toHaveAttribute('aria-pressed', 'true');
  await expect(tab(page, es.cNight)).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(srcs).toEqual(files('cream', 'es'));
  await expect.poll(hrefs).toEqual(files('cream', 'es'));
  const pill = page.locator('.seal[data-id="horizontal"] img');
  await expect(pill).toHaveAttribute('src', 'banners/nests-hostels-sello-horizontal-es.png');
  await tab(page, 'Français').click();
  await expect.poll(srcs).toEqual(files('cream', 'fr'));
  await expect(pill).toHaveAttribute('src', 'banners/nests-hostels-sello-horizontal-fr.png');
  // Every colour tab shows its colour: a new colour id needs its swatch class in kit.css.
  for (const c of site.banners.colours) {
    const bg = await page.locator(`[data-colour="${c.id}"] .sw`).evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(bg, c.id).not.toBe('rgba(0, 0, 0, 0)');
  }
});

test('each banner card has a lazy preview at its size, a download, and Copy HTML unless it is for social media', async ({ page }) => {
  await open(page);
  for (const f of site.banners.formats) {
    const c = page.locator(`.banner[data-id="${f.id}"]`);
    await expect(c.getByRole('heading')).toHaveText(es[f.label]);
    await expect(c).toContainText(`${f.w} × ${f.h}`);
    const img = c.locator('img');
    for (const [name, value] of [['loading', 'lazy'], ['width', String(f.w)], ['height', String(f.h)], ['alt', es.alt]]) await expect(img).toHaveAttribute(name, value);
    await expect(c.getByRole('link', { name: es.dl })).toHaveAttribute('download', '');
    await expect(c.getByRole('button', { name: es.copyHtml })).toHaveCount(f.social ? 0 : 1);
    if (f.social) await expect(c).toContainText(es.social);
    else await expect(c).not.toContainText(es.social);
  }
  for (const s of site.banners.seals) {
    const c = page.locator(`.seal[data-id="${s.id}"]`);
    await expect(c.getByRole('heading')).toHaveText(es[s.label]);
    const img = c.locator('img');
    for (const [name, value] of [['width', String(s.w)], ['height', String(s.h)], ['alt', es[s.alt]]]) await expect(img).toHaveAttribute(name, value);
    await expect(c.getByRole('link', { name: es.dl })).toHaveAttribute('download', '');
    await expect(c.getByRole('button', { name: es.copyHtml })).toHaveCount(1);
  }
  // Photos and logos: one download each, in the data's order, under their own label.
  for (const [box, list] of [['#photos', site.photos], ['#logos', site.logos]] as const) {
    const tiles = page.locator(`${box} .tile`);
    await expect(tiles).toHaveCount(list.length);
    for (const [i, item] of list.entries()) {
      await expect(tiles.nth(i).getByRole('heading')).toHaveText(es[item.label]);
      await expect(tiles.nth(i).getByRole('link', { name: es.dl })).toHaveAttribute('href', item.file);
      await expect(tiles.nth(i).getByRole('link', { name: es.dl })).toHaveAttribute('download', '');
    }
  }
});

test('Copy HTML gives a linked image from the kit\'s absolute URL, then the button gets its label back', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page);
  const button = page.locator('.banner[data-id="300x250"] [data-copy]');
  await button.click();
  await expect.poll(() => clipboard(page)).toBe(
    `<a href="${attr(EXPERIENCIAS)}"><img src="https://nestpass.ai/partners/banners/nests-hostels-300x250-night-es.jpg" alt="${es.alt}" width="300" height="250" style="max-width:100%;height:auto"></a>`,
  );
  await expect(button).toHaveText(es.copied);
  await expect(page.locator('#live')).toHaveText(es.copied);
  // The label comes back in the language shown by then, not the one at the click.
  await tab(page, 'English').click();
  await expect(button).toHaveText(en.copyHtml);

  await tab(page, 'Español').click();
  await page.locator('.seal[data-id="horizontal"] [data-copy]').click();
  await expect.poll(() => clipboard(page)).toBe(
    `<a href="${attr(EXPERIENCIAS)}"><img src="https://nestpass.ai/partners/banners/nests-hostels-sello-horizontal-es.png" alt="${es.sealAlt}" width="310" height="90" style="max-width:100%;height:auto"></a>`,
  );
  await page.locator('.seal[data-id="nest"] [data-copy]').click();
  await expect.poll(() => clipboard(page)).toBe(
    `<a href="${attr(EXPERIENCIAS)}"><img src="https://nestpass.ai/partners/seal/nests-hostels-sello-nest.png" alt="${es.sealAltR}" width="200" height="200" style="max-width:100%;height:auto"></a>`,
  );
});

test('Copy text gives the sample with the link on its own line; Copy HTML gives it linked', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page);
  await card(page, 'slogan').getByRole('button', { name: es.copyText }).click();
  await expect.poll(() => clipboard(page)).toBe(`${es.tSlogan}\n${EXPERIENCIAS}`);
  await card(page, 'slogan').getByRole('button', { name: es.copyHtml }).click();
  await expect.poll(() => clipboard(page)).toBe(`<a href="${attr(EXPERIENCIAS)}">${es.tSlogan}</a>`);
  await card(page, 'short').getByRole('button', { name: es.copyText }).click();
  await expect.poll(() => clipboard(page)).toBe(`${fill(es.tShort, { L: 'Nests Hostels' })}\n${EXPERIENCIAS}`);
  await card(page, 'short').getByRole('button', { name: es.copyHtml }).click();
  await expect.poll(() => clipboard(page)).toBe(`<p>${fill(es.tShort, { L: `<a href="${attr(EXPERIENCIAS)}">Nests Hostels</a>` })}</p>`);
  await page.locator('[data-copy="link"]').click();
  await expect.poll(() => clipboard(page)).toBe(EXPERIENCIAS);

  // French, with a hostel: the HTML reads as the same words as the text (apostrophes escaped, not lost),
  // with the two links in place.
  const duqueFr = tracked('https://nestshostels.com/fr/hostel/duque-nest-hostel/');
  await tab(page, 'Français').click();
  await field(page, fr.fDest).selectOption('duque');
  await card(page, 'long').getByRole('button', { name: fr.copyText }).click();
  await expect.poll(() => clipboard(page)).toMatch(new RegExp(`\\n${duqueFr.replace(/[.?]/g, '\\$&')}$`));
  const text = await clipboard(page);
  await card(page, 'long').getByRole('button', { name: fr.copyHtml }).click();
  await expect.poll(() => clipboard(page)).toMatch(/^<p>/);
  const parsed = await page.evaluate((h) => {
    const doc = new DOMParser().parseFromString(h, 'text/html');
    return { words: doc.body.textContent, links: [...doc.querySelectorAll('a')].map((a) => [a.textContent, a.getAttribute('href')]) };
  }, await clipboard(page));
  expect(parsed.words).toContain("c'est");
  expect(text).toBe(`${parsed.words}\n${duqueFr}`);
  expect(parsed.links).toEqual([['Nests Hostels', tracked('https://nestshostels.com/fr/')], ['Duque Nest Hostel', duqueFr]]);
});

test('the contact block shows the names, number and address from site.json', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page);
  const contact = page.locator('#contact');
  for (const text of [fill(es.waWho, { waName }), site.contact.whatsapp.display, fill(es.mailWho, { mailName: site.contact.email.who }), site.contact.email.address]) {
    await expect(contact).toContainText(text);
  }
  const wa = page.locator('#wa');
  await expect(wa).toHaveText(es.waBtn);
  await expect(wa).toHaveAttribute('target', '_blank');
  await expect(wa).toHaveAttribute('rel', 'noopener');
  await contact.getByRole('button', { name: es.copyMail }).click();
  await expect.poll(() => clipboard(page)).toBe(site.contact.email.address);
});

test('when the browser refuses to copy, the snippet waits selected in a box, with a message', async ({ page, errors }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, get: () => ({ writeText: () => Promise.reject(new DOMException('denied', 'NotAllowedError')) }) });
    document.execCommand = () => false;
  });
  await open(page);
  await page.locator('[data-copy="link"]').click();
  const box = page.locator('.copy-manual');
  await expect(box).toBeVisible();
  await expect(box).toContainText(es.copyFail);
  const area = box.locator('textarea');
  await expect(area).toHaveValue(EXPERIENCIAS);
  await expect(area).toHaveAttribute('readonly', '');
  await expect(area).toBeFocused();
  expect(await area.evaluate((t: HTMLTextAreaElement) => [t.selectionStart, t.selectionEnd])).toEqual([0, EXPERIENCIAS.length]);
  // A second refusal reuses the box.
  await card(page, 'slogan').getByRole('button', { name: es.copyText }).click();
  await expect(page.locator('.copy-manual')).toHaveCount(1);
  await expect(page.locator('.copy-manual textarea')).toHaveValue(`${es.tSlogan}\n${EXPERIENCIAS}`);
  expect(errors).toEqual([]);
});

test('the counts in the texts come from hostels.json, and no placeholder is left in any language', async ({ page }) => {
  await open(page);
  const on = (island: string) => hostels.filter((h: any) => h.island === island).length;
  const counts = { total: hostels.length, tf: on(site.islandCounts.tf), gc: on(site.islandCounts.gc) };
  await expect(body(page, 'long')).toHaveText(fill(es.tLong, { ...counts, B: 'Nests Hostels', N: '' }));
  await expect(body(page, 'medium')).toHaveText(fill(es.tMedium, { ...counts, L: 'Nests Hostels' }));
  for (const lang of site.languages) {
    await page.locator(`[data-lang="${lang}"]`).click();
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    for (const dest of ['experiencias', 'pura-vida']) {
      await page.locator('#dest').selectOption(dest);
      const shown = `${await page.title()} ${await page.locator('body').innerText()} ${await waText(page)}`;
      expect(shown.match(/\{\w+\}/g), `${lang} / ${dest}`).toBeNull();
    }
  }
});

for (const file of ['site.json', 'hostels.json', 'i18n/es.json']) {
  test(`without data/${file} the page says it could not load, instead of staying empty`, async ({ page, context }) => {
    await context.route(`${KIT}data/${file}`, (route) => route.fulfill({ status: 404, body: 'not found' }));
    await page.goto(KIT);
    await expect(page.locator('#boot .boot-fail')).toBeVisible();
    await expect(page.locator('#boot .boot-wait')).toBeHidden();
    await expect(page.locator('main')).toBeHidden();
  });
}

test('if kit.js never runs, the loading line stays and asks for a reload after a moment', async ({ page, context }) => {
  await context.route(`${KIT}kit.js`, (route) => route.abort());
  await page.goto(KIT);
  await expect(page.locator('#boot .boot-wait')).toBeVisible();
  await expect(page.locator('#boot .boot-slow')).toBeHidden();
  await expect(page.locator('#boot .boot-slow')).toBeVisible({ timeout: 5000 });
});

test.describe('with JavaScript off', () => {
  test.use({ javaScriptEnabled: false });
  test('only the noscript message shows', async ({ page }) => {
    await page.goto(KIT);
    // Playwright's text matching skips <noscript>, so the paragraph inside it is checked directly.
    await expect(page.locator('.noscript')).toBeVisible();
    await expect(page.locator('.noscript')).toHaveText(/JavaScript/);
    await expect(page.locator('#boot')).toBeHidden();
  });
});

test('the page remembers language, colour, destination and business', async ({ page }) => {
  await open(page);
  await tab(page, 'Deutsch').click();
  await tab(page, de.cCream).click();
  await field(page, de.fDest).selectOption('duque');
  await field(page, de.fPartner).selectOption('custom');
  await field(page, de.fCustom).fill('Bar Ñandú Surf');
  await open(page); // no hash: the language comes from storage
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(tab(page, de.cCream)).toHaveAttribute('aria-pressed', 'true');
  await expect(field(page, de.fDest)).toHaveValue('duque');
  await expect(field(page, de.fPartner)).toHaveValue('custom');
  await expect(field(page, de.fCustom)).toHaveValue('Bar Ñandú Surf');
  await expect(link(page)).toHaveText(tracked('https://nestshostels.com/de/hostel/duque-nest-hostel/', 'parexp-bar-nandu-surf'));
});

test('a stored value the data no longer has falls back to its default', async ({ page }) => {
  await page.addInitScript(() => {
    for (const [key, value] of Object.entries({ lang: 'xx', colour: 'blanco', dest: 'gone', business: 'gone' })) localStorage.setItem(`nests-partner-kit.${key}`, value);
  });
  await open(page);
  await expect(page.locator('html')).toHaveAttribute('lang', site.defaultLanguage);
  await expect(page.locator(`[data-colour="${site.banners.defaultColour}"]`)).toHaveAttribute('aria-pressed', 'true');
  await expect(field(page, es.fDest)).toHaveValue('experiencias');
  await expect(field(page, es.fPartner)).toHaveValue('general');
  await expect(link(page)).toHaveText(EXPERIENCIAS);
});

test('a #lang in the address wins over the stored language, and is remembered', async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('nests-partner-kit.lang', 'de');
      sessionStorage.setItem('seeded', '1');
    }
  });
  await open(page, 'fr');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  expect(await page.evaluate(() => localStorage.getItem('nests-partner-kit.lang'))).toBe('fr');
});

test('the page asks search engines to stay away and allows only its own folder', async ({ page }) => {
  await open(page);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  for (const rule of ["default-src 'none'", "script-src 'self'", "style-src 'self'", "object-src 'none'", "base-uri 'none'"]) expect(csp).toContain(rule);
});

test('at 375 px the worst case scrolls no sideways', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await open(page, 'de');
  await field(page, de.fDest).selectOption('la-isleta');
  await field(page, de.fPartner).selectOption('custom');
  await field(page, de.fCustom).fill('Escuela de Surf y Buceo del Sur de Tenerife'.slice(0, 40));
  const report = await page.evaluate(() => {
    const W = document.documentElement.clientWidth;
    // Inside a box that clips or scrolls and itself fits, an element may be wider. html and body don't count.
    const contained = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        if (getComputedStyle(p).overflowX !== 'visible') {
          const r = p.getBoundingClientRect();
          return r.left >= -1 && r.right <= W + 1;
        }
      }
      return false;
    };
    const wide = [...document.body.querySelectorAll('*')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && (r.right > W + 1 || r.left < -1) && !contained(el);
      })
      .map((el) => `${el.tagName.toLowerCase()}.${el.className}`);
    return { scroll: document.documentElement.scrollWidth, wide };
  });
  expect(report.scroll).toBeLessThanOrEqual(375);
  expect(report.wide).toEqual([]);
});

for (const width of [1280, 375]) {
  test(`at ${width} px every control is at least 44 px square`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    await field(page, es.fPartner).selectOption('custom');
    // Links inside the sample texts are words in a sentence, not controls.
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('button, select, input, textarea, a')]
        .filter((el) => el.getClientRects().length && !el.closest('.text-body'))
        .map((el) => ({ el: el.outerHTML.slice(0, 90), r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.width < 43.5 || r.height < 43.5)
        .map(({ el, r }) => `${el} ${Math.round(r.width)}x${Math.round(r.height)}`),
    );
    expect(small).toEqual([]);
  });
}

test('a tour of every language and colour, a hostel and a custom name: no errors, nothing from outside, its own fonts', async ({ page, errors, outside }) => {
  await open(page);
  await page.locator('#dest').selectOption('pura-vida');
  await page.locator('#business').selectOption('custom');
  await page.locator('#custom').fill('<b>Bar</b> "Ñandú" & Surf');
  for (const lang of site.languages) {
    await page.locator(`[data-lang="${lang}"]`).click();
    for (const colour of site.banners.colours) await page.locator(`[data-colour="${colour.id}"]`).click();
  }
  await page.locator('#contact').scrollIntoViewIfNeeded();
  await page.evaluate(() => document.fonts.ready);
  const faces = ['400 40px "Archivo Black"', '500 15px Montserrat', '600 15px Montserrat', '700 15px Montserrat'];
  expect(await page.evaluate((list) => list.map((f) => document.fonts.check(f)), faces)).toEqual(faces.map(() => true));
  await expect(page.locator('h1')).toHaveCSS('font-family', /Archivo Black/);
  expect(errors).toEqual([]);
  expect(outside).toEqual([]);
});
