/* Generated from src/liquid-glass.mjs. Do not edit. */
(function (globalScope) {
  'use strict';
  /**
   * Liquid Glass Web: tab bar with a travelling lens, and a segmented control.
   * No dependencies. Motion runs on the Web Animations API.
   */

  const TAB = '.lg-tab';
  const SEGMENT = '.lg-seg-tab';
  const DEFAULT_DURATION = 400;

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

  function isEnabled(item) {
    return !item.disabled && item.getAttribute('aria-disabled') !== 'true';
  }

  function isRtl(root) {
    return getComputedStyle(root).direction === 'rtl';
  }

  function clampIndex(index, count) {
    return Math.max(0, Math.min(count - 1, Math.trunc(Number(index)) || 0));
  }

  function currentIndex(root) {
    return Number(root.dataset.index) || 0;
  }

  /** Start from `initialIndex`, then `data-index`, then whatever the markup already marks as active. */
  function startIndex(root, selector, options) {
    const given = options.initialIndex ?? root.dataset.index;
    if (given !== undefined) return given;
    return itemsOf(root, selector).findIndex((item) =>
      item.matches(
        '[aria-selected="true"], [aria-checked="true"], [aria-pressed="true"], [aria-current]:not([aria-current="false"])'
      )
    );
  }

  /**
   * Expose the active item the way its role expects. Tabs and radios are one Tab stop with arrow keys;
   * links and plain buttons keep their own place in the tab order.
   */
  function markActive(items, active) {
    items.forEach((item, i) => {
      const on = i === active;
      const role = item.getAttribute('role');
      if (role === 'tab' || role === 'radio') {
        item.setAttribute(role === 'tab' ? 'aria-selected' : 'aria-checked', String(on));
        item.setAttribute('tabindex', on ? '0' : '-1');
      } else if (item.matches(`button${SEGMENT}`)) {
        item.setAttribute('aria-pressed', String(on));
      } else if (on) {
        item.setAttribute('aria-current', 'page');
      } else {
        item.removeAttribute('aria-current');
      }
    });
  }

  /** Clicks, arrow keys and layout changes for one control. Returns a function that undoes all of it. */
  function bindControl(root, selector, { select, refresh }) {
    const itemFrom = (event) => {
      const item = event.target instanceof Element ? event.target.closest(selector) : null;
      return item && root.contains(item) ? item : null;
    };

    const onClick = (event) => {
      const item = itemFrom(event);
      if (!item || !isEnabled(item)) return;
      // Ctrl, Cmd or Shift opens a link somewhere else, so this page stays where it is.
      if (item.matches('a') && (event.ctrlKey || event.metaKey || event.shiftKey)) return;
      select(itemsOf(root, selector).indexOf(item));
    };

    const onKeydown = (event) => {
      // Leave browser shortcuts alone: Alt+Left is Back.
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const item = itemFrom(event);
      const role = item?.getAttribute('role');
      if (role !== 'tab' && role !== 'radio') return;

      const items = itemsOf(root, selector);
      const reachable = items.filter((other) => isShown(other) && isEnabled(other));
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
      select(items.indexOf(next));
      next.focus();
    };

    root.addEventListener('click', onClick);
    root.addEventListener('keydown', onKeydown);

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
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onKeydown);
      sizes?.disconnect();
      children?.disconnect();
    };
  }

  /** One live controller per element: starting it again replaces the previous one. */
  function register(root, controller) {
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
    return { tabs, count: tabs.length, slotCount: slots.length, offsetOf };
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

  /** Take over mid-flight: replace the wind-up steps with the live value. */
  function resumeFrom(live, steps) {
    return [[0, live], ...steps.filter(([at]) => at >= 0.25)];
  }

  function setTabBarIndex(bar, index) {
    if (!bar) return 0;
    const { tabs, count, slotCount, offsetOf } = tabBarGeometry(bar);
    if (count === 0) return 0;
    const active = clampIndex(index, count);
    bar.style.setProperty('--lg-n', String(slotCount));
    bar.style.setProperty('--lg-x', `${offsetOf(active).toFixed(2)}px`);
    bar.dataset.index = String(active);
    markActive(tabs, active);
    return active;
  }

  function moveTabBarTo(bar, targetIndex, options = {}) {
    if (!bar) return [];
    const { tabs, count, offsetOf } = tabBarGeometry(bar);
    if (count === 0) return [];

    const from = clampIndex(bar.dataset.index, count);
    const to = clampIndex(targetIndex, count);
    if (to === from && !options.force) return [];

    const lens = bar.querySelector('.lg-lens');
    const fill = bar.querySelector('.lg-lens-fill');
    const bubble = bar.querySelector('.lg-lens-bubble');
    const fromIcon = tabs[from].querySelector('svg');
    const toIcon = tabs[to].querySelector('svg');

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
    setTabBarIndex(bar, to);
    if (!lens || typeof lens.animate !== 'function') return [];

    const duration = Number(options.duration) > 0 ? Number(options.duration) : DEFAULT_DURATION;
    const animations = [];
    const play = (el, frames, timing = { duration, easing: 'linear' }) => {
      const animation = animate(el, frames, timing);
      if (animation) animations.push(animation);
    };

    if (prefersReducedMotion()) {
      // The lens is already in its new place: fade it in there instead of moving it.
      play(fill, [{ opacity: 0 }, { opacity: 1 }], { duration: Math.min(duration, 150), easing: 'ease-out' });
      runningAnimations.set(bar, animations);
      return animations;
    }

    const x0 = live.lens.x;
    const x1 = offsetOf(to);
    const distance = x1 - x0;
    const sign = distance >= 0 ? 1 : -1;
    const stretch = sign * Math.min(Math.abs(distance) * 0.1, 5);
    const scaleX = Number(bar.dataset.growWidth || options.bubbleWidthScale) || 1.18;
    const scaleY = Number(bar.dataset.growHeight || options.bubbleHeightScale) || 1.3;
    const mix = (target, factor) => 1 + (target - 1) * factor;

    const run = (el, steps, liveValue, toFrame) => {
      const list = midFlight ? resumeFrom(liveValue, steps) : steps;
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

  function initTabBar(bar, optionsOrCallback) {
    if (!bar) {
      return { setIndex: () => 0, moveTo: () => [], refresh: () => {}, destroy: () => {} };
    }
    controllers.get(bar)?.destroy();
    const options = optionsFrom(optionsOrCallback);

    const select = (index) => {
      const before = currentIndex(bar);
      const animations = moveTabBarTo(bar, index, options);
      const after = currentIndex(bar);
      if (after !== before) options.onChange?.(after, itemsOf(bar, TAB)[after] || null);
      return animations;
    };
    const refresh = () => {
      setTabBarIndex(bar, currentIndex(bar));
    };

    setTabBarIndex(bar, startIndex(bar, TAB, options));
    const unbind = bindControl(bar, TAB, { select, refresh });

    return register(bar, {
      setIndex: (index) => setTabBarIndex(bar, index),
      moveTo: select,
      refresh,
      destroy: () => {
        unbind();
        stopAnimations(bar);
      },
    });
  }

  /* ============================================================================
     Segmented control (segments as wide as their label, lens at --lg-seg-x / --lg-seg-w)
     ============================================================================ */

  /** Bring a segment into view by scrolling the track itself; scrollIntoView() would move the page too. */
  function revealSegment(track, segment, behavior) {
    if (track.scrollWidth <= track.clientWidth) return;
    const margin = 4;
    const start = segment.offsetLeft - margin;
    const end = segment.offsetLeft + segment.offsetWidth + margin;
    let left = track.scrollLeft;
    if (start < left) left = start;
    else if (end > left + track.clientWidth) left = end - track.clientWidth;
    if (left !== track.scrollLeft) track.scrollTo({ left, behavior });
  }

  function placeSegment(track, index, behavior) {
    const segments = itemsOf(track, SEGMENT);
    if (segments.length === 0) return 0;
    const active = clampIndex(index, segments.length);
    const segment = segments[active];
    const lens = track.querySelector('.lg-seg-lens');
    // First placement, or the control was hidden: appear in place instead of growing in from the left.
    const appearing = lens && !(parseFloat(track.style.getPropertyValue('--lg-seg-w')) > 0);
    if (appearing) lens.style.transition = 'none';
    track.dataset.index = String(active);
    track.style.setProperty('--lg-seg-x', `${segment.offsetLeft}px`);
    track.style.setProperty('--lg-seg-w', `${segment.offsetWidth}px`);
    if (appearing) {
      void lens.offsetWidth; // apply the new place before transitions come back
      lens.style.transition = '';
    }
    markActive(segments, active);
    revealSegment(track, segment, behavior);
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
    const refresh = () => {
      placeSegment(track, currentIndex(track), 'auto');
    };

    placeSegment(track, startIndex(track, SEGMENT, options), 'auto');
    const unbind = bindControl(track, SEGMENT, { select, refresh });

    return register(track, { setIndex: select, refresh, destroy: unbind });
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
    setTheme,
    setVariant,
  };

  globalScope.LiquidGlass = LiquidGlass;
})(typeof window !== 'undefined' ? window : globalThis);
