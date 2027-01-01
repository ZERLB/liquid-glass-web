// The pieces that are not a tab bar, a segmented control or a menu of a button, in a real browser.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { bar, browser, browserName, button, chromium, firefox, icon, menu, menuFocus, open, scrolledTo, settle, startBar } from './page.mjs';

const rtl = 'lang="ar" dir="rtl"';
const box = (page, selector) => page.$eval(selector, (el) => (({ left, top, right, bottom, width, height }) => ({ left, top, right, bottom, width, height }))(el.getBoundingClientRect()));
const frames = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
const near = (a, b, within, message) => assert.ok(Math.abs(a - b) <= within, `${message ?? 'distance'}: ${a} and ${b}`);

const sheet = (content = '<p>Short</p>', attributes = '') => `
  <button id="open" class="lg-btn" type="button" command="show-modal" commandfor="sheet">Open</button>
  <dialog id="sheet" class="lg-glass lg-sheet" closedby="any" aria-labelledby="title" ${attributes}>
    <button class="lg-grabber" type="button" aria-label="Height"></button>
    <header class="lg-sheet-bar"><h2 id="title">Title</h2><button id="close" class="lg-btn" type="button" command="close" commandfor="sheet">Close</button></header>
    <div class="lg-sheet-body">${content}</div>
  </dialog>`;
const startSheet = `window.control = LG.initSheet(get('sheet'), (i) => seen.push(i)); get('sheet').addEventListener('close', () => seen.push('closed'));`;
const isOpen = (page) => page.$eval('#sheet', (el) => el.open);

/** Pull the sheet by its bar, `by` pixels down. A slow hand stops before it lets go, and a quick one does not. */
async function pull(page, by, { quick = false, from = '#title' } = {}) {
  const { left, top, height } = await box(page, from);
  const [x, y] = [left + 10, top + height / 2];
  await page.evaluate(() => addEventListener('pointerdown', ({ pointerId }) => (window.finger = pointerId), { once: true, capture: true }));
  await page.mouse.move(x, y);
  await page.mouse.down();
  let meanwhile = null;
  if (quick) {
    // In one go, or a busy computer would turn it into a slow one.
    await page.evaluate((from, x, y, by) => {
      const at = performance.now();
      const send = (type, share, after) => {
        while (performance.now() < at + after);
        get(from).dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true, pointerId: finger, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y + by * share }));
      };
      send('pointermove', 0.5, 16);
      send('pointermove', 1, 32);
      send('pointerup', 1, 40);
    }, from.slice(1), x, y, by);
  } else {
    await page.mouse.move(x, y + by, { steps: 8 });
    await frames(page);
    await new Promise((done) => setTimeout(done, 120));
    meanwhile = await box(page, '#sheet');
  }
  await page.mouse.up();
  await settle(page);
  return meanwhile;
}

