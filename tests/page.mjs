// A browser, and pages with the library in it, for the tests. The browser is the installed Chrome or the one in
// CHROME_PATH. With BROWSER=firefox it is the one in FIREFOX_PATH, and with BROWSER=webkit the one of Playwright.
import { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = { '.css': 'text/css', '.mjs': 'text/javascript', '.js': 'text/javascript' };
const pages = new Map();
const { BROWSER = 'chrome' } = process.env;
export const firefox = BROWSER === 'firefox';
export const webkit = BROWSER === 'webkit';
export const chromium = !firefox && !webkit;
const variable = `${BROWSER.toUpperCase()}_PATH`;
const executablePath = process.env[variable];

/**
 * WebKit, the engine of Safari, comes with Playwright: `npm install --no-save playwright-core` and then
 * `npx playwright-core install webkit`. Its pages take one argument where the ones of Puppeteer take many.
 */
async function launchWebKit() {
  const { webkit: engine } = await import('playwright-core');
  const own = await engine.launch(executablePath ? { executablePath } : {});
  const call = (fn, target, args) => (typeof fn === 'string' ? fn : `(${fn})(${[...target, ...args.map((arg) => JSON.stringify(arg) ?? 'undefined')].join(', ')})`);
  const adapt = (page) =>
    Object.assign(Object.create(page), {
      evaluate: (fn, ...args) => page.evaluate(call(fn, [], args)),
      $eval: (selector, fn, ...args) => page.evaluate(call(fn, [`document.querySelector(${JSON.stringify(selector)})`], args)),
      $$eval: (selector, fn, ...args) => page.evaluate(call(fn, [`[...document.querySelectorAll(${JSON.stringify(selector)})]`], args)),
      // Its own way to wait is an eval, which a strict policy of the page refuses.
      waitForFunction: async (fn, { timeout = 30000 } = {}, ...args) => {
        for (const end = Date.now() + timeout; !(await page.evaluate(call(fn, [], args))); await delay(30)) {
          if (Date.now() > end) throw new Error(`Waited ${timeout} ms for ${fn}`);
        }
      },
      click: (selector) => page.click(selector, { force: true }), // also on what is off, which it would wait for
      setViewport: (size) => page.setViewportSize(size),
      emulateMediaType: (media) => page.emulateMedia({ media }),
      screenshot: async ({ encoding, ...options } = {}) => {
        await page.evaluate('new Promise((next) => requestAnimationFrame(() => requestAnimationFrame(next)))'); // its picture may be the last one
        const picture = await page.screenshot(options);
        return encoding ? picture.toString(encoding) : picture;
      },
      emulateMediaFeatures: ([{ name, value }]) =>
        page.emulateMedia({ [name.replace('prefers-', '').replace(/-(\w)/g, (_, letter) => letter.toUpperCase())]: value }),
      ...Object.fromEntries(['on', 'once', 'close', 'goto', 'focus', '$', 'addStyleTag', 'waitForSelector', 'isClosed'].map((name) => [name, page[name].bind(page)])),
      mouse: page.mouse,
      keyboard: page.keyboard,
    });
  return { newPage: async () => adapt(await own.newPage()), close: () => own.close() };
}

const launch = (extraPrefsFirefox) => {
  if (webkit) return launchWebKit();
  return puppeteer.launch(
    firefox
      ? // With this setting a wheel scrolls as a real one does. Without it, Firefox takes no notice of `overscroll-behavior`.
        { browser: 'firefox', executablePath, extraPrefsFirefox: { 'remote.events.async.wheel.enabled': true, ...extraPrefsFirefox } }
      : { ...(executablePath ? { executablePath } : { channel: 'chrome' }), args: ['--no-sandbox'] }
  );
};

export const browser = await launch().catch((error) => {
  if (process.env.CI) throw error;
  console.log(`Browser tests skipped: ${error.message.split('\n')[0]}. Set ${variable} to run them.`);
  return null;
});

const server = http.createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  if (pathname === '/nowhere') return response.writeHead(204).end(); // the browser stays on the page it has
  if (pages.has(pathname)) return response.setHeader('content-type', 'text/html').end(pages.get(pathname));
  const file = path.join(root, pathname);
  if (!file.startsWith(path.join(root, 'dist')) || !fs.existsSync(file)) return response.writeHead(404).end();
  response.setHeader('content-type', types[path.extname(file)] || 'text/plain').end(fs.readFileSync(file));
});

