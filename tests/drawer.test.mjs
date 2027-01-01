// The drawer at the side and the notices, in a real browser.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { browser, browserName, chromium, firefox, open, settle, webkit } from './page.mjs';

const rtl = 'lang="ar" dir="rtl"';
const box = (page, selector) => page.$eval(selector, (el) => (({ left, top, right, bottom, width, height }) => ({ left, top, right, bottom, width, height }))(el.getBoundingClientRect()));
const frames = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
const near = (a, b, within, message) => assert.ok(Math.abs(a - b) <= within, `${message ?? 'distance'}: ${a} and ${b}`);
const tall = '<div style="height: 3000px"></div>';

const links = (count) => Array.from({ length: count }, (_, i) => `<a id="link-${i}" class="lg-menu-item" href="#place-${i}">Place ${i}</a>`).join('');
const drawer = (content = links(3), classes = '') => `
  <button id="open" class="lg-btn" type="button" command="show-modal" commandfor="drawer">Open</button>
  <dialog id="drawer" class="lg-glass lg-drawer ${classes}" closedby="any" aria-label="Menu"><nav>${content}</nav></dialog>${tall}`;
const startDrawer = `window.control = LG.initDrawer(get('drawer')); get('drawer').addEventListener('close', () => seen.push('closed'));`;
const isOpen = (page) => page.$eval('#drawer', (el) => el.open);
const show = async (page) => {
  await page.click('#open');
  await settle(page);
};

/** Pull the drawer `by` pixels to the left, from a place inside it. A slow hand stops before it lets go. */
async function pull(page, by, { quick = false, from = [200, 500], down = 0 } = {}) {
  const [x, y] = from;
  await page.evaluate(() => addEventListener('pointerdown', ({ pointerId }) => (window.finger = pointerId), { once: true, capture: true }));
  await page.mouse.move(x, y);
  await page.mouse.down();
  let meanwhile = null;
  if (quick) {
    // In one go, or a busy computer would turn it into a slow one.
    await page.evaluate((x, y, by) => {
      const at = performance.now();
      const send = (type, share, after) => {
        while (performance.now() < at + after);
        get('drawer').dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true, pointerId: finger, buttons: type === 'pointerup' ? 0 : 1, clientX: x - by * share, clientY: y }));
      };
      send('pointermove', 0.5, 16);
      send('pointermove', 1, 32);
      send('pointerup', 1, 40);
    }, x, y, by);
  } else {
    await page.mouse.move(Math.max(1, Math.min(389, x - by)), y + down, { steps: 8 }); // Firefox does not let a mouse out of the page
    await frames(page);
    await delay(120);
    meanwhile = await box(page, '#drawer');
  }
  await page.mouse.up();
  await settle(page);
  return meanwhile;
}

