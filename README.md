# nests-partner-kit

The Nests Hostels partner kit at **https://nestpass.ai/partners/**. Partners (activity providers,
event organisers) build their tracked link to nestshostels.com, and take banners, sample texts,
photos and logos to recommend the hostels.

- **The tracked link is the one must-have:** backlinks we can measure. Everything else is an
  example.
- `web/` is exactly what is uploaded to `/partners/`.
- **Every fact lives in `web/data/`.** The page (`web/kit.js`) and the banner renderer
  (`scripts/banners.mjs`) read the same files.
- Not part of nestpass-tools: the tools page lists it as an App, and the page never loads
  `<nest-nav>` (the bar links staff tools; this page is for outsiders).

```
web/index.html, kit.css, kit.js   the page: a classic script, no build step
web/tokens.css                    fonts + colours, linked by the page and by every banner
web/data/                         site, hostels, pages, partners .json + i18n/{es,en,it,de,fr}.json
web/banners/                      125 generated banners and pills, committed (the contract below)
web/seal/ photos/ logos/          the round badge, the photos and logos partners download
web/fonts/                        Montserrat 500/600/700 + Archivo Black, copied by npm run fonts
web/.htaccess                     this folder only: cache, X-Robots-Tag, http -> https
assets/                           sources, never uploaded: the banner photo, the badge original
scripts/                          banners, banner-layouts, sync-hostels, fonts, lib/serve
banners.lock.json                 every image path ever published + the banners' inputs hash
tests/                            Playwright, hermetic
```

## The contract: file names partners have pasted

A banner's or badge's **Copy HTML** loads the image from this folder, by its absolute URL:

```html
<a href="{the partner's tracked link}"><img src="https://nestpass.ai/partners/{file}" alt="{alt}" width="{w}" height="{h}" style="max-width:100%;height:auto"></a>
```

Once a partner pastes it, the file name is public. The names come from `site.json`:

