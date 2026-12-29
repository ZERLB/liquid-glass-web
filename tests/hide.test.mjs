// initHide: pieces that leave while people scroll down.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { bar, browser, browserName, button, chromium, firefox, open, settle } from './page.mjs';

const tall = '<div style="height:4000px"></div>';
const tabs = bar([button(), button(), button()]);
const start = `window.control = LG.initHide(get('bar'), (hidden) => seen.push(hidden));`;

/**
 * Scroll as someone with a finger, which stays on the screen, with a wheel, or as the page itself. Says how many pixels
 * each piece is away from its place.
 */
const scrollTo = (page, y, { by = 'touchmove', box = 'html', ids = ['bar'] } = {}) =>
  page.evaluate(async (y, by, box, ids) => {
    if (by) dispatchEvent(new Event(by));
    document.querySelector(box).scrollTop = y;
    await new Promise((next) => requestAnimationFrame(() => requestAnimationFrame(next)));
    const away = ids.map((id) => parseFloat(getComputedStyle(get(id)).translate.split(' ')[1]) || 0);
    return ids.length > 1 ? away : away[0];
  }, y, by, box, ids);

/** Take the finger away, wait until a piece that was halfway ends its trip, and say where it is on screen. */
const rest = async (page, id = 'bar') => {
  await page.evaluate(() => dispatchEvent(Object.assign(new Event('touchend'), { touches: [] })));
  await delay(250);
  await settle(page);
  return page.$eval(`#${id}`, (el) => {
    const { top, bottom } = el.getBoundingClientRect();
    return { away: parseFloat(getComputedStyle(el).translate.split(' ')[1]) || 0, out: top >= innerHeight || bottom <= 0, hidden: el.hasAttribute('data-lg-hidden') };
  });
};
const still = { away: 0, out: false, hidden: false };

