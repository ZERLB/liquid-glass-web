# Changelog

## 1.10.1 (2027-01-01)

### Fixed

- A notice that was already on the screen when a sheet, a drawer or an alert opened stayed behind it, where its button could not be pressed. The dialog now takes it in, and gives it back to the page when it closes.
- In Safari 26.0, the menu of a button near the end of a page that had scrolled opened below the screen. `initMenu()` now sends it to the side where it fits.
- In dark, the label of the open tab was hard to read over a light picture: 4.39:1, and it needs 4.5:1. The lens lets less light through there: `--lg-lens-bg` goes from 0.14 to 0.1 of white.

## 1.10.0 (2026-12-31)

### Changed

- The library is on npm as `@zerlb/liquid-glass-web`: `npm install @zerlb/liquid-glass-web`. If you installed it from GitHub, write `'@zerlb/liquid-glass-web'` where your imports say `'liquid-glass-web'`. Nothing else changes. The `liquid-glass-web` package on npm, without the scope, is still a different project.

## 1.9.0 (2026-12-30)

### Added

- `.lg-drawer`: the menu of an app, on a native dialog that comes from the side where people start to read, or from the other one with `.lg-drawer-end`. The page behind stays still. `initDrawer()` lets a finger send it back to its side, and closes it when one of its links is followed. It lets more of the page through than a sheet (`--lg-tint-drawer`).
- `toast()`: a short notice in a glass capsule that comes from the top or the bottom and leaves on its own. It can have one button, waits while a pointer is over it or the focus is in it, and a finger or Escape sends it away. A screen reader says it. It also shows over an open sheet or alert, where its button still works.
- `.lg-menu-item` marks the open page with `aria-current="page"`, in a drawer or in a menu of links.

### Changed

- A sheet and a drawer share the code that asks to close, leaves the screen and closes from outside. Nothing changes for a sheet.

## 1.8.0 (2026-12-30)

### Added

- `.lg-segmented-wide`: a segmented control as wide as its place, with segments of the same width; a longer label takes the room it needs. The lens is a capsule there too, with the same room around it.

### Fixed

- The lens of a segmented control took its width in whole pixels, so the last segment could be a pixel off.

## 1.7.0 (2026-12-29)

### Changed

- Things grow much less under a finger. Choosing or dragging a tab made its icon 30% larger, filled the bar with the lens and swelled the whole bar, which looked like a zoom. The icon now grows 6%, the lens stays inside the bar and the bar keeps its size. Buttons, switches, sliders and alerts are calmer too.

### Added

- `--lg-icon-grow`, `--lg-bar-grow` and `--lg-thumb-grow` set how much, in CSS. For the size they had before: `1.3`, `1.038` and `1.2 1.4`, with `bubbleWidthScale: 1.18` and `bubbleHeightScale: 1.3`.

## 1.6.0 (2026-12-29)

### Added

- `initHide()`: the tab bar, a header or any other fixed piece leaves with the finger while people scroll down, and comes back on its own when they scroll up. Several pieces can leave together. The bar that only shrinks is still `minimize`.

### Fixed

- Over a picture, clear glass did not show which tab was open. Its lens now has a light edge (`--lg-lens-edge`).

## 1.5.1 (2026-12-27)

### Fixed

- Over a picture, the small labels of the tab bar were hard to read. They now have a soft halo (`--lg-halo`), white in light and black in dark.
- In light, the input is a little less see-through, so its placeholder can be read over a picture.

## 1.5.0 (2026-12-26)

### Added

- `.lg-sheet`: a sheet on a native dialog that stops at half the screen and at all of it. `initSheet()` lets a finger, or the button at its top, make it taller, shorter or send it away. From 640 px wide it is a card in the middle.
- `.lg-alert`: a question that stops everything else, with no script.
- `.lg-menu-note` and `.lg-danger`: with them a menu is a confirmation next to its button, with no script. `.lg-danger` also works in buttons.
- `initMenu()` opens the menu where something is held, with `context`: a right click, the menu key or a finger that stays. `onSelect` is told which element it was.
- `.lg-stepper`: a number input between two buttons, which repeat while they are held. `initStepper()` starts them.
- `.lg-search`: a round button that opens into a field. `initSearch()` adds Escape and a function for its text.
- `.lg-accessory`: something that floats above the tab bar and comes down beside it when it shrinks, with no script.
- `.lg-large-title` and `.lg-title`: a title that goes away with the page, and the small one that takes its place in the bar, with no script.
- `.lg-btn-prominent`: the main action of a page.
- `llms.txt` and a skill for AI assistants, with the HTML of every piece.
- The tests also run in WebKit, the engine of Safari, with `BROWSER=webkit`.

### Fixed

- In Safari, a segmented control with native radio buttons shows the focus again when an arrow key moves it.

### Thanks

