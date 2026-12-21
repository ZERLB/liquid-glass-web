# Liquid Glass Web

Zero-dependency CSS and Web Animations library inspired by iOS 26 **Liquid Glass**: ultra-clear specular edge highlights, a travelling glass lens tab bar, frosted tinted controls, segmented pills, and top/bottom edge scroll fades.

## Features

- **Two Glass Variants:**
  - **Clear (`default`):** minimal backdrop blur (`0.7px`) paired with multi-layer inset specular rim highlights and 1-physical-pixel hairlines that scale across `1x`, `2x`, and `3x` displays.
  - **Tinted (`data-lg-variant="tinted"`):** higher-blur saturated frosted glass (`blur(22px) saturate(1.55)`) with adjustable `--lg-tint-opacity` for busy photo or video backdrops.
- **Travelling Lens Tab Bar:** smoothly morphs into a glass droplet on tab changes, cancels prior animations cleanly on rapid clicks, and stays centered with a `max-width` on desktop.
- **Segmented Glass Control:** sliding pill lens that adapts to variable-width tabs and horizontal overflow.
- **Top & Bottom Scroll Fades:** progressive masked backdrop blur (`.lg-fade-top` and `.lg-fade-bottom`) so scrolling content softens cleanly beneath floating controls.
- **Accessible & Resilient:** full `ArrowLeft` / `ArrowRight` / `Home` / `End` keyboard navigation, `prefers-reduced-motion`, `prefers-reduced-transparency`, `prefers-contrast: more`, and solid `@supports` fallbacks.
- **Zero Runtime Dependencies:** ships as standard CSS, typed ES module (`.mjs` + `.d.ts`), and classic global `<script>` bundle.

## Quick Start

### Option 1: Plain HTML

```html
<link rel="stylesheet" href="./dist/liquid-glass.css">

<nav id="tabs" class="lg-glass lg-tabbar" role="tablist" aria-label="Main navigation">
  <span class="lg-lens" aria-hidden="true">
    <span class="lg-lens-fill"></span>
    <span class="lg-lens-bubble"></span>
  </span>
  <button class="lg-tab" type="button" role="tab" aria-label="Explore">...</button>
  <button class="lg-tab" type="button" role="tab" aria-label="Feed">...</button>
  <button class="lg-tab" type="button" role="tab" aria-label="Library">...</button>
</nav>

<script type="module">
  import { initTabBar } from './dist/liquid-glass.mjs';
  const controller = initTabBar(document.getElementById('tabs'), {
    onChange(index) {
      console.log('Selected tab:', index);
    },
  });
</script>
```

Or use the classic global bundle:

```html
<script src="./dist/liquid-glass.global.js"></script>
<script>
  window.LiquidGlass.initTabBar(document.getElementById('tabs'));
</script>
```

### Option 2: Segmented Control

```html
<div id="mode" class="lg-segmented" role="tablist" aria-label="Glass mode">
  <span class="lg-seg-lens" aria-hidden="true"></span>
  <button class="lg-seg-tab" type="button" role="tab">Clear</button>
  <button class="lg-seg-tab" type="button" role="tab">Tinted</button>
</div>

<script type="module">
  import { initSegmented, setVariant } from './dist/liquid-glass.mjs';
  initSegmented(document.getElementById('mode'), (index) => {
    setVariant(index === 1 ? 'tinted' : 'clear');
  });
</script>
```

See [examples/react-example.tsx](./examples/react-example.tsx) for a TypeScript React wrapper.

## Customization Tokens

| CSS Variable | Default (Light) | Purpose |
| --- | --- | --- |
| `--lg-bg` | `#fafafa` | Page background color used by scroll fades |
| `--lg-ink` | `#111112` | Primary foreground text and icon color |
| `--lg-ink-muted` | `#52525b` | Secondary text and placeholder color |
| `--lg-tint-opacity` | `0.72` (`0.62` dark) | Surface opacity in `tinted` mode |
| `--lg-tabbar-max-width` | `420px` | Maximum width of floating tab bar on desktop |
| `--lg-tabbar-height` | `62px` | Floating tab bar height |

Toggle theme or variant programmatically or via `<html>` attributes:

```html
<html data-lg-theme="dark" data-lg-variant="tinted">
```

## Browser Testing Notes

- Verified in headless Chromium across mobile (`375x812`, `440x956`) and desktop (`1280x800`) viewports, and in real iOS 27.2 Mobile Safari (`440x956` iPhone simulator) across light/clear and dark/tinted modes with zero horizontal overflow (`scrollWidth === innerWidth`).
- True hardware refraction/chromatic dispersion at glass edges is not reproduced with standard CSS; this library focuses on specular rim highlights, contrast, and fluid lens motion.

## Development & Tests

```bash
npm run build
npm test
```

Open `index.html` over any static server (or GitHub Pages) to explore the interactive playground.

---

<details>
<summary><strong>🇲🇽 Resumen en español</strong></summary>

Librería CSS + JavaScript sin dependencias inspirada en **Liquid Glass (iOS 26)**:

- **Dos modos:** *Clear* (vidrio transparente con brillos especulares en los bordes de 1 píxel físico según pantalla) y *Tinted* (esmerilado de alta legibilidad ajustable con `--lg-tint-opacity`).
- **Componentes listos:** barra flotante inferior con lupa que se convierte en gota al viajar, control segmentado deslizante, botones redondos/píldora, caja de entrada, tarjetas y difuminados progresivos superior e inferior.
- **Accesible y responsiva:** soporta teclado (`ArrowLeft`, `ArrowRight`, `Home`, `End`), `prefers-reduced-motion`, `prefers-contrast: more`, `prefers-reduced-transparency` y ancho centrado en computadora.

</details>

## License

[MIT](./LICENSE) © 2026 Luis Antonio Rosas Gómez