describe(`drawers in ${browserName}`, { skip: !browser, concurrency: firefox ? 1 : 4 }, () => {
  it('a drawer comes from the left, as tall as the screen, and takes the focus', async () => {
    const page = await open(drawer(), { setup: startDrawer });
    await show(page);
    const place = await box(page, '#drawer');
    near(place.left, 8, 1, 'left');
    near(place.top, 8, 1, 'top');
    near(place.width, 320, 1, 'width');
    near(place.height, 784, 1, 'height');
    assert.equal(await page.evaluate(() => get('drawer').contains(document.activeElement)), true);
    await page.setViewport({ width: 320, height: 800 });
    near((await box(page, '#drawer')).width, 264, 1, 'it leaves room to press outside');
    await page.keyboard.press('Escape');
    await settle(page);
    assert.equal(await isOpen(page), false);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'open', 'the focus goes back');
    await page.close();
  });

  it('it comes from the side where people start to read, or from the other one', async () => {
    for (const [html, classes, side] of [[rtl, '', 'right'], ['lang="en"', 'lg-drawer-end', 'right'], [rtl, 'lg-drawer-end', 'left']]) {
      const page = await open(drawer(links(3), classes), { setup: startDrawer, html });
      assert.ok((await box(page, '#drawer')).width === 0, 'closed');
      await show(page);
      const place = await box(page, '#drawer');
      near(side === 'left' ? place.left : 390 - place.right, 8, 1, `${html} ${classes}`);
      // The hand of the other tests goes left, so here it goes to the side of each one.
      await pull(page, side === 'left' ? 200 : -200, { from: [side === 'left' ? 200 : 190, 500] });
      assert.equal(await isOpen(page), false, `${html} ${classes}: it leaves to its side`);
      await page.close();
    }
  });

  it('the page behind stays still under a wheel', async () => {
    const page = await open(drawer(links(40)), { setup: startDrawer });
    const wheel = (deltaY) => (webkit ? page.mouse.wheel(0, deltaY) : page.mouse.wheel({ deltaY })); // Playwright takes two numbers
    const places = () => page.evaluate(() => [scrollY, get('drawer').scrollTop]);
    const turn = async (x, y) => {
      await page.mouse.move(x, y);
      for (let turn = 0; turn < 12; turn += 1) await wheel(400);
      for (let before = null, now = await places(); String(before) !== String(now); now = await places()) {
        before = now;
        await delay(250); // until nothing moves any more
      }
      return places();
    };
    // The wheel does move this page: without the drawer it goes down.
    assert.ok((await turn(370, 400))[0] > 100, 'the wheel works');
    await page.evaluate(() => scrollTo(0, 0));
    await show(page);
    assert.equal((await turn(370, 400))[0], 0, 'over what is behind'); // Safari moves the list of the drawer from there
    await page.evaluate(() => (get('drawer').scrollTop = 0));
    const [pageTop, listTop] = await turn(200, 400);
    assert.ok(pageTop === 0 && listTop > 100, `over its list, only the list moves: ${pageTop} and ${listTop}`);
    // At the end of its list, the wheel does not go on to the page.
    assert.deepEqual(await turn(200, 400), [0, listTop], 'at the end of its list');
    await page.close();
  });

  it('a hand sends it back to its side, and a short pull is not enough', async () => {
    const page = await open(drawer(), { setup: startDrawer });
    await show(page);
    const held = await pull(page, 60);
    near(held.left, 8 - 53, 9, 'it follows the hand');
    assert.equal(await isOpen(page), true);
    near((await box(page, '#drawer')).left, 8, 1, 'back in its place');
    const away = await pull(page, -80);
    near(away.left, 8, 1, 'it does not come off its side');
    await pull(page, 200);
    assert.equal(await isOpen(page), false);
    await show(page);
    near((await box(page, '#drawer')).left, 8, 1, 'it opens in its place again');
    await pull(page, 70, { quick: true });
    assert.equal(await isOpen(page), false, 'a flick sends it away');
    await page.waitForFunction(() => seen.length === 2, { timeout: 5000 }); // the event comes a little after it closes
    assert.deepEqual(await page.evaluate(() => [seen, get('drawer').style.translate, get('drawer').hasAttribute('data-lg-pulling')]), [['closed', 'closed'], '', false]);
    await page.close();
  });

  it('a hand that goes up or down is for its list, and the end of a pull does not press what is under it', async () => {
    const page = await open(drawer(links(40)), { setup: `${startDrawer} get('link-5').addEventListener('click', () => seen.push('pressed'));` });
    await show(page);
    const link = await box(page, '#link-5');
    const from = [link.left + 150, link.top + 20];
    const held = await pull(page, 4, { from, down: 120 });
    near(held.left, 8, 1, 'it does not move sideways');
    assert.equal(await page.$eval('#drawer', (el) => el.hasAttribute('data-lg-pulling')), false);
    await pull(page, 50, { from });
    assert.deepEqual(await page.evaluate(() => [seen, get('drawer').open, location.hash]), [[], true, ''], 'the link was not followed');
    await page.click('#link-5');
    await page.waitForFunction(() => seen.includes('closed'), { timeout: 5000 }); // where it closes at once, the event comes a little later
    await settle(page);
    assert.deepEqual(await page.evaluate(() => [seen, get('drawer').open, location.hash]), [['pressed', 'closed'], false, '#place-5'], 'a press follows it and closes the drawer');
    await page.close();
  });

  it('a link that opens somewhere else leaves it open, and a page with something to save keeps it', async () => {
    const content = '<a id="new" class="lg-menu-item" href="/nowhere" target="_blank">New tab</a><input id="field" value="some text">';
    const page = await open(drawer(content), { setup: `${startDrawer} get('new').addEventListener('click', (e) => e.preventDefault());` });
    await show(page);
    await page.click('#new');
    await frames(page);
    assert.equal(await isOpen(page), true, 'new tab');
    const field = await box(page, '#field');
    const held = await pull(page, 100, { from: [field.left + 80, field.top + field.height / 2] });
    near(held.left, 8, 1, 'a field keeps the hand for its text');
    await page.evaluate(() => get('drawer').addEventListener('cancel', (event) => (event.preventDefault(), seen.push('asked'))));
    await pull(page, 220);
    if (await page.evaluate(() => typeof get('drawer').requestClose === 'function')) {
      assert.deepEqual(await page.evaluate(() => [seen, get('drawer').open]), [['asked'], true]);
      near((await box(page, '#drawer')).left, 8, 1, 'back in its place');
    }
    await page.close();
  });

  it('a press outside closes it, and destroy() leaves a dialog that only opens and closes', async () => {
    const page = await open(drawer(), { setup: startDrawer });
    await show(page);
    await page.mouse.click(370, 400);
    await settle(page);
    assert.equal(await isOpen(page), false, 'outside');
    await page.evaluate(() => control.destroy());
    await show(page);
    await pull(page, 220);
    assert.deepEqual(await page.evaluate(() => [get('drawer').open, get('drawer').hasAttribute('data-lg-ready')]), [true, false]);
    await page.close();
  });

  it('where the browser takes a closed dialog away at once, a drawer goes out first', { skip: chromium }, async () => {
    const page = await open(drawer(), { setup: startDrawer });
    await show(page);
    await page.evaluate(() => {
      const send = (type, clientX, buttons) => get('drawer').dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true, pointerId: 1, buttons, clientX, clientY: 500 }));
      get('drawer').setPointerCapture = () => {};
      get('drawer').hasPointerCapture = () => true;
      send('pointerdown', 300, 1);
      send('pointermove', 290, 1);
      send('pointermove', 20, 1); // so far that it leaves at any speed
      send('pointerup', 20, 0);
    });
    assert.equal(await isOpen(page), true);
    await settle(page);
    assert.equal(await isOpen(page), false);
    assert.equal(await page.$eval('#drawer', (el) => el.style.translate + el.getAnimations().length), '0');
    await show(page);
    near((await box(page, '#drawer')).left, 8, 1, 'in its place');
    await page.close();
  });

  it('with less motion it fades instead of sliding', async () => {
    const page = await open(drawer(), { setup: startDrawer, media: 'prefers-reduced-motion: reduce' });
    await page.click('#open');
    assert.equal(await page.$eval('#drawer', (el) => getComputedStyle(el).translate), 'none');
    await settle(page);
    near((await box(page, '#drawer')).left, 8, 1, 'left');
    await page.close();
  });
});

