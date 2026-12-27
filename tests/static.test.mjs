// Checks that need no browser: build output, tokens and package entry points.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const css = read('src/liquid-glass.css');

/** Declarations of the first rule that starts at `selector`, one per line and without indentation. */
function declarations(selector) {
  const start = css.indexOf(selector);
  assert.notEqual(start, -1, `${selector} not found`);
  const open = css.indexOf('{', start);
  return css.slice(open + 1, css.indexOf('}', open)).trim().replace(/\s+/g, ' ');
}

test('dist holds the same files as src', () => {
  for (const file of ['liquid-glass.css', 'liquid-glass.mjs', 'liquid-glass.d.mts', 'liquid-glass.global.d.ts', 'css.d.ts']) {
    assert.equal(read(`dist/${file}`), read(`src/${file}`), `${file}: run npm run build`);
  }
});

test('llms.txt is the skill without its header, and the docs only name what exists', () => {
  assert.ok(read('skills/liquid-glass-web/SKILL.md').endsWith(`\n---\n\n${read('llms.txt')}`), 'run npm run build');
  const { version } = JSON.parse(read('package.json'));
  const types = read('src/liquid-glass.d.mts');
  for (const file of ['README.md', 'llms.txt', 'index.html']) {
    const text = read(file);
    for (const [, name] of text.matchAll(/(?<![\w-])\.?(lg-[a-z-]+)(?![\w*…-])/g)) assert.ok(css.includes(`.${name}`), `${file}: .${name}`);
    for (const [, name] of text.matchAll(/(--lg-[a-z-]+)/g)) assert.ok(css.includes(name) || text.includes(`${name}:`), `${file}: ${name}`);
    for (const [, name] of text.matchAll(/\b(init[A-Z]\w+)\(/g)) assert.ok(types.includes(`function ${name}(`), `${file}: ${name}()`);
    for (const [, named] of text.matchAll(/liquid-glass-web(?:@|#v)(\d+\.\d+\.\d+)/g)) assert.equal(named, version, `${file}: its version`);
  }
});

test('system dark and forced dark share every token', () => {
  assert.equal(
    declarations(':where(:root:not([data-lg-theme="light"])) {'),
    declarations(':where(:root[data-lg-theme="dark"]) {')
  );
  const tinted = (selector) => declarations(selector + ' [data-lg-variant="tinted"],');
  assert.equal(tinted(':root:not([data-lg-theme="light"])'), tinted(':root[data-lg-theme="dark"]'));
});

test('badges and switches stand out from the page, and the white on them stands out too', () => {
  const colors = (selector) => Object.fromEntries([...declarations(selector).matchAll(/(--[\w-]+): (#\w{6})/g)].map(([, name, color]) => [name, color]));
  const luminance = (color) => {
    const [r, g, b] = color.match(/\w\w/g).map((pair) => parseInt(pair, 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (...pair) => {
    const [dark, light] = pair.map(luminance).sort((a, b) => a - b);
    return (light + 0.05) / (dark + 0.05);
  };
  const light = colors(':where(:root) {');
  for (const theme of [light, { ...light, ...colors(':where(:root[data-lg-theme="dark"]) {') }]) {
    for (const [name, onTop] of [['--lg-badge', 4.5], ['--lg-prominent', 4.5], ['--lg-switch-on', 3], ['--lg-switch-off', 3]]) {
      assert.ok(contrast(theme[name], theme['--lg-bg']) >= 3, `${name} ${theme[name]} on ${theme['--lg-bg']}`);
      assert.ok(contrast(theme[name], '#ffffff') >= onTop, `white on ${name} ${theme[name]}`);
    }
    const danger = contrast(theme['--lg-danger'], theme['--lg-bg']);
    assert.ok(danger >= 4.5, `--lg-danger is text: ${danger.toFixed(2)} on ${theme['--lg-bg']}`);
  }
});

test('tokens carry no specificity, so a page can override them', () => {
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g);
  for (const [, selector, body] of rules) {
    if (/--lg-(?:ink|tint|edge|filter|px)\b[^;]*:/.test(body.split(';').map((d) => d.split(':')[0] + ':').join(''))) {
      assert.match(selector.trim(), /^:where\(/, `token set outside :where(): ${selector.trim()}`);
    }
  }
});

test('every package entry point exists', () => {
  const pkg = JSON.parse(read('package.json'));
  const files = [pkg.main, pkg.module, pkg.types, pkg.style, pkg.unpkg, pkg.jsdelivr];
  const collect = (entry) => (typeof entry === 'string' ? files.push(entry) : Object.values(entry).forEach(collect));
  collect(pkg.exports);
  for (const file of files) assert.ok(fs.existsSync(path.join(root, file)), `${file} is missing`);
});

test('the classic script exposes the same API as the module', async () => {
  const sandbox = { window: {} };
  vm.runInNewContext(read('dist/liquid-glass.global.js'), sandbox);
  const { LiquidGlass } = await import('../dist/liquid-glass.mjs');
  assert.deepEqual(Object.keys(sandbox.window.LiquidGlass), Object.keys(LiquidGlass));
});
