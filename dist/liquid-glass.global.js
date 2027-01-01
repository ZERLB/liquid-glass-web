/* Generated from src/liquid-glass.mjs. Do not edit. */
(function (globalScope) {
  'use strict';
  /**
   * Liquid Glass Web: tab bar with a travelling lens that makes room for the page, pieces that leave while people
   * scroll down, segmented control, menu, sheet, drawer, toast, stepper, search, and edges that bend the light.
   * No dependencies. Motion runs on the Web Animations API.
   */

  const TAB = '.lg-tab';
  const SEGMENT = '.lg-seg-tab';
  const MENU_ITEM = '.lg-menu-item';
  const OFF = ':disabled, [aria-disabled="true"]';
  const DEFAULT_DURATION = 400;
  const DRAG_START = 6; // pixels a press travels sideways before it drags the lens
  const MINIMIZE_AFTER = 32; // pixels scrolled down before the bar gives way
  const OPEN_AFTER = 16; // pixels scrolled up before it comes back
  const HIDE_PACE = 1.5; // pixels that a hiding piece moves for each one that people scroll down
  const SHOW_AFTER = 90; // pixels scrolled up before it comes back from out of sight
  const HIDE_ROOM = 160; // a page that scrolls less than the piece needs plus this never hides it
  const HIDE_REST = 110; // milliseconds without scrolling before a piece that is halfway ends its trip
  const HIDE_GLIDE = 400; // milliseconds after a gesture in which the page still moves because of it
  const HIDE_RETURN = { duration: 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' };
  const HIDE_SHADOW = 24; // pixels that a shadow sticks out
  const SCROLL_KEYS = ['ArrowDown', 'PageDown', 'End', ' '];
  const HOLD = 500; // milliseconds that a finger stays on something to open its menu, or on a button to repeat it
  const REPEAT = 100; // milliseconds from one step to the next while a button is held
  const SHEET_IS_CARD = '(min-width: 640px)'; // the same width as in the stylesheet
  const FLICK = 250; // milliseconds that a sheet would go on after the finger lets go
  const DETENTS = { medium: 0.5, large: 1 }; // shares of the screen
  const GESTURES = ['wheel', 'touchmove', 'pointerdown', 'keydown']; // what tells a person from a page that scrolls itself
  const GLIDE = { duration: 250, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'forwards' }; // how something leaves
  const TOAST_STAYS = 4000; // milliseconds that a notice stays, and twice as long when it has a button
  const TOASTS_AT_ONCE = 3;

  const runningAnimations = new WeakMap();
  const controllers = new WeakMap();
  const hiders = new WeakMap(); // apart, because a tab bar can have both

  /* ============================================================================
     Helpers
     ============================================================================ */

  function prefersReducedMotion() {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function itemsOf(root, selector) {
    return Array.from(root.querySelectorAll(selector));
  }

  function isShown(item) {
    return item.getClientRects().length > 0;
  }

  /** The native radio button of a segment that is its label. */
  function radioOf(item) {
    return item.querySelector('input[type="radio"]');
  }

  function isEnabled(item) {
    return !item.matches(OFF) && !radioOf(item)?.matches(OFF);
  }

  function reachableIn(root, selector) {
    return itemsOf(root, selector).filter((item) => isShown(item) && isEnabled(item));
  }

  /** The item of `root` that an event happened in. */
  function itemAt(root, selector, event) {
    const item = event.target instanceof Element ? event.target.closest(selector) : null;
    return item && root.contains(item) ? item : null;
  }

  function isRtl(root) {
    return getComputedStyle(root).direction === 'rtl';
  }

  /** -1 is a place too: no item is active. */
  function clampIndex(index, count) {
    return Math.max(-1, Math.min(count - 1, Math.trunc(Number(index)) || 0));
  }

  function currentIndex(root) {
    return Number(root.dataset.index) || 0;
  }

  /** Which native radio button is checked, or undefined when the items have none. */
  function checkedIndex(root, selector) {
    const radios = itemsOf(root, selector).map(radioOf);
    return radios.some(Boolean) ? radios.findIndex((radio) => radio?.checked) : undefined;
  }

  /**
   * Start from `initialIndex`, then `data-index`, then whatever the markup already marks as active, then the first
   * item. With links there may be none: the page is one that the bar does not lead to.
   */
  function startIndex(root, selector, options) {
    const given = options.initialIndex ?? checkedIndex(root, selector) ?? root.dataset.index;
    if (given !== undefined) return given;
    const items = itemsOf(root, selector);
    const marked = items.findIndex((item) =>
      item.matches(
        '[aria-selected="true"], [aria-checked="true"], [aria-pressed="true"], [aria-current]:not([aria-current="false"])'
      )
    );
    return marked === -1 && !items.every((item) => item.matches('a:not([role])')) ? 0 : marked;
  }

  /** The item that is active now. A control that was empty until now has none yet, so it starts. */
  function liveIndex(root, selector, options) {
    return checkedIndex(root, selector) ?? root.dataset.index ?? startIndex(root, selector, options);
  }

  /**
   * Expose the active item the way its role expects. Tabs and radios are one Tab stop with arrow keys;
   * links and plain buttons keep their own place in the tab order, and native radio buttons know all this.
   */
  function markActive(items, active) {
    // The Tab stop has to be an item that the keyboard can reach, whichever is active.
    const reachable = items.filter((item) => isShown(item) && isEnabled(item));
    const stop = reachable.length && !reachable.includes(items[active]) ? reachable[0] : items[active];
    items.forEach((item, i) => {
      const on = i === active;
      const role = item.getAttribute('role');
      const radio = radioOf(item);
      if (radio) {
        if (radio.checked !== on) radio.checked = on;
      } else if (role === 'tab' || role === 'radio') {
        item.setAttribute(role === 'tab' ? 'aria-selected' : 'aria-checked', String(on));
        item.setAttribute('tabindex', item === stop ? '0' : '-1');
      } else if (item.matches(`button${SEGMENT}`)) {
        item.setAttribute('aria-pressed', String(on));
      } else if (on) {
        item.setAttribute('aria-current', 'page');
      } else {
        item.removeAttribute('aria-current');
      }
    });
  }

  /**
   * The click opens a menu, a dialog or a new tab, saves a file or starts another app (tel:, mailto:), so this page
   * stays where it is.
   */
  function opensElsewhere(item, event) {
    if (item.matches('[popovertarget], [command]:not([command^="--"])')) return true;
    if (!item.matches('a[href]')) return false;
    return (
      event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
      item.target === '_blank' ||
      item.hasAttribute('download') ||
      !['http:', 'https:', 'file:', 'javascript:'].includes(item.protocol)
    );
  }

  /** The link loads another document in this window, instead of jumping inside this one. */
  function leavesPage(item) {
    return item.matches('a[href]') && item.href.split('#')[0] !== location.href.split('#')[0];
  }

  /** Clicks, arrow keys and layout changes for one control. Returns a function that undoes all of it. */
  function bindControl(root, selector, { select, refresh, restore }) {
    let departure = null; // the click on a link that is taking this page away, and the tab it was on

    // A link has no `disabled`: with aria-disabled it says that it is off, and here it is. Before its own listeners, so
    // that a router sees it too.
    const onOff = (event) => {
      const item = itemAt(root, selector, event);
      if (item && !isEnabled(item)) event.preventDefault();
    };

    const onClick = (event) => {
      const item = itemAt(root, selector, event);
      if (!item || !isEnabled(item) || radioOf(item) || opensElsewhere(item, event)) return;
      const from = currentIndex(root);
      select(itemsOf(root, selector).indexOf(item));
      // A router that handles the link itself cancels the click after this, so that is checked on the way back.
      if (leavesPage(item) && (!departure || departure.click.defaultPrevented)) departure = { click: event, from };
    };

    // Native radio buttons do their own work, with a click or with the arrow keys, and then tell.
    const onRadio = (event) => {
      const item = itemAt(root, selector, event);
      if (item && event.target === radioOf(item)) select(itemsOf(root, selector).indexOf(item));
    };

    // A form puts its radio buttons back right after this event.
    const onReset = (event) => {
      if (itemsOf(root, selector).some((item) => radioOf(item)?.form === event.target)) setTimeout(refresh);
    };

    // Back and Forward can bring the page back exactly as it was left: with the lens on the tab of another page.
    const onPageShow = (event) => {
      if (event.persisted && departure && !departure.click.defaultPrevented) restore(departure.from);
      departure = null;
    };

    const onKeydown = (event) => {
      // Leave browser shortcuts alone: Alt+Left is Back.
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const item = itemAt(root, selector, event);
      const role = item?.getAttribute('role');
      if (role !== 'tab' && role !== 'radio') return;

      const reachable = reachableIn(root, selector);
      if (reachable.length === 0) return;
      const at = reachable.indexOf(item);
      const forward = isRtl(root) ? 'ArrowLeft' : 'ArrowRight';
      const back = isRtl(root) ? 'ArrowRight' : 'ArrowLeft';

      let next;
      if (event.key === forward || (role === 'radio' && event.key === 'ArrowDown')) {
        next = reachable[(at + 1) % reachable.length];
      } else if (event.key === back || (role === 'radio' && event.key === 'ArrowUp')) {
        next = reachable[(at - 1 + reachable.length) % reachable.length];
      } else if (event.key === 'Home') {
        next = reachable[0];
      } else if (event.key === 'End') {
        next = reachable[reachable.length - 1];
      } else {
        return;
      }
      event.preventDefault();
      select(itemsOf(root, selector).indexOf(next));
      next.focus();
    };

    root.addEventListener('click', onOff, true);
    root.addEventListener('click', onClick);
    root.addEventListener('change', onRadio);
    root.addEventListener('keydown', onKeydown);
    window.addEventListener('reset', onReset);
    window.addEventListener('pageshow', onPageShow);

    // Sizes change with the window, a late font or a translated label; items come and go with the app.
    const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(refresh) : null;
    const watchSizes = () => {
      if (!sizes) return;
      sizes.disconnect();
      [root, ...itemsOf(root, selector)].forEach((el) => sizes.observe(el));
    };
    const children =
      typeof MutationObserver === 'function'
        ? new MutationObserver(() => {
            watchSizes();
            refresh();
          })
        : null;
    watchSizes();
    children?.observe(root, { childList: true, subtree: true });

    return () => {
      root.removeEventListener('click', onOff, true);
      root.removeEventListener('click', onClick);
      root.removeEventListener('change', onRadio);
      root.removeEventListener('keydown', onKeydown);
      window.removeEventListener('reset', onReset);
      window.removeEventListener('pageshow', onPageShow);
      sizes?.disconnect();
      children?.disconnect();
    };
  }

  /**
   * One live controller per element: starting it again replaces the previous one, whose destroy() then does
   * nothing. A framework may run the clean-up of an old component after the new one has started.
   */
  function register(root, methods, release) {
    const controller = {
      ...methods,
      destroy: () => {
        if (controllers.get(root) !== controller) return;
        controllers.delete(root);
        release();
      },
    };
    controllers.set(root, controller);
    return controller;
  }

  function optionsFrom(optionsOrCallback) {
    return typeof optionsOrCallback === 'function' ? { onChange: optionsOrCallback } : optionsOrCallback || {};
  }

  /* ============================================================================
     Tab bar (equal slots, lens drawn at translateX(--lg-x))
     ============================================================================ */

  function tabBarGeometry(bar) {
    const tabs = itemsOf(bar, TAB);
    const shown = tabs.filter(isShown);
    const slots = shown.length ? shown : tabs; // the whole bar can be hidden for now
    const style = getComputedStyle(bar);
    const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    const slotWidth = slots.length ? Math.max(0, bar.clientWidth - padding) / slots.length : 0;
    const offsetOf = (index) => {
      const slot = Math.max(0, slots.indexOf(tabs[index]));
      return (style.direction === 'rtl' ? slots.length - 1 - slot : slot) * slotWidth;
    };
    return { tabs, slots, slotWidth, offsetOf };
  }

  /** While no active tab is on screen, the bar carries data-lg-none and the lens is out of sight. */
  function hasLens(root) {
    return !root.hasAttribute('data-lg-none');
  }

  function stopAnimations(bar) {
    for (const animation of runningAnimations.get(bar) || []) animation.cancel();
    runningAnimations.delete(bar);
  }

  function animate(el, frames, options) {
    return el && typeof el.animate === 'function' ? el.animate(frames, options) : null;
  }

  /** Where the lens is on screen right now, so that a new move can take over from it. */
  function poseOf(el, x) {
    const transform = el ? getComputedStyle(el).transform : 'none';
    if (!transform || transform === 'none' || typeof DOMMatrixReadOnly !== 'function') return { x, sx: 1, sy: 1 };
    const matrix = new DOMMatrixReadOnly(transform);
    return { x: matrix.m41, sx: matrix.a, sy: matrix.d };
  }

  function liveNumber(el, property, fallback) {
    const value = el ? parseFloat(getComputedStyle(el)[property]) : NaN;
    return Number.isNaN(value) ? fallback : value;
  }

  /** How much a piece grows while the lens moves, as the stylesheet says. */
  function growthOf(el, property) {
    return parseFloat(getComputedStyle(el).getPropertyValue(property)) || 1;
  }

  /** How wide and how tall the lens gets while it moves. */
  function bubbleScale(bar, options) {
    return [
      Number(bar.dataset.growWidth || options.bubbleWidthScale) || 1.04,
      Number(bar.dataset.growHeight || options.bubbleHeightScale) || 1.1,
    ];
  }

  /** Take over from what is on screen: the steps before `at` give way to the live value. */
  function resumeFrom(live, steps, at) {
    return [[0, live], ...steps.filter(([offset]) => offset >= at)];
  }

  function setTabBarIndex(bar, index) {
    if (!bar) return 0;
    const { tabs, slots, offsetOf } = tabBarGeometry(bar);
    if (tabs.length === 0) return 0;
    const active = clampIndex(index, tabs.length);
    const onScreen = slots.includes(tabs[active]);
    bar.style.setProperty('--lg-n', String(slots.length));
    if (onScreen) bar.style.setProperty('--lg-x', `${offsetOf(active).toFixed(2)}px`);
    else setMinimized(bar, false); // it would leave nothing
    bar.toggleAttribute('data-lg-none', !onScreen);
    bar.dataset.index = String(active);
    bar.setAttribute('data-lg-placed', ''); // from here on the lens shows the active tab, not the stylesheet
    markActive(tabs, active);
    return active;
  }

  function moveTabBarTo(bar, targetIndex, options = {}) {
    if (!bar) return [];
    const { tabs, offsetOf } = tabBarGeometry(bar);
    if (tabs.length === 0) return [];

    const from = clampIndex(bar.dataset.index, tabs.length);
    const to = clampIndex(targetIndex, tabs.length);
    if (to === from && !options.force) return [];

    const lens = bar.querySelector('.lg-lens');
    const fill = bar.querySelector('.lg-lens-fill');
    const bubble = bar.querySelector('.lg-lens-bubble');
    const fromIcon = tabs[from]?.querySelector('svg');
    const toIcon = tabs[to]?.querySelector('svg');

    // Another move or a finger may have left the lens anywhere. Let go of the finger only after measuring.
    const dragged = isDragging(bar);
    const visible = dragged || hasLens(bar);
    const midFlight = (runningAnimations.get(bar) || []).some((animation) => animation.playState === 'running');
    const live = {
      lens: poseOf(lens, offsetOf(from)),
      fill: liveNumber(fill, 'opacity', 1),
      bubble: liveNumber(bubble, 'opacity', 0),
      bar: liveNumber(bar, 'scale', 1),
      fromIcon: liveNumber(fromIcon, 'scale', 1),
      toIcon: liveNumber(toIcon, 'scale', 1),
    };

    stopAnimations(bar);
    stopDragging(bar);
    setTabBarIndex(bar, to);
    if (!lens || typeof lens.animate !== 'function') return [];

    const duration = Number(options.duration) > 0 ? Number(options.duration) : DEFAULT_DURATION;
    const animations = [];
    const play = (el, frames, timing = { duration, easing: 'linear' }) => {
      const animation = animate(el, frames, timing);
      if (animation) animations.push(animation);
    };

    if (prefersReducedMotion() || !visible || !hasLens(bar)) {
      // The lens is already in its new place, or on its way out of sight: fade it there instead of moving it.
      const fade = { duration: Math.min(duration, 150), easing: 'ease-out' };
      if (hasLens(bar)) play(fill, [{ opacity: 0 }, { opacity: 1 }], fade);
      else if (visible) play(lens, [{ opacity: 1 }, { opacity: 0 }], fade);
      runningAnimations.set(bar, animations);
      return animations;
    }

    const x0 = live.lens.x;
    const x1 = offsetOf(to);
    const distance = x1 - x0;
    const sign = distance >= 0 ? 1 : -1;
    const stretch = sign * Math.min(Math.abs(distance) * 0.1, 5);
    const [scaleX, scaleY] = bubbleScale(bar, options);
    const iconGrowth = growthOf(bar, '--lg-icon-grow');
    const barGrowth = growthOf(bar, '--lg-bar-grow');
    const mix = (target, factor) => 1 + (target - 1) * factor;

    // A dragged lens is already a bubble next to its tab: it only has to land.
    const resumeAt = dragged ? 0.7 : midFlight ? 0.25 : 0;
    const run = (el, steps, liveValue, toFrame) => {
      const list = resumeAt ? resumeFrom(liveValue, steps, resumeAt) : steps;
      play(el, list.map(([offset, value]) => ({ offset, ...toFrame(value) })));
    };
    const asPose = ({ x, sx, sy }) => ({
      transform: `translateX(${x.toFixed(2)}px) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`,
    });
    const asOpacity = (opacity) => ({ opacity });
    // `scale` on its own, so a transform you set on the bar or an icon stays in place.
    const asScale = (scale) => ({ scale: String(scale) });

    run(
      lens,
      [
        [0, { x: x0, sx: 1, sy: 1 }],
        [0.12, { x: x0 + stretch, sx: 1.12, sy: 1 }],
        [0.17, { x: x0 + 0.25 * distance, sx: scaleX, sy: mix(scaleY, 0.4) }],
        [0.25, { x: x0 + 0.7 * distance, sx: mix(scaleX, 1.1), sy: mix(scaleY, 0.8) }],
        [0.33, { x: x1 + sign * 2, sx: mix(scaleX, 1.05), sy: scaleY }],
        [0.45, { x: x1, sx: scaleX, sy: mix(scaleY, 1.08) }],
        [0.7, { x: x1, sx: mix(scaleX, 0.7), sy: scaleY }],
        [0.8, { x: x1, sx: mix(scaleX, 0.25), sy: mix(scaleY, 0.3) }],
        [0.88, { x: x1, sx: 0.98, sy: 0.98 }],
        [0.95, { x: x1, sx: 1, sy: 1 }],
        [1, { x: x1, sx: 1, sy: 1 }],
      ],
      live.lens,
      asPose
    );
    run(
      fill,
      [[0, 1], [0.12, 1], [0.17, 0.5], [0.25, 0], [0.7, 0], [0.8, 0.4], [0.88, 0.85], [0.95, 1], [1, 1]],
      live.fill,
      asOpacity
    );
    run(
      bubble,
      [[0, 0], [0.12, 0], [0.17, 0.7], [0.25, 1], [0.7, 1], [0.8, 0.6], [0.88, 0.15], [0.95, 0], [1, 0]],
      live.bubble,
      asOpacity
    );
    run(
      bar,
      [[0, 0], [0.125, 0.32], [0.25, 0.74], [0.375, 0.97], [0.42, 1], [0.58, 1], [0.67, 0.84], [0.79, 0.47], [0.88, 0.18], [0.96, 0], [1, 0]]
        .map(([offset, factor]) => [offset, mix(barGrowth, factor)]),
      live.bar,
      asScale
    );
    run(toIcon, [[0, 1], [0.26, mix(iconGrowth, 0.4)], [0.35, iconGrowth], [0.7, iconGrowth], [0.88, 1], [1, 1]], live.toIcon, asScale);
    if (from !== to) run(fromIcon, [[0, 1], [0.18, mix(iconGrowth, 0.5)], [0.3, 1], [1, 1]], live.fromIcon, asScale);

    runningAnimations.set(bar, animations);
    return animations;
  }

  /* While a finger drags the lens, the bar carries data-lg-dragging and the tab under it data-lg-under. */

  function isDragging(bar) {
    return bar.hasAttribute('data-lg-dragging');
  }

  function markUnder(bar, tab) {
    itemsOf(bar, '[data-lg-under]').forEach((other) => other !== tab && other.removeAttribute('data-lg-under'));
    tab?.setAttribute('data-lg-under', '');
  }

  function stopDragging(bar) {
    bar.removeAttribute('data-lg-dragging');
    markUnder(bar, null);
  }

  /** The lens under the finger, between the first tab and the last. */
  function followFinger(bar, clientX) {
    const { slots, slotWidth } = tabBarGeometry(bar);
    const box = bar.getBoundingClientRect();
    const zoom = box.width / bar.offsetWidth || 1; // the bar swells while it is held
    const paddingLeft = parseFloat(getComputedStyle(bar).paddingLeft) || 0;
    const x = (clientX - box.left) / zoom - paddingLeft - slotWidth / 2;
    bar.style.setProperty('--lg-x', `${Math.max(0, Math.min(slotWidth * (slots.length - 1), x)).toFixed(2)}px`);
  }

  /**
   * Press and slide, as on iOS: the lens goes with the finger, and the item under it opens on release.
   * `canStart` says whether a press may drag now, `start` and `follow` draw the drag, and `settle` puts the lens
   * back on the active item.
   */
  function bindDrag(root, selector, { canStart, start, follow, settle }) {
    let press = null;
    let justDragged = false;

    const nearest = (clientX) => {
      const distance = (item) => {
        const { left, width } = item.getBoundingClientRect();
        return Math.abs(left + width / 2 - clientX);
      };
      const items = reachableIn(root, selector);
      return items.reduce((best, item) => (distance(item) < distance(best) ? item : best), items[0]);
    };

    const onDown = (event) => {
      if (!event.isPrimary || event.button !== 0 || !canStart()) return;
      press = { id: event.pointerId, x: event.clientX, under: null };
    };

    const onMove = (event) => {
      if (event.pointerId !== press?.id) return;
      if (press.under && !isDragging(root)) {
        press = null; // the page chose another item meanwhile
        return;
      }
      if (!press.under) {
        if (!event.buttons) press = null; // a mouse that was let go outside the control
        if (!press || Math.abs(event.clientX - press.x) < DRAG_START || reachableIn(root, selector).length < 2) return;
        root.setPointerCapture(press.id);
        start();
        root.setAttribute('data-lg-dragging', '');
      }
      press.under = nearest(event.clientX) ?? press.under; // the app may have taken every item away
      markUnder(root, press.under);
      follow(event.clientX, press.under);
    };

    const release = (event, open) => {
      if (event.pointerId !== press?.id) return;
      const { under } = press;
      press = null;
      if (!under) return;
      // With a mouse, the browser sends its own click right after this. The drag already does that work.
      justDragged = open;
      setTimeout(() => (justDragged = false)); // with a finger there is no such click
      if (open && under !== itemsOf(root, selector)[currentIndex(root)]) {
        if (root.matches(':focus-within')) (radioOf(under) ?? under).focus({ preventScroll: true });
        under.click(); // a real click, so links and the page's own handlers work as with a tap
      }
      // Same item, a cancelled gesture, or a click that the page kept for itself: back to the active item.
      if (isDragging(root)) settle();
    };

    const onUp = (event) => release(event, true);
    const onCancel = (event) => release(event, false);
    // A touched item holds the finger until the control takes it: losing it there is not the end of the drag.
    const onLost = (event) => event.target === root && release(event, false);

    const onClick = (event) => {
      if (!justDragged || !event.isTrusted) return;
      justDragged = false;
      event.preventDefault();
      event.stopPropagation();
    };
    // Links would start the browser's own drag and drop.
    const onDragStart = (event) => event.preventDefault();

    const listeners = [
      ['pointerdown', onDown],
      ['pointermove', onMove],
      ['pointerup', onUp],
      ['pointercancel', onCancel],
      ['lostpointercapture', onLost],
      ['dragstart', onDragStart],
    ];
    listeners.forEach(([type, listener]) => root.addEventListener(type, listener));
    root.addEventListener('click', onClick, true);

    return () => {
      listeners.forEach(([type, listener]) => root.removeEventListener(type, listener));
      root.removeEventListener('click', onClick, true);
      root.style.touchAction = '';
      stopDragging(root);
    };
  }

  /** Up and down still scroll the page; sideways belongs to the lens. */
  const LENS_TOUCH = 'pan-y pinch-zoom';

  function bindTabBarDrag(bar, options) {
    bar.style.touchAction = LENS_TOUCH;
    return bindDrag(bar, TAB, {
      canStart: () => !!bar.querySelector('.lg-lens') && !isMinimized(bar),
      start: () => {
        stopAnimations(bar);
        const [width, height] = bubbleScale(bar, options);
        bar.style.setProperty('--lg-bubble-scale', `${width}, ${height}`);
      },
      follow: (clientX) => followFinger(bar, clientX),
      settle: () => moveTabBarTo(bar, currentIndex(bar), { ...options, force: true }),
    });
  }

  /** What scrolls: the page, or the element that was given. */
  function scrollBox(scroller) {
    const page = document.scrollingElement; // null when the body scrolls inside a page without a doctype
    const box = scroller instanceof Element ? scroller : (page ?? document.body);
    const end = () => box.scrollHeight - box.clientHeight;
    // Phones let the page bounce past both of its ends, which looks like a change of direction.
    return { box, target: box === page ? window : box, end, topOf: () => Math.max(0, Math.min(box.scrollTop, end())) };
  }

  /* With minimize, the bar carries data-lg-minimizes, and data-lg-minimized while only its active tab shows. */

  function isMinimized(bar) {
    return bar.hasAttribute('data-lg-minimized');
  }

  function setMinimized(bar, on) {
    bar.toggleAttribute('data-lg-minimized', on);
  }

  /** As on iOS 26: scrolling down leaves only the active tab, and scrolling up or a tap opens the bar again. */
  function bindMinimize(bar, scroller) {
    const { box, target, topOf } = scrollBox(scroller);
    let last = box.scrollTop;
    let travelled = 0; // in one direction
    // The page scrolls itself when it loads halfway down, and when it goes to where a new tab was, at once or gliding.
    let byItself = true;

    const onGesture = () => (byItself = false);

    const onScroll = () => {
      const top = topOf();
      const step = top - last;
      last = top;
      if (byItself || step === 0 || isDragging(bar)) return;
      travelled = Math.sign(step) === Math.sign(travelled) ? travelled + step : step;
      if (top <= MINIMIZE_AFTER || travelled < -OPEN_AFTER) setMinimized(bar, false);
      // Never take a tab away from someone who is moving through the bar with the keyboard.
      else if (travelled > MINIMIZE_AFTER && hasLens(bar) && !bar.querySelector(':focus-visible')) setMinimized(bar, true);
    };

    const onFocus = (event) => event.target.matches(':focus-visible') && setMinimized(bar, false);

    // The tab that is left is the one already open: pressing it only opens the bar.
    const onClick = (event) => {
      if (!isMinimized(bar) || !itemsOf(bar, TAB)[currentIndex(bar)]?.contains(event.target)) return;
      setMinimized(bar, false);
      event.preventDefault();
      event.stopPropagation();
    };

    bar.setAttribute('data-lg-minimizes', '');
    GESTURES.forEach((type) => window.addEventListener(type, onGesture, { capture: true, passive: true }));
    target.addEventListener('scroll', onScroll, { passive: true });
    bar.addEventListener('focusin', onFocus);
    bar.addEventListener('click', onClick, true);

    return {
      opened: () => {
        byItself = true;
        travelled = 0;
      },
      unbind: () => {
        GESTURES.forEach((type) => window.removeEventListener(type, onGesture, { capture: true }));
        target.removeEventListener('scroll', onScroll);
        bar.removeEventListener('focusin', onFocus);
        bar.removeEventListener('click', onClick, true);
        setMinimized(bar, false);
        bar.removeAttribute('data-lg-minimizes');
      },
    };
  }

  function initTabBar(bar, optionsOrCallback) {
    if (!bar) {
      return { setIndex: () => 0, moveTo: () => [], refresh: () => {}, destroy: () => {} };
    }
    controllers.get(bar)?.destroy();
    const options = optionsFrom(optionsOrCallback);

    let minimize = null;

    /** `byPage`: the page asks for the tab, not a press or a key. */
    const select = (index, byPage = false) => {
      const before = currentIndex(bar);
      const small = isMinimized(bar);
      let animations = [];
      if (small) {
        // The tab changes in place. A screen reader still finds the others, and that opens the bar; a page that marks
        // the section on screen while people scroll does not.
        setMinimized(bar, byPage);
        setTabBarIndex(bar, index);
      } else {
        animations = moveTabBarTo(bar, index, options);
      }
      const after = currentIndex(bar);
      if (!byPage || (after !== before && !small)) minimize?.opened();
      if (after !== before) options.onChange?.(after, itemsOf(bar, TAB)[after] || null);
      return animations;
    };
    const refresh = () => {
      if (!isDragging(bar)) setTabBarIndex(bar, liveIndex(bar, TAB, options));
    };

    const restore = (index) => {
      stopAnimations(bar); // a trip that was cut short by leaving the page
      setTabBarIndex(bar, index);
    };

    setTabBarIndex(bar, startIndex(bar, TAB, options));
    const unbind = bindControl(bar, TAB, { select, refresh, restore });
    const unbindDrag = options.drag === false ? null : bindTabBarDrag(bar, options);
    if (options.minimize && !bar.matches('.lg-tabbar-inline')) minimize = bindMinimize(bar, options.minimize);

    const methods = { setIndex: (index) => setTabBarIndex(bar, index), moveTo: (index) => select(index, true), refresh };
    return register(bar, methods, () => {
      unbind();
      unbindDrag?.();
      minimize?.unbind();
      stopAnimations(bar);
    });
  }

  /* ============================================================================
     Hide while scrolling down (the piece carries data-lg-hides, and data-lg-hidden while it is out of sight)
     ============================================================================ */

  /**
   * As the bars of the social apps: the piece goes away with the finger while people scroll down, stays where the finger
   * stops, and comes back on its own once they scroll up. Several pieces, such as a bar and its player, leave together.
   * A page that scrolls itself does not hide them.
   */
  function initHide(target, options) {
    const pieces = target instanceof Element ? [target] : Array.from(target || []);
    const { scroller, edge = 'bottom', onChange } = optionsFrom(options);
    if (pieces.length === 0) return { show: () => {}, destroy: () => {} };
    pieces.forEach((piece) => hiders.get(piece)?.destroy());

    const { box, target: source, end, topOf } = scrollBox(scroller);
    const side = edge === 'top' ? -1 : 1;
    const listening = new AbortController();
    let last = topOf();
    let shift = 0; // pixels away from its place
    let distance = 0; // pixels to be out of sight
    let risen = 0; // pixels scrolled up while it is out of sight
    let finger = false;
    let theirs = 0; // until when the page moves because of a person
    let timer = 0;
    let trips = [];

    /** Where the pieces are right now, halfway through a trip too. */
    const place = () => side * (parseFloat(getComputedStyle(pieces[0]).translate?.split(' ')[1]) || 0);

    const measure = () => {
      const now = place();
      // What sticks out of a piece, such as a badge or a round button, leaves too.
      const boxes = pieces.flatMap((piece) => [piece, ...piece.querySelectorAll('*')].map((el) => el.getBoundingClientRect())).filter((rect) => rect.height);
      const reach = boxes.map((rect) => (side > 0 ? window.innerHeight - rect.top : rect.bottom) + now);
      distance = boxes.length ? Math.max(0, Math.round(Math.max(...reach) + HIDE_SHADOW)) : 0;
    };

    const put = (to) => {
      const before = pieces[0].hasAttribute('data-lg-hidden');
      const hidden = distance > 0 && to >= distance;
      trips.forEach((trip) => trip.cancel());
      trips = [];
      shift = to;
      risen = 0;
      for (const piece of pieces) {
        // With reduced motion it does not move: the stylesheet fades it.
        piece.style.translate = to && !prefersReducedMotion() ? `0 ${side * Math.round(to * 10) / 10}px` : '';
        piece.toggleAttribute('data-lg-hidden', hidden);
      }
      if (hidden !== before) onChange?.(hidden);
    };

    const send = (to) => {
      const from = place();
      put(to);
      if (prefersReducedMotion() || Math.abs(from - to) < 0.5) return;
      const frames = { translate: [`0 ${side * from}px`, `0 ${side * to}px`] };
      trips = pieces.map((piece) => animate(piece, frames, HIDE_RETURN)).filter(Boolean);
      const [first] = trips;
      if (first) first.onfinish = () => first === trips[0] && (trips = []);
    };

    const show = () => shift > 0 && send(0);
    const settle = () => !finger && shift > 0 && shift < distance && send(shift < distance / 2 ? 0 : distance);
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(settle, HIDE_REST);
    };
    const byPerson = () => (theirs = performance.now() + HIDE_GLIDE);

    const onScroll = () => {
      const top = topOf();
      const step = top - last;
      last = top;
      later();
      const person = finger || performance.now() < theirs;
      if (person) byPerson(); // the page glides on after the finger lets go
      if (pieces.some((piece) => isDragging(piece) || piece.matches(':focus-visible') || piece.querySelector(':focus-visible'))) return void show();
      // At both ends of the page it is in its place.
      if (top <= 0 || top >= end() - 1) return void show();
      if (step > 0 && person) {
        if (shift === 0 && trips.length === 0) measure();
        if (distance === 0 || end() < distance + HIDE_ROOM) return; // not on screen, or a page that hardly scrolls
        const from = shift === 0 && trips.length ? place() : shift; // it was on its way back
        if (from < distance) put(Math.min(distance, from + step * HIDE_PACE));
        risen = 0;
      } else if (step < 0 && shift > 0) {
        if (shift < distance) return put(Math.max(0, shift + step * HIDE_PACE));
        risen -= step;
        if (risen >= SHOW_AFTER) show();
      }
    };

    const on = (source, type, listener) => source.addEventListener(type, listener, { capture: source === window && type !== 'scroll', passive: true, signal: listening.signal });
    on(source, 'scroll', onScroll);
    on(window, 'touchmove', () => (finger = true) && byPerson());
    for (const type of ['touchend', 'touchcancel']) {
      on(window, type, (event) => {
        finger = event.touches.length > 0;
        later();
      });
    }
    on(window, 'wheel', byPerson);
    on(window, 'keydown', (event) => SCROLL_KEYS.includes(event.key) && byPerson());
    // Back in the page after another app: the finger is gone, and the piece is there.
    on(document, 'visibilitychange', () => {
      finger = false;
      show();
    });
    for (const piece of pieces) {
      on(piece, 'focusin', (event) => event.target.matches(':focus-visible') && show());
      on(piece, 'click', () => (theirs = 0)); // what a tab scrolls is not a person scrolling
      piece.setAttribute('data-lg-hides', '');
    }

    const controller = {
      show: () => void show(),
      destroy: () => {
        if (hiders.get(pieces[0]) !== controller) return;
        listening.abort();
        clearTimeout(timer);
        put(0);
        for (const piece of pieces) {
          hiders.delete(piece);
          piece.removeAttribute('data-lg-hides');
        }
      },
    };
    pieces.forEach((piece) => hiders.set(piece, controller));
    return controller;
  }

  /* ============================================================================
     Segmented control (segments as wide as their label, lens at --lg-seg-x / --lg-seg-w)
     ============================================================================ */

  function trackScrolls(track) {
    return track.scrollWidth > track.clientWidth;
  }

  /** Bring a segment into view by scrolling the track itself; scrollIntoView() would move the page too. */
  function revealSegment(track, segment, behavior) {
    if (!trackScrolls(track)) return;
    const margin = 4;
    const start = segment.offsetLeft - margin;
    const end = segment.offsetLeft + segment.offsetWidth + margin;
    let left = track.scrollLeft;
    if (start < left) left = start;
    else if (end > left + track.clientWidth) left = end - track.clientWidth;
    if (left !== track.scrollLeft) track.scrollTo({ left, behavior });
  }

  function placeSegmentLens(track, segment) {
    track.style.setProperty('--lg-seg-x', `${segment.offsetLeft}px`);
    // With its decimals: rounded, the lens of a segment with a share of the width could be a pixel off.
    track.style.setProperty('--lg-seg-w', getComputedStyle(segment).width);
  }

  function placeSegment(track, index, behavior) {
    const segments = itemsOf(track, SEGMENT);
    if (segments.length === 0) return 0;
    const active = clampIndex(index, segments.length);
    const segment = segments[active];
    const lens = track.querySelector('.lg-seg-lens');
    // First placement, or there was no lens to see: appear in place instead of coming from the left.
    const appearing = lens && !(track.hasAttribute('data-lg-placed') && hasLens(track));
    if (appearing) lens.style.transition = 'none';
    const onScreen = !!segment && isShown(segment);
    track.dataset.index = String(active);
    track.setAttribute('data-lg-placed', '');
    track.toggleAttribute('data-lg-none', !onScreen);
    stopDragging(track);
    if (onScreen) placeSegmentLens(track, segment);
    if (appearing) {
      void lens.offsetWidth; // apply the new place before transitions come back
      lens.style.transition = '';
    }
    markActive(segments, active);
    if (onScreen) revealSegment(track, segment, behavior);
    return active;
  }

  function setSegmentedIndex(track, index) {
    return track ? placeSegment(track, index, prefersReducedMotion() ? 'auto' : 'smooth') : 0;
  }

  function initSegmented(track, optionsOrCallback) {
    if (!track) {
      return { setIndex: () => 0, refresh: () => {}, destroy: () => {} };
    }
    controllers.get(track)?.destroy();
    const options = optionsFrom(optionsOrCallback);

    const select = (index) => {
      const before = currentIndex(track);
      const after = setSegmentedIndex(track, index);
      if (after !== before) options.onChange?.(after, itemsOf(track, SEGMENT)[after] || null);
      return after;
    };
    const restore = (index) => {
      placeSegment(track, index, 'auto');
      // A swipe on a track that does not fit still scrolls it.
      if (options.drag !== false) track.style.touchAction = trackScrolls(track) ? '' : LENS_TOUCH;
    };
    const refresh = () => {
      if (!isDragging(track)) restore(liveIndex(track, SEGMENT, options));
    };

    restore(startIndex(track, SEGMENT, options));
    const unbind = bindControl(track, SEGMENT, { select, refresh, restore });
    const unbindDrag =
      options.drag === false
        ? null
        : bindDrag(track, SEGMENT, {
            canStart: () => !trackScrolls(track),
            start: () => {},
            follow: (clientX, segment) => placeSegmentLens(track, segment),
            settle: () => setSegmentedIndex(track, currentIndex(track)),
          });
    // Safari does not show the focus of the radio button that an arrow key moves to.
    const onKeys = (event) => track.toggleAttribute('data-lg-keys', event.type === 'keydown');
    const presses = ['keydown', 'pointerdown'];
    presses.forEach((type) => track.addEventListener(type, onKeys));

    return register(track, { setIndex: select, refresh }, () => {
      presses.forEach((type) => track.removeEventListener(type, onKeys));
      track.removeAttribute('data-lg-keys');
      unbind();
      unbindDrag?.();
    });
  }

  /* ============================================================================
     Menu: a native popover, with the roles and the keys of a menu
     ============================================================================ */

  /**
   * Open the menu with a right click, the menu key or a finger that stays, at that point. `opening` is told which of
   * the elements it is for. Phones with Android send `contextmenu` for the finger too; an iPhone sends nothing.
   */
  function bindContext(menu, elements, opening) {
    const point = document.createElement('span'); // the menu follows it, as it would follow a button
    Object.assign(point.style, { position: 'fixed', width: 0, height: 0, pointerEvents: 'none' });
    const tree = menu.getRootNode();
    let press = null;
    let held = false;

    const show = (element, x, y) => {
      if (!point.isConnected) (tree instanceof ShadowRoot ? tree : document.body).append(point);
      Object.assign(point.style, { left: `${x}px`, top: `${y}px` });
      menu.hidePopover(); // it may be open for another element
      opening(element);
      menu.showPopover({ source: point });
      // The browser closes a popover when a press that began outside ends outside. From here on this one ends inside.
      if (press) menu.setPointerCapture(press.id);
    };

    const release = () => {
      clearTimeout(press?.timer);
      press = null;
    };

    const onDown = (event) => {
      held = false;
      release();
      if (!event.isPrimary) return;
      const { currentTarget: element, clientX: x, clientY: y } = event;
      press = { id: event.pointerId, x, y };
      if (event.pointerType === 'mouse') return;
      press.timer = setTimeout(() => {
        held = true;
        show(element, x, y);
      }, HOLD);
    };
    const onMove = (event) => {
      if (event.pointerId === press?.id && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10) release();
    };
    const onContext = (event) => {
      event.preventDefault();
      if (held) return; // the finger that stays was already told apart
      held = event.pointerType === 'touch';
      clearTimeout(press?.timer);
      const element = event.currentTarget;
      const box = element.getBoundingClientRect();
      // The menu key may come with no place.
      const byKey = !press && !event.clientX && !event.clientY;
      show(element, byKey ? box.left + 16 : event.clientX, byKey ? box.top + 16 : event.clientY);
    };
    // A finger that stayed on a link or a button does not press it when it leaves. A key does: its click has no detail.
    const onClick = (event) => {
      const isEnd = held && event.detail > 0;
      held = false;
      if (!isEnd) return;
      event.preventDefault();
      event.stopPropagation();
    };

    const own = [['pointerdown', onDown], ['contextmenu', onContext]];
    const page = [['pointermove', onMove], ['pointerup', release], ['pointercancel', release]];
    elements.forEach((element) => {
      element.setAttribute('data-lg-context', '');
      own.forEach(([type, listener]) => element.addEventListener(type, listener));
      element.addEventListener('click', onClick, true);
    });
    page.forEach(([type, listener]) => window.addEventListener(type, listener, true));

    return () => {
      release();
      point.remove();
      elements.forEach((element) => {
        element.removeAttribute('data-lg-context');
        own.forEach(([type, listener]) => element.removeEventListener(type, listener));
        element.removeEventListener('click', onClick, true);
      });
      page.forEach(([type, listener]) => window.removeEventListener(type, listener, true));
    };
  }

  function initMenu(menu, optionsOrCallback) {
    if (!menu) return { destroy: () => {} };
    controllers.get(menu)?.destroy();
    const { onSelect, context } = typeof optionsOrCallback === 'function' ? { onSelect: optionsOrCallback } : optionsOrCallback || {};

    const tree = menu.getRootNode(); // the document, or the web component that the menu is in
    const id = CSS.escape(menu.id);
    const buttons = `[popovertarget="${id}"]:not([popovertargetaction="hide"]), [commandfor="${id}"]:not([command="hide-popover"])`;
    const named = menu.matches('[aria-label], [aria-labelledby]');
    let opener = null;
    let fromEnd = false;
    let element = null; // the one of `context` that the menu is open for, or null when a button opened it
    let asked = null; // the same, just before it opens

    /** Say what each part is, unless the page already does. Items and buttons may come and go with the app. */
    const prepare = () => {
      const say = (el, name, value) => el.hasAttribute(name) || el.setAttribute(name, value);
      say(menu, 'role', 'menu');
      itemsOf(menu, MENU_ITEM).forEach((item) => {
        say(item, 'role', 'menuitem');
        item.tabIndex = -1; // the arrows move inside a menu, and Tab leaves it
      });
      tree.querySelectorAll(buttons).forEach((button) => say(button, 'aria-haspopup', 'menu'));
    };
    const focusFirst = () => {
      const items = reachableIn(menu, MENU_ITEM);
      const first = items.find((item) => item.getAttribute('aria-checked') === 'true') ?? items[0];
      (fromEnd ? items.at(-1) : first)?.focus();
      fromEnd = false;
    };

    const unbindContext =
      context && bindContext(menu, context instanceof Element ? [context] : Array.from(context), (el) => (asked = el));

    const onBeforeToggle = ({ newState, source }) => {
      if (newState === 'open') {
        prepare();
        element = asked;
        asked = null;
        // The button that was pressed, as a menu can have many. Safari does not focus a button that is clicked.
        opener = element ? tree.activeElement : (source ?? tree.activeElement?.closest(buttons) ?? tree.querySelector(buttons));
        if (!named && (element ?? opener)) menu.ariaLabelledByElements = [element ?? opener];
        element?.setAttribute('data-lg-held', '');
        return;
      }
      element?.removeAttribute('data-lg-held');
      if (menu.contains(tree.activeElement)) opener?.focus({ preventScroll: true });
    };

    /**
     * Safari 26.0 does not turn the menu of a button to its other side once the page has scrolled, and leaves it
     * out of the screen. Where there is room on that side, it is sent there.
     */
    const keepInside = () => {
      if (element || !opener?.isConnected || !CSS.supports('position-area: block-end')) return;
      const [box, from] = [menu.getBoundingClientRect(), opener.getBoundingClientRect()];
      const { clientWidth, clientHeight } = document.documentElement;
      // It may still be growing: its middle is where it will be.
      const [x, y, w, h] = [(box.left + box.right) / 2, (box.top + box.bottom) / 2, menu.offsetWidth / 2, menu.offsetHeight / 2];
      const sides = [];
      if (y + h > clientHeight && from.top - 2 * h - 16 >= 0) sides.push('block');
      if (y - h < 0 && from.bottom + 2 * h + 16 <= clientHeight) sides.push('block');
      if (x + w > clientWidth && from.right - 2 * w >= 0) sides.push('inline');
      if (x - w < 0 && from.left + 2 * w <= clientWidth) sides.push('inline');
      if (sides.length) menu.setAttribute('data-lg-flip', sides.join(' '));
    };

    const onToggle = ({ newState }) => {
      if (newState !== 'open') return menu.removeAttribute('data-lg-flip');
      keepInside();
      focusFirst();
    };

    // The arrows that open a menu from its button.
    const onButtonKey = (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const button = event.target instanceof Element ? event.target.closest(buttons) : null;
      if (!button || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
      event.preventDefault();
      fromEnd = event.key === 'ArrowUp';
      if (menu.matches(':popover-open')) focusFirst();
      else button.click();
    };

    const onKeydown = (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'Tab') {
        menu.hidePopover(); // the focus is on the button again, and goes on from there
        return;
      }
      const items = reachableIn(menu, MENU_ITEM);
      const at = items.indexOf(itemAt(menu, MENU_ITEM, event));
      let next;
      if (event.key === 'ArrowDown') next = items[(at + 1) % items.length];
      else if (event.key === 'ArrowUp') next = items.at(at < 1 ? -1 : at - 1);
      else if (event.key === 'Home') next = items[0];
      else if (event.key === 'End') next = items.at(-1);
      else if (event.key.length === 1 && event.key !== ' ') {
        const typed = event.key.toLowerCase();
        next = [...items.slice(at + 1), ...items.slice(0, at + 1)].find((item) =>
          item.textContent.trim().toLowerCase().startsWith(typed)
        );
      }
      if (!next) return;
      event.preventDefault();
      next.focus();
    };

    // One item lit at a time, whether it is the mouse or the keyboard.
    const onPointerMove = (event) => {
      const item = itemAt(menu, MENU_ITEM, event);
      if (event.pointerType === 'mouse' && item && isEnabled(item)) item.focus({ preventScroll: true });
    };

    const onClick = (event) => {
      const item = itemAt(menu, MENU_ITEM, event);
      if (!item) return;
      if (!isEnabled(item)) {
        event.preventDefault();
        return;
      }
      const role = item.getAttribute('role');
      if (role === 'menuitemradio') {
        const group = item.closest('[role="group"]') ?? menu;
        itemsOf(group, '[role="menuitemradio"]').forEach((other) => other.setAttribute('aria-checked', String(other === item)));
      } else if (role === 'menuitemcheckbox') {
        item.setAttribute('aria-checked', String(item.getAttribute('aria-checked') !== 'true'));
      }
      menu.hidePopover();
      onSelect?.(itemsOf(menu, MENU_ITEM).indexOf(item), item, element);
    };

    const listeners = [
      [menu, 'beforetoggle', onBeforeToggle],
      [menu, 'toggle', onToggle],
      [menu, 'keydown', onKeydown],
      [menu, 'pointermove', onPointerMove],
      [menu, 'click', onClick],
      [tree, 'keydown', onButtonKey],
    ];
    prepare();
    listeners.forEach(([target, type, listener]) => target.addEventListener(type, listener));

    return register(menu, {}, () => {
      listeners.forEach(([target, type, listener]) => target.removeEventListener(type, listener));
      unbindContext?.();
      if (!named) menu.removeAttribute('aria-labelledby');
    });
  }

  /* ============================================================================
     What a sheet and a drawer share: they are native dialogs that a finger sends away
     ============================================================================ */

  /** Ask first, as Escape does: the page may keep it open while there is something to save. */
  function askToClose(dialog) {
    if (typeof dialog.requestClose === 'function') dialog.requestClose();
    else dialog.close();
  }

  /**
   * Safari and Firefox take a dialog away at once when it closes. There it first goes on to `translate`, out of the
   * screen. Returns a function that undoes the movement, which a finger may have stopped.
   */
  async function goOut(dialog, translate) {
    const moves = [dialog.animate({ translate }, GLIDE), dialog.animate({ opacity: 0 }, { ...GLIDE, pseudoElement: '::backdrop' })];
    const isOut = await moves[0].finished.then(() => true, () => false); // or a finger catches it on its way
    if (isOut) askToClose(dialog);
    return () => moves.forEach((move) => move.cancel());
  }

  /** The listeners that close it from outside, for the browsers without closedby="any". */
  function outsideCloses(dialog) {
    if (dialog.getAttribute('closedby') !== 'any' || 'closedBy' in HTMLDialogElement.prototype) return [];
    let pressedOutside = false;
    const isOutside = ({ target, clientX: x, clientY: y }) => {
      const box = dialog.getBoundingClientRect();
      return target === dialog && (x < box.left || x > box.right || y < box.top || y > box.bottom);
    };
    return [
      ['pointerdown', (event) => (pressedOutside = isOutside(event))],
      ['pointerup', (event) => pressedOutside && isOutside(event) && askToClose(dialog)],
    ];
  }

  /* ============================================================================
     Sheet: a native dialog that a finger can make taller, shorter or send away
     ============================================================================ */

  function initSheet(sheet, optionsOrCallback) {
    if (!sheet) return { setDetent: () => 0, destroy: () => {} };
    controllers.get(sheet)?.destroy();
    const { detents = ['medium', 'large'], onChange } = optionsFrom(optionsOrCallback);
    const shares = detents.map((detent) => DETENTS[detent] ?? Number(detent)).sort((a, b) => a - b);
    const grabber = sheet.querySelector('.lg-grabber');
    const isCard = window.matchMedia(SHEET_IS_CARD);
    let at = 0;
    let pull = null;
    let justPulled = false;

    /** What it measures at each stop. With no stops, it is as tall as its content and can only be sent away. */
    const heights = () => {
      const room = parseFloat(getComputedStyle(sheet).maxHeight) || window.innerHeight;
      return shares.length ? shares.map((share) => Math.min(share * window.innerHeight, room)) : [pull.from];
    };

    const rest = (index) => {
      at = Math.max(0, Math.min(shares.length - 1, index));
      const share = shares[at];
      sheet.removeAttribute('data-lg-pulling');
      sheet.style.translate = '';
      if (share < 1) sheet.style.setProperty('--lg-sheet-height', `${share * 100}dvh`);
      else sheet.style.removeProperty('--lg-sheet-height');
      sheet.toggleAttribute('data-lg-large', share >= 1);
      grabber?.setAttribute('aria-expanded', String(at === shares.length - 1));
      return at;
    };
    const select = (index) => {
      const before = at;
      if (rest(index) !== before) onChange?.(at);
      return at;
    };

    const leave = async (stay) => {
      ['data-lg-pulling', 'data-lg-large'].forEach((name) => sheet.removeAttribute(name)); // it leaves as tall as it is
      if (CSS.supports('overlay', 'auto') || prefersReducedMotion()) askToClose(sheet);
      else (await goOut(sheet, `0 ${window.innerHeight - sheet.offsetTop}px`))();
      if (pull) return;
      if (sheet.open) stay(); // the page did not let it go
      else sheet.style.translate = ''; // it goes on from the finger to the edge of the screen
    };

    const onDown = (event) => {
      const target = event.target instanceof Element ? event.target : null;
      const part = target?.closest('.lg-grabber, .lg-sheet-bar');
      const control = target?.closest('a[href], button, input, select, textarea, label');
      if (!part || (control && control !== grabber) || !event.isPrimary || event.button !== 0 || isCard.matches) return;
      // Its speed counts from here: a browser may tell a quick flick in a single movement.
      pull = { id: event.pointerId, part, y: event.clientY, moving: false, speed: 0, last: event.clientY, time: event.timeStamp };
    };

    const onMove = (event) => {
      if (event.pointerId !== pull?.id) return;
      if (!pull.moving) {
        if (!event.buttons) pull = null; // a mouse that was let go outside
        if (!pull || Math.abs(event.clientY - pull.y) < DRAG_START) return;
        // From wherever it is, which may be on its way to another height.
        Object.assign(pull, { moving: true, y: event.clientY, from: sheet.offsetHeight });
        pull.heights = heights();
        pull.part.setPointerCapture(pull.id);
        sheet.setAttribute('data-lg-pulling', '');
        sheet.getAnimations().forEach((animation) => animation.cancel());
      }
      const elapsed = event.timeStamp - pull.time;
      if (elapsed > 0) {
        pull.speed = 0.4 * pull.speed + (0.6 * (event.clientY - pull.last)) / elapsed;
        Object.assign(pull, { last: event.clientY, time: event.timeStamp });
      }
      pull.wanted = pull.from - (event.clientY - pull.y);
      const [least, most] = [pull.heights[0], pull.heights.at(-1)];
      sheet.style.setProperty('--lg-sheet-height', `${Math.max(least, Math.min(most, pull.wanted)).toFixed(1)}px`);
      sheet.style.translate = `0 ${Math.max(0, least - pull.wanted).toFixed(1)}px`;
    };

    const onUp = (event) => {
      if (event.pointerId !== pull?.id) return;
      const { moving, wanted, speed, time, heights: stops } = pull;
      pull = null;
      if (!moving) return;
      justPulled = true;
      setTimeout(() => (justPulled = false));
      // Where it would stop on its own: a quick flick goes further than the finger did.
      const aim = wanted - (event.timeStamp - time < 80 ? speed * FLICK : 0);
      const distance = (stop) => Math.abs(stop - aim);
      const stay = () => select(stops.reduce((best, stop, i) => (distance(stop) < distance(stops[best]) ? i : best), 0));
      if (event.type === 'pointerup' && aim < stops[0] / 2) leave(stay);
      else stay();
    };

    const onClick = (event) => {
      if (!grabber?.contains(event.target)) return;
      if (!justPulled) select((at + 1) % shares.length);
      justPulled = false;
    };

    const onKeydown = (event) => {
      const step = { ArrowUp: 1, ArrowDown: -1 }[event.key];
      if (!step || event.target !== grabber || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      select(at + step);
    };

    // It opens at its first height, whatever it was when it was closed.
    const onBeforeToggle = (event) => event.target === sheet && event.newState === 'open' && rest(0);

    const listeners = [
      ['pointerdown', onDown],
      ['pointermove', onMove],
      ['pointerup', onUp],
      ['pointercancel', onUp],
      ['dragstart', (event) => pull && event.preventDefault()], // Safari may take the title along, and the finger with it
      ['click', onClick],
      ['keydown', onKeydown],
      ['beforetoggle', onBeforeToggle],
      ...outsideCloses(sheet),
    ];
    listeners.forEach(([type, listener]) => sheet.addEventListener(type, listener));
    if (grabber) grabber.hidden = shares.length < 2;
    sheet.setAttribute('data-lg-ready', '');
    rest(0);

    return register(sheet, { setDetent: (index) => select(clampIndex(index, shares.length)) }, () => {
      listeners.forEach(([type, listener]) => sheet.removeEventListener(type, listener));
      ['data-lg-ready', 'data-lg-large', 'data-lg-pulling'].forEach((name) => sheet.removeAttribute(name));
      sheet.style.removeProperty('--lg-sheet-height');
      sheet.style.translate = '';
    });
  }

  /* ============================================================================
     Drawer: a native dialog at the side, which a finger sends back there
     ============================================================================ */

  function initDrawer(drawer) {
    if (!drawer) return { destroy: () => {} };
    controllers.get(drawer)?.destroy();
    let pull = null;
    let justPulled = false;

    /** The side it leaves to: -1 is the left one. */
    const out = () => (drawer.classList.contains('lg-drawer-end') === isRtl(drawer) ? -1 : 1);
    /** How far it is from being out of sight. */
    const room = () => (out() < 0 ? drawer.getBoundingClientRect().right : window.innerWidth - drawer.getBoundingClientRect().left);

    const stay = () => {
      drawer.removeAttribute('data-lg-pulling');
      drawer.style.removeProperty('--lg-drawer-pull');
      drawer.style.translate = ''; // back to its place, or on to the edge of the screen when it has closed
    };

    const leave = async (far) => {
      if (CSS.supports('overlay', 'auto') || prefersReducedMotion()) askToClose(drawer);
      else (await goOut(drawer, `${out() * far}px 0`))();
      if (!pull) stay();
    };

    const onDown = (event) => {
      const target = event.target instanceof Element ? event.target : null;
      // A field takes the finger for its own text, and a slider for its thumb.
      if (!event.isPrimary || event.button !== 0 || target?.closest('input, select, textarea, [contenteditable]')) return;
      pull = { id: event.pointerId, x: event.clientX, y: event.clientY, moving: false, by: 0, speed: 0, last: event.clientX, time: event.timeStamp };
    };

    const onMove = (event) => {
      if (event.pointerId !== pull?.id) return;
      if (!pull.moving) {
        const by = (event.clientX - pull.x) * out();
        // A mouse that was let go outside, or a finger that goes up or down its list.
        if (!event.buttons || Math.abs(event.clientY - pull.y) > Math.max(DRAG_START, by)) pull = null;
        if (!pull || by < DRAG_START) return;
        Object.assign(pull, { moving: true, x: event.clientX, room: room() });
        if (drawer.hasPointerCapture?.(pull.id) === false) drawer.setPointerCapture(pull.id);
        drawer.setAttribute('data-lg-pulling', '');
        drawer.getAnimations().forEach((animation) => animation.cancel());
      }
      const elapsed = event.timeStamp - pull.time;
      if (elapsed > 0) {
        pull.speed = 0.4 * pull.speed + (0.6 * (event.clientX - pull.last) * out()) / elapsed;
        Object.assign(pull, { last: event.clientX, time: event.timeStamp });
      }
      pull.by = Math.max(0, (event.clientX - pull.x) * out()); // only towards its side
      drawer.style.translate = `${(pull.by * out()).toFixed(1)}px 0`;
      drawer.style.setProperty('--lg-drawer-pull', Math.min(1, pull.by / pull.room).toFixed(3));
    };

    const onUp = (event) => {
      if (event.pointerId !== pull?.id) return;
      const { moving, by, speed, time, room: far } = pull;
      pull = null;
      if (!moving) return;
      justPulled = true;
      setTimeout(() => (justPulled = false));
      // Where it would stop on its own: a quick flick goes further than the finger did.
      const aim = by + (event.timeStamp - time < 80 ? speed * FLICK : 0);
      if (event.type === 'pointerup' && aim > far / 3) leave(far);
      else stay();
    };

    // Before the click reaches what is inside: the end of a pull is not a press on the link under the finger.
    const onClick = (event) => {
      if (justPulled) {
        justPulled = false;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      // The page it leads to may be this same document, where the drawer would stay on top of it.
      if (link && !opensElsewhere(link, event)) askToClose(drawer);
    };

    const listeners = [
      ['pointerdown', onDown],
      ['pointermove', onMove],
      ['pointerup', onUp],
      ['pointercancel', onUp],
      ['dragstart', (event) => pull && event.preventDefault()], // a link would go with the finger instead
      ['click', onClick, true],
      ...outsideCloses(drawer),
    ];
    listeners.forEach(([type, listener, early]) => drawer.addEventListener(type, listener, early));
    drawer.setAttribute('data-lg-ready', '');

    return register(drawer, {}, () => {
      listeners.forEach(([type, listener, early]) => drawer.removeEventListener(type, listener, early));
      drawer.removeAttribute('data-lg-ready');
      pull = null;
      stay();
    });
  }

  /* ============================================================================
     Toast: a notice that comes from an edge of the screen and leaves on its own
     ============================================================================ */

  const toastStacks = new Map(); // one for each edge
  const toastEnds = new WeakMap(); // how to send each notice away

  let toastWatch = null; // sees the dialogs open and close while there are notices

  /** What is outside a dialog that stops the page cannot be pressed or read aloud, so the notices go into it. */
  function placeToasts(stack) {
    const home = Array.from(document.querySelectorAll('dialog:modal')).at(-1) ?? document.body;
    if (stack.parentNode !== home) home.append(stack);
    if (typeof stack.showPopover !== 'function') return;
    // Above whatever opened after it. Not while it shows a notice, which would start again.
    if (stack.matches(':popover-open') && !stack.childElementCount) stack.hidePopover();
    if (!stack.matches(':popover-open')) stack.showPopover();
  }

  /** A dialog that opens over a notice takes it in, and one that closes gives it back to the page. */
  function watchDialogs() {
    if (toastWatch || typeof MutationObserver === 'undefined') return;
    toastWatch = new MutationObserver((changes) => {
      if (!changes.some(({ target }) => target.localName === 'dialog')) return;
      toastStacks.forEach((stack) => stack.isConnected && stack.childElementCount && placeToasts(stack));
    });
    toastWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['open'], subtree: true });
  }

  function toast(message, { duration, edge = 'top', icon, action } = {}) {
    if (typeof document === 'undefined') return { element: null, dismiss: () => {} };
    const away = edge === 'bottom' ? 1 : -1;
    const element = document.createElement('div');
    const text = document.createElement('span');
    element.className = 'lg-glass lg-toast';
    text.append(message); // as text: what a person wrote stays what they wrote
    element.append(...(icon ? [icon, text] : [text]));

    let stack = toastStacks.get(edge);
    if (!stack?.isConnected) {
      stack = document.createElement('div');
      stack.className = 'lg-toasts';
      stack.setAttribute('data-lg-edge', edge);
      stack.setAttribute('role', 'log'); // a screen reader says each notice when it comes, without stopping what it was saying
      stack.setAttribute('popover', 'manual'); // over a dialog too
      toastStacks.set(edge, stack);
    }

    let left = duration ?? (action ? 2 * TOAST_STAYS : TOAST_STAYS);
    let timer = null;
    let since = 0;
    let pull = null;
    let gone = false;
    let isOver = false;
    let hasFocus = false;

    const run = () => {
      if (gone || timer !== null || !(left > 0) || !element.isConnected) return;
      since = performance.now();
      timer = setTimeout(dismiss, left);
    };
    /** While a pointer is over it, or the focus inside it, there is time to read it and to press its button. */
    const hold = () => {
      if (timer === null) return;
      clearTimeout(timer);
      timer = null;
      left = Math.max(1000, left - (performance.now() - since));
    };
    const wait = (changes) => () => {
      ({ isOver = isOver, hasFocus = hasFocus } = changes);
      if (isOver || hasFocus) hold();
      else run();
    };

    const onDown = (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!event.isPrimary || event.button !== 0 || event.pointerType === 'mouse' || target?.closest('button, a[href]')) return;
      pull = { id: event.pointerId, y: event.clientY, by: 0, moving: false };
    };
    const onMove = (event) => {
      if (event.pointerId !== pull?.id) return;
      pull.by = Math.max(0, (event.clientY - pull.y) * away); // only towards its edge
      if (!pull.moving && pull.by < DRAG_START) return;
      if (!pull.moving && element.hasPointerCapture?.(pull.id) === false) element.setPointerCapture(pull.id);
      pull.moving = true;
      element.setAttribute('data-lg-pulling', '');
      element.style.translate = `0 ${(pull.by * away).toFixed(1)}px`;
    };
    const onUp = (event) => {
      if (event.pointerId !== pull?.id) return;
      const { moving, by } = pull;
      pull = null;
      if (!moving) return;
      element.removeAttribute('data-lg-pulling');
      if (event.type === 'pointerup' && by > element.offsetHeight / 2) dismiss();
      else element.style.translate = '';
    };
    const onKeydown = (event) => event.key === 'Escape' && !event.isComposing && dismiss();

    const listeners = [
      ['pointerenter', wait({ isOver: true })],
      ['pointerleave', wait({ isOver: false })],
      ['focusin', wait({ hasFocus: true })],
      ['focusout', wait({ hasFocus: false })],
      ['pointerdown', onDown],
      ['pointermove', onMove],
      ['pointerup', onUp],
      ['pointercancel', onUp],
      ['keydown', onKeydown],
    ];

    function dismiss() {
      if (gone) return;
      gone = true;
      clearTimeout(timer);
      listeners.forEach(([type, listener]) => element.removeEventListener(type, listener));
      if (!element.isConnected) return;
      const beyond = `0 ${away * (element.offsetHeight + element.offsetTop + 24)}px`;
      const leaving = element.animate(prefersReducedMotion() ? { opacity: 0 } : { opacity: 0, translate: beyond }, GLIDE);
      leaving.finished.catch(() => {}).then(() => element.remove());
    }

    if (action) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'lg-toast-action';
      button.textContent = action.label;
      button.addEventListener('click', () => {
        dismiss();
        action.onSelect?.();
      });
      element.append(button);
    }

    const show = () => {
      if (gone) return;
      stack.append(element);
      listeners.forEach(([type, listener]) => element.addEventListener(type, listener));
      toastEnds.set(element, dismiss);
      Array.from(stack.children).slice(0, -TOASTS_AT_ONCE).forEach((old) => toastEnds.get(old)?.());
      const from = prefersReducedMotion() ? { opacity: 0 } : { opacity: 0, translate: `0 ${away * (element.offsetHeight + 24)}px` };
      element.animate([from, {}], { duration: 450, easing: GLIDE.easing });
      run();
    };
    const isFirst = !stack.childElementCount;
    watchDialogs();
    placeToasts(stack);
    // A screen reader only says what comes into a place that it already knows.
    if (isFirst) setTimeout(show, 30);
    else show();

    return { element, dismiss };
  }

  /* ============================================================================
     Stepper: the buttons of a native number input
     ============================================================================ */

  function initStepper(stepper) {
    const input = stepper?.querySelector('input');
    const buttons = Array.from(stepper?.querySelectorAll('button') ?? []);
    if (!input || buttons.length < 2) return { refresh: () => {}, destroy: () => {} };
    controllers.get(stepper)?.destroy();
    let timer = null;
    let repeated = false;

    const tell = (type) => input.dispatchEvent(new Event(type, { bubbles: true }));

    /** At an end, its button is off. It is not `disabled`, which would take the focus and the press away. */
    const refresh = () => {
      const value = input.valueAsNumber;
      const ends = [input.min !== '' && value <= Number(input.min), input.max !== '' && value >= Number(input.max)];
      [buttons[0], buttons.at(-1)].forEach((button, i) => {
        const off = String(input.matches(':disabled') || input.readOnly || ends[i]);
        if (button.getAttribute('aria-disabled') !== off) button.setAttribute('aria-disabled', off);
      });
    };

    const step = (button) => {
      if (button.matches(OFF)) return false;
      const before = input.value;
      if (button === buttons[0]) input.stepDown();
      else input.stepUp();
      if (input.value === before) return false;
      tell('input');
      return true;
    };

    const stop = () => {
      clearTimeout(timer);
      timer = null;
    };
    const buttonOf = (event) => buttons.find((button) => button.contains(event.target));

    const onDown = (event) => {
      const button = buttonOf(event);
      repeated = false;
      stop();
      if (!button || event.button !== 0 || !event.isPrimary) return;
      const again = () => {
        if (!step(button)) return;
        repeated = true;
        timer = setTimeout(again, REPEAT);
      };
      timer = setTimeout(again, HOLD);
    };
    const onEnd = () => {
      if (repeated && timer !== null) tell('change'); // once, when it is over, as the browser does with its own arrows
      stop();
    };
    const onClick = (event) => {
      const button = buttonOf(event);
      const isEnd = repeated && event.detail > 0; // of a press that already did its work; a key has no detail
      repeated = false;
      if (button && !isEnd && step(button)) tell('change');
    };
    const onReset = (event) => event.target === input.form && setTimeout(refresh);

    const listeners = [
      [stepper, 'pointerdown', onDown],
      [stepper, 'pointerleave', onEnd],
      [stepper, 'click', onClick],
      [stepper, 'contextmenu', (event) => buttonOf(event) && event.preventDefault()], // a finger that stays, in Android
      [input, 'input', refresh],
      [window, 'pointerup', onEnd],
      [window, 'pointercancel', onEnd],
      [window, 'reset', onReset],
    ];
    listeners.forEach(([target, type, listener]) => target.addEventListener(type, listener));
    // The arrow keys already change a number input, so for the keyboard its buttons would be two stops too many.
    buttons.forEach((button) => (button.tabIndex = -1));
    const limits = new MutationObserver(refresh);
    limits.observe(input, { attributes: true, attributeFilter: ['min', 'max', 'disabled', 'readonly'] });
    refresh();

    return register(stepper, { refresh }, () => {
      stop();
      limits.disconnect();
      listeners.forEach(([target, type, listener]) => target.removeEventListener(type, listener));
      buttons.forEach((button) => button.removeAttribute('tabindex'));
    });
  }

  /* ============================================================================
     Expanding search: what the stylesheet cannot do, which is to leave the field
     ============================================================================ */

  function initSearch(form, optionsOrCallback) {
    const input = form?.querySelector('input');
    if (!input) return { destroy: () => {} };
    controllers.get(form)?.destroy();
    const { onChange } = optionsFrom(optionsOrCallback);

    const onInput = () => onChange?.(input.value);
    // A phone leaves the focus in the field when a button is pressed, and with it the keyboard on the screen.
    const onReset = () => {
      input.blur();
      setTimeout(onInput); // the form empties its fields right after this event
    };
    const onKeydown = (event) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.preventDefault(); // only the search closes, not the dialog that it may be in
      form.reset();
    };

    const listeners = [[input, 'input', onInput], [form, 'reset', onReset], [form, 'keydown', onKeydown]];
    listeners.forEach(([target, type, listener]) => target.addEventListener(type, listener));
    return register(form, {}, () => listeners.forEach(([target, type, listener]) => target.removeEventListener(type, listener)));
  }

  /* ============================================================================
     Bent edges: a displacement map, shaped like the element, inside backdrop-filter
     ============================================================================ */

  let filterCount = 0;

  /** Only Chromium draws an SVG filter in backdrop-filter. The others accept the value and draw nothing. */
  function canRefract() {
    return typeof navigator !== 'undefined' && !!navigator.userAgentData?.brands?.some(({ brand }) => brand === 'Chromium');
  }

  /**
   * Columns `from` to `to` of the map for an element of this shape. Red moves the picture sideways and green
   * up or down; 128 leaves it in place.
   */
  function edgeMap({ width, height, radius, bevel }, from, to) {
    const canvas = document.createElement('canvas');
    canvas.width = to - from;
    canvas.height = height;
    const context = canvas.getContext('2d');
    const image = context.createImageData(canvas.width, height);
    for (let y = 0; y < height; y += 1) {
      for (let x = from; x < to; x += 1) {
        const fromCentreX = x + 0.5 - width / 2;
        const fromCentreY = y + 0.5 - height / 2;
        const cornerX = Math.abs(fromCentreX) - (width / 2 - radius);
        const cornerY = Math.abs(fromCentreY) - (height / 2 - radius);
        const inCorner = cornerX > 0 && cornerY > 0;
        const reach = inCorner ? Math.hypot(cornerX, cornerY) : Math.max(cornerX, cornerY);
        const towardsX = (inCorner ? cornerX / reach : Number(cornerX > cornerY)) * Math.sign(fromCentreX);
        const towardsY = (inCorner ? cornerY / reach : Number(cornerX <= cornerY)) * Math.sign(fromCentreY);
        const slope = Math.min(1, Math.max(0, 1 - (radius - reach) / bevel)); // 0 inside, 1 on the edge
        const bend = 1 - Math.sqrt(1 - slope * slope); // the profile of a round bevel
        const at = (y * canvas.width + x - from) * 4;
        image.data.set([128 - towardsX * bend * 127, 128 - towardsY * bend * 127, 128, 255], at);
      }
    }
    context.putImageData(image, 0, 0);
    return canvas.toDataURL();
  }

  function svgElement(name, attributes) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    return element;
  }

  function refract(el, { depth = 12, strength = 24 } = {}) {
    if (!el || !canRefract()) return { refresh: () => {}, destroy: () => {} };

    const id = `lg-refraction-${(filterCount += 1)}`;
    const host = svgElement('svg', { width: 0, height: 0, 'aria-hidden': 'true' });
    host.style.position = 'absolute'; // set from here: a strict Content Security Policy blocks style attributes
    const filter = svgElement('filter', { id, x: 0, y: 0, filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' });
    // One column of the middle fills the width and both ends lie on top, so a wider element needs no new pictures.
    const parts = ['middle', 'left', 'right'].map((result) =>
      svgElement('feImage', { x: 0, y: 0, preserveAspectRatio: 'none', result })
    );
    const map = svgElement('feMerge', { result: 'map' });
    map.append(...parts.map((part) => svgElement('feMergeNode', { in: part.getAttribute('result') })));
    const bend = svgElement('feDisplacementMap', {
      in: 'SourceGraphic', in2: 'map', scale: 2 * strength, xChannelSelector: 'R', yChannelSelector: 'G',
    });
    filter.append(...parts, map, bend);
    host.append(filter);
    // url(#…) is looked up in the tree of the element, which inside a web component is not the document.
    const tree = el.getRootNode();
    (tree instanceof ShadowRoot ? tree : document.body).append(host);

    let drawn = ''; // the shape that the pictures are for
    let wanted = '';
    let timer;

    const draw = async (shape, end) => {
      const { width } = shape;
      const pictures = [[Math.floor(width / 2), Math.floor(width / 2) + 1], [0, end], [width - end, width]].map((columns) => {
        const picture = new Image();
        picture.src = edgeMap(shape, ...columns);
        return picture;
      });
      const now = wanted;
      // A filter without its map would blank the glass for a moment.
      await Promise.all(pictures.map((picture) => picture.decode().catch(() => {})));
      if (now !== wanted) return;
      drawn = now;
      parts.forEach((part, i) => part.setAttribute('href', pictures[i].src));
      el.style.setProperty('--lg-refraction', `url(#${id})`);
    };

    const refresh = () => {
      const width = el.offsetWidth;
      const height = el.offsetHeight;
      if (!width || !height) return;
      const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, width / 2, height / 2);
      const bevel = Math.min(depth, width / 2, height / 2);
      const end = Math.ceil(Math.max(radius, bevel));
      // In the same frame as the element, or the glass would end before it does while it grows.
      [filter, ...parts].forEach((part) => part.setAttribute('height', height));
      [filter, parts[0]].forEach((part) => part.setAttribute('width', width));
      parts.slice(1).forEach((part) => part.setAttribute('width', end));
      parts[2].setAttribute('x', width - end);

      const shape = [height, radius, bevel].join();
      if (shape === wanted) return;
      wanted = shape;
      clearTimeout(timer);
      if (shape === drawn) return;
      // The pictures it has, stretched, will do until the size settles.
      timer = setTimeout(draw, drawn ? 100 : 0, { width, height, radius, bevel }, end);
    };
    const sizes = new ResizeObserver(refresh);
    sizes.observe(el);
    refresh();

    return {
      refresh,
      destroy: () => {
        sizes.disconnect();
        clearTimeout(timer);
        wanted = 'gone';
        host.remove();
        el.style.removeProperty('--lg-refraction');
      },
    };
  }

  /* ============================================================================
     Page-wide theme and material
     ============================================================================ */

  function setTheme(theme) {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (!theme || theme === 'system') delete root.dataset.lgTheme;
    else root.dataset.lgTheme = theme;
  }

  function setVariant(variant) {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (!variant || variant === 'clear') delete root.dataset.lgVariant;
    else root.dataset.lgVariant = variant;
  }

  const DURATION = DEFAULT_DURATION;

  const LiquidGlass = {
    DURATION,
    initTabBar,
    moveTabBarTo,
    setTabBarIndex,
    initHide,
    initSegmented,
    setSegmentedIndex,
    initMenu,
    initSheet,
    initDrawer,
    toast,
    initStepper,
    initSearch,
    canRefract,
    refract,
    setTheme,
    setVariant,
  };

  globalScope.LiquidGlass = LiquidGlass;
})(typeof window !== 'undefined' ? window : globalThis);
