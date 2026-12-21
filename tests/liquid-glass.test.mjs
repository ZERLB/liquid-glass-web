import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function createMockElement(tagName, { classes = [], offsetLeft = 0, offsetWidth = 80, clientWidth = 400 } = {}) {
  const attrs = new Map();
  const styleProps = new Map();
  const listeners = new Map();
  const children = [];
  let animCounter = 0;

  const el = {
    tagName,
    classList: {
      contains: (c) => classes.includes(c),
    },
    dataset: {},
    clientWidth,
    scrollWidth: clientWidth,
    offsetLeft,
    offsetWidth,
    style: {
      setProperty: (k, v) => styleProps.set(k, v),
      getPropertyValue: (k) => styleProps.get(k) || '',
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    removeAttribute: (k) => attrs.delete(k),
    addEventListener: (type, fn) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener: (type, fn) => {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type, event = {}) {
      for (const fn of listeners.get(type) || []) fn(event);
    },
    listenerCount(type) {
      return listeners.get(type)?.size || 0;
    },
    focusCalled: 0,
    focus() {
      el.focusCalled += 1;
    },
    animate(_keyframes, _options) {
      const anim = { id: ++animCounter, cancelled: false, cancel() { anim.cancelled = true; } };
      return anim;
    },
    querySelector(sel) {
      const cls = sel.startsWith('.') ? sel.slice(1) : sel;
      for (const child of children) {
        if (child.classList.contains(cls) || child.tagName.toLowerCase() === cls.toLowerCase()) return child;
        const nested = child.querySelector(sel);
        if (nested) return nested;
      }
      return null;
    },
    querySelectorAll(sel) {
      const cls = sel.startsWith('.') ? sel.slice(1) : sel;
      const out = [];
      for (const child of children) {
        if (child.classList.contains(cls) || child.tagName.toLowerCase() === cls.toLowerCase()) out.push(child);
        out.push(...child.querySelectorAll(sel));
      }
      return out;
    },
    appendChild(child) {
      children.push(child);
      return child;
    },
  };
  return el;
}

function createTabBarFixture(tabCount = 4, withLens = true) {
  const bar = createMockElement('NAV', { classes: ['lg-glass', 'lg-tabbar'], clientWidth: 400 });
  if (withLens) {
    const lens = createMockElement('SPAN', { classes: ['lg-lens'] });
    lens.appendChild(createMockElement('SPAN', { classes: ['lg-lens-fill'] }));
    lens.appendChild(createMockElement('SPAN', { classes: ['lg-lens-bubble'] }));
    bar.appendChild(lens);
  }
  for (let i = 0; i < tabCount; i++) {
    const tab = createMockElement('BUTTON', { classes: ['lg-tab'] });
    tab.appendChild(createMockElement('SVG', {}));
    bar.appendChild(tab);
  }
  return bar;
}

test('dist artifacts match source and contain zero internal references', () => {
  const srcCss = fs.readFileSync(path.join(root, 'src/liquid-glass.css'), 'utf8');
  const distCss = fs.readFileSync(path.join(root, 'dist/liquid-glass.css'), 'utf8');
  assert.equal(distCss, srcCss);

  // Balanced braces in CSS
  assert.equal((distCss.match(/\{/g) || []).length, (distCss.match(/\}/g) || []).length);

  // Required features in CSS
  for (const snippet of [
    '[data-lg-variant="tinted"]',
    '.lg-segmented',
    '.lg-fade-top',
    '.lg-fade-bottom',
    '@supports not',
    'prefers-reduced-motion: reduce',
    'prefers-reduced-transparency: reduce',
    'prefers-contrast: more',
  ]) {
    assert.ok(distCss.includes(snippet), `Missing CSS feature: ${snippet}`);
  }

  // Zero local filesystem paths, private IPs, or token patterns across public repo files
  const filesToScan = [
    'README.md',
    'LICENSE',
    'package.json',
    'index.html',
    'scripts/build.mjs',
    'src/liquid-glass.css',
    'src/liquid-glass.mjs',
    'src/liquid-glass.d.ts',
    'dist/liquid-glass.css',
    'dist/liquid-glass.mjs',
    'dist/liquid-glass.global.js',
    'examples/react-example.tsx',
    'tests/liquid-glass.test.mjs',
  ];
  const forbidden = /(?:\/Users\/|\/home\/|\b(?:192\.168|10\.\d+|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\.\d+\.\d+\b|ghp_[A-Za-z0-9]{10,}|github_pat_[A-Za-z0-9_]{10,})/i;
  for (const rel of filesToScan) {
    const content = fs.readFileSync(path.join(root, rel), 'utf8');
    const match = content.match(forbidden);
    assert.equal(match, null, `Unexpected local/private pattern "${match?.[0]}" found in ${rel}`);
  }
});

test('initTabBar handles null, zero tabs, missing lens, and out-of-range clamping', async () => {
  const { initTabBar, setTabBarIndex, moveTabBarTo } = await import('../dist/liquid-glass.mjs');

  const noop = initTabBar(null);
  assert.equal(noop.setIndex(1), 0);
  assert.deepEqual(noop.moveTo(2), []);
  noop.destroy();

  const emptyBar = createTabBarFixture(0, true);
  const emptyCtrl = initTabBar(emptyBar);
  assert.equal(emptyCtrl.setIndex(3), 0);
  assert.deepEqual(emptyCtrl.moveTo(2), []);
  emptyCtrl.destroy();

  const noLensBar = createTabBarFixture(3, false);
  assert.equal(setTabBarIndex(noLensBar, 99), 2);
  assert.equal(noLensBar.dataset.index, '2');
  assert.deepEqual(moveTabBarTo(noLensBar, 0), []);
});

test('moveTabBarTo cancels prior active animations on rapid clicks and destroy cleans listeners', async () => {
  const { initTabBar } = await import('../dist/liquid-glass.mjs');
  const bar = createTabBarFixture(5, true);
  const seen = [];

  const ctrl = initTabBar(bar, {
    onChange(idx) {
      seen.push(idx);
    },
  });

  const firstAnims = ctrl.moveTo(2);
  assert.ok(firstAnims.length >= 4);
  assert.equal(firstAnims.every((a) => !a.cancelled), true);

  // Rapid second click cancels first animation batch before running the new one
  const secondAnims = ctrl.moveTo(4);
  assert.equal(firstAnims.every((a) => a.cancelled), true);
  assert.equal(secondAnims.every((a) => !a.cancelled), true);
  assert.deepEqual(seen, [2, 4]);

  // Keyboard navigation wraps and triggers focus
  let prevented = false;
  bar.dispatch('keydown', { key: 'ArrowRight', preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(bar.dataset.index, '0');
  assert.equal(bar.querySelectorAll('.lg-tab')[0].focusCalled, 1);

  bar.dispatch('keydown', { key: 'End', preventDefault: () => {} });
  assert.equal(bar.dataset.index, '4');

  // Cleanup cancels running animations and removes event listeners
  ctrl.destroy();
  assert.equal(bar.listenerCount('keydown'), 0);
  assert.equal(bar.querySelectorAll('.lg-tab')[0].listenerCount('click'), 0);
});

test('initSegmented computes variable-width lens geometry and supports keyboard nav', async () => {
  const { initSegmented } = await import('../dist/liquid-glass.mjs');
  const track = createMockElement('DIV', { classes: ['lg-segmented'], clientWidth: 320 });
  track.appendChild(createMockElement('SPAN', { classes: ['lg-seg-lens'] }));
  const tabA = createMockElement('BUTTON', { classes: ['lg-seg-tab'], offsetLeft: 4, offsetWidth: 68 });
  const tabB = createMockElement('BUTTON', { classes: ['lg-seg-tab'], offsetLeft: 74, offsetWidth: 112 });
  const tabC = createMockElement('BUTTON', { classes: ['lg-seg-tab'], offsetLeft: 188, offsetWidth: 90 });
  track.appendChild(tabA);
  track.appendChild(tabB);
  track.appendChild(tabC);

  const changes = [];
  const ctrl = initSegmented(track, (idx) => changes.push(idx));

  assert.equal(track.style.getPropertyValue('--lg-seg-x'), '4px');
  assert.equal(track.style.getPropertyValue('--lg-seg-w'), '68px');

  tabB.dispatch('click');
  assert.equal(track.style.getPropertyValue('--lg-seg-x'), '74px');
  assert.equal(track.style.getPropertyValue('--lg-seg-w'), '112px');
  assert.deepEqual(changes, [1]);

  track.dispatch('keydown', { key: 'Home', preventDefault: () => {} });
  assert.equal(track.style.getPropertyValue('--lg-seg-x'), '4px');
  assert.deepEqual(changes, [1, 0]);

  ctrl.destroy();
  assert.equal(track.listenerCount('keydown'), 0);
  assert.equal(tabA.listenerCount('click'), 0);
});

test('global browser bundle attaches window.LiquidGlass with full API', () => {
  const code = fs.readFileSync(path.join(root, 'dist/liquid-glass.global.js'), 'utf8');
  const sandbox = { window: {}, globalThis: null };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(code, sandbox);

  assert.equal(typeof sandbox.window.LiquidGlass.initTabBar, 'function');
  assert.equal(typeof sandbox.window.LiquidGlass.initSegmented, 'function');
  assert.equal(typeof sandbox.window.LiquidGlass.setTheme, 'function');
  assert.equal(typeof sandbox.window.LiquidGlass.setVariant, 'function');
  assert.equal(sandbox.window.LiquidGlass.DURATION, 400);
});
