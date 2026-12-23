import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = (name) => path.join(root, 'src', name);
const dist = (name) => path.join(root, 'dist', name);

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });

for (const name of ['liquid-glass.css', 'liquid-glass.mjs', 'liquid-glass.d.mts', 'liquid-glass.global.d.ts', 'css.d.ts']) {
  fs.copyFileSync(src(name), dist(name));
}

// Classic <script> build: the same source without its exports, wrapped in a function.
const source = fs
  .readFileSync(src('liquid-glass.mjs'), 'utf8')
  .replace(/^export default LiquidGlass;\s*$/m, '')
  .replace(/^export\s+(?=(?:function|const|let|var)\s)/gm, '')
  .trimEnd()
  .split('\n')
  .map((line) => (line ? `  ${line}` : ''))
  .join('\n');

fs.writeFileSync(
  dist('liquid-glass.global.js'),
  `/* Generated from src/liquid-glass.mjs. Do not edit. */
(function (globalScope) {
  'use strict';
${source}

  globalScope.LiquidGlass = LiquidGlass;
})(typeof window !== 'undefined' ? window : globalThis);
`
);
console.log('Built dist/');
