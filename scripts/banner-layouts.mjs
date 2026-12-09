// How each banner looks: one palette per colour id and one layout per format id in site.json.
// These are design numbers, not content: every word comes from the i18n files and every count from
// hostels.json (scripts/banners.mjs fills them in). Ported from the handoff's render_banners.py,
// with these changes:
// - the tools' palette (web/tokens.css);
// - Archivo Black headlines;
// - a focal point per format, so no face is cut;
// - on the 300x250, the logo in the text panel, not on the light kitchen wall.
//
// The renderer measures every banner it draws:
// - data-box: an element that must stay inside its frame (closest [data-frame]) and the banner,
//   and overlap no other box.
// - data-yield: a box whose growth pushes the others (headline, sub-line); it takes the blame for a
//   height problem.
// - data-fit="base floor": shrinks in 0.5 px steps, never below the floor; data-order says who goes
//   first.
// - data-max-lines: the most lines the box may take.
// A banner that still breaks a rule at the floors is not written.

/** The brief's colour rules (§3). The page's colour tabs use the same ids (site.json banners.colours). */
export const PALETTES = {
  night: { panel: 'var(--night)', ink: 'var(--white)', sub: 'var(--teal-bright)', ctaBg: 'var(--teal-bright)', ctaInk: 'var(--night)', border: false, logo: 'logos/nests-hostels-logo-blanco.png' },
  teal: { panel: 'var(--teal-bright)', ink: 'var(--night)', sub: 'var(--night)', ctaBg: 'var(--night)', ctaInk: 'var(--white)', border: false, logo: 'logos/nests-hostels-logo-blanco.png' },
  // The dark wordmark (Artur's designer set, 2026-12-09): 5.3:1 on cream, where the turquoise one is 1.72:1.
  // The 1 px border keeps a cream banner from melting into a white page.
  cream: { panel: 'var(--cream)', ink: 'var(--ink)', sub: 'var(--teal)', ctaBg: 'var(--night)', ctaInk: 'var(--white)', border: true, logo: 'logos/nests-hostels-logo-oscuro.png' },
  // The original design's White: its turquoise wordmark, faint on white by choice (Artur, 2026-12-09),
  // and its yellow button. Bordered like cream.
  white: { panel: 'var(--white)', ink: 'var(--night)', sub: 'var(--teal)', ctaBg: 'var(--yellow)', ctaInk: 'var(--night)', border: true, logo: 'logos/nests-hostels-logo-turquesa.png' },
};

/** The horizontal "Partner oficial" pill: night only, one per language, drawn at 2x. */
export const PILL = { palette: 'night', wing: 'logos/nests-hostels-ala-blanco.png', scale: 2 };

/** The source photo, served from assets/banner-source/ (never uploaded) under this path of baseUrl. */
export const SOURCE_PATH = '__source/';
export const PHOTO = `${SOURCE_PATH}photo.jpg`;

const BASE = `
*{box-sizing:border-box;margin:0}
html,body{width:var(--w);height:var(--h);overflow:hidden}
body{position:relative;background:var(--panel);color:var(--ink-c);font-family:'Montserrat',sans-serif;font-weight:600;-webkit-font-smoothing:antialiased}
.ph{position:absolute;overflow:hidden}
.ph img{display:block;width:100%;height:100%;object-fit:cover;object-position:var(--focal) 40%}
h1{font-family:'Archivo Black',sans-serif;font-weight:400;font-synthesis:none;line-height:1.08;letter-spacing:.005em;text-wrap:balance}
.s{color:var(--sub-c);font-weight:600;line-height:1.2;text-wrap:balance}
.n{font-weight:600;line-height:1.2;opacity:.85}
.cta{display:inline-block;flex:none;padding:.5em 1.15em;border-radius:999px;background:var(--cta-bg);color:var(--cta-ink);font-weight:700;line-height:1.2;white-space:nowrap}
.logo{display:block;flex:none;height:auto}
.edge{position:absolute;inset:0;box-shadow:inset 0 0 0 1px var(--line);pointer-events:none}
`;

/** Escapes text for HTML. Every string that reaches a banner goes through it. */
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const photo = (focal, box) => `<div class="ph" style="${box};--focal:${focal}%"><img src="${PHOTO}" alt=""></div>`;
const logo = (src, w, extra = '') => `<img class="logo" data-box="logo" src="${src}" alt="" style="width:${w}px${extra}">`;
const h1 = (t, base, floor, lines) => `<h1 data-box="headline" data-yield data-fit="${base} ${floor}" data-order="2" data-max-lines="${lines}" style="font-size:${base}px">${t}</h1>`;
const sub = (t, base, floor, extra = '') => `<p class="s" data-box="sub-line" data-yield data-fit="${base} ${floor}" data-order="3" data-max-lines="2" style="font-size:${base}px${extra}">${t}</p>`;
const cta = (t, base, floor, extra = '') => `<span class="cta" data-box="cta" data-fit="${base} ${floor}" data-order="1" style="font-size:${base}px${extra}">${t}</span>`;

/**
 * One function per site.json format id. `c` holds the escaped strings (headline, sub, cta, count)
 * and `logo`, the palette's logo path. Each returns the format's CSS and body markup.
 */