/** Chrome fakes a media feature in the page. Firefox has to start with the setting on. */
const firefoxPrefs = {
  'prefers-color-scheme: light': { 'layout.css.prefers-color-scheme.content-override': 1 },
  'prefers-color-scheme: dark': { 'layout.css.prefers-color-scheme.content-override': 0 },
  'prefers-reduced-motion: reduce': { 'ui.prefersReducedMotion': 1 },
  'forced-colors: active': { 'browser.display.document_color_use': 2 },
};

export const icon = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/></svg>';
export const button = (attributes = '', label = '') =>
  `<button class="lg-tab" type="button" role="tab" ${attributes}>${icon}${label && `<span>${label}</span>`}</button>`;
export const bar = (tabs, attributes = 'role="tablist"') => `
  <nav id="bar" class="lg-glass lg-tabbar" aria-label="Demo" ${attributes}>
    <span class="lg-lens" aria-hidden="true"><span class="lg-lens-fill"></span><span class="lg-lens-bubble"></span></span>
    ${tabs.join('')}
  </nav>`;
export const segmented = (labels, attributes = '') => `
  <div id="track" class="lg-segmented" role="radiogroup" aria-label="Demo" ${attributes}>
    <span class="lg-seg-lens" aria-hidden="true"></span>
    ${labels.map((label) => `<button class="lg-seg-tab" type="button" role="radio">${label}</button>`).join('')}
  </div>`;
export const radios = (checked) => `
  <form id="form"><fieldset id="track" class="lg-segmented">
    <span class="lg-seg-lens" aria-hidden="true"></span>
    ${['s', 'm', 'l'].map((size) => `<label class="lg-seg-tab"><input type="radio" name="size" value="${size}" ${size === checked ? 'checked' : ''}>Size ${size}</label>`).join('')}
  </fieldset></form>`;
export const menu = (items) => `
  <button id="more" class="lg-glass lg-btn" type="button" popovertarget="menu" aria-label="More">${icon}</button>
  <a id="next" href="#next">Next</a>
  <div id="menu" class="lg-glass lg-menu" popover>
    ${items.map(([label, attributes = '']) => `<button class="lg-menu-item" type="button" ${attributes}>${label}</button>`).join('')}
  </div>`;

/** Open a page with the library loaded as `LG`. `setup` runs in the page with `seen`, a list for onChange. */
export async function open(body, { setup = '', css = '', head = '', html = 'lang="en"', width = 390, media = '' } = {}) {
  const own = firefox && media ? await launch(firefoxPrefs[media]) : browser;
  // A window for each page: Chrome slows down the tabs that are behind another one.
  const page = await own.newPage(firefox || webkit ? undefined : { type: 'window' });
  if (own !== browser) page.once('close', () => own.close());
  await page.setViewport({ width, height: 800 });
  if (media) {
    const [name, value] = media.split(': ');
    if (!firefox) await page.emulateMediaFeatures([{ name, value }]);
    assert.ok(await page.evaluate((query) => matchMedia(query).matches, `(${media})`), `${media} is on`);
  }
  const url = `/page-${pages.size}`;
  pages.set(url, `<!doctype html><html ${html}><meta charset="utf-8"><meta name="viewport" content="width=device-width">${head}
    <link rel="stylesheet" href="/dist/liquid-glass.css"><style nonce="test">${css}</style><body>${body}
    <script type="module" nonce="test">
      import * as LG from '/dist/liquid-glass.mjs';
      const seen = [], get = (id) => document.getElementById(id);
      Object.assign(window, { LG, seen, get });
      ${setup}
      document.documentElement.dataset.ready = '';
    </script>`);
  await page.goto(`http://127.0.0.1:${server.address().port}${url}`);
  await page.waitForSelector('html[data-ready]');
  return page;
}

