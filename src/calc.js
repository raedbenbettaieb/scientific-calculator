// The calculator itself: key map, expression editor, modes, menus and screens.
// press(keyId) changes state, render(frame) draws it. No DOM access.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('./engine.js') : root.Engine;
  const L = node ? require('./lcd.js') : root.LCD;
  const { T, SLOTS, mkRow, tok, tpl, lit, R, C, M, V, ZERO, CalcError } = E;

  // key id: [plain, SHIFT, ALPHA]. "t:" marks a natural-notation template.
  const KEYS = {
    shift: [], alpha: [], up: ['up'], down: ['down'], left: ['left'], right: ['right'], mode: ['MODE', 'SETUP'], on: ['AC'],
    calc: ['CALC', 'SOLVE', '='], int: ['t:int', 't:ddx', ':'], inv: ['⁻¹', '!'], logab: ['t:logab', 't:sum'],
    frac: ['t:frac', 't:mixed'], sqrt: ['t:sqrt', 't:cbrt'], sq: ['²', '³'], pow: ['t:pow', 't:root'], log: ['log(', 't:pow10'], ln: ['ln(', 't:powe'],
    neg: ['neg', '∠', 'A'], dms: ['°', 'FACT', 'B'], hyp: ['HYP', 't:abs', 'C'], sin: ['sin(', 'asin(', 'D'], cos: ['cos(', 'acos(', 'E'], tan: ['tan(', 'atan(', 'F'],
    rcl: ['RCL', 'STO'], eng: ['ENG', 'ENG<', 'i'], lp: ['(', '%'], rp: [')', ',', 'X'], sd: ['SD', 'AB/C', 'Y'], mplus: ['M+', 'M-', 'M'],
    7: ['7', 'CONST'], 8: ['8', 'CONV'], 9: ['9', 'CLR'], del: ['DEL', 'INS'], ac: ['AC', 'OFF'],
    4: ['4', 'MATRIX'], 5: ['5', 'VECTOR'], 6: ['6'], mul: ['×', 'nPr'], div: ['÷', 'nCr'],
    1: ['1', 'STAT'], 2: ['2', 'CMPLX'], 3: ['3', 'BASE'], add: ['+', 'pol('], sub: ['-', 'rec('],
    0: ['0', 'rnd('], dot: ['.', 'Ran#', 'ranint('], exp: ['t:sci', 'π', 'e'], ans: ['Ans', 'DRG'], eq: ['EXE'],
  };
  const LINEAR = {
    't:frac': '┘', 't:mixed': '┘', 't:sqrt': 'sqrt(', 't:cbrt': 'cbrt(', 't:root': 'ˣ√(', 't:pow': '^(', 't:pow10': '10^(', 't:powe': 'e^(',
    't:logab': 'log(', 't:sum': 'sum(', 't:int': 'int(', 't:ddx': 'ddx(', 't:abs': 'abs(', 't:sci': 'ᴇ',
  };
  const BASE_KEYS = { sq: 10, pow: 16, log: 2, ln: 8 };
  const HEX_KEYS = { neg: 'A', dms: 'B', hyp: 'C', sin: 'D', cos: 'E', tan: 'F' };
  const NATURAL = new Set(['COMP', 'CMPLX', 'TABLE', 'EQN']);

  const isTok = (n, ...ids) => !!n && n.t === 'tok' && ids.includes(n.id);
  const kindOf = (n) => (!n ? null : n.t === 'tok' ? T[n.id].k : 'tpl');
  const cloneRow = (row, parent = null) => {
    const r = mkRow([], parent);
    r.items = row.items.map((n) => {
      if (n.t !== 'tpl') return { ...n, row: r };
      const m = { ...n, row: r };
      m.s = n.s.map((s) => cloneRow(s, m));
      return m;
    });
    return r;
  };

  // ------------------------------------------------------------ expression editor
  class Editor {
    constructor(linear, items = []) { this.linear = linear; this.row = mkRow(items); this.cur = { row: this.row, i: items.length }; this.wrap = false; }
    get empty() { return !this.row.items.length; }
    clear() { this.row = mkRow(); this.cur = { row: this.row, i: 0 }; this.wrap = false; }
    load(row) { this.row = cloneRow(row); this.end(); }
    end() { this.cur = { row: this.row, i: this.row.items.length }; }
    home() { this.cur = { row: this.row, i: 0 }; }
    put(n) { n.row = this.cur.row; this.cur.row.items.splice(this.cur.i++, 0, n); }

    insert(id) {
      if (!id.startsWith('t:')) { this.wrap = false; this.put(tok(id)); return; }
      if (this.linear) { this.put(tok(LINEAR[id])); return; }
      const k = id.slice(2), n = tpl(k), { row, i } = this.cur;
      const main = k === 'root' || k === 'logab' ? 1 : 0;
      const move = (from, to, slot) => { const part = row.items.splice(from, to - from); part.forEach((m) => { m.row = slot; }); slot.items = part; this.cur.i = from; };
      let target = n.s[0], taken = false;
      if (this.wrap && k !== 'pow' && k !== 'sci') { // INS: the next operand goes inside the template
        const to = this.operandEnd(row.items, i);
        if (to > i) { move(i, to, n.s[main]); taken = true; target = n.s[main]; }
      } else if (k === 'frac') { // the operand just typed becomes the numerator
        const from = this.operandStart(row.items, i);
        if (from < i) { move(from, i, n.s[0]); target = n.s[1]; }
      }
      this.wrap = false;
      this.put(n);
      this.cur = { row: target, i: taken ? 0 : target.items.length };
    }
    operandStart(it, i) {
      let j = i;
      while (j > 0 && (kindOf(it[j - 1]) === 'post' || (it[j - 1].t === 'tpl' && ['pow', 'sci'].includes(it[j - 1].k)))) j--;
      if (j === 0) return i;
      const k = kindOf(it[j - 1]);
      if (k === 'num') { while (j > 0 && kindOf(it[j - 1]) === 'num') j--; return j; }
      if (isTok(it[j - 1], ')')) {
        let depth = 0;
        while (j > 0) { j--; if (isTok(it[j], ')')) depth++; else if (isTok(it[j], '(') || kindOf(it[j]) === 'fn') { if (--depth === 0) return j; } }
        return i;
      }
      return ['var', 'const', 'stat', 'tpl'].includes(k) ? j - 1 : i;
    }
    operandEnd(it, i) {
      const k = kindOf(it[i]);
      if (k === 'num') { let j = i; while (kindOf(it[j]) === 'num') j++; return j; }
      if (k === 'fn' || isTok(it[i], '(')) {
        let depth = 0;
        for (let j = i; j < it.length; j++) { if (isTok(it[j], ')')) { if (--depth === 0) return j + 1; } else if (isTok(it[j], '(') || kindOf(it[j]) === 'fn') depth++; }
        return it.length;
      }
      return ['var', 'const', 'tpl'].includes(k) ? i + 1 : i;
    }

    left() {
      const { row, i } = this.cur;
      if (i > 0) { const n = row.items[i - 1]; if (n.t === 'tpl') { const s = n.s[n.s.length - 1]; this.cur = { row: s, i: s.items.length }; } else this.cur.i--; return true; }
      const p = row.parent;
      if (!p) return false;
      const j = p.s.indexOf(row);
      this.cur = j > 0 ? { row: p.s[j - 1], i: p.s[j - 1].items.length } : { row: p.row, i: p.row.items.indexOf(p) };
      return true;
    }
    right() {
      const { row, i } = this.cur;
      if (i < row.items.length) { const n = row.items[i]; if (n.t === 'tpl') this.cur = { row: n.s[0], i: 0 }; else this.cur.i++; return true; }
      const p = row.parent;
      if (!p) return false;
      const j = p.s.indexOf(row);
      this.cur = j < p.s.length - 1 ? { row: p.s[j + 1], i: 0 } : { row: p.row, i: p.row.items.indexOf(p) + 1 };
      return true;
    }
    vertical(dir) { // -1 up, 1 down
      const MAP = { // slot index reached from each slot when going [up, down]
        frac: [[null, 1], [0, null]], mixed: [[1, 2], [null, 2], [1, null]], int: [[2, 1], [2, null], [null, 1]],
        sum: [[2, 1], [2, null], [null, 1]], root: [[null, 1], [0, null]], logab: [[1, null], [null, 0]],
      };
      for (let row = this.cur.row; row.parent; row = row.parent.row) {
        const p = row.parent, m = MAP[p.k], to = m && m[p.s.indexOf(row)][dir < 0 ? 0 : 1];
        if (to !== null && to !== undefined) { this.cur = { row: p.s[to], i: p.s[to].items.length }; return true; }
      }
      return false;
    }
    del() {
      const { row, i } = this.cur;
      if (i > 0) {
        const n = row.items[i - 1];
        if (n.t === 'tpl' && n.s.some((s) => s.items.length)) { const s = n.s[n.s.length - 1]; this.cur = { row: s, i: s.items.length }; return; }
        row.items.splice(--this.cur.i, 1);
      } else if (row.parent) { // at the start of a slot: remove the template, keep what is inside
        const p = row.parent, host = p.row, k = host.items.indexOf(p);
        const kept = p.s.flatMap((s) => s.items), before = p.s.slice(0, p.s.indexOf(row)).reduce((s, r) => s + r.items.length, 0);
        kept.forEach((n) => { n.row = host; });
        host.items.splice(k, 1, ...kept);
        this.cur = { row: host, i: k + before };
      } else row.items.splice(0, 1);
    }
  }

  // ------------------------------------------------------------ calculator
  const DEFAULT_SETUP = () => ({ math: true, ang: 'D', disp: { kind: 'Norm', n: 1 }, mixed: false, polar: false, freq: false, two: false });
  const packReal = (v) => ({ n: v.n, x: v.x && v.x.map((t) => [String(t.p), String(t.q), String(t.r), t.k]) });
  const unpackReal = (o) => new R(o.n, o.x && o.x.map(([p, q, r, k]) => ({ p: BigInt(p), q: BigInt(q), r: BigInt(r), k })));
  const pack = (v) => (v instanceof C ? { re: packReal(v.re), im: packReal(v.im) } : packReal(v));
  const unpack = (o) => (o.re ? new C(unpackReal(o.re), unpackReal(o.im)) : unpackReal(o));

  class Calc {
    constructor(saved) {
      this.shift = false; this.alpha = false; this.pending = null; this.off = false;
      this.reset();
      if (saved) this.restore(saved);
      this.toCalc();
    }
    reset() {
      this.setup = DEFAULT_SETUP(); this.mode = 'COMP'; this.base = 10; this.vars = {}; this.ans = ZERO; this.mats = {}; this.hist = [];
      this.stat = { type: 1, data: [] };
    }
    save() {
      return JSON.stringify({ setup: this.setup, vars: Object.fromEntries(Object.entries(this.vars).map(([k, v]) => [k, pack(v)])), ans: pack(this.ans) });
    }
    restore(text) {
      try {
        const o = JSON.parse(text), vars = {};
        for (const [k, v] of Object.entries(o.vars)) vars[k] = unpack(v);
        const ans = unpack(o.ans);
        Object.assign(this.setup, o.setup); this.vars = vars; this.ans = ans;
        this.dropComplex();
      } catch { this.reset(); }
    }
    dropComplex() { const re = (v) => (v instanceof C ? v.re : v); this.ans = re(this.ans); for (const k of Object.keys(this.vars)) this.vars[k] = re(this.vars[k]); }

    get linear() { return !this.setup.math || !NATURAL.has(this.mode); }
    ctx() {
      return {
        mode: this.mode, ang: this.setup.ang, vars: this.vars, ans: this.ans, mats: this.mats, exact: true,
        stat: this.mode === 'STAT' ? this.stat : null, base: this.mode === 'BASE' ? this.base : 0,
        round: (v) => { const { m, e } = E.format(v.n, this.setup.disp); const d = E.decimal(m.replace('-', ''), e || 0); return m[0] === '-' ? E.rNeg(d) : d; },
      };
    }
    eval(row, start, end) { const c = this.ctx(); return E.evaluate(E.parse(row, c.base, start, end), c); }

    press(id) {
      if (this.off) { if (id === 'on') { this.off = false; this.toCalc(); } return; }
      const key = KEYS[id];
      if (!key) return;
      if (id === 'shift') { this.shift = !this.shift; this.alpha = false; return; }
      if (id === 'alpha') { this.alpha = !this.alpha; this.shift = false; return; }
      const level = this.shift ? 1 : this.alpha ? 2 : 0;
      this.shift = this.alpha = false;
      if (this.pending) {
        const how = this.pending, v = key[2];
        this.pending = null;
        if (v && T[v] && T[v].k === 'var') this.scr.on(how + v);
        return;
      }
      let a = key[level];
      if (this.mode === 'BASE' && level === 0) {
        if (BASE_KEYS[id]) { this.base = BASE_KEYS[id]; return; }
        if (HEX_KEYS[id] && (this.base === 16 || this.afterHexPrefix())) a = HEX_KEYS[id];
        else if (HEX_KEYS[id] && id !== 'neg') return;
      }
      if (a) this.act(a);
    }
    afterHexPrefix() { // typing the digits of an h-prefixed number
      const ed = this.scr.ed;
      if (!ed || this.scr.phase === 'res') return false;
      let i = ed.cur.i - 1;
      const it = ed.row.items;
      while (i >= 0 && /^[0-9A-F]$/.test(it[i].id)) i--;
      return i >= 0 && isTok(it[i], 'h');
    }
    act(a) {
      const m = this.mode;
      if (a === 'OFF') { this.off = true; return; }
      if (a === 'MODE') return void this.modeMenu();
      if (a === 'SETUP') return void this.setupMenu();
      if (a === 'CLR') return void this.clrMenu();
      if (a === 'RCL' || a === 'STO') { if (this.scr.stores) this.pending = a; return; }
      if (this.scr.modal) return void this.scr.on(a);
      if (a === 'HYP') return void this.insertMenu(['sinh(', 'cosh(', 'tanh(', 'asinh(', 'acosh(', 'atanh(']);
      if (a === 'DRG') return void this.insertMenu(['deg', 'rad', 'gra']);
      if (a === 'CONST' && m !== 'BASE') return void this.listMenu('k', E.CONSTANTS.map((c) => [c[0], c[2]]));
      if (a === 'CONV' && m !== 'BASE') return void this.listMenu('cv', E.CONVERSIONS.map((c, i) => [T['cv' + String(i + 1).padStart(2, '0')].d]));
      if (a === 'CMPLX') { if (m === 'CMPLX') this.insertMenu(['arg(', 'conjg(', '►r∠θ', '►a+bi']); return; }
      if (a === 'BASE') { if (m === 'BASE') this.insertMenu(['and', 'or', 'xor', 'xnor', 'not(', 'neg('], ['d', 'h', 'b', 'o']); return; }
      if (a === 'STAT') { if (m === 'STAT') this.statMenu(); return; }
      if (a === 'MATRIX') { if (m === 'MATRIX') this.arrayMenu('Mat'); return; }
      if (a === 'VECTOR') { if (m === 'VECTOR') this.arrayMenu('Vct'); return; }
      if (a === 'ENG' && m === 'CMPLX') a = 'i';
      this.scr.on(a);
    }

    // ---------------------------------------------------------- menus
    // pages: arrays of [label, action]; items are numbered from 1 on each page
    menu(pages, back = this.scr) {
      const self = this;
      let p = 0;
      this.scr = {
        modal: true,
        on(a) {
          if (a === 'AC') self.scr = back;
          else if (a === 'up' && p > 0) p--;
          else if (a === 'down' && p < pages.length - 1) p++;
          else if (/^[1-9]$/.test(a) && pages[p][a - 1]) { self.scr = back; pages[p][a - 1][1](); }
        },
        draw(f) {
          const items = pages[p], two = items.length > 4;
          items.forEach(([label], i) => f.text(`${i + 1}:${label}`, two && i % 2 ? 50 : 1, 8 * (two ? i >> 1 : i), false, true));
        },
        flags: () => ({ up: p > 0, down: p < pages.length - 1 }),
      };
    }
    insertMenu(...pages) { const back = this.scr; this.menu(pages.map((ids) => ids.map((id) => [T[id].d.replace(/\($/, ''), () => back.on(id)]))); }
    listMenu(prefix, list) { // two-digit chooser for constants and conversions
      const self = this, back = this.scr;
      let sel = 0, typed = '';
      const pick = (i) => { self.scr = back; back.on(prefix + String(i + 1).padStart(2, '0')); };
      this.scr = {
        modal: true,
        on(a) {
          if (a === 'AC') self.scr = back;
          else if (a === 'up' || a === 'down') { sel = (sel + (a === 'up' ? -1 : 1) + list.length) % list.length; typed = ''; }
          else if (a === 'left' || a === 'right') { sel = Math.max(0, Math.min(list.length - 1, sel + (a === 'left' ? -3 : 3))); typed = ''; }
          else if (a === 'DEL') typed = '';
          else if (a === 'EXE') pick(sel);
          else if (/^\d$/.test(a)) {
            typed += a;
            if (typed.length === 2) { const n = Number(typed); typed = ''; if (n >= 1 && n <= list.length) pick(n - 1); }
          }
        },
        draw(f) {
          const top = Math.max(0, Math.min(list.length - 3, sel - 1));
          for (let k = 0; k < 3; k++) {
            const i = top + k, [d, name] = list[i], y = 8 * k;
            const n = String(i + 1).padStart(2, '0');
            f.text(n, 1, y + 1, true); f.text(d, 12, y, false, true);
            if (name) f.text(name, 36, y + 1, true);
            if (i === sel) f.invert(0, y - (k ? 1 : 0), 9, k ? 8 : 7);
          }
          f.text(`Number 01-40? [${typed.padEnd(2, '_')}]`, 1, 26, true);
        },
        flags: () => ({ up: true, down: true }),
      };
    }
    askDigit(label, lo, hi, done) {
      const self = this, back = this.scr;
      this.scr = { modal: true, on(a) { if (a === 'AC') self.scr = back; else if (/^\d$/.test(a) && a >= lo && a <= hi) { self.scr = back; done(Number(a)); } }, draw(f) { f.text(`${label} ${lo}~${hi}?`.replace('~', '-'), 1, 0); } };
    }
    modeMenu() {
      const go = (m) => () => this.setMode(m);
      this.menu([[['COMP', go('COMP')], ['CMPLX', go('CMPLX')], ['STAT', go('STAT')], ['BASE-N', go('BASE')], ['EQN', go('EQN')], ['MATRIX', go('MATRIX')], ['TABLE', go('TABLE')], ['VECTOR', go('VECTOR')]]]);
    }
    setupMenu() {
      const s = this.setup, back = this.scr;
      const io = (math) => () => { s.math = math; this.toCalc(); };
      const ang = (u) => () => { s.ang = u; };
      const disp = (kind, lo, hi) => () => this.askDigit(kind, lo, hi, (n) => { s.disp = { kind, n }; });
      const pair = (a, b, key) => () => this.menu([[[a, () => { s[key] = false; }], [b, () => { s[key] = true; }]]], back);
      this.menu([
        [['MthIO', io(true)], ['LineIO', io(false)], ['Deg', ang('D')], ['Rad', ang('R')], ['Gra', ang('G')], ['Fix', disp('Fix', 0, 9)], ['Sci', disp('Sci', 0, 9)], ['Norm', disp('Norm', 1, 2)]],
        [['ab/c', () => { s.mixed = true; }], ['d/c', () => { s.mixed = false; }], ['CMPLX', pair('a+bi', 'r∠θ', 'polar')],
          ['STAT', () => this.menu([[['Frequency ON', () => { s.freq = true; this.statReset(); }], ['Frequency OFF', () => { s.freq = false; this.statReset(); }]]], back)],
          ['TABLE', pair('f(X)', 'f(X),g(X)', 'two')]],
      ]);
    }
    statReset() { if (this.mode === 'STAT') this.setMode('STAT'); }
    clrMenu() {
      const self = this, back = this.scr;
      const ask = (what, run) => () => {
        this.scr = { modal: true, on(a) { if (a === 'AC') self.scr = back; else if (a === 'EXE') { run(); self.mode = 'COMP'; self.hist = []; self.toCalc(); } }, draw(f) { f.text(`Clear ${what}?`, 1, 0); f.text('[=] :Yes', 1, 12); f.text('[AC]:Cancel', 1, 21); } };
      };
      const memory = () => { this.vars = {}; this.ans = ZERO; this.mats = {}; };
      this.menu([[['Setup', ask('Setup', () => { this.setup = DEFAULT_SETUP(); })], ['Memory', ask('Memory', memory)], ['All', ask('All', () => this.reset())]]]);
    }
    setMode(m) {
      if (this.mode === 'CMPLX' && m !== 'CMPLX') this.dropComplex();
      this.mode = m; this.hist = []; this.base = 10;
      this.toCalc();
      const home = this.scr;
      if (m === 'STAT') this.statTypes();
      else if (m === 'EQN') this.eqnMenu(home);
      else if (m === 'MATRIX') this.arrayPick('Mat', true);
      else if (m === 'VECTOR') this.arrayPick('Vct', true);
      else if (m === 'TABLE') this.table();
    }

    // ---------------------------------------------------------- shared drawing
    // Draws an editable row scrolled so that the cursor stays visible
    drawRow(f, row, cur, view, x0 = 0, h = L.H) {
      const box = L.rowBox(row, 0, cur, T), probe = new L.Frame();
      const room = L.W - x0, wide = box.w + 1, tall = L.height(box);
      box.draw(probe, 1, box.a);
      const c = probe.cursor;
      if (c) {
        if (c.x - view.x > room - 3) view.x = c.x - room + 3;
        if (c.x - view.x < 1) view.x = Math.max(0, c.x - 12);
        if (c.y + c.h - view.y > h) view.y = c.y + c.h - h;
        if (c.y < view.y) view.y = c.y;
      } else view.x = view.y = 0;
      view.x = Math.max(0, Math.min(view.x, wide - room + 3)); view.y = Math.max(0, Math.min(view.y, tall - h));
      const part = new L.Frame();
      box.draw(part, 1 - view.x, box.a - view.y);
      for (let y = 0; y < h; y++) for (let x = 0; x < room; x++) if (part.px[y * L.W + x]) f.set(x + x0, y);
      if (c) f.cursor = { x: c.x - view.x + x0, y: Math.max(0, c.y - view.y), h: c.h };
      if (!c && wide - view.x > room + 1) { f.clear(L.W - 5, 0, 5, 7); f.text('►', L.W - 6, 0); }
      return tall;
    }
    // Lines of display items, right-aligned to the bottom of the screen
    drawResult(f, lines) {
      let bottom = L.H;
      for (const items of lines.slice().reverse()) {
        const box = L.rowBox(mkRow(items), 0, null, T), h = L.height(box), x = Math.max(0, L.W - box.w + 1);
        f.clear(x - 2, bottom - h - 1, L.W, h + 1);
        box.draw(f, x, bottom - box.d);
        bottom -= h + 1;
      }
    }

    // ---------------------------------------------------------- results
    newView(v, row) {
      const s = this.setup, linear = this.linear;
      const wantsFraction = !linear || (row && row.items.some((n) => isTok(n, '┘')));
      return { kind: v.s ? 'dms' : wantsFraction ? 'x' : 'd', mixed: s.mixed, polar: s.polar, linear };
    }
    realItems(v, view) {
      const { disp } = this.setup;
      if (view.kind === 'dms' && Math.abs(v.n) < 1e7) return [lit(E.dms(v.n).replace('-', '⁻'))];
      if (view.kind === 'eng') return E.decimalItems(E.engineering(v.n, view.e3));
      if (view.kind === 'fact') return view.factors.flatMap(([p, k], i) => [lit((i ? '×' : '') + p), ...(k > 1 ? [tpl('pow', [lit(String(k))])] : [])]);
      if (view.kind === 'x' && !(E.isInt(v) && disp.kind !== 'Norm')) { const x = E.exactItems(v.x, view); if (x) return x; }
      return E.decimalItems(E.format(v.n, disp));
    }
    resultLines(res) {
      const { v, view, pair } = res;
      if (pair) return pair.map(([name, w]) => [lit(name + '='), ...this.realItems(w, view)]);
      if (this.mode === 'BASE') return [[lit(E.baseText(v.n, this.base).replace('-', '⁻'))]];
      if (!(v instanceof C)) return [this.realItems(v, view)];
      const width = (it) => L.rowBox(mkRow(it), 0, null, T).w;
      const c = { ...this.ctx() };
      const build = (kind) => {
        const w = { ...view, kind };
        if (view.polar) return [[...this.realItems(E.abs(v), w)], [lit('∠'), ...this.realItems(E.atan2(v.im, v.re, c), w)]];
        const im = v.im.n < 0 ? E.rNeg(v.im) : v.im, one = im.n === 1 && !(kind === 'd' && this.setup.disp.kind !== 'Norm');
        const tail = [lit(v.im.n < 0 ? '-' : '+'), ...(one ? [] : this.realItems(im, w)), lit('i')];
        if (v.re.n === 0) return [[], [lit(v.im.n < 0 ? '⁻' : ''), ...tail.slice(1)]];
        return [this.realItems(v.re, w), tail];
      };
      for (const kind of view.kind === 'x' ? ['x', 'd'] : ['d']) {
        const [a, b] = build(kind);
        if (width([...a, ...b]) <= L.W + 1) return [[...a, ...b]];
        if (kind === 'd') return [a, b];
      }
      return [];
    }
    changeView(res, a) {
      const v = res.v, w = res.view;
      if (!(v instanceof R)) { if (a === 'SD') w.kind = w.kind === 'x' ? 'd' : 'x'; return; }
      if (this.mode === 'BASE') return;
      const exact = E.exactItems(v.x, w), fraction = exact && !E.isInt(v);
      if (a === 'SD') w.kind = w.kind !== 'x' && (fraction || res.pair) ? 'x' : 'd';
      else if (a === 'AB/C') { if (w.kind === 'x' && fraction) w.mixed = !w.mixed; else if (fraction) { w.kind = 'x'; w.mixed = true; } }
      else if (a === '°') w.kind = w.kind === 'dms' ? 'd' : 'dms';
      else if (a === 'ENG' || a === 'ENG<') {
        if (w.kind === 'eng') w.e3 += a === 'ENG' ? -3 : 3; else { w.e3 = E.engExp(v.n) + (a === 'ENG' ? 0 : 3); w.kind = 'eng'; }
        w.e3 = Math.max(-99, Math.min(99, w.e3));
        if (E.engineering(v.n, w.e3).m.length > 14) w.e3 += a === 'ENG' ? 3 : -3;
      } else if (a === 'FACT' && E.isInt(v) && v.n > 0 && v.n < 1e10) {
        if (w.kind === 'fact') w.kind = 'x'; else { w.kind = 'fact'; w.factors = E.primeFactors(v.n); }
      }
    }

    // ---------------------------------------------------------- calculation screen
    toCalc() { this.scr = this.calcScreen(); return this.scr; }
    // opt: { label, run, exit } lets TABLE reuse the screen for f(X)=
    calcScreen(opt = {}) {
      const self = this, ed = new Editor(this.linear), view = { x: 0, y: 0 };
      const s = { ed, phase: 'edit', res: null, err: null, step: 0, stores: !opt.run, pos: -1 };
      const segments = () => { // statements separated by ':', each without its trailing command
        const it = ed.row.items, out = [];
        let start = 0;
        for (let i = 0; i <= it.length; i++) if (i === it.length || isTok(it[i], ':')) {
          const cmd = i > start && kindOf(it[i - 1]) === 'cmd' ? it[i - 1].id : null;
          out.push({ start, end: cmd ? i - 1 : i, cmd }); start = i + 1;
        }
        return out;
      };
      const run = (k) => {
        const segs = segments(), { start, end, cmd } = segs[k], it = ed.row.items;
        try {
          const assign = kindOf(it[start]) === 'var' && isTok(it[start + 1], '=') ? it[start].id : null;
          const v = self.eval(ed.row, assign ? start + 2 : start, end);
          if (v instanceof M || v instanceof V) {
            if (cmd || assign) E.fail('Syntax ERROR', { row: ed.row, i: end });
            self.mats[v instanceof M ? 'MatAns' : 'VctAns'] = v;
            self.arrayResult(v, s);
            return;
          }
          if (cmd === 'M+' || cmd === 'M-') self.vars.M = (cmd === 'M+' ? E.add : E.sub)(self.vars.M || ZERO, v);
          else if (cmd && cmd[0] === '→') self.vars[cmd[1]] = v;
          if (assign) self.vars[assign] = v;
          if (v.pair) { self.vars.X = v.pair[0][1]; self.vars.Y = v.pair[1][1]; }
          self.ans = v.pair ? v.pair[0][1] : v;
          const w = self.newView(v, ed.row);
          if (cmd === '►r∠θ') w.polar = true; else if (cmd === '►a+bi') w.polar = false;
          s.res = { v, view: w, pair: v.pair }; s.phase = 'res'; s.step = k; s.more = k < segs.length - 1;
          if (k === 0 && self.mode !== 'STAT') { self.hist.push({ row: cloneRow(ed.row), res: s.res }); if (self.hist.length > 50) self.hist.shift(); }
          s.pos = self.hist.length - 1;
        } catch (e) { s.fail(e); }
      };
      s.run = run;
      s.fail = (e) => {
        if (!(e instanceof CalcError)) throw e;
        s.err = e; s.phase = 'err'; self.scr = s;
      };
      const strip = () => { ed.row.items = ed.row.items.filter((n) => kindOf(n) !== 'cmd' || n.id[0] === '►'); };
      const edit = (atEnd) => { strip(); s.phase = 'edit'; if (atEnd) ed.end(); else ed.home(); };
      const recall = (i) => { const h = self.hist[i]; if (!h) return; ed.load(h.row); s.res = h.res; s.phase = 'res'; s.pos = i; s.step = 0; s.more = segments().length > 1; };
      const store = (cmd) => {
        if (s.phase === 'res') { ed.clear(); ed.insert('Ans'); }
        if (ed.empty) ed.insert('Ans');
        strip(); ed.end(); ed.insert(cmd); run(0);
      };

      s.on = (a) => {
        if (s.phase === 'err') {
          if (a === 'AC') { ed.clear(); s.phase = 'edit'; }
          else if (a === 'left' || a === 'right') {
            strip(); s.phase = 'edit'; ed.end();
            const at = s.err.at;
            if (at && at.row) { let r = at.row; while (r.parent) r = r.parent.row; if (r === ed.row) ed.cur = { row: at.row, i: Math.min(at.i, at.row.items.length) }; }
          }
          return;
        }
        if (a === 'AC') { if (ed.empty && opt.exit) return void opt.exit(); ed.clear(); s.phase = 'edit'; s.pos = -1; return; }
        const done = s.phase === 'res';
        if (a === 'EXE') {
          if (ed.empty) return;
          if (opt.run) return void opt.run(ed);
          return void run(done && s.more ? s.step + 1 : 0);
        }
        if (a === 'CALC' || a === 'SOLVE') { if (!opt.run && !ed.empty && self.mode !== 'BASE') { strip(); self[a === 'CALC' ? 'startCalc' : 'startSolve'](s); } return; }
        if (a.startsWith('RCL')) {
          if (done || ed.empty) { ed.clear(); ed.insert(a[3]); run(0); } else ed.insert(a[3]);
          return;
        }
        if (a.startsWith('STO')) return void store('→' + a[3]);
        if (a === 'M+' || a === 'M-') return void (opt.run || store(a));
        if (done) {
          if (['SD', 'AB/C', 'ENG', 'ENG<', '°', 'FACT'].includes(a)) return void self.changeView(s.res, a);
          if (a === 'left' || a === 'right') return edit(a === 'left');
          if (a === 'up' || a === 'down') return void recall(s.pos + (a === 'up' ? -1 : 1));
          if (a === 'DEL') { edit(true); ed.del(); return; }
          if (a === 'INS') return edit(true);
          const k = a.startsWith('t:') ? 'tpl' : T[a] && T[a].k;
          if (!k) return;
          ed.clear(); s.phase = 'edit';
          if (['op', 'post', 'infix', 'cmd', 'slash'].includes(k) || a === 't:pow' || a === 't:frac') ed.insert('Ans');
          ed.insert(a);
          return;
        }
        if (a === 'up' || a === 'down') { if (!ed.vertical(a === 'up' ? -1 : 1) && a === 'up' && ed.empty && !opt.run) recall(self.hist.length - 1); return; }
        if (a === 'left') { if (!ed.left()) ed.end(); return; }
        if (a === 'right') { if (!ed.right()) ed.home(); return; }
        if (a === 'DEL') return ed.del();
        if (a === 'INS') { ed.wrap = !ed.wrap; return; }
        if (a.startsWith('t:') || T[a]) ed.insert(a);
      };
      s.draw = (f) => {
        if (s.phase === 'err') return self.drawError(f, s.err, true);
        const x0 = opt.label ? f.text(opt.label, 1, 0) : 0;
        self.drawRow(f, ed.row, s.phase === 'edit' ? ed.cur : null, view, x0);
        if (s.phase === 'res') self.drawResult(f, self.resultLines(s.res));
      };
      s.flags = () => ({ up: s.phase === 'res' && s.pos > 0, down: s.phase === 'res' && s.pos < self.hist.length - 1, disp: s.phase === 'res' && s.more, ins: ed.wrap });
      return s;
    }
    drawError(f, e, canGo) { f.text(e.type, 1, 0); f.text('[AC]  :Cancel', 1, 12); if (canGo) f.text('[◄][►]:Goto', 1, 21); }
    showError(e, back) {
      if (!(e instanceof CalcError)) throw e;
      const self = this;
      this.scr = { modal: true, on(a) { if (a === 'AC' || a === 'left' || a === 'right') self.scr = back; }, draw(f) { self.drawError(f, e, false); } };
    }

    // Asks for a value: shows the current one, EXE alone keeps it
    ask(label, value, done, cancel) {
      const self = this, ed = new Editor(true), view = { x: 0, y: 0 };
      const s = {
        ed,
        on(a) {
          if (a === 'AC') { if (ed.empty) cancel(); else ed.clear(); }
          else if (a === 'EXE') {
            if (ed.empty) return void done(value);
            let v;
            try { v = self.eval(ed.row); if (!(v instanceof R || v instanceof C)) E.fail('Math ERROR'); } catch (e) { return void self.showError(e, s); }
            done(v);
          } else self.edit(ed, a);
        },
        draw(f) {
          f.text(label, 1, 0);
          self.drawRow({ set: (x, y) => f.set(x, y + 10), text: () => {}, clear: () => {}, set cursor(c) { f.cursor = { ...c, y: c.y + 10 }; } }, ed.row, ed.cur, view, 0, 12);
          if (ed.empty) self.drawResult(f, value instanceof C ? self.resultLines({ v: value, view: self.newView(value) }) : [E.decimalItems(E.format(value.n, self.setup.disp))]);
        },
      };
      this.scr = s;
    }
    edit(ed, a) { // editing keys shared by the one-line inputs
      if (a === 'left') ed.left(); else if (a === 'right') ed.right(); else if (a === 'DEL') ed.del();
      else if (a.startsWith('t:') || (T[a] && T[a].k !== 'cmd')) ed.insert(a);
    }

    // ---------------------------------------------------------- CALC and SOLVE
    variables(row) { // variables in order of appearance; X inside ∫, d/dx and Σ is bound
      const out = [];
      const walk = (r, bound) => r.items.forEach((n, i) => {
        if (kindOf(n) === 'var' && !(bound && n.id === 'X') && !out.includes(n.id) && !(r === row && i === 0 && isTok(r.items[1], '=') )) out.push(n.id);
        if (n.t === 'tpl') n.s.forEach((s, j) => walk(s, bound || (j === 0 && ['int', 'ddx', 'sum'].includes(n.k))));
      });
      walk(row, false);
      return out;
    }
    promptAll(names, back, done) {
      const next = (i) => {
        if (i === names.length) return done();
        this.ask(names[i] + '?', this.vars[names[i]] || ZERO, (v) => { this.vars[names[i]] = v; next(i + 1); }, () => { this.scr = back; back.phase = 'edit'; back.ed.end(); });
      };
      next(0);
    }
    startCalc(s) { this.promptAll(this.variables(s.ed.row), s, () => { this.scr = s; s.run(0); }); }
    startSolve(s) {
      const row = cloneRow(s.ed.row), it = row.items, n = it.length;
      let target = 'X';
      if (n > 2 && isTok(it[n - 2], ',') && kindOf(it[n - 1]) === 'var') { target = it[n - 1].id; it.length = n - 2; }
      const names = this.variables(row);
      if (kindOf(it[0]) === 'var' && isTok(it[1], '=') && !names.includes(it[0].id)) names.unshift(it[0].id);
      if (!names.includes(target)) { if (target === 'X' && names.length === 1) target = names[0]; else return s.fail(new CalcError('Variable ERROR')); }
      // The solver works on X, so another target swaps places with it
      const swap = (id) => (id === target ? 'X' : id === 'X' ? target : id);
      const walk = (r) => r.items.forEach((m) => { if (kindOf(m) === 'var') m.id = swap(m.id); if (m.t === 'tpl') m.s.forEach(walk); });
      walk(row);
      const others = names.filter((v) => v !== target);
      this.promptAll([...others, target], s, () => {
        try {
          const c = this.ctx();
          c.vars = Object.fromEntries(Object.entries(this.vars).map(([k, v]) => [swap(k), v]));
          const at = it.findIndex((m) => isTok(m, '='));
          const left = E.fnOf(E.parse(row, 0, 0, at < 0 ? it.length : at), c), right = at < 0 ? () => 0 : E.fnOf(E.parse(row, 0, at + 1), c);
          const start = this.vars[target];
          if (!(start instanceof R)) E.fail('Math ERROR');
          left(start.n === 0 ? 0.5 : start.n * 1.01); // report syntax problems before solving
          const { x, r } = E.solve((t) => left(t) - right(t), start.n);
          const v = Number.isInteger(x) ? E.int(x) : new R(x);
          this.vars[target] = v; this.ans = v;
          this.solved(s, target, v, r);
        } catch (e) {
          if (e instanceof CalcError && e.at) e.at = null;
          s.fail(e);
        }
      });
    }
    solved(s, name, v, r) {
      const self = this, view = { x: 0, y: 0 };
      this.scr = {
        on(a) { self.scr = s; s.phase = 'edit'; s.ed.end(); if (a === 'EXE') self.startSolve(s); else if (a === 'AC') s.ed.clear(); },
        draw(f) {
          self.drawRow(f, s.ed.row, null, view, 0, 14);
          const show = (w) => { const { m, e } = E.format(w, self.setup.disp); return [lit(m.replace('-', '⁻')), ...(e === null ? [] : [tok('ᴇ'), lit(String(e))])]; };
          for (const [label, w, y] of [[name + '=', v.n, 16], ['L-R=', r, 24]]) {
            f.text(label, 1, y);
            const box = L.rowBox(mkRow(show(w)), 0, null, T);
            box.draw(f, Math.max(12, L.W - box.w + 1), y + 7);
          }
        },
      };
    }

    // ---------------------------------------------------------- data grid
    // o: { cols, rows(), get(r,c), put(r,c,v), del(r), done(), exit(), other(a), down, title }
    grid(o) {
      const self = this, view = { x: 0, y: 0 };
      let r = 0, c = 0, ed = null, top = 0, left = 0;
      const shown = 3;
      const next = () => {
        if (o.down) { if (r < o.rows() - 1) r++; } else if (c < o.cols.length - 1) c++; else if (r < o.rows() - 1) { r++; c = 0; }
      };
      const s = {
        on(a) {
          if (ed) {
            if (a === 'AC') ed = null;
            else if (a === 'EXE') {
              if (ed.empty) { ed = null; return; }
              try { const v = self.eval(ed.row); if (!(v instanceof R)) E.fail('Math ERROR'); o.put(r, c, v); } catch (e) { self.showError(e, s); return; }
              ed = null; next();
            } else self.edit(ed, a);
            return;
          }
          if (a === 'AC') return void o.exit();
          if (a === 'EXE') return void (o.done ? o.done() : next());
          if (a === 'up') r = Math.max(0, r - 1);
          else if (a === 'down') r = Math.min(o.rows() - 1, r + 1);
          else if (a === 'left') c = Math.max(0, c - 1);
          else if (a === 'right') c = Math.min(o.cols.length - 1, c + 1);
          else if (a === 'DEL') { if (o.del) { o.del(r); r = Math.min(r, o.rows() - 1); } }
          else if (!o.put) { if (o.other) o.other(a); }
          else if (a.startsWith('t:') || (T[a] && ['num', 'neg', 'const', 'var', 'fn', 'punct', 'op'].includes(T[a].k))) { ed = new Editor(true); ed.insert(a === '-' ? 'neg' : a); }
        },
        draw(f) {
          if (r < top) top = r; if (r >= top + shown) top = r - shown + 1;
          if (c < left) left = c; if (c >= left + 3) left = c - 2;
          f.text(o.title || '', 1, 0, true);
          for (let k = 0; k < Math.min(3, o.cols.length); k++) f.text(o.cols[left + k], 20 + 28 * k, 0, true);
          f.vline(9, 6, 17);
          for (let j = 0; j < shown && top + j < o.rows(); j++) {
            const y = 6 + 6 * j;
            if (o.rows() > 1 || o.down) f.text(String(top + j + 1), top + j + 1 > 9 ? 0 : 3, y, true);
            for (let k = 0; k < Math.min(3, o.cols.length); k++) {
              const v = o.get(top + j, left + k), x = 11 + 28 * k;
              const str = v === null ? '' : v === undefined ? 'ERROR' : shortNumber(v.n, 27);
              f.text(str, x + 28 - L.textBox(str, true).w, y, true);
              if (top + j === r && left + k === c) f.invert(x, y - (j ? 1 : 0), 28, j ? 6 : 5);
            }
          }
          const low = { set: (x, y) => f.set(x, y + 24), text: () => {}, clear: () => {}, set cursor(q) { f.cursor = { ...q, y: q.y + 24 }; } };
          if (ed) { f.clear(0, 24, L.W, 7); self.drawRow(low, ed.row, ed.cur, view, 0, 7); }
          else {
            const v = o.get(r, c);
            if (v) {
              const { m, e } = E.format(v.n, self.setup.disp), str = m.replace('-', '⁻') + (e === null ? '' : '×⌄1⌄0' + String(e).replace('-', '⁻'));
              const b = L.textBox(str, false);
              f.clear(L.W - b.w - 1, 24, b.w + 1, 7);
              b.draw(f, L.W - b.w + 1, 31);
            }
          }
        },
        flags: () => ({ up: r > 0, down: r < o.rows() - 1 }),
        modal: false,
      };
      this.scr = s;
      return s;
    }

    // ---------------------------------------------------------- STAT
    statTypes() {
      const go = (type) => () => { this.stat = { type, data: [] }; this.statGrid(); };
      this.menu([['1-VAR', 'A+BX', '_+CX⌃2', 'ln X', 'e^X', 'A·B^X', 'A·X^B', '1/X'].map((d, i) => [d, go(i + 1)])], this.toCalc());
    }
    statGrid() {
      const st = this.stat, two = st.type > 1;
      const cols = [['x', 'X'], ...(two ? [['y', 'Y']] : []), ...(this.setup.freq ? [['f', 'FREQ']] : [])];
      this.grid({
        cols: cols.map((k) => k[1]), down: true, rows: () => Math.min(80, st.data.length + 1),
        get: (r, c) => (st.data[r] ? st.data[r][cols[c][0]] : null),
        put: (r, c, v) => { st.data[r] = st.data[r] || { x: ZERO, y: ZERO, f: E.ONE }; if (cols[c][0] === 'f' && v.n < 0) E.fail('Math ERROR'); st.data[r][cols[c][0]] = v; },
        del: (r) => st.data.splice(r, 1), exit: () => this.toCalc(),
      });
    }
    statMenu() {
      const back = this.scr.ed ? this.scr : this.toCalc(), t = this.stat.type;
      const sub = (ids) => () => this.menu([ids.map((id) => [T[id].d.replace(/\($/, ''), () => back.on(id)])], back);
      this.menu([[
        ['Type', () => this.statTypes()], ['Data', () => this.statGrid()],
        ['Sum', sub(t === 1 ? ['Σx²', 'Σx'] : ['Σx²', 'Σx', 'Σy²', 'Σy', 'Σxy', 'Σx³', 'Σx²y', 'Σx⁴'])],
        ['Var', sub(t === 1 ? ['n', 'x̄', 'σx', 'sx'] : ['n', 'x̄', 'σx', 'sx', 'ȳ', 'σy', 'sy'])],
        t === 1 ? ['Distr', sub(['P(', 'Q(', 'R(', '►t'])] : ['Reg', sub(t === 3 ? ['rA', 'rB', 'rC', 'x̂1', 'x̂2', 'ŷ'] : ['rA', 'rB', 'rr', 'x̂', 'ŷ'])],
        ['MinMax', sub(t === 1 ? ['minX', 'maxX', 'Q1', 'med', 'Q3'] : ['minX', 'maxX', 'minY', 'maxY'])],
      ]], back);
    }

    // ---------------------------------------------------------- EQN
    eqnMenu(back) {
      const go = (kind) => () => this.eqnGrid(kind);
      this.menu([[['aX+bY=c', go(1)], ['aX+bY+cZ=d', go(2)], ['aX⌃2+bX+c=0', go(3)], ['aX⌃3+bX⌃2+cX+d=0', go(4)]]], back);
    }
    eqnGrid(kind) {
      const rows = kind === 1 ? 2 : kind === 2 ? 3 : 1, cols = kind === 1 || kind === 3 ? 3 : 4;
      const m = Array.from({ length: rows }, () => Array(cols).fill(ZERO));
      const g = this.grid({
        cols: ['a', 'b', 'c', 'd'].slice(0, cols), rows: () => rows, get: (r, c) => m[r][c], put: (r, c, v) => { m[r][c] = v; },
        exit: () => { m.forEach((r) => r.fill(ZERO)); this.eqnMenu(this.scr); },
        done: () => {
          try { this.solutions(this.eqnSolve(kind, m), g); } catch (e) { this.showError(e, g); }
        },
      });
    }
    eqnSolve(kind, m) {
      if (kind <= 2) return E.linear(m).map((v, i) => ['XYZ'[i] + '=', v]);
      const roots = kind === 3 ? E.quadratic(...m[0]) : E.cubic(...m[0]);
      const out = roots.map((v, i) => [roots.length > 1 ? `X⌄${i + 1}=` : 'X=', v]);
      if (kind === 3) {
        const [a, b, c] = m[0], x = E.rDiv(E.rNeg(b), E.rMul(E.int(2), a)), y = E.rAdd(E.rMul(E.rAdd(E.rMul(a, x), b), x), c), what = a.n > 0 ? 'Min' : 'Max';
        out.push([`X-Value ${what}=`, x], [`Y-Value ${what}=`, y]);
      }
      return out;
    }
    solutions(list, back) {
      const self = this, res = list.map(([label, v]) => ({ label, v, view: { ...this.newView(v), polar: false } }));
      let i = 0;
      this.scr = {
        on(a) {
          if (a === 'AC' || (a === 'EXE' && i === res.length - 1)) self.scr = back;
          else if (a === 'EXE' || a === 'down') i = Math.min(res.length - 1, i + 1);
          else if (a === 'up') i = Math.max(0, i - 1);
          else if (['SD', 'AB/C', 'ENG', 'ENG<', '°'].includes(a)) self.changeView(res[i], a);
        },
        draw(f) { f.text(res[i].label, 1, 0); self.drawResult(f, self.resultLines(res[i])); },
        flags: () => ({ up: i > 0, down: i < res.length - 1 }),
        get res() { return res[i]; },
      };
    }

    // ---------------------------------------------------------- MATRIX and VECTOR
    arrayPick(kind, askSize) {
      const back = this.scr.ed ? this.scr : this.toCalc();
      this.menu([['A', 'B', 'C'].map((n) => [kind + n, () => (askSize || !this.mats[kind + n] ? this.arraySize(kind + n, back) : this.arrayGrid(kind + n))])], back);
    }
    arraySize(name, back) {
      const make = (r, c) => () => { const d = Array(r * c).fill(ZERO); this.mats[name] = name.startsWith('Vct') ? new V(d) : new M(r, c, d); this.arrayGrid(name); };
      if (name.startsWith('Vct')) return void this.menu([[['3', make(1, 3)], ['2', make(1, 2)]]], back);
      const sizes = [[3, 3], [3, 2], [3, 1], [2, 3], [2, 2], [2, 1], [1, 3], [1, 2], [1, 1]].map(([r, c]) => [`${r}×${c}`, make(r, c)]);
      this.menu([sizes.slice(0, 6), sizes.slice(6)], back);
    }
    arrayGrid(name) {
      const m = this.mats[name], rows = m.r || 1, cols = m.c || m.d.length;
      this.grid({
        title: name[3], cols: Array.from({ length: cols }, (_, i) => String(i + 1)), rows: () => rows, get: (r, c) => m.d[r * cols + c],
        put: (r, c, v) => { const d = m.d.slice(); d[r * cols + c] = v; m.d = d; }, exit: () => this.toCalc(),
      });
    }
    arrayResult(m, calc) {
      const cols = m.c || m.d.length, name = m instanceof V ? 'VctAns' : 'MatAns';
      this.grid({
        title: 'Ans', cols: Array.from({ length: cols }, (_, i) => String(i + 1)), rows: () => m.r || 1, get: (r, c) => m.d[r * cols + c],
        exit: () => { calc.ed.clear(); calc.phase = 'edit'; this.scr = calc; },
        other: (a) => {
          if (!a.startsWith('t:') && !T[a]) return;
          calc.ed.clear(); calc.phase = 'edit'; this.scr = calc;
          if (T[a] && ['op', 'post'].includes(T[a].k)) calc.ed.insert(name);
          calc.ed.insert(a);
        },
      });
    }
    arrayMenu(kind) {
      const back = this.scr.ed ? this.scr : this.toCalc();
      const put = (id) => () => back.on(id);
      const items = [['Dim', () => this.arrayPick(kind, true)], ['Data', () => this.arrayPick(kind, false)], ...['A', 'B', 'C', 'Ans'].map((n) => [kind + n, put(kind + n)])];
      items.push(...(kind === 'Mat' ? [['det', put('det(')], ['Trn', put('trn(')]] : [['Dot', put('•')]]));
      this.menu([items], back);
    }

    // ---------------------------------------------------------- TABLE
    table() {
      const range = [E.int(1), E.int(5), E.int(1)];
      const fail = (e, back) => this.showError(e, back);
      const compile = (ed) => E.parse(ed.row);
      const build = (fs, home) => {
        const [a, b, d] = range;
        const n = d.n === 0 ? NaN : Math.floor((b.n - a.n) / d.n + 1e-9) + 1;
        if (!(n >= 1)) return fail(new CalcError('Math ERROR'), home);
        if (n > (fs.length > 1 ? 20 : 30)) return fail(new CalcError('Insufficient MEM'), home);
        const rows = [];
        for (let i = 0; i < n; i++) {
          const x = E.rAdd(a, E.rMul(d, E.int(i))), c = this.ctx();
          c.vars = { ...this.vars, X: x };
          rows.push([x, ...fs.map((g) => { try { const v = E.evaluate(g, c); return v instanceof R ? v : undefined; } catch (e) { if (e instanceof CalcError) return undefined; throw e; } })]);
        }
        this.grid({ cols: ['X', 'F(X)', 'G(X)'].slice(0, fs.length + 1), down: true, rows: () => n, get: (r, c) => rows[r][c], exit: () => { this.scr = home; } });
      };
      const limits = (fs, home) => {
        const step = (i) => (i === 3 ? build(fs, home) : this.ask(['Start?', 'End?', 'Step?'][i], range[i], (v) => { if (!(v instanceof R)) return fail(new CalcError('Math ERROR'), home); range[i] = v; step(i + 1); }, () => { this.scr = home; }));
        step(0);
      };
      const f = this.calcScreen({
        label: 'f(X)=',
        run: (ed) => {
          let ast;
          try { ast = compile(ed); } catch (e) { return f.fail(e); }
          if (!this.setup.two) return limits([ast], f);
          const g = this.calcScreen({ label: 'g(X)=', exit: () => { this.scr = f; }, run: (ed2) => { let b; try { b = compile(ed2); } catch (e) { return g.fail(e); } return limits([ast, b], f); } });
          this.scr = g;
        },
      });
      this.scr = f;
    }

    // ---------------------------------------------------------- output
    render(f = new L.Frame()) { if (!this.off) this.scr.draw(f); return f; }
    status() {
      if (this.off) return {};
      const s = this.setup, fl = (this.scr.flags && this.scr.flags()) || {}, M_ = this.vars.M;
      return {
        S: this.shift, A: this.alpha, M: !!M_ && (M_ instanceof C || M_.n !== 0), STO: this.pending === 'STO', RCL: this.pending === 'RCL',
        STAT: this.mode === 'STAT', CMPLX: this.mode === 'CMPLX', MAT: this.mode === 'MATRIX', VCT: this.mode === 'VECTOR',
        D: s.ang === 'D', R: s.ang === 'R', G: s.ang === 'G', FIX: s.disp.kind === 'Fix', SCI: s.disp.kind === 'Sci', Math: !this.linear,
        down: !!fl.down, up: !!fl.up, Disp: !!fl.disp, base: this.mode === 'BASE' ? { 10: 'Dec', 16: 'Hex', 2: 'Bin', 8: 'Oct' }[this.base] : '',
      };
    }
    // Text of the current result, for the clipboard
    copy() {
      const r = this.scr.res;
      return r && (this.scr.phase === undefined || this.scr.phase === 'res') ? this.resultLines(r).map(E.text).join(r.pair ? ', ' : '') : '';
    }
  }

  // A number squeezed into `width` pixels of the 3x5 font
  function shortNumber(n, width) {
    const fits = (s) => L.textBox(s, true).w <= width + 1;
    for (let p = 10; p > 0; p--) {
      const { m, e } = E.format(Number(n.toPrecision(p)), { kind: 'Norm', n: 2 });
      const s = m + (e === null ? '' : 'e' + e);
      if (fits(s)) return s;
    }
    return n.toExponential(0).replace('+', '');
  }

  const api = { Calc, Editor, KEYS };
  if (node) module.exports = api; else root.Calculator = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
