# Liquid Glass Web

[![Tests](https://github.com/ZERLB/liquid-glass-web/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/ZERLB/liquid-glass-web/actions/workflows/tests.yml)

A tab bar with a glass lens that travels from tab to tab, slides under a finger and makes room for the page while you scroll. With it, a menu, a slider, a switch, a segmented control, badges, and translucent buttons, labels and text fields, inspired by iOS 26. In Chrome and Edge the glass bends the light at its edges. Plain CSS and JavaScript, no dependencies.

**[See it live](https://zerlb.github.io/liquid-glass-web/)** · [Changelog](./CHANGELOG.md) · [En español](#en-español)

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="./demo/preview.jpg">
  <img src="./demo/demo.webp" alt="A finger opens a glass menu over Hokusai’s great wave and picks an order for the paintings. As the page scrolls, the tab bar shrinks to one round button with the search field beside it, and comes back when the page goes up. Then the finger slides the glass lens to another tab, moves a slider and slides the theme to dark">
</picture>

## Install

From a CDN, with no build step:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/ZERLB/liquid-glass-web@1.4.0/dist/liquid-glass.css">

<script type="module">
  import { initTabBar } from 'https://cdn.jsdelivr.net/gh/ZERLB/liquid-glass-web@1.4.0/dist/liquid-glass.mjs';
</script>
```

With npm, from GitHub. This library is not on the npm registry: the `liquid-glass-web` package there is a different project.

```bash
npm install --allow-git=root github:ZERLB/liquid-glass-web#v1.4.0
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

On a page that none of them leads to, mark none: the bar has no lens there. A button of the bar that opens a menu or a dialog, with `popovertarget` or `command`, leaves the lens where it is.

### Badges

Put the count after the icon and the label. An empty badge is a dot.

```html
<button class="lg-tab" type="button" role="tab" aria-selected="false">
  <svg aria-hidden="true">…</svg>
  <span>Inbox</span>
  <span class="lg-badge">3</span>
</button>
```

Screen readers say the count with the name of the tab. A dot has nothing to say, so give that tab an `aria-label` such as “Inbox, new messages”. In a tab without an icon, put the badge inside the label. Badges also work in `.lg-btn`, `.lg-pill` and `.lg-seg-tab`.

### Make room for the page

With `minimize`, scrolling down leaves only the active tab, as in iOS 26. The whole bar comes back when people scroll up, press that tab or reach it with the keyboard.

```js
initTabBar(document.getElementById('tabs'), { minimize: true });
```

`true` follows the page. If an element of yours scrolls instead, pass that element. It is meant for tabs with an icon, and does nothing in a `.lg-tabbar-inline`. When your page changes the tab itself, for example to mark the section on screen, the bar stays as it is.

While only one tab shows, the bar has the attribute `data-lg-minimized`. The demo uses it to slide its search field into the free space:

```css
:root:has(#tabs[data-lg-minimized]) .search { /* … */ }
```

### Options

The second argument of `initTabBar` is the `onChange` function or an object:

| Option | Default | What it does |
| --- | --- | --- |
| `onChange(index, item)` | none | Runs after the active tab changes |
| `initialIndex` | the tab marked active in the HTML, or the first | Where the lens starts. `-1` is no tab |
| `drag` | `true` | Press the lens and slide it: the tab under it opens on release |
| `minimize` | `false` | Leave only the active tab while people scroll down. `true` or the element that scrolls |
| `duration` | `400` | Length of the trip, in milliseconds |
| `bubbleWidthScale` | `1.18` | How wide the lens gets on the way |
| `bubbleHeightScale` | `1.3` | How tall the lens gets on the way |

With `drag`, a sideways swipe that starts on the bar moves the lens. Up and down still scroll the page.

It returns a controller:

| Method | What it does |
| --- | --- |
| `moveTo(index)` | Moves the lens and calls `onChange`. `-1` leaves no active tab |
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

It accepts `initialIndex`, `drag` and `onChange`, and returns `setIndex`, `refresh` and `destroy`. Here `setIndex` moves the lens and calls `onChange`. When the options do not fit, a swipe scrolls them instead of dragging the lens.

### In a form

With native radio buttons it sends its value, works with the keyboard and can be reset with its form, and needs no ARIA. Without the script it still works, and only loses the trip of the lens.

```html
<fieldset id="size" class="lg-segmented">
  <span class="lg-seg-lens" aria-hidden="true"></span>
  <label class="lg-seg-tab"><input type="radio" name="size" value="s" checked>Small</label>
  <label class="lg-seg-tab"><input type="radio" name="size" value="l">Large</label>
</fieldset>
```

## Menu

A native popover that opens next to its button, above it or to its other side when there is no room.

```html
<button class="lg-glass lg-btn lg-btn-pill" type="button" popovertarget="more">More</button>

<div id="more" class="lg-glass lg-menu" popover>
  <button class="lg-menu-item" type="button"><svg aria-hidden="true">…</svg>Share</button>
  <button class="lg-menu-item" type="button">Duplicate</button>
  <hr>
  <button class="lg-menu-item" type="button">Delete</button>
</div>
```

```js
import { initMenu } from 'liquid-glass-web';

initMenu(document.getElementById('more'), (index, item) => console.log(item.textContent));
```

It opens and closes without the script, which adds the arrow keys, the roles for screen readers and the function that runs when an item is chosen. Items can be links. For a choice that stays marked, give the items `role="menuitemradio"` or `role="menuitemcheckbox"`, with `aria-checked`. Several buttons can open the same menu.

`initMenu` returns `destroy`.

## Slider

```html
<label for="volume">Volume</label>
<input id="volume" class="lg-slider" type="range" value="40">
```

It is a range input, so `min`, `max`, `step` and `disabled` work as always, and it fills up to its value with no script.

## Switch

```html
<label>
  Sound
  <input class="lg-switch" type="checkbox" role="switch" checked>
</label>
```

It is a checkbox, so it needs no script, works with the keyboard and goes along with its form.

## Buttons

`.lg-btn` is round, for an icon. Add `.lg-btn-pill` for a text label. To put several in one piece of glass:

```html
<div class="lg-glass lg-group">
  <button class="lg-btn" type="button" aria-label="Back"><svg aria-hidden="true">…</svg></button>
  <button class="lg-btn lg-btn-pill" type="button">Edit</button>
</div>
```

## Bent edges

`refract` bends what is behind a `.lg-glass` element, at its edges.

```js
import { refract } from 'liquid-glass-web';

refract(document.getElementById('tabs'));
```

It works in Chrome, Edge and other browsers based on Chromium, on `https` or `localhost`. In the others it does nothing and the glass stays plain. `canRefract()` tells you which case you are in.

| Option | Default | What it does |
| --- | --- | --- |
| `depth` | `12` | How far from the edge the light starts to bend, in pixels |
| `strength` | `24` | How far the picture moves right at the edge, in pixels |

It returns `refresh` and `destroy`, and follows the size of the element on its own. It draws a `data:` image, so a page with a Content Security Policy needs `data:` in `img-src`.

## Scroll fades

Two layers soften the page under floating controls. Place them at the end of `<body>`:

```html
<div class="lg-fade-top"></div>
<div class="lg-fade-bottom"><span></span></div>
```

The bottom one is thin, for pages of pictures. When text scrolls behind the tab bar, let it cover the whole bar:

```css
:root {
  --lg-fade-bottom-height: 116px;
  --lg-fade-bottom-opacity: 1;
}
```

## Keyboard and screen readers

| Item | State it keeps up to date | Keyboard |
| --- | --- | --- |
| `role="tab"` | `aria-selected` | One Tab stop. Left, Right, Home and End |
| `role="radio"` | `aria-checked` | One Tab stop. The four arrows, Home and End |
| Link | `aria-current="page"` | Every link is a Tab stop |
| Segment without a role | `aria-pressed` | Every button is a Tab stop |
| Segment with a radio button | `checked`, by the browser | One Tab stop. The four arrows |
| Menu item | `aria-checked`, in a choice | Up, Down, Home, End, or its first letter. Escape closes. Up or Down opens it from its button |
| Slider | its value, by the browser | One Tab stop. The four arrows, Home and End |
| Switch | `checked`, by the browser | One Tab stop. Space |

Left and Right follow the reading direction. The styles also respond to reduced motion, reduced transparency, more contrast and Windows contrast themes, and use solid surfaces where `backdrop-filter` is missing.

## Theme and material

```html
<html data-lg-theme="dark" data-lg-variant="tinted">
```

- **Theme:** follows the system. `data-lg-theme="light"` or `"dark"` fixes it, and so does `setTheme('light' | 'dark' | 'system')`. If your page only has a light design, set `light`, or the controls will turn dark on a dark system.
- **Material:** clear glass by default, which suits icons and calm backgrounds. Over photos or with small labels, use `tinted`, on `<html>` or on one element. Over the light part of a photo, in dark, the labels of the tab bar have a contrast of 2.7:1 with clear glass and more than 4.5:1 with `tinted`, measured with [ojo](https://github.com/ZERLB/ojo). `setVariant('clear' | 'tinted')` changes the whole page.

Variables you set in your own `:root` win in light and in dark:

| Variable | Light | Dark | Used for |
| --- | --- | --- | --- |
| `--lg-ink` | `#111112` | `#ffffff` | Text and icons |
| `--lg-ink-muted` | `#52525b` | `#a1a2aa` | Secondary text |
| `--lg-accent` | `#0064d4` | `#4b93ff` | Focus ring, and the full part of a slider |
| `--lg-bg` | `#fafafa` | `#0a0a0a` | Page color, for the scroll fades |
| `--lg-tint-opacity` | `0.72` to `0.78` | `0.62` to `0.72` | Opacity of tinted glass, by component |
| `--lg-tabbar-max-width` | `420px` | same | Width of the bar on large screens |
| `--lg-tabbar-height` | `62px` | same | Height of the bar |
| `--lg-tabbar-min-size` | `48px` | same | Size of the bar while only one tab shows |
| `--lg-badge` | `#d70015` | same | Badges, under white text |
| `--lg-switch-on` | `#248a3d` | `#2aa148` | Switch, on |
| `--lg-switch-off` | `#8e8e93` | `#636366` | Switch, off, and the empty part of a slider |
| `--lg-tint-menu` | white, 74% | `#26262a`, 74% | Glass of the menu |
| `--lg-fade-top-height` | `112px` | same | Height of the top fade |
| `--lg-fade-bottom-height` | `28px` | same | Height of the bottom fade |
| `--lg-fade-bottom-opacity` | `0.48` | same | Strength of the bottom fade, from 0 to 1 |

## With a framework

**React:** [examples/react-example.tsx](./examples/react-example.tsx) is a typed component that you can copy. It works in Strict Mode.

**Vue:** start it when the component is mounted.

```vue
<script setup>
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue';
import { initTabBar } from 'liquid-glass-web';
import 'liquid-glass-web/css';

const emit = defineEmits(['change']);
const bar = useTemplateRef('bar'); // <div ref="bar" class="lg-glass lg-tabbar" …>
let control;

onMounted(() => (control = initTabBar(bar.value, (index) => emit('change', index))));
onBeforeUnmount(() => control.destroy());
</script>
```

**Svelte:** an attachment, with its clean-up.

```svelte
<script>
  import { initTabBar } from 'liquid-glass-web';
  import 'liquid-glass-web/css';

  let { onchange } = $props();
  const glass = (bar) => initTabBar(bar, (index) => onchange(index)).destroy;
</script>

<div {@attach glass} class="lg-glass lg-tabbar" role="tablist" aria-label="Sections">…</div>
```

**Tailwind CSS 4:** import the styles into a layer, so that your utilities win over them.

```css
@import "tailwindcss";
@import "liquid-glass-web/css" layer(components);
```

## Browsers and limits

Checked in Chrome 160, in Firefox 162 and, on an iPhone simulator, in Safari 27.2.

Only browsers based on Chromium bend the light at the edges. Safari and Firefox do not draw SVG filters in `backdrop-filter`, so there the edges stay plain.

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

Barra de pestañas con una lente de vidrio que viaja de una a otra, menú, deslizador, interruptor, control segmentado, globos de aviso, y botones, etiquetas y campos de texto translúcidos, inspirados en iOS 26. Es CSS y JavaScript, sin dependencias.

- **Para usarla:** copia el ejemplo de [Tab bar](#tab-bar) y llama a `initTabBar`. Si las pestañas llevan a otras páginas, usa enlaces, como en [Links between pages](#links-between-pages).
- **La lente se arrastra:** se aprieta, se desliza a otra pestaña y se abre al soltar. También en el control segmentado. Se apaga con `drag: false`.
- **Menú:** un `popover` con la clase `lg-menu` que sale junto a su botón. `initMenu` le pone las flechas del teclado y avisa qué se eligió.
- **Deslizador:** un `<input type="range">` con la clase `lg-slider`. Se rellena solo, sin JavaScript.
- **En formularios:** el control segmentado funciona con botones de opción normales, como en [In a form](#in-a-form).
- **Deja lugar a la página:** con `minimize: true`, al bajar sólo queda la pestaña activa y al subir vuelve la barra completa.
- **Globos de aviso:** `<span class="lg-badge">3</span>` después del icono y su nombre. Vacío es un punto.
- **Interruptor:** una casilla normal con la clase `lg-switch` y `role="switch"`, sin JavaScript.
- **Orillas que doblan la luz:** en Chrome y Edge, con `refract(elemento)`. En los demás navegadores el vidrio queda liso.
- **Vidrio claro o esmerilado:** el claro deja ver el fondo. Sobre fotos o con letras chicas conviene `data-lg-variant="tinted"`. En oscuro, sobre la parte clara de una foto, las letras de la barra tienen un contraste de 2.7 con el claro y de más de 4.5 con el esmerilado, medido con [ojo](https://github.com/ZERLB/ojo).
- **Tema:** sigue al del sistema. Si tu página sólo tiene diseño claro, pon `data-lg-theme="light"`.
- **Accesible:** funciona con teclado y lector de pantalla, de derecha a izquierda, y respeta los ajustes de movimiento, transparencia y contraste.

## License

[MIT](./LICENSE) © 2026 Luis Antonio Rosas Gómez. Not affiliated with Apple. The paintings in the demo are in the public domain, from The Met's Open Access collection.