export const startBar = `window.control = LG.initTabBar(get('bar'), (i) => seen.push(i));`;
export const startTrack = `window.control = LG.initSegmented(get('track'), (i) => seen.push(i));`;
export const startMenu = `window.control = LG.initMenu(get('menu'), (i, item) => seen.push([i, item.textContent]));`;
export const index = (page, id = 'bar') => page.$eval(`#${id}`, (el) => Number(el.dataset.index));
/** Wait until nothing moves on its own. What follows the scroll never ends, and one movement can start another. */
export const settle = (page) =>
  page.evaluate(async () => {
    const running = () => document.getAnimations().filter(({ timeline, playState }) => timeline === document.timeline && playState !== 'finished');
    for (let turn = 0; turn < 9 && running().length; turn += 1) {
      await Promise.all(running().map((animation) => animation.finished.catch(() => {})));
      await new Promise((next) => requestAnimationFrame(next));
    }
  });

/** Scroll the page, or `box`, as someone with a wheel would, and say whether the bar is minimized after that. */
export const scrolledTo = (page, y, box = 'html') =>
  page.evaluate(async (y, box) => {
    dispatchEvent(new WheelEvent('wheel'));
    document.querySelector(box).scrollTop = y;
    await new Promise((next) => requestAnimationFrame(() => requestAnimationFrame(next)));
    return get('bar').hasAttribute('data-lg-minimized');
  }, y, box);

/** Pixels between the centre of the lens and the centre of the active tab. */
export const lensError = (page) =>
  page.evaluate(() => {
    const middle = (el) => el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2;
    const active = get('bar').querySelectorAll('.lg-tab')[get('bar').dataset.index];
    return Math.abs(middle(get('bar').querySelector('.lg-lens')) - middle(active));
  });

/** Pixels between the lens of the segmented control and the active segment. */
export const segmentError = (page) =>
  page.evaluate(() => {
    const [lens, active] = [get('track').querySelector('.lg-seg-lens'), get('track').querySelectorAll('.lg-seg-tab')[get('track').dataset.index]].map((el) => el.getBoundingClientRect());
    return Math.max(Math.abs(lens.left - active.left), Math.abs(lens.width - active.width));
  });

/** Wait until the menu is open or closed, and say what has the focus. */
export const menuFocus = async (page, open) => {
  await page.waitForFunction((open) => get('menu').matches(':popover-open') === open && get('menu').contains(document.activeElement) === open, { timeout: 5000 }, open);
  return page.evaluate(() => document.activeElement.id || document.activeElement.textContent);
};

/** Press on the first item of the path and slide over the rest. The pointer drifts off the control, as a finger does. */
export async function slide(page, path, { release = true, selector = '.lg-tab' } = {}) {
  const middles = await page.$$eval(selector, (items) =>
    items.map((item) => {
      const box = item.getBoundingClientRect();
      return [box.left + box.width / 2, box.top + box.height / 2];
    })
  );
  const [first, ...rest] = path;
  await page.mouse.move(...middles[first]);
  await page.mouse.down();
  for (const i of rest) await page.mouse.move(middles[i][0], middles[i][1] - 60, { steps: 8 });
  // Firefox delivers the last movement with the next frame.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  if (webkit) await delay(100); // and WebKit, a little later
  if (release) await page.mouse.up();
}

export const browserName = { firefox: 'Firefox', webkit: 'WebKit' }[BROWSER] ?? 'Chrome';

before(() => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)));
after(async () => {
  await browser?.close();
  server.close();
});