describe(`hide while scrolling down in ${browserName}`, { skip: !browser, concurrency: firefox ? 1 : 3 }, () => {
  it('leaves with the finger, waits out of sight and comes back on its own', async () => {
    const page = await open(tabs + tall, { setup: start });
    assert.equal(await scrollTo(page, 20), 30, 'one pixel and a half for each one');
    assert.equal(await scrollTo(page, 40), 60);
    assert.equal(await scrollTo(page, 30), 45, 'and back with the finger');
    await scrollTo(page, 400);
    const gone = await rest(page);
    assert.deepEqual([gone.out, gone.hidden], [true, true]);
    await scrollTo(page, 330);
    assert.deepEqual(await rest(page), gone, 'a short way up is not enough');
    await scrollTo(page, 300);
    assert.deepEqual(await rest(page), still);
    assert.deepEqual(await page.evaluate(() => seen), [true, false]);
    await page.close();
  });

  it('halfway, it goes to the nearest end when the scroll stops', async () => {
    const page = await open(tabs + tall, { setup: start });
    assert.ok((await scrollTo(page, 15)) > 0);
    assert.deepEqual(await rest(page), still);
    await scrollTo(page, 80, { by: 'wheel' });
    assert.equal((await rest(page)).out, true);
    await page.close();
  });

  it('changes direction from where it is on the way back', async () => {
    const page = await open(tabs + tall, { setup: start });
    await scrollTo(page, 600);
    await rest(page);
    const halfway = await page.evaluate(async () => {
      let trip;
      const pause = () => {
        [trip] = get('bar').getAnimations().filter((animation) => animation.effect.getKeyframes()[0].translate);
        trip.pause();
        trip.currentTime = 60;
      };
      addEventListener('scroll', pause, { once: true });
      document.documentElement.scrollTop = 500;
      while (!trip) await new Promise((next) => requestAnimationFrame(next));
      return parseFloat(getComputedStyle(get('bar')).translate.split(' ')[1]);
    });
    assert.ok(halfway > 20, `it is at ${halfway}`);
    assert.ok(Math.abs((await scrollTo(page, 504)) - halfway - 6) < 0.2);
    await scrollTo(page, 800);
    assert.equal((await rest(page)).out, true);
    await page.close();
  });

  it('is in its place at both ends of the page, and in one that hardly scrolls', async () => {
    const page = await open(tabs + tall, { setup: start });
    await scrollTo(page, 600);
    assert.equal((await rest(page)).out, true);
    await scrollTo(page, 9999);
    assert.deepEqual(await rest(page), still, 'the end');
    await scrollTo(page, 3000);
    await scrollTo(page, 3100);
    assert.equal((await rest(page)).out, true);
    await scrollTo(page, 0, { by: '' });
    assert.deepEqual(await rest(page), still, 'the start');
    await page.close();
    const short = await open(`${tabs}<div style="height:900px"></div>`, { setup: start });
    assert.equal(await scrollTo(short, 60), 0);
    await short.close();
  });

  it('stays when the page scrolls itself, also after a tab was pressed', async () => {
    const page = await open(tabs + tall, { setup: `${start} LG.initTabBar(get('bar'), () => document.documentElement.scrollTop += 700);` });
    assert.equal(await scrollTo(page, 500, { by: '' }), 0);
    await scrollTo(page, 400);
    await rest(page);
    await page.evaluate(() => (dispatchEvent(new WheelEvent('wheel')), get('bar').querySelectorAll('.lg-tab')[1].click()));
    assert.deepEqual(await rest(page), still);
    assert.ok(await page.evaluate(() => document.documentElement.scrollTop > 1000));
    await page.close();
  });

  it('several pieces leave together, with what sticks out of them', async () => {
    const page = await open(`${tabs}<div id="player" class="lg-glass lg-accessory">Song<b id="dot" style="position:absolute;top:-30px">1</b></div>${tall}`, {
      setup: `window.control = LG.initHide([get('bar'), get('player')]);`,
    });
    const [one, two] = await scrollTo(page, 20, { ids: ['bar', 'player'] });
    assert.deepEqual([one, two], [30, 30]);
    await scrollTo(page, 500);
    assert.equal((await rest(page)).out, true);
    assert.equal((await rest(page, 'player')).out, true);
    assert.ok(await page.$eval('#dot', (el) => el.getBoundingClientRect().top >= innerHeight));
    await page.close();
  });

  it('leaves through the top, and follows the element that scrolls', async () => {
    const page = await open(`<header id="head" class="lg-glass" style="position:fixed;top:10px;left:0;height:50px">Title</header>
      <div id="box" style="height:500px;overflow:auto">${tall}</div>`, { setup: `LG.initHide(get('head'), { edge: 'top', scroller: get('box') });` });
    assert.equal(await scrollTo(page, 20, { box: '#box', ids: ['head'] }), -30);
    await scrollTo(page, 400, { box: '#box', ids: ['head'] });
    const gone = await rest(page, 'head');
    assert.ok(gone.out && gone.away < -60, JSON.stringify(gone));
    await scrollTo(page, 280, { box: '#box', ids: ['head'] });
    assert.deepEqual(await rest(page, 'head'), still);
    await page.close();
  });

  it('comes back for the keyboard, which can always reach it', async () => {
    const page = await open(`<a id="first" href="#x">First</a>${tabs}${tall}`, { setup: start });
    await page.focus('#first');
    await scrollTo(page, 500);
    assert.equal((await rest(page)).out, true);
    await page.keyboard.press('Tab');
    assert.ok(await page.evaluate(() => get('bar').contains(document.activeElement)));
    assert.deepEqual(await rest(page), still);
    assert.equal(await scrollTo(page, 700), 0, 'and stays while it has the focus');
    await page.close();
  });

  it('show() brings it back, and destroy() leaves no trace', async () => {
    const page = await open(tabs + tall, { setup: start });
    await scrollTo(page, 500);
    await rest(page);
    await page.evaluate(() => control.show());
    assert.deepEqual(await rest(page), still);
    await scrollTo(page, 900);
    await rest(page);
    await page.evaluate(() => control.destroy());
    assert.equal(await scrollTo(page, 1300), 0);
    assert.deepEqual(await page.$eval('#bar', (el) => [el.style.translate, el.getAttributeNames().filter((name) => name.startsWith('data-lg-hid'))]), ['', []]);
    await page.evaluate(() => LG.initHide(null).show() ?? LG.initHide([]).destroy());
    await page.close();
  });

  it('with reduced motion it fades in its place', async () => {
    const page = await open(tabs + tall, { media: 'prefers-reduced-motion: reduce', setup: start });
    const look = () => page.$eval('#bar', (el) => [getComputedStyle(el).opacity, getComputedStyle(el).pointerEvents === 'none']);
    assert.equal(await scrollTo(page, 500), 0);
    assert.equal((await rest(page)).hidden, true);
    assert.deepEqual(await look(), ['0', true]);
    await scrollTo(page, 380);
    assert.deepEqual(await rest(page), still);
    assert.deepEqual(await look(), ['1', false]);
    await page.close();
  });

  it('a finger moves it, and nothing happens to it while the finger rests', { skip: !chromium && 'only Chrome has a finger here' }, async () => {
    const page = await open(tabs + tall, { setup: start });
    const session = await page.createCDPSession();
    const touch = (type, y) => session.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 60, y }] });
    await touch('touchStart', 500);
    for (let y = 490; y >= 450; y -= 10) await touch('touchMove', y);
    await delay(400);
    const [scrolled, away] = await page.evaluate(() => [scrollY, parseFloat(getComputedStyle(get('bar')).translate.split(' ')[1])]);
    assert.ok(scrolled > 10 && Math.abs(away - scrolled * 1.5) < 1, `${away} for ${scrolled}`);
    await touch('touchEnd');
    assert.notEqual((await rest(page)).away, away, 'it ends the trip when the finger leaves');
    await page.close();
  });
});
