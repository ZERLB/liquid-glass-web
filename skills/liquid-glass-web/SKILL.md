---
name: liquid-glass-web
description: Build web interfaces with the look of iOS 26 Liquid Glass using liquid-glass-web, plain CSS and JavaScript with no dependencies - tab bar, sheet, drawer, alert, toast, confirmation, menu, context menu, segmented control, slider, switch, stepper, search, badges, buttons and large title. Use it when a page or an app should have glass controls, or already uses `lg-` classes.
---

# Liquid Glass Web

> CSS and JavaScript controls for the web, inspired by iOS 26. No dependencies and no build step. Most pieces are native HTML elements with a class, and work before the script runs.

## Load it

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/ZERLB/liquid-glass-web@1.9.0/dist/liquid-glass.css">
<script type="module">
  import { initTabBar } from 'https://cdn.jsdelivr.net/gh/ZERLB/liquid-glass-web@1.9.0/dist/liquid-glass.mjs';
</script>
```

With npm, from GitHub: `npm install --allow-git=root github:ZERLB/liquid-glass-web#v1.9.0`. Then `import { initTabBar } from 'liquid-glass-web'` and `import 'liquid-glass-web/css'`. The package called `liquid-glass-web` on the npm registry is a different project: do not install it by name.

## Rules

- `.lg-glass` is the material. Add it to every floating piece, next to the class of the piece. Leave it out of `.lg-segmented`, `.lg-stepper`, `.lg-slider`, `.lg-switch`, `.lg-badge` and the buttons inside a group, a stepper or an alert.
- Glass is for the controls that float over the page. Keep the text and the lists of the page on a plain background.
- One `.lg-btn-prominent` for each view.
- Over photos, use the tinted material: `data-lg-variant="tinted"` on the element or on `<html>`.
- A page with only a light design needs `<html data-lg-theme="light">`, or its controls turn dark on a dark system.
- A button with only an icon needs an `aria-label`, and its icon `aria-hidden="true"`.
- Every `init…` function returns an object with `destroy()`. Call it when the element leaves the page: in the clean-up of `useEffect`, in `onBeforeUnmount`.
- Do not write the ARIA states by hand after the start: the functions keep them up to date.
- Change the look with variables in your own `:root`, not by editing the library: `--lg-accent`, `--lg-prominent`, `--lg-ink`, `--lg-ink-muted`, `--lg-bg`, `--lg-danger`.

## Tab bar

```html
<nav id="tabs" class="lg-glass lg-tabbar" aria-label="Main">
  <span class="lg-lens" aria-hidden="true"><span class="lg-lens-fill"></span><span class="lg-lens-bubble"></span></span>
  <a class="lg-tab" href="/" aria-current="page"><svg aria-hidden="true">…</svg><span>Home</span></a>
  <a class="lg-tab" href="/inbox"><svg aria-hidden="true">…</svg><span>Inbox</span><span class="lg-badge">3</span></a>
</nav>
```

`initTabBar(bar, { onChange(index, item), minimize: true, drag: true })`. With `minimize` only the active tab stays while people scroll down. It returns `moveTo(index)`, `setIndex(index)`, `refresh()` and `destroy()`. For tabs that show panels of the same page use a `<div role="tablist">` with `<button class="lg-tab" type="button" role="tab" aria-selected="true">`, and show the panel in `onChange`.

To hide the whole bar while people scroll down, leave `minimize` out and call `initHide(bar, { edge: 'bottom', onChange(hidden) })`. It takes one piece or an array, such as the bar and its accessory, and `edge: 'top'` is for a header. It returns `show()`, for when the page changes its view, and `destroy()`. The piece cannot use the CSS property `translate` for anything else.

Add `.lg-tabbar-inline` to place it in the page. After it, `<a class="lg-glass lg-accessory">` floats above the bar and comes down beside it when it shrinks.

## Segmented control

```html
<fieldset id="size" class="lg-segmented">
  <span class="lg-seg-lens" aria-hidden="true"></span>
  <label class="lg-seg-tab"><input type="radio" name="size" value="s" checked>Small</label>
  <label class="lg-seg-tab"><input type="radio" name="size" value="l">Large</label>
</fieldset>
```

`initSegmented(track, (index) => …)`. It returns `setIndex`, `refresh` and `destroy`. Add `.lg-segmented-wide` to fill the width of its place, with segments of the same width. Leave the lens its own radius: it is a capsule inside another.

## Menu

```html
<button class="lg-glass lg-btn lg-btn-pill" type="button" popovertarget="more">More</button>
<div id="more" class="lg-glass lg-menu" popover>
  <button class="lg-menu-item" type="button">Share</button>
  <hr>
  <button class="lg-menu-item lg-danger" type="button">Delete</button>
</div>
```

