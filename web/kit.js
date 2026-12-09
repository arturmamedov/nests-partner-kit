// The partner kit's page. A classic script with no build step, like the nestpass-tools hub. Every fact
// comes from data/ (the same files scripts/banners.mjs draws the banners from), so nothing here names
// a hostel, a count, a partner or a sentence. index.html holds the skeleton and the bilingual
// loading and failure lines.
(() => {
  'use strict';

  const STORE = 'nests-partner-kit.';
  // The four sample texts: [card heading, "use it for" label, template], all i18n keys.
  const SAMPLES = [
    ['slogan', 'uSlogan', 'tSlogan'],
    ['short', 'uShort', 'tShort'],
    ['medium', 'uMedium', 'tMedium'],
    ['long', 'uLong', 'tLong'],
  ];
  // Letters with no accent for NFD to strip, spelled out for a utm_source.
  const LETTERS = { ß: 'ss', æ: 'ae', ø: 'o', œ: 'oe', ł: 'l', đ: 'd' };
  const COPIED_FOR = 1600; // ms the "copied" label stays on a button

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];

  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(attrs)) if (value != null && value !== false) node.setAttribute(name, value === true ? '' : value);
    node.append(...children);
    return node;
  }

  /** Escapes text for HTML: everything copied as HTML, or shown through innerHTML, goes through it. */
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /**
   * Fills {name} placeholders through a function, so a "$&" in a partner's name stays as typed. An
   * unknown placeholder stays visible rather than breaking the page; tests/data.spec.ts lists the
   * ones this file knows, and tests/page.spec.ts checks none is left on screen.
   */
  const fill = (template, vars) => template.replace(/\{(\w+)\}/g, (match, key) => (Object.hasOwn(vars, key) ? String(vars[key]) : match));

  // localStorage can throw (storage turned off, some private modes): the page then just forgets.
  const store = {
    get(key) {
      try {
        return localStorage.getItem(STORE + key);
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(STORE + key, value);
      } catch {
        // not remembered
      }
    },
  };

  /** A stored or requested value if the data still has it, otherwise the default. */
  const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

  const json = (path) => fetch(path).then((res) => (res.ok ? res.json() : Promise.reject(new Error(`${path}: ${res.status}`))));

  /** Deep merge: a key a language lacks comes from the default language. */
  function merge(base, over) {
    const out = { ...base };
    for (const [key, value] of Object.entries(over)) out[key] = value && typeof value === 'object' ? merge(base[key] || {}, value) : value;
    return out;
  }

  let kit; // the data files
  let lang; // the language shown
  let t; // its texts, the default language's under them
  let colour; // the banners' colour id
  let wanted; // the language last asked for, so a slow fetch can't overtake a later click
  const dictionaries = {};
  const timers = new WeakMap();

  /** A language's texts, fetched on first use and kept. */
  function texts(code) {
    if (!dictionaries[code]) {
      const own = json(`data/i18n/${code}.json`);
      const base = kit.site.defaultLanguage;
      dictionaries[code] = code === base ? own : Promise.all([texts(base), own]).then(([under, over]) => merge(under, over));
      dictionaries[code].catch(() => delete dictionaries[code]); // the next click tries again
    }
    return dictionaries[code];
  }

  // ---- Facts derived from the data

  const hostelName = (h) => fill(kit.site.hostelName[h.connector === 'by' ? 'by' : 'default'], { name: h.name });

  /** {total}, {islands} (as scripts/banners.mjs counts them) and one count per site.json islandCounts entry. */
  function counts() {
    const { hostels } = kit;
    const out = { total: hostels.length, islands: new Set(hostels.map((h) => h.island)).size };
    for (const [placeholder, island] of Object.entries(kit.site.islandCounts)) out[placeholder] = hostels.filter((h) => h.island === island).length;
    return out;
  }

  /** What every fixed text may name: the counts and the two contacts. */
  const common = () => ({ ...counts(), waName: kit.site.contact.whatsapp.who, mailName: kit.site.contact.email.who });

  /** Lowercase, no accents, a–z0–9 and hyphens, cut to the limit with no hyphen left at either end. */
  function slug(name) {
    return name
      .toLowerCase()
      .replace(/[ßæøœłđ]/g, (c) => LETTERS[c])
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, kit.site.utm.slugMaxLength)
      .replace(/-+$/, '');
  }

  function source() {
    const { utm } = kit.site;
    const value = $('#business').value;
    if (value === 'custom') {
      const s = slug($('#custom').value);
      return s ? utm.customPrefix + s : utm.fallbackSource;
    }
    return kit.partners.some((p) => p.slug === value) ? value : utm.fallbackSource;
  }

  /** The partner's name for the WhatsApp message, when the page knows one. */
  function partnerName() {
    const value = $('#business').value;
    if (value === 'custom') return $('#custom').value.trim() || null;
    const preset = kit.partners.find((p) => p.slug === value);
    return preset ? preset.name : null;
  }

  /** The chosen destination: a hostel's page in the page language (site.json hostelUrlsPerLanguage) or a general page. */
  function chosen() {
    const { site } = kit;
    const key = $('#dest').value;
    const hostel = kit.hostels.find((h) => h.key === key);
    if (hostel) {
      const url = site.hostelUrlsPerLanguage ? site.languageHomes[lang] + hostel.w_url.replace(/^\//, '') : site.siteOrigin + hostel.w_url;
      return { hostel, url };
    }
    const page = kit.pages.find((p) => p.key === key) || kit.pages.find((p) => p.key === kit.defaultPage);
    return { hostel: null, url: page.url || site.languageHomes[lang] };
  }

  /** A URL with the partner's UTM parameters, in the order GA4 reports read them. */
  function tracked(url) {
    const { utm } = kit.site;
    const out = new URL(url);
    out.searchParams.set('utm_source', source());
    out.searchParams.set('utm_medium', utm.medium);
    out.searchParams.set('utm_campaign', utm.campaign);
    return out.href;
  }

  /**
   * The sample texts, each as plain text (with the link on its own line: the link is the point) and as
   * HTML. {L} is always the brand, linked to the chosen page. {B} is the brand too, linked to the
   * language home when a hostel is chosen, since the hostel gets its own link in {N}.
   */
  function samples() {
    const { hostel, url } = chosen();
    const brand = kit.site.brand;
    const href = tracked(url);
    const home = tracked(kit.site.languageHomes[lang]);
    const a = (to, label) => `<a href="${esc(to)}">${esc(label)}</a>`;
    const near = (html) => {
      if (!hostel) return '';
      const name = hostelName(hostel);
      return html ? fill(esc(t.tNear), { H: a(href, name), C: esc(hostel.only_city) }) : fill(t.tNear, { H: name, C: hostel.only_city });
    };
    const vars = (html) => ({ ...counts(), L: html ? a(href, brand) : brand, B: html ? a(hostel ? home : href, brand) : brand, N: near(html) });
    return SAMPLES.map(([id, , key]) => ({
      id,
      text: `${fill(t[key], vars(false))}\n${href}`,
      html: id === 'slogan' ? a(href, t[key]) : `<p>${fill(esc(t[key]), vars(true))}</p>`,
    }));
  }

  // ---- The banners and seals

  function imageOf(card) {
    const { banners } = kit.site;
    if (card.dataset.image === 'banner') {
      const f = banners.formats.find((x) => x.id === card.dataset.id);
      return { path: fill(banners.file, { format: f.id, colour, lang, ext: f.type }), alt: t.alt, w: f.w, h: f.h };
    }
    const s = banners.seals.find((x) => x.id === card.dataset.id);
    return { path: fill(s.file, { lang }), alt: t[s.alt], w: s.w, h: s.h };
  }

  /** The brief's Copy HTML: the image from the kit's own absolute URL, linked to the partner's link. */
  function imageHtml(card) {
    const { path, alt, w, h } = imageOf(card);
    return `<a href="${esc(tracked(chosen().url))}"><img src="${esc(kit.site.baseUrl + path)}" alt="${esc(alt)}" width="${w}" height="${h}" style="max-width:100%;height:auto"></a>`;
  }

  // ---- Building the page, once

  const download = () => el('a', { class: 'btn btn-primary', download: true, 'data-i18n': 'dl' });
  const copyButton = (kind, id, key) => el('button', { type: 'button', class: 'btn btn-secondary', 'data-copy': kind, 'data-id': id, 'data-i18n': key });

  function imageCard(kind, item, social) {
    const actions = el('div', { class: 'row' }, download());
    if (!social) actions.append(copyButton(kind, item.id, 'copyHtml'));
    return el(
      'article',
      { class: `card ${kind}`, 'data-image': kind, 'data-id': item.id },
      el('div', { class: 'preview' }, el('img', { alt: '', 'data-alt': kind === 'banner' ? 'alt' : item.alt, width: item.w, height: item.h, loading: 'lazy', decoding: 'async' })),
      el('div', { class: 'meta' }, el('h3', { 'data-i18n': item.label }), el('span', { class: 'size' }, `${item.w} × ${item.h}`)),
      ...(social ? [el('p', { class: 'note', 'data-i18n': 'social' })] : []),
      actions,
    );
  }

  function tile(item, preview) {
    return el(
      'article',
      { class: 'tile' },
      el('div', { class: preview }, el('img', { src: item.file, alt: '', 'data-alt': item.label, loading: 'lazy', decoding: 'async' })),
      el('div', { class: 'tile-info' }, el('h3', { 'data-i18n': item.label }), el('a', { class: 'btn btn-primary', href: item.file, download: true, 'data-i18n': 'dl' })),
    );
  }

  function build() {
    const { site } = kit;
    $('#langs').append(
      ...site.languages.map((code) => el('button', { type: 'button', class: 'lang', 'data-lang': code, lang: code, 'aria-label': site.languageNames[code], 'aria-pressed': 'false' }, code.toUpperCase())),
    );
    $('#colours').append(
      ...site.banners.colours.map((c) =>
        el('button', { type: 'button', class: 'chip', 'data-colour': c.id, 'aria-pressed': 'false' }, el('span', { class: `sw sw-${c.id}`, 'aria-hidden': 'true' }), el('span', { 'data-i18n': c.label })),
      ),
    );
    $('#banner-grid').append(...site.banners.formats.map((f) => imageCard('banner', f, f.social)));
    $('#seal-grid').append(...site.banners.seals.map((s) => imageCard('seal', s, false)));
    $('#text-grid').append(
      ...SAMPLES.map(([id, use]) =>
        el(
          'article',
          { class: 'card text-card', 'data-text': id },
          el('div', { class: 'meta' }, el('h3', { 'data-i18n': id }), el('span', { class: 'use', 'data-i18n': use })),
          el('div', { class: 'text-body' }),
          el('div', { class: 'row' }, copyButton('text', id, 'copyText'), copyButton('html', id, 'copyHtml')),
        ),
      ),
    );
    $('#photos').append(...site.photos.map((p) => tile(p, 'tile-preview photo')));
    $('#logos').append(...site.logos.map((l) => tile(l, `tile-preview logo ${l.bg}`)));
    $('#wa-number').textContent = site.contact.whatsapp.display;
    $('#mail').textContent = site.contact.email.address;
  }

  const option = (value, label) => el('option', { value }, label);

  /** The two selects, in the page language; whatever was chosen stays chosen. */
  function fillSelects() {
    const dest = $('#dest');
    const business = $('#business');
    const [destValue, businessValue] = [dest.value, business.value];
    const islands = Object.keys(kit.islands)
      .map((island) => [island, kit.hostels.filter((h) => h.island === island)])
      .filter(([, list]) => list.length)
      .map(([island, list]) => el('optgroup', { label: t.islands[island] }, ...list.map((h) => option(h.key, `${hostelName(h)} · ${h.city}`))));
    dest.replaceChildren(el('optgroup', { label: t.gGen }, ...kit.pages.map((p) => option(p.key, t[p.label]))), ...islands);
    business.replaceChildren(option('general', t.pGeneral), ...kit.partners.map((p) => option(p.slug, p.name)), option('custom', t.pCustom));
    if (destValue) dest.value = destValue;
    if (businessValue) business.value = businessValue;
  }

  // ---- Drawing: three scopes, so a keystroke never redraws an image or moves focus

  function renderLink() {
    $('#link').textContent = tracked(chosen().url);
    $('#custom-field').hidden = $('#business').value !== 'custom';
    const { whatsapp } = kit.site.contact;
    const name = partnerName();
    const message = name ? fill(t.waMsgP, { waName: whatsapp.who, P: name }) : fill(t.waMsg, { waName: whatsapp.who });
    $('#wa').href = `https://wa.me/${whatsapp.number}?text=${encodeURIComponent(message)}`;
    for (const sample of samples()) $(`[data-text="${sample.id}"] .text-body`).innerHTML = sample.html;
  }

  function renderImages() {
    for (const button of $$('[data-colour]')) button.setAttribute('aria-pressed', String(button.dataset.colour === colour));
    for (const card of $$('[data-image]')) {
      const { path } = imageOf(card);
      const img = card.querySelector('img');
      if (img.getAttribute('src') !== path) img.setAttribute('src', path);
      card.querySelector('a[download]').setAttribute('href', path);
    }
  }

  function renderLanguage() {
    document.documentElement.lang = lang;
    document.title = t.title;
    const vars = common();
    for (const node of $$('[data-i18n]')) node.textContent = fill(t[node.dataset.i18n], vars);
    for (const node of $$('[data-i18n-label]')) node.setAttribute('aria-label', t[node.dataset.i18nLabel]);
    for (const node of $$('[data-alt]')) node.alt = t[node.dataset.alt];
    for (const button of $$('[data-lang]')) button.setAttribute('aria-pressed', String(button.dataset.lang === lang));
    fillSelects();
    renderImages();
    renderLink();
  }

  async function switchLanguage(code) {
    if (!kit.site.languages.includes(code) || code === lang) return;
    wanted = code;
    let next;
    try {
      next = await texts(code);
    } catch {
      return; // the page stays in the language it shows
    }
    if (wanted !== code) return;
    [lang, t] = [code, next];
    store.set('lang', lang);
    if (location.hash.slice(1) !== lang) history.replaceState(null, '', `#${lang}`);
    renderLanguage();
  }

  // ---- Copy

  /** The clipboard, then the older textarea route. False when the browser allows neither. */
  async function write(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // no clipboard API (not https) or no permission: try the textarea
    }
    const area = el('textarea', { class: 'offscreen', readonly: true });
    area.value = text;
    document.body.append(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }

  function copied(button) {
    button.textContent = t.copied;
    button.classList.add('is-copied');
    $('#live').textContent = t.copied;
    clearTimeout(timers.get(button));
    timers.set(
      button,
      setTimeout(() => {
        // Its label in the language shown by now, which may not be the one at the click.
        button.textContent = t[button.dataset.i18n];
        button.classList.remove('is-copied');
        $('#live').textContent = '';
      }, COPIED_FOR),
    );
  }

  /** Neither route worked: the snippet waits, selected, in a read-only box under the button. */
  function manual(text, button) {
    let box = $('.copy-manual');
    if (!box) box = el('div', { class: 'copy-manual' }, el('p', { 'data-i18n': 'copyFail' }), el('textarea', { readonly: true, rows: 4 }));
    box.querySelector('p').textContent = t.copyFail;
    const area = box.querySelector('textarea');
    area.value = text;
    button.parentElement.after(box);
    area.focus();
    area.select();
  }

  function snippet(button) {
    const { copy: kind, id } = button.dataset;
    if (kind === 'link') return tracked(chosen().url);
    if (kind === 'mail') return kit.site.contact.email.address;
    if (kind === 'text' || kind === 'html') return samples().find((s) => s.id === id)[kind];
    return imageHtml(button.closest('[data-image]'));
  }

  async function copy(button) {
    const text = snippet(button);
    if (await write(text)) {
      button.focus(); // the textarea route moves focus away
      copied(button);
    } else manual(text, button);
  }

  // ---- Start

  function listen() {
    document.addEventListener('click', (event) => {
      const target = event.target.closest('[data-lang], [data-colour], [data-copy]');
      if (!target) return;
      if (target.dataset.lang) switchLanguage(target.dataset.lang);
      else if (target.dataset.colour) {
        colour = target.dataset.colour;
        store.set('colour', colour);
        renderImages();
      } else copy(target);
    });
    $('#dest').addEventListener('change', () => {
      store.set('dest', $('#dest').value);
      renderLink();
    });
    $('#business').addEventListener('change', () => {
      store.set('business', $('#business').value);
      renderLink();
      if ($('#business').value === 'custom') $('#custom').focus();
    });
    $('#custom').addEventListener('input', () => {
      store.set('custom', $('#custom').value);
      renderLink();
    });
    window.addEventListener('hashchange', () => switchLanguage(location.hash.slice(1)));
  }

  async function boot() {
    const [site, pages, partners, hostels] = await Promise.all(['site', 'pages', 'partners', 'hostels'].map((name) => json(`data/${name}.json`)));
    kit = { site, pages: pages.pages, defaultPage: pages.default, partners: partners.partners, hostels: hostels.hostels, islands: hostels.islands };
    // The address bar first (a shared #de link), then the last visit, then the default.
    const hash = location.hash.slice(1);
    lang = pick(site.languages.includes(hash) ? hash : store.get('lang'), site.languages, site.defaultLanguage);
    t = await texts(lang);
    store.set('lang', lang);
    colour = pick(store.get('colour'), site.banners.colours.map((c) => c.id), site.banners.defaultColour);
    build();
    fillSelects();
    $('#dest').value = pick(store.get('dest'), [...kit.pages.map((p) => p.key), ...kit.hostels.map((h) => h.key)], kit.defaultPage);
    $('#business').value = pick(store.get('business'), ['general', ...kit.partners.map((p) => p.slug), 'custom'], 'general');
    $('#custom').value = store.get('custom') || '';
    renderLanguage();
    listen();
    $('#boot').remove();
    $('#kit').hidden = false;
    document.documentElement.dataset.kit = 'ready';
  }

  boot().catch(() => {
    $('.boot-wait').hidden = true;
    $('.boot-slow').hidden = true;
    $('.boot-fail').hidden = false;
  });
})();
