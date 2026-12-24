/* Generated from src/liquid-glass.mjs. Do not edit. */
(function (globalScope) {
  'use strict';
  /**
   * Liquid Glass Web: tab bar with a travelling lens that makes room for the page, segmented control,
   * menu, and edges that bend the light.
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
  const GESTURES = ['wheel', 'touchmove', 'pointerdown', 'keydown']; // what tells a person from a page that scrolls itself

  const runningAnimations = new WeakMap();
  const controllers = new WeakMap();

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

  /** How wide and how tall the lens gets while it moves. */
  function bubbleScale(bar, options) {
    return [
      Number(bar.dataset.growWidth || options.bubbleWidthScale) || 1.18,
      Number(bar.dataset.growHeight || options.bubbleHeightScale) || 1.3,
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
      [[0, 1], [0.125, 1.012], [0.25, 1.028], [0.375, 1.037], [0.42, 1.038], [0.58, 1.038], [0.67, 1.032], [0.79, 1.018], [0.88, 1.007], [0.96, 1], [1, 1]],
      live.bar,
      asScale
    );
    run(toIcon, [[0, 1], [0.26, 1.12], [0.35, 1.3], [0.7, 1.3], [0.88, 1], [1, 1]], live.toIcon, asScale);
    if (from !== to) run(fromIcon, [[0, 1], [0.18, 1.15], [0.3, 1], [1, 1]], live.fromIcon, asScale);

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

  /* With minimize, the bar carries data-lg-minimizes, and data-lg-minimized while only its active tab shows. */

  function isMinimized(bar) {
    return bar.hasAttribute('data-lg-minimized');
  }

  function setMinimized(bar, on) {
    bar.toggleAttribute('data-lg-minimized', on);
  }

  /** As on iOS 26: scrolling down leaves only the active tab, and scrolling up or a tap opens the bar again. */
  function bindMinimize(bar, scroller) {
    const page = document.scrollingElement; // null when the body scrolls inside a page without a doctype
    const box = scroller instanceof Element ? scroller : (page ?? document.body);
    const target = box === page ? window : box;
    let last = box.scrollTop;
    let travelled = 0; // in one direction
    // The page scrolls itself when it loads halfway down, and when it goes to where a new tab was, at once or gliding.
    let byItself = true;

    const onGesture = () => (byItself = false);

    const onScroll = () => {
      // Phones let the page bounce past both of its ends, which looks like a change of direction.
      const top = Math.max(0, Math.min(box.scrollTop, box.scrollHeight - box.clientHeight));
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
    track.style.setProperty('--lg-seg-w', `${segment.offsetWidth}px`);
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

    return register(track, { setIndex: select, refresh }, () => {
      unbind();
      unbindDrag?.();
    });
  }

  /* ============================================================================
     Menu: a native popover, with the roles and the keys of a menu
     ============================================================================ */

  function initMenu(menu, onSelect) {
    if (!menu) return { destroy: () => {} };
    controllers.get(menu)?.destroy();

    const tree = menu.getRootNode(); // the document, or the web component that the menu is in
    const id = CSS.escape(menu.id);
    const buttons = `[popovertarget="${id}"]:not([popovertargetaction="hide"]), [commandfor="${id}"]:not([command="hide-popover"])`;
    const named = menu.matches('[aria-label], [aria-labelledby]');
    let opener = null;
    let fromEnd = false;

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

    const onBeforeToggle = ({ newState, source }) => {
      if (newState === 'open') {
        prepare();
        // The button that was pressed, as a menu can have many. Safari does not focus a button that is clicked.
        opener = source ?? tree.activeElement?.closest(buttons) ?? tree.querySelector(buttons);
        if (!named && opener) menu.ariaLabelledByElements = [opener];
      } else if (menu.contains(tree.activeElement)) {
        opener?.focus({ preventScroll: true });
      }
    };

    const onToggle = ({ newState }) => newState === 'open' && focusFirst();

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
      onSelect?.(itemsOf(menu, MENU_ITEM).indexOf(item), item);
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
      if (!named) menu.removeAttribute('aria-labelledby');
    });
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
    initSegmented,
    setSegmentedIndex,
    initMenu,
    canRefract,
    refract,
    setTheme,
    setVariant,
  };

  globalScope.LiquidGlass = LiquidGlass;
})(typeof window !== 'undefined' ? window : globalThis);
