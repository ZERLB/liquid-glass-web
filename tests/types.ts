// Compiled by `npm run test:types`, never run: the types of each entry point, as a page would use them.
import { initDrawer, initHide, initMenu, initSearch, initSegmented, initSheet, initStepper, initTabBar, refract, toast, type TabBarOptions } from '@zerlb/liquid-glass-web';
import '@zerlb/liquid-glass-web/css';
import '@zerlb/liquid-glass-web/global';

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
initDrawer(document.querySelector('dialog')).destroy();
toast('Saved', { edge: 'bottom', duration: 0, action: { label: 'Undo', onSelect: () => {} } }).dismiss();
toast(document.createTextNode('Saved'), { icon: document.createElementNS('http://www.w3.org/2000/svg', 'svg') }).element.classList.add('mine');
initStepper(bar).refresh();
initSearch(document.querySelector('form'), (text) => text.trim()).destroy();
window.LiquidGlass.setTheme('dark');

// @ts-expect-error: minimize takes an element, not a selector
initTabBar(bar, { minimize: 'main' });
// @ts-expect-error: a piece leaves through the top or the bottom
initHide(bar, { edge: 'left' });
// @ts-expect-error: there is no such height
initSheet(document.querySelector('dialog'), { detents: ['small'] });
// @ts-expect-error: a notice comes from the top or the bottom
toast('Saved', { edge: 'left' });
// @ts-expect-error: there is no such theme
LiquidGlass.setTheme('sepia');
