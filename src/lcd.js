// 96x31 dot-matrix display: fonts, natural-notation layout and frame buffer.
(function (root) {
  'use strict';
  const W = 96, H = 31;

  // 5x7 font: seven rows, two hex digits each, bit 4 is the left column
  const BIG = {
    ' ': '00000000000000', '!': '04040404040004', '"': '0A0A0A00000000', '#': '0A0A1F0A1F0A0A', '%': '18190204081303', "'": '04040800000000',
    '(': '02040808080402', ')': '08040202020408', '+': '0004041F040400', ',': '00000000040408', '-': '0000001F000000', '⁻': '0000000E000000', '.': '00000000000C0C', '/': '00010204081000',
    0: '0E11111111110E', 1: '040C040404040E', 2: '0E11010204081F', 3: '1F02040201110E', 4: '02060A121F0202', 5: '1F101E0101110E', 6: '0608101E11110E', 7: '1F010204080808', 8: '0E11110E11110E', 9: '0E11110F01020C',
    ':': '000C0C000C0C00', '<': '02040810080402', '=': '00001F001F0000', '>': '08040201020408', '?': '0E110102040004', '[': '0E08080808080E', ']': '0E02020202020E', '_': '0000000000001F', '^': '040A1100000000',
    A: '0E1111111F1111', B: '1E11111E11111E', C: '0E11101010110E', D: '1C12111111121C', E: '1F10101E10101F', F: '1F10101E101010', G: '0E11101711110F', H: '1111111F111111', I: '0E04040404040E', J: '0702020202120C', K: '11121418141211', L: '1010101010101F', M: '111B1515111111',
    N: '11111915131111', O: '0E11111111110E', P: '1E11111E101010', Q: '0E11111115120D', R: '1E11111E141211', S: '0F10100E01011E', T: '1F040404040404', U: '1111111111110E', V: '11111111110A04', W: '1111111515150A', X: '11110A040A1111', Y: '1111110A040404', Z: '1F01020408101F',
    a: '00000E010F110F', b: '1010161911111E', c: '00000E1010110E', d: '01010D1311110F', e: '00000E111F100E', f: '0609081C080808', g: '000F11110F010E', h: '10101619111111', i: '04000C0404040E', j: '0200060202120C', k: '10101214181412', l: '0C04040404040E', m: '00001A15151111',
    n: '00001619111111', o: '00000E1111110E', p: '00001E111E1010', q: '00000D130F0101', r: '00001619101010', s: '00000E100E011E', t: '08081C08080906', u: '0000111111130D', v: '00001111110A04', w: '0000111115150A', x: '0000110A040A11', y: '000011110F010E', z: '00001F0204081F',
    '×': '00110A040A1100', '÷': '0004001F000400', 'π': '00001F0A0A0A11', '√': '07040404140C04', '°': '0C12120C000000', 'Σ': '1F10080408101F', 'σ': '00000F1212120C', 'μ': '00001212121C10', 'α': '00000D1212120D', 'λ': '100804040A1111', 'θ': '0E11111F11110E',
    'γ': '0011110A040404', 'ε': '00000E100C100E', 'Φ': '040E1515150E04', '∞': '00000A15150A00', 'ℏ': '081C0816191111', '∠': '00010204081F00', '►': '00080C0E0C0800', '◄': '0002060E060200', '→': '0004021F020400', '•': '0000040E040000', '┘': '0101010101011F', '∫': '02050404041408', '·': '00000004000000',
    'x̄': '1F00110A040A11', 'ȳ': '1F0011110F010E', 'x̂': '040A110A040A11', 'ŷ': '040A11110F010E', 'ˣ': '00000000000000', '²': '18081018000000',
  };
  // 3x5 font: five rows, one octal digit each
  const SMALL = {
    ' ': '00000', 0: '75557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717',
    '+': '02720', '-': '00700', '⁻': '00700', '×': '05250', '÷': '20702', '.': '00002', ',': '00022', '(': '24442', ')': '21112', '=': '07070', '!': '22202', '/': '11244', '%': '51245', ':': '02020', '?': '71202', "'": '22000', '"': '55000', '_': '00007', '°': '25200', '#': '57575',
    A: '25755', B: '65656', C: '34443', D: '65556', E: '74747', F: '74744', G: '34553', H: '55755', I: '72227', J: '11152', K: '55655', L: '44447', M: '57755', N: '65555', O: '25552', P: '65644', Q: '25573', R: '65655', S: '34216', T: '72222', U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247',
    a: '03553', b: '44656', c: '03443', d: '11353', e: '02563', f: '12722', g: '35316', h: '44655', i: '20222', j: '10116', k: '45655', l: '62227', m: '07755', n: '06555', o: '02552', p: '06564', q: '03531', r: '05644', s: '03636', t: '27223', u: '05553', v: '05552', w: '05577', x: '05225', y: '05536', z: '07247',
    'π': '07555', '√': '11152', '∠': '01247', 'θ': '25752', 'σ': '03552', 'Σ': '74247', 'λ': '42255', 'μ': '05574', '∞': '05750', '►': '46764', '◄': '13731', '→': '02720', '•': '00200', '·': '00200', 'x̄': '70525', 'ȳ': '70536', '┘': '11117', '[': '64446', ']': '31113',
  };
  const SMALL_WIDE = { 'π': '1F0A0A0A0A', m: '001E151515', M: '111B151111', W: '1111151B11' }; // 3x5 is too narrow for these
  const TRIM = new Set([...".,:'()!|[]⁻°i"]); // drawn at their own width

  function compile(font, rows, cols, step, radix) {
    const out = {};
    for (const [ch, code] of Object.entries(font)) {
      let px = [];
      for (let r = 0; r < rows; r++) {
        const bits = parseInt(code.slice(r * step, (r + 1) * step), radix);
        for (let c = 0; c < cols; c++) if (bits & (1 << (cols - 1 - c))) px.push([c, r]);
      }
      let w = cols;
      if (TRIM.has(ch) && px.length) {
        const lo = Math.min(...px.map((p) => p[0]));
        w = Math.max(...px.map((p) => p[0])) - lo + 1;
        px = px.map(([c, r]) => [c - lo, r]);
      }
      out[ch] = { w, px };
    }
    return out;
  }
  const big = compile(BIG, 7, 5, 2, 16), small = Object.assign(compile(SMALL, 5, 3, 1, 8), compile(SMALL_WIDE, 5, 5, 2, 16));

  class Frame {
    constructor() { this.px = new Uint8Array(W * H); this.cursor = null; }
    set(x, y, v = 1) { if (x >= 0 && x < W && y >= 0 && y < H) this.px[y * W + x] = v; }
    hline(x, y, n) { for (let i = 0; i < n; i++) this.set(x + i, y); }
    vline(x, y, n) { for (let i = 0; i < n; i++) this.set(x, y + i); }
    clear(x, y, w, h) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, 0); }
    invert(x, y, w, h) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && i < W && j >= 0 && j < H) this.px[j * W + i] ^= 1; }
    // y is the top row of the text; returns the x after it
    text(str, x, y, tiny = false, tight = false) {
      const b = textBox(str, tiny, tight);
      b.draw(this, x, y + (tiny ? 5 : 7));
      return x + b.w;
    }
    ascii() {
      let s = '';
      for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) s += this.px[y * W + x] ? '█' : '·'; s += '\n'; }
      return s;
    }
  }

  // A box has a width, an ascent above and a descent below the baseline, and draw(frame, x, baseline)
  function chars(str) { // splits text, keeping combining marks attached to their letter
    const out = [];
    for (const ch of str) if (ch === '\u0304' || ch === '\u0302') out[out.length - 1] += ch; else out.push(ch);
    return out;
  }
  // tight keeps raised characters inside the line height, for menus
  function textBox(str, tiny, tight = false) {
    const ops = [];
    let x = 0, a = tiny ? 5 : 7, d = 0, mode = 0;
    for (const ch of chars(str)) {
      if (ch === '⌃') { mode = 1; continue; }
      if (ch === '⌄') { mode = -1; continue; }
      let g, dy, h;
      if (mode || tiny) { g = small[ch]; h = 5; }
      if (!g) { g = big[ch] || big['?']; h = 7; }
      dy = mode === 1 ? (tiny || tight ? 2 : 4) : mode === -1 ? -2 : 0;
      ops.push([g, x, -dy - h]);
      a = Math.max(a, dy + h); d = Math.max(d, -dy);
      x += g.w + 1;
      mode = 0;
    }
    return { w: x, a, d, draw(f, X, Y) { for (const [g, gx, gy] of ops) for (const [c, r] of g.px) f.set(X + gx + c, Y + gy + r); } };
  }

  // level 0 and 1 use the 5x7 font, deeper levels the 3x5 one
  function rowBox(row, level, cur, T) {
    const tiny = level >= 2, base = tiny ? 5 : 7;
    const here = cur && cur.row === row ? cur.i : -1;
    if (!row.items.length) {
      const w = tiny ? 3 : 5, slot = !!row.parent;
      return {
        w: slot ? w + 1 : 1, a: base, d: 0,
        draw(f, x, y) {
          if (slot) { f.hline(x, y - base, w); f.hline(x, y - 1, w); f.vline(x, y - base, base); f.vline(x + w - 1, y - base, base); }
          if (here >= 0) f.cursor = { x: slot ? x + (w >> 1) : x, y: y - base, h: base };
        },
      };
    }
    const boxes = [];
    let x = 0, a = base, d = 0;
    row.items.forEach((n) => {
      const prev = boxes.length ? boxes[boxes.length - 1].box : null;
      const box = n.t === 'tpl' ? tplBox(n, level, cur, T, prev) : textBox(n.t === 'lit' ? n.d : T[n.id].d, tiny);
      boxes.push({ box, x });
      x += box.w;
      a = Math.max(a, box.a); d = Math.max(d, box.d);
    });
    return {
      w: x, a, d,
      draw(f, X, Y) {
        for (const b of boxes) b.box.draw(f, X + b.x, Y);
        if (here >= 0) f.cursor = { x: X + (here < boxes.length ? boxes[here].x : x) - 1, y: Y - base, h: base };
      },
    };
  }

  const height = (b) => b.a + b.d;
  function tplBox(n, level, cur, T, prev) {
    const tiny = level >= 2, base = tiny ? 5 : 7, mid = tiny ? 3 : 4; // mid: rows from the baseline up to the centre line
    const slot = (i, lv = level) => rowBox(n.s[i], lv, cur, T);
    const word = (s) => textBox(s, tiny);
    const seq = (...parts) => { // side by side on one baseline
      let x = 0;
      const at = parts.map((b) => { const p = x; x += b.w; return p; });
      return { w: x, a: Math.max(...parts.map((b) => b.a)), d: Math.max(...parts.map((b) => b.d)), draw(f, X, Y) { parts.forEach((b, i) => b.draw(f, X + at[i], Y)); } };
    };
    const raised = (box, up) => ({ w: box.w, a: up + height(box), d: 0, draw(f, X, Y) { box.draw(f, X, Y - up - box.d); } });
    const lowered = (box, down) => ({ w: box.w, a: Math.max(0, box.a - down), d: box.d + down, draw(f, X, Y) { box.draw(f, X, Y + down); } });
    const fraction = (p, q) => {
      const w = Math.max(p.w, q.w) + 1;
      return {
        w: w + 1, a: mid + 1 + height(p), d: Math.max(0, height(q) + 2 - mid),
        draw(f, X, Y) {
          const bar = Y - mid;
          f.hline(X, bar, w);
          p.draw(f, X + ((w - p.w + 1) >> 1), bar - 1 - p.d);
          q.draw(f, X + ((w - q.w + 1) >> 1), bar + 2 + q.a);
        },
      };
    };
    const radical = (body) => ({
      w: body.w + 6, a: body.a + 2, d: body.d,
      draw(f, X, Y) {
        const top = Y - body.a - 2, bottom = Y + body.d - 1;
        f.set(X, bottom - 2); f.set(X + 1, bottom - 1); f.vline(X + 2, top, bottom - top + 1); f.hline(X + 2, top, body.w + 2);
        body.draw(f, X + 4, Y);
      },
    });
    const index = (idx, body) => {
      const r = radical(body), up = Math.max(4, r.a - 5);
      return { w: idx.w + r.w - 1, a: Math.max(r.a, up + height(idx)), d: r.d, draw(f, X, Y) { idx.draw(f, X, Y - up - idx.d); r.draw(f, X + idx.w - 1, Y); } };
    };
    const sub = Math.max(2, level);
    const up = tiny ? 2 : 4;
    switch (n.k) {
      case 'frac': return fraction(slot(0, level + 1), slot(1, level + 1));
      case 'mixed': return seq(slot(0), fraction(slot(1, level + 1), slot(2, level + 1)));
      case 'sqrt': return radical(slot(0));
      case 'cbrt': return index(textBox('3', true), slot(0));
      case 'root': return index(slot(0, sub), slot(1));
      case 'pow': return raised(slot(0, sub), Math.max(up, prev ? prev.a - 3 : 0));
      case 'powe': return seq(word('e'), raised(slot(0, sub), up));
      case 'pow10': return seq(word('10'), raised(slot(0, sub), up));
      case 'sci': return seq(textBox('×', true), word('10'), raised(slot(0, sub), up));
      case 'logab': return seq(word('log'), lowered(slot(0, sub), 3), word('('), slot(1), word(')'));
      case 'abs': {
        const b = slot(0);
        return { w: b.w + 5, a: b.a + 1, d: b.d + 1, draw(f, X, Y) { f.vline(X, Y - b.a - 1, height(b) + 2); f.vline(X + b.w + 3, Y - b.a - 1, height(b) + 2); b.draw(f, X + 2, Y); } };
      }
      case 'int': {
        const b = slot(0), lo = slot(1, sub), hi = slot(2, sub), dx = word('dx');
        const above = Math.max(height(hi) + 1, b.a - mid), below = Math.max(height(lo) + 1, b.d + mid - 1);
        const lim = Math.max(lo.w + 3, hi.w + 6);
        return {
          w: lim + b.w + dx.w, a: mid + above, d: Math.max(0, below - mid + 1),
          draw(f, X, Y) {
            const top = Y - mid - above, bottom = Y - mid + below;
            f.vline(X + 2, top + 1, bottom - top - 1);
            f.hline(X + 3, top, 1); f.set(X + 4, top + 1); f.set(X + 1, bottom); f.set(X, bottom - 1);
            hi.draw(f, X + 6, top + hi.a);
            lo.draw(f, X + 4, bottom + 1 - lo.d);
            b.draw(f, X + lim, Y); dx.draw(f, X + lim + b.w, Y);
          },
        };
      }
      case 'ddx': {
        const d = fraction(word('d'), word('dx')), b = slot(0), x = seq(textBox('x=', true), slot(1, sub));
        const main = seq(d, word('('), b, word(')'));
        const drop = Math.max(main.d, 3);
        return {
          w: main.w + 2 + x.w, a: Math.max(main.a, b.a), d: Math.max(main.d, drop - 0 + x.d),
          draw(f, X, Y) { main.draw(f, X, Y); f.vline(X + main.w, Y - Math.max(b.a, 7) - 1, Math.max(b.a, 7) + 1 + drop); x.draw(f, X + main.w + 2, Y + drop); },
        };
      }
      case 'sum': {
        const sign = word('Σ'), hi = slot(2, sub), lo = seq(textBox('x=', true), slot(1, sub)), b = slot(0);
        const w = Math.max(sign.w, hi.w, lo.w), body = seq(word('('), b, word(')'));
        return {
          w: w + body.w, a: Math.max(body.a, base + 1 + height(hi)), d: Math.max(body.d, 1 + height(lo)),
          draw(f, X, Y) {
            sign.draw(f, X + ((w - sign.w) >> 1), Y);
            hi.draw(f, X + ((w - hi.w) >> 1), Y - base - 1 - hi.d);
            lo.draw(f, X + ((w - lo.w) >> 1), Y + 1 + lo.a);
            body.draw(f, X + w, Y);
          },
        };
      }
    }
    return word('?');
  }

  const api = { W, H, Frame, textBox, rowBox, height };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LCD = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
