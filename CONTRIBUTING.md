# Contributing

Bug reports, ideas and pull requests are welcome, in English or Spanish. For anything larger than a small fix, open an issue first so we can agree on it.

## Set up

You need a current Node.js and Chrome.

```bash
git clone https://github.com/ZERLB/liquid-glass-web.git
cd liquid-glass-web
npm install
```

To see the demo, serve the folder and open the address it prints:

```bash
python3 -m http.server 8080
```

## Make a change

- The library is in `src/`. Never edit `dist/` by hand: run `npm run build` and commit the result with your change. The checks fail if they do not match.
- The demo is `index.html`.
- What assistants read is `skills/liquid-glass-web/SKILL.md`. The build writes `llms.txt` from it. A new piece goes there and in the README.
- No runtime dependencies.
- Keep the keyboard, right-to-left pages and the system settings for motion, transparency and contrast working.

## Test it

```bash
npm run build
npm run test:types
npm test
```

`npm test` opens the installed Chrome without a window. If it cannot find one, it skips the browser tests and says so. To use another Chrome:

```bash
CHROME_PATH=/path/to/chrome npm test
```

In Firefox:

```bash
BROWSER=firefox FIREFOX_PATH=/path/to/firefox npm test
```

In WebKit, the engine of Safari, which comes with Playwright. It does not draw the blur on Linux, so look at the glass itself in Safari:

```bash
npm install --no-save playwright-core
npx playwright-core install webkit
BROWSER=webkit npm test
```

## Record the demo

The animation in the README and the picture that links show are recorded from `index.html`. After a change that they should show:

```bash
npm run record
```

It needs `img2webp`, which comes with the WebP tools: `brew install webp` on a Mac, or the `webp` package on Linux.

## Send it

A bug fix comes with a test in `tests/` that fails without it, and a line in `CHANGELOG.md`.
