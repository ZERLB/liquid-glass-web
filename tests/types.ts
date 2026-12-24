// Compiled by `npm run test:types`, never run: the types of each entry point, as a page would use them.
import { initMenu, initSegmented, initTabBar, refract, type TabBarOptions } from 'liquid-glass-web';
import 'liquid-glass-web/css';
import 'liquid-glass-web/global';

const bar = document.getElementById('tabs');
const options: TabBarOptions = { minimize: true, drag: false, onChange: (index, item) => item?.focus({ preventScroll: index > 0 }) };

initTabBar(bar, { ...options, minimize: document.querySelector('main') ?? false }).moveTo(1)[0]?.finished;
initSegmented(bar, { drag: false }).setIndex(1).toFixed();
refract(bar, { depth: 10 }).destroy();
initMenu(bar, (index, item) => item.focus({ preventScroll: index > 0 })).destroy();
window.LiquidGlass.setTheme('dark');

// @ts-expect-error: minimize takes an element, not a selector
initTabBar(bar, { minimize: 'main' });
// @ts-expect-error: there is no such theme
LiquidGlass.setTheme('sepia');
