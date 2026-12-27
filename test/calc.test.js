const test = require('node:test');
const assert = require('node:assert/strict');
const { Calc, KEYS } = require('../src/calc.js');
const E = require('../src/engine.js');
const L = require('../src/lcd.js');

// "S:" and "A:" prefix a key with SHIFT or ALPHA
function type(c, keys) {
  for (const k of keys.trim().split(/\s+/)) {
    const [p, id] = k.includes(':') ? k.split(':') : ['', k];
    if (p === 'S') c.press('shift');
    if (p === 'A') c.press('alpha');
    assert.ok(KEYS[id], `unknown key ${id}`);
    c.press(id);
    c.render();
  }
  return c;
}
const calc = (keys, c = new Calc()) => type(c, keys);
const shown = (c) => (c.scr.phase === 'err' ? c.scr.err.type : c.copy());
const RAD = 'S:mode 4 ';
const table = (name, rows, before = '') => test(name, () => {
  for (const [keys, want] of rows) assert.equal(shown(calc(before + keys)), want, keys);
});

table('arithmetic and priority', [
  ['1 add 2 mul 3 eq', '7'], ['neg 2 sq eq', '-4'], ['1 div 2 S:exp eq', '0.1591549431'], ['2 mul neg 3 eq', '-6'], ['sub 5 add 2 eq', '-3'],
  ['dot 1 add dot 2 eq', '3/10'], ['dot 1 add dot 2 eq sd', '0.3'], ['1 div 0 eq', 'Math ERROR'], ['2 mul eq', 'Syntax ERROR'],
  ['1 0 S:div 3 eq', '120'], ['1 0 S:mul 3 eq', '720'], ['5 S:inv eq', '120'], ['5 0 S:lp eq', '1/2'], ['6 9 S:inv eq', '1.711224524×10^98'], ['7 0 S:inv eq', 'Math ERROR'],
  ['2 lp 3 add 4 eq', '14'], ['1 0 pow 1 0 eq', '1×10^10'], ['9 9 9 9 9 9 9 9 9 9 eq', '9999999999'], ['5 exp neg 3 eq sd', '5×10^-3'],
]);
table('exact results', [
  ['sqrt 8 right add sqrt 2 eq', '3√2'], ['1 frac 3 right add 1 frac 6 eq', '1/2'], ['7 frac 3 eq S:sd', '2 1/3'], ['7 frac 3 eq sd', '2.333333333'],
  ['sin 6 0 eq', '√3/2'], ['sin 1 5 eq', '(√6-√2)/4'], ['tan 7 5 eq', '2+√3'], ['tan 9 0 eq', 'Math ERROR'], ['S:tan 1 eq', '45'], ['S:sin 2 eq', 'Math ERROR'],
  ['2 inv eq', '1/2'], ['S:sqrt 2 7 eq', '3'], ['S:pow 3 right 8 eq', '2'], ['lp neg 8 rp pow 1 frac 3 eq', '-2'], ['S:frac 1 right 1 right 2 eq', '3/2'],
]);
table('radians', [['S:exp eq', 'π'], ['S:sin 1 eq', '1/2π'], ['sin S:exp frac 6 eq', '1/2'], ['cos S:exp eq', '-1'], ['S:exp eq sd', '3.141592654']], RAD);
table('functions', [
  ['log 1 0 0 0 eq', '3'], ['ln A:exp eq', '1'], ['S:log 3 eq', '1000'], ['S:ln 2 eq', '7.389056099'], ['logab 2 right 3 2 eq', '5'], ['S:hyp neg 4 eq', '4'],
  ['hyp 1 1 eq', '1.175201194'], ['hyp 5 1 rp eq', '0'], ['1 0 0 S:8 3 7 eq', '340/9'], ['1 S:8 0 1 eq sd', '2.54'], ['S:7 2 8 eq', '299792458'],
  ['1 2 0 eq S:dms', '2^3×3×5'], ['1 2 3 4 eq eng', '1.234×10^3'], ['1 2 3 4 eq eng eng', '1234×10^0'], ['1 2 3 eq S:eng', '0.123×10^3'],
  ['2 dms 3 0 dms add 1 dms 3 0 dms eq', '4°0\'0"'], ['2 dot 5 eq dms', '2°30\'0"'], ['9 0 S:ans 1 eq', '90'], ['S:add 1 S:rp 1 eq', 'r=√2, θ=45'], ['S:sub 2 S:rp 6 0 eq', 'X=1, Y=√3'],
]);
table('calculus', [
  ['int cos A:rp rp right 0 right S:exp frac 2 eq', '1'], ['S:int A:rp S:sq right 2 eq', '12'], ['S:logab A:rp right 1 right 1 0 0 eq', '5050'],
  ['int ln A:rp rp right 0 right 1 eq', '-1'], ['int 1 frac A:rp right right 0 right 1 eq', 'Math ERROR'], ['int A:rp right neg 1 right 1 eq', '0'],
  ['int A:exp pow neg A:rp sq right right neg 9 right 9 eq', '1.772453851'],
], RAD);

