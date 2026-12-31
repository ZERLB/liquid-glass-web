# Liquid Glass Web

[![Tests](https://github.com/ZERLB/liquid-glass-web/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/ZERLB/liquid-glass-web/actions/workflows/tests.yml)

A tab bar with a glass lens that travels from tab to tab, slides under a finger and makes room for the page while you scroll. With it, sheets, a drawer, alerts, toasts, menus, a slider, a switch, a stepper, a segmented control, a search field, badges, and translucent buttons and labels, inspired by iOS 26. In Chrome and Edge the glass bends the light at its edges. Plain CSS and JavaScript, no dependencies.

**[See it live](https://zerlb.github.io/liquid-glass-web/)** · [Changelog](./CHANGELOG.md) · [En español](#en-español)

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="./demo/preview.jpg">
  <img src="./demo/demo.webp" alt="A finger opens a glass menu over Hokusai’s great wave and picks an order for the paintings. As the page scrolls, the tab bar shrinks to one round button with the search field beside it. The finger holds a painting, chooses in its menu and reads about it in a sheet. The bar comes back when the page goes up. Then the finger slides the glass lens to another tab, moves a slider and slides the theme to dark">
</picture>

## Install

From a CDN, with no build step:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/ZERLB/liquid-glass-web@1.9.0/dist/liquid-glass.css">

<script type="module">
  import { initTabBar } from 'https://cdn.jsdelivr.net/gh/ZERLB/liquid-glass-web@1.9.0/dist/liquid-glass.mjs';
</script>
```

With npm, from GitHub. This library is not on the npm registry: the `liquid-glass-web` package there is a different project.

```bash
npm install --allow-git=root github:ZERLB/liquid-glass-web#v1.9.0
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

While only one tab shows, the bar has the attribute `data-lg-minimized`, for your styles.

### Hide the whole bar

As in the social apps, `initHide` takes the bar away with the finger while people scroll down. It comes back on its own when they scroll up a little, reach the end of the page or get to it with the keyboard. Use it instead of `minimize`.

```js
import { initHide, initTabBar } from 'liquid-glass-web';

initTabBar(document.getElementById('tabs'));
const hiding = initHide(document.getElementById('tabs'));
```

It works with any piece fixed to the top or the bottom of the screen, and with several at once: `initHide([bar, player])`. When your page scrolls itself, the pieces stay.

| Option | Default | What it does |
| --- | --- | --- |
| `edge` | `'bottom'` | Where the piece leaves. `'top'` is for a header |
| `scroller` | the page | The element that scrolls, if it is not the page |
| `onChange(hidden)` | none | Runs when the piece is out of sight and when it comes back |

Call `hiding.show()` when your page changes its view, and `hiding.destroy()` to leave the piece in its place. While it is out of sight it has the attribute `data-lg-hidden`. The script moves it with the CSS property `translate`, so place it with any other one. With reduced motion it fades instead of moving.

### Something above the bar

`.lg-accessory` floats above the tab bar, like the player of a music app. When the bar shrinks, it comes down to the free space beside it. Place it after the bar in the page. It needs no script.

```html
<a class="lg-glass lg-accessory" href="/playing">Clair de lune</a>
```

It can also be a `<form>` with a `.lg-input` inside, as in the demo.

### Title of the page

The large title goes away with the page, and then the small one appears in the bar. It needs no script. Browsers that cannot follow the page this way keep the small one in sight.

```html
<span class="lg-glass lg-pill lg-title" aria-hidden="true">Library</span>
…
<h1 class="lg-large-title">Library</h1>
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
| `bubbleWidthScale` | `1.04` | How wide the lens gets on the way |
| `bubbleHeightScale` | `1.1` | How tall the lens gets on the way |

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

Add `.lg-segmented-wide` to fill the width of its place, with segments of the same width. A longer label takes the room it needs.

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
  <button class="lg-menu-item lg-danger" type="button">Delete</button>
</div>
```

```js
import { initMenu } from 'liquid-glass-web';

initMenu(document.getElementById('more'), (index, item) => console.log(item.textContent));
```

It opens and closes without the script, which adds the arrow keys, the roles for screen readers and the function that runs when an item is chosen. Items can be links. For a choice that stays marked, give the items `role="menuitemradio"` or `role="menuitemcheckbox"`, with `aria-checked`. Several buttons can open the same menu. `lg-danger` is for an item that cannot be undone.

### Where something is held

A right click, the menu key or a finger that stays opens the same menu at that point. Give it the elements:

```js
initMenu(document.getElementById('more'), {
  context: document.querySelectorAll('.photo'),
  onSelect: (index, item, photo) => console.log(item.textContent, photo),
});
```

`photo` is the element that was held, or `null` when the menu was opened from a button. While the menu is open that element has the attribute `data-lg-held`, for your styles. This gesture is hidden, so keep a button that opens the menu too.

### Confirmation

The same popover, with a question. It opens next to the button that asks and needs no script.

```html
<button class="lg-glass lg-btn lg-btn-pill lg-danger" type="button" popovertarget="sure">Delete</button>

<div id="sure" class="lg-glass lg-menu" popover role="dialog" aria-labelledby="sure-title">
  <p class="lg-menu-note"><strong id="sure-title">Delete the album?</strong> The photos stay in your library.</p>
  <button class="lg-menu-item lg-danger" type="button" popovertarget="sure" popovertargetaction="hide">Delete</button>
  <button class="lg-menu-item" type="button" popovertarget="sure" popovertargetaction="hide" autofocus>Cancel</button>
</div>
```

`initMenu` returns `destroy`.

## Sheet

A native `<dialog>` that rises from the bottom of a phone. A finger pulls it up to the whole screen, or down until it goes away. From 640 px wide it is a card in the middle.

```html
<button class="lg-glass lg-btn lg-btn-pill" type="button" command="show-modal" commandfor="filters">Filters</button>

<dialog id="filters" class="lg-glass lg-sheet" closedby="any" aria-labelledby="filters-title">
  <button class="lg-grabber" type="button" aria-label="Height of the sheet"></button>
  <header class="lg-sheet-bar">
    <h2 id="filters-title">Filters</h2>
    <button class="lg-glass lg-btn" type="button" command="close" commandfor="filters" aria-label="Close"><svg aria-hidden="true">…</svg></button>
  </header>
  <div class="lg-sheet-body">…</div>
</dialog>
```

```js
import { initSheet } from 'liquid-glass-web';

initSheet(document.getElementById('filters'));
```

The browser opens it, closes it, keeps the focus inside and gives it back. The script adds the finger and the button that changes the height, which is hidden without it.

| Option | Default | What it does |
| --- | --- | --- |
| `detents` | `['medium', 'large']` | The heights where it stops: half the screen, all of it, or a part such as `0.3`. It opens at the lowest one. With `[]` it is as tall as its content |
| `onChange(index)` | none | Runs after it stops at another height. `0` is the lowest one |

It returns `setDetent(index)` and `destroy()`.

## Alert

A question that stops everything else. It needs no script: the answer is the `returnValue` of the dialog.

```html
<button class="lg-glass lg-btn lg-btn-pill" type="button" command="show-modal" commandfor="leave">Leave</button>

<dialog id="leave" class="lg-glass lg-alert" aria-labelledby="leave-title">
  <h2 id="leave-title">Leave without saving?</h2>
  <p>Your changes will be lost.</p>
  <form method="dialog" class="lg-alert-actions">
    <button class="lg-btn lg-btn-pill" value="stay" autofocus>Stay</button>
    <button class="lg-btn lg-btn-pill lg-btn-prominent lg-danger" value="leave">Leave</button>
  </form>
</dialog>
```

```js
const leave = document.getElementById('leave');

leave.addEventListener('close', () => {
  if (leave.returnValue === 'leave') location.assign('/');
});
```

Two long answers go one below the other.

## Drawer

The menu of an app: a native `<dialog>` that comes from the side where people start to read. The page behind stays still while its own list goes up and down.

```html
<button class="lg-glass lg-btn" type="button" command="show-modal" commandfor="places" aria-label="Menu"><svg aria-hidden="true">…</svg></button>

<dialog id="places" class="lg-glass lg-drawer" closedby="any" aria-label="Menu">
  <nav>
    <a class="lg-menu-item" href="/" aria-current="page">Home</a>
    <a class="lg-menu-item" href="/saved">Saved</a>
    <hr>
    <a class="lg-menu-item" href="/settings">Settings</a>
  </nav>
</dialog>
```

```js
import { initDrawer } from 'liquid-glass-web';

initDrawer(document.getElementById('places'));
```

The browser opens it, closes it with Escape or a press outside, keeps the focus inside and gives it back. The script lets a finger send it back to its side, and closes it when one of its links is followed, which a page that changes without loading needs. It returns `destroy()`.

Its items are the ones of a menu, `.lg-menu-item`, and `aria-current="page"` marks the open page. `.lg-drawer-end` puts it at the other side. `--lg-drawer-width` is its width, 320 px at most, and `--lg-tint-drawer` its color: it lets more of the page through than a sheet.

## Toast

A short notice that comes from the top of the screen and leaves on its own.

```js
import { toast } from 'liquid-glass-web';

toast('Saved');

const notice = toast('Moved to the archive', {
  action: { label: 'Undo', onSelect: () => restore() },
});
notice.dismiss();
```

A screen reader says it without stopping what it was saying. It waits while a pointer is over it or the focus is inside it, and a finger, or Escape, sends it away. Over an open sheet or alert it still shows and its button still works; one that was already there when the sheet opened stays behind it. Three stay at most. The words are shown as text, never as HTML.

| Option | Default | What it does |
| --- | --- | --- |
| `duration` | `4000`, or `8000` with a button | Milliseconds that it stays. With `0` it stays until something sends it away |
| `edge` | `'top'` | `'bottom'` brings it from below. `--lg-toast-inset` moves it away from the edge, above a tab bar for instance |
| `icon` | none | An element to show before the words, such as an `<svg>` |
| `action` | none | One button: `{ label, onSelect }`. Pressing it also sends the notice away |

It returns `element` and `dismiss()`. Do not use it for something people must answer: that is an [alert](#alert).

## Stepper

A number input between two buttons.

```html
<label for="guests">Guests</label>
<div id="stepper" class="lg-stepper">
  <button class="lg-btn" type="button" aria-label="One less"><svg aria-hidden="true">…</svg></button>
  <input id="guests" type="number" name="guests" value="2" min="1" max="12">
  <button class="lg-btn" type="button" aria-label="One more"><svg aria-hidden="true">…</svg></button>
</div>
```

```js
import { initStepper } from 'liquid-glass-web';

initStepper(document.getElementById('stepper'));
```

The buttons repeat while they are held, follow `min`, `max` and `step`, and turn off at the ends. The input sends its own `input` and `change` events, also when a button changes it. It returns `refresh`, for when your code changes the value, and `destroy`.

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

`.lg-btn` is round, for an icon. Add `.lg-btn-pill` for a text label, `.lg-btn-prominent` for the main action of the page and `.lg-danger` for one that cannot be undone. To put several in one piece of glass:

```html
<div class="lg-glass lg-group">
  <button class="lg-btn" type="button" aria-label="Back"><svg aria-hidden="true">…</svg></button>
  <button class="lg-btn lg-btn-pill" type="button">Edit</button>
</div>
```

## Search

A round button that opens into a field, and stays open while there is text in it. Put it at the end of a row, which it will fill.

```html
<form id="find" class="lg-search" role="search">
  <label class="lg-glass lg-input">
    <svg aria-hidden="true">…</svg>
    <input type="search" placeholder="Search" aria-label="Search">
  </label>
  <button class="lg-glass lg-btn" type="reset" aria-label="Close the search"><svg aria-hidden="true">…</svg></button>
</form>
```

```js
import { initSearch } from 'liquid-glass-web';

initSearch(document.getElementById('find'), (text) => console.log(text));
```

It opens and closes without the script, which adds Escape and calls your function each time the text changes. It returns `destroy`.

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
| Element with a menu | `data-lg-held`, while its menu is open | The menu key, or Shift and F10 |
| Sheet, drawer and alert | `aria-expanded`, in the button of the height of a sheet | Tab stays inside. Escape closes and goes back to the button that opened it |
| Toast | `role="log"` in the place where they show | Its button is a Tab stop. Escape sends it away |
| Stepper | its value, by the browser. `aria-disabled` in the button that has reached its end | One Tab stop for each button and one for the number. Up and Down |
| Search | its text, by the browser | Escape empties it and closes it |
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
| `--lg-prominent` | `#0064d4` | same | Main button, under white text |
| `--lg-danger` | `#c80013` | `#ff7a70` | Text of what cannot be undone |
| `--lg-badge` | `#d70015` | same | Badges and the dangerous main button, under white text |
| `--lg-switch-on` | `#248a3d` | `#2aa148` | Switch, on |
| `--lg-switch-off` | `#8e8e93` | `#636366` | Switch, off, and the empty part of a slider |
| `--lg-tint-menu` | white, 74% | `#26262a`, 74% | Glass of the menu |
| `--lg-tint-sheet` | `#fafafc`, 82% | `#1e1e21`, 82% | Glass of the sheet and the alert |
| `--lg-sheet-margin` | `8px` | same | Space around a sheet that is not at its full height |
| `--lg-icon-grow` | `1.06` | same | How large the icon of a tab gets as the lens arrives. `1` is not at all |
| `--lg-bar-grow` | `1` | same | The same for the whole bar |
| `--lg-thumb-grow` | `1.06 1.12` | same | The same for the thumb of a switch or a slider: width and height |
| `--lg-fade-top-height` | `112px` | same | Height of the top fade |
| `--lg-fade-bottom-height` | `28px` | same | Height of the bottom fade |
| `--lg-fade-bottom-opacity` | `0.48` | same | Strength of the bottom fade, from 0 to 1 |

## With an AI assistant

[llms.txt](./llms.txt) has every piece with its HTML in one file: give it to your assistant. For the ones that read skills, such as Claude Code and Codex, copy the folder [skills/liquid-glass-web](./skills/liquid-glass-web) into theirs.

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

Checked in Chrome 159, in Firefox 162 and in WebKit 27.2, the engine of Safari. What was already in 1.4.0 was also checked in Safari 27.2, on an iPhone simulator.

The buttons with `command` open a sheet or an alert without a script since Chrome 135, Firefox 144 and Safari 26.2. For older ones, call `showModal()` and `close()` yourself. Where `closedby` is missing, `initSheet` and `initDrawer` close it with a press outside. The drawer and the toast came in 1.9.0 and were checked in Chrome 160, Firefox 162 and WebKit 27.2, not yet on an iPhone.

Only browsers based on Chromium bend the light at the edges. Safari and Firefox do not draw SVG filters in `backdrop-filter`, so there the edges stay plain.

## Development

```bash
npm install
npm test            # needs Chrome; CHROME_PATH points to another one
npm run test:types
BROWSER=firefox FIREFOX_PATH=/path/to/firefox npm test
BROWSER=webkit npm test   # see CONTRIBUTING.md
npm run build       # after a change in src/
```

To report a bug or send a change, see [CONTRIBUTING.md](./CONTRIBUTING.md).

## En español

Barra de pestañas con una lente de vidrio que viaja de una a otra, hojas, alertas, menús, deslizador, interruptor, contador, control segmentado, búsqueda, globos de aviso, y botones y etiquetas translúcidos, inspirados en iOS 26. Es CSS y JavaScript, sin dependencias.

- **Para usarla:** copia el ejemplo de [Tab bar](#tab-bar) y llama a `initTabBar`. Si las pestañas llevan a otras páginas, usa enlaces, como en [Links between pages](#links-between-pages).
- **La lente se arrastra:** se aprieta, se desliza a otra pestaña y se abre al soltar. También en el control segmentado. Se apaga con `drag: false`.
- **Menú:** un `popover` con la clase `lg-menu` que sale junto a su botón. `initMenu` le pone las flechas del teclado y avisa qué se eligió. Con `context` también sale al dejar apretado un elemento o con clic derecho.
- **Hoja:** un `<dialog>` con la clase `lg-sheet` que sube desde abajo. Con `initSheet`, el dedo la hace más alta o la quita. En pantallas anchas es una tarjeta al centro.
- **Menú lateral:** un `<dialog>` con la clase `lg-drawer` que sale del lado donde se empieza a leer. Lo de atrás se queda quieto y deja ver más la página que una hoja. Con `initDrawer`, el dedo lo regresa a su lado y se cierra al seguir uno de sus enlaces.
- **Avisos:** `toast('Guardado')` enseña una cápsula arriba que se va sola. Puede llevar un botón, como Deshacer, y también sale encima de una hoja abierta.
- **Alerta y confirmación:** `lg-alert` detiene todo hasta que se contesta. Para algo más ligero, un `lg-menu` con su pregunta sale junto al botón. Ninguna necesita JavaScript.
- **Contador:** un `<input type="number">` entre dos botones, con la clase `lg-stepper` e `initStepper`.
- **Búsqueda:** `lg-search` es un botón redondo que se abre como campo de texto.
- **Arriba de la barra:** `lg-accessory`, como el reproductor de una app de música. Baja junto a la barra cuando ésta se encoge.
- **Título grande:** `lg-large-title` se va con la página y `lg-title` aparece en la barra.
- **Deslizador:** un `<input type="range">` con la clase `lg-slider`. Se rellena solo, sin JavaScript.
- **En formularios:** el control segmentado funciona con botones de opción normales, como en [In a form](#in-a-form).
- **Deja lugar a la página:** con `minimize: true`, al bajar sólo queda la pestaña activa y al subir vuelve la barra completa.
- **Se esconde completa:** con `initHide(barra)` la barra se va con el dedo al bajar y regresa sola al subir un poco, como en las redes sociales. También sirve para un encabezado, con `edge: 'top'`, o para varias piezas a la vez.
- **Globos de aviso:** `<span class="lg-badge">3</span>` después del icono y su nombre. Vacío es un punto.
- **Interruptor:** una casilla normal con la clase `lg-switch` y `role="switch"`, sin JavaScript.
- **Orillas que doblan la luz:** en Chrome y Edge, con `refract(elemento)`. En los demás navegadores el vidrio queda liso.
- **Vidrio claro o esmerilado:** el claro deja ver el fondo. Sobre fotos o con letras chicas conviene `data-lg-variant="tinted"`. En oscuro, sobre la parte clara de una foto, las letras de la barra tienen un contraste de 2.7 con el claro y de más de 4.5 con el esmerilado, medido con [ojo](https://github.com/ZERLB/ojo).
- **Tema:** sigue al del sistema. Si tu página sólo tiene diseño claro, pon `data-lg-theme="light"`.
- **Accesible:** funciona con teclado y lector de pantalla, de derecha a izquierda, y respeta los ajustes de movimiento, transparencia y contraste.

## License

[MIT](./LICENSE) © 2026 Luis Antonio Rosas Gómez. The list of components of [adaptive_native_kit](https://pub.dev/packages/adaptive_native_kit), for Flutter, helped to choose the ones that came in 1.5.0; no code comes from it. Not affiliated with Apple. The paintings in the demo are in the public domain, from The Met's Open Access collection.
