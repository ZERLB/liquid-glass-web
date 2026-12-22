// Behaviour in a real browser: the installed Chrome, or the one in CHROME_PATH.
// With BROWSER=firefox it is the Firefox in FIREFOX_PATH.
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = { '.css': 'text/css', '.mjs': 'text/javascript', '.js': 'text/javascript' };
const pages = new Map();
const firefox = process.env.BROWSER === 'firefox';
const executablePath = process.env[firefox ? 'FIREFOX_PATH' : 'CHROME_PATH'];

const launch = (extraPrefsFirefox) =>
  puppeteer.launch(
    firefox
      ? { browser: 'firefox', executablePath, extraPrefsFirefox }
      : { ...(executablePath ? { executablePath } : { channel: 'chrome' }), args: ['--no-sandbox'] }
  );

const browser = await launch().catch((error) => {
  if (process.env.CI) throw error;
  console.log(`Browser tests skipped: ${error.message.split('\n')[0]}. Set ${firefox ? 'FIREFOX_PATH' : 'CHROME_PATH'} to run them.`);
  return null;
});

const server = http.createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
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

const icon = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/></svg>';
const button = (attributes = '', label = '') =>
  `<button class="lg-tab" type="button" role="tab" ${attributes}>${icon}${label && `<span>${label}</span>`}</button>`;
const bar = (tabs, attributes = 'role="tablist"') => `
  <nav id="bar" class="lg-glass lg-tabbar" aria-label="Demo" ${attributes}>
    <span class="lg-lens" aria-hidden="true"><span class="lg-lens-fill"></span><span class="lg-lens-bubble"></span></span>
    ${tabs.join('')}
  </nav>`;
const segmented = (labels, attributes = '') => `
  <div id="track" class="lg-segmented" role="radiogroup" aria-label="Demo" ${attributes}>
    <span class="lg-seg-lens" aria-hidden="true"></span>
    ${labels.map((label) => `<button class="lg-seg-tab" type="button" role="radio">${label}</button>`).join('')}
  </div>`;

/** Open a page with the library loaded as `LG`. `setup` runs in the page with `seen`, a list for onChange. */
async function open(body, { setup = '', css = '', html = 'lang="en"', width = 390, media = '' } = {}) {
  const own = firefox && media ? await launch(firefoxPrefs[media]) : browser;
  const page = await own.newPage();
  if (own !== browser) page.once('close', () => own.close());
  await page.setViewport({ width, height: 800 });
  if (media) {
    const [name, value] = media.split(': ');
    if (!firefox) await page.emulateMediaFeatures([{ name, value }]);
    assert.ok(await page.evaluate((query) => matchMedia(query).matches, `(${media})`), `${media} is on`);
  }
  const url = `/page-${pages.size}`;
  pages.set(url, `<!doctype html><html ${html}><meta charset="utf-8"><meta name="viewport" content="width=device-width">
    <link rel="stylesheet" href="/dist/liquid-glass.css"><style>${css}</style><body>${body}
    <script type="module">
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

const startBar = `window.control = LG.initTabBar(get('bar'), (i) => seen.push(i));`;
const startTrack = `window.control = LG.initSegmented(get('track'), (i) => seen.push(i));`;
const index = (page, id = 'bar') => page.$eval(`#${id}`, (el) => Number(el.dataset.index));
const settle = (page) => page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));

/** Pixels between the centre of the lens and the centre of the active tab. */
const lensError = (page) =>
  page.evaluate(() => {
    const middle = (el) => el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2;
    const active = get('bar').querySelectorAll('.lg-tab')[get('bar').dataset.index];
    return Math.abs(middle(get('bar').querySelector('.lg-lens')) - middle(active));
  });

