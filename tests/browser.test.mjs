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
const radios = (checked) => `
  <form id="form"><fieldset id="track" class="lg-segmented">
    <span class="lg-seg-lens" aria-hidden="true"></span>
    ${['s', 'm', 'l'].map((size) => `<label class="lg-seg-tab"><input type="radio" name="size" value="${size}" ${size === checked ? 'checked' : ''}>Size ${size}</label>`).join('')}
  </fieldset></form>`;
const menu = (items) => `
  <button id="more" class="lg-glass lg-btn" type="button" popovertarget="menu" aria-label="More">${icon}</button>
  <a id="next" href="#next">Next</a>
  <div id="menu" class="lg-glass lg-menu" popover>
    ${items.map(([label, attributes = '']) => `<button class="lg-menu-item" type="button" ${attributes}>${label}</button>`).join('')}
  </div>`;

/** Open a page with the library loaded as `LG`. `setup` runs in the page with `seen`, a list for onChange. */
async function open(body, { setup = '', css = '', head = '', html = 'lang="en"', width = 390, media = '' } = {}) {
  const own = firefox && media ? await launch(firefoxPrefs[media]) : browser;
  // A window for each page: Chrome slows down the tabs that are behind another one.
  const page = await own.newPage(firefox ? undefined : { type: 'window' });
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

const startBar = `window.control = LG.initTabBar(get('bar'), (i) => seen.push(i));`;
const startTrack = `window.control = LG.initSegmented(get('track'), (i) => seen.push(i));`;
const startMenu = `window.control = LG.initMenu(get('menu'), (i, item) => seen.push([i, item.textContent]));`;
const index = (page, id = 'bar') => page.$eval(`#${id}`, (el) => Number(el.dataset.index));
const settle = (page) => page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));

/** Scroll the page, or `box`, as someone with a wheel would, and say whether the bar is minimized after that. */
const scrolledTo = (page, y, box = 'html') =>
  page.evaluate(async (y, box) => {
    dispatchEvent(new WheelEvent('wheel'));
    document.querySelector(box).scrollTop = y;
    await new Promise((next) => requestAnimationFrame(() => requestAnimationFrame(next)));
    return get('bar').hasAttribute('data-lg-minimized');
  }, y, box);

/** Pixels between the centre of the lens and the centre of the active tab. */
const lensError = (page) =>
  page.evaluate(() => {
    const middle = (el) => el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2;
    const active = get('bar').querySelectorAll('.lg-tab')[get('bar').dataset.index];
    return Math.abs(middle(get('bar').querySelector('.lg-lens')) - middle(active));
  });

/** Pixels between the lens of the segmented control and the active segment. */
const segmentError = (page) =>
  page.evaluate(() => {
    const [lens, active] = [get('track').querySelector('.lg-seg-lens'), get('track').querySelectorAll('.lg-seg-tab')[get('track').dataset.index]].map((el) => el.getBoundingClientRect());
    return Math.max(Math.abs(lens.left - active.left), Math.abs(lens.width - active.width));
  });

/** Wait until the menu is open or closed, and say what has the focus. */
const menuFocus = async (page, open) => {
  await page.waitForFunction((open) => get('menu').matches(':popover-open') === open && get('menu').contains(document.activeElement) === open, { timeout: 5000 }, open);
  return page.evaluate(() => document.activeElement.id || document.activeElement.textContent);
};

/** Press on the first item of the path and slide over the rest. The pointer drifts off the control, as a finger does. */
async function slide(page, path, { release = true, selector = '.lg-tab' } = {}) {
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
  if (release) await page.mouse.up();
}

before(() => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)));
after(async () => {
  await browser?.close();
  server.close();
});

const browserName = firefox ? 'Firefox' : 'Chrome';

