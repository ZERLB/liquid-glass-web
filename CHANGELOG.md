# Changelog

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
