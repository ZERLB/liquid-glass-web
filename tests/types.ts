// Compiled by `npm run test:types`, never run: the types of each entry point, as a page would use them.
import { initHide, initMenu, initSearch, initSegmented, initSheet, initStepper, initTabBar, refract, type TabBarOptions } from 'liquid-glass-web';
import 'liquid-glass-web/css';
import 'liquid-glass-web/global';

const bar = document.getElementById('tabs');
const options: TabBarOptions = { minimize: true, drag: false, onChange: (index, item) => item?.focus({ preventScroll: index > 0 }) };

initTabBar(bar, { ...options, minimize: document.querySelector('main') ?? false }).moveTo(1)[0]?.finished;
initHide(bar, (hidden) => hidden.valueOf()).show();
initHide(document.querySelectorAll('header'), { edge: 'top', scroller: document.querySelector('main') }).destroy();
initSegmented(bar, { drag: false }).setIndex(1).toFixed();
refract(bar, { depth: 10 }).destroy();
initMenu(bar, (index, item) => item.focus({ preventScroll: index > 0 })).destroy();
initMenu(bar, { context: document.querySelectorAll('figure'), onSelect: (index, item, figure) => figure?.append(item, String(index)) });
initSheet(document.querySelector('dialog'), { detents: ['medium', 0.8, 'large'], onChange: (index) => index.toFixed() }).setDetent(1);
initStepper(bar).refresh();
initSearch(document.querySelector('form'), (text) => text.trim()).destroy();
window.LiquidGlass.setTheme('dark');

// @ts-expect-error: minimize takes an element, not a selector
initTabBar(bar, { minimize: 'main' });
// @ts-expect-error: a piece leaves through the top or the bottom
initHide(bar, { edge: 'left' });
// @ts-expect-error: there is no such height
initSheet(document.querySelector('dialog'), { detents: ['small'] });
// @ts-expect-error: there is no such theme
LiquidGlass.setTheme('sepia');
