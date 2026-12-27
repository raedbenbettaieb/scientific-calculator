// Math engine: exact numbers, real/complex/matrix/vector values, expression
// parser and evaluator. No DOM access, so it also runs under `node --test`.
(function (root) {
  'use strict';

  class CalcError extends Error {
    constructor(type, at) { super(type); this.type = type; this.at = at || null; }
  }
  const fail = (type, at) => { throw new CalcError(type, at); };
  const MATH = 'Math ERROR', SYNTAX = 'Syntax ERROR', ARG = 'Argument ERROR', DIM = 'Dimension ERROR';

  // ---------------------------------------------------------------- exact
  // An exact value is a list of terms (p/q)·√r·π^k. [] is zero, null is "not exact".
  const babs = (a) => (a < 0n ? -a : a);
  const gcd = (a, b) => { a = babs(a); b = babs(b); while (b) [a, b] = [b, a % b]; return a; };
  const LIMIT = 10n ** 60n;

  function term(p, q, r = 1n, k = 0) {
    if (q < 0n) { p = -p; q = -q; }
    const g = gcd(p, q) || 1n;
    return { p: p / g, q: q / g, r, k };
  }
  function tidy(terms) {
    const out = terms.filter((t) => t.p !== 0n);
    if (out.length > 4 || out.some((t) => babs(t.p) > LIMIT || t.q > LIMIT)) return null;
    return out;
  }
  const xRat = (p, q = 1n) => tidy([term(BigInt(p), BigInt(q))]);
  function xAdd(a, b) {
    if (!a || !b) return null;
    const out = a.slice();
    for (const t of b) {
      const j = out.findIndex((u) => u.r === t.r && u.k === t.k);
      if (j < 0) out.push(t);
      else out[j] = term(out[j].p * t.q + t.p * out[j].q, out[j].q * t.q, t.r, t.k);
    }
    return tidy(out);
  }
  const xNeg = (a) => a && a.map((t) => ({ ...t, p: -t.p }));
  function xMul(a, b) {
    if (!a || !b) return null;
    let out = [];
    for (const s of a) for (const t of b) {
      const g = gcd(s.r, t.r);
      out = xAdd(out, [term(s.p * t.p * g, s.q * t.q, (s.r / g) * (t.r / g), s.k + t.k)]);
      if (!out) return null;
    }
    return out;
  }
  function xInv(a) {
    if (!a || a.length === 0 || a.length > 2) return null;
    if (a.length === 1) {
      const t = a[0];
      return tidy([term(t.q, t.p * t.r, t.r, -t.k)]);
    }
    if (a[0].k !== a[1].k) return null;
    const conj = [a[0], { ...a[1], p: -a[1].p }];
    const d = xMul(a, conj);
    return d && d.length === 1 ? xMul(conj, xInv(d)) : null;
  }
  const xNum = (a) => a.reduce((s, t) => s + (Number(t.p) / Number(t.q)) * (t.r === 1n ? 1 : Math.sqrt(Number(t.r))) * (t.k ? Math.PI ** t.k : 1), 0);
  // The rational value of an exact number as [p, q], or null.
  const xAsRat = (a) => (!a ? null : a.length === 0 ? [0n, 1n] : a.length === 1 && a[0].r === 1n && a[0].k === 0 ? [a[0].p, a[0].q] : null);
  const xEq = (a, b) => { const d = xAdd(a, xNeg(b)); return !!d && d.length === 0; };

  function bigRoot(v, n) { // exact integer n-th root of v >= 0, or null
    if (v < 2n) return v;
    let lo = 1n, hi = 1n;
    const N = BigInt(n);
    while (hi ** N < v) hi *= 2n;
    while (lo < hi) { const m = (lo + hi) / 2n; if (m ** N < v) lo = m + 1n; else hi = m; }
    return lo ** N === v ? lo : null;
  }
  function xSqrt(a) {
    if (!a) return null;
    if (a.length === 0) return [];
    if (a.length !== 1 || a[0].r !== 1n || a[0].p < 0n || a[0].k % 2) return null;
    const { p, q, k } = a[0];
    const whole = bigRoot(p * q, 2);
    if (whole !== null) return tidy([term(whole, q, 1n, k / 2)]);
    if (p * q > 10n ** 10n) return null;
    let n = Number(p * q), out = 1;
    for (let d = 2; d * d <= n; d++) while (n % (d * d) === 0) { n /= d * d; out *= d; }
    return tidy([term(BigInt(out), q, BigInt(n), k / 2)]);
  }
  function xRoot(a, n) {
    if (n === 2) return xSqrt(a);
    const v = xAsRat(a);
    if (!v || n > 100) return null;
    const p = bigRoot(babs(v[0]), n), q = bigRoot(v[1], n);
    if (p === null || q === null || (v[0] < 0n && n % 2 === 0)) return null;
    return xRat(v[0] < 0n ? -p : p, q);
  }
  function xPow(a, n) {
    if (n < 0) return xPow(xInv(a), -n);
    let out = xRat(1n), b = a;
    while (n && out && b) { if (n & 1) out = xMul(out, b); n >>= 1; if (n) b = xMul(b, b); }
    return n ? null : out;
  }

  // ---------------------------------------------------------------- values
  function check(n) {
    if (!Number.isFinite(n) || Math.abs(n) >= 1e100) fail(MATH);
    return Math.abs(n) < 1e-99 ? 0 : n;
  }
  class R { // real; s marks a value entered in degrees-minutes-seconds
    constructor(n, x = null, s = false) { this.n = check(n); this.x = x; this.s = s; }
  }
  class C { constructor(re, im) { this.re = re; this.im = im; } }
  class M { constructor(r, c, d) { this.r = r; this.c = c; this.d = d; } }
  class V { constructor(d) { this.d = d; } }

  const fromX = (x, s) => new R(xNum(x), x, s);
  const int = (n) => fromX(xRat(BigInt(n)));
  const ZERO = int(0), ONE = int(1), PI = fromX([term(1n, 1n, 1n, 1)]);
  const isInt = (v) => v instanceof R && Number.isInteger(v.n);
  const cplx = (re, im) => (im.n === 0 ? re : new C(re, im));
  const parts = (v) => (v instanceof C ? [v.re, v.im] : [v, ZERO]);

  const rNeg = (a) => new R(-a.n, xNeg(a.x), a.s);
  function rAdd(a, b) {
    const x = xAdd(a.x, b.x), s = a.s || b.s;
    if (x) return fromX(x, s);
    const n = a.n + b.n;
    return new R(Math.abs(n) < 1e-15 * Math.max(Math.abs(a.n), Math.abs(b.n)) ? 0 : n, null, s);
  }
  const rSub = (a, b) => rAdd(a, rNeg(b));
  function rMul(a, b) {
    const x = xMul(a.x, b.x);
    return x ? fromX(x, a.s || b.s) : new R(a.n * b.n, null, a.s || b.s);
  }
  function rDiv(a, b) {
    if (b.n === 0) fail(MATH);
    const x = xMul(a.x, xInv(b.x)), s = a.s && !b.s;
    return x ? fromX(x, s) : new R(a.n / b.n, null, s);
  }
  function rSqrt(a) {
    if (a.n < 0) fail(MATH);
    const x = xSqrt(a.x);
    return x ? fromX(x) : new R(Math.sqrt(a.n));
  }
  function rPow(a, b) {
    if (a.n === 0) { if (b.n <= 0) fail(MATH); return ZERO; }
    const e = xAsRat(b.x);
    if (e && babs(e[0]) <= 400n && e[1] <= 100n) {
      const [p, q] = [Number(e[0]), Number(e[1])];
      const base = q === 1 ? a.x : xRoot(a.x, q);
      const x = base && xPow(base, p);
      if (x) return fromX(x);
    }
    if (a.n < 0) {
      if (Number.isInteger(b.n)) return new R(a.n ** b.n);
      if (e && e[1] % 2n === 1n) return new R((e[0] % 2n ? -1 : 1) * (-a.n) ** b.n);
      fail(MATH);
    }
    return new R(a.n ** b.n);
  }
  function rRoot(n, a) {
    if (n.n === 0) fail(MATH);
    return rPow(a, rDiv(ONE, n));
  }

  // --- generic operations over every value type
  const same = (a, b, T) => a instanceof T && b instanceof T;
  function add(a, b) {
    if (same(a, b, R)) return rAdd(a, b);
    if (same(a, b, M)) { if (a.r !== b.r || a.c !== b.c) fail(DIM); return new M(a.r, a.c, a.d.map((v, i) => rAdd(v, b.d[i]))); }
    if (same(a, b, V)) { if (a.d.length !== b.d.length) fail(DIM); return new V(a.d.map((v, i) => rAdd(v, b.d[i]))); }
    scalars(a, b);
    const [p, q] = parts(a), [r, s] = parts(b);
    return cplx(rAdd(p, r), rAdd(q, s));
  }
  const isScalar = (v) => v instanceof R || v instanceof C;
  const scalars = (...vs) => { if (!vs.every(isScalar)) fail(MATH); };
  function neg(a) {
    if (a instanceof R) return rNeg(a);
    if (a instanceof C) return new C(rNeg(a.re), rNeg(a.im));
    return scale(a, int(-1));
  }
  const scale = (m, k) => (m instanceof M ? new M(m.r, m.c, m.d.map((v) => rMul(v, k))) : new V(m.d.map((v) => rMul(v, k))));
  const sub = (a, b) => add(a, neg(b));
  function mul(a, b) {
    if (same(a, b, R)) return rMul(a, b);
    if (same(a, b, M)) {
      if (a.c !== b.r) fail(DIM);
      const d = [];
      for (let i = 0; i < a.r; i++) for (let j = 0; j < b.c; j++) {
        let s = ZERO;
        for (let k = 0; k < a.c; k++) s = rAdd(s, rMul(a.d[i * a.c + k], b.d[k * b.c + j]));
        d.push(s);
      }
      return new M(a.r, b.c, d);
    }
    if (same(a, b, V)) { // cross product
      if (a.d.length !== b.d.length) fail(DIM);
      const [p, q, r = ZERO] = a.d, [s, t, u = ZERO] = b.d;
      return new V([rSub(rMul(q, u), rMul(r, t)), rSub(rMul(r, s), rMul(p, u)), rSub(rMul(p, t), rMul(q, s))]);
    }
    if (a instanceof R && !isScalar(b)) return scale(b, a);
    if (b instanceof R && !isScalar(a)) return scale(a, b);
    scalars(a, b);
    const [p, q] = parts(a), [r, s] = parts(b);
    return cplx(rSub(rMul(p, r), rMul(q, s)), rAdd(rMul(p, s), rMul(q, r)));
  }
  function div(a, b) {
    if (same(a, b, R)) return rDiv(a, b);
    if (b instanceof R && !isScalar(a)) return scale(a, rDiv(ONE, b));
    scalars(a, b);
    const [r, s] = parts(b);
    const d = rAdd(rMul(r, r), rMul(s, s));
    const t = mul(a, cplx(r, rNeg(s)));
    const [p, q] = parts(t);
    return cplx(rDiv(p, d), rDiv(q, d));
  }
  function dot(a, b) {
    if (!same(a, b, V)) fail(MATH);
    if (a.d.length !== b.d.length) fail(DIM);
    return a.d.reduce((s, v, i) => rAdd(s, rMul(v, b.d[i])), ZERO);
  }
  function det(m) {
    if (!(m instanceof M)) fail(MATH);
    if (m.r !== m.c) fail(DIM);
    if (m.r === 1) return m.d[0];
    let s = ZERO;
    for (let j = 0; j < m.c; j++) {
      const t = rMul(m.d[j], det(minor(m, 0, j)));
      s = j % 2 ? rSub(s, t) : rAdd(s, t);
    }
    return s;
  }
  const minor = (m, r, c) => new M(m.r - 1, m.c - 1, m.d.filter((_, i) => Math.floor(i / m.c) !== r && i % m.c !== c));
  function trn(m) {
    if (!(m instanceof M)) fail(MATH);
    const d = [];
    for (let j = 0; j < m.c; j++) for (let i = 0; i < m.r; i++) d.push(m.d[i * m.c + j]);
    return new M(m.c, m.r, d);
  }
  function inverse(a) {
    if (!(a instanceof M)) return div(ONE, a);
    const D = det(a);
    if (D.n === 0) fail(MATH);
    if (a.r === 1) return new M(1, 1, [rDiv(ONE, D)]);
    const cof = a.d.map((_, i) => {
      const r = Math.floor(i / a.c), c = i % a.c, v = det(minor(a, r, c));
      return rDiv((r + c) % 2 ? rNeg(v) : v, D);
    });
    return trn(new M(a.r, a.c, cof));
  }
  function pow(a, b) {
    if (!(b instanceof R)) fail(MATH);
    if (a instanceof R) return rPow(a, b);
    if (!isInt(b) || Math.abs(b.n) > 100 || a instanceof V) fail(MATH);
    if (b.n === 0) fail(MATH);
    const base = b.n < 0 ? inverse(a) : a;
    let out = base;
    for (let i = 1; i < Math.abs(b.n); i++) out = mul(out, base);
    return out;
  }
  function abs(a) {
    if (a instanceof R) return a.n < 0 ? rNeg(a) : a;
    if (a instanceof M) return new M(a.r, a.c, a.d.map(abs));
    const ds = a instanceof C ? [a.re, a.im] : a.d;
    return rSqrt(ds.reduce((s, v) => rAdd(s, rMul(v, v)), ZERO));
  }

  // ---------------------------------------------------------------- angles
  const HALF = { D: int(180), R: PI, G: int(200) }; // half a turn in each unit
  const SINES = {}; // exact sine for multiples of 15 degrees, 0..90
  {
    const s = (p, q, r) => term(BigInt(p), BigInt(q), BigInt(r));
    SINES[0] = []; SINES[15] = [s(1, 4, 6), s(-1, 4, 2)]; SINES[30] = xRat(1n, 2n);
    SINES[45] = [s(1, 2, 2)]; SINES[60] = [s(1, 2, 3)]; SINES[75] = [s(1, 4, 6), s(1, 4, 2)]; SINES[90] = xRat(1n);
  }
  function sineX(deg) { // exact sine of an integer number of degrees that is a multiple of 15
    let d = ((deg % 360) + 360) % 360, sign = 1;
    if (d >= 180) { d -= 180; sign = -1; }
    if (d > 90) d = 180 - d;
    return sign < 0 ? xNeg(SINES[d]) : SINES[d];
  }
  // sin and cos of an angle in the current unit
  function sincos(v, c) {
    if (!(v instanceof R)) fail(MATH);
    if (Math.abs(v.n) >= { D: 9e9, R: 157079632.7, G: 1e10 }[c.ang]) fail(MATH);
    if (v.x) {
      const deg = xAsRat(xMul(xMul(v.x, xRat(180n)), xInv(HALF[c.ang].x)));
      if (deg) {
        const [p, q] = deg, rest = p % (360n * q);
        if (q === 1n && rest % 15n === 0n) {
          const d = Number(rest);
          return [fromX(sineX(d)), fromX(sineX(d + 90))];
        }
        const a = (Number(rest) / Number(q)) * (Math.PI / 180);
        return [new R(Math.sin(a)), new R(Math.cos(a))];
      }
    }
    const turn = 2 * HALF[c.ang].n;
    const a = c.ang === 'R' ? v.n : ((v.n % turn) / HALF[c.ang].n) * Math.PI;
    const clean = (n) => (Math.abs(n) < 1e-15 ? 0 : n);
    return [new R(clean(Math.sin(a))), new R(clean(Math.cos(a)))];
  }
  const fromDeg = (d, c) => rDiv(rMul(int(d), HALF[c.ang]), int(180));
  const fromRad = (a, c) => new R(c.ang === 'R' ? a : (a / Math.PI) * HALF[c.ang].n);
  function arc(kind, v, c) {
    if (!(v instanceof R)) fail(MATH);
    if (kind !== 'tan' && Math.abs(v.n) > 1) fail(MATH);
    const a = kind === 'sin' ? Math.asin(v.n) : kind === 'cos' ? Math.acos(v.n) : Math.atan(v.n);
    if (v.x) {
      const d = Math.round((a * 12) / Math.PI) * 15;
      if (Math.abs(a - (d * Math.PI) / 180) < 1e-12) {
        const s = sineX(d), k = sineX(d + 90);
        const x = kind === 'sin' ? s : kind === 'cos' ? k : xMul(s, xInv(k));
        if (x && xEq(x, v.x)) return fromDeg(d, c);
      }
    }
    return fromRad(a, c);
  }
  function atan2(y, x, c) {
    if (x.n === 0) { if (y.n === 0) return ZERO; return fromDeg(y.n > 0 ? 90 : -90, c); }
    const a = arc('tan', rDiv(y, x), c);
    if (x.n > 0) return a;
    return y.n >= 0 ? rAdd(a, HALF[c.ang]) : rSub(a, HALF[c.ang]);
  }

  // ---------------------------------------------------------------- functions
  function fact(v) {
    if (!isInt(v) || v.n < 0 || v.n > 69) fail(MATH);
    let f = 1n;
    for (let i = 2n; i <= BigInt(v.n); i++) f *= i;
    return bigInt(f);
  }
  const bigInt = (b) => (babs(b) > LIMIT ? new R(Number(b)) : fromX(xRat(b)));
  function perm(n, r, comb) {
    if (!isInt(n) || !isInt(r) || r.n < 0 || r.n > n.n || n.n >= 1e10) fail(MATH);
    const N = BigInt(n.n);
    const k = BigInt(comb ? Math.min(r.n, n.n - r.n) : r.n);
    let out = 1n;
    for (let i = 0n; i < k; i++) {
      out *= N - i;
      if (comb) out /= i + 1n;
      if (out > 10n ** 100n) fail(MATH);
    }
    return bigInt(out);
  }
  function logBase(b, a) {
    if (a.n <= 0 || b.n <= 0 || b.n === 1) fail(MATH);
    const l = b.n === 10 ? Math.log10(a.n) : b.n === 2 ? Math.log2(a.n) : Math.log(a.n) / Math.log(b.n);
    const k = Math.round(l);
    if (a.x && b.x && Math.abs(l - k) < 1e-12 && Math.abs(k) < 200) {
      const p = xPow(b.x, k);
      if (p && xEq(p, a.x)) return int(k);
    }
    return new R(l);
  }
  // Area under the standard normal curve left of t
  function normal(t) {
    const phi = Math.exp((-t * t) / 2) / Math.sqrt(2 * Math.PI), a = Math.abs(t);
    let tail;
    if (a < 6) {
      let s = a, u = a;
      for (let k = 3; u > 1e-18; k += 2) { u *= (a * a) / k; s += u; }
      tail = 0.5 - phi * s;
    } else {
      let f = 0;
      for (let k = 60; k > 0; k--) f = k / (a + f);
      tail = phi / (a + f);
    }
    return t > 0 ? 1 - tail : tail;
  }

  // Gauss-Kronrod 7/15 nodes and weights
  const GX = [0.991455371120812639, 0.949107912342758525, 0.864864423359769073, 0.741531185599394440, 0.586087235467691130, 0.405845151377397167, 0.207784955007898468, 0];
  const GK = [0.022935322010529225, 0.063092092629978553, 0.104790010322250184, 0.140653259715525919, 0.169004726639267903, 0.190350578064785410, 0.204432940075298892, 0.209482141084727828];
  const GG = [0.129484966168869693, 0.279705391489276668, 0.381830050505118945, 0.417959183673469388];
  function panel(f, a, b) {
    const c = (a + b) / 2, h = (b - a) / 2;
    let k = GK[7] * f(c), g = GG[3] * (k / GK[7]);
    for (let i = 0; i < 7; i++) {
      const s = f(c - h * GX[i]) + f(c + h * GX[i]);
      k += GK[i] * s;
      if (i % 2) g += GG[(i - 1) / 2] * s;
    }
    return { a, b, v: k * h, e: Math.abs((k - g) * h) };
  }
  function integrate(f, a, b) {
    if (a === b) return 0;
    const ps = [];
    for (let i = 0; i < 4; i++) ps.push(panel(f, a + ((b - a) * i) / 4, a + ((b - a) * (i + 1)) / 4));
    const total = (key) => ps.reduce((s, p) => s + p[key], 0);
    for (let n = 0; n < 1500; n++) {
      if (total('e') <= Math.max(1e-13 * Math.abs(total('v')), 1e-15)) break;
      let w = 0;
      for (let i = 1; i < ps.length; i++) if (ps[i].e > ps[w].e) w = i;
      const p = ps[w], m = (p.a + p.b) / 2;
      if (m === p.a || m === p.b || Math.abs(p.b - p.a) < 1e-14 * Math.abs(m)) break;
      ps.splice(w, 1, panel(f, p.a, m), panel(f, m, p.b));
    }
    const v = total('v');
    if (total('e') > 1e-6 * Math.max(Math.abs(v), 1e-3)) fail('Time Out');
    return Math.abs(v) < 1e-14 * ps.reduce((s, p) => s + Math.abs(p.v), 0) ? 0 : v;
  }
  // Derivative by central differences with Richardson extrapolation
  function derive(f, x) {
    let h = Math.max(Math.abs(x), 1) * 0.05, best = NaN, err = Infinity, prev = [];
    for (let i = 0; i < 12; i++, h /= 1.6) {
      const row = [(f(x + h) - f(x - h)) / (2 * h)];
      let k = 1;
      for (let j = 1; j <= i; j++) {
        k *= 1.6 * 1.6;
        row[j] = (row[j - 1] * k - prev[j - 1]) / (k - 1);
        const e = Math.max(Math.abs(row[j] - row[j - 1]), Math.abs(row[j] - prev[j - 1]));
        if (e <= err) { err = e; best = row[j]; }
      }
      if (i && Math.abs(row[i] - prev[i - 1]) > 4 * err) break;
      prev = row;
    }
    // One-sided slopes that disagree mean a corner such as |x| at 0
    const s = 1e-6 * Math.max(Math.abs(x), 1), y = f(x);
    const l = (y - f(x - s)) / s, r = (f(x + s) - y) / s;
    if (Math.abs(l - r) > 0.1 * Math.max(1, Math.abs(l), Math.abs(r))) fail(MATH);
    return Math.abs(best) < 1e-12 && err < 1e-10 ? 0 : best;
  }
  // Root of f near x0 (Newton, then other starting points)
  function solve(f, x0) {
    const g = (x) => { try { const v = f(x); return Number.isFinite(v) ? v : NaN; } catch (e) { if (e instanceof CalcError && e.type === MATH) return NaN; throw e; } };
    const starts = [x0];
    for (const d of [0.1, 0.5, 1, 2, 5, 10, 50, 100, 1000]) starts.push(x0 + d, x0 - d);
    for (const s of starts) {
      let x = s, y = g(x);
      for (let i = 0; i < 200 && !Number.isNaN(y); i++) {
        if (y === 0) return { x, r: 0 };
        const h = 1e-6 * Math.max(Math.abs(x), 1e-3);
        const u = g(x + h), w = g(x - h);
        const m = Number.isNaN(u) ? (y - w) / h : Number.isNaN(w) ? (u - y) / h : (u - w) / (2 * h);
        if (!m || Number.isNaN(m)) break;
        let step = y / m, nx = x - step, ny = g(nx);
        for (let k = 0; k < 40 && (Number.isNaN(ny) || Math.abs(ny) > Math.abs(y)); k++) { step /= 2; nx = x - step; ny = g(nx); }
        if (Number.isNaN(ny)) break;
        const small = Math.abs(nx - x) <= 1e-15 * Math.max(Math.abs(nx), 1e-15);
        if (Math.abs(ny) < Math.abs(y)) { x = nx; y = ny; } else if (!small) break;
        if (small) break;
      }
      if (Number.isNaN(y)) continue;
      // Accept when the residual is at rounding level for this function
      const h = 1e-7 * Math.max(Math.abs(x), 1);
      const near = Math.max(Math.abs(g(x + h)) || 0, Math.abs(g(x - h)) || 0);
      if (y === 0 || (Math.abs(y) <= 1e-5 * near && Math.abs(y) < 1e-6)) {
        const p = Number(x.toPrecision(12)), q = g(p); // prefer 2 over 1.9999999999999998
        return Math.abs(q) <= Math.abs(y) * 4 || q === 0 ? { x: p, r: q } : { x, r: Math.abs(y) < 1e-12 ? 0 : y };
      }
    }
    return fail("Can't Solve");
  }

  // ---------------------------------------------------------------- polynomials and linear systems
  function quadratic(a, b, c) {
    if (a.n === 0) fail(MATH);
    const D = rSub(rMul(b, b), rMul(int(4), rMul(a, c))), t = rMul(int(2), a), m = rDiv(rNeg(b), t);
    if (D.n === 0) return [m];
    const s = rDiv(rSqrt(abs(D)), t);
    return D.n > 0 ? [rAdd(m, s), rSub(m, s)] : [new C(m, s), new C(m, rNeg(s))];
  }
  function cubic(a, b, c, d) {
    if (a.n === 0) fail(MATH);
    const f = (x) => ((a.n * x + b.n) * x + c.n) * x + d.n;
    const bound = 1 + Math.max(Math.abs(b.n), Math.abs(c.n), Math.abs(d.n)) / Math.abs(a.n);
    let lo = -bound, hi = bound;
    const up = a.n > 0;
    for (let i = 0; i < 2000 && lo < hi; i++) { const m = (lo + hi) / 2; if (m === lo || m === hi) break; if ((f(m) > 0) === up) hi = m; else lo = m; }
    let root = new R(Math.abs(f(lo)) < Math.abs(f(hi)) ? lo : hi);
    // A rational root keeps the other two exact
    const coef = [a, b, c, d].map((v) => xAsRat(v.x));
    if (coef.every(Boolean)) {
      const den = coef.reduce((l, [, q]) => (l * q) / gcd(l, q), 1n);
      const lead = babs((coef[0][0] * den) / coef[0][1]);
      for (let q = 1n; q <= lead && q <= 20000n; q++) {
        if (lead % q) continue;
        const near = Math.round(root.n * Number(q));
        if (!Number.isSafeInteger(near)) break;
        for (const p of [near, near - 1, near + 1]) {
          const x = xRat(BigInt(p), q), r = fromX(x);
          if (rAdd(rMul(rAdd(rMul(rAdd(rMul(a, r), b), r), c), r), d).n === 0 && Math.abs(r.n - root.n) < 1e-3 * Math.max(1, Math.abs(root.n))) { root = r; q = lead; break; }
        }
      }
    }
    const p = rAdd(rMul(a, root), b), q = rAdd(rMul(p, root), c);
    const out = [root];
    for (const r of quadratic(a, p, q)) if (!(r instanceof R && Math.abs(r.n - root.n) <= 1e-12 * Math.max(1, Math.abs(root.n)))) out.push(r);
    return out;
  }
  // rows: n equations of n coefficients and a right-hand side
  function linear(rows) {
    const n = rows.length, m = rows.map((r) => r.slice());
    let rank = 0;
    for (let c = 0; c < n; c++) {
      let p = -1;
      for (let r = rank; r < n; r++) if (m[r][c].n !== 0 && (p < 0 || Math.abs(m[r][c].n) > Math.abs(m[p][c].n))) p = r;
      if (p < 0) continue;
      [m[rank], m[p]] = [m[p], m[rank]];
      m[rank] = m[rank].map((v, _, row) => rDiv(v, row[c]));
      for (let r = 0; r < n; r++) if (r !== rank && m[r][c].n !== 0) { const k = m[r][c]; m[r] = m[r].map((v, j) => rSub(v, rMul(k, m[rank][j]))); }
      rank++;
    }
    if (rank < n) fail(m.slice(rank).some((r) => r[n].n !== 0) ? 'No-Solution' : 'Infinite Sol');
    return m.map((r) => r[n]);
  }

  // ---------------------------------------------------------------- statistics
  // stat = { type: 1..8, data: [{x, y, f}] }; type 1 is single-variable
  function statValues(stat) {
    const D = stat.data, sum = (g) => D.reduce((s, d) => s + d.f.n * g(d.x.n, d.y.n), 0);
    const n = sum(() => 1);
    if (!D.length || n <= 0) fail(MATH);
    const o = { n, 'Σx': sum((x) => x), 'Σx²': sum((x) => x * x) };
    const spread = (s, sq) => { const v = sq - (s * s) / n; return v < 1e-14 * Math.abs(sq) ? 0 : v; };
    o['x̄'] = o['Σx'] / n;
    const sxx = spread(o['Σx'], o['Σx²']);
    o['σx'] = Math.sqrt(sxx / n); o.sx = Math.sqrt(sxx / (n - 1));
    const xs = D.map((d) => d.x.n);
    o.minX = Math.min(...xs); o.maxX = Math.max(...xs);
    if (stat.type === 1) {
      const sorted = D.filter((d) => d.f.n > 0).sort((a, b) => a.x.n - b.x.n);
      const at = (k) => { let c = 0; for (const d of sorted) { c += d.f.n; if (c > k) return d.x.n; } return sorted[sorted.length - 1].x.n; };
      const median = (from, len) => (at(from + Math.ceil(len / 2) - 1) + at(from + Math.floor(len / 2))) / 2;
      const half = Math.floor(n / 2);
      o.med = median(0, n);
      o.Q1 = half ? median(0, half) : o.med;
      o.Q3 = half ? median(n - half, half) : o.med;
      return o;
    }
    Object.assign(o, { 'Σy': sum((x, y) => y), 'Σy²': sum((x, y) => y * y), 'Σxy': sum((x, y) => x * y), 'Σx³': sum((x) => x ** 3), 'Σx²y': sum((x, y) => x * x * y), 'Σx⁴': sum((x) => x ** 4) });
    o['ȳ'] = o['Σy'] / n;
    const syy = spread(o['Σy'], o['Σy²']);
    o['σy'] = Math.sqrt(syy / n); o.sy = Math.sqrt(syy / (n - 1));
    const ys = D.map((d) => d.y.n);
    o.minY = Math.min(...ys); o.maxY = Math.max(...ys);
    return o;
  }
  function regression(stat) {
    const t = stat.type, D = stat.data;
    if (t === 1 || !D.length) fail(MATH);
    const ln = (v) => (v > 0 ? Math.log(v) : fail(MATH));
    if (t === 3) {
      const s = (g) => D.reduce((a, d) => a + d.f.n * g(d.x.n, d.y.n), 0), n = s(() => 1);
      const p = [1, 2, 3, 4].map((k) => s((x) => x ** k)), q = [0, 1, 2].map((k) => s((x, y) => y * x ** k));
      const [A, B, Cc] = linear([[n, p[0], p[1], q[0]], [p[0], p[1], p[2], q[1]], [p[1], p[2], p[3], q[2]]].map((r) => r.map((v) => new R(v)))).map((v) => v.n);
      return { A, B, C: Cc, y: (x) => A + B * x + Cc * x * x, xs: (y) => { const r = quadratic(new R(Cc), new R(B), new R(A - y)); if (r[0] instanceof C) fail(MATH); return r.map((v) => v.n); } };
    }
    const fx = { 4: ln, 7: ln, 8: (v) => (v ? 1 / v : fail(MATH)) }[t] || ((v) => v);
    const fy = { 5: ln, 6: ln, 7: ln }[t] || ((v) => v);
    let n = 0, u = 0, v = 0, uu = 0, uv = 0, vv = 0;
    for (const d of D) { const f = d.f.n, a = fx(d.x.n), b = fy(d.y.n); n += f; u += f * a; v += f * b; uu += f * a * a; uv += f * a * b; vv += f * b * b; }
    const su = n * uu - u * u, sv = n * vv - v * v, suv = n * uv - u * v;
    if (n < 2 || Math.abs(su) <= 1e-14 * n * uu) fail(MATH);
    const b = suv / su, a = (v - b * u) / n;
    const out = { A: t === 5 || t === 6 || t === 7 ? Math.exp(a) : a, B: t === 6 ? Math.exp(b) : b };
    out.r = sv > 0 ? suv / Math.sqrt(su * sv) : 0;
    out.y = (x) => { const w = a + b * fx(x); return t === 5 || t === 6 || t === 7 ? Math.exp(w) : w; };
    out.xs = (y) => { const w = (fy(y) - a) / b; return [t === 4 || t === 7 ? Math.exp(w) : t === 8 ? 1 / w : w]; };
    return out;
  }

  // ---------------------------------------------------------------- tables
  // Scientific constants, CODATA 2018, in the calculator's 01-40 order: [symbol, value, name]
  const CONSTANTS = [
    ['m⌄p', 1.67262192369e-27, 'proton mass'], ['m⌄n', 1.67492749804e-27, 'neutron mass'], ['m⌄e', 9.1093837015e-31, 'electron mass'], ['m⌄μ', 1.883531627e-28, 'muon mass'],
    ['a⌄0', 5.29177210903e-11, 'Bohr radius'], ['h', 6.62607015e-34, 'Planck'], ['μ⌄N', 5.0507837461e-27, 'nuclear magn.'], ['μ⌄B', 9.2740100783e-24, 'Bohr magneton'],
    ['ℏ', 1.054571817e-34, 'h/2π'], ['α', 7.2973525693e-3, 'fine-structure'], ['r⌄e', 2.8179403262e-15, 'e- radius'], ['λ⌄c', 2.42631023867e-12, 'Compton wl.'],
    ['γ⌄p', 2.6752218744e8, 'p gyromagn.'], ['λ⌄c⌄p', 1.32140985539e-15, 'p Compton wl.'], ['λ⌄c⌄n', 1.31959090581e-15, 'n Compton wl.'], ['R⌄∞', 10973731.56816, 'Rydberg'],
    ['u', 1.6605390666e-27, 'atomic mass u'], ['μ⌄p', 1.41060679736e-26, 'p magn. mom.'], ['μ⌄e', -9.2847647043e-24, 'e magn. mom.'], ['μ⌄n', -9.6623651e-27, 'n magn. mom.'],
    ['μ⌄μ', -4.4904483e-26, 'μ magn. mom.'], ['F', 96485.33212, 'Faraday'], ['e', 1.602176634e-19, 'elem. charge'], ['N⌄A', 6.02214076e23, 'Avogadro'],
    ['k', 1.380649e-23, 'Boltzmann'], ['V⌄m', 0.02271095464, 'molar volume'], ['R', 8.314462618, 'gas constant'], ['C⌄0', 299792458, 'light speed'],
    ['C⌄1', 3.741771852e-16, '1st radiation'], ['C⌄2', 0.01438776877, '2nd radiation'], ['σ', 5.670374419e-8, 'Stefan-Boltz.'], ['ε⌄0', 8.8541878128e-12, 'permittivity'],
    ['μ⌄0', 1.25663706212e-6, 'permeability'], ['Φ⌄0', 2.067833848e-15, 'flux quantum'], ['g', 9.80665, 'std gravity'], ['G⌄0', 7.748091729e-5, 'conductance'],
    ['Z⌄0', 376.730313668, 'vac. impedance'], ['t', 273.15, '0 °C in K'], ['G', 6.6743e-11, 'gravitation'], ['a⌄t⌄m', 101325, 'atmosphere'],
  ];
  // Conversion pairs [from, to, factor]; each gives two numbered commands, 01-40
  const PAIRS = [
    ['in', 'cm', '2.54'], ['ft', 'm', '0.3048'], ['yd', 'm', '0.9144'], ['mile', 'km', '1.609344'], ['nmile', 'm', '1852'],
    ['acre', 'm²', '4046.856'], ['galUS', 'L', '3.785412'], ['galUK', 'L', '4.54609'], ['pc', 'km', '30856780000000'], ['km/h', 'm/s', null],
    ['oz', 'g', '28.34952'], ['lb', 'kg', '0.45359237'], ['atm', 'Pa', '101325'], ['mmHg', 'Pa', '133.3224'], ['hp', 'kW', '0.7457'],
    ['kgf/cm²', 'Pa', '98066.5'], ['kgf·m', 'J', '9.80665'], ['lbf/in²', 'kPa', '6.894757'], ['°F', '°C', null], ['J', 'cal', null],
  ];
  const CONVERSIONS = [];
  for (const [a, b, k] of PAIRS) {
    const f = k ? decimal(k) : b === 'm/s' ? fromX(xRat(5n, 18n)) : b === 'cal' ? rDiv(ONE, decimal('4.1858')) : null;
    const F = fromX(xRat(5n, 9n)), T = int(32);
    CONVERSIONS.push([a + '►' + b, f ? (v) => rMul(v, f) : (v) => rMul(rSub(v, T), F)]);
    CONVERSIONS.push([b + '►' + a, f ? (v) => rDiv(v, f) : (v) => rAdd(rDiv(v, F), T)]);
  }

  function decimal(str, exp = 0) {
    if (!/^(\d+\.?\d*|\.\d+)$/.test(str)) fail(SYNTAX);
    const [a, b = ''] = str.split('.');
    const n = Number(`${a || '0'}.${b || '0'}e${exp}`), e = exp - b.length;
    if (Math.abs(e) > 45 || a.length + b.length > 45) return new R(n);
    const p = BigInt(a + b || '0');
    const x = e >= 0 ? xRat(p * 10n ** BigInt(e)) : xRat(p, 10n ** BigInt(-e));
    return x ? new R(n, x) : new R(n);
  }

  // ---------------------------------------------------------------- tokens
  // d: how the token looks (⌃ raises and ⌄ lowers the next character), k: its role
  const T = {};
  const def = (k, map) => { for (const [id, d] of Object.entries(map)) T[id] = { d: d === true ? id : d, k }; };
  for (const ch of '0123456789.') T[ch] = { d: ch, k: 'num' };
  for (const ch of 'ABCDEFXYM') T[ch] = { d: ch, k: 'var' };
  def('const', { 'π': true, e: true, i: true, Ans: true, 'Ran#': true });
  def('op', { '+': true, '-': true, '×': true, '÷': true, nPr: 'P', nCr: 'C', '∠': true, '•': true, and: true, or: true, xor: true, xnor: true });
  def('neg', { neg: '⁻' });
  def('punct', { '(': true, ')': true, ',': true, ':': true, '=': true });
  def('fn', {
    'sin(': true, 'cos(': true, 'tan(': true, 'asin(': 'sin⌃-⌃1(', 'acos(': 'cos⌃-⌃1(', 'atan(': 'tan⌃-⌃1(',
    'sinh(': true, 'cosh(': true, 'tanh(': true, 'asinh(': 'sinh⌃-⌃1(', 'acosh(': 'cosh⌃-⌃1(', 'atanh(': 'tanh⌃-⌃1(',
    'ln(': true, 'log(': true, 'abs(': 'Abs(', 'arg(': true, 'conjg(': 'Conjg(', 'pol(': 'Pol(', 'rec(': 'Rec(', 'rnd(': 'Rnd(', 'ranint(': 'RanInt#(',
    'not(': 'Not(', 'neg(': 'Neg(', 'det(': true, 'trn(': 'Trn(', 'P(': true, 'Q(': true, 'R(': true,
    'sqrt(': '√(', 'cbrt(': '⌃3√(', 'e^(': true, '10^(': true, 'int(': '∫(', 'ddx(': 'd/dx(', 'sum(': 'Σ(',
  });
  def('post', { '²': '⌃2', '³': '⌃3', '⁻¹': '⌃-⌃1', '!': true, '%': true, 'deg': '°', 'rad': '⌃r', 'gra': '⌃g', '►t': true, 'x̂': true, 'x̂1': true, 'x̂2': true, 'ŷ': true });
  def('dms', { '°': '°' });
  def('infix', { '^(': true, 'ˣ√(': '⌃x√(' });
  def('sciE', { 'ᴇ': '×⌄1⌄0' });
  def('slash', { '┘': true });
  def('base', { d: true, h: true, b: true, o: true });
  def('cmd', { '►r∠θ': true, '►a+bi': true, 'M+': true, 'M-': true });
  for (const ch of 'ABCDEFXYM') T['→' + ch] = { d: '→' + ch, k: 'cmd' };
  def('stat', { 'n': true, 'x̄': true, 'σx': true, 'sx': true, 'ȳ': true, 'σy': true, 'sy': true, 'Σx': true, 'Σx²': 'Σx⌃2', 'Σy': true, 'Σy²': 'Σy⌃2', 'Σxy': true, 'Σx³': 'Σx⌃3', 'Σx²y': 'Σx⌃2y', 'Σx⁴': 'Σx⌃4', minX: true, maxX: true, minY: true, maxY: true, Q1: true, med: true, Q3: true, rA: 'A', rB: 'B', rC: 'C', rr: 'r' });
  def('mat', { MatA: true, MatB: true, MatC: true, MatAns: true, VctA: true, VctB: true, VctC: true, VctAns: true });
  CONSTANTS.forEach(([d], i) => { T['k' + String(i + 1).padStart(2, '0')] = { d, k: 'const', v: i }; });
  CONVERSIONS.forEach(([d], i) => { T['cv' + String(i + 1).padStart(2, '0')] = { d: d.replace(/²/g, '⌃2'), k: 'post', v: i }; });

  // Templates: number of slots, in cursor order
  const SLOTS = { frac: 2, mixed: 3, sqrt: 1, cbrt: 1, root: 2, pow: 1, pow10: 1, powe: 1, sci: 1, logab: 2, abs: 1, int: 3, ddx: 2, sum: 3 };

  const mkRow = (items = [], parent = null) => { const r = { items, parent }; for (const n of items) n.row = r; return r; };
  const tok = (id) => ({ t: 'tok', id });
  function tpl(k, ...slots) {
    const n = { t: 'tpl', k, s: [] };
    for (let i = 0; i < SLOTS[k]; i++) n.s.push(mkRow(slots[i] || [], n));
    return n;
  }

  // ---------------------------------------------------------------- parser
  function parse(row, base = 0, start = 0, end = row.items.length) {
    const it = row.items;
    let i = start;
    const at = () => ({ row, i });
    const bad = () => fail(SYNTAX, at());
    const cur = () => (i < end ? it[i] : null);
    const id = () => { const n = cur(); return n && n.t === 'tok' ? n.id : null; };
    const kind = () => { const n = cur(); return !n ? null : n.t === 'tok' ? T[n.id].k : n.t === 'tpl' ? 'tpl' : bad(); };
    const node = (t, props, pos) => ({ t, at: pos || at(), ...props });
    const slot = (r) => parse(r, base);

    const binary = (ops, next) => () => {
      let a = next();
      while (ops.includes(id())) { const pos = at(), op = id(); i++; a = node('bin', { op, a, b: next() }, pos); }
      return a;
    };
    const starts = () => {
      const k = kind(), n = cur();
      return k === 'num' || k === 'var' || k === 'const' || k === 'fn' || k === 'stat' || k === 'mat' || k === 'base' || id() === '(' || (k === 'tpl' && n.k !== 'pow' && n.k !== 'sci');
    };
    const prefix = () => {
      if (kind() === 'neg' || id() === '-') { const pos = at(); i++; return node('neg', { a: prefix() }, pos); }
      return fraction();
    };
    const fraction = () => {
      const a = postfix();
      if (kind() !== 'slash') return a;
      const pos = at(); i++;
      const b = postfix();
      if (kind() !== 'slash') return node('bin', { op: '÷', a, b }, pos);
      i++;
      return node('tpl', { k: 'mixed', s: [a, b, postfix()] }, pos);
    };
    const juxtaposed = () => {
      let a = prefix();
      while (starts()) { const pos = at(); a = node('bin', { op: '×', a, b: fraction() }, pos); }
      return a;
    };
    const expr = binary(['or', 'xor', 'xnor'], binary(['and'], binary(['+', '-'], binary(['×', '÷'], binary(['•'], binary(['nPr', 'nCr', '∠'], juxtaposed))))));

    const postfix = () => {
      let a = primary();
      for (;;) {
        const k = kind(), n = cur(), pos = at();
        if (k === 'post') { i++; a = node('post', { op: n.id, a }, pos); }
        else if (k === 'tpl' && n.k === 'pow') { i++; a = node('pow', { a, b: slot(n.s[0]) }, pos); }
        else if (k === 'infix') { i++; const b = expr(); close(); a = n.id === '^(' ? node('pow', { a, b }, pos) : node('tpl', { k: 'root', s: [a, b] }, pos); }
        else return a;
      }
    };
    const close = () => { if (id() === ')') i++; else if (i < end) bad(); };
    const digits = (hex) => { let s = ''; while (kind() === 'num' || (hex && 'ABCDEF'.includes(id()))) s += it[i++].id; return s; };

    const number = () => {
      const pos = at();
      if (base) {
        let b = base;
        if (kind() === 'base') { b = { d: 10, h: 16, b: 2, o: 8 }[id()]; i++; }
        const s = digits(b === 16);
        if (!s || s.includes('.') || [...s].some((ch) => parseInt(ch, 16) >= b)) fail(SYNTAX, pos);
        return node('num', { v: new R(wrap(BigInt((b === 16 ? '0x' : b === 8 ? '0o' : b === 2 ? '0b' : '') + s), b)) }, pos);
      }
      const s = digits();
      let exp = 0;
      if (kind() === 'tpl' && cur().k === 'sci') {
        const e = parse(cur().s[0]), v = evaluate(e, { exact: true, vars: {}, ang: 'D' });
        if (!isInt(v) || Math.abs(v.n) > 999) fail(MATH, pos);
        exp = v.n; i++;
      } else if (kind() === 'sciE') {
        i++;
        let sign = 1;
        if (kind() === 'neg' || id() === '-') { sign = -1; i++; }
        const e = digits();
        if (!/^\d{1,3}$/.test(e)) bad();
        exp = sign * Number(e);
      }
      let v;
      try { v = decimal(s, exp); } catch (e) { e.at = e.at || pos; throw e; }
      if (kind() !== 'dms') return node('num', { v }, pos);
      i++;
      for (const k of [60, 3600]) {
        if (kind() !== 'num') break;
        const m = decimal(digits());
        if (kind() !== 'dms') bad();
        i++;
        v = rAdd(v, rDiv(m, int(k)));
      }
      return node('num', { v: new R(v.n, v.x, true) }, pos);
    };

    const primary = () => {
      const k = kind(), n = cur(), pos = at();
      if (k === 'num' || k === 'base' || (base && k === 'var' && base === 16 && 'ABCDEF'.includes(n.id))) return number();
      if (k === 'var' || k === 'stat' || k === 'mat') { i++; return node(k, { id: n.id }, pos); }
      if (k === 'const') { i++; return node('const', { id: n.id }, pos); }
      if (n && n.t === 'tok' && n.id === '(') { i++; const a = expr(); close(); return a; }
      if (k === 'fn') {
        i++;
        const args = [expr()];
        while (id() === ',') { i++; args.push(expr()); }
        close();
        const alias = { 'sqrt(': 'sqrt', 'cbrt(': 'cbrt', 'e^(': 'powe', '10^(': 'pow10', 'int(': 'int', 'ddx(': 'ddx', 'sum(': 'sum' }[n.id];
        const want = alias ? SLOTS[alias] : { 'pol(': 2, 'rec(': 2, 'ranint(': 2 }[n.id] || 1;
        if (args.length !== want && !(n.id === 'log(' && args.length === 2)) fail(SYNTAX, pos);
        if (alias) return node('tpl', { k: alias, s: args }, pos);
        if (n.id === 'log(' && args.length === 2) return node('tpl', { k: 'logab', s: args }, pos);
        return node('fn', { id: n.id, s: args }, pos);
      }
      if (k === 'tpl' && n.k !== 'pow' && n.k !== 'sci') { i++; return node('tpl', { k: n.k, s: n.s.map(slot) }, pos); }
      return bad();
    };

    const out = expr();
    if (i < end) bad();
    return out;
  }

  // Two's complement: 32 bits, or 16 for binary
  function wrap(v, base) {
    const bits = base === 2 ? 16n : 32n, top = 1n << bits;
    if (base === 10) { if (v > 2147483648n) fail(MATH); return Number(v); }
    if (v >= top) fail(MATH);
    return Number(v >= top / 2n ? v - top : v);
  }

  // ---------------------------------------------------------------- evaluator
  const usesX = (n) => !!n && typeof n === 'object' && ((n.t === 'var' && n.id === 'X') || [n.a, n.b, ...(n.s || [])].some(usesX));
  function evaluate(n, c) {
    try {
      return c.base ? evalBase(n, c) : evalNode(n, c);
    } catch (e) {
      if (e instanceof CalcError && !e.at) e.at = n.at;
      throw e;
    }
  }
  const strip = (v, c) => (!c.exact && v instanceof R && v.x ? new R(v.n) : v);
  const real = (v) => (v instanceof R ? v : fail(MATH));
  // f(x) as a plain number function for the numeric methods
  function fnOf(node, c) {
    const inner = { ...c, exact: false, vars: { ...c.vars } };
    return (x) => { inner.vars.X = new R(x); return real(evaluate(node, inner)).n; };
  }

  function evalNode(n, c) {
    const ev = (m) => evaluate(m, c);
    switch (n.t) {
      case 'num': return strip(n.v, c);
      case 'var': return strip(c.vars[n.id] || ZERO, c);
      case 'neg': return neg(ev(n.a));
      case 'mat': return c.mats[n.id] || fail(DIM);
      case 'stat': return statToken(n.id, c);
      case 'const': {
        if (n.id === 'π') return strip(PI, c);
        if (n.id === 'e') return new R(Math.E);
        if (n.id === 'i') return c.mode === 'CMPLX' ? new C(ZERO, ONE) : fail(SYNTAX);
        if (n.id === 'Ans') return strip(c.ans || ZERO, c);
        if (n.id === 'Ran#') return fromX(xRat(BigInt(Math.floor(Math.random() * 1000)), 1000n));
        return new R(CONSTANTS[T[n.id].v][1]);
      }
      case 'bin': {
        const a = ev(n.a), b = ev(n.b);
        switch (n.op) {
          case '+': return add(a, b);
          case '-': return sub(a, b);
          case '×': return mul(a, b);
          case '÷': return div(a, b);
          case '•': return dot(a, b);
          case 'nPr': return perm(real(a), real(b), false);
          case 'nCr': return perm(real(a), real(b), true);
          case '∠': { if (c.mode !== 'CMPLX') fail(SYNTAX); const [s, k] = sincos(real(b), c); return cplx(rMul(real(a), k), rMul(a, s)); }
        }
        return fail(SYNTAX);
      }
      case 'pow': {
        // A constant exponent stays exact so that X^(1/3) accepts negative X
        const e = c.exact || usesX(n.b) ? ev(n.b) : (n.k ||= evaluate(n.b, { ...c, exact: true }));
        return pow(ev(n.a), e);
      }
      case 'post': return postOp(n.op, ev(n.a), c);
      case 'fn': return callFn(n.id, n.s.map(ev), c);
      case 'tpl': return template(n, c, ev);
    }
    return fail(SYNTAX);
  }

  function postOp(op, a, c) {
    if (op === '²') return mul2(a);
    if (op === '³') return pow(a, int(3));
    if (op === '⁻¹') return inverse(a);
    real(a);
    if (op === '!') return fact(a);
    if (op === '%') return rDiv(a, int(100));
    const unit = { deg: 'D', rad: 'R', gra: 'G' }[op];
    if (unit) return unit === c.ang ? a : rDiv(rMul(a, HALF[c.ang]), HALF[unit]);
    if (op === '►t') { const s = statValues(c.stat); if (!s['σx']) fail(MATH); return new R((a.n - s['x̄']) / s['σx']); }
    if (op === 'ŷ') return new R(regression(c.stat).y(a.n));
    if (op.startsWith('x̂')) { const r = regression(c.stat).xs(a.n); return new R(r[op.endsWith('2') ? r.length - 1 : 0]); }
    return CONVERSIONS[T[op].v][1](a);
  }
  const mul2 = (a) => (a instanceof V ? dot(a, a) : mul(a, a));

  function statToken(id, c) {
    if (!c.stat) fail(SYNTAX);
    if (/^r[ABCr]$/.test(id)) { const v = regression(c.stat)[id[1]]; return v === undefined ? fail(SYNTAX) : new R(v); }
    const v = statValues(c.stat)[id];
    if (v === undefined) fail(SYNTAX);
    return new R(v);
  }

  function callFn(id, a, c) {
    const v = a[0], name = id.slice(0, -1);
    switch (name) {
      case 'det': return det(v);
      case 'trn': return trn(v);
      case 'abs': return abs(v);
      case 'arg': { scalars(v); const [re, im] = parts(v); return atan2(im, re, c); }
      case 'conjg': { scalars(v); const [re, im] = parts(v); return cplx(re, rNeg(im)); }
    }
    a.forEach(real);
    const n = v.n;
    switch (name) {
      case 'sin': return sincos(v, c)[0];
      case 'cos': return sincos(v, c)[1];
      case 'tan': { const [s, k] = sincos(v, c); return rDiv(s, k); }
      case 'asin': case 'acos': case 'atan': return arc(name.slice(1), v, c);
      case 'sinh': return new R(Math.sinh(n));
      case 'cosh': return new R(Math.cosh(n));
      case 'tanh': return new R(Math.tanh(n));
      case 'asinh': return new R(Math.asinh(n));
      case 'acosh': return new R(Math.acosh(n));
      case 'atanh': return new R(Math.atanh(n));
      case 'ln': return n > 0 ? new R(Math.log(n)) : fail(MATH);
      case 'log': return logBase(int(10), v);
      case 'rnd': return c.round(v);
      case 'ranint': {
        if (!isInt(a[0]) || !isInt(a[1]) || a[0].n >= a[1].n || a[1].n - a[0].n >= 1e10) fail(ARG);
        return int(a[0].n + Math.floor(Math.random() * (a[1].n - a[0].n + 1)));
      }
      case 'pol': {
        const r = rSqrt(rAdd(rMul(a[0], a[0]), rMul(a[1], a[1]))), t = atan2(a[1], a[0], c);
        return Object.assign(new R(r.n, r.x), { pair: [['r', r], ['θ', t]] });
      }
      case 'rec': {
        if (n < 0) fail(MATH);
        const [s, k] = sincos(a[1], c), x = rMul(v, k), y = rMul(v, s);
        return Object.assign(new R(x.n, x.x), { pair: [['X', x], ['Y', y]] });
      }
      case 'P': return new R(normal(n));
      case 'Q': return new R(Math.abs(normal(n) - 0.5));
      case 'R': return new R(normal(-n));
    }
    return fail(SYNTAX);
  }

  function template(n, c, ev) {
    const s = n.s;
    switch (n.k) {
      case 'frac': return div(ev(s[0]), ev(s[1]));
      case 'mixed': {
        const w = real(ev(s[0])), f = rDiv(real(ev(s[1])), real(ev(s[2])));
        return w.n < 0 ? rSub(w, f) : rAdd(w, f);
      }
      case 'sqrt': {
        const v = real(ev(s[0]));
        return v.n < 0 && c.mode === 'CMPLX' ? new C(ZERO, rSqrt(rNeg(v))) : rSqrt(v);
      }
      case 'cbrt': { const v = real(ev(s[0])); const x = xRoot(v.x, 3); return x ? fromX(x) : new R(Math.cbrt(v.n)); }
      case 'root': {
        const k = c.exact || usesX(s[0]) ? ev(s[0]) : evaluate(s[0], { ...c, exact: true });
        return rRoot(real(k), real(ev(s[1])));
      }
      case 'powe': return new R(Math.exp(real(ev(s[0])).n));
      case 'pow10': return rPow(int(10), real(ev(s[0])));
      case 'abs': return abs(ev(s[0]));
      case 'logab': return logBase(real(ev(s[0])), real(ev(s[1])));
      case 'int': return new R(integrate(fnOf(s[0], c), real(ev(s[1])).n, real(ev(s[2])).n));
      case 'ddx': return new R(derive(fnOf(s[0], c), real(ev(s[1])).n));
      case 'sum': {
        const lo = ev(s[1]), hi = ev(s[2]);
        if (!isInt(lo) || !isInt(hi) || lo.n > hi.n || Math.abs(lo.n) >= 1e10 || Math.abs(hi.n) >= 1e10) fail(MATH);
        if (hi.n - lo.n > 1e6) fail('Time Out');
        const inner = { ...c, exact: c.exact && hi.n - lo.n <= 2000, vars: { ...c.vars } };
        let t = inner.exact ? ZERO : new R(0);
        for (let x = lo.n; x <= hi.n; x++) { inner.vars.X = inner.exact ? int(x) : new R(x); t = add(t, evaluate(s[0], inner)); }
        return t;
      }
    }
    return fail(SYNTAX);
  }

  function evalBase(n, c) {
    const lim = c.base === 2 ? 32768 : 2147483648;
    const out = (v) => { v = Math.trunc(v); if (v >= lim || v < -lim) fail(MATH); return new R(v === 0 ? 0 : v); };
    const ev = (m) => evaluate(m, c).n;
    if (n.t === 'num') return n.v.n === 2147483648 ? n.v : out(n.v.n); // allows -2147483648
    if (n.t === 'neg') return out(-ev(n.a));
    if (n.t === 'var') return out(real(c.vars[n.id] || ZERO).n);
    if (n.t === 'const' && n.id === 'Ans') return out(real(c.ans || ZERO).n);
    if (n.t === 'fn' && n.id === 'not(') return out(~ev(n.s[0]));
    if (n.t === 'fn' && n.id === 'neg(') return out(-ev(n.s[0]));
    if (n.t !== 'bin') fail(SYNTAX);
    const a = ev(n.a), b = ev(n.b);
    switch (n.op) {
      case '+': return out(a + b);
      case '-': return out(a - b);
      case '×': return out(a * b);
      case '÷': return b === 0 ? fail(MATH) : out(a / b);
      case 'and': return out(a & b);
      case 'or': return out(a | b);
      case 'xor': return out(a ^ b);
      case 'xnor': return out(~(a ^ b));
    }
    return fail(SYNTAX);
  }

  // ---------------------------------------------------------------- formatting
  // Decimal digits of |n| rounded half-up to `d` significant figures
  function sig(n, d) {
    const [m, e] = Math.abs(n).toExponential(14).split('e');
    let exp = Number(e);
    const all = m.replace('.', '');
    if (d >= 15) return { s: all.padEnd(d, '0'), exp };
    if (d <= 0) return d === 0 && all[0] >= '5' ? { s: '1', exp: exp + 1 } : { s: '', exp };
    let v = BigInt(all.slice(0, d) || '0');
    if (all[d] >= '5') v += 1n;
    let s = v.toString().padStart(d, '0');
    if (s.length > d) { exp += 1; s = s.slice(0, d); }
    return { s, exp };
  }
  const place = (s, point) => (point <= 0 ? '0.' + '0'.repeat(-point) + s : point >= s.length ? s.padEnd(point, '0') : s.slice(0, point) + '.' + s.slice(point));
  const trim = (s) => (s.includes('.') ? s.replace(/\.?0+$/, '') : s);
  // disp = { kind: 'Fix' | 'Sci' | 'Norm', n }. Returns { m: mantissa text, e: exponent or null }
  function format(n, disp) {
    const minus = n < 0 ? '-' : '';
    if (disp.kind === 'Sci') {
      const d = disp.n || 10;
      if (n === 0) return { m: d > 1 ? '0.' + '0'.repeat(d - 1) : '0', e: 0 };
      const { s, exp } = sig(n, d);
      return { m: minus + place(s, 1), e: exp };
    }
    if (n === 0) return { m: disp.kind === 'Fix' && disp.n ? '0.' + '0'.repeat(disp.n) : '0', e: null };
    const big = Math.abs(n) >= 1e10 || Math.abs(Number(n.toPrecision(10))) >= 1e10;
    if (disp.kind === 'Fix' && !big) {
      const e = Number(Math.abs(n).toExponential(14).split('e')[1]);
      const d = Math.min(e + 1 + disp.n, 10);
      const { s, exp } = sig(n, d);
      const point = exp + 1;
      let text = s ? place(s, point) : '0';
      let [a, b = ''] = text.split('.');
      b = b.slice(0, disp.n);
      if (d >= e + 1 + disp.n) b = b.padEnd(disp.n, '0');
      text = b ? `${a}.${b}` : a;
      return { m: (/[1-9]/.test(text) ? minus : '') + text, e: null };
    }
    const { s, exp } = sig(n, 10);
    const low = disp.kind === 'Norm' && disp.n === 2 ? -9 : -2;
    if (big || exp < low) return { m: minus + trim(place(s, 1)), e: exp };
    // Norm 2 keeps small numbers in decimal form, within 10 decimal places
    const keep = exp < 0 ? Math.max(1, Math.min(10, 11 + exp)) : 10;
    const r = sig(n, keep);
    return { m: minus + trim(place(r.s, r.exp + 1)), e: null };
  }
  // Engineering notation with the exponent fixed to `e3`
  function engineering(n, e3) {
    const { s, exp } = sig(n, 10);
    return { m: (n < 0 ? '-' : '') + trim(place(s, exp - e3 + 1)), e: e3 };
  }
  const engExp = (n) => (n === 0 ? 0 : Math.floor(sig(n, 10).exp / 3) * 3);
  function dms(n) {
    let t = Math.round(Math.abs(n) * 360000);
    const sec = (t % 6000) / 100; t = Math.floor(t / 6000);
    return `${n < 0 ? '-' : ''}${Math.floor(t / 60)}°${t % 60}'${trim(sec.toFixed(2))}"`;
  }

  const lit = (d) => ({ t: 'lit', d });
  function decimalItems({ m, e }) {
    const items = [lit(m.replace('-', '⁻'))];
    if (e !== null) items.push(tpl('sci', [lit(String(e))]));
    return items;
  }
  const fracItem = (a, b) => tpl('frac', [].concat(a), [].concat(b));
  function ratItems(p, q, mixed, linear) {
    const sign = p < 0n ? [lit('⁻')] : [], a = babs(p);
    if (q === 1n) return [...sign, lit(String(a))];
    const w = a / q, r = a % q;
    if (linear) return [...sign, lit(mixed && w ? `${w}┘${r}┘${q}` : `${a}┘${q}`)];
    return [...sign, mixed && w ? tpl('mixed', [lit(String(w))], [lit(String(r))], [lit(String(q))]) : fracItem(lit(String(a)), lit(String(q)))];
  }
  // Exact form as display items, or null when the calculator would show a decimal
  function exactItems(x, { mixed = false, linear = false } = {}) {
    if (!x) return null;
    const len = (b) => babs(b).toString().length;
    const r = xAsRat(x);
    if (r) {
      const [p, q] = r;
      if (q === 1n ? len(p) > 10 : len(p) + len(q) + 1 > 10) return null;
      return ratItems(p, q, mixed, linear);
    }
    if (linear) return null;
    if (x.length === 1 && x[0].k === 1 && x[0].r === 1n) {
      const { p, q } = x[0];
      if (len(p) + len(q) > 8) return null;
      if (q === 1n) return [lit((p < 0n ? '⁻' : '') + (babs(p) === 1n ? '' : babs(p)) + 'π')];
      return [...ratItems(p, q, false, false), lit('π')];
    }
    if (x.length > 2 || x.some((t) => t.k !== 0)) return null;
    const L = x.reduce((l, t) => (l * t.q) / gcd(l, t.q), 1n);
    const ts = x.map((t) => ({ c: (t.p * L) / t.q, r: t.r }));
    if (L >= 100n || ts.some((t) => babs(t.c) >= 1000n || (t.r > 1n && babs(t.c) >= 100n) || t.r >= 1000n)) return null;
    ts.sort((a, b) => (a.r === 1n ? -1 : b.r === 1n ? 1 : (b.c > 0n) - (a.c > 0n) || Number(b.r - a.r)));
    const out = [];
    ts.forEach((t, i) => {
      if (t.c < 0n) out.push(lit(i ? '-' : '⁻')); else if (i) out.push(lit('+'));
      const c = babs(t.c);
      if (c !== 1n || t.r === 1n) out.push(lit(String(c)));
      if (t.r > 1n) out.push(tpl('sqrt', [lit(String(t.r))]));
    });
    if (L === 1n) return out;
    if (ts.length === 1 && ts[0].c < 0n) return [out[0], fracItem(out.slice(1), lit(String(L)))];
    return [fracItem(out, lit(String(L)))];
  }
  function primeFactors(n) {
    const out = [];
    for (let d = 2; d * d <= n; d++) { let k = 0; while (n % d === 0) { n /= d; k++; } if (k) out.push([d, k]); }
    if (n > 1 || !out.length) out.push([n, 1]);
    return out;
  }
  function baseText(n, base) {
    if (base === 10) return String(n);
    const bits = base === 2 ? 16 : 32;
    return (n < 0 ? n + 2 ** bits : n).toString(base).toUpperCase();
  }

  // Plain-text form, for the clipboard and tests
  function text(items) {
    const slot = (r) => text(r.items);
    const wrapIt = (s) => (/^[\w.πθ√]*$/.test(s) ? s : `(${s})`);
    return items.map((n) => {
      if (n.t === 'lit') return n.d.replace(/⁻/g, '-').replace(/[⌃⌄]/g, '');
      if (n.t === 'tok') return T[n.id].d.replace(/⁻/g, '-').replace(/[⌃⌄]/g, '');
      const s = n.s.map(slot);
      switch (n.k) {
        case 'frac': return `${wrapIt(s[0])}/${wrapIt(s[1])}`;
        case 'mixed': return `${s[0]} ${s[1]}/${s[2]}`;
        case 'sqrt': return `√${wrapIt(s[0])}`;
        case 'cbrt': return `∛(${s[0]})`;
        case 'root': return `root(${s[0]},${s[1]})`;
        case 'pow': return `^${wrapIt(s[0])}`;
        case 'powe': return `e^${wrapIt(s[0])}`;
        case 'pow10': return `10^${wrapIt(s[0])}`;
        case 'sci': return `×10^${s[0]}`;
        default: return `${n.k}(${s.join(',')})`;
      }
    }).join('');
  }

  const api = {
    CalcError, fail, R, C, M, V, T, SLOTS, CONSTANTS, CONVERSIONS, ZERO, ONE, PI,
    int, fromX, xRat, decimal, add, sub, mul, div, rAdd, rSub, rMul, rDiv, rNeg, abs, atan2, parts, isInt,
    mkRow, tok, tpl, lit, parse, evaluate, fnOf, solve, quadratic, cubic, linear, statValues, regression,
    format, engineering, engExp, dms, decimalItems, exactItems, primeFactors, baseText, text, usesX,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