test('photo example renders with the result 1 at the lower right', () => {
  const c = calc(RAD + 'int cos A:rp rp right 0 right S:exp frac 2 eq');
  const f = c.render();
  assert.equal(f.px[30 * L.W + 94], 1);
  assert.equal(f.cursor, null);
});
test('memory, Ans and variables', () => {
  const c = calc('5 S:rcl neg');
  assert.equal(shown(c), '5');
  assert.equal(shown(type(c, 'ac A:neg add 1 eq')), '6');
  assert.equal(shown(type(c, 'mul 2 eq')), '12');
  assert.equal(shown(type(c, 'eq')), '24');
  type(c, 'ac 3 mplus ac 4 mplus ac 1 S:mplus');
  assert.equal(shown(type(c, 'ac rcl mplus')), '6');
  assert.equal(c.status().M, true);
  const again = new Calc(c.save());
  assert.equal(shown(type(again, 'rcl neg')), '5');
});
test('multi-statements, assignment and history', () => {
  const c = calc('2 A:int 3 mul ans eq');
  assert.equal(shown(c), '2'); assert.equal(c.status().Disp, true);
  assert.equal(shown(type(c, 'eq')), '6');
  assert.equal(shown(calc('A:dms A:calc 7 eq ac A:dms sq eq')), '49');
  const h = calc('1 add 1 eq 2 add 2 eq up');
  assert.equal(shown(h), '2');
  assert.equal(shown(type(h, 'left add 5 eq')), '7');
});
test('editing: DEL, INS, error goto', () => {
  assert.equal(shown(calc('1 2 del 3 eq')), '13');
  assert.equal(shown(calc('1 frac 2 left del eq')), '12');
  assert.equal(shown(calc('9 left S:del sqrt eq')), '3');
  assert.equal(shown(calc('1 4 div 0 mul 2 eq left right right eq')), 'Math ERROR');
  const c = calc('1 4 div 0 mul 2 eq left');
  assert.equal(c.scr.phase, 'edit'); assert.equal(c.scr.ed.cur.i, 2);
});
test('CALC and SOLVE', () => {
  assert.equal(shown(calc('3 A:neg add A:dms calc 5 eq 1 0 eq')), '25');
  const c = calc('A:rp sq A:calc 2 S:calc 1 eq');
  assert.ok(Math.abs(c.vars.X.n - Math.SQRT2) < 1e-11);
  const d = calc('A:sd A:calc A:neg A:rp sq add A:dms S:rp A:neg S:calc 1 eq 2 eq 3 eq 1 eq');
  assert.ok(Math.abs(d.vars.A.n * d.vars.X.n ** 2 + d.vars.B.n - d.vars.Y.n) < 1e-9);
  assert.equal(shown(calc('A:rp sq add 1 S:calc 1 eq')), "Can't Solve");
  assert.equal(calc('A:rp sq sub 4 S:calc 1 eq').vars.X.n, 2);
});
table('complex mode', [
  ['mode 2 lp 1 add 2 eng rp lp 3 sub eng rp eq', '5+5i'], ['mode 2 lp 1 add eng rp sq eq', '2i'], ['mode 2 1 div lp 1 add eng eq', '1/2-1/2i'],
  ['mode 2 S:hyp 3 add 4 eng eq', '5'], ['mode 2 sqrt neg 4 eq', '2i'], ['mode 2 1 add eng S:2 3 eq', '√2∠45'], ['mode 2 2 S:neg 6 0 eq', '1+√3i'],
  ['mode 2 S:2 1 1 add eng eq', '45'], ['mode 2 S:2 2 1 add eng eq', '1-i'],
]);
table('base-n mode', [
  ['mode 4 pow neg dms add 1 eq', 'AC'], ['mode 4 2 5 5 eq log', '11111111'], ['mode 4 log 1 0 1 mul 1 1 eq sq', '15'], ['mode 4 7 div 2 eq', '3'],
  ['mode 4 neg 1 eq pow', 'FFFFFFFF'], ['mode 4 1 2 S:3 1 1 0 eq', '8'], ['mode 4 S:3 5 0 eq', '-1'], ['mode 4 S:3 down 2 1 sin eq', '29'], ['mode 4 1 sin eq', '1'],
  ['mode 4 log 2 eq', 'Syntax ERROR'], ['mode 4 ln 1 7 eq sq', '15'],
]);
test('statistics', () => {
  const one = 'mode 3 1 1 eq 2 eq 3 eq 4 eq 5 eq ac ';
  assert.equal(shown(calc(one + 'S:1 4 2 eq')), '3');
  assert.equal(shown(calc(one + 'S:1 4 3 eq')), '1.414213562');
  assert.equal(shown(calc(one + 'S:1 4 4 eq')), '1.58113883');
  assert.equal(shown(calc(one + 'S:1 3 1 eq')), '55');
  assert.equal(shown(calc(one + 'S:1 6 3 eq')), '1.5');
  assert.equal(shown(calc(one + 'S:1 5 1 1 dot 9 6 eq')), '0.9750021049');
  const two = 'mode 3 2 1 eq 2 eq 3 eq right up up up 3 eq 5 eq 7 eq ac ';
  assert.equal(shown(calc(two + 'S:1 5 1 eq')), '1');
  assert.equal(shown(calc(two + 'S:1 5 2 eq')), '2');
  assert.equal(shown(calc(two + 'S:1 5 3 eq')), '1');
  assert.equal(shown(calc(two + '1 0 S:1 5 5 eq')), '21');
  assert.equal(shown(calc(two + '2 1 S:1 5 4 eq')), '10');
  const quad = 'mode 3 3 1 eq 2 eq 3 eq 4 eq right up up up up 2 eq 5 eq 1 0 eq 1 7 eq ac ';
  assert.equal(shown(calc(quad + 'S:1 5 3 eq')), '1');
  assert.equal(shown(calc(quad + '1 0 S:1 5 4 eq')), '3');
});
test('equations', () => {
  const list = (keys) => { const c = calc(keys); const out = []; for (let i = 0; i < 6 && c.scr.res; i++) { out.push(shown(c)); type(c, 'eq'); } return out; };
  assert.deepEqual(list('mode 5 1 1 eq 2 eq 5 eq 3 eq neg 1 eq 1 eq eq'), ['1', '2']);
  assert.deepEqual(list('mode 5 2 1 eq 1 eq 1 eq 6 eq 1 eq neg 1 eq 1 eq 2 eq 2 eq 1 eq neg 1 eq 1 eq eq'), ['1', '2', '3']);
  assert.deepEqual(list('mode 5 3 1 eq neg 1 eq neg 1 eq eq'), ['(1+√5)/2', '(1-√5)/2', '1/2', '-5/4']);
  assert.deepEqual(list('mode 5 3 1 eq 2 eq 5 eq eq').slice(0, 2), ['-1+2i', '-1-2i']);
  assert.deepEqual(list('mode 5 4 1 eq neg 6 eq 1 1 eq neg 6 eq eq').sort(), ['1', '2', '3']);
  assert.deepEqual(list('mode 5 4 1 eq 0 eq 0 eq neg 8 eq eq'), ['2', '-1+√3i', '-1-√3i']);
  assert.equal(calc('mode 5 1 1 eq 1 eq 1 eq 1 eq 1 eq 2 eq eq').scr.modal, true);
});
test('matrices and vectors', () => {
  const A = 'mode 6 1 5 1 eq 2 eq 3 eq 4 eq ac ';
  assert.equal(shown(calc(A + 'S:4 7 S:4 3 eq')), '-2');
  const inv = calc(A + 'S:4 3 inv eq');
  assert.deepEqual(inv.mats.MatAns.d.map((v) => v.n), [-2, 1, 1.5, -0.5]);
  assert.deepEqual(type(inv, 'mul S:4 3 eq').mats.MatAns.d.map((v) => v.n), [1, 0, 0, 1]);
  const Vs = 'mode 8 1 1 1 eq 2 eq 3 eq ac S:5 1 2 1 4 eq 5 eq 6 eq ac ';
  assert.equal(shown(calc(Vs + 'S:5 3 S:5 7 S:5 4 eq')), '32');
  assert.deepEqual(calc(Vs + 'S:5 3 mul S:5 4 eq').mats.VctAns.d.map((v) => v.n), [-3, 6, -3]);
});
test('table mode', () => {
  const c = calc('mode 7 A:rp sq add 1 eq 1 eq 4 eq 1 eq right down down');
  assert.match(c.render().ascii(), /█/);
  assert.equal(c.status().down, true);
  calc('S:mode down 5 2 mode 7 A:rp eq A:rp sq eq 1 eq 5 eq 1 eq');
});
test('setup: Fix, Sci, Norm, line input', () => {
  assert.equal(shown(calc('S:mode 6 3 1 frac 3 eq sd')), '0.333');
  assert.equal(shown(calc('S:mode 6 2 2 eq')), '2.00');
  assert.equal(shown(calc('S:mode 6 0 dot 6 eq sd')), '1');
  assert.equal(shown(calc('S:mode 6 2 dot 0 0 4 eq sd')), '0.00');
  assert.equal(shown(calc('S:mode 6 2 9 dot 9 9 6 eq sd')), '10.00');
  assert.equal(shown(calc('S:mode 7 3 1 2 3 4 5 eq')), '1.23×10^4');
  assert.equal(shown(calc('S:mode 8 1 1 div 2 0 0 eq sd')), '5×10^-3');
  assert.equal(shown(calc('S:mode 8 2 1 div 2 0 0 eq sd')), '0.005');
  assert.equal(shown(calc('S:mode 2 1 frac 2 add 1 frac 3 eq')), '5┘6');
  assert.equal(shown(calc('S:mode 2 sqrt 2 rp eq')), '1.414213562');
  assert.equal(shown(calc('S:mode 2 2 pow 1 0 rp eq')), '1024');
  assert.equal(shown(calc('S:mode 2 5 exp neg 3 eq')), '5×10^-3');
});
test('power, clear and random keys', () => {
  const c = calc('5 S:rcl neg S:ac');
  assert.equal(c.off, true);
  assert.equal(shown(type(c, 'on rcl neg')), '5');
  assert.equal(shown(type(c, 'S:9 2 eq rcl neg')), '0');
  for (let i = 0; i < 20; i++) { const v = calc('A:dot 1 S:rp 6 eq').ans.n; assert.ok(v >= 1 && v <= 6 && Number.isInteger(v)); }
});
test('every token has glyphs in the display font', () => {
  const missing = L.textBox('?', false);
  const px = (s) => { const f = new L.Frame(); L.textBox(s, false).draw(f, 0, 12); return f.px.join(''); };
  const q = px('?');
  assert.ok(missing.w);
  const strings = [...Object.values(E.T).map((t) => t.d), 'x̂', 'ŷ', 'x̄', 'ȳ', '·', '_', '['];
  for (const s of strings) for (const ch of s.normalize('NFC').match(/.[\u0302\u0304]?/gu)) if (!'⌃⌄'.includes(ch)) assert.notEqual(px(ch), q, `${s}: ${ch}`);
});
test('random key presses never crash', () => {
  const ids = Object.keys(KEYS);
  let seed = 7;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let run = 0; run < 150; run++) {
    const c = new Calc(), log = [];
    try {
      for (let i = 0; i < 120; i++) { const id = ids[Math.floor(rnd() * ids.length)]; if (id === 'int') continue; log.push(id); c.press(id); if (c.off) c.press('on'); c.render(); c.status(); c.copy(); new Calc(c.save()); }
    } catch (e) { e.message += '\nkeys: ' + log.join(' '); throw e; }
  }
});
