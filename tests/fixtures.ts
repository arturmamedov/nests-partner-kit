import { test as base, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sealed, serve } from '../scripts/lib/serve.mjs';

export const root = fileURLToPath(new URL('..', import.meta.url));

/** Reads a data file the page reads, so no test hard-codes a count, a hostel or a string. */
export const data = <T = any>(name: string): T => JSON.parse(readFileSync(join(root, 'web', 'data', name), 'utf8'));

/** One language's texts, as the page loads them. */
export const i18n = (lang: string): Record<string, any> => data(`i18n/${lang}.json`);

/** The tests' own reading of a {name} template, independent of the page's and the renderer's code. */
export const fill = (template: string, vars: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (match, key) => (key in vars ? String(vars[key]) : match));

/** Where the kit lives in production: site.json's baseUrl, https://nestpass.ai/partners/. */
export const KIT: string = data('site.json').baseUrl;

/** Opens the page (with a #lang hash if given) and waits until kit.js has drawn it from the data. */
export async function open(page: Page, hash?: string) {
  await page.goto(hash ? `${KIT}#${hash}` : KIT);
  await expect(page.locator('html')).toHaveAttribute('data-kit', 'ready');
}

type Fixtures = { errors: string[]; outside: string[] };

export const test = base.extend<Fixtures>({
  context: async ({ context }, use) => {
    await sealed(context);
    await serve(context, KIT, join(root, 'web'));
    await use(context);
  },
  // Uncaught errors and console errors. An aborted request logs one too, so this also catches a
  // request the page shouldn't make.
  errors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await use(errors);
  },
  // Every request that leaves the kit's folder: the precise check for "no third-party requests".
  outside: async ({ context }, use) => {
    const outside: string[] = [];
    context.on('request', (r) => !r.url().startsWith(KIT) && !r.url().startsWith('data:') && outside.push(r.url()));
    await use(outside);
  },
});

export { expect };