const toastPage = (setup = '', options = {}) => open(`<button id="other" type="button">Other</button>${tall}`, { setup, ...options });
const count = (page) => page.$$eval('.lg-toast', (all) => all.length);
const appears = (page, howMany = 1) => page.waitForFunction((howMany) => document.querySelectorAll('.lg-toast').length >= howMany, { timeout: 5000 }, howMany);
const leaves = (page) => page.waitForFunction(() => !document.querySelector('.lg-toast'), { timeout: 5000 });

describe(`notices in ${browserName}`, { skip: !browser, concurrency: firefox ? 1 : 4 }, () => {
  it('a notice comes at the top, in a place that a screen reader follows, and leaves on its own', async () => {
    const page = await toastPage(`window.notice = LG.toast('Saved', { duration: 2500 });`);
    await appears(page);
    await settle(page);
    assert.deepEqual(
      await page.$eval('.lg-toasts', (stack) => [stack.getAttribute('role'), stack.matches(':popover-open'), stack.parentNode === document.body, stack.textContent, notice.element === stack.firstChild]),
      ['log', true, true, 'Saved', true]
    );
    const place = await box(page, '.lg-toast');
    near(place.top, 12, 1, 'top');
    near(place.left + place.width / 2, 195, 1, 'in the middle');
    assert.ok(place.height >= 44, `tall enough for a finger: ${place.height}`);
    await leaves(page);
    await page.close();
  });

  it('its words are text, and its icon and its button are in it', async () => {
    const page = await toastPage(`
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      window.notice = LG.toast('<img src=x onerror="seen.push(1)"> & more', { duration: 0, icon, action: { label: 'Undo', onSelect: () => seen.push('undone') } });`);
    await appears(page);
    await settle(page);
    assert.deepEqual(
      await page.$eval('.lg-toast', (el) => [el.querySelector('img'), el.querySelector('span').textContent, el.firstElementChild.tagName, el.lastElementChild.textContent, el.lastElementChild.type]),
      [null, '<img src=x onerror="seen.push(1)"> & more', 'svg', 'Undo', 'button']
    );
    const target = await box(page, '.lg-toast-action');
    assert.ok(target.height >= 44 && target.width >= 44, `a place for a finger: ${target.width} by ${target.height}`);
    await page.click('.lg-toast-action');
    await leaves(page);
    await page.click('.lg-toast-action').catch(() => {});
    assert.deepEqual(await page.evaluate(() => seen), ['undone']);
    await page.close();
  });

  it('it waits while a pointer is over it or the focus is in it, and Escape sends it away', async () => {
    const page = await toastPage(`window.notice = LG.toast('Moved to the archive', { duration: 1500, action: { label: 'Undo' } });`);
    await appears(page);
    await settle(page); // it is where it will be
    const place = await box(page, '.lg-toast');
    await page.mouse.move(place.left + 20, place.top + place.height / 2);
    await delay(2200);
    assert.equal(await count(page), 1, 'under the pointer');
    await page.focus('.lg-toast-action');
    await page.mouse.move(200, 600);
    await delay(2200);
    assert.equal(await count(page), 1, 'with the focus');
    await page.keyboard.press('Escape');
    await leaves(page);
    // The other way around: when the pointer leaves, the time goes on.
    await page.evaluate(() => (window.notice = LG.toast('Again', { duration: 1500 })));
    await appears(page);
    await settle(page);
    const again = await box(page, '.lg-toast');
    await page.mouse.move(again.left + 20, again.top + again.height / 2);
    await delay(2200);
    assert.equal(await count(page), 1);
    await page.mouse.move(200, 600);
    await leaves(page);
    await page.close();
  });

  it('the newest one is next to its edge, only three stay, and each one can be sent away', async () => {
    const page = await toastPage(`window.notices = ['One', 'Two', 'Three', 'Four'].map((text) => LG.toast(text, { duration: 0, edge: 'bottom' }));`);
    await appears(page, 3);
    await page.waitForFunction(() => document.querySelectorAll('.lg-toast').length === 3, { timeout: 5000 });
    await settle(page);
    const places = await page.$$eval('.lg-toast', (all) => all.map((el) => [el.textContent, Math.round(el.getBoundingClientRect().bottom)]));
    assert.deepEqual(places.map(([text]) => text), ['Two', 'Three', 'Four']);
    near(places[2][1], 800 - 12, 1, 'the last one at the bottom');
    assert.ok(places[0][1] < places[1][1] && places[1][1] < places[2][1], 'the others above it');
    assert.equal(await page.$eval('.lg-toasts', (stack) => stack.getAttribute('data-lg-edge')), 'bottom');
    await page.evaluate(() => (notices[2].dismiss(), notices[2].dismiss(), notices[1].dismiss(), notices[0].dismiss()));
    await page.waitForFunction(() => document.querySelectorAll('.lg-toast').length === 1, { timeout: 5000 });
    assert.equal(await page.$eval('.lg-toast', (el) => el.textContent), 'Four');
    // The top has its own place.
    await page.evaluate(() => LG.toast('Top', { duration: 0 }));
    await page.waitForFunction(() => document.querySelectorAll('.lg-toasts').length === 2 && document.querySelectorAll('.lg-toast').length === 2, { timeout: 5000 });
    await page.close();
  });

  it('a finger sends it back to its edge, and a short push is not enough', async () => {
    const page = await toastPage(`window.notice = LG.toast('Saved', { duration: 0 }); Element.prototype.setPointerCapture = () => {};`);
    await appears(page);
    await settle(page);
    const push = (by, type = 'pointerup') =>
      page.evaluate((by, type) => {
        const send = (type, clientY, buttons) => notice.element.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true, pointerId: 7, pointerType: 'touch', buttons, clientX: 195, clientY }));
        send('pointerdown', 40, 1);
        send('pointermove', 40 - by / 2, 1);
        send('pointermove', 40 - by, 1);
        const held = notice.element.style.translate;
        send(type, 40 - by, 0);
        return held;
      }, by, type);
    assert.equal(await push(-30), '', 'not away from its edge');
    assert.equal(await push(16), '0px -16px', 'it follows the finger');
    await settle(page);
    assert.deepEqual(await page.$eval('.lg-toast', (el) => [el.style.translate, el.hasAttribute('data-lg-pulling')]), ['', false]);
    near((await box(page, '.lg-toast')).top, 12, 1, 'back in its place');
    await push(40, 'pointercancel');
    await settle(page);
    assert.equal(await count(page), 1, 'the browser took the finger: it stays');
    await push(40);
    await leaves(page);
    await page.close();
  });

  it('over a dialog that stops the page its button still works, and it goes on when the dialog closes', async () => {
    const page = await toastPage(`get('other').addEventListener('click', () => seen.push('page'));`);
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', '<dialog id="sheet" class="lg-glass lg-sheet" aria-label="Sheet"><p>Something to do</p></dialog>');
      get('sheet').showModal();
      window.notice = LG.toast('Saved', { duration: 0, action: { label: 'Undo', onSelect: () => seen.push('undone') } });
    });
    await appears(page);
    await settle(page);
    assert.equal(await page.$eval('.lg-toasts', (stack) => stack.parentNode.id), 'sheet');
    const sheet = await box(page, '#sheet');
    const place = await box(page, '.lg-toast');
    near(place.top, 12, 1, 'at the top of the screen, not of the dialog');
    assert.ok(place.bottom < sheet.top || sheet.top < 60, 'the dialog does not cut it');
    await page.click('.lg-toast-action');
    await leaves(page);
    assert.deepEqual(await page.evaluate(() => seen), ['undone']);
    await page.evaluate(() => {
      window.notice = LG.toast('Sent', { duration: 0 });
    });
    await appears(page);
    await page.evaluate(() => get('sheet').close());
    await settle(page);
    await frames(page);
    assert.deepEqual(await page.$eval('.lg-toasts', (stack) => [stack.parentNode === document.body, stack.matches(':popover-open'), stack.textContent]), [true, true, 'Sent']);
    near((await box(page, '.lg-toast')).top, 12, 1, 'still at the top');
    // A dialog that opens later does not cover the next one.
    await page.evaluate(() => (notice.dismiss(), get('sheet').showModal()));
    await leaves(page);
    await page.evaluate(() => (window.notice = LG.toast('Over it', { duration: 0, action: { label: 'See' , onSelect: () => seen.push('seen') } })));
    await appears(page);
    await settle(page);
    await page.click('.lg-toast-action');
    assert.deepEqual(await page.evaluate(() => seen), ['undone', 'seen']);
    await page.close();
  });

  it('a dialog that opens over a notice takes it in, with its button, and gives it back when it closes', async () => {
    const page = await toastPage(`window.notice = LG.toast('Saved', { duration: 0, action: { label: 'Undo', onSelect: () => seen.push('undone') } });`);
    await appears(page);
    await settle(page);
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', '<dialog id="sheet" class="lg-glass lg-sheet" aria-label="Sheet"><p>Something to do</p></dialog>');
      get('sheet').showModal();
    });
    await page.waitForFunction(() => document.querySelector('.lg-toasts').parentNode.id === 'sheet', { timeout: 5000 });
    await settle(page);
    assert.deepEqual(await page.$eval('.lg-toasts', (stack) => [stack.matches(':popover-open'), stack.textContent, notice.element.isConnected]), [true, 'SavedUndo', true]);
    near((await box(page, '.lg-toast')).top, 12, 1, 'still at the top of the screen');
    await page.evaluate(() => get('sheet').close());
    await page.waitForFunction(() => document.querySelector('.lg-toasts').parentNode === document.body, { timeout: 5000 });
    await page.evaluate(() => get('sheet').showModal());
    await page.waitForFunction(() => document.querySelector('.lg-toasts').parentNode.id === 'sheet', { timeout: 5000 });
    await settle(page);
    await page.click('.lg-toast-action');
    await leaves(page);
    assert.deepEqual(await page.evaluate(() => seen), ['undone']);
    await page.close();
  });

  it('with less motion it fades, and on paper it is not there', async () => {
    const page = await toastPage(`window.notice = LG.toast('Saved', { duration: 0 });`, { media: 'prefers-reduced-motion: reduce' });
    await appears(page);
    assert.deepEqual(await page.$eval('.lg-toast', (el) => el.getAnimations().map((animation) => Object.keys(animation.effect.getKeyframes()[0]).includes('translate'))), [false]);
    await settle(page);
    if (firefox) return page.close(); // it cannot be asked to show the page as on paper
    await page.emulateMediaType('print');
    assert.equal(await page.$eval('.lg-toasts', (stack) => getComputedStyle(stack).display), 'none');
    await page.close();
  });
});
