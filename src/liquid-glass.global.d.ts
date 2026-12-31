import type { LiquidGlass as Api } from './liquid-glass.mjs';

// What `import '@zerlb/liquid-glass-web/global'`, or the classic script, leaves on the page.
declare global {
  var LiquidGlass: typeof Api;
}
