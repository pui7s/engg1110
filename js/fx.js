'use strict';
/* 桃花源耕讀 —— 手感：水花、泥點、飛入行囊的收成、會爬的蟲，以及砍柴／拾石／釣魚三個小遊戲 */
const FX = (() => {
  const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const KIND = {
    water: { c: ['#5b9cc0', '#8cc3dc', '#d6eef6'], g: 900, v: 210, r: [2, 5], up: 180 },
    soil: { c: ['#6d4c30', '#8a6440', '#4c3522'], g: 1100, v: 240, r: [2, 6], up: 240 },
    seed: { c: ['#d8b25c', '#a87c34'], g: 900, v: 120, r: [2, 3.5], up: 160 },
    fert: { c: ['#4a3626', '#6e5238', '#7a9a50'], g: 800, v: 140, r: [2, 5], up: 130 },
    straw: { c: ['#d4ac5a', '#b0863e'], g: 520, v: 160, r: [2, 3], up: 150, l: 5 },
    weed: { c: ['#7f9a3c', '#a4b85a', '#6d4c30'], g: 800, v: 210, r: [2, 4], up: 230, l: 4 },
    squish: { c: ['#9cc04a', '#c9e07a', '#fff'], g: 300, v: 200, r: [2, 5], up: 40 },
    chip: { c: ['#e0b87a', '#b98448', '#8c6038'], g: 1000, v: 260, r: [2, 5], up: 220, l: 3 },
    dust: { c: ['rgba(120,100,76,.5)', 'rgba(160,140,110,.5)'], g: -20, v: 80, r: [6, 14], up: 20 },
    spark: { c: ['#f2c94c', '#fff3c4', '#e08a3c'], g: 160, v: 220, r: [2, 4.5], up: 80 },
    petal: { c: ['#f3a9b8', '#e87c98', '#fbd9de'], g: 90, v: 170, r: [3, 6], up: 120, l: 1.8 },
    frost: { c: ['#eaf6fc', '#bfe0f0', '#fff'], g: 60, v: 120, r: [2, 4], up: 40 }
  };
  let cv, top, low, lc, c, W = 0, H = 0, dpr = 1, parts = [], pops = [], flys = [], bugs = [], poly = null, bubbles = [], cur = null, mx = 0, my = 0, show = false, sw = 0, last = 0;
  const imgs = {};
  const img = src => imgs[src] || (imgs[src] = Object.assign(new Image(), { src }));
  function size() { dpr = Math.min(window.devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; for (const v of [cv, low]) { v.width = W * dpr; v.height = H * dpr; } }
  function burst(kind, x, y, n = 14) {
    const k = KIND[kind]; if (!k) return; if (reduce) n = Math.min(n, 4);
    for (let i = 0; i < n; i++) { const a = rnd(0, TAU), v = rnd(.2, 1) * k.v; parts.push({ x: x + rnd(-8, 8), y: y + rnd(-5, 5), vx: Math.cos(a) * v, vy: Math.sin(a) * v * .6 - rnd(.3, 1) * k.up, g: k.g, r: rnd(...k.r), l: k.l || 1, a: rnd(0, TAU), w: rnd(-9, 9), c: k.c[i % k.c.length], t: 0, d: rnd(.45, .95) }); }
  }
  const pop = (text, x, y, color = '#1f1c18') => pops.push({ text, x: Math.max(40, Math.min(W - 40, x)), y, color, t: 0, d: 1.25 });
  const float = (src, x, y, s = 40) => pops.push({ im: img(src), x, y, s, t: 0, d: 1.4 });
  function fly(src, x, y, el, n = 1, cb) {
    const b = el.getBoundingClientRect(), tx = b.left + b.width / 2, ty = b.top + b.height / 2; n = Math.min(n, 9);
    for (let i = 0; i < n; i++) flys.push({ im: img(src), x: x + rnd(-24, 24), y: y + rnd(-16, 16), tx, ty, t: -i * .07, d: .72, cx: rnd(-90, 90), el, cb: i === n - 1 ? cb : null });
  }
  function setBugs(list, fn) { // list: 每塊田的蟲數
    poly = fn; list.forEach((n, i) => { let have = bugs.filter(b => b.i === i); while (have.length > n) { bugs.splice(bugs.indexOf(have.pop()), 1); } while (have.length < n) { const b = { i, u: rnd(.15, .85), v: rnd(.3, .85), a: rnd(0, TAU), s: rnd(.05, .1), k: rnd(0, 9) }; bugs.push(b); have.push(b); } });
  }
  const bugPos = b => { const p = poly && poly(b.i); if (!p) return null; const l = (q, w, t) => [q[0] + (w[0] - q[0]) * t, q[1] + (w[1] - q[1]) * t]; return l(l(p[0], p[1], b.u), l(p[3], p[2], b.u), b.v); };
  function hitBug(x, y) { for (const b of bugs) { const p = bugPos(b); if (p && Math.hypot(p[0] - x, p[1] - y) < 24) { bugs.splice(bugs.indexOf(b), 1); burst('squish', p[0], p[1], 14); return b.i; } } return -1; }
  function drawBug(b, t) {
    const p = bugPos(b); if (!p) return; const s = Math.max(4.6, Math.min(8, W / 150)), dir = Math.cos(b.a) >= 0 ? 1 : -1; c.save(); c.translate(p[0], p[1]); c.scale(dir, 1);
    for (let k = 4; k >= 0; k--) { const y = -Math.abs(Math.sin(t * 5 + k * .9 + b.k)) * s * .55; c.fillStyle = k % 2 ? '#7fae34' : '#a6cc4c'; c.strokeStyle = '#33431a'; c.lineWidth = 1.2; c.beginPath(); c.arc(-k * s * .95 + s * 2, y - s * .4, s * .8, 0, TAU); c.fill(); c.stroke(); }
    const y = -Math.abs(Math.sin(t * 5 + b.k)) * s * .55 - s * .5; c.fillStyle = '#fff'; c.beginPath(); c.arc(s * 2.3, y - s * .2, s * .36, 0, TAU); c.fill(); c.fillStyle = '#1f1c18'; c.beginPath(); c.arc(s * 2.42, y - s * .2, s * .18, 0, TAU); c.fill(); c.beginPath(); c.moveTo(s * 2, y - s * .5); c.lineTo(s * 2.4, y - s * 1.3); c.stroke(); c.restore();
  }
  function loop(now) {
    requestAnimationFrame(loop); const t = now / 1000, dt = Math.min(.05, t - last || 0); last = t;
    for (const q of [top, lc]) { q.setTransform(dpr, 0, 0, dpr, 0, 0); q.clearRect(0, 0, W, H); }
    c = lc; // 蟲與田上的泡泡在下層，彈出的畫會蓋住牠們
    for (const b of bugs) { if (!reduce) { b.a += rnd(-2, 2) * dt; b.u += Math.cos(b.a) * b.s * dt * 1.4; b.v += Math.sin(b.a) * b.s * dt; if (b.u < .1 || b.u > .9) { b.a = Math.PI - b.a; b.u = Math.max(.1, Math.min(.9, b.u)); } if (b.v < .25 || b.v > .92) { b.a = -b.a; b.v = Math.max(.25, Math.min(.92, b.v)); } } drawBug(b, reduce ? 0 : t); }
    for (const b of bubbles) { // 田上的圖示泡泡：缺水、成熟
      const y = b.y - 8 + (reduce ? 0 : Math.sin(t * 3 + b.x) * 3), r = b.r; c.fillStyle = b.hot ? 'rgba(255,240,190,.96)' : 'rgba(248,243,228,.94)'; c.strokeStyle = b.hot ? '#ab3527' : 'rgba(31,28,24,.55)'; c.lineWidth = b.hot ? 2 : 1.3;
      c.beginPath(); c.moveTo(b.x - 5, y + r - 2); c.lineTo(b.x, y + r + 6); c.lineTo(b.x + 5, y + r - 2); c.fill(); c.stroke(); c.beginPath(); c.arc(b.x, y, r, 0, TAU); c.fill(); c.stroke(); const im = img(b.src); if (im.complete && im.naturalWidth) c.drawImage(im, b.x - r * .74, y - r * .74, r * 1.48, r * 1.48);
    }
    c = top;
    parts = parts.filter(p => (p.t += dt) < p.d);
    for (const p of parts) { p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.w * dt; c.globalAlpha = 1 - (p.t / p.d) ** 2; c.fillStyle = p.c; c.save(); c.translate(p.x, p.y); c.rotate(p.a); c.beginPath(); c.ellipse(0, 0, p.r * p.l * .8, p.r * .8, 0, 0, TAU); c.fill(); c.restore(); }
    pops = pops.filter(p => (p.t += dt) < p.d);
    for (const p of pops) { const f = p.t / p.d, y = p.y - 46 * (1 - (1 - f) ** 3), z = f < .12 ? .5 + f * 5 : 1.1 - Math.min(.1, (f - .12)); c.globalAlpha = f > .7 ? (1 - f) / .3 : 1; if (p.im) { if (p.im.complete && p.im.naturalWidth) c.drawImage(p.im, p.x - p.s * z / 2, y - p.s * z / 2, p.s * z, p.s * z); } else { c.font = `700 ${Math.round(21 * z)}px 'LXGW WenKai TC','Kaiti TC',serif`; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = 'rgba(248,243,228,.95)'; c.strokeText(p.text, p.x, y); c.fillStyle = p.color; c.fillText(p.text, p.x, y); } }
    c.globalAlpha = 1;
    flys = flys.filter(f => { f.t += dt; if (f.t < f.d) return true; f.el.classList.remove('bump'); void f.el.offsetWidth; f.el.classList.add('bump'); if (f.cb) f.cb(); return false; });
    for (const f of flys) { const q = Math.max(0, f.t / f.d), e = q * q * (3 - 2 * q), x = f.x + (f.tx - f.x) * e + f.cx * Math.sin(q * Math.PI), y = f.y + (f.ty - f.y) * e - 60 * Math.sin(q * Math.PI), s = 38 - 14 * e; if (f.im.complete && f.im.naturalWidth) c.drawImage(f.im, x - s / 2, y - s / 2, s, s); }
    if (cur && show) { sw = Math.max(0, sw - dt * 4.5); const im = img(cur); c.save(); c.translate(mx + 16, my - 8); c.rotate(-Math.sin(sw * Math.PI) * .9); if (im.complete && im.naturalWidth) c.drawImage(im, -14, -32, 46, 46); c.restore(); }
  }
  return {
    init(canvas, under) { cv = canvas; low = under; top = c = cv.getContext('2d'); lc = low.getContext('2d'); size(); addEventListener('resize', size); requestAnimationFrame(loop); },
    burst, pop, float, fly, setBugs, hitBug, reduce,
    bugAt: i => { const b = bugs.find(q => q.i === i); return b ? bugPos(b) : null; },
    setBubbles(l) { bubbles = l; }, cursor(src) { cur = src; }, move(x, y, on) { mx = x; my = y; show = on; }, swing() { sw = 1; }
  };
})();

/* ---------- 小遊戲：一張 320×230 的小畫 ---------- */
const Mini = (() => {
  const TAU = Math.PI * 2, W = 320, H = 230, P = Scene.P; let act = null;
  const imgs = {}, im = (t, i) => { const k = t + i; return imgs[k] || (imgs[k] = Object.assign(new Image(), { src: Art.icon(t, i, 96) })); };
  const put = (c, m, x, y, s, a = 0) => { if (!m.complete || !m.naturalWidth) return; c.save(); c.translate(x, y); c.rotate(a); c.drawImage(m, -s / 2, -s / 2, s, s); c.restore(); };
  const wash = (c, a, b) => { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, W, H); };
  const tally = (c, n, tot, t, i) => { for (let k = 0; k < tot; k++) { c.globalAlpha = k < n ? 1 : .22; put(c, im(t, i), 24 + k * 27, 22, 25); } c.globalAlpha = 1; };
  const GAMES = {
    // 砍柴：斧子落在綠帶裏，一劈兩半
    wood() {
      let hits = 0, n = 0, split = 0, x = 0, good = 0, w = 78, cx = 160;
      return { len: 5, draw(c, t, dt) {
        wash(c, '#d8dcc8', '#c8c09a'); for (let k = 0; k < 6; k++) { c.fillStyle = `rgba(66,88,72,${.16 + (k % 3) * .06})`; c.beginPath(); c.moveTo(k * 62 - 20, 150); c.lineTo(k * 62 + 14, 30 + (k % 2) * 24); c.lineTo(k * 62 + 48, 150); c.fill(); }
        c.fillStyle = '#9c7a4e'; c.fillRect(0, 168, W, 62); c.fillStyle = '#7a5634'; c.beginPath(); c.ellipse(160, 172, 52, 15, 0, 0, TAU); c.fill(); c.fillStyle = '#dcb984'; c.beginPath(); c.ellipse(160, 165, 50, 13, 0, 0, TAU); c.fill(); c.strokeStyle = '#7a5634'; for (const r of [36, 22, 9]) { c.beginPath(); c.ellipse(160, 165, r, r * .26, 0, 0, TAU); c.stroke(); }
        split = Math.max(0, split - dt * 2.2); const d = split > 0 && good ? (1 - split) * 70 + 8 : 0;
        for (const s of [-1, 1]) { c.save(); c.translate(160 + s * d, 162 + (d ? d * .12 : 0)); c.rotate(s * d * .014); c.fillStyle = s < 0 ? '#8c6038' : '#a5744a'; c.fillRect(s < 0 ? -20 : 0, -52, 20, 52); c.fillStyle = '#ecd0a0'; c.fillRect(s < 0 ? -20 : 0, -56, 20, 8); if (d) c.fillRect(s < 0 ? -5 : 0, -52, 5, 52); c.strokeStyle = '#33261a'; c.lineWidth = 1.6; c.strokeRect(s < 0 ? -20 : 0, -56, 20, 56); c.restore(); }
        put(c, im('tool', 'axe'), 188, split > .5 ? 100 : 74, 74, split > .5 ? -.75 : .25);
        const sp = 1.7 + n * .32; if (split <= 0) x = (Math.sin(t * sp * 1.35) * .5 + .5) * 260 + 30;
        c.fillStyle = 'rgba(248,243,228,.95)'; c.fillRect(28, 196, 264, 18); c.fillStyle = '#6f9f62'; c.fillRect(cx - w / 2, 196, w, 18); c.fillStyle = '#e2b13c'; c.fillRect(cx - 8, 196, 16, 18); c.strokeStyle = '#1f1c18'; c.lineWidth = 1.6; c.strokeRect(28, 196, 264, 18); c.fillStyle = '#ab3527'; c.beginPath(); c.moveTo(x, 200); c.lineTo(x - 8, 186); c.lineTo(x + 8, 186); c.fill(); c.fillRect(x - 1.5, 196, 3, 18); tally(c, 2 + (hits >> 1), 7, 'res', 'wood'); },
        tap() { if (split > 0) return null; const off = Math.abs(x - cx); good = off < w / 2; split = 1; n++; const g = off < 9 ? 2 : good ? 1 : 0; hits += g; w = Math.max(44, w - 7); cx = 90 + Math.random() * 140; return { fx: good ? 'chip' : 'dust', x: 160, y: 140, text: g === 2 ? '好！' : g ? '' : '偏了', end: n >= 5 }; },
        done: () => 2 + (hits >> 1) };
    },
    // 拾石：溪裏的石頭順水而下，點中就撈起；別碰到蟹
    stone() {
      let got = 0, tm = 0, next = 0; const L = [];
      return { draw(c, t, dt) {
        wash(c, '#a4c6cc', '#6c9eac'); c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = 2; for (let k = 0; k < 9; k++) { const y = 52 + k * 20, x = (t * 60 + k * 83) % 400 - 50; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 16, y - 5, x + 36, y); c.stroke(); } c.fillStyle = '#b9a478'; c.beginPath(); c.moveTo(0, 230); c.lineTo(0, 212); c.quadraticCurveTo(160, 196, 320, 216); c.lineTo(320, 230); c.fill();
        tm += dt; next -= dt; if (next <= 0 && tm < 6.6) { L.push({ x: -26, y: 62 + Math.random() * 126, v: 74 + Math.random() * 60 + tm * 7, crab: Math.random() < .24, k: Math.random() * 9 }); next = .42 + Math.random() * .22; }
        for (const s of L) { s.x += s.v * dt; const y = s.y + Math.sin(t * 3 + s.k) * 4; s.py = y; if (s.crab) { c.save(); c.translate(s.x, y); c.strokeStyle = '#6b1f16'; c.lineWidth = 2.6; for (const d of [-1, 1]) { for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(d * 11, k * 4 - 2); c.lineTo(d * 21, k * 6 - 4 + Math.sin(t * 12 + k) * 3); c.stroke(); } c.beginPath(); c.moveTo(d * 10, -5); c.lineTo(d * 18, -15); c.stroke(); c.fillStyle = '#c8492f'; c.beginPath(); c.arc(d * 19, -17, 6, 0, TAU); c.fill(); c.stroke(); } c.beginPath(); c.ellipse(0, 0, 15, 11, 0, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(-5, -6, 3.4, 0, TAU); c.arc(5, -6, 3.4, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(-5, -6, 1.6, 0, TAU); c.arc(5, -6, 1.6, 0, TAU); c.fill(); c.restore(); } else { c.fillStyle = '#8f8d86'; c.strokeStyle = '#2b2824'; c.lineWidth = 2.2; c.beginPath(); c.ellipse(s.x, y, 21, 15, .15, 0, TAU); c.fill(); c.stroke(); c.strokeStyle = 'rgba(255,255,255,.65)'; c.beginPath(); c.arc(s.x - 5, y - 3, 9, 3.4, 4.6); c.stroke(); } }
        for (let k = L.length - 1; k >= 0; k--) if (L[k].x > 350) L.splice(k, 1); tally(c, got, 5, 'res', 'stone'); c.fillStyle = 'rgba(31,28,24,.25)'; c.fillRect(232, 16, 74, 8); c.fillStyle = '#ab3527'; c.fillRect(232, 16, 74 * Math.max(0, 1 - tm / 7), 8); return tm > 7 || got >= 5; },
        tap(x, y) { let b = null, bd = 34; for (const s of L) { const d = Math.hypot(s.x - x, s.py - y); if (d < bd) { bd = d; b = s; } } if (!b) return { fx: 'water', x, y }; L.splice(L.indexOf(b), 1); if (b.crab) { got = Math.max(0, got - 1); return { fx: 'spark', x, y, text: '夾手！' }; } got++; return { fx: 'water', x, y, end: got >= 5 }; },
        key() { const s = L.filter(q => !q.crab).sort((a, b) => b.x - a.x)[0]; return s ? [s.x, s.py] : [160, 120]; }, done: () => Math.max(1, got) };
    },
    // 釣魚：浮標沉下去的一刻提竿
    fish() {
      let got = 0, cast = 0, st = 'wait', at = 1 + Math.random() * 1.6, tm = 0, nib = .5;
      const nextCast = () => { cast++; st = 'wait'; tm = 0; at = .9 + Math.random() * 1.9; nib = at * (.3 + Math.random() * .3); };
      return { draw(c, t, dt) {
        wash(c, '#e8d8c4', '#86b0b8'); c.fillStyle = 'rgba(94,116,120,.4)'; c.beginPath(); c.moveTo(0, 92); c.quadraticCurveTo(60, 40, 120, 84); c.quadraticCurveTo(200, 30, 320, 90); c.lineTo(320, 96); c.lineTo(0, 96); c.fill(); c.fillStyle = 'rgba(92,142,154,.85)'; c.fillRect(0, 94, W, 136);
        c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1.6; for (let k = 0; k < 7; k++) { const x = (k * 71 + t * 9) % 360 - 20, y = 108 + k * 17; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 26, y); c.stroke(); }
        tm += dt; let dip = Math.sin(t * 2.4) * 2; if (st === 'wait') { if (tm > nib && tm < nib + .16) dip += 5; if (tm > at) { st = 'bite'; tm = 0; } } else if (st === 'bite') { dip = 19; if (tm > .72) { st = 'miss'; tm = 0; } } else if (tm > .85) { if (cast >= 3) return true; nextCast(); }
        const fx = 196, fy = 150 + dip; c.fillStyle = 'rgba(28,52,62,.4)'; if (st === 'wait') { const q = Math.min(1, tm / at); c.beginPath(); c.ellipse(320 - q * 112, 178 + Math.sin(t * 3) * 4, 22, 8, 0, 0, TAU); c.fill(); }
        c.strokeStyle = '#6e5426'; c.lineWidth = 5; c.lineCap = 'round'; const up = st === 'got' ? -34 : 0; c.beginPath(); c.moveTo(-6, 226); c.quadraticCurveTo(60, 110, 170, 48 + up); c.stroke(); c.strokeStyle = 'rgba(31,28,24,.7)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(170, 48 + up); c.lineTo(fx, st === 'got' ? 74 : fy - 8); c.stroke();
        if (st === 'got') put(c, im('res', 'fish'), fx, 96 - tm * 16, 62, -1.1 + Math.sin(t * 22) * .25); else { c.fillStyle = '#ab3527'; c.beginPath(); c.arc(fx, fy, 9, Math.PI, 0); c.fill(); c.fillStyle = '#fff8ea'; c.beginPath(); c.arc(fx, fy, 9, 0, Math.PI); c.fill(); if (st === 'bite') { c.fillStyle = 'rgba(92,142,154,.75)'; c.fillRect(fx - 14, 160, 28, 22); c.strokeStyle = '#fff'; c.lineWidth = 2.4; for (const r of [16, 27]) { c.beginPath(); c.ellipse(fx, 160, r + tm * 14, (r + tm * 14) * .3, 0, 0, TAU); c.stroke(); } c.fillStyle = '#ab3527'; c.font = "700 44px 'LXGW WenKai TC',serif"; c.textAlign = 'center'; c.fillText('!', fx, 134); } }
        tally(c, got, 4, 'res', 'fish'); return false; },
        tap() { if (st === 'bite') { st = 'got'; tm = 0; got++; return { fx: 'water', x: 196, y: 156 }; } if (st === 'wait') { st = 'miss'; tm = 0; return { fx: 'water', x: 196, y: 156, text: '早了' }; } return null; }, done: () => got };
    }
  };
  function open(kind, host, cb) {
    if (act) return; const g = GAMES[kind](), box = document.createElement('div'); box.className = 'mini'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', { wood: '砍柴', stone: '拾石', fish: '釣魚' }[kind]);
    box.innerHTML = `<div class="mini-card"><canvas tabindex="0" aria-label="${{ wood: '紅針走到綠帶時點一下', stone: '點順流而下的石頭，避開螃蟹', fish: '浮標沉下去時點一下' }[kind]}"></canvas><p>${{ wood: '紅針到綠帶，劈！', stone: '撈石頭，別碰蟹', fish: '浮標一沉，提竿！' }[kind]}</p></div>`; host.appendChild(box);
    const cv = box.querySelector('canvas'), c = cv.getContext('2d'), k = Math.min(2, window.devicePixelRatio || 1) * 1.6; cv.width = W * k; cv.height = H * k; cv.focus({ preventScroll: true });
    let last = performance.now(), t = 0, over = false; const self = act = { kind };
    const finish = () => { if (over) return; over = true; setTimeout(() => { box.remove(); if (act === self) act = null; cb(g.done(), innerWidth / 2, innerHeight / 2); }, 480); };
    const hit = (x, y) => { if (over) return; const r = g.tap(x, y); if (!r) return; const b = cv.getBoundingClientRect(), sx = b.left + r.x / W * b.width, sy = b.top + r.y / H * b.height; FX.burst(r.fx, sx, sy, 16); if (r.text) FX.pop(r.text, sx, sy - 30, '#ab3527'); if (r.end) finish(); };
    cv.addEventListener('pointerdown', e => { e.preventDefault(); const b = cv.getBoundingClientRect(); hit((e.clientX - b.left) / b.width * W, (e.clientY - b.top) / b.height * H); });
    cv.addEventListener('keydown', e => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); if (e.repeat) return; hit(...(g.key ? g.key() : [160, 120])); });
    (function loop(now) { if (!box.isConnected) return; requestAnimationFrame(loop); const dt = Math.min(.05, Math.max(0, (now - last) / 1000) || 0); last = now; t += dt; c.setTransform(k, 0, 0, k, 0, 0); if (g.draw(c, t, dt)) finish(); })(last);
  }
  return { open, active: () => !!act };
})();
