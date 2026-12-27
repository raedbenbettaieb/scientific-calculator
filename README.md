# Scientific Calculator

A scientific calculator for Windows, modelled on the layout and behaviour of the fx-991ES PLUS (2nd edition). It is not made by or affiliated with Casio.

## Download

1. Get `Scientific-Calculator-win-x64.zip` from the [latest release](https://github.com/raedbenbettaieb/scientific-calculator/releases/latest).
2. Unzip it and open `Scientific Calculator.exe`. Keep it in its folder, next to the other files.

It needs 64-bit Windows 10 or later. The app is not signed, so Windows may show a warning the first time: choose **More info**, then **Run anyway**.

## Run it from source

```
npm install
npm start
```

To make a standalone program:

```
npm run build
```

It is written to `dist/Scientific Calculator-win32-x64/Scientific Calculator.exe`.

## What it does

- Natural display: fractions, roots, powers, integrals, derivatives and sums are typed and shown as in a textbook.
- Exact answers with fractions, √ and π. `S⇔D` switches to decimal.
- All eight modes: COMP, CMPLX, STAT, BASE-N, EQN, MATRIX, TABLE and VECTOR.
- CALC, SOLVE, variables A–F, X, Y, M, 40 constants (CODATA 2018) and 40 unit conversions.
- Setup, variables and Ans are kept after you close it.

## Keys

Click the keys, or use the keyboard. Press `?` at the top of the calculator for the full list of shortcuts.

| Keyboard | Calculator |
| --- | --- |
| F1, F2 | SHIFT, ALPHA |
| F3, F4 | MODE, SETUP |
| Enter, Backspace, Esc | =, DEL, AC |
| s c t, Shift + s c t | sin cos tan, and their inverses |
| f r ^ i | fraction, root, power, integral |
| p e x y | π, e, X, Y |
| Ctrl + C | copy the result |
| Ctrl + plus / minus / 0 | resize the window |

Drag the top of the calculator to move it.

## Code

| File | Purpose |
| --- | --- |
| `src/engine.js` | Exact numbers, parser, evaluator, number formatting |
| `src/lcd.js` | 96×31 dot display: fonts and formula layout |
| `src/calc.js` | Keys, editor, modes and menus |
| `src/ui.js`, `src/style.css` | Calculator face, mouse and keyboard |
| `src/main.js` | Electron window |

`npm test` runs the tests.
