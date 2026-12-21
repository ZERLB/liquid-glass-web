import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src');
const distDir = path.join(root, 'dist');

fs.mkdirSync(distDir, { recursive: true });

// Copy single-source CSS, ESM, and TypeScript declarations
fs.copyFileSync(path.join(srcDir, 'liquid-glass.css'), path.join(distDir, 'liquid-glass.css'));
fs.copyFileSync(path.join(srcDir, 'liquid-glass.mjs'), path.join(distDir, 'liquid-glass.mjs'));
fs.copyFileSync(path.join(srcDir, 'liquid-glass.d.ts'), path.join(distDir, 'liquid-glass.d.ts'));

// Generate global browser bundle (IIFE) from the exact same ESM source
const esmSource = fs.readFileSync(path.join(srcDir, 'liquid-glass.mjs'), 'utf8');
const stripped = esmSource
  .replace(/^export default LiquidGlass;\s*$/m, '')
  .replace(/^export\s+(?=(?:function|const|let|var)\s)/gm, '');

const globalBundle = `/* Generated from src/liquid-glass.mjs — do not edit directly */\n(function (globalScope) {\n  'use strict';\n${stripped
  .split('\n')
  .map((line) => (line ? '  ' + line : ''))
  .join('\n')}\n  globalScope.LiquidGlass = LiquidGlass;\n})(typeof window !== 'undefined' ? window : globalThis);\n`;

fs.writeFileSync(path.join(distDir, 'liquid-glass.global.js'), globalBundle);
console.log('Built dist/liquid-glass.{css,mjs,global.js,d.ts}');
