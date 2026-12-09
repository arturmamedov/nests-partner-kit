// Answers production URLs from folders of this checkout through Playwright routes, and aborts every
// other request. The tests (tests/fixtures.ts) and the banner renderer (scripts/banners.mjs) both
// use it, so a page can only load what the repo holds: that is also the proof of "no third-party
// requests".
import { existsSync, statSync } from 'node:fs';
import { join, normalize, sep } from 'node:path';

/** Aborts every request that no later route answers. Routes match newest first: call this first. */
export async function sealed(context) {
  await context.route('**', (route) => route.abort());
}

/**
 * Answers every request under `base` (an absolute URL ending in '/') from the folder `dir`.
 * The base's path (e.g. /partners/) is stripped, '/' means index.html, and anything missing or
 * outside the folder is a 404.
 */
export async function serve(context, base, dir) {
  const prefix = new URL(base).pathname;
  const root = normalize(dir).replace(/[\\/]$/, '') + sep;
  await context.route(`${base}**`, (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname).slice(prefix.length);
    const file = normalize(join(root, path === '' || path.endsWith('/') ? `${path}index.html` : path));
    if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
      return route.fulfill({ status: 404, body: 'not found' });
    }
    return route.fulfill({ path: file });
  });
}