- The list of components of [adaptive_native_kit](https://pub.dev/packages/adaptive_native_kit), for Flutter, helped to choose the ones above. No code comes from it.

## 1.4.0 (2026-12-24)

### Added

- `.lg-menu`: a menu that opens next to its button and turns to the other side when there is no room. It is a native popover, so it opens and closes with no script. `initMenu()` adds the arrow keys, the roles for screen readers, choices that stay marked and a function for the item that is chosen.
- `.lg-slider`: a slider on a native range input that fills up to its value, with no script, in both reading directions.
- `.lg-group`: several buttons in one piece of glass.
- The segmented control works with native radio buttons, so it sends its value with a form, is reset with it and needs no ARIA.
- `-1` is no active item, in `setIndex()`, `moveTo()` and `initialIndex`.
- The README shows how to use it with Vue, Svelte and Tailwind CSS 4.

### Changed

- `-1` used to select the first item.
- A bar of links with none marked as the current page has no lens. It used to mark the first one.

### Fixed

- With the last tab hidden, the lens stayed on the first tab while it was dragged.
- When the active tab is hidden, so is the lens. It used to go to the first tab, and the keyboard could not enter the bar.
- A link with `aria-disabled="true"` no longer opens its page.
- A button of the bar that opens a menu or a dialog no longer takes the lens.
- A bar that starts empty, with its tabs added later, starts on `initialIndex` or on the tab that is marked active, and not always on the first.
- Disabled buttons and text fields look disabled.
- A class of your page that sets the `position` of a glass element, or of something inside it, wins in any order.

## 1.3.1 (2026-12-23)

### Fixed

- With `minimize`, a page that marks the section on screen with `moveTo()` no longer opens the bar at every step. `moveTo()` changes the tab and leaves the bar as it is, as `setIndex()` did.
- With `minimize`, the bar works in a page without a doctype whose body scrolls. It used to stop with an error.
- `minimize` leaves the bar where the CSS of your page puts it. A bar placed with `.lg-tabbar { … }` went back to the middle.

## 1.3.0 (2026-12-23)

### Added

- `minimize: true`: scrolling down leaves only the active tab, and scrolling up, pressing it or reaching it with the keyboard brings the bar back, as in iOS 26. The bar carries `data-lg-minimized` meanwhile, so the page can use the space.
- `.lg-badge`: a count, or a dot when it is empty, on the icon of a tab or a button.
- `.lg-switch`: a glass switch on a native checkbox, with no script.
- The lens of the segmented control slides under a finger too. `drag: false` turns it off, and a control that scrolls keeps its swipe.
- TypeScript finds the types of `liquid-glass-web/global`.

### Changed

- `refract()` draws a smaller map, and only when the height or the corners of an element change. A wider element keeps the same one.

### Fixed

- While a glass element grew, its blur and its bent edges stopped short of its end.
- Links between pages: coming back with the browser's Back button leaves the lens and `aria-current` on the page you are on, not on the one you came back from.
- A link that opens a new tab, saves a file or calls a phone (`target="_blank"`, `download`, `tel:`, `mailto:`) no longer moves the lens: the page you are on has not changed.
- The active tab and the active segment are marked from the first paint, also without JavaScript. The lens used to start on the first tab, cut short, and jump to its place when the script arrived.
- `destroy()` on a controller that was already replaced does nothing. It used to turn off dragging by touch in the new one.
- `refract()` bends the edges inside a web component too, and a strict Content Security Policy no longer reports it.
- Printing a page, or saving it as PDF: the floating bar and the scroll fades no longer cover the text of every sheet.

## 1.2.0 (2026-12-23)

### Added

- Press the lens and slide it to another tab, with a finger, a pen or a mouse. The tab opens on release. `drag: false` turns it off.
- `refract(element)` bends the light at the edges of the glass in Chrome, Edge and other browsers based on Chromium. `canRefract()` tells whether the browser can do it.
- `--lg-fade-bottom-opacity`, for a stronger fade when text scrolls behind the tab bar.

### Changed

- A sideways swipe that starts on the tab bar moves the lens instead of scrolling the page.

### Fixed

- `--lg-fade-top-height` and `--lg-fade-bottom-height` stretch the whole fade. The gradients kept their old size, so a taller fade stopped short and a shorter one was cut.
- With reduced transparency, the scroll fades no longer blur the page.

## 1.1.0 (2026-12-21)

### Fixed

- A page with a segmented control below the fold no longer scrolls down to it on load.
- Alt+Left (Back) and other browser shortcuts work while a tab has the focus.
- Right-to-left pages: the lens sits on the active tab and the arrow keys follow the reading direction.
- Tabs that are hidden, disabled, added or removed later no longer leave the lens out of place or stop responding.
- A move that interrupts another carries on from where the lens is, instead of jumping.
- With reduced motion, the lens no longer travels.
- `hidden` hides every component.
- Variables set in `:root` by your page also apply in dark mode, and dark looks the same whether the system or `data-lg-theme` asks for it.
- A page without a dark design no longer gets a dark canvas and dark scrollbars: `color-scheme` is only set when you choose a theme.
- Starting a control twice replaces the first controller, so the new `onChange` is the one that runs.
- The active item is visible in Windows contrast themes, and text fields show a focus ring.
- TypeScript finds the types of the module and of the CSS import, and the React example compiles.

### Changed

- Links in a tab bar get `aria-current="page"` and stay in the Tab order. Tabs keep `aria-selected`, and radios get `aria-checked`.
- `dist/liquid-glass.d.ts` is now `dist/liquid-glass.d.mts`.
- `main` points to the ES module. The classic script is still at `dist/liquid-glass.global.js`.

### Added

- Tests in a real Chrome.
- A new demo page.

## 1.0.0 (2026-12-21)

- First version.
