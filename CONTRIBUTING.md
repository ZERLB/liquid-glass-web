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

A bug fix comes with a test in `tests/browser.test.mjs` that fails without it, and a line in `CHANGELOG.md`.
