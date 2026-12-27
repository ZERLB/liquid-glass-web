// Records demo/demo.webp and demo/preview.jpg from the demo page.
// It needs Chrome (the installed one, or the one in CHROME_PATH) and img2webp, from the WebP tools.
// Every animation is moved forward by hand, frame by frame. A slow computer takes longer to record the same film,
// give or take a frame.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import puppeteer from 'puppeteer-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FRAME = 40; // milliseconds
const QUALITY = 62;
const PASSING = 36; // the quality of what goes past, which nobody sees in detail

const run = promisify(execFile);
await run('img2webp', ['-version']).catch(() => {
  throw new Error('img2webp is missing. It comes with the WebP tools: brew install webp, or the webp package on Linux.');
});

const types = { '.html': 'text/html', '.css': 'text/css', '.mjs': 'text/javascript', '.avif': 'image/avif' };
const server = http.createServer((request, response) => {
  const file = path.join(root, new URL(request.url, 'http://localhost').pathname);
  if (!file.startsWith(root) || !fs.existsSync(file)) return response.writeHead(404).end();
  response.setHeader('content-type', types[path.extname(file)] || 'text/plain').end(fs.readFileSync(file));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

/**
 * A window with a real pixel density. When Chrome only simulates one, as `setViewport` does, it leaves out the masks
 * of the fades in some frames, and they flicker.
 */
const launch = (density) =>
  puppeteer.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: ['--force-color-profile=srgb', '--hide-scrollbars', `--force-device-scale-factor=${density}`],
    defaultViewport: null,
  });
const frames = fs.mkdtempSync(path.join(os.tmpdir(), 'record-demo-'));

/** Runs in the page: a finger to look at, a blur for what scrolls past, and a clock that only moves when told. */
function prepare() {
  document.body.insertAdjacentHTML('beforeend', `
    <svg width="0" height="0" style="position: absolute"><filter id="passing"><feGaussianBlur stdDeviation="0"/></filter></svg>
    <i id="finger" popover="manual" style="position: fixed; inset: 0 auto auto 0; width: 34px; height: 34px; margin: -17px 0 0 -17px;
      padding: 0; border: 1.5px solid rgb(255 255 255 / 0.9); border-radius: 50%; background: rgb(20 20 22 / 0.36);
      box-shadow: 0 1px 5px rgb(0 0 0 / 0.3); pointer-events: none"></i>`);
  const finger = document.getElementById('finger');
  const main = document.querySelector('main');

  const times = new Map();
  const hold = () => {
    document.getAnimations().forEach((animation) => {
      if (times.has(animation) || animation.timeline !== document.timeline) return;
      animation.pause();
      animation.currentTime = 0;
      times.set(animation, 0);
    });
  };
  (function keepHolding() {
    hold();
    requestAnimationFrame(keepHolding);
  })();

  window.film = {
    advance(ms) {
      document.body.getBoundingClientRect(); // starts what the last change animates
      hold();
      times.forEach((time, animation) => {
        times.set(animation, time + ms);
        if (time + ms < animation.effect.getComputedTiming().endTime) return (animation.currentTime = time + ms);
        times.delete(animation);
        animation.finish();
      });
      return times.size;
    },
    point(x, y) {
      finger.hidePopover(); // shown again, it is above a menu that has just opened
      if (x === undefined) return;
      finger.showPopover();
      finger.style.translate = `${x}px ${y}px`;
    },
    scroll(y, speed) {
      window.dispatchEvent(new WheelEvent('wheel')); // the bar only makes room when a person scrolls
      scrollTo(0, y);
      main.style.filter = speed ? 'url(#passing)' : '';
      document.querySelector('#passing feGaussianBlur').setAttribute('stdDeviation', `0 ${Math.abs(speed) / 6}`);
    },
  };
}

