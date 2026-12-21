/* Generated from src/liquid-glass.mjs — do not edit directly */
(function (globalScope) {
  'use strict';
  /**
   * Liquid Glass Web — Interactive tab-bar lens & segmented control engine.
   * Zero dependencies · Web Animations API · Defensive guards · Lifecycle cleanup
   */

  const DEFAULT_DURATION = 400;
  const activeAnimations = new WeakMap();

  function prefersReducedMotion() {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function getTabMetrics(bar) {
    const tabs = bar.querySelectorAll('.lg-tab');
    const count = tabs.length;
    if (count === 0) return { tabs, count: 0, slotWidth: 0 };
    const style = typeof getComputedStyle === 'function' ? getComputedStyle(bar) : null;
    const paddingLeft = style ? parseFloat(style.paddingLeft) || 0 : 0;
    const paddingRight = style ? parseFloat(style.paddingRight) || 0 : paddingLeft;
    const innerWidth = Math.max(0, bar.clientWidth - paddingLeft - paddingRight);
    return { tabs, count, slotWidth: innerWidth / count };
  }

  function cancelActiveAnimations(target) {
    const list = activeAnimations.get(target);
    if (!list) return;
    for (const anim of list) {
      try {
        anim.cancel();
      } catch {
        /* ignore already-finished animations */
      }
    }
    activeAnimations.delete(target);
  }

  function readCurrentTranslateX(el, fallback) {
    if (!el || typeof getComputedStyle !== 'function') return fallback;
    try {
      const transform = getComputedStyle(el).transform;
      if (!transform || transform === 'none') return fallback;
      if (typeof DOMMatrix === 'function') {
        return new DOMMatrix(transform).m41;
      }
      const match = transform.match(/matrix\(([^)]+)\)/);
      if (match) {
        const parts = match[1].split(',');
        const x = parseFloat(parts[4]);
        if (!Number.isNaN(x)) return x;
      }
    } catch {
      /* ignore */
    }
    return fallback;
  }

  function safeAnimate(el, keyframes, options) {
    if (!el || typeof el.animate !== 'function') return null;
    try {
      return el.animate(keyframes, options);
    } catch {
      return null;
    }
  }

  function setTabBarIndex(bar, index) {
    if (!bar) return 0;
    const { tabs, count, slotWidth } = getTabMetrics(bar);
    if (count === 0) return 0;
    const clamped = Math.max(0, Math.min(count - 1, Number(index) || 0));
    bar.style.setProperty('--lg-n', String(count));
    bar.style.setProperty('--lg-x', `${(clamped * slotWidth).toFixed(2)}px`);
    bar.dataset.index = String(clamped);

    for (let i = 0; i < count; i++) {
      const active = i === clamped;
      if (active) {
        tabs[i].setAttribute('aria-current', 'page');
        tabs[i].setAttribute('aria-selected', 'true');
        tabs[i].setAttribute('tabindex', '0');
      } else {
        tabs[i].removeAttribute('aria-current');
        tabs[i].setAttribute('aria-selected', 'false');
        tabs[i].setAttribute('tabindex', '-1');
      }
    }
    return clamped;
  }

  function moveTabBarTo(bar, targetIndex, options = {}) {
    if (!bar) return [];
    const { tabs, count, slotWidth } = getTabMetrics(bar);
    if (count === 0) return [];

    const fromIndex = Number(bar.dataset.index || 0);
    const clamped = Math.max(0, Math.min(count - 1, Number(targetIndex) || 0));
    if (clamped === fromIndex && !options.force) return [];

    const lens = bar.querySelector('.lg-lens');
    const fill = bar.querySelector('.lg-lens-fill');
    const bubble = bar.querySelector('.lg-lens-bubble');
    const duration = Number(options.duration) > 0 ? Number(options.duration) : DEFAULT_DURATION;

    const fallbackX0 = fromIndex * slotWidth;
    const x0 = readCurrentTranslateX(lens, fallbackX0);
    const x1 = clamped * slotWidth;

    cancelActiveAnimations(bar);
    setTabBarIndex(bar, clamped);

    if (!lens || typeof lens.animate !== 'function') {
      return [];
    }

    const dist = x1 - x0;
    const sign = dist >= 0 ? 1 : -1;
    const stretch = sign * Math.min(Math.abs(dist) * 0.1, 5);
    const t = (x, sx, sy) => `translateX(${x.toFixed(2)}px) scale(${sx},${sy})`;

    const animations = [];
    const push = (anim) => {
      if (anim) animations.push(anim);
    };

    if (prefersReducedMotion()) {
      push(
        safeAnimate(
          lens,
          [{ transform: t(x0, 1, 1) }, { transform: t(x1, 1, 1) }],
          { duration: Math.round(duration * 0.5), easing: 'cubic-bezier(.4,0,.2,1)' }
        )
      );
      activeAnimations.set(bar, animations);
      return animations;
    }

    const scaleX = Number(bar.dataset.growWidth || options.bubbleWidthScale) || 1.18;
    const scaleY = Number(bar.dataset.growHeight || options.bubbleHeightScale) || 1.3;
    const mix = (target, factor) => +(1 + (target - 1) * factor).toFixed(3);

    push(
      safeAnimate(
        lens,
        [
          { offset: 0, transform: t(x0, 1, 1) },
          { offset: 0.12, transform: t(x0 + stretch, 1.12, 1) },
          { offset: 0.17, transform: t(x0 + 0.25 * dist, mix(scaleX, 1), mix(scaleY, 0.4)) },
          { offset: 0.25, transform: t(x0 + 0.7 * dist, mix(scaleX, 1.1), mix(scaleY, 0.8)) },
          { offset: 0.33, transform: t(x1 + sign * 2, mix(scaleX, 1.05), scaleY) },
          { offset: 0.45, transform: t(x1, scaleX, mix(scaleY, 1.08)) },
          { offset: 0.7, transform: t(x1, mix(scaleX, 0.7), scaleY) },
          { offset: 0.8, transform: t(x1, mix(scaleX, 0.25), mix(scaleY, 0.3)) },
          { offset: 0.88, transform: t(x1, 0.98, 0.98) },
          { offset: 0.95, transform: t(x1, 1, 1) },
          { offset: 1, transform: t(x1, 1, 1) },
        ],
        { duration, easing: 'linear' }
      )
    );

    if (fill) {
      push(
        safeAnimate(
          fill,
          [
            { offset: 0, opacity: 1 },
            { offset: 0.12, opacity: 1 },
            { offset: 0.17, opacity: 0.5 },
            { offset: 0.25, opacity: 0 },
            { offset: 0.7, opacity: 0 },
            { offset: 0.8, opacity: 0.4 },
            { offset: 0.88, opacity: 0.85 },
            { offset: 0.95, opacity: 1 },
            { offset: 1, opacity: 1 },
          ],
          { duration, easing: 'linear' }
        )
      );
    }

    if (bubble) {
      push(
        safeAnimate(
          bubble,
          [
            { offset: 0, opacity: 0 },
            { offset: 0.12, opacity: 0 },
            { offset: 0.17, opacity: 0.7 },
            { offset: 0.25, opacity: 1 },
            { offset: 0.7, opacity: 1 },
            { offset: 0.8, opacity: 0.6 },
            { offset: 0.88, opacity: 0.15 },
            { offset: 0.95, opacity: 0 },
            { offset: 1, opacity: 0 },
          ],
          { duration, easing: 'linear' }
        )
      );
    }

    push(
      safeAnimate(
        bar,
        [
          { offset: 0, transform: 'scale(1)' },
          { offset: 0.125, transform: 'scale(1.012)' },
          { offset: 0.25, transform: 'scale(1.028)' },
          { offset: 0.375, transform: 'scale(1.037)' },
          { offset: 0.42, transform: 'scale(1.038)' },
          { offset: 0.58, transform: 'scale(1.038)' },
          { offset: 0.67, transform: 'scale(1.032)' },
          { offset: 0.79, transform: 'scale(1.018)' },
          { offset: 0.88, transform: 'scale(1.007)' },
          { offset: 0.96, transform: 'scale(1)' },
          { offset: 1, transform: 'scale(1)' },
        ],
        { duration, easing: 'linear' }
      )
    );

    const toIcon = tabs[clamped] ? tabs[clamped].querySelector('svg') : null;
    const fromIcon = tabs[fromIndex] ? tabs[fromIndex].querySelector('svg') : null;

    if (toIcon) {
      push(
        safeAnimate(
          toIcon,
          [
            { offset: 0, transform: 'scale(1)' },
            { offset: 0.26, transform: 'scale(1.12)' },
            { offset: 0.35, transform: 'scale(1.3)' },
            { offset: 0.7, transform: 'scale(1.3)' },
            { offset: 0.88, transform: 'scale(1)' },
            { offset: 1, transform: 'scale(1)' },
          ],
          { duration, easing: 'linear' }
        )
      );
    }

    if (fromIcon && fromIndex !== clamped) {
      push(
        safeAnimate(
          fromIcon,
          [
            { offset: 0, transform: 'scale(1)' },
            { offset: 0.18, transform: 'scale(1.15)' },
            { offset: 0.3, transform: 'scale(1)' },
            { offset: 1, transform: 'scale(1)' },
          ],
          { duration, easing: 'linear' }
        )
      );
    }

    activeAnimations.set(bar, animations);
    return animations;
  }

  function handleTablistKeydown(event, getCount, getCurrent, selectIndex, getTabs) {
    const count = getCount();
    if (count === 0) return;
    const current = getCurrent();
    let next = null;

    if (event.key === 'ArrowRight') next = (current + 1) % count;
    else if (event.key === 'ArrowLeft') next = (current - 1 + count) % count;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = count - 1;
    else return;

    event.preventDefault();
    selectIndex(next);
    const tabs = getTabs();
    if (tabs[next] && typeof tabs[next].focus === 'function') {
      tabs[next].focus();
    }
  }

  function initTabBar(bar, optionsOrCallback) {
    if (!bar) {
      return { setIndex: () => 0, moveTo: () => [], refresh: () => {}, destroy: () => {} };
    }
    const options =
      typeof optionsOrCallback === 'function' ? { onChange: optionsOrCallback } : optionsOrCallback || {};
    const tabs = Array.from(bar.querySelectorAll('.lg-tab'));
    const initial = options.initialIndex ?? Number(bar.dataset.index || 0);
    setTabBarIndex(bar, initial);

    const select = (index) => {
      const prev = Number(bar.dataset.index || 0);
      const anims = moveTabBarTo(bar, index, options);
      const next = Number(bar.dataset.index || 0);
      if (options.onChange && next !== prev) {
        options.onChange(next, tabs[next] || null);
      }
      return anims;
    };

    const listeners = [];
    tabs.forEach((tab, idx) => {
      const onClick = () => select(idx);
      tab.addEventListener('click', onClick);
      listeners.push(() => tab.removeEventListener('click', onClick));
    });

    const onKeydown = (e) =>
      handleTablistKeydown(
        e,
        () => bar.querySelectorAll('.lg-tab').length,
        () => Number(bar.dataset.index || 0),
        select,
        () => bar.querySelectorAll('.lg-tab')
      );
    bar.addEventListener('keydown', onKeydown);
    listeners.push(() => bar.removeEventListener('keydown', onKeydown));

    const refresh = () => setTabBarIndex(bar, Number(bar.dataset.index || 0));
    let resizeObserver = null;
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(refresh);
      resizeObserver.observe(bar);
    } else if (typeof window !== 'undefined') {
      window.addEventListener('resize', refresh);
      listeners.push(() => window.removeEventListener('resize', refresh));
    }

    return {
      setIndex: (i) => setTabBarIndex(bar, i),
      moveTo: (i) => select(i),
      refresh,
      destroy: () => {
        cancelActiveAnimations(bar);
        if (resizeObserver) resizeObserver.disconnect();
        listeners.forEach((off) => off());
      },
    };
  }

  /* ============================================================================
     Segmented Control (variable-width pill tabs with sliding glass lens)
     ============================================================================ */
  function setSegmentedIndex(track, index) {
    if (!track) return 0;
    const tabs = track.querySelectorAll('.lg-seg-tab');
    const count = tabs.length;
    if (count === 0) return 0;
    const clamped = Math.max(0, Math.min(count - 1, Number(index) || 0));

    for (let i = 0; i < count; i++) {
      const active = i === clamped;
      tabs[i].setAttribute('aria-selected', active ? 'true' : 'false');
      tabs[i].setAttribute('tabindex', active ? '0' : '-1');
    }

    const target = tabs[clamped];
    track.dataset.index = String(clamped);
    track.style.setProperty('--lg-seg-x', `${target.offsetLeft}px`);
    track.style.setProperty('--lg-seg-w', `${target.offsetWidth}px`);

    if (track.scrollWidth > track.clientWidth && typeof target.scrollIntoView === 'function') {
      try {
        target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', inline: 'nearest', block: 'nearest' });
      } catch {
        /* ignore jsdom / older engines */
      }
    }
    return clamped;
  }

  function initSegmented(track, optionsOrCallback) {
    if (!track) {
      return { setIndex: () => 0, refresh: () => {}, destroy: () => {} };
    }
    const options =
      typeof optionsOrCallback === 'function' ? { onChange: optionsOrCallback } : optionsOrCallback || {};
    const tabs = Array.from(track.querySelectorAll('.lg-seg-tab'));
    const initial = options.initialIndex ?? Number(track.dataset.index || 0);
    setSegmentedIndex(track, initial);

    const select = (index) => {
      const prev = Number(track.dataset.index || 0);
      const next = setSegmentedIndex(track, index);
      if (options.onChange && next !== prev) {
        options.onChange(next, tabs[next] || null);
      }
    };

    const listeners = [];
    tabs.forEach((tab, idx) => {
      const onClick = () => select(idx);
      tab.addEventListener('click', onClick);
      listeners.push(() => tab.removeEventListener('click', onClick));
    });

    const onKeydown = (e) =>
      handleTablistKeydown(
        e,
        () => track.querySelectorAll('.lg-seg-tab').length,
        () => Number(track.dataset.index || 0),
        select,
        () => track.querySelectorAll('.lg-seg-tab')
      );
    track.addEventListener('keydown', onKeydown);
    listeners.push(() => track.removeEventListener('keydown', onKeydown));

    const refresh = () => setSegmentedIndex(track, Number(track.dataset.index || 0));
    let resizeObserver = null;
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(refresh);
      resizeObserver.observe(track);
    } else if (typeof window !== 'undefined') {
      window.addEventListener('resize', refresh);
      listeners.push(() => window.removeEventListener('resize', refresh));
    }

    return {
      setIndex: (i) => select(i),
      refresh,
      destroy: () => {
        if (resizeObserver) resizeObserver.disconnect();
        listeners.forEach((off) => off());
      },
    };
  }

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