| What | File |
|---|---|
| Banners | `banners/nests-hostels-{format}-{colour}-{lang}.{ext}` (`banners.file`; `ext` is the format's `type`, `jpg` today) |
| "Partner oficial" pill | `banners/nests-hostels-sello-horizontal-{lang}.png` |
| Round Nest badge | `seal/nests-hostels-sello-nest.png` |

- **Never rename, move or delete a published file.**
  - `banners.lock.json` `published` lists every path ever published. It is append-only, and
    `npm test` fails if one of them is missing.
  - Changing a format's `type` (jpg to png) makes new names: keep the old files too.
- **Replacing a file in place changes the banner on every partner's site.** Do it only on purpose:
  a new hostel count, a copy fix.
- The sample texts and the plain link carry no file, only the tracked link.

## Recipes

Each is one data edit, then `npm run banners` (when a banner reads it) and `npm test`.

**A partner preset.** Add `{ "name": "…", "slug": "…" }` to `web/data/partners.json`.
- The slug is the `utm_source` as-is: lowercase a–z, 0–9 and hyphens. It must be unique, and never
  `general` or `custom` (the tests check).
- No banner reads it: `npm test`, then upload `data/partners.json`.

**A hostel.**
1. Add it to the website theme's registry, not here.
2. `npm run sync-hostels`.
3. Check that its page exists in all five languages (`nestshostels.com/en/…`, `/it/…`, `/de/…`,
   `/fr/…` + its `w_url`). The kit links the page language's version (`hostelUrlsPerLanguage`), and
   a new hostel's translations can lag.
4. `npm run banners`: the story banners print the count, so they are replaced in place.

**A language.**
1. Copy `web/data/i18n/es.json` to `{xx}.json` and translate every value. Brand terms stay as they
   are: Nests Hostels, Nest Pass, hostel names. The tests check that keys and placeholders match.
2. In `site.json`, add `xx` to `languages`, plus `languageNames.xx` (the language's own name) and
   `languageHomes.xx` (the website's home for it).
3. Check that the hostel pages exist in that language.
4. `npm run banners`: 25 new files (6 formats × 4 colours + the pill), which join `published`.

**Banner copy.**
1. Edit `bannerHeadline`, `bannerSub`, `bannerCta`, `bannerCount` or `sealTop` in the i18n files.
2. `npm run banners`. A `FAIL` line means a text no longer fits at its floor size: shorten it, or
   tune `scripts/banner-layouts.mjs`. A failed banner is not written, and the lock stays as it was.
3. Look at the changed banners, cream and DE/FR first (they run longest). They replace the old files
   in place, on every partner's site.

Any other i18n key is page-only: edit it, run `npm test`, upload the file. The banners stay as they
are.

## Tracking (GA4)

- All of the kit's traffic is `utm_campaign = partner-kit`, `utm_medium = referral`.
- `utm_source` is one of three things:
  - a preset's slug (`martianez`);
  - `parexp-{slug}` for a name the partner typed (self-declared);
  - `parexp-general` when they gave none.
- `parexp-*` sources that keep coming back are worth adding to `partners.json`.

## Where hostels.json comes from

- It is a subset of the website theme's registry (`w_neststw` `db/hostels-directory.json`, which the
  theme's `w_hostels_data()` reads). The registry is public on purpose: its data is printed on the
  website anyway.
- `npm run sync-hostels` reads the production file, and prints its Last-Modified.
  `npm run sync-hostels -- --file <path>` reads a local theme checkout instead.
- It keeps the 8 fields the kit uses, the islands `hostels.json` lists, and every status: the
  website counts a seasonally closed hostel too.
- It is not part of `npm test`, because it needs the network.
- Never add contact fields or prices to `hostels.json`.

## Develop

```sh
npm install
npm test               # Playwright; no server, no network: tests/fixtures.ts answers https://nestpass.ai/partners/ from web/
npm run fonts          # after bumping an @fontsource version: re-copy web/fonts/
npm run banners        # redraw the banners from the data (below)
npm run sync-hostels   # refresh hostels.json from the website (network)
```

- **To look at it:** run `php -S 127.0.0.1:8091 -t web`, then open `http://127.0.0.1:8091/`.
  - 127.0.0.1 counts as a secure origin, so the Copy buttons work.
  - Links and Copy HTML always point at production.
- **Before calling a change done:** `npm test` is green, and you have looked at the page in Chrome at
  1440 px and 375 px.

## Banners

- `npm run banners` draws 125 files: 5 languages × 4 colours × 6 formats, plus one pill per
  language.
  - For tuning, draw a subset: `-- --lang de --colour cream`, or `-- --format pill`. A subset leaves
    the lock alone.
- Each banner waits for its fonts and images, and its headline shrinks down to a floor size if it
  must. A banner with any text clipped or overlapping is refused: `FAIL de/cream/…`, exit code 1.
- A file is written only when its bytes changed. Nothing is ever deleted.
- **Render only on the owner's Windows machine.** The pinned Chromium draws the same bytes here on
  every run; another OS or browser draws slightly different pixels. A run that writes files with no
  input change means a different environment: don't commit or upload those.
- `npm test` fails with "the banners are stale" when anything a banner reads has changed since the
  last full run: the data, the layouts, `tokens.css`, the fonts, the logos or the photo.

## Deploy (IONOS, the nestpass.ai web space, over SFTP)

1. In FileZilla, turn on *Server* → *Force showing hidden files*: `.htaccess` starts with a dot.
2. Upload the **contents** of `web/` into `/partners/` at the nestpass.ai root. Nothing from
   `assets/`, `scripts/` or `tests/`.
3. **Never add or change the root `.htaccess` or `robots.txt`:** both belong to nestpass-tools.
   `partners/.htaccess` covers this folder only. It holds:
   - the cache rules;
   - `X-Robots-Tag: noindex`;
   - the http to https redirect, which the domain doesn't do for subfolders.
4. Check:

```sh
curl -I https://nestpass.ai/partners/                                             # 200, Cache-Control: no-cache
curl -I https://nestpass.ai/partners/banners/nests-hostels-300x250-night-es.jpg   # 200, image/jpeg, max-age=86400
curl -I http://nestpass.ai/partners/                                              # 301 to https://
curl https://nestpass.ai/robots.txt                                               # unchanged
```

Then open the page at 1440 px and 375 px.

## Why it is built this way

- **Data files hold every fact, not code.** The page and the renderer read the same JSON, so a
  count, a hostel, a name or a file name can't drift between them. The tests hold every language to
  one set of keys and placeholders.
- **Banners are static files, committed.** Partners hotlink them from pasted HTML, so they need
  stable URLs. Drawing them from the data keeps every language and colour in step.
- **Replace in place, never rename.**
  - A rename breaks every pasted embed; a replacement updates them all at once.
  - `banners.lock.json` makes "never delete" something a test can check.
- **A classic script with no build step,** like the tools page: nothing runs on the server, and
  `web/` is exactly what the browser gets.
- **No third-party requests:** self-hosted fonts, and a CSP that allows only this folder. Nobody else
  sees the partners' visitors.
- **Hermetic tests:** the production URLs, answered from this checkout. They run offline, and they
  prove the page asks nothing of anyone else.
- **Copy text carries the link.** The link is why the kit exists: a sample text without it is a lost
  backlink.