`initMenu(menu, (index, item) => …)`. To open it also with a right click or a finger that stays: `initMenu(menu, { context: elements, onSelect: (index, item, element) => … })`. Keep a button that opens it as well.

## Confirmation

For an action that cannot be undone, next to its button. No script.

```html
<button class="lg-glass lg-btn lg-btn-pill lg-danger" type="button" popovertarget="sure">Delete</button>

<div id="sure" class="lg-glass lg-menu" popover role="dialog" aria-labelledby="sure-title">
  <p class="lg-menu-note"><strong id="sure-title">Delete the album?</strong> The photos stay in your library.</p>
  <button class="lg-menu-item lg-danger" type="button" popovertarget="sure" popovertargetaction="hide">Delete</button>
  <button class="lg-menu-item" type="button" popovertarget="sure" popovertargetaction="hide" autofocus>Cancel</button>
</div>
```

## Sheet

For details, filters or a short form. From 640 px wide it is a card in the middle.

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

`initSheet(dialog, { detents: ['medium', 'large'], onChange(index) })`. A detent can also be a part of the screen, such as `0.3`, and `[]` makes it as tall as its content.

## Alert

For a question that has to be answered before anything else. No script: read `returnValue` in the `close` event of the dialog.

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

## Drawer

For the menu of an app, at the side. The page behind stays still.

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

`initDrawer(dialog)` lets a finger send it back to its side and closes it when one of its links is followed. `.lg-drawer-end` puts it at the other side. Its items are `.lg-menu-item`, and `aria-current="page"` marks the open page.

## Toast

For a short notice that needs no answer. No HTML to write: the function makes it.

```js
import { toast } from 'https://cdn.jsdelivr.net/gh/ZERLB/liquid-glass-web@1.9.0/dist/liquid-glass.mjs';

toast('Saved');
toast('Moved to the archive', { action: { label: 'Undo', onSelect: () => restore() } });
```

Options: `duration` in milliseconds (`0` stays), `edge: 'bottom'`, `icon` (an element) and `action: { label, onSelect }`. It returns `element` and `dismiss()`. The words are shown as text. For a question that must be answered, use an alert.

## Stepper

```html
<label for="guests">Guests</label>
<div id="stepper" class="lg-stepper">
  <button class="lg-btn" type="button" aria-label="One less"><svg aria-hidden="true">…</svg></button>
  <input id="guests" type="number" name="guests" value="2" min="1" max="12">
  <button class="lg-btn" type="button" aria-label="One more"><svg aria-hidden="true">…</svg></button>
</div>
```

`initStepper(stepper)`. Listen to `input` and `change` of the number input.

## Search

```html
<form id="find" class="lg-search" role="search">
  <label class="lg-glass lg-input">
    <svg aria-hidden="true">…</svg>
    <input type="search" placeholder="Search" aria-label="Search">
  </label>
  <button class="lg-glass lg-btn" type="reset" aria-label="Close the search"><svg aria-hidden="true">…</svg></button>
</form>
```

`initSearch(form, (text) => …)`.

## Pieces with no script

```html
<label for="volume">Volume</label>
<input id="volume" class="lg-slider" type="range" value="40">

<label>Sound <input class="lg-switch" type="checkbox" role="switch" checked></label>

<button class="lg-glass lg-btn" type="button" aria-label="Back"><svg aria-hidden="true">…</svg></button>
<button class="lg-glass lg-btn lg-btn-pill lg-btn-prominent" type="button">Buy</button>
<div class="lg-glass lg-group"><button class="lg-btn lg-btn-pill" type="button">Edit</button><button class="lg-btn lg-btn-pill" type="button">Done</button></div>
<span class="lg-glass lg-pill">2 of 6</span>
<label class="lg-glass lg-input"><input type="text" placeholder="Write a note" aria-label="Note"></label>
```

A title that goes away with the page, and the small one that takes its place in the bar:

```html
<span class="lg-glass lg-pill lg-title" aria-hidden="true">Library</span>
<h1 class="lg-large-title">Library</h1>
```

At the end of `<body>`, two layers that soften the page under what floats: `<div class="lg-fade-top"></div>` and `<div class="lg-fade-bottom"><span></span></div>`.

## Bent edges

`refract(element)` bends the light at the edges of a `.lg-glass` in browsers based on Chromium, and does nothing in the others.

## More

- [README](https://github.com/ZERLB/liquid-glass-web#readme): every option, the variables, Vue, Svelte and Tailwind CSS
- [React component](https://github.com/ZERLB/liquid-glass-web/blob/main/examples/react-example.tsx)
- [Types](https://github.com/ZERLB/liquid-glass-web/blob/main/dist/liquid-glass.d.mts)
- [Demo](https://zerlb.github.io/liquid-glass-web/)