describe(`in ${browserName}`, { skip: !browser, concurrency: firefox ? 1 : 6 }, () => {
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

  for (const html of ['lang="en"', 'lang="ar" dir="rtl"']) {
    it(`the active items are marked before the script runs, in the same place (${html})`, async () => {
      const page = await open(bar([button(), button('aria-selected="false"'), button('aria-selected="true"')]) + segmented(['One', 'A longer one', 'Three']), { html });
      const look = (ready) =>
        page.evaluate((ready) => {
          const [tab, segment] = [get('bar').querySelectorAll('.lg-tab')[2], get('track').querySelectorAll('.lg-seg-tab')[1]];
          const [lens, segmentLens] = [get('bar').querySelector('.lg-lens'), get('track').querySelector('.lg-seg-lens')];
          const box = (el) => (({ left, top, right, bottom }) => [left, top, right, bottom])(el.getBoundingClientRect());
          const paint = (el, part) => (({ backgroundColor, boxShadow }) => [backgroundColor, boxShadow])(getComputedStyle(el, part));
          if (ready) return [box(lens), paint(lens.querySelector('.lg-lens-fill')), box(segmentLens), paint(segmentLens)];
          segment.setAttribute('aria-checked', 'true');
          const inset = getComputedStyle(tab, '::before');
          const [left, top, right, bottom] = box(tab);
          const drawn = [left + parseFloat(inset.left), top + parseFloat(inset.top), right - parseFloat(inset.right), bottom - parseFloat(inset.bottom)];
          return [drawn, paint(tab, '::before'), box(segment), paint(segment), [lens, segmentLens].some((el) => el.checkVisibility())];
        }, ready);
      const [bar1, barPaint1, track1, trackPaint1, lensShown] = await look(false);
      assert.equal(lensShown, false);
      await page.evaluate(() => [LG.initTabBar(get('bar')), LG.initSegmented(get('track'))]);
      const [bar2, barPaint2, track2, trackPaint2] = await look(true);
      [...bar1, ...track1].forEach((side, i) => assert.ok(Math.abs(side - [...bar2, ...track2][i]) < 0.6, `${[bar1, track1]} became ${[bar2, track2]}`));
      assert.deepEqual([barPaint1, trackPaint1], [barPaint2, trackPaint2]);
      assert.equal(await page.$eval('.lg-tab:last-child', (tab) => getComputedStyle(tab, '::before').content), 'none');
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

  it('a page that no link leads to has no lens, until one is chosen', async () => {
    const links = [0, 1, 2].map((i) => `<a class="lg-tab" href="#${i}">${icon}</a>`);
    const page = await open(`${bar(links, '')}<div style="height:5000px"></div>`, {
      setup: `window.control = LG.initTabBar(get('bar'), { minimize: true, onChange: (i, link) => seen.push([i, link?.hash]) });`,
    });
    const state = async () => {
      await settle(page);
      return page.evaluate(() => [
        get('bar').dataset.index,
        document.querySelectorAll('[aria-current]').length,
        getComputedStyle(document.querySelector('.lg-lens')).opacity,
      ]);
    };
    assert.deepEqual(await state(), ['-1', 0, '0']);
    assert.equal(await scrolledTo(page, 400), false, 'the bar has no tab to leave alone');
    const moved = await page.evaluate(() => control.moveTo(2).some((move) => move.effect.getKeyframes().some((frame) => frame.transform)));
    assert.equal(moved, false, 'the lens has nowhere to come from');
    assert.deepEqual(await state(), ['2', 1, '1']);
    assert.ok((await lensError(page)) < 1);
    await page.evaluate(() => control.moveTo(-1));
    assert.deepEqual(await state(), ['-1', 0, '0']);
    assert.deepEqual(await page.evaluate(() => JSON.stringify(seen)), '[[2,"#2"],[-1,null]]');
    await page.close();
  });

  it('a link that is off goes nowhere, and a router sees it', async () => {
    const links = ['href="#a" aria-current="page"', 'href="#b" aria-disabled="true"'].map((attributes) => `<a class="lg-tab" ${attributes}>${icon}</a>`);
    const page = await open(bar(links, ''), {
      setup: `${startBar} get('bar').lastElementChild.addEventListener('click', (e) => seen.push(e.defaultPrevented));`,
    });
    await page.click('.lg-tab:last-child');
    assert.deepEqual(await page.evaluate(() => [location.hash, get('bar').dataset.index, seen]), ['', '0', [true]]);
    await page.close();
  });

  it('a button of the bar that opens a menu leaves the lens where it is', async () => {
    const more = `<button class="lg-tab" type="button" popovertarget="menu">${icon}</button>`;
    const page = await open(`${bar([`<a class="lg-tab" href="#a" aria-current="page">${icon}</a>`, more], '')}<div id="menu" class="lg-glass lg-menu" popover>Menu</div>`, {
      setup: startBar,
    });
    await page.click('.lg-tab:last-child');
    assert.deepEqual(await page.evaluate(() => [get('menu').matches(':popover-open'), get('bar').dataset.index, seen]), [true, '0', []]);
    await page.close();
  });

  it('a page brought back by the browser has its own tab active, not the one that was opened from it', async () => {
    const links = ['/', '/nowhere', '#here'].map((href, i) => `<a class="lg-tab" href="${href}" ${i ? '' : 'aria-current="page"'}>${icon}</a>`);
    const page = await open(bar(links, ''), { setup: startBar });
    const openAndComeBack = async (i) => {
      await page.click(`a:nth-of-type(${i + 1})`);
      assert.equal(await index(page), i);
      await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
      return [await index(page), await page.$eval('[aria-current]', (link) => link.getAttribute('href')), (await lensError(page)) < 1];
    };
    assert.deepEqual(await openAndComeBack(1), [0, '/', true], 'the link was opening another page');
    assert.deepEqual((await openAndComeBack(2)).slice(0, 2), [2, '#here'], 'a jump inside the page does not leave it');
    await page.evaluate(() => addEventListener('click', (e) => e.preventDefault()));
    assert.deepEqual((await openAndComeBack(1)).slice(0, 2), [1, '/nowhere'], 'a router changed the page without leaving it');
    await page.close();
  });

  it('a link that opens a new tab, saves a file or calls a phone does not move the lens', async () => {
    const links = ['href="#here" aria-current="page"', 'href="/other" target="_blank"', 'href="/file" download', 'href="tel:+525500000000"', 'href="/frame" target="frame"'];
    const page = await open(bar(links.map((attributes) => `<a class="lg-tab" ${attributes}>${icon}</a>`), ''), {
      setup: `${startBar} addEventListener('click', (e) => e.preventDefault());`,
    });
    for (const i of [1, 2, 3]) {
      await page.click(`a:nth-of-type(${i + 1})`);
      assert.equal(await index(page), 0, links[i]);
    }
    await page.click('a:nth-of-type(5)');
    assert.equal(await index(page), 4, 'a link into a frame of this page is one of its tabs');
    assert.deepEqual(await page.evaluate(() => seen), [4]);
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

  it('a bar whose tabs arrive later starts on the one it was told to', async () => {
    for (const [options, last] of [['{ initialIndex: 2 }', ''], ['{}', 'aria-selected="true"']]) {
      const page = await open(bar([]), { setup: `LG.initTabBar(get('bar'), ${options});` });
      await page.evaluate((html) => get('bar').insertAdjacentHTML('beforeend', html), button() + button() + button(last));
      await page.waitForFunction(() => get('bar').dataset.index);
      assert.equal(await index(page), 2, options);
      assert.ok((await lensError(page)) < 1);
      await page.close();
    }
  });

  it('when the active tab is hidden, so is the lens, and the keyboard still gets in', async () => {
    const page = await open(bar([button(), button('aria-selected="true"'), button()]), { setup: startBar });
    const hide = async (hidden) => {
      await page.evaluate((hidden) => (document.querySelectorAll('.lg-tab')[1].hidden = hidden), hidden);
      await page.waitForFunction((opacity) => getComputedStyle(document.querySelector('.lg-lens')).opacity === opacity, { timeout: 5000 }, hidden ? '0' : '1');
      return page.$$eval('.lg-tab', (tabs) => tabs.map((tab) => tab.tabIndex));
    };
    assert.deepEqual(await hide(true), [0, -1, -1]);
    assert.deepEqual(await hide(false), [-1, 0, -1]);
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
      setup: `const old = LG.initTabBar(get('bar'), () => seen.push('old')); window.control = LG.initTabBar(get('bar'), () => seen.push('new')); old.destroy();`,
    });
    assert.equal(await page.evaluate(() => get('bar').style.touchAction), 'pan-y pinch-zoom', 'a late clean-up of the first leaves the second alone');
    await page.click('.lg-tab:last-child');
    assert.deepEqual(await page.evaluate(() => seen), ['new']);
    await page.evaluate(() => (control.destroy(), control.destroy()));
    await page.click('.lg-tab');
    await page.focus('.lg-tab:last-child');
    await page.keyboard.press('Home');
    assert.equal(await index(page), 2);
    assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
    await page.close();
  });

  for (const html of ['lang="en"', 'lang="ar" dir="rtl"']) {
    it(`with minimize, scrolling down leaves only the active tab, and scrolling up brings the bar back (${html})`, async () => {
      const page = await open(bar(['One', 'Two', 'Three', 'Four'].map((label) => button('', label))) + '<div style="height:4000px"></div>', {
        html,
        setup: `window.control = LG.initTabBar(get('bar'), { minimize: true, initialIndex: 2 });`,
      });
      const states = [];
      for (const y of [20, 60, 200, 190, 170, 240]) states.push(await scrolledTo(page, y));
      assert.deepEqual(states, [false, true, true, true, false, true], 'it takes a bit of travel to change');
      await settle(page);
      const [size, margin, off, hidden] = await page.evaluate(() => {
        const box = get('bar').getBoundingClientRect();
        const icon = get('bar').querySelectorAll('svg')[2].getBoundingClientRect();
        const rest = [...get('bar').querySelectorAll('.lg-tab:not([aria-selected="true"]), .lg-tab > span, .lg-lens')];
        return [
          [box.width, box.height],
          document.dir === 'rtl' ? innerWidth - box.right : box.left,
          Math.hypot(icon.x + icon.width / 2 - box.x - box.width / 2, icon.y + icon.height / 2 - box.y - box.height / 2),
          rest.every((el) => getComputedStyle(el).opacity === '0'),
        ];
      });
      assert.deepEqual([size, margin, hidden], [[48, 48], 16, true]);
      assert.ok(off < 1, `the icon is ${off}px off the centre`);
      assert.equal(await scrolledTo(page, 10), false, 'open at the top of the page');
      await scrolledTo(page, 300);
      await page.evaluate(() => control.destroy());
      assert.deepEqual(await page.evaluate(() => [...get('bar').attributes].filter(({ name }) => name.includes('minimize'))), []);
      assert.equal(await scrolledTo(page, 600), false);
      await page.close();
    });
  }

  it('minimize changes nothing while the bar is open, at any width', async () => {
    const page = await open(bar([button('', 'One'), button('', 'A much longer label'), button('hidden'), button()]), { width: 320 });
    const boxes = () =>
      page.$$eval('#bar, #bar *', (els) => els.map((el) => (({ x, y, width, height }) => [x, y, width, height].map(Math.round))(el.getBoundingClientRect())));
    for (const width of [320, 452, 1000]) {
      await page.setViewport({ width, height: 800 });
      await page.evaluate(() => (window.control = LG.initTabBar(get('bar'))));
      const plain = await boxes();
      await page.evaluate(() => (window.control = LG.initTabBar(get('bar'), { minimize: true })));
      assert.deepEqual(await boxes(), plain, `${width}px`);
      assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
    }
    await page.close();
  });
  it('minimize leaves the bar where the CSS of the page puts it', async () => {
    const page = await open(`${bar([button(), button(), button()])}<div style="height:4000px"></div>`, {
      css: '.lg-tabbar { inset-inline: auto 24px; width: 300px }',
      setup: `LG.initTabBar(get('bar'), { minimize: true });`,
    });
    const place = () =>
      page.$eval('#bar', (el) => {
        const { right, width } = el.getBoundingClientRect();
        return [document.documentElement.clientWidth - right, width];
      });
    assert.deepEqual(await place(), [24, 300]);
    await scrolledTo(page, 300);
    await settle(page);
    assert.deepEqual(await place(), [24, 48]);
    await page.close();
  });



  it('with minimize, pressing the tab that is left opens the bar and nothing else', async () => {
    const links = [0, 1, 2].map((i) => `<a class="lg-tab" href="#${i}" ${i === 1 ? 'aria-current="page"' : ''}>${icon}</a>`);
    const page = await open(`${bar(links, '')}<div style="height:4000px"></div>`, {
      setup: `window.control = LG.initTabBar(get('bar'), { minimize: true }); addEventListener('click', (e) => seen.push(e.target.closest('a')?.hash));`,
    });
    assert.equal(await scrolledTo(page, 300), true);
    const shown = () => page.$$eval('.lg-tab', (tabs) => [get('bar').offsetWidth, ...tabs.map((tab) => Number(getComputedStyle(tab).opacity))]);
    await page.evaluate(() => control.setIndex(0));
    await settle(page);
    assert.deepEqual(await shown(), [48, 1, 0, 0], 'setIndex changes the tab that shows, and the bar stays small');
    await page.evaluate(() => control.setIndex(1));
    await settle(page);
    await page.click('#bar');
    await settle(page);
    assert.deepEqual(await page.evaluate(() => [get('bar').hasAttribute('data-lg-minimized'), location.hash, seen]), [false, '', []]);
    await page.click('a:nth-of-type(3)');
    assert.deepEqual(await page.evaluate(() => [location.hash, seen]), ['#2', ['#2']]);
    await page.close();
  });

  for (const behavior of ['auto', 'smooth']) {
    it(`with minimize, a page that scrolls itself leaves the bar open (scroll-behavior: ${behavior})`, async () => {
      const page = await open(`${bar([button(), button()])}<div style="height:4000px"></div>`, {
        css: `html { scroll-behavior: ${behavior} }`,
        setup: `LG.initTabBar(get('bar'), { minimize: true, onChange: () => scrollTo(0, 900) }); scrollTo(0, 300);`,
      });
      const at = async (y) => {
        await page.waitForFunction((y) => scrollY === y, {}, y);
        await page.evaluate(() => new Promise((next) => requestAnimationFrame(() => requestAnimationFrame(next))));
        return page.$eval('#bar', (el) => el.hasAttribute('data-lg-minimized'));
      };
      assert.equal(await at(300), false, 'it opened halfway down');
      await page.click('.lg-tab:last-child');
      assert.equal(await at(900), false, 'it went to where the new tab was');
      await page.addStyleTag({ content: 'html { scroll-behavior: auto }' });
      assert.equal(await scrolledTo(page, 940), true);
      await page.close();
    });
  }

  for (const method of ['moveTo', 'setIndex']) {
    it(`with minimize, a page that marks the section on screen with ${method} leaves the bar small`, async () => {
      const page = await open(`${bar([button(), button(), button()])}<div style="height:4000px"></div>`, {
        setup: `window.control = LG.initTabBar(get('bar'), { minimize: true, onChange: (i) => seen.push(i) });
          addEventListener('scroll', () => control.${method}(scrollY >= 600 ? 1 : 0));`,
      });
      const state = async (y) => [await scrolledTo(page, y), await index(page)];
      assert.deepEqual(await state(300), [true, 0]);
      assert.deepEqual(await state(700), [true, 1], 'the next section');
      assert.deepEqual(await state(900), [true, 1]);
      assert.deepEqual(await state(850), [false, 1], 'scrolling up still opens it');
      assert.deepEqual(await state(500), [false, 0], 'and it stays open in the section before');
      await settle(page);
      assert.ok((await lensError(page)) < 1);
      assert.deepEqual(await page.evaluate(() => seen), method === 'moveTo' ? [1, 0] : []);
      await page.close();
    });
  }

  it('minimize works in a page without a doctype, where the body may be what scrolls', async () => {
    const page = await open(`${bar([button(), button()])}<div style="height:4000px"></div>`, {
      css: 'html, body { height: 100%; margin: 0; overflow: auto }',
      setup: `Object.defineProperty(document, 'scrollingElement', { value: null }); // what the browser says there
        LG.initTabBar(get('bar'), { minimize: true });`,
    });
    assert.equal(await scrolledTo(page, 300, 'body'), true);
    assert.equal(await scrolledTo(page, 200, 'body'), false);
    await page.close();
  });

  it('with minimize, the keyboard and a screen reader find the whole bar', async () => {
    const page = await open(`${bar([button(), button(), button()])}<div style="height:4000px"></div>`, {
      setup: `LG.initTabBar(get('bar'), { minimize: true, onChange: (i) => seen.push(i) });`,
    });
    assert.equal(await scrolledTo(page, 300), true);
    await page.evaluate(() => get('bar').lastElementChild.click()); // as a screen reader does
    await settle(page);
    assert.deepEqual(await page.evaluate(() => [seen, get('bar').hasAttribute('data-lg-minimized')]), [[2], false]);
    assert.ok((await lensError(page)) < 1);
    await scrolledTo(page, 340);
    assert.equal(await scrolledTo(page, 400), true);
    await page.keyboard.press('Tab');
    assert.equal(await scrolledTo(page, 700), false, 'it stays open while the focus is in it');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await index(page), 1);
    await page.close();
  });

  it('minimize follows the element that scrolls, shrinks at once with reduced motion, and is not for a bar in the page', async () => {
    const page = await open(`${bar([button(), button()])}<div id="box" style="height:300px;overflow:auto"><div style="height:2000px"></div></div>`, {
      setup: `LG.initTabBar(get('bar'), { minimize: get('box') });`,
      media: 'prefers-reduced-motion: reduce',
    });
    assert.equal(await scrolledTo(page, 200, '#box'), true);
    assert.equal(await page.evaluate(() => get('bar').offsetWidth), 48);
    await page.evaluate(() => {
      get('bar').classList.add('lg-tabbar-inline');
      LG.initTabBar(get('bar'), { minimize: get('box') });
    });
    assert.equal(await scrolledTo(page, 600, '#box'), false);
    await page.close();
  });

  for (const html of ['lang="en"', 'lang="ar" dir="rtl"']) {
    it(`a badge sits on the corner of the icon and moves nothing (${html})`, async () => {
      const page = await open(bar([button('', 'Inbox'), button()]), { html, setup: startBar });
      const boxes = () => page.$$eval('.lg-tab > svg, .lg-tab > span:not(.lg-badge)', (els) => els.map((el) => JSON.stringify(el.getBoundingClientRect())));
      const plain = await boxes();
      for (const text of ['3', '99+', '']) {
        const corners = await page.$$eval('.lg-tab', (tabs, text) =>
          tabs.map((tab) => {
            tab.querySelector('.lg-badge')?.remove();
            const badge = tab.appendChild(Object.assign(document.createElement('span'), { className: 'lg-badge', textContent: text }));
            const [mark, icon] = [badge, tab.querySelector('svg')].map((el) => el.getBoundingClientRect());
            const x = document.dir === 'rtl' ? icon.left : icon.right;
            return mark.left < x && x < mark.right && mark.top < icon.top && icon.top < mark.bottom;
          }), text);
        assert.deepEqual(corners, [true, true], `"${text}" is on the corner`);
        assert.deepEqual(await boxes(), plain);
      }
      await page.close();
    });

    it(`the switch is a checkbox that works on its own (${html})`, async () => {
      const page = await open('<label><span id="text">Sound</span> <input id="sound" class="lg-switch" type="checkbox" role="switch"></label>', { html });
      const state = () =>
        page.$eval('#sound', (el) => {
          const thumb = getComputedStyle(el, '::before');
          return [el.checked, document.dir === 'rtl' ? thumb.right : thumb.left];
        });
      assert.deepEqual(await state(), [false, '2px']);
      await page.keyboard.press('Tab');
      assert.equal(await page.$eval('#sound', (el) => getComputedStyle(el).outlineStyle), 'solid');
      await page.keyboard.press('Space');
      await settle(page);
      assert.deepEqual(await state(), [true, '23px']);
      await page.click('#text');
      await settle(page);
      assert.deepEqual(await state(), [false, '2px']);
      const [x, y] = await page.$eval('#sound', (el) => [el.getBoundingClientRect().left + 30, el.getBoundingClientRect().top - 6]);
      await page.mouse.click(x, y);
      assert.equal((await state())[0], true, 'a finger may land a little above it');
      await page.close();
    });
  }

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
    assert.deepEqual(result, [[0, 0, 0], [0, 0], [2, -1, 1, 2, 0], 0]);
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

  it('native radio buttons: the form, the keyboard and the lens agree', async () => {
    const page = await open(radios('m'), {
      setup: `window.control = LG.initSegmented(get('track'), (i) => seen.push(i)); get('form').addEventListener('change', (e) => seen.push(e.target.value));`,
    });
    const state = async () => {
      await settle(page);
      assert.ok((await segmentError(page)) < 1);
      return page.evaluate(() => [new FormData(get('form')).get('size'), get('track').dataset.index, seen.splice(0)]);
    };
    assert.deepEqual(await state(), ['m', '1', []]);
    await page.click('label:last-child');
    assert.deepEqual(await state(), ['l', '2', [2, 'l']]);
    await page.keyboard.press('ArrowLeft');
    assert.deepEqual(await state(), ['m', '1', [1, 'm']]);
    assert.equal(await page.$eval('label:nth-of-type(2)', (label) => getComputedStyle(label).outlineStyle), 'solid', 'the segment shows the focus');
    await page.evaluate(() => control.setIndex(0));
    assert.deepEqual(await state(), ['s', '0', [0]]);
    await page.evaluate(() => (get('form').reset(), new Promise((next) => setTimeout(next, 20))));
    assert.deepEqual(await state(), ['m', '1', []]);
    assert.equal(await page.$('[aria-checked], [aria-current], .lg-seg-tab[tabindex]'), null, 'they need no ARIA');
    await page.close();
  });

  it('a question with no answer yet has no lens', async () => {
    const page = await open(radios(''), { setup: startTrack });
    const state = () => page.evaluate(() => [get('track').dataset.index, getComputedStyle(document.querySelector('.lg-seg-lens')).opacity, seen]);
    assert.deepEqual(await state(), ['-1', '0', []]);
    await page.click('label:nth-of-type(2)');
    assert.equal(await page.evaluate(() => document.querySelector('.lg-seg-lens').getAnimations().length), 0, 'the lens appears in place');
    assert.deepEqual(await state(), ['1', '1', [1]]);
    assert.ok((await segmentError(page)) < 1);
    await page.close();
  });

  for (const html of ['lang="en"', 'lang="ar" dir="rtl"']) {
    it(`the slider fills up to its value, with no script (${html})`, async () => {
      const page = await open('<input id="volume" class="lg-slider" type="range" value="25" aria-label="Volume">', {
        html,
        css: 'body { margin: 0 } :root { --lg-accent: #0000ff; --lg-switch-off: #ff0000 }',
        width: 400,
      });
      /** What the track looks like at each fifth of its length, from its start. */
      const track = async () => {
        const picture = await page.screenshot({ clip: { x: 0, y: 0, width: 400, height: 44 }, encoding: 'base64' });
        return page.evaluate(async (picture) => {
          const image = new Image();
          image.src = `data:image/png;base64,${picture}`;
          await image.decode();
          const context = new OffscreenCanvas(400, 44).getContext('2d');
          context.drawImage(image, 0, 0, 400, 44);
          return [50, 150, 250, 350].map((x) => {
            const [red, , blue] = context.getImageData(document.dir === 'rtl' ? 400 - x : x, 22, 1, 1).data;
            return blue > 200 && red < 60 ? 'full' : red > 200 && blue < 60 ? 'empty' : `${red},${blue}`;
          });
        }, picture);
      };
      assert.deepEqual(await track(), ['full', 'empty', 'empty', 'empty']);
      await page.$eval('#volume', (slider) => (slider.value = 75));
      assert.deepEqual(await track(), ['full', 'full', 'full', 'empty']);
      await page.focus('#volume');
      await page.keyboard.press('End');
      assert.deepEqual(await track(), ['full', 'full', 'full', 'full']);
      await page.keyboard.press('Home');
      assert.deepEqual((await track()).slice(1), ['empty', 'empty', 'empty']);
      await page.close();
    });
  }

  it('a menu opens from the keyboard, moves with it, and gives the focus back', async () => {
    const page = await open(menu([['Share'], ['Rename', 'disabled'], ['Move'], ['Duplicate']]), { setup: startMenu });
    const press = async (key) => {
      await page.keyboard.press(key);
      return page.evaluate(() => document.activeElement.id || document.activeElement.textContent);
    };
    await page.focus('#more');
    await page.keyboard.press('Enter');
    assert.equal(await menuFocus(page, true), 'Share');
    const roles = await page.evaluate(() => [get('more').ariaHasPopup, get('menu').role, document.querySelector('.lg-menu-item').role]);
    assert.deepEqual(roles, ['menu', 'menu', 'menuitem']);
    const path = [];
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'Home', 'End', 'm']) path.push(await press(key));
    assert.deepEqual(path, ['Move', 'Duplicate', 'Share', 'Duplicate', 'Share', 'Duplicate', 'Move'], 'the disabled one is skipped');
    await page.keyboard.press('Enter');
    assert.equal(await menuFocus(page, false), 'more');
    assert.deepEqual(await page.evaluate(() => seen), [[2, 'Move']]);
    for (const [key, item] of [['ArrowUp', 'Duplicate'], ['ArrowDown', 'Share']]) {
      await page.keyboard.press(key);
      assert.equal(await menuFocus(page, true), item);
      await page.keyboard.press('Escape');
      assert.equal(await menuFocus(page, false), 'more');
    }
    await page.keyboard.press('ArrowDown');
    await menuFocus(page, true);
    await page.keyboard.press('Tab');
    assert.equal(await menuFocus(page, false), 'next', 'Tab goes on from the button');
    assert.equal(await page.evaluate(() => seen.length), 1);
    await page.evaluate(() => control.destroy());
    await page.focus('#more');
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.$eval('#menu', (el) => el.matches(':popover-open')), false);
    await page.close();
  });

  it('a menu can have many buttons, and closes when an item or the page is pressed', async () => {
    const page = await open(`${menu([['Share'], ['Rename', 'aria-disabled="true"']])}<button id="other" type="button" popovertarget="menu" style="margin:300px">Other</button>`, {
      setup: startMenu,
    });
    const gap = (id) => page.evaluate((id) => Math.round(get('menu').getBoundingClientRect().top - get(id).getBoundingClientRect().bottom), id);
    for (const id of ['more', 'other']) {
      await page.click(`#${id}`);
      assert.equal(await menuFocus(page, true), 'Share');
      await settle(page);
      assert.equal(await gap(id), 8, 'it opens under the button that was pressed');
      await page.click('.lg-menu-item:last-child');
      assert.equal(await page.$eval('#menu', (el) => el.matches(':popover-open')), true, 'an item that is off does nothing');
      await page.click('.lg-menu-item');
      assert.equal(await menuFocus(page, false), id, 'the focus goes back to it');
    }
    await page.click('#more');
    await menuFocus(page, true);
    await page.mouse.click(380, 780);
    await menuFocus(page, false);
    assert.deepEqual(await page.evaluate(() => seen), [[0, 'Share'], [0, 'Share']]);
    await page.close();
  });

  it('with reduced motion a menu opens and closes in place', async () => {
    const page = await open(menu([['Share']]), { media: 'prefers-reduced-motion: reduce' });
    const moves = () => page.evaluate(() => get('menu').getAnimations().flatMap((move) => move.effect.getKeyframes().flatMap((frame) => Object.keys(frame))).filter((name) => name === 'scale' || name === 'transform'));
    await page.click('#more');
    assert.deepEqual(await moves(), []);
    await page.keyboard.press('Escape');
    assert.deepEqual(await moves(), []);
    await page.close();
  });

  it('a menu keeps its choices', async () => {
    const choices = [['Name', 'role="menuitemradio" aria-checked="false"'], ['Date', 'role="menuitemradio" aria-checked="true"'], ['Hidden files', 'role="menuitemcheckbox" aria-checked="false"']];
    const page = await open(menu(choices), { setup: startMenu });
    const checked = () => page.$$eval('.lg-menu-item', (items) => items.map((item) => item.ariaChecked === 'true'));
    for (const [item, first, after] of [[1, 'Date', [true, false, false]], [3, 'Name', [true, false, true]], [3, 'Name', [true, false, false]]]) {
      await page.click('#more');
      assert.equal(await menuFocus(page, true), first, 'it opens on the one that is chosen');
      await page.click(`.lg-menu-item:nth-child(${item})`);
      await menuFocus(page, false);
      assert.deepEqual(await checked(), after);
    }
    await page.close();
  });

  for (const html of ['lang="en"', 'lang="ar" dir="rtl"']) {
    it(`a menu fits in the window wherever its button is, also without the script (${html})`, async () => {
      const page = await open(menu([['Share'], ['A longer name for an item'], ['Move'], ['Duplicate']]), { html, css: '#more { position: fixed }' });
      for (const corner of ['inset: 10px auto auto 10px', 'inset: 10px 10px auto auto', 'inset: auto 10px 10px auto', 'inset: auto auto 10px 10px']) {
        const [inside, touching, level] = await page.evaluate(async (corner) => {
          const still = () => Promise.allSettled(get('menu').getAnimations().map((animation) => animation.finished));
          get('more').style.cssText = corner;
          get('more').click();
          await still();
          const [button, menu] = [get('more'), get('menu')].map((el) => el.getBoundingClientRect());
          get('menu').hidePopover();
          await still();
          const near = (a, b) => Math.abs(a - b) < 1;
          return [
            menu.left >= 0 && menu.top >= 0 && menu.right <= innerWidth && menu.bottom <= innerHeight,
            near(menu.top - button.bottom, 8) || near(button.top - menu.bottom, 8),
            near(menu.left, button.left) || near(menu.right, button.right),
          ];
        }, corner);
        assert.deepEqual([inside, touching, level], [true, true, true], corner);
      }
      await page.close();
    });
  }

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

  it('edges bend the light in Chromium, and other browsers keep plain glass', async () => {
    const page = await open(
      `<div id="glass" class="lg-glass" style="--lg-radius: 30px; width: 240px; height: 60px"><span id="inner" class="lg-glass lg-pill">Inside</span></div>`,
      {
        css: 'body { margin: 0; background: repeating-linear-gradient(90deg, #000 0 10px, #fff 10px 20px) } #glass { --lg-filter: opacity(1); --lg-tint: transparent; box-shadow: none } #glass::before, #inner { display: none }',
        setup: 'window.control = LG.refract(get("glass"));',
      }
    );
    assert.equal(await page.evaluate(() => LG.canRefract()), !firefox);
    if (firefox) {
      assert.equal(await page.$eval('#glass', (el) => el.style.getPropertyValue('--lg-refraction')), '');
      assert.equal(await page.$('filter'), null);
      return page.close();
    }
    await page.waitForFunction(() => get('glass').style.getPropertyValue('--lg-refraction'));
    const look = async () => (await page.screenshot({ clip: { x: 0, y: 0, width: 240, height: 60 }, encoding: 'base64' }));
    /** Pixels that differ from the striped page, near the left edge and in the middle. */
    const bent = async () =>
      page.evaluate(async (picture) => {
        const image = new Image();
        image.src = `data:image/png;base64,${picture}`;
        await image.decode();
        const context = new OffscreenCanvas(240, 60).getContext('2d');
        context.drawImage(image, 0, 0, 240, 60);
        const wrong = (from, to) => {
          let count = 0;
          for (let x = from; x < to; x += 1) {
            const expected = x % 20 < 10 ? 0 : 255;
            if (Math.abs(context.getImageData(x, 30, 1, 1).data[0] - expected) > 80) count += 1;
          }
          return count;
        };
        return [wrong(0, 12), wrong(60, 180)];
      }, await look());
    const [edge, middle] = await bent();
    assert.ok(edge >= 3, `the edge moves ${edge} pixels`);
    assert.equal(middle, 0, 'the middle stays as it is');
    assert.equal(await page.$eval('#inner', (el) => getComputedStyle(el).getPropertyValue('--lg-refraction')), '', 'glass inside keeps its own shape');
    const size = () => page.$eval('filter', (el) => el.getAttribute('width'));
    await page.evaluate(() => (get('glass').style.width = '200px'));
    await page.waitForFunction(() => document.querySelector('filter').getAttribute('width') === '200');
    assert.equal(await size(), '200');
    await page.evaluate(() => control.destroy());
    assert.equal(await page.$('filter'), null);
    assert.deepEqual(await bent(), [0, 0]);
    await page.close();
  });

  it('the bent edges keep up with an element that changes size', { skip: firefox }, async () => {
    const page = await open('<div id="glass" class="lg-glass" style="width: 100px; height: 60px"></div>', { setup: 'LG.refract(get("glass"));' });
    await page.waitForFunction(() => get('glass').style.getPropertyValue('--lg-refraction'));
    const look = (style) =>
      page.evaluate(async (style) => {
        Object.assign(get('glass').style, style);
        await new Promise((next) => requestAnimationFrame(() => setTimeout(next))); // right after the frame that shows it
        const [filter, ...parts] = document.querySelectorAll('filter, feImage');
        const box = (el) => ['x', 'width', 'height'].map((name) => Number(el.getAttribute(name)));
        return { boxes: [box(filter), ...parts.map(box)], pictures: parts.map((part) => part.getAttribute('href')).join() };
      }, style);
    const small = await look({});
    const wide = await look({ width: '300px' });
    assert.deepEqual(wide.boxes, [[0, 300, 60], [0, 300, 60], [0, 30, 60], [270, 30, 60]]);
    assert.equal(wide.pictures, small.pictures, 'a wider element needs no new pictures');
    assert.deepEqual((await look({ height: '90px' })).boxes, [[0, 300, 90], [0, 300, 90], [0, 45, 90], [255, 45, 90]]);
    await page.waitForFunction((before) => document.querySelector('feImage').getAttribute('href') !== before, {}, wide.pictures.split(',data:')[0]);
    await page.close();
  });

  it('works inside a web component and under a strict Content Security Policy', async () => {
    const page = await open('<div id="component"></div>', {
      head: `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'nonce-test'; style-src 'self' 'nonce-test'; img-src data:">`,
      setup: `
        addEventListener('securitypolicyviolation', (e) => seen.push(e.violatedDirective));
        const tree = get('component').attachShadow({ mode: 'open' });
        const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/dist/liquid-glass.css' });
        const styles = new Promise((done) => (link.onload = done));
        tree.append(link, document.createRange().createContextualFragment(${JSON.stringify(bar([button(), button(), button()]))}));
        await styles;
        const nav = tree.getElementById('bar');
        LG.initTabBar(nav);
        LG.refract(nav);
        nav.querySelectorAll('.lg-tab')[2].click();
        window.nav = nav;`,
    });
    if (!firefox) {
      await page.waitForFunction(() => nav.style.getPropertyValue('--lg-refraction'));
      const id = await page.evaluate(() => nav.style.getPropertyValue('--lg-refraction').match(/#([\w-]+)/)[1]);
      assert.equal(await page.evaluate((id) => nav.getRootNode().getElementById(id)?.localName, id), 'filter', 'the filter is where the glass looks for it');
    }
    assert.deepEqual(await page.evaluate(() => [nav.dataset.index, seen]), ['2', []]);
    await page.close();
  });

  it('the scroll fades stretch with their height variable', async () => {
    const page = await open('<div class="lg-fade-top"></div><div class="lg-fade-bottom"><span></span></div>');
    const stops = () =>
      page.evaluate(() =>
        [['.lg-fade-top', '::after'], ['.lg-fade-bottom', '::after']].map(([selector, part]) => {
          const image = getComputedStyle(document.querySelector(selector), part).backgroundImage;
          return image.match(/[\d.]+px/g).map((stop) => Math.round(parseFloat(stop)));
        })
      );
    const [top, bottom] = await stops();
    assert.deepEqual([top.slice(-4), bottom.slice(-3)], [[40, 58, 84, 112], [6, 16, 28]]);
    await page.addStyleTag({ content: ':root { --lg-fade-top-height: 56px; --lg-fade-bottom-height: 84px }' });
    const [half, triple] = await stops();
    assert.deepEqual([half.slice(-4), triple.slice(-3)], [[20, 29, 42, 56], [18, 48, 84]]);
    await page.close();
  });

  it('a class of the page places the glass, and what is in it, in any order', async () => {
    const page = await open('<div class="lg-glass top"><span class="corner">1</span><span>2</span></div>', {
      head: '<style>.top { position: fixed } .corner { position: absolute }</style>',
    });
    assert.deepEqual(await page.$$eval('.top, .top > *', (els) => els.map((el) => getComputedStyle(el).position)), ['fixed', 'absolute', 'relative']);
    await page.close();
  });

  it('what is disabled looks disabled', async () => {
    const off = [
      '<button class="lg-glass lg-btn" disabled>x</button>',
      '<a class="lg-glass lg-btn" aria-disabled="true">x</a>',
      '<label class="lg-glass lg-input"><input disabled></label>',
      '<label class="lg-glass lg-input"><textarea disabled></textarea></label>',
      '<input class="lg-slider" type="range" disabled>',
      '<input class="lg-switch" type="checkbox" disabled>',
      '<label class="lg-seg-tab"><input type="radio" disabled>x</label>',
      '<button class="lg-menu-item" disabled>x</button>',
    ];
    const on = ['<label class="lg-glass lg-input"><input><button class="send" disabled>Send</button></label>', '<button class="lg-glass lg-btn">x</button>'];
    const page = await open([...off, ...on].join(''));
    const looks = await page.$$eval('body > [class]', (els) => els.map((el) => getComputedStyle(el).opacity));
    assert.deepEqual(looks, [...off.map(() => '0.4'), ...on.map(() => '1')]);
    await page.close();
  });

  it('the hidden attribute hides every component', async () => {
    const page = await open(
      ['lg-glass lg-btn', 'lg-glass lg-btn lg-btn-pill', 'lg-glass lg-group', 'lg-glass lg-pill', 'lg-glass lg-input', 'lg-glass lg-tabbar', 'lg-tab', 'lg-segmented', 'lg-seg-tab', 'lg-glass lg-menu', 'lg-menu-item', 'lg-badge', 'lg-switch', 'lg-slider', 'lg-card']
        .map((name) => `<div class="${name}" hidden>x</div>`)
        .join('')
    );
    assert.deepEqual(await page.$$eval('[hidden]', (els) => els.filter((el) => el.checkVisibility()).map((el) => el.className)), []);
    await page.close();
  });

  it('nothing that floats is printed over the text', { skip: firefox }, async () => {
    const page = await open(
      `<p>Text</p>${bar([button()])}<div class="lg-glass lg-tabbar lg-tabbar-inline">In the page</div><div class="lg-fade-top"></div><div class="lg-fade-bottom"><span></span></div>`
    );
    const shown = () => page.$$eval('.lg-tabbar, [class^="lg-fade"]', (els) => els.filter((el) => el.checkVisibility()).map((el) => el.className));
    assert.equal((await shown()).length, 4);
    await page.emulateMediaType('print');
    assert.deepEqual(await shown(), ['lg-glass lg-tabbar lg-tabbar-inline']);
    await page.close();
  });

  it('the active item is outlined in Windows contrast themes', async () => {
    const page = await open(bar([button(), button()]) + segmented(['One', 'Two']), {
      media: 'forced-colors: active',
      setup: `LG.initTabBar(get('bar')); LG.initSegmented(get('track'));`,
    });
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

// One at a time: a mouse button held down in one page stops the mouse of the others.
describe(`dragging the lens in ${browserName}`, { skip: !browser, concurrency: 1 }, () => {
  for (const html of ['lang="en"', 'lang="ar" dir="rtl"']) {
    it(`the lens can be dragged to another tab, which opens once, on release (${html})`, async () => {
      const page = await open(bar([button(), button(), button(), button()]), { html, setup: startBar });
      await slide(page, [0, 2], { release: false });
      assert.deepEqual(await page.evaluate(() => seen), [], 'nothing opens while the finger is down');
      await settle(page);
      const held = await page.evaluate(() => {
        const middle = (el) => el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2;
        const lens = get('bar').querySelector('.lg-lens');
        const under = [...get('bar').querySelectorAll('.lg-tab')].findIndex((tab) => tab.matches('[data-lg-under]'));
        return [under, Math.abs(middle(lens) - middle(get('bar').querySelectorAll('.lg-tab')[2])) < 2, Number(new DOMMatrix(getComputedStyle(lens).transform).d.toFixed(2))];
      });
      assert.deepEqual(held, [2, true, 1.3], 'the lens is a bubble under the finger');
      await page.mouse.up();
      await settle(page);
      assert.deepEqual(await page.evaluate(() => seen), [2]);
      assert.ok((await lensError(page)) < 1);
      assert.equal(await page.$('[data-lg-dragging], [data-lg-under]'), null);
      await page.close();
    });
  }

  it('a drag ends on the nearest tab that works, and on none if it comes back', async () => {
    const page = await open(bar([button(), button(), button('disabled'), button('aria-disabled="true"')]), { setup: startBar });
    await slide(page, [0, 3]);
    await slide(page, [1, 0, 1]);
    await settle(page);
    assert.deepEqual(await page.evaluate(() => seen), [1]);
    assert.ok((await lensError(page)) < 1);
    await page.close();
  });

  it('the lens stays under the finger when the last tab is hidden', async () => {
    const page = await open(bar([button(), button(), button(), button('hidden')]), { setup: startBar });
    const middle = (selector) => page.$eval(selector, (el) => el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2);
    const finger = await middle('.lg-tab:nth-of-type(3)'); // before the bar swells
    await slide(page, [0, 2], { release: false });
    await settle(page);
    for (const x of [finger - 5, finger]) await page.mouse.move(x, 80); // a finger is never still, and the bar has swollen
    await settle(page);
    const lens = await middle('.lg-lens');
    assert.ok(Math.abs(lens - finger) < 2, `the lens is at ${lens} and the finger at ${finger}`);
    await page.mouse.up();
    assert.equal(await index(page), 2);
    await page.close();
  });

  it('native radio buttons can be dragged to, and tell once', async () => {
    const setup = `${startTrack} get('form').addEventListener('change', (e) => seen.push(e.target.value));`;
    const page = await open(radios('s'), { setup, css: 'form { margin-top: 100px }' }); // room for the finger to drift
    await slide(page, [0, 1, 2], { selector: '.lg-seg-tab' });
    assert.deepEqual(await page.evaluate(() => [new FormData(get('form')).get('size'), seen]), ['l', [2, 'l']]);
    await page.close();
  });

  it('dragging over links follows the one under the finger, once', async () => {
    const links = [0, 1, 2].map((i) => `<a class="lg-tab" href="#${i}" ${i === 0 ? 'aria-current="page"' : ''}>${icon}</a>`);
    const page = await open(bar(links, ''), {
      setup: `${startBar} get('bar').addEventListener('click', (e) => seen.push(e.target.closest('a')?.getAttribute('href') ?? 'none'));`,
    });
    await slide(page, [0, 2]);
    assert.equal(await page.evaluate(() => location.hash), '#2');
    assert.deepEqual(await page.evaluate(() => seen), [2, '#2']);
    await slide(page, [2, 0, 2]);
    assert.deepEqual(await page.evaluate(() => seen), [2, '#2'], 'coming back to where it started opens nothing');
    await page.close();
  });

  it('a cancelled drag, or a click that the page keeps for itself, puts the lens back', async () => {
    const page = await open(bar([button(), button(), button()]), {
      setup: `${startBar} addEventListener('pointerdown', (e) => (window.pointer = e.pointerId));`,
    });
    await slide(page, [0, 2], { release: false });
    await page.evaluate(() => {
      const tab = get('bar').querySelector('.lg-tab');
      tab.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: pointer, isPrimary: true }));
    });
    await page.mouse.up();
    await settle(page);
    assert.ok((await lensError(page)) < 1);
    await page.evaluate(() => get('bar').lastElementChild.addEventListener('click', (e) => e.stopPropagation()));
    await slide(page, [0, 2]);
    await settle(page);
    assert.deepEqual(await page.evaluate(() => [seen, get('bar').hasAttribute('data-lg-dragging')]), [[], false]);
    assert.ok((await lensError(page)) < 1);
    await page.close();
  });

  it('a press that barely moves is still a click, and drag: false leaves only clicks', async () => {
    const page = await open(bar([button(), button(), button()]), { setup: startBar });
    const [x, y] = await page.$eval('.lg-tab:last-child', (tab) => [tab.getBoundingClientRect().left + 20, tab.getBoundingClientRect().top + 20]);
    const click = async () => {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 4, y + 3);
      await page.mouse.up();
    };
    await click();
    assert.deepEqual(await page.evaluate(() => seen), [2]);
    await page.evaluate(() => {
      control.setIndex(0);
      LG.initTabBar(get('bar'), { drag: false, onChange: (i) => seen.push(i) });
    });
    await slide(page, [0, 2]);
    assert.deepEqual(await page.evaluate(() => [seen, get('bar').style.touchAction]), [[2], '']);
    await click();
    assert.deepEqual(await page.evaluate(() => seen), [2, 2]);
    await page.close();
  });

  it('only a held press drags, and a keyboard click right after a drag still counts', async () => {
    const page = await open(bar([button(), button(), button()]), { setup: startBar });
    const [x, y] = await page.$eval('.lg-tab', (tab) => [tab.getBoundingClientRect().left + 20, tab.getBoundingClientRect().top + 20]);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 200);
    await page.mouse.up();
    await page.mouse.move(x, y);
    await page.mouse.move(x + 150, y);
    assert.equal(await page.$('[data-lg-dragging]'), null, 'the button was let go outside the bar');
    await slide(page, [0, 2]);
    await page.focus('.lg-tab');
    await page.keyboard.press('Enter');
    assert.deepEqual(await page.evaluate(() => seen), [2, 0]);
    await page.close();
  });

  it('the segmented lens can be dragged too, except in a control that scrolls', async () => {
    const page = await open(`<div style="height:100px"></div>${segmented(['One', 'A longer one', 'Three'])}`, { setup: startTrack });
    const on = { selector: '.lg-seg-tab' };
    const lensOn = () =>
      page.evaluate(() => {
        const middle = (el) => el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2;
        const lens = middle(get('track').querySelector('.lg-seg-lens'));
        return [...get('track').querySelectorAll('.lg-seg-tab')].findIndex((segment) => Math.abs(middle(segment) - lens) < 1);
      });
    await slide(page, [0, 2], { ...on, release: false });
    await settle(page);
    assert.deepEqual([await lensOn(), await index(page, 'track'), await page.evaluate(() => seen)], [2, 0, []], 'nothing is chosen yet');
    await page.mouse.up();
    await settle(page);
    assert.deepEqual([await lensOn(), await index(page, 'track'), await page.evaluate(() => seen)], [2, 2, [2]]);
    assert.equal(await page.$('[data-lg-dragging], [data-lg-under]'), null);

    await page.evaluate(() => addEventListener('error', (e) => seen.push(e.message)));
    await slide(page, [2, 0], { ...on, release: false });
    await page.evaluate(() => {
      const segments = [...get('track').querySelectorAll('.lg-seg-tab')];
      segments.forEach((segment) => (segment.disabled = true));
      get('track').dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: 9, buttons: 1 }));
      segments.forEach((segment) => (segment.disabled = false));
      control.setIndex(1);
    });
    await page.mouse.move(5, 5);
    await page.mouse.up();
    await settle(page);
    assert.deepEqual([await lensOn(), await page.evaluate(() => seen)], [1, [2, 1]], 'what the page chooses meanwhile wins');

    assert.equal(await page.$eval('#track', (el) => el.style.touchAction), 'pan-y pinch-zoom');
    await page.evaluate(() => (get('track').style.width = '150px'));
    await page.waitForFunction(() => get('track').style.touchAction === '');
    await slide(page, [1, 0], on);
    await page.evaluate(() => {
      get('track').style.width = '';
      LG.initSegmented(get('track'), { drag: false, onChange: (i) => seen.push(i) });
    });
    await slide(page, [1, 2], on);
    assert.deepEqual(await page.evaluate(() => [seen, get('track').style.touchAction]), [[2, 1], '']);
    await page.close();
  });

  it('with a finger, sideways drags the lens and the page stays still', { skip: firefox }, async () => {
    const page = await open(`${bar([button(), button(), button()])}<div style="width:3000px;height:3000px"></div>`, { setup: startBar });
    const finger = await page.createCDPSession();
    const touch = (type, x, y) => finger.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const [from, to, y] = await page.$$eval('.lg-tab', (tabs) => {
      const box = (i) => tabs[i].getBoundingClientRect();
      return [box(0).left + 30, box(2).left + 30, box(0).top + 20];
    });
    await touch('touchStart', from, y);
    for (let i = 1; i <= 10; i += 1) await touch('touchMove', from + ((to - from) * i) / 10, y);
    await touch('touchEnd');
    assert.deepEqual(await page.evaluate(() => [seen, scrollX, scrollY]), [[2], 0, 0]);
    await page.close();
  });
});