export const LAYOUTS = {
  '300x250': (c) => ({
    css: `.t{position:absolute;left:0;right:0;bottom:0;padding:40px 14px 12px;
      background:linear-gradient(180deg,transparent 0,color-mix(in srgb,var(--panel) 92%,transparent) 36px,var(--panel) 100%)}
      .row{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:9px}`,
    body: `${photo(20, 'inset:0')}
      <div class="t" data-frame="text panel">${h1(c.headline, 19, 15, 2)}${sub(c.sub, 12, 10.5, ';margin-top:4px')}
      <div class="row">${cta(c.cta, 12, 10)}${logo(c.logo, 68)}</div></div>`,
  }),
  '728x90': (c) => ({
    css: `.r{position:absolute;left:170px;right:0;top:0;bottom:0;display:flex;align-items:center;gap:16px;padding:0 16px}
      .tx{flex:1;min-width:0}`,
    body: `${photo(50, 'left:0;top:0;bottom:0;width:170px')}
      <div class="r" data-frame="panel">${logo(c.logo, 84)}<div class="tx">${h1(c.headline, 15, 12, 2)}${sub(c.sub, 11, 9.5, ';margin-top:3px')}</div>${cta(c.cta, 13, 11)}</div>`,
  }),
  '320x100': (c) => ({
    css: `.r{position:absolute;left:104px;right:0;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;gap:6px;padding:10px 12px}
      .row{display:flex;align-items:center;justify-content:space-between;gap:8px}
      h1{line-height:1.1}`,
    body: `${photo(32, 'left:0;top:0;bottom:0;width:104px')}
      <div class="r" data-frame="panel"><div class="row">${logo(c.logo, 58)}${cta(c.cta, 10, 9)}</div>${h1(c.headline, 13, 10.5, 3)}</div>`,
  }),
  '1200x628': (c) => ({
    css: `.l{position:absolute;left:0;top:0;bottom:0;width:540px;display:flex;flex-direction:column;justify-content:space-between;align-items:flex-start;padding:52px 48px}`,
    body: `${photo(33, 'left:540px;right:0;top:0;bottom:0')}
      <div class="l" data-frame="panel">${logo(c.logo, 190)}<div>${h1(c.headline, 46, 38, 3)}${sub(c.sub, 24, 20, ';margin:14px 0 26px')}${cta(c.cta, 24, 20)}</div></div>`,
  }),
  'instagram-1080x1080': (c) => ({
    css: `.t{position:absolute;left:64px;right:64px;top:690px}
      .b{position:absolute;left:64px;right:64px;bottom:56px;display:flex;align-items:center;justify-content:space-between;gap:32px}`,
    body: `${photo(100, 'left:0;right:0;top:0;height:640px')}
      <div class="t">${h1(c.headline, 62, 50, 3)}${sub(c.sub, 34, 28, ';margin-top:18px')}</div>
      <div class="b">${cta(c.cta, 34, 28)}${logo(c.logo, 210)}</div>`,
  }),
  'story-1080x1920': (c) => ({
    css: `.sh{position:absolute;left:0;right:0;top:700px;height:300px;background:linear-gradient(180deg,transparent,var(--panel))}
      .t{position:absolute;left:80px;right:80px;top:1040px;bottom:70px;display:flex;flex-direction:column;align-items:flex-start}`,
    body: `${photo(32, 'left:0;right:0;top:0;height:1000px')}<div class="sh"></div>
      <div class="t" data-frame="text column">${h1(c.headline, 84, 68, 3)}${sub(c.sub, 44, 36, ';margin-top:28px')}
      <p class="n" data-box="count" data-yield data-fit="36 30" data-order="4" data-max-lines="1" style="font-size:36px;margin-top:40px">${c.count}</p>
      ${cta(c.cta, 44, 36, ';margin:56px 0 48px')}${logo(c.logo, 260, ';margin-top:auto')}</div>`,
  }),
};

/** The pill, laid out at its display size (site.json: 310x90) and drawn at PILL.scale. */
export const pill = (c) => ({
  css: `html,body{background:transparent}
    .pill{position:absolute;inset:3px;display:flex;align-items:center;gap:12px;padding:0 22px 0 7px;border-radius:999px;background:var(--night)}
    .ic{display:grid;place-items:center;flex:none;width:70px;height:70px;border-radius:50%;background:var(--teal-bright)}
    .ic img{display:block;width:auto;height:42px}
    .tx{display:flex;flex-direction:column;gap:3px;min-width:0}
    .k{color:var(--teal-bright);font-weight:600;letter-spacing:.18em;line-height:1.2;white-space:nowrap}
    .nm{color:var(--white);font-family:'Archivo Black',sans-serif;font-weight:400;font-synthesis:none;line-height:1;white-space:nowrap}`,
  body: `<div class="pill" data-frame="pill"><div class="ic"><img src="${c.wing}" alt=""></div><div class="tx">
    <span class="k" data-box="label" data-fit="11 8.5" data-order="1" style="font-size:11px">${c.label}</span>
    <span class="nm" data-box="name" data-fit="23 18" data-order="1" style="font-size:23px">${c.brand}</span></div></div>`,
});

/** A whole banner document, served at baseUrl, so tokens.css, fonts/ and logos/ resolve as on the page. */
export function document({ lang, w, h, palette, css, body }) {
  const p = PALETTES[palette];
  const vars = `--w:${w}px;--h:${h}px;--panel:${p.panel};--ink-c:${p.ink};--sub-c:${p.sub};--cta-bg:${p.ctaBg};--cta-ink:${p.ctaInk}`;
  return `<!doctype html><html lang="${esc(lang)}"><head><meta charset="utf-8"><link rel="stylesheet" href="tokens.css">
<style>:root{${vars}}${BASE}${css}</style></head><body>${body}${p.border ? '<div class="edge"></div>' : ''}</body></html>`;
}