describe(`sheets and alerts in ${browserName}`, { skip: !browser, concurrency: firefox ? 1 : 4 }, () => {
  it('a sheet floats at half the screen, and its handle makes it as tall as the screen', async () => {
    const page = await open(sheet(), { setup: startSheet });
    await page.click('#open');
    await settle(page);
    const half = await box(page, '#sheet');
    near(half.height, 400, 1, 'height');
    assert.deepEqual([half.left, 390 - half.right, 800 - half.bottom], [8, 8, 8]);
    const state = () => page.evaluate(() => [document.querySelector('.lg-grabber').getAttribute('aria-expanded'), seen]);
    assert.deepEqual(await state(), ['false', []]);
    await page.click('.lg-grabber');
    await settle(page);
    const whole = await box(page, '#sheet');
    assert.deepEqual([whole.left, whole.right, whole.bottom, whole.top], [0, 390, 800, 12]);
    assert.deepEqual(await state(), ['true', [1]]);
    await page.focus('.lg-grabber');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowDown');
    await settle(page);
    near((await box(page, '#sheet')).height, 400, 1, 'height');
    assert.deepEqual(await state(), ['false', [1, 0]]);
    await page.close();
  });

  it('a sheet goes with the hand that pulls it, and stops at the nearest height', async () => {
    const page = await open(sheet(), { setup: startSheet });
    await page.click('#open');
    await settle(page);
    near((await pull(page, -120)).height, 512, 9, 'while it is held'); // a step less, which tells it from a press
    near((await box(page, '#sheet')).height, 400, 1, 'back to the nearest');
    await pull(page, -260);
    near((await box(page, '#sheet')).height, 788, 1, 'up to the top');
    await pull(page, 330);
    near((await box(page, '#sheet')).height, 400, 1, 'down again');
    await pull(page, -190, { quick: true });
    near((await box(page, '#sheet')).height, 788, 1, 'a flick goes further');
    assert.deepEqual(await page.evaluate(() => seen), [1, 0, 1]);
    // From its handle: letting go of it there is not a press.
    await pull(page, 330, { from: '.lg-grabber' });
    near((await box(page, '#sheet')).height, 400, 1, 'pulled by its handle');
    assert.equal(await page.$('[data-lg-pulling]'), null);
    await page.close();
  });

  it('a sheet keeps its shape while it leaves', { skip: !chromium }, async () => {
    const page = await open(sheet(), { setup: startSheet });
    await page.click('#open');
    await settle(page);
    const shape = () => page.evaluate(() => [...get('sheet').children].slice(1).map((el) => [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight]));
    const before = await shape();
    await page.evaluate(() => get('sheet').close());
    assert.deepEqual(await shape(), before);
    await page.close();
  });

  it('where the browser takes a closed dialog away at once, a sheet goes out first', { skip: chromium }, async () => {
    const page = await open(sheet(), { setup: startSheet });
    await page.click('#open');
    await settle(page);
    await page.evaluate(() => {
      const send = (type, clientY, buttons) => get('title').dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true, pointerId: 1, buttons, clientX: 200, clientY }));
      get('sheet').querySelector('.lg-sheet-bar').setPointerCapture = () => {};
      send('pointerdown', 450, 1);
      send('pointermove', 460, 1);
      send('pointermove', 780, 1); // so far down that it leaves at any speed: all this may take less than a millisecond
      send('pointerup', 780, 0);
    });
    assert.equal(await isOpen(page), true);
    await settle(page);
    assert.equal(await isOpen(page), false);
    assert.equal(await page.$eval('#sheet', (el) => el.style.translate + el.getAnimations().length), '0');
    await page.click('#open');
    await settle(page);
    near((await box(page, '#sheet')).height, 400, 1, 'height');
    near((await box(page, '#sheet')).bottom, 792, 1, 'in its place');
    await page.close();
  });

  it('pulled down, a sheet leaves, and it opens again at its first height', async () => {
    const page = await open(sheet(), { setup: startSheet });
    await page.click('#open');
    await settle(page);
    const half = await box(page, '#sheet');
    const held = await pull(page, 100);
    near(held.top, half.top + 93, 9, 'it follows the hand down');
    near(held.height, 400, 1, 'without getting shorter');
    assert.equal(await isOpen(page), true);
    near((await box(page, '#sheet')).top, half.top, 1, 'a short pull is not enough');
    await page.evaluate(() => control.setDetent(1));
    await settle(page);
    await pull(page, 680);
    assert.equal(await isOpen(page), false);
    await page.click('#open');
    await settle(page);
    near((await box(page, '#sheet')).height, 400, 1, 'height');
    await pull(page, 200, { quick: true });
    assert.equal(await isOpen(page), false, 'a flick sends it away');
    assert.deepEqual(await page.evaluate(() => seen), [1, 'closed', 'closed']);
    await page.close();
  });

  it('a page with something to save keeps its sheet, and the buttons of the bar are not a place to pull from', async () => {
    const page = await open(sheet(), { setup: `${startSheet} get('sheet').addEventListener('cancel', (e) => { e.preventDefault(); seen.push('asked'); });` });
    await page.click('#open');
    await settle(page);
    const half = await box(page, '#sheet');
    await pull(page, 320);
    assert.deepEqual([await isOpen(page), await page.evaluate(() => seen)], [true, ['asked']]);
    near((await box(page, '#sheet')).top, half.top, 1, 'back in its place');
    await pull(page, 320, { from: '#close' });
    assert.equal(await isOpen(page), true);
    await page.click('#close');
    assert.equal(await isOpen(page), false);
    await page.close();
  });

  it('a sheet closes from outside and with Escape, and gives the focus back', async () => {
    const page = await open(sheet(), { setup: startSheet });
    for (const leave of [() => page.mouse.click(200, 60), () => page.keyboard.press('Escape')]) {
      await page.focus('#open');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => get('sheet').open);
      await settle(page);
      await leave();
      await page.waitForFunction(() => !get('sheet').open);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'open');
    }
    await page.close();
  });

  it('without the script, or with no stops, a sheet is as tall as its content', async () => {
    for (const setup of ['', `LG.initSheet(get('sheet'), { detents: [] })`]) {
      const page = await open(sheet('<p>Short</p>'), { setup });
      await page.click('#open');
      await settle(page);
      const { height, bottom } = await box(page, '#sheet');
      assert.ok(height > 80 && height < 220, `${height}px`);
      near(bottom, 792, 0.5, 'bottom');
      assert.equal(await page.$eval('.lg-grabber', (el) => el.checkVisibility()), false);
      if (setup) {
        await pull(page, 100);
        assert.equal(await isOpen(page), false, 'and it still leaves');
      }
      await page.close();
    }
  });

  it('long content scrolls inside the sheet, and its bar stays', async () => {
    const page = await open(sheet('<p>Line</p>'.repeat(80)), { setup: `${startSheet} control.setDetent(1);` });
    await page.click('#open');
    await settle(page);
    const before = await box(page, '#title');
    const scrolls = await page.$eval('.lg-sheet-body', (el) => {
      el.scrollTop = 500;
      return [el.scrollTop, get('sheet').scrollTop];
    });
    assert.deepEqual(scrolls, [500, 0]);
    assert.equal((await box(page, '#title')).top, before.top);
    assert.ok((await box(page, '.lg-sheet-body')).bottom <= 792);
    await page.close();
  });

  it('on a wide screen a sheet is a card in the middle that is not pulled', async () => {
    const page = await open(sheet(), { setup: `LG.initSheet(get('sheet'), { detents: ['large'] });`, width: 1000 });
    await page.click('#open');
    await settle(page);
    const card = await box(page, '#sheet');
    near(card.left, 1000 - card.right, 1, 'sides');
    near(card.top, 800 - card.bottom, 1, 'top and bottom');
    assert.deepEqual([card.width, card.height < 220], [560, true]);
    await pull(page, 200);
    assert.equal((await box(page, '#sheet')).top, card.top);
    await page.close();
  });

  it('with reduced motion a sheet and an alert appear in place', async () => {
    const page = await open(`${sheet()}<dialog id="alert" class="lg-glass lg-alert"><h2>Hi</h2></dialog>`, { setup: startSheet, media: 'prefers-reduced-motion: reduce' });
    for (const id of ['sheet', 'alert']) {
      const first = await page.evaluate((id) => {
        get(id).showModal();
        return get(id).getBoundingClientRect().top;
      }, id);
      await settle(page);
      assert.equal((await box(page, `#${id}`)).top, first, id);
      await page.evaluate((id) => get(id).close(), id);
    }
    await page.close();
  });

  it('destroy leaves a dialog that still opens and closes', async () => {
    const page = await open(sheet(), { setup: `${startSheet} control.setDetent(1); control.destroy();` });
    await page.click('#open');
    await settle(page);
    assert.ok((await box(page, '#sheet')).height < 220);
    await pull(page, 100);
    assert.deepEqual(await page.evaluate(() => [get('sheet').open, get('sheet').getAttribute('style') || null]), [true, null]);
    await page.click('#close');
    assert.equal(await isOpen(page), false);
    await page.close();
  });

  const alert = (names) => `
    <button id="open" type="button" command="show-modal" commandfor="alert">Open</button>
    <dialog id="alert" class="lg-glass lg-alert" aria-labelledby="question"><h2 id="question">Delete this?</h2><p>It cannot be undone.</p>
      <form method="dialog" class="lg-alert-actions">${names.map((name, i) => `<button class="lg-btn lg-btn-pill ${i ? 'lg-btn-prominent lg-danger' : ''}" value="${name}">${name}</button>`).join('')}</form>
    </dialog>`;

  it('an alert puts its answers side by side while they fit, and says which one it was', async () => {
    for (const [names, together] of [[['Keep', 'Delete'], true], [['Keep it for another month', 'Delete it for everybody'], false]]) {
      const page = await open(alert(names));
      await page.click('#open');
      await settle(page);
      const card = await box(page, '#alert');
      near(card.left, 390 - card.right, 1, 'sides');
      near(card.top, 800 - card.bottom, 1, 'top and bottom');
      const [first, last] = await page.$$eval('.lg-alert-actions button', (buttons) => buttons.map((el) => (({ left, top, right, height }) => ({ left, top, right, height }))(el.getBoundingClientRect())));
      assert.equal(first.top === last.top, together);
      assert.ok(first.height >= 44 && last.right <= card.right - 15);
      await page.click('.lg-danger');
      assert.deepEqual(await page.$eval('#alert', (el) => [el.open, el.returnValue]), [false, names[1]]);
      await page.close();
    }
  });
});