async function open(browser, width, height) {
  const page = await browser.newPage();
  page.on('pageerror', (error) => {
    throw error;
  });
  await page.resize({ contentWidth: width, contentHeight: height });
  await page.emulateMediaFeatures([
    { name: 'prefers-color-scheme', value: 'light' },
    { name: 'prefers-reduced-motion', value: 'no-preference' },
  ]);
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html`, { waitUntil: 'networkidle0' });
  await page.evaluate(async () => {
    for (const picture of document.images) picture.loading = 'eager';
    await Promise.all([...document.images].map((picture) => picture.decode()));
  });
  await page.evaluate(prepare);
  return page;
}

const studio = await launch(1.5);
const page = await open(studio, 720, 540);
const scenes = [[]]; // each one a list of frames

/** One frame, once the page has nothing left to draw. */
async function shoot(ms = FRAME, quality = QUALITY) {
  let last;
  const picture = { optimizeForSpeed: true };
  let now = await page.screenshot(picture);
  for (let tries = 0; tries < 8 && !(last && Buffer.compare(last, now) === 0); tries += 1) {
    last = now;
    now = await page.screenshot(picture);
  }
  const file = path.join(frames, `${scenes.length}-${scenes.at(-1).length}.png`);
  fs.writeFileSync(file, now);
  scenes.at(-1).push({ file, ms, quality });
}

const point = (...where) => page.evaluate((x, y) => film.point(x, y), ...where);
const rest = (ms) => (scenes.at(-1).at(-1).ms += ms);
const cut = () => scenes.push([]); // the next frame is a whole one, with nothing left from the last
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

async function play(ms, step, quality) {
  const count = Math.round(ms / FRAME);
  for (let i = 1; i <= count; i += 1) {
    await step?.(ease(i / count));
    await page.evaluate((time) => film.advance(time), FRAME);
    await shoot(FRAME, quality);
  }
}

/** Until everything has arrived. */
async function settle(quality) {
  let moving;
  do {
    moving = await page.evaluate((time) => film.advance(time), FRAME);
    await shoot(FRAME, moving ? quality : QUALITY);
  } while (moving);
}

/** Where a part of an element is, `along` its width from 0 to 1. */
const place = (selector, along = 0.5) =>
  page.$eval(selector, (el, share) => {
    const box = el.getBoundingClientRect();
    return [box.left + box.width * share, box.top + box.height / 2];
  }, along);

async function tap(selector, quality) {
  const where = await place(selector);
  await point(...where);
  await page.mouse.move(...where);
  await page.mouse.down();
  await play(120);
  await page.mouse.up();
  await point();
  await page.mouse.move(0, 0);
  await settle(quality);
}

/** A finger that stays. */
async function hold(where) {
  await point(...where);
  await play(480);
  await page.mouse.click(...where, { button: 'right' });
  await point();
  await page.mouse.move(0, 0);
  await settle();
}

async function drag(from, to, ms) {
  const [x, y] = from;
  await point(x, y);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await play(120);
  await play(ms, async (share) => {
    const now = x + (to[0] - x) * share;
    await page.mouse.move(now, y);
    await point(now, y);
  });
  await page.mouse.up();
  await point();
  await page.mouse.move(0, 0);
  cut();
  await settle();
}

async function scroll(by, ms, x = 560, y = by > 0 ? 440 : 250) {
  const start = await page.evaluate(() => scrollY);
  let last = 0;
  await play(ms, async (share) => {
    await point(x, y - by * share);
    await page.evaluate((top, speed) => film.scroll(top, speed), start + by * share, by * (share - last));
    last = share;
  }, PASSING);
  await page.evaluate((top) => film.scroll(top, 0), start + by);
  await point();
  cut();
}

/** The scroll position that shows a painting between the header and the bottom of the window. */
const showing = (number) =>
  page.$eval(`#gallery figure:nth-of-type(${number}) img`, (el) => Math.round(el.getBoundingClientRect().top + scrollY - 62));

// The story. The gallery first: sort it, and scroll until the bar makes room.
await page.evaluate((y) => scrollTo(0, y), await showing(3));
await shoot(700);
await tap('#sort-button');
rest(600);
await tap('#sort .lg-menu-item:nth-of-type(2)');
cut();
await shoot(500);
await scroll((await showing(1)) + 60, 520);
await settle();
rest(400);

// Hold a painting, and see its sheet.
await hold([250, 230]);
cut();
await shoot(500);
await tap('#painting .lg-menu-item', PASSING);
cut();
await shoot(1100);
await tap('#about-painting .lg-sheet-bar button', PASSING);
cut();
await shoot(300);
await scroll(-60, 200);
await settle();
rest(200);

// Then the lens, the slider and the dark theme.
await drag(await place('#tab-gallery'), await place('#tab-controls'), 640);
rest(200);
await scroll(190, 320);
await settle();
await scroll(-50, 160);
await settle();
rest(200);
await drag(await place('#opacity', 0.72), await place('#opacity', 0.2), 520);
rest(300);
await drag(await place('#theme button:nth-of-type(1)'), await place('#theme button:nth-of-type(3)'), 480);
rest(300);
await drag(await place('#tab-controls'), await place('#tab-gallery'), 560);
rest(900);

/** A WebP animation is a header and a list of frames, so the scenes join one after another. */
function join(animations) {
  const chunks = animations.map((data) => {
    const list = [];
    for (let at = 12; at < data.length; at += list.at(-1).length) {
      const size = data.readUInt32LE(at + 4);
      list.push(data.subarray(at, at + 8 + size + (size % 2)));
    }
    return list;
  });
  const named = (list, name) => list.filter((chunk) => chunk.toString('latin1', 0, 4) === name);
  const [size] = named(chunks[0], 'VP8X');
  chunks.forEach((list) => (size[8] |= named(list, 'VP8X')[0][8])); // what any scene uses, such as transparency
  const body = Buffer.concat([Buffer.from('WEBP'), size, ...named(chunks[0], 'ANIM'), ...chunks.flatMap((list) => named(list, 'ANMF'))]);
  const head = Buffer.from('RIFF0000');
  head.writeUInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
}

// Every scene is compressed at the same time.
const output = path.join(root, 'demo', 'demo.webp');
const animations = await Promise.all(scenes.map(async (scene, i) => {
  const file = path.join(frames, `${i}.webp`);
  const options = scene.flatMap((frame) => ['-d', String(frame.ms), '-lossy', '-q', String(frame.quality), frame.file]);
  await run('img2webp', ['-loop', '0', '-kmin', '0', ...options, '-o', file]);
  return fs.readFileSync(file);
}));
fs.writeFileSync(output, join(animations));

// The picture for links, and for people who asked their system for less motion.
const press = await launch(1);
const card = await open(press, 1200, 630);
await card.evaluate(() => scrollTo(0, 262));
await card.click('#sort-button');
await card.mouse.move(0, 0);
await card.evaluate(() => film.advance(1000));
await card.screenshot({ path: path.join(root, 'demo', 'preview.jpg'), type: 'jpeg', quality: 86 });

const film = scenes.flat();
const seconds = film.reduce((total, { ms }) => total + ms, 0) / 1000;
console.log(`demo/demo.webp: ${film.length} frames, ${seconds.toFixed(1)} s, ${Math.round(fs.statSync(output).size / 1024)} KB`);
fs.rmSync(frames, { recursive: true });
await Promise.all([studio.close(), press.close()]);
server.close();
