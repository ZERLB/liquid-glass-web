# Liquid Glass Web

[![Tests](https://github.com/ZERLB/liquid-glass-web/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/ZERLB/liquid-glass-web/actions/workflows/tests.yml)

A tab bar with a glass lens that travels from tab to tab, a segmented control, and translucent buttons, labels and text fields, inspired by iOS 26. Plain CSS and JavaScript, no dependencies.

**[See it live](https://zerlb.github.io/liquid-glass-web/)** · [Changelog](./CHANGELOG.md) · [En español](#en-español)

![The glass lens travels from tab to tab over a painting, then a segmented control switches the page to tinted glass and to the dark theme](./demo/demo.webp)

## Install

From a CDN, with no build step:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/ZERLB/liquid-glass-web@1.1.0/dist/liquid-glass.css">

<script type="module">
  import { initTabBar } from 'https://cdn.jsdelivr.net/gh/ZERLB/liquid-glass-web@1.1.0/dist/liquid-glass.mjs';
</script>
```

With npm, from GitHub. This library is not on the npm registry: the `liquid-glass-web` package there is a different project.

```bash
npm install --allow-git=root github:ZERLB/liquid-glass-web#v1.1.0
```

npm 12 blocks packages from Git unless you allow them. Put `allow-git=root` in the `.npmrc` of your project so that `npm ci` works too.

```js
import { initTabBar } from 'liquid-glass-web';
import 'liquid-glass-web/css';
```

Without modules, load `dist/liquid-glass.global.js` and use `window.LiquidGlass`.

## Tab bar

```html
<div id="tabs" class="lg-glass lg-tabbar" role="tablist" aria-label="Sections">
  <span class="lg-lens" aria-hidden="true">
    <span class="lg-lens-fill"></span>
    <span class="lg-lens-bubble"></span>
  </span>
  <button id="tab-home" class="lg-tab" type="button" role="tab" aria-selected="true">
    <svg aria-hidden="true">…</svg>
    <span>Home</span>
  </button>
  <button id="tab-library" class="lg-tab" type="button" role="tab" aria-selected="false">
    <svg aria-hidden="true">…</svg>
    <span>Library</span>
  </button>
</div>

<section role="tabpanel" aria-labelledby="tab-home">…</section>
<section role="tabpanel" aria-labelledby="tab-library" hidden>…</section>
```

```js
const panels = document.querySelectorAll('[role="tabpanel"]');

initTabBar(document.getElementById('tabs'), (index) => {
  panels.forEach((panel, i) => (panel.hidden = i !== index));
});
```

A tab with only an icon needs an `aria-label`.

### Links between pages

Use links inside a `<nav>`, without roles. The lens starts on the one marked as current.

```html
<nav id="nav" class="lg-glass lg-tabbar" aria-label="Main">
  <span class="lg-lens" aria-hidden="true">
    <span class="lg-lens-fill"></span>
    <span class="lg-lens-bubble"></span>
  </span>
  <a class="lg-tab" href="/">Home</a>
  <a class="lg-tab" href="/library" aria-current="page">Library</a>
</nav>
```

### Options

The second argument of `initTabBar` is the `onChange` function or an object:

| Option | Default | What it does |
| --- | --- | --- |
| `onChange(index, item)` | none | Runs after the active tab changes |
| `initialIndex` | the tab marked active in the HTML, or the first | Where the lens starts |
| `duration` | `400` | Length of the trip, in milliseconds |
| `bubbleWidthScale` | `1.18` | How wide the lens gets on the way |
| `bubbleHeightScale` | `1.3` | How tall the lens gets on the way |

It returns a controller:

| Method | What it does |
| --- | --- |
| `moveTo(index)` | Moves the lens and calls `onChange` |
| `setIndex(index)` | Changes the tab with no animation and without calling `onChange` |
| `refresh()` | Measures again. Resizes and added or removed tabs are already followed |
| `destroy()` | Removes listeners and observers |

## Segmented control

```html
<div id="size" class="lg-segmented" role="radiogroup" aria-label="Size">
  <span class="lg-seg-lens" aria-hidden="true"></span>
  <button class="lg-seg-tab" type="button" role="radio" aria-checked="true">Small</button>
  <button class="lg-seg-tab" type="button" role="radio" aria-checked="false">Large</button>
</div>
```

```js
import { initSegmented } from 'liquid-glass-web';

initSegmented(document.getElementById('size'), (index) => console.log(index));
```

It accepts `initialIndex` and `onChange`, and returns `setIndex`, `refresh` and `destroy`. Here `setIndex` moves the lens and calls `onChange`.

## Keyboard and screen readers

| Item | State it keeps up to date | Keyboard |
| --- | --- | --- |
| `role="tab"` | `aria-selected` | One Tab stop. Left, Right, Home and End |
| `role="radio"` | `aria-checked` | One Tab stop. The four arrows, Home and End |
| Link | `aria-current="page"` | Every link is a Tab stop |
| Segment without a role | `aria-pressed` | Every button is a Tab stop |

Left and Right follow the reading direction. The styles also respond to reduced motion, reduced transparency, more contrast and Windows contrast themes, and use solid surfaces where `backdrop-filter` is missing.

## Theme and material

```html
<html data-lg-theme="dark" data-lg-variant="tinted">
```

- **Theme:** follows the system. `data-lg-theme="light"` or `"dark"` fixes it, and so does `setTheme('light' | 'dark' | 'system')`. If your page only has a light design, set `light`, or the controls will turn dark on a dark system.
- **Material:** clear glass by default, which suits icons and calm backgrounds. Over photos or with small labels, use `tinted`, on `<html>` or on one element. `setVariant('clear' | 'tinted')` changes the whole page.

Variables you set in your own `:root` win in light and in dark:

| Variable | Light | Dark | Used for |
| --- | --- | --- | --- |
| `--lg-ink` | `#111112` | `#ffffff` | Text and icons |
| `--lg-ink-muted` | `#52525b` | `#a1a2aa` | Secondary text |
| `--lg-accent` | `#0064d4` | `#4b93ff` | Focus ring |
| `--lg-bg` | `#fafafa` | `#0a0a0a` | Page color, for the scroll fades |
| `--lg-tint-opacity` | `0.72` to `0.78` | `0.62` to `0.72` | Opacity of tinted glass, by component |
| `--lg-tabbar-max-width` | `420px` | same | Width of the bar on large screens |
| `--lg-tabbar-height` | `62px` | same | Height of the bar |

## React

[examples/react-example.tsx](./examples/react-example.tsx) is a typed component that you can copy. It works in Strict Mode.

## Browsers and limits

Checked in Chrome 160, in Firefox 162, and in Safari 27.2 on an iPhone simulator.

The edges do not bend light the way iOS does: browsers have no standard way to do that yet.

## Development

```bash
npm install
npm test            # needs Chrome; CHROME_PATH points to another one
npm run test:types
BROWSER=firefox FIREFOX_PATH=/path/to/firefox npm test
npm run build       # after a change in src/
```

To report a bug or send a change, see [CONTRIBUTING.md](./CONTRIBUTING.md).

## En español

Barra de pestañas con una lente de vidrio que viaja de una a otra, control segmentado, botones, etiquetas y campos de texto translúcidos, inspirados en iOS 26. Es CSS y JavaScript, sin dependencias.

- **Para usarla:** copia el ejemplo de [Tab bar](#tab-bar) y llama a `initTabBar`. Si las pestañas llevan a otras páginas, usa enlaces, como en [Links between pages](#links-between-pages).
- **Vidrio claro o esmerilado:** el claro deja ver el fondo. Sobre fotos o con letras chicas conviene `data-lg-variant="tinted"`.
- **Tema:** sigue al del sistema. Si tu página sólo tiene diseño claro, pon `data-lg-theme="light"`.
- **Accesible:** funciona con teclado y lector de pantalla, de derecha a izquierda, y respeta los ajustes de movimiento, transparencia y contraste.

## License

[MIT](./LICENSE) © 2026 Luis Antonio Rosas Gómez. Not affiliated with Apple. The paintings in the demo are in the public domain, from The Met's Open Access collection.
