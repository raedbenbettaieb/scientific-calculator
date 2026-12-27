// Draws the key pad and connects mouse, keyboard and display to the calculator.
(function () {
  'use strict';
  const { Calc } = window.Calculator, { Frame, W, H } = window.LCD;
  const $ = (id) => document.getElementById(id);
  const desktop = window.desktop;
  const calc = new Calc(localStorage.getItem('state'));

  // ---------------------------------------------------------------- key faces
  const svg = (w, body) => `<svg class="ink" viewBox="0 0 ${w} 16" width="${w}">${body}</svg>`;
  const box = (x, y, w = 5, h = 5) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx=".5"/>`;
  const ICON = {
    frac: svg(12, `${box(3, 1)}<path d="M1 8h10"/>${box(3, 10)}`),
    mixed: svg(18, `${box(1, 5.5)}${box(10, 1)}<path d="M8.5 8h8.5"/>${box(10, 10)}`),
    sqrt: svg(18, `<path d="M1 9l2 -1 3 6 3 -12h8"/>${box(10, 6)}`),
    cbrt: svg(18, `<text x="0" y="6" style="font-size:7px">3</text><path d="M2 10l2 -1 2.5 5 3 -12h8"/>${box(11, 6)}`),
    root: svg(18, `${box(0, 1, 4, 4)}<path d="M2 10l2 -1 2.5 5 3 -12h8"/>${box(11, 6)}`),
    pow: svg(17, `<text x="0" y="14" style="font-size:13px;font-style:italic">x</text>${box(10, 1)}`),
    pow10: svg(18, `<text x="0" y="14" style="font-size:11px">10</text>${box(13, 2, 4, 4)}`),
    powe: svg(13, `<text x="0" y="14" style="font-size:12px;font-style:italic">e</text>${box(8, 2, 4, 4)}`),
    int: svg(18, `<path d="M8 2.500c-1 -2 -3 -1.5 -3 1.500v8c0 3 -2 3.5 -3 1.5"/>${box(9, 0.7, 4, 4)}${box(7, 11, 4, 4)}${box(13, 5.5)}`),
    ddx: svg(20, `<text x="3" y="6.5" style="font-size:8px;font-style:italic">d</text><path d="M1 8h9"/><text x="1" y="15" style="font-size:8px;font-style:italic">dx</text>${box(13, 5.5)}`),
    logab: svg(27, `<text x="0" y="11" style="font-size:12px">log</text>${box(18, 10, 4, 4)}${box(22.4, 3, 4, 5)}`),
    sum: svg(16, `<path d="M8 4H2l3.5 4L2 12h6"/>${box(10.5, 5.5)}`),
  };
  const s = (t) => `<span class="s">${t}</span>`, a = (t) => `<span class="a">${t}</span>`, m = (t) => `<span class="m">${t}</span>`;
  const x = '<i>x</i>', inv = '<sup>-1</sup>';

  // [id, face, hints, spoken name, extra class]
  const SIX = [
    [['frac', ICON.frac, s(ICON.mixed), 'Fraction'], ['sqrt', ICON.sqrt, s(ICON.cbrt), 'Square root'], ['sq', `${x}<sup>2</sup>`, s(`${x}<sup>3</sup>`) + m('DEC'), 'Square'], ['pow', ICON.pow, s(ICON.root) + m('HEX'), 'Power'], ['log', 'log', s(ICON.pow10) + m('BIN'), 'Logarithm'], ['ln', 'ln', s(ICON.powe) + m('OCT'), 'Natural logarithm']],
    [['neg', '(−)', s('∠') + a('A'), 'Negative sign'], ['dms', '°\u2009′\u2009″', s('FACT') + a('B'), 'Degrees minutes seconds'], ['hyp', 'hyp', s('Abs') + a('C'), 'Hyperbolic'], ['sin', 'sin', s(`sin${inv}`) + a('D'), 'Sine'], ['cos', 'cos', s(`cos${inv}`) + a('E'), 'Cosine'], ['tan', 'tan', s(`tan${inv}`) + a('F'), 'Tangent']],
    [['rcl', 'RCL', s('STO'), 'Recall'], ['eng', 'ENG', s('←') + m('<i>i</i>'), 'Engineering notation'], ['lp', '(', s('%'), 'Open bracket'], ['rp', ')', s(',') + a('X'), 'Close bracket'], ['sd', 'S⇔D', s('a<sup>b</sup>⁄<sub>c</sub>') + a('Y'), 'Switch exact and decimal'], ['mplus', 'M+', s('M−') + a('M'), 'Add to memory']],
  ];
  const FIVE = [
    [['7', '7', s('CONST'), '7'], ['8', '8', s('CONV'), '8'], ['9', '9', s('CLR'), '9'], ['del', 'DEL', s('INS'), 'Delete', 'green'], ['ac', 'AC', s('OFF'), 'All clear', 'green']],
    [['4', '4', s('MATRIX'), '4'], ['5', '5', s('VECTOR'), '5'], ['6', '6', '', '6'], ['mul', '×', s('<i>n</i>P<i>r</i>'), 'Multiply'], ['div', '÷', s('<i>n</i>C<i>r</i>'), 'Divide']],
    [['1', '1', s('STAT'), '1'], ['2', '2', s('CMPLX'), '2'], ['3', '3', s('BASE'), '3'], ['add', '+', s('Pol'), 'Add'], ['sub', '−', s('Rec'), 'Subtract']],
    [['0', '0', s('Rnd'), '0'], ['dot', '•', s('Ran#') + a('RanInt'), 'Decimal point', 'word'], ['exp', `×10<sup>${x}</sup>`, s('π') + a('<i>e</i>'), 'Times ten to the power', 'word'], ['ans', 'Ans', s('DRG►'), 'Last answer', 'word'], ['eq', '=', '', 'Equals']],
  ];
  const cell = ([id, face, hint, name, cls = '']) => `<div class="cell"><div class="hint${(hint.match(/class="[sam]"/g) || []).length < 2 ? ' mid' : ''}">${hint}</div><button class="key ${cls}" data-key="${id}" aria-label="${name}"><span>${face}</span></button></div>`;
  const round = (id, label) => `<div class="cell"><div class="hint mid">${label}</div><button class="key round" data-key="${id}" aria-label="${id}"></button></div>`;
  const dpad = `<div class="dpad"><svg viewBox="-56 -42 112 84"><defs><linearGradient id="dp" gradientUnits="userSpaceOnUse" x1="0" y1="-42" x2="0" y2="42"><stop stop-color="#a9adb0"/><stop offset="1" stop-color="#595c5f"/></linearGradient></defs>
    <path data-key="up" d="M-38 -29A54 40 0 0 1 38 -29L13 -10A18 13 0 0 0 -13 -10Z"/><path data-key="down" d="M-38 29A54 40 0 0 0 38 29L13 10A18 13 0 0 1 -13 10Z"/>
    <path data-key="left" d="M-38 -29A54 40 0 0 0 -38 29L-13 10A18 13 0 0 1 -13 -10Z"/><path data-key="right" d="M38 -29A54 40 0 0 1 38 29L13 10A18 13 0 0 0 13 -10Z"/>
    <polygon points="0,-31 5,-24 -5,-24"/><polygon points="0,31 5,24 -5,24"/><polygon points="-44,0 -36,-5 -36,5"/><polygon points="44,0 36,-5 36,5"/></svg></div>`;
  $('pad').innerHTML = `<div class="row top">${round('shift', s('SHIFT'))}${round('alpha', a('ALPHA'))}${dpad}${round('mode', `<span>MODE</span>${s('SETUP')}`)}${round('on', '<span>ON</span>')}
    ${cell(['calc', 'CALC', s('SOLVE') + a('='), 'Calculate with values'])}${cell(['int', ICON.int, s(ICON.ddx) + a(':'), 'Integral'])}${cell(['inv', `${x}${inv}`, s(`${x}!`), 'Reciprocal'])}${cell(['logab', ICON.logab, s(ICON.sum), 'Logarithm with base'])}</div>`
    + SIX.map((r) => `<div class="row six">${r.map(cell).join('')}</div>`).join('') + FIVE.map((r) => `<div class="row five">${r.map(cell).join('')}</div>`).join('');

  // ---------------------------------------------------------------- display
  const FLAGS = [['S', 0, 'box'], ['A', 11, 'box'], ['M', 22], ['STO', 32], ['RCL', 50], ['STAT', 68], ['CMPLX', 91], ['MAT', 122], ['VCT', 142], ['D', 163, 'box'], ['R', 163, 'box'], ['G', 163, 'box'], ['FIX', 177], ['SCI', 177], ['Math', 196], ['down', 220, '', '▼'], ['up', 230, '', '▲'], ['Disp', 242], ['base', 262]];
  $('flags').innerHTML = FLAGS.map(([k, x0, cls = '', t]) => `<span data-flag="${k}" class="${cls}" style="left:${x0}px">${t || k}</span>`).join('');
  const flagEls = [...$('flags').children];
  const canvas = $('screen'), g = canvas.getContext('2d');
  let blink = true, frame = null;

  function paint() {
    const room = canvas.parentElement.clientWidth - 10, dpr = window.devicePixelRatio;
    // Whole device pixels per dot when that nearly fills the glass, otherwise draw large and scale down
    const fit = Math.min((room * dpr) / W, (98 * dpr) / H), whole = Math.floor(fit) / fit > 0.93;
    const dot = whole ? Math.floor(fit) : 10, css = (whole ? dot : fit) / dpr;
    if (canvas.width !== W * dot) { canvas.width = W * dot; canvas.height = H * dot; }
    canvas.style.width = `${W * css}px`; canvas.style.height = `${H * css}px`;
    g.clearRect(0, 0, canvas.width, canvas.height);
    const size = dot > 3 ? dot - Math.max(1, Math.round(dot * 0.1)) : dot;
    g.fillStyle = '#16201f';
    for (let y = 0; y < H; y++) for (let q = 0; q < W; q++) if (frame.px[y * W + q]) g.fillRect(q * dot, y * dot, size, size);
    const c = frame.cursor;
    if (c && blink) g.fillRect(c.x * dot, c.y * dot, Math.max(size, dot), c.h * dot);
  }
  function refresh() {
    frame = calc.render(new Frame());
    const st = calc.status();
    $('lcd').classList.toggle('off', calc.off);
    for (const el of flagEls) { const v = st[el.dataset.flag]; el.classList.toggle('on', !!v); if (el.dataset.flag === 'base') el.textContent = v || ''; }
    keyEl('shift').classList.toggle('armed-s', !!st.S); keyEl('alpha').classList.toggle('armed-a', !!st.A);
    canvas.setAttribute('aria-label', calc.copy() ? `Result ${calc.copy()}` : 'Calculator display');
    blink = true;
    paint();
    localStorage.setItem('state', calc.save());
  }
  const keyEl = (id) => document.querySelector(`[data-key="${id}"]`);
  setInterval(() => { blink = !blink; if (frame && frame.cursor) paint(); }, 530);
  window.addEventListener('resize', () => frame && paint());

  // ---------------------------------------------------------------- input
  const press = (id) => { calc.press(id); refresh(); };
  $('pad').addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-key]');
    if (el && e.button === 0) press(el.dataset.key);
  });
  $('pad').addEventListener('click', (e) => { // keyboard activation of a focused key
    const el = e.target.closest('[data-key]');
    if (el && e.detail === 0) press(el.dataset.key);
  });

  // "S:" and "A:" stand for SHIFT and ALPHA
  const KEYMAP = {
    '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '.': 'dot', ',': 'S:rp', '(': 'lp', ')': 'rp', '^': 'pow', '=': 'eq', Enter: 'eq', Backspace: 'del', Delete: 'del', Escape: 'ac',
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', '!': 'S:inv', '%': 'S:lp', '²': 'sq', '°': 'dms',
    s: 'sin', c: 'cos', t: 'tan', S: 'S:sin', C: 'S:cos', T: 'S:tan', l: 'log', n: 'ln', r: 'sqrt', f: 'frac', p: 'S:exp', e: 'A:exp', E: 'exp', x: 'A:rp', y: 'A:sd', i: 'int', a: 'ans', d: 'sd', h: 'hyp',
    F1: 'shift', F2: 'alpha', F3: 'mode', F4: 'S:mode',
  };
  const HEX = { a: 'neg', b: 'dms', c: 'hyp', d: 'sin', e: 'cos', f: 'tan' };
  const HELP = [['0-9 + - * / . ( )', 'Same keys'], ['Enter or =', 'Equals'], ['Backspace, Esc', 'DEL, AC'], ['Arrow keys', 'Move the cursor, scroll'], ['F1, F2', 'SHIFT, ALPHA'], ['F3, F4', 'MODE, SETUP'], ['s c t', 'sin, cos, tan'], ['Shift + s c t', 'Inverse sin, cos, tan'], ['l, n', 'log, ln'], ['f, r, ^', 'Fraction, root, power'], ['i', 'Integral'], ['p, e, x, y', 'π, e, variables X and Y'], ['Shift + e', '×10 to a power'], ['! % ,', 'Factorial, percent, comma'], ['a, d', 'Ans, S⇔D'], ['Ctrl + C', 'Copy the result'], ['Ctrl + plus / minus', 'Bigger or smaller window'], ['Ctrl + 0', 'Fit the window to the screen']];
  $('keys').innerHTML = HELP.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');

  const showHelp = (on) => { $('sheet').hidden = !on; };
  const zoom = async (step) => { if (desktop) localStorage.setItem('scale', await desktop.zoom(step)); };
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && !e.altKey) { // AltGr reports Ctrl+Alt
      const step = { '+': 1, '=': 1, '-': -1, 0: 0 }[e.key];
      if (step !== undefined) { e.preventDefault(); zoom(step); }
      else if (e.key.toLowerCase() === 'c') { const t = calc.copy(); if (t && desktop) desktop.copy(t); }
      return;
    }
    if (e.metaKey) return;
    if (!$('sheet').hidden) { if (e.key === 'Escape') showHelp(false); return; }
    let code = /^\d$/.test(e.key) ? e.key : KEYMAP[e.key];
    if (e.code === 'NumpadDecimal') code = 'dot';
    if (e.key === 'Dead' && e.code === 'BracketLeft') code = 'pow'; // ^ on French keyboards
    if (calc.mode === 'BASE' && HEX[e.key.toLowerCase()] && e.key.length === 1) code = HEX[e.key.toLowerCase()];
    if (!code) return;
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    e.preventDefault();
    const [mod, id] = code.includes(':') ? code.split(':') : ['', code];
    if (mod) { calc.shift = calc.alpha = false; calc.press(mod === 'S' ? 'shift' : 'alpha'); }
    press(id);
    const el = keyEl(id);
    if (el) { el.classList.add('down'); setTimeout(() => el.classList.remove('down'), 110); }
  });

  $('help').onclick = () => showHelp($('sheet').hidden);
  $('sheetClose').onclick = () => showHelp(false);
  if (desktop) {
    $('min').onclick = desktop.minimize;
    $('close').onclick = desktop.close;
    $('pin').onclick = async () => $('pin').setAttribute('aria-pressed', String(await desktop.pin()));
    desktop.ready(Number(localStorage.getItem('scale')) || 0).then(refresh);
  }
  refresh();
})();