describe(`pieces in ${browserName}`, { skip: !browser, concurrency: firefox ? 1 : 4 }, () => {
  it('a confirmation opens next to its button, starts on the safe answer and needs no script', async () => {
    const page = await open(`
      <button id="ask" class="lg-btn" type="button" popovertarget="sure" style="margin: 200px 0 0 100px">Delete</button>
      <div id="sure" class="lg-glass lg-menu" popover role="dialog" aria-labelledby="question">
        <p class="lg-menu-note"><strong id="question">Delete it?</strong> It cannot be undone.</p>
        <button id="yes" class="lg-menu-item lg-danger" type="button" popovertarget="sure" popovertargetaction="hide">Delete</button>
        <button id="no" class="lg-menu-item" type="button" popovertarget="sure" popovertargetaction="hide" autofocus>Cancel</button>
      </div>`);
    await page.click('#ask');
    await settle(page);
    const [ask, sure] = [await box(page, '#ask'), await box(page, '#sure')];
    near(sure.top, ask.bottom + 8, 1, 'under its button');
    near(sure.left, ask.left, 1, 'from its side');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'no');
    assert.notEqual(...(await page.evaluate(() => ['yes', 'no'].map((id) => getComputedStyle(get(id)).color))), 'the risky answer has its own color');
    await page.click('#yes');
    assert.equal(await page.$eval('#sure', (el) => el.matches(':popover-open')), false);
    await page.close();
  });

  const stepper = (attributes = 'value="2" min="1" max="4"') => `
    <form id="form"><div id="stepper" class="lg-stepper">
      <button id="less" class="lg-btn" type="button" aria-label="Fewer">${icon}</button>
      <input id="guests" type="number" name="guests" aria-label="Guests" ${attributes}>
      <button id="more" class="lg-btn" type="button" aria-label="More">${icon}</button>
    </div></form>`;
  const startStepper = `window.control = LG.initStepper(get('stepper'));
    for (const type of ['input', 'change']) get('guests').addEventListener(type, (e) => seen.push(type + e.target.value));`;
  const ends = (page) => page.$$eval('#stepper button', (buttons) => buttons.map((el) => el.getAttribute('aria-disabled')));

  it('a stepper goes one step at a time, stops at its ends and tells it as the browser does', async () => {
    const page = await open(stepper(), { setup: startStepper });
    assert.deepEqual(await ends(page), ['false', 'false']);
    await page.click('#more');
    await page.click('#more');
    await page.click('#more');
    assert.deepEqual(await page.evaluate(() => seen), ['input3', 'change3', 'input4', 'change4']);
    assert.deepEqual(await ends(page), ['false', 'true']);
    await page.focus('#guests');
    await page.keyboard.press('ArrowDown');
    assert.deepEqual(await ends(page), ['false', 'false'], 'the arrow keys count too');
    await page.evaluate(() => get('form').reset());
    await page.evaluate(() => new Promise((done) => setTimeout(done)));
    assert.equal(await page.$eval('#guests', (el) => el.value), '2');
    await page.evaluate(() => (get('guests').min = 2));
    await page.waitForFunction(() => get('less').getAttribute('aria-disabled') === 'true');
    await page.evaluate(() => (get('guests').disabled = true));
    await page.waitForFunction(() => get('more').getAttribute('aria-disabled') === 'true');
    await page.close();
  });

  it('a stepper repeats while a button is held, and then says that it changed once', async () => {
    const page = await open(stepper('value="0" max="50"'), { setup: startStepper });
    const { left, top } = await box(page, '#more');
    await page.mouse.move(left + 20, top + 20);
    await page.mouse.down();
    await page.waitForFunction(() => get('guests').value >= 3);
    await page.mouse.up();
    const [value, seen] = await page.evaluate(() => [get('guests').value, window.seen]);
    assert.deepEqual(seen.filter((it) => it.startsWith('change')), [`change${value}`]);
    assert.equal(seen.filter((it) => it.startsWith('input')).length, Number(value));
    await new Promise((done) => setTimeout(done, 250));
    assert.equal(await page.$eval('#guests', (el) => el.value), value, 'it is over');
    await page.click('#less');
    assert.equal(await page.$eval('#guests', (el) => el.value), String(value - 1), 'and a press is one step again');
    await page.close();
  });

  const search = `<div style="display: flex; width: 340px"><b id="name" style="flex: none; width: 100px">Name</b>
    <form id="search" class="lg-search" role="search" style="flex: 1">
      <label class="lg-glass lg-input">${icon}<input id="text" type="search" placeholder="Search" aria-label="Search"></label>
      <button id="leave" class="lg-glass lg-btn" type="reset" aria-label="Close the search">${icon}</button>
    </form></div><p id="else">Text</p>`;

  for (const html of ['lang="en"', rtl]) {
    it(`a search is a round button that opens into a field (${html})`, async () => {
      const page = await open(search, { html, setup: `LG.initSearch(get('search'), (text) => seen.push(text));` });
      const [field, whole] = [await box(page, '.lg-input'), await box(page, '#search')];
      assert.deepEqual([field.width, field.height], [44, 44]);
      const rightToLeft = html === rtl;
      near(rightToLeft ? field.left : field.right, rightToLeft ? whole.left : whole.right, 1, 'at the end of its place');
      assert.equal(await page.$eval('#leave', (el) => el.checkVisibility({ visibilityProperty: true })), false);
      await page.mouse.click(field.left + 4, field.top + 22);
      await settle(page);
      const [wide, leave] = [await box(page, '.lg-input'), await box(page, '#leave')];
      near(wide.width, whole.width - 52, 1, 'all the place but its button');
      near(rightToLeft ? wide.left - leave.right : leave.left - wide.right, 8, 1, 'the gap');
      await page.keyboard.type('sea');
      await page.click('#else');
      await settle(page);
      near((await box(page, '.lg-input')).width, wide.width, 1, 'it stays open with a text');
      await page.click('#leave');
      await page.evaluate(() => new Promise((done) => setTimeout(done)));
      await settle(page);
      assert.equal((await box(page, '.lg-input')).width, 44);
      assert.deepEqual(await page.evaluate(() => [get('text').value, seen.at(-1), document.activeElement === get('text')]), ['', '', false]);
      await page.close();
    });
  }

  it('Escape leaves the search and nothing else, and without the script it opens and closes too', async () => {
    const page = await open(`<dialog id="around">${search}</dialog>`, { setup: `window.control = LG.initSearch(get('search')); get('around').showModal();` });
    await page.focus('#text');
    await page.keyboard.type('sea');
    await page.keyboard.press('Escape');
    await settle(page);
    assert.deepEqual(await page.evaluate(() => [get('around').open, get('text').value, document.activeElement === get('text')]), [true, '', false]);
    assert.equal((await box(page, '.lg-input')).width, 44);
    await page.evaluate(() => control.destroy());
    await page.focus('#text');
    await page.keyboard.type('sea');
    await settle(page);
    assert.ok((await box(page, '.lg-input')).width > 150);
    await page.click('#leave');
    await page.click('#else');
    await settle(page);
    assert.equal((await box(page, '.lg-input')).width, 44);
    await page.close();
  });

  const cards = `<div style="height: 60px"></div>${['One', 'Two'].map((name) => `<a id="${name}" class="card" href="#${name}" style="display: block; height: 180px; margin: 10px">${name}</a>`).join('')}`;
  const startContext = `window.control = LG.initMenu(get('menu'), { context: document.querySelectorAll('.card'), onSelect: (i, item, card) => seen.push([i, card?.id ?? null]) });`;

  it('a right click opens the menu at that point, for that element', async () => {
    const page = await open(menu([['Share'], ['Delete']]) + cards, { setup: startContext });
    for (const [id, x, y] of [['One', 120, 140], ['Two', 60, 330]]) {
      await page.mouse.click(x, y, { button: 'right' });
      assert.equal(await menuFocus(page, true), 'Share');
      await settle(page);
      const place = await box(page, '#menu');
      near(place.left, x, 1, 'side');
      near(place.top, y + 8, 1, 'top');
      assert.deepEqual(await page.$$eval('[data-lg-held]', (held) => held.map((el) => el.id)), [id]);
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await menuFocus(page, false);
      assert.deepEqual(await page.evaluate(() => [seen.pop(), location.hash, document.querySelectorAll('[data-lg-held]').length]), [[1, id], '', 0]);
    }
    await page.click('#more');
    await menuFocus(page, true);
    await page.keyboard.press('Enter');
    await menuFocus(page, false);
    assert.deepEqual(await page.evaluate(() => seen), [[0, null]], 'from its button it is for no element');
    await page.mouse.click(120, 140, { button: 'right' });
    await menuFocus(page, true);
    await page.mouse.click(380, 780);
    await menuFocus(page, false);
    await page.evaluate(() => control.destroy());
    assert.equal(await page.$('[data-lg-context]'), null);
    await page.close();
  });

  it('a menu with no room under the pointer opens on its other sides', async () => {
    const page = await open(`${menu([['Share'], ['Delete']])}<div class="card" style="position: fixed; inset: 0"></div>`, { setup: startContext });
    await page.mouse.click(370, 780, { button: 'right' });
    await menuFocus(page, true);
    await settle(page);
    const { right, bottom } = await box(page, '#menu');
    near(right, 370, 1, 'side');
    near(bottom, 772, 1, 'bottom');
    await page.close();
  });

  it('the menu of a button that the browser leaves out of the screen goes to its other side', async () => {
    const page = await open(menu([['Share'], ['Delete']]), { setup: `window.control = LG.initMenu(get('menu'));` });
    if (!(await page.evaluate(() => CSS.supports('position-area: block-end')))) return page.close();
    // As Safari 26.0 does once the page has scrolled: the menu is under its button, below the screen.
    await page.evaluate(() => {
      get('more').style.cssText = 'position: fixed; bottom: 20px; left: 20px';
      Object.assign(get('menu').style, { positionTryFallbacks: 'none', translate: '0 150px' });
    });
    await page.click('#more');
    assert.equal(await menuFocus(page, true), 'Share');
    await page.evaluate(() => (get('menu').style.cssText = ''));
    await settle(page);
    const [place, from] = [await box(page, '#menu'), await box(page, '#more')];
    assert.equal(await page.$eval('#menu', (el) => el.getAttribute('data-lg-flip')), 'block');
    near(place.bottom, from.top - 8, 1, 'above its button');
    near(place.left, from.left, 1, 'side');
    await page.keyboard.press('Escape');
    await menuFocus(page, false);
    assert.equal(await page.$eval('#menu', (el) => el.hasAttribute('data-lg-flip')), false);
    // Where it fits, nothing is said.
    await page.evaluate(() => (get('more').style.cssText = 'position: fixed; top: 20px; left: 20px'));
    await page.click('#more');
    await menuFocus(page, true);
    await settle(page);
    assert.equal(await page.$eval('#menu', (el) => el.hasAttribute('data-lg-flip')), false);
    near((await box(page, '#menu')).top, (await box(page, '#more')).bottom + 8, 1, 'under its button');
    await page.close();
  });

  it('a finger that stays opens the menu, and does not follow the link when it leaves', { skip: !chromium }, async () => {
    const page = await open(menu([['Share'], ['Delete']]) + cards + '<div style="height: 2000px"></div>', { setup: startContext });
    const finger = await page.createCDPSession();
    const touch = (type, x, y) => finger.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await touch('touchStart', 120, 140);
    assert.equal(await menuFocus(page, true), 'Share');
    await touch('touchEnd');
    await new Promise((done) => setTimeout(done, 80));
    assert.deepEqual(await page.evaluate(() => [get('menu').matches(':popover-open'), location.hash]), [true, ''], 'it stays when the finger leaves');
    await page.keyboard.press('Escape');
    await menuFocus(page, false);
    // A finger that moves is going somewhere else.
    await touch('touchStart', 120, 300);
    for (let i = 1; i <= 6; i += 1) await touch('touchMove', 120, 300 - i * 20);
    await new Promise((done) => setTimeout(done, 650));
    await touch('touchEnd');
    assert.deepEqual(await page.evaluate(() => [get('menu').matches(':popover-open'), scrollY > 40]), [false, true]);
    await page.close();
  });

  it('the small title appears when the large one is gone', async () => {
    const page = await open(`<b class="lg-title" style="position: fixed; top: 10px">Small</b><h1 class="lg-large-title" style="margin-top: 60px">Large</h1><div style="height: 3000px"></div>`);
    const shown = async (y) => {
      await page.evaluate((y) => scrollTo(0, y), y);
      await frames(page);
      return Number(await page.$eval('.lg-title', (el) => getComputedStyle(el).opacity));
    };
    const top = await page.evaluate(() => Math.round(document.querySelector('.lg-large-title').getBoundingClientRect().bottom));
    assert.equal(await shown(0), 0);
    assert.equal(await page.$eval('.lg-title', (el) => getComputedStyle(el).visibility), 'hidden', 'nobody reads what is not there');
    assert.equal(await shown(top), 1);
    assert.equal(await shown(2000), 1);
    assert.equal(await shown(0), 0);
    await page.close();
  });

  for (const html of ['lang="en"', rtl]) {
    it(`what goes with the bar lies on top of it, and next to it when it gives way (${html})`, async () => {
      const page = await open(`${bar([button('', 'One'), button('', 'Two')])}<div id="player" class="lg-accessory" style="height: 48px"></div><div style="height: 4000px"></div>`, {
        html,
        setup: `LG.initTabBar(get('bar'), { minimize: true });`,
      });
      const [whole, above] = [await box(page, '#bar'), await box(page, '#player')];
      assert.deepEqual([above.left, above.right, above.bottom], [whole.left, whole.right, whole.top - 10]);
      assert.equal(await scrolledTo(page, 900), true);
      await settle(page);
      const [small, beside] = [await box(page, '#bar'), await box(page, '#player')];
      near(beside.top, small.top, 1, 'the same line');
      if (html === rtl) assert.deepEqual([small.left - beside.right, beside.left], [10, above.left]);
      else assert.deepEqual([beside.left - small.right, beside.right], [10, above.right]);
      await page.close();
    });
  }

  it('the main action keeps its color where glass turns solid', async () => {
    const page = await open('<button class="lg-glass lg-btn lg-btn-pill lg-btn-prominent" type="button">Buy</button><button class="lg-glass lg-btn lg-btn-pill" type="button">Not now</button>', firefox ? {} : { media: 'prefers-contrast: more' });
    const [main, other] = await page.$$eval('.lg-btn', (buttons) => buttons.map((el) => getComputedStyle(el).backgroundColor));
    assert.equal(main, 'rgb(0, 100, 212)');
    assert.notEqual(other, main);
    await page.close();
  });

  it('copes with no element and with one that lacks its parts', async () => {
    const page = await open('<div id="empty"></div><dialog id="bare" class="lg-sheet"></dialog>');
    const result = await page.evaluate(() => {
      const none = [LG.initSheet(null), LG.initStepper(null), LG.initSearch(null), LG.initStepper(get('empty')), LG.initSearch(get('empty'))];
      none.forEach((control) => control.destroy());
      const bare = LG.initSheet(get('bare'));
      return [none[0].setDetent(1), bare.setDetent(9), bare.setDetent(-3)];
    });
    assert.deepEqual(result, [0, 1, 0]);
    await page.close();
  });
});
