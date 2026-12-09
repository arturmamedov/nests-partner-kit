// Copies the kit's fonts out of the pinned @fontsource packages into web/fonts/: the same versions
// nestpass-tools uses. web/ is uploaded as it is, so the copies are committed; tests/files.spec.ts
// fails when they drift from the packages (bump the version in package.json, then rerun this).
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** [package, file] pairs: the only faces web/tokens.css declares. */
export const FONTS = [
  ['@fontsource/montserrat', 'montserrat-latin-500-normal.woff2'],
  ['@fontsource/montserrat', 'montserrat-latin-600-normal.woff2'],
  ['@fontsource/montserrat', 'montserrat-latin-700-normal.woff2'],
  ['@fontsource/archivo-black', 'archivo-black-latin-400-normal.woff2'],
];

/** Both fonts are under the SIL Open Font License, which asks for the licence to travel with them. */
export const LICENSES = [
  ['@fontsource/montserrat', 'LICENSE', 'LICENSE-montserrat.txt'],
  ['@fontsource/archivo-black', 'LICENSE', 'LICENSE-archivo-black.txt'],
];

export const source = (pkg, file) => join(root, 'node_modules', pkg, file.endsWith('.woff2') ? 'files' : '', file);
export const target = (file) => join(root, 'web', 'fonts', file);

// import.meta.main (Node 24.2+), not an argv comparison: on Windows the drive letter can arrive as
// both a: and A:, and the copy would silently not run. The tests import the lists without copying.
if (import.meta.main) {
  mkdirSync(join(root, 'web', 'fonts'), { recursive: true });
  for (const [pkg, file] of FONTS) copyFileSync(source(pkg, file), target(file));
  for (const [pkg, file, as] of LICENSES) copyFileSync(source(pkg, file), target(as));
  console.log(`copied ${FONTS.length} fonts and ${LICENSES.length} licences into web/fonts/`);
}