describe(`in ${firefox ? 'Firefox' : 'Chrome'}`, { skip: !browser, concurrency: firefox ? 1 : 6 }, () => {
  before(() => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)));
  after(async () => {
    await browser?.close();
    server.close();
  });

  for (const [name, tabs, html] of [
    ['left to right', [button(), button(), button(), button()], 'lang="en"'],
    ['right to left', [button(), button(), button(), button()], 'lang="ar" dir="rtl"'],
    ['with a hidden tab', [button(), button('hidden'), button(), button()], 'lang="en"'],
    ['with one long label', [button('', 'Notificaciones importantes'), button('', 'Yo'), button('', 'Ir')], 'lang="es"'],
  ]) {
    it(`the lens sits on the active tab, ${name}`, async () => {
      const page = await open(bar(tabs), { html, setup: startBar, width: 320 });
      for (const i of tabs.keys()) {
        if (tabs[i].includes('hidden')) continue;
        await page.evaluate((to) => control.setIndex(to), i);
        assert.ok((await lensError(page)) < 1, `tab ${i} is off by ${await lensError(page)}px`);
      }
      await page.close();
    });
  }

  it('arrow keys, Home and End move the selection and skip disabled tabs', async () => {
    const page = await open(bar([button(), button('disabled'), button('aria-disabled="true"'), button(), button()]), {
      setup: startBar,
    });
    await page.focus('.lg-tab');
    const visited = [];
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'Home', 'End']) {
      await page.keyboard.press(key);
      visited.push(await index(page));
    }
    assert.deepEqual(visited, [3, 4, 0, 4, 0, 4]);
    assert.ok(await page.evaluate(() => document.activeElement === get('bar').lastElementChild));
    assert.deepEqual(await page.$$eval('.lg-tab', (tabs) => tabs.map((tab) => tab.tabIndex)), [-1, -1, -1, -1, 0]);
    await page.click('.lg-tab[aria-disabled]');
    assert.equal(await index(page), 4);
    await page.close();
  });

  it('arrow keys follow the reading direction', async () => {
    const page = await open(bar([button(), button(), button()]), { html: 'dir="rtl"', setup: startBar });
    await page.focus('.lg-tab');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await index(page), 1);
    await page.close();
  });

  it('browser shortcuts such as Alt+Left are left alone', async () => {
    const page = await open(bar([button(), button(), button()]), {
      setup: `${startBar} addEventListener('keydown', (e) => { if (e.altKey && e.key !== 'Alt') { seen.push(e.defaultPrevented); e.preventDefault(); } });`,
    });
    await page.focus('.lg-tab');
    await page.keyboard.down('Alt');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.up('Alt');
    assert.deepEqual(await page.evaluate(() => seen), [false]);
    assert.equal(await index(page), 0);
    await page.close();
  });

  it('links are navigation: aria-current, their own Tab stops, no arrow keys', async () => {
    const links = [0, 1, 2].map((i) => `<a class="lg-tab" href="#${i}" ${i === 1 ? 'aria-current="page"' : ''}>${icon}</a>`);
    const page = await open(bar(links, ''), { setup: startBar });
    assert.equal(await index(page), 1, 'starts on the link the markup marks as current');
    const state = () =>
      page.$$eval('.lg-tab', (tabs) => tabs.map((t) => [t.getAttribute('aria-current'), t.hasAttribute('aria-selected'), t.tabIndex]));
    assert.deepEqual(await state(), [[null, false, 0], ['page', false, 0], [null, false, 0]]);
    await page.focus('.lg-tab');
    await page.keyboard.press('ArrowRight');
    assert.equal(await index(page), 1);
    await page.evaluate(() => {
      addEventListener('click', (e) => e.preventDefault());
      get('bar').lastElementChild.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
    });
    assert.equal(await index(page), 1, 'Ctrl+click opens another tab, so this page stays');
    await page.click('.lg-tab:last-child');
    assert.deepEqual((await state())[2], ['page', false, 0]);
    await page.close();
  });

  it('tabs added or removed later keep working', async () => {
    const page = await open(bar([button(), button(), button()]), { setup: startBar });
    await page.evaluate((html) => get('bar').insertAdjacentHTML('beforeend', html), button());
    await page.click('.lg-tab:last-child');
    await settle(page);
    assert.deepEqual(await page.evaluate(() => seen), [3]);
    assert.ok((await lensError(page)) < 1);
    await page.evaluate(() => get('bar').querySelector('.lg-tab').remove());
    await page.waitForFunction(() => get('bar').dataset.index === '2');
    assert.ok((await lensError(page)) < 1);
    await page.close();
  });

  it('a move that interrupts another carries on from what is on screen', async () => {
    const page = await open(bar([button(), button(), button(), button(), button()]), { setup: startBar });
    const [before, after] = await page.evaluate(() => {
      const look = () => {
        const lens = getComputedStyle(get('bar').querySelector('.lg-lens')).transform;
        const opacity = (part) => getComputedStyle(get('bar').querySelector(part)).opacity;
        const { m41, a, d } = new DOMMatrixReadOnly(lens);
        return [m41, a * 100, d * 100, opacity('.lg-lens-bubble') * 100, opacity('.lg-lens-fill') * 100];
      };
      for (const animation of control.moveTo(3)) animation.currentTime = 170;
      const before = look();
      const next = control.moveTo(1);
      for (const animation of next) animation.currentTime = 0;
      return [before, look()];
    });
    assert.ok(before[1] > 110 && before[3] === 100, 'the lens was inflated');
    before.forEach((value, i) => assert.ok(Math.abs(value - after[i]) < 1, `${before} became ${after}`));
    await page.close();
  });

  it('with reduced motion the lens does not travel', async () => {
    const page = await open(bar([button(), button(), button()]), {
      setup: startBar,
      media: 'prefers-reduced-motion: reduce',
    });
    const properties = await page.evaluate(() =>
      control.moveTo(2).flatMap((animation) => animation.effect.getKeyframes().flatMap((frame) => Object.keys(frame)))
    );
    assert.ok(properties.includes('opacity') && !properties.includes('transform') && !properties.includes('scale'));
    assert.ok((await lensError(page)) < 1);
    await page.close();
  });

  it('starting twice replaces the first controller, and destroy lets go of everything', async () => {
    const page = await open(bar([button(), button(), button()]), {
      setup: `LG.initTabBar(get('bar'), () => seen.push('old')); window.control = LG.initTabBar(get('bar'), () => seen.push('new'));`,
    });
    await page.click('.lg-tab:last-child');
    assert.deepEqual(await page.evaluate(() => seen), ['new']);
    await page.evaluate(() => control.destroy());
    await page.click('.lg-tab');
    await page.focus('.lg-tab:last-child');
    await page.keyboard.press('Home');
    assert.equal(await index(page), 2);
    assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
    await page.close();
  });

  it('copes with no element, no tabs, no lens and odd indexes', async () => {
    const page = await open(`${bar([])}<div id="plain">${button()}${button()}${button()}</div>`);
    const result = await page.evaluate(() => {
      const none = LG.initTabBar(null);
      const empty = LG.initTabBar(get('bar'));
      const plain = get('plain');
      return [
        [none.setIndex(1), none.moveTo(1).length, LG.initSegmented(null).setIndex(1)],
        [empty.setIndex(3), empty.moveTo(2).length],
        [99, -1, 1.5, '2', NaN].map((i) => LG.setTabBarIndex(plain, i)),
        LG.moveTabBarTo(plain, 2).length,
      ];
    });
    assert.deepEqual(result, [[0, 0, 0], [0, 0], [2, 0, 1, 2, 0], 0]);
    await page.close();
  });

  it('setIndex is silent and moveTo reports, once per change', async () => {
    const page = await open(bar([button(), button(), button()]), { setup: startBar });
    assert.deepEqual(
      await page.evaluate(() => {
        control.setIndex(2);
        control.moveTo(1);
        control.moveTo(1);
        return seen;
      }),
      [1]
    );
    await page.close();
  });

  it('the segmented lens fits each segment, and radios report aria-checked', async () => {
    const page = await open(segmented(['One', 'A longer one', 'Three']), { setup: startTrack });
    await page.focus('.lg-seg-tab');
    for (const [key, expected] of [['ArrowRight', 1], ['ArrowDown', 2], ['ArrowDown', 0], ['ArrowUp', 2], ['ArrowLeft', 1]]) {
      await page.keyboard.press(key);
      assert.equal(await index(page, 'track'), expected);
    }
    await settle(page);
    const [lens, segment, checked, selected] = await page.evaluate(() => {
      const box = (el) => [el.getBoundingClientRect().left, el.getBoundingClientRect().width];
      const segments = [...get('track').querySelectorAll('.lg-seg-tab')];
      return [
        box(get('track').querySelector('.lg-seg-lens')),
        box(segments[1]),
        segments.map((s) => s.getAttribute('aria-checked')),
        segments.some((s) => s.hasAttribute('aria-selected')),
      ];
    });
    lens.forEach((value, i) => assert.ok(Math.abs(value - segment[i]) < 1, `lens ${lens}, segment ${segment}`));
    assert.deepEqual([checked, selected], [['false', 'true', 'false'], false]);
    await page.close();
  });

  for (const html of ['lang="en"', 'lang="ar" dir="rtl"']) {
    it(`a control wider than the screen scrolls itself, never the page (${html})`, async () => {
      const page = await open(
        `<div style="height:3000px"></div>${segmented(['First long option', 'Second long option', 'Third long option', 'Last'])}<div style="height:3000px"></div>`,
        { html, setup: startTrack, width: 320 }
      );
      // Far from the control first, then with it on screen: Firefox holds a smooth scroll until the element is visible.
      for (const top of [0, 2800]) {
        await page.evaluate((y) => scrollTo(0, y), top);
        for (const i of [3, 0, 2]) {
          await page.evaluate((to) => {
            control.setIndex(to);
            return new Promise((next) => requestAnimationFrame(() => requestAnimationFrame(next)));
          }, i);
          if (top > 0) {
            await page.waitForFunction(() => {
              const track = get('track').getBoundingClientRect();
              const active = get('track').querySelector('[aria-checked="true"]').getBoundingClientRect();
              return active.left >= track.left - 1 && active.right <= track.right + 1;
            }, { timeout: 5000 });
          }
          assert.equal(await page.evaluate(() => scrollY), top);
        }
      }
      await page.close();
    });
  }

  it('a control that starts hidden is placed when it appears', async () => {
    const page = await open(segmented(['One', 'Two', 'Three'], 'hidden data-index="2"'), { setup: startTrack });
    await page.evaluate(() => (get('track').hidden = false));
    await page.waitForFunction(() => parseFloat(get('track').style.getPropertyValue('--lg-seg-w')) > 0);
    assert.equal(await page.evaluate(() => document.getAnimations().length), 0, 'the lens appears in place');
    await page.close();
  });

  for (const scheme of ['light', 'dark']) {
    it(`tokens set by the page win in ${scheme}, and color-scheme stays with the page`, async () => {
      const page = await open('<p>Text</p>', {
        css: ':root { --lg-accent: rgb(1, 2, 3) }',
        media: `prefers-color-scheme: ${scheme}`,
      });
      const read = () =>
        page.evaluate(() => {
          const style = getComputedStyle(document.documentElement);
          return [style.getPropertyValue('--lg-accent'), style.colorScheme];
        });
      assert.deepEqual(await read(), ['rgb(1, 2, 3)', 'normal']);
      await page.evaluate(() => LG.setTheme('dark'));
      assert.deepEqual(await read(), ['rgb(1, 2, 3)', 'dark']);
      await page.close();
    });
  }

  it('the hidden attribute hides every component', async () => {
    const page = await open(
      ['lg-glass lg-btn', 'lg-glass lg-btn lg-btn-pill', 'lg-glass lg-pill', 'lg-glass lg-input', 'lg-glass lg-tabbar', 'lg-tab', 'lg-segmented', 'lg-seg-tab', 'lg-card']
        .map((name) => `<div class="${name}" hidden>x</div>`)
        .join('')
    );
    assert.deepEqual(await page.$$eval('[hidden]', (els) => els.filter((el) => el.checkVisibility()).map((el) => el.className)), []);
    await page.close();
  });

  it('the active item is outlined in Windows contrast themes', async () => {
    const page = await open(bar([button(), button()]) + segmented(['One', 'Two']), { media: 'forced-colors: active' });
    const borders = await page.$$eval('.lg-lens-fill, .lg-seg-lens', (els) => els.map((el) => getComputedStyle(el).borderTopWidth));
    assert.deepEqual(borders, ['2px', '2px']);
    await page.close();
  });

  it('a text field shows where the keyboard is', async () => {
    const page = await open('<label id="field" class="lg-glass lg-input"><input aria-label="Message"></label>');
    await page.keyboard.press('Tab');
    assert.equal(await page.$eval('#field', (el) => getComputedStyle(el).outlineStyle), 'solid');
    await page.close();
  });
});
