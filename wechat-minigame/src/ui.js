/* ---------- WeChat interface ----------
   Paints what the web version shows in HTML (scoreboard, title card, tutorial coach)
   onto the screen canvas, reading the stand-in elements from dom.js, and turns taps
   into clicks on them. Swipes and taps on the street go to the game as on a phone browser. */
const sctx = env.screen.getContext('2d');
const SD = env.dpr;
const FONT = '"PingFang SC", "PingFang TC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif';
const fnt = (size, weight) => (weight || 600) + ' ' + Math.round(size) + 'px ' + FONT;
const V = n => css(n) || '#3b2a5c';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const inside = (x, y, r) => x >= r.x && y >= r.y && x <= r.x + r.w && y <= r.y + r.h;

function rpath(g, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function box(x, y, w, h, r, fill, stroke, lw) {
  rpath(sctx, x, y, w, h, r);
  if (fill) { sctx.fillStyle = fill; sctx.fill(); }
  if (stroke) { sctx.strokeStyle = stroke; sctx.lineWidth = lw || 2; sctx.stroke(); }
}
function label(s, x, y, size, color, weight, align) {
  sctx.font = fnt(size, weight);
  sctx.fillStyle = color;
  sctx.textAlign = align || 'left';
  sctx.textBaseline = 'middle';
  sctx.fillText(s, x, y);
}
function textW(s, size, weight) { sctx.font = fnt(size, weight); return sctx.measureText(s).width; }
/* the largest font size, down to min, at which s fits in maxW */
function fitSize(s, maxW, size, weight, min) {
  const w = textW(s, size, weight);
  return w <= maxW ? size : Math.max(min || 9, size * maxW / w);
}
const caps = s => lang === 'en' ? s.toUpperCase() : s;

/* ---- rich text: the few tags the game's strings use (strong, coloured spans, stars, br) ---- */
function parseRich(html) {
  const runs = [], stack = [{}];
  const re = /<(\/?)([a-zA-Z0-9]+)([^>]*)>|([^<]+)/g;
  let m;
  while ((m = re.exec(html))) {
    if (m[4] !== undefined) { runs.push({ s: unesc(m[4]), st: Object.assign({}, ...stack) }); continue; }
    const tag = m[2].toLowerCase();
    if (tag === 'br') { runs.push({ s: '\n', st: {} }); continue; }
    if (m[1]) { if (stack.length > 1) stack.pop(); continue; }
    const cls = (/class="([^"]*)"/.exec(m[3]) || [])[1] || '';
    const st = {};
    if (tag === 'strong' || tag === 'b') { st.bold = true; st.color = '--chalk'; }
    if (/\byou\b/.test(cls)) st.color = '--you-text';
    if (/\bthem\b/.test(cls)) st.color = '--them-text';
    if (/\bstars\b/.test(cls)) { st.size = 26; st.gapX = 4; }
    if (/\bon\b/.test(cls)) st.color = '--gold';
    if (/\boff\b/.test(cls)) st.color = '--line';
    if (/\bgold\b/.test(cls)) st.color = '--gold-deep';
    stack.push(st);
  }
  return runs;
}
const CJK = '⺀-鿿豈-﫿＀-￯　-〿★☆○-●';
const ATOM = new RegExp('[' + CJK + ']|[^\\s' + CJK + ']+|\\s+', 'g');
const NO_START = /^[，。！？、；：」』）》,.!?;:)\]·]/;
function layoutRich(html, maxW, size, color, weight, lh) {
  const lines = [];
  let line = null;
  const newLine = () => { line = { items: [], w: 0, h: size * lh }; lines.push(line); };
  newLine();
  for (const run of parseRich(html)) {
    if (run.s === '\n') { newLine(); continue; }
    const sz = run.st.size || size, wt = run.st.bold ? 800 : weight;
    const font = fnt(sz, wt), col = run.st.color ? V(run.st.color) : color;
    sctx.font = font;
    for (const a of run.s.match(ATOM) || []) {
      const space = /^\s+$/.test(a);
      if (space && !line.items.length) continue;
      const aw = sctx.measureText(space ? ' ' : a).width + (run.st.gapX || 0);
      if (line.w + aw > maxW && line.items.length && !space && !NO_START.test(a)) newLine();
      if (space && !line.items.length) continue;
      line.items.push({ x: line.w, s: space ? ' ' : a, font, col, space, w: aw });
      line.w += aw;
      line.h = Math.max(line.h, sz * (run.st.size ? 1.15 : lh));
    }
  }
  for (const l of lines) {
    while (l.items.length && l.items[l.items.length - 1].space) l.items.pop();
    l.w = l.items.length ? l.items[l.items.length - 1].x + l.items[l.items.length - 1].w : 0;
  }
  const h = lines.reduce((a, l) => a + l.h, 0);
  return { lines, h };
}
function drawRich(r, x, y, w, align) {
  let yy = y;
  for (const l of r.lines) {
    const x0 = align === 'left' ? x : x + (w - l.w) / 2;
    sctx.textAlign = 'left'; sctx.textBaseline = 'middle';
    for (const it of l.items) { sctx.font = it.font; sctx.fillStyle = it.col; sctx.fillText(it.s, x0 + it.x, yy + l.h / 2); }
    yy += l.h;
  }
}

/* ---- background: the candy sky with polka dots, drawn once ---- */
let bgCache = null;
function background() {
  const { sw, sh } = LAYOUT;
  if (!bgCache) {
    bgCache = env.createCanvas();
    bgCache.width = Math.ceil(sw * SD); bgCache.height = Math.ceil(sh * SD);
    const g = bgCache.getContext('2d');
    g.scale(SD, SD);
    const lg = g.createLinearGradient(0, 0, sw * 0.55, sh);
    lg.addColorStop(0, '#fff0f8'); lg.addColorStop(0.55, '#efe7ff'); lg.addColorStop(1, '#e6f5ff');
    g.fillStyle = lg; g.fillRect(0, 0, sw, sh);
    const big = Math.hypot(sw, sh);
    for (const [cx, cy, r, c] of [[0.15, 0.08, 0.42, '255,225,240'], [0.88, 0.9, 0.46, '217,240,255'], [0.92, 0.12, 0.3, '255,243,196']]) {
      const rg = g.createRadialGradient(cx * sw, cy * sh, 0, cx * sw, cy * sh, r * big);
      rg.addColorStop(0, 'rgba(' + c + ',1)'); rg.addColorStop(1, 'rgba(' + c + ',0)');
      g.fillStyle = rg; g.fillRect(0, 0, sw, sh);
    }
    g.fillStyle = 'rgba(255,255,255,0.75)';
    for (let y = 14; y < sh; y += 28) for (let x = 14; x < sw; x += 28) { g.beginPath(); g.arc(x, y, 2.2, 0, 6.283); g.fill(); }
  }
  sctx.drawImage(bgCache, 0, 0, sw, sh);
}

/* ---- the street, framed like the web canvas ---- */
function drawStage() {
  const s = LAYOUT.stage, w = W * T, h = H * T;
  const x = Math.round(s.x + (s.w - w) / 2), y = Math.round(s.y + (s.h - h) / 2);
  const classic = document.body.classList.contains('classic');
  sctx.save();
  sctx.shadowColor = classic ? 'rgba(18,13,46,0.45)' : 'rgba(120,90,190,0.3)';
  sctx.shadowBlur = 30 * SD; sctx.shadowOffsetY = 14 * SD;
  box(x - 7, y - 7, w + 14, h + 14, 25, classic ? '#1c1544' : '#e3d5ff');
  sctx.restore();
  box(x - 4, y - 4, w + 8, h + 8, 22, classic ? '#3b2f7a' : '#fff');
  sctx.save();
  rpath(sctx, x, y, w, h, 18); sctx.clip();
  sctx.drawImage(env.gameCanvas, x, y, w, h);
  sctx.restore();
}

/* ---- scoreboard ---- */
let uiHits = [];
function drawHud() {
  const L = LAYOUT, p = L.pad, R = L.sw - p;
  /* title, with the web's dark drop shadow */
  const t1 = $('t1').textContent, t2 = $('t2').textContent, ty = L.titleY + L.titleH / 2;
  const gap = lang === 'en' ? 6 : 0, w1 = textW(t1, 21, 900);
  for (const [dy, c1, c2] of [[2, V('--night'), V('--night')], [0, V('--you'), V('--them')]]) {
    label(t1, p, ty + dy, 21, c1, 900);
    label(t2, p + w1 + gap, ty + dy, 21, c2, 900);
  }
  const my = L.metaY + 15, playing = document.body.classList.contains('playing');
  if (!playing) {
    /* coins (opens the shop) and settings */
    const n = fmtN(shownCoins), pw = textW(n, 15, 800) + 46, k = 1 + 0.2 * Math.sin(coinBump * Math.PI);
    sctx.save();
    sctx.translate(p + 15, my); sctx.scale(k, k); sctx.translate(-p - 15, -my);
    box(p, my - 15 + 3, pw, 30, 15, V('--line'));
    box(p, my - 15, pw, 30, 15, '#fff', V('--line'), 2);
    drawIcon(sctx, 'coin', p + 16, my, 24);
    label(n, p + 33, my + 1, 15, V('--chalk'), 800);
    sctx.restore();
    uiHits.push({ x: p - 4, y: my - 20, w: pw + 8, h: 40, el: $('coins') });
    const gx = R - 16;
    box(gx - 16, my - 16 + 3, 32, 32, 16, V('--line'));
    box(gx - 16, my - 16, 32, 32, 16, '#fff', V('--line'), 2);
    drawIcon(sctx, 'gear', gx, my, 22);
    uiHits.push({ x: gx - 24, y: my - 22, w: 46, h: 44, el: $('gear') });
    return;
  }
  /* pause, level, clock */
  box(p, my - 15 + 3, 30, 30, 15, 'rgba(59,42,92,0.35)');
  box(p, my - 15, 30, 30, 15, V('--night'));
  drawIcon(sctx, 'pause', p + 15, my, 20);
  uiHits.push({ x: p - 8, y: my - 22, w: 46, h: 44, el: $('pause') });
  const clock = $('clock'), low = clock.classList.contains('low');
  label(clock.textContent, R, my, 24, low ? V('--you-text') : V('--chalk'), 900, 'right');
  const cw = Math.max(textW('00', 24, 900), textW(clock.textContent, 24, 900));
  label(caps($('lvl').textContent), R - cw - 12, my, 13, V('--dim'), 800, 'right');
  /* turf bar */
  const by = L.barY, bh = 18, bw = L.sw - p * 2;
  box(p, by + 3, bw, bh, 9, V('--line'));
  sctx.save();
  rpath(sctx, p, by, bw, bh, 9); sctx.clip();
  sctx.fillStyle = V('--floor'); sctx.fillRect(p, by, bw, bh);
  const a = parseFloat($('barYou').style.width) || 0, b = parseFloat($('barThem').style.width) || 0;
  sctx.fillStyle = V('--you'); sctx.fillRect(p, by, bw * a / 100, bh);
  sctx.fillStyle = V('--them'); sctx.fillRect(p + bw - bw * b / 100, by, bw * b / 100, bh);
  sctx.restore();
  box(p + 1.5, by + 1.5, bw - 3, bh - 3, 7.5, null, '#fff', 3);
  /* scores and the dash button */
  const sy = L.scoreY + 14;
  label($('pctYou').textContent, p, sy, 13, V('--you-text'), 800);
  label($('pctThem').textContent, R, sy, 13, V('--them-text'), 800, 'right');
  if (!document.body.classList.contains('classic')) {
    const d = $('dash'), dt = caps(d.textContent), dw = Math.max(84, textW(dt, 12, 900) + 34), dx = (L.sw - dw) / 2;
    const fill = clamp(parseFloat(d.style.getPropertyValue('--fill')) || 0, 0, 100) / 100;
    box(dx, sy - 13 + 3, dw, 26, 13, V('--line'));
    sctx.save();
    rpath(sctx, dx, sy - 13, dw, 26, 13); sctx.clip();
    sctx.fillStyle = V('--line'); sctx.fillRect(dx, sy - 13, dw, 26);
    sctx.fillStyle = V('--you'); sctx.fillRect(dx, sy - 13, dw * fill, 26);
    sctx.restore();
    box(dx + 1, sy - 12, dw - 2, 24, 12, null, '#fff', 2);
    label(dt, L.sw / 2, sy, 12, d.classList.contains('cool') ? V('--dim') : V('--night'), 900, 'center');
    uiHits.push({ x: dx - 6, y: sy - 20, w: dw + 12, h: 40, el: d });
  }
}

/* ---- tutorial coach, over the top of the street ---- */
function drawCoach() {
  if ($('coach').hidden) return;
  const s = LAYOUT.stage, w = Math.min(s.w - 16, 380), x = s.x + (s.w - w) / 2, y = s.y + 8;
  const body = layoutRich($('coachText').html, w - 28, 14, V('--chalk'), 800, 1.45);
  const h = 12 + body.h + 8 + 18 + 12;
  sctx.save();
  sctx.shadowColor = 'rgba(120,90,190,0.25)'; sctx.shadowBlur = 24 * SD; sctx.shadowOffsetY = 10 * SD;
  box(x, y + 6, w, h, 18, '#eadfff');
  sctx.restore();
  box(x, y, w, h, 18, 'rgba(255,250,253,0.96)', V('--line'), 3);
  drawRich(body, x + 14, y + 12, w - 28);
  const ry = y + 12 + body.h + 8 + 9;
  label($('coachDots').textContent, x + 14, ry, 12, V('--you'), 800);
  label($('coachProg').textContent, x + w / 2, ry, 12, V('--dim'), 800, 'center');
  const sk = $('coachSkip'), st = sk.textContent, sw_ = textW(st, 12, 800);
  label(st, x + w - 14, ry, 12, V('--dim'), 800, 'right');
  sctx.fillStyle = V('--dim'); sctx.fillRect(x + w - 14 - sw_, ry + 8, sw_, 1.2);
  uiHits.push({ x: x + w - 24 - sw_, y: ry - 16, w: sw_ + 24, h: 32, el: sk });
}

/* ---- the title / result card ---- */
const CARD_IDS = ['icons', 'modes', 'mAdv', 'mAdvSub', 'mDay', 'mDaySub', 'mCl', 'mClSub', 'cardTitle', 'cardText', 'cardTip', 'chars', 'perk', 'go', 'tutBtn', 'levels', 'cardFoot'];
function sigOf(el) {
  if (!el || !el.attrs) return '#';
  return el.html + '|' + el.hidden + '|' + el.disabled + '|' + JSON.stringify(el.attrs) + '|' + [...el.classList.set].join(',') + '[' + el.children.map(sigOf).join(';') + ']';
}
let cardL = null, cardSig = '', cardScroll = 0;
function layoutCard() {
  const s = LAYOUT.stage, cw = Math.min(s.w, 380), pad = 16, iw = cw - pad * 2, gap = 9;
  const ops = [], hits = [];
  let y = pad - 6;
  /* check-in, tasks, lucky spin, shop, trophies */
  {
    const bs = $('icons').children, cw = iw / Math.max(1, bs.length);
    bs.forEach((b, i) => {
      const r = { x: i * cw, y, w: cw, h: 50 };
      ops.push(Object.assign({ k: 'icon', kind: ICONS[i][1], t: iconLabels[i].textContent, dot: b.classList.contains('dot') }, r));
      hits.push(Object.assign({ el: b }, r));
    });
    y += 50 + gap;
  }
  /* mode tabs */
  {
    const bs = $('modes').children, n = bs.length, w = (iw - 6 * (n - 1)) / n;
    const IDS = { adv: ['mAdv', 'mAdvSub'], daily: ['mDay', 'mDaySub'], classic: ['mCl', 'mClSub'] };
    bs.forEach((b, i) => {
      const md = b.dataset.mode, r = { x: i * (w + 6), y, w, h: 50 };
      ops.push(Object.assign({ k: 'tab', md, sel: b.getAttribute('aria-selected') === 'true',
        t: $(IDS[md][0]).textContent, sub: $(IDS[md][1]).textContent }, r));
      hits.push(Object.assign({ el: b }, r));
    });
    y += 50 + 3 + gap;
  }
  const rich = (el, size, color, weight, lh) => {
    if (el.hidden || !el.html) return;
    const r = layoutRich(el.html, iw, size, color, weight, lh);
    ops.push({ k: 'rich', y, r });
    y += r.h + gap;
  };
  rich($('cardTitle'), 25, V('--chalk'), 900, 1.15);
  rich($('cardText'), 14, V('--dim'), 600, 1.45);
  rich($('cardTip'), 14, V('--dim'), 600, 1.45);
  /* characters */
  if (!$('chars').hidden && $('chars').children.length) {
    const bs = $('chars').children, cols = 5, bw = (iw - 6 * (cols - 1)) / cols, bh = 64;
    bs.forEach((b, i) => {
      const r = { x: (i % cols) * (bw + 6), y: y + Math.floor(i / cols) * (bh + 9), w: bw, h: bh };
      const cv = b.children.find(c => !c.attrs), nm = b.children.find(c => c.tagName === 'SPAN');
      ops.push(Object.assign({ k: 'char', sel: b.getAttribute('aria-checked') === 'true', cv, t: nm ? nm.textContent : '' }, r));
      hits.push(Object.assign({ el: b }, r));
    });
    y += Math.ceil(bs.length / cols) * (bh + 9) - 9 + 3 + gap;
  }
  rich($('perk'), 13, V('--dim'), 600, 1.4);
  /* play button */
  {
    const r = { x: 0, y, w: iw, h: 48 };
    ops.push(Object.assign({ k: 'go', t: $('go').textContent }, r));
    hits.push(Object.assign({ el: $('go') }, r));
    y += 48 + 5 + gap;
  }
  /* tutorial / skip button */
  if (!$('tutBtn').hidden) {
    const tb = $('tutBtn'), w = textW(tb.textContent, 13, 800) + 28, r = { x: (iw - w) / 2, y, w, h: 30 };
    ops.push(Object.assign({ k: 'ghost', t: tb.textContent }, r));
    hits.push(Object.assign({ el: tb }, r, { y: y - 4, h: 38 }));
    y += 30 + gap;
  }
  /* level grid */
  if (!$('levels').hidden && $('levels').children.length) {
    const bs = $('levels').children, cols = 5, g = 5, bw = (iw - g * (cols - 1)) / cols, bh = 40;
    bs.forEach((b, i) => {
      const r = { x: (i % cols) * (bw + g), y: y + Math.floor(i / cols) * (bh + g), w: bw, h: bh };
      const sm = b.children.find(c => c.tagName === 'SMALL');
      ops.push(Object.assign({ k: 'lv', t: stripTags(b.html), stars: sm ? sm.textContent : '', done: b.classList.contains('done'), off: b.disabled }, r));
      if (!b.disabled) hits.push(Object.assign({ el: b }, r));
    });
    y += Math.ceil(bs.length / cols) * (bh + g) - g + gap;
  }
  rich({ html: esc(caps($('cardFoot').textContent)) }, 11, V('--dim'), 800, 1.4);
  const contentH = y - gap + pad, ch = Math.min(contentH, s.h);
  return { x: s.x + (s.w - cw) / 2, y: s.y + (s.h - ch) / 2, cw, ch, iw, pad, contentH, ops, hits };
}
function drawOp(o, iw) {
  if (o.k === 'icon') {
    const cx = o.x + o.w / 2;
    drawIcon(sctx, o.kind, cx, o.y + 17, 32);
    label(o.t, cx, o.y + 42, fitSize(o.t, o.w - 2, 11, 800), V('--dim'), 800, 'center');
    if (o.dot) {
      sctx.beginPath(); sctx.arc(cx + 15, o.y + 4, 5, 0, 6.283);
      sctx.fillStyle = '#ff3b5c'; sctx.fill(); sctx.strokeStyle = '#fff'; sctx.lineWidth = 2; sctx.stroke();
    }
  } else if (o.k === 'tab') {
    let bg = '#fff', bd = V('--line'), sh = null, tc = V('--chalk'), sc = V('--dim');
    if (o.sel && o.md === 'classic') { bg = '#1c1544'; bd = '#3b2f7a'; sh = '#0a0720'; tc = '#ff8a1f'; sc = '#a79fd6'; }
    else if (o.sel && o.md === 'daily') { bg = '#fff4c7'; bd = V('--gold'); sh = V('--gold-deep'); sc = V('--chalk'); }
    else if (o.sel) { bg = V('--you-lite'); bd = V('--you'); sh = V('--you-deep'); sc = V('--chalk'); }
    if (sh) box(o.x, o.y + 3, o.w, o.h, 16, sh);
    box(o.x, o.y, o.w, o.h, 16, bg, bd, 2);
    label(o.t, o.x + o.w / 2, o.y + 18, fitSize(o.t, o.w - 8, 15, 900), tc, 900, 'center');
    const st = o.sub, fs = Math.min(11, 11 * (o.w - 10) / Math.max(1, textW(st, 11, 800)));
    label(st, o.x + o.w / 2, o.y + 36, fs, sc, 800, 'center');
  } else if (o.k === 'rich') {
    drawRich(o.r, 0, o.y, iw);
  } else if (o.k === 'char') {
    if (o.sel) box(o.x, o.y + 3, o.w, o.h, 14, V('--you-deep'));
    box(o.x, o.y, o.w, o.h, 14, '#fff', o.sel ? V('--you') : V('--line'), 2);
    if (o.cv) sctx.drawImage(o.cv, o.x + o.w / 2 - 21, o.y + 3, 42, 42);
    label(o.t, o.x + o.w / 2, o.y + 53, 11, o.sel ? V('--you-text') : V('--dim'), 800, 'center');
  } else if (o.k === 'go') {
    box(o.x, o.y + 5, o.w, o.h, 16, V('--you-deep'));
    box(o.x, o.y, o.w, o.h, 16, V('--you'));
    label(o.t, o.x + o.w / 2, o.y + o.h / 2 + 2, 18, V('--you-deep'), 900, 'center');
    label(o.t, o.x + o.w / 2, o.y + o.h / 2, 18, '#fff', 900, 'center');
  } else if (o.k === 'ghost') {
    box(o.x, o.y, o.w, o.h, o.h / 2, '#fff', V('--line'), 2);
    label(o.t, o.x + o.w / 2, o.y + o.h / 2, 13, V('--dim'), 800, 'center');
  } else if (o.k === 'lv') {
    if (o.done) box(o.x, o.y, o.w, o.h, 10, V('--you'));
    else box(o.x, o.y, o.w, o.h, 10, o.off ? 'rgba(255,255,255,0.5)' : '#fff', V('--line'), 2);
    const tc = o.done ? '#fff' : o.off ? '#cdbfe9' : V('--chalk');
    label(o.t, o.x + o.w / 2, o.y + (o.stars ? 15 : o.h / 2), 15, tc, 900, 'center');
    if (o.stars) label(o.stars, o.x + o.w / 2, o.y + 30, 9, o.done ? '#fff' : V('--gold-deep'), 600, 'center');
  }
}
function drawCard() {
  if ($('card').hidden) { cardL = null; return; }
  const sig = CARD_IDS.map(id => sigOf($(id))).join('/') + lang + V('--you') + P.hat;
  if (!cardL || sig !== cardSig) {
    const keep = !!cardL;
    cardL = layoutCard(); cardSig = sig;
    cardScroll = keep ? clamp(cardScroll, 0, cardL.contentH - cardL.ch) : 0;
  }
  const c = cardL;
  sctx.save();
  sctx.shadowColor = 'rgba(120,90,190,0.28)'; sctx.shadowBlur = 40 * SD; sctx.shadowOffsetY = 18 * SD;
  box(c.x, c.y + 8, c.cw, c.ch, 24, '#eadfff');
  sctx.restore();
  box(c.x, c.y, c.cw, c.ch, 24, 'rgba(255,250,253,0.97)', V('--line'), 3);
  sctx.save();
  rpath(sctx, c.x + 2, c.y + 2, c.cw - 4, c.ch - 4, 22); sctx.clip();
  sctx.translate(c.x + c.pad, c.y - cardScroll);
  for (const o of c.ops) if (o.y - cardScroll < c.ch && o.y + (o.h || (o.r && o.r.h) || 0) - cardScroll > 0) drawOp(o, c.iw);
  sctx.restore();
  if (c.contentH > c.ch) {
    const th = Math.max(30, c.ch * c.ch / c.contentH), ty = c.y + 6 + (c.ch - 12 - th) * cardScroll / (c.contentH - c.ch);
    box(c.x + c.cw - 7, ty, 4, th, 2, 'rgba(123,106,158,0.35)');
  }
}

function uiFrame() {
  uiHits = [];
  sctx.setTransform(SD, 0, 0, SD, 0, 0);
  background();
  drawStage();
  drawHud();
  drawCoach();
  drawCard();
  drawToasts();
  drawPanel();
  drawSplash();
}

/* ---- toasts: dark pills under the scoreboard ---- */
function drawToasts() {
  const now = Date.now();
  let y = LAYOUT.metaY + 40;
  for (const tt of toasts) {
    const age = now - tt.at, a = clamp(Math.min(age / 250, (2700 - age) / 300), 0, 1);
    const maxT = LAYOUT.sw - 80, fs = fitSize(tt.text, maxT, 14, 800, 10);
    const w = Math.min(maxT, textW(tt.text, fs, 800)) + 52, h = 34, x = (LAYOUT.sw - w) / 2, yy = y - (1 - a) * 14;
    sctx.save();
    sctx.globalAlpha = a;
    sctx.shadowColor = 'rgba(40,25,70,0.3)'; sctx.shadowBlur = 16 * SD; sctx.shadowOffsetY = 6 * SD;
    box(x, yy, w, h, 17, 'rgba(59,42,92,0.93)');
    sctx.shadowColor = 'transparent';
    drawIcon(sctx, tt.icon, x + 21, yy + h / 2, 22);
    label(tt.text, x + 38, yy + h / 2, fs, '#fff', 800);
    sctx.restore();
    y += h + 6;
  }
}

/* ---- panels: the same blocks the web page builds as HTML, painted on the canvas ---- */
let pnl = null, pnlKey = '', pnlScroll = 0;
const BTN_COL = {
  go: () => [V('--you'), V('--you-deep'), '#fff'],
  gold: () => [V('--gold'), V('--gold-deep'), V('--night')],
  soft: () => ['#fff', V('--line'), V('--dim'), true],
  off: () => ['#efe6ff', null, '#a89bc8'],
  done: () => ['#d8f5e4', null, '#2f9a5c']
};
function layoutPanel(v) {
  const { sw, sh } = LAYOUT;
  const w = Math.min(sw - 24, 400), pad = 16, iw = w - pad * 2, gap = 10, headH = 56;
  const ops = [], hits = [];
  let y = 2;
  const addBtn = (b, x, yy, bw, bh, fs) => {
    ops.push({ k: 'btn', x, y: yy, w: bw, h: bh, b, fs });
    if (b.onTap) hits.push({ x, y: yy, w: bw, h: bh, fn: b.onTap });
  };
  for (const b of v.blocks) {
    if (b.k === 'text') {
      const r = layoutRich(b.html, iw, b.small ? 12 : 14, V('--dim'), 600, 1.45);
      ops.push({ k: 'rich', y, r, h: r.h });
      y += r.h + gap;
    } else if (b.k === 'label') {
      ops.push({ k: 'label', y, h: 18, t: b.text });
      y += 18 + 4;
    } else if (b.k === 'btn') {
      addBtn(b, 0, y, iw, 46, 16);
      y += 46 + 4 + gap;
    } else if (b.k === 'big') {
      ops.push({ k: 'big', y, h: 156, icon: b.icon, t: b.text });
      y += 156 + gap;
    } else if (b.k === 'wheel') {
      const s = Math.round(Math.min(iw, 270, sh * 0.4));
      ops.push({ k: 'wheel', y, h: s, s });
      y += s + gap;
    } else if (b.k === 'grid') {
      const cols = b.cols, g = 8, tw = (iw - g * (cols - 1)) / cols, th = b.h, n = b.items.length;
      b.items.forEach((it, i) => {
        const col = i % cols, row = Math.floor(i / cols);
        const ww = i === n - 1 && n % cols ? tw * (cols - col) + g * (cols - col - 1) : tw;
        const r = { x: col * (tw + g), y: y + row * (th + g), w: ww, h: th };
        ops.push(Object.assign({ k: 'tile', it }, r));
        if (it.onTap) hits.push(Object.assign({ fn: it.onTap }, r));
      });
      y += Math.ceil(n / cols) * (th + g) - g + gap;
    } else if (b.k === 'rows') {
      const rh = 68;
      for (const it of b.items) {
        ops.push({ k: 'row', it, x: 0, y, w: iw, h: rh });
        if (it.btn) addBtn(it.btn, iw - 10 - 68, y + rh - 9 - 28, 68, 28, 13);
        y += rh + 8;
      }
      y += gap - 8;
    } else if (b.k === 'tabs' || b.k === 'pills') {
      const h = 40, cw = (iw - 8) / b.items.length;
      ops.push({ k: 'seg', y, h, items: b.items });
      b.items.forEach((it, i) => hits.push({ x: 4 + i * cw, y, w: cw, h, fn: it.onTap }));
      y += h + gap;
    } else if (b.k === 'toggles') {
      for (const it of b.items) {
        ops.push({ k: 'toggle', it, x: 0, y, w: iw, h: 46 });
        hits.push({ x: 0, y, w: iw, h: 46, fn: it.onTap });
        y += 46 + 8;
      }
      y += gap - 8;
    }
  }
  const contentH = y - gap + 16;
  const top = LAYOUT.titleY + LAYOUT.titleH + 8, bottom = sh - Math.max(16, env.safeBottom + 10);
  const h = Math.min(headH + contentH, bottom - top);
  return { x: (sw - w) / 2, y: Math.max(top, (top + bottom - h) / 2), w, h, pad, iw, headH, contentH, viewH: h - headH,
           ops, hits, title: v.title, coins: v.coins };
}
function drawBtn(o) {
  const [bg, edge, fg, outline] = (BTN_COL[o.b.style] || BTN_COL.go)();
  const r = o.h >= 40 ? 14 : 10;
  if (edge) box(o.x, o.y + (o.h >= 40 ? 4 : 3), o.w, o.h, r, edge);
  box(o.x, o.y, o.w, o.h, r, bg, outline ? edge : null, 2);
  const fs = fitSize(o.b.label, o.w - (o.b.coin ? 30 : 12), o.fs, 900, 9);
  const tw = textW(o.b.label, fs, 900), icon = o.b.coin ? fs + 4 : 0, x0 = o.x + (o.w - tw - icon) / 2;
  if (o.b.coin) drawIcon(sctx, 'coin', x0 + fs / 2, o.y + o.h / 2, fs + 2);
  label(o.b.label, x0 + icon, o.y + o.h / 2 + 1, fs, fg, 900);
}
function drawTile(o) {
  const it = o.it, now = it.state === 'now', done = it.state === 'done';
  sctx.save();
  if (done) sctx.globalAlpha = 0.55;
  if (now) box(o.x, o.y + 3, o.w, o.h, 14, V('--gold-deep'));
  box(o.x, o.y, o.w, o.h, 14, now ? '#fff8dc' : '#fff', now ? V('--gold') : V('--line'), 2);
  const cx = o.x + o.w / 2;
  if (it.foot) {
    drawSpec(sctx, it.icon, cx, o.y + 36, 62);
    label(it.name, cx, o.y + 76, fitSize(it.name, o.w - 8, 13, 800), V('--chalk'), 800, 'center');
    const f = it.foot, fw = Math.min(o.w - 14, textW(f.label, 13, 900) + (f.coin ? 40 : 24));
    drawBtn({ x: cx - fw / 2, y: o.y + o.h - 33, w: fw, h: 24, fs: 13, b: f });
  } else {
    if (it.top) label(it.top, cx, o.y + 14, fitSize(it.top, o.w - 8, 11, 800), V('--dim'), 800, 'center');
    drawSpec(sctx, it.icon, cx, o.y + o.h / 2 + 1, 30);
    label(it.name, cx, o.y + o.h - 15, 13, V('--chalk'), 800, 'center');
  }
  sctx.restore();
  if (done) label('✓', o.x + o.w - 10, o.y + 13, 14, '#2f9a5c', 900, 'center');
}
function drawRow(o) {
  const it = o.it, side = 86, tx = 54, tw = o.w - tx - side;
  box(o.x, o.y, o.w, o.h, 14, '#fff', V('--line'), 2);
  drawSpec(sctx, it.icon, o.x + 28, o.y + o.h / 2, 36);
  let ty = o.y + (it.sub ? 15 : 20);
  label(it.title, tx, ty, fitSize(it.title, tw, 14, 800, 10), V('--chalk'), 800);
  if (it.sub) { ty += 17; label(it.sub, tx, ty, fitSize(it.sub, tw, 12, 600, 9), V('--dim'), 600); }
  if (it.prog) {
    const by = ty + 13, bw = tw - 4, f = clamp(it.prog[0] / it.prog[1], 0, 1);
    box(tx, by, bw, 13, 6.5, '#efe6ff');
    if (f > 0) box(tx, by, Math.max(13, bw * f), 13, 6.5, V('--gold'));
    label(it.prog[0] + ' / ' + it.prog[1], tx + bw / 2, by + 7, 10, V('--night'), 800, 'center');
  }
  if (it.coins) {
    const s = '+' + it.coins, cx = o.w - 10 - 34, w = textW(s, 12, 800) + 16;
    drawIcon(sctx, 'coin', cx - w / 2 + 6, o.y + 17, 13);
    label(s, cx - w / 2 + 15, o.y + 17, 12, V('--gold-deep'), 800);
  }
}
function drawPanelOp(o, iw) {
  if (o.k === 'rich') drawRich(o.r, 0, o.y, iw);
  else if (o.k === 'label') label(o.t, 0, o.y + 9, 13, V('--dim'), 800);
  else if (o.k === 'btn') drawBtn(o);
  else if (o.k === 'big') {
    drawSpec(sctx, o.icon, iw / 2, o.y + 62 + Math.sin(Date.now() / 190) * 4, 112);
    label(o.t, iw / 2, o.y + 138, fitSize(o.t, iw, 22, 900, 12), V('--chalk'), 900, 'center');
  } else if (o.k === 'wheel') drawWheel(sctx, iw / 2, o.y + o.s / 2 + 6, o.s / 2 - 10);
  else if (o.k === 'tile') drawTile(o);
  else if (o.k === 'row') drawRow(o);
  else if (o.k === 'seg') {
    box(0, o.y, iw, o.h, o.h / 2, '#efe6ff');
    const cw = (iw - 8) / o.items.length;
    o.items.forEach((it, i) => {
      const x = 4 + i * cw;
      if (it.sel) { box(x, o.y + 6, cw, o.h - 8, (o.h - 8) / 2, V('--line')); box(x, o.y + 4, cw, o.h - 8, (o.h - 8) / 2, '#fff'); }
      label(it.label, x + cw / 2, o.y + o.h / 2, fitSize(it.label, cw - 8, 14, 800), it.sel ? V('--chalk') : V('--dim'), 800, 'center');
    });
  } else if (o.k === 'toggle') {
    box(o.x, o.y, o.w, o.h, 14, '#fff', V('--line'), 2);
    label(o.it.label, 14, o.y + o.h / 2, 15, V('--chalk'), 800);
    const tx = o.w - 14 - 46, ty = o.y + (o.h - 26) / 2;
    box(tx, ty, 46, 26, 13, o.it.on ? '#07c160' : '#d9cdf2');
    sctx.beginPath(); sctx.arc(o.it.on ? tx + 33 : tx + 13, ty + 13, 10, 0, 6.283); sctx.fillStyle = '#fff'; sctx.fill();
  }
}
function drawPanel() {
  if (!panel) { pnl = null; return; }
  const key = panel + '|' + panelVer + '|' + lang;
  if (!pnl || key !== pnlKey) {
    const v = panelView();
    if (!v) { pnl = null; return; }
    const same = pnl && pnlKey.split('|')[0] === panel;
    pnl = layoutPanel(v); pnlKey = key;
    pnlScroll = same ? clamp(pnlScroll, 0, Math.max(0, pnl.contentH - pnl.viewH)) : 0;
  }
  const p = pnl, { sw, sh } = LAYOUT;
  sctx.fillStyle = 'rgba(40,25,70,0.45)'; sctx.fillRect(0, 0, sw, sh);
  sctx.save();
  sctx.shadowColor = 'rgba(60,30,110,0.35)'; sctx.shadowBlur = 40 * SD; sctx.shadowOffsetY = 18 * SD;
  box(p.x, p.y + 8, p.w, p.h, 24, '#eadfff');
  sctx.restore();
  box(p.x, p.y, p.w, p.h, 24, V('--panel'), V('--line'), 3);
  /* header: coins on the left, title, close on the right */
  label(p.title, p.x + p.w / 2, p.y + 30, fitSize(p.title, p.w - 150, 21, 900, 13), V('--chalk'), 900, 'center');
  const cx = p.x + p.w - 14 - 17, cy = p.y + 30;
  box(cx - 17, cy - 17, 34, 34, 17, '#fff', V('--line'), 2);
  sctx.strokeStyle = V('--dim'); sctx.lineWidth = 2.4; sctx.lineCap = 'round';
  sctx.beginPath(); sctx.moveTo(cx - 6, cy - 6); sctx.lineTo(cx + 6, cy + 6); sctx.moveTo(cx + 6, cy - 6); sctx.lineTo(cx - 6, cy + 6); sctx.stroke();
  if (p.coins) {
    const n = fmtN(P.coins), w = textW(n, 14, 800) + 36, x = p.x + 12;
    box(x, cy - 13, w, 26, 13, '#fff', V('--line'), 2);
    drawIcon(sctx, 'coin', x + 13, cy, 20);
    label(n, x + 27, cy + 1, 14, V('--chalk'), 800);
  }
  /* body, scrolled */
  sctx.save();
  sctx.beginPath(); sctx.rect(p.x, p.y + p.headH, p.w, p.viewH - 3); sctx.clip();
  sctx.translate(p.x + p.pad, p.y + p.headH - pnlScroll);
  for (const o of p.ops) {
    const top = o.y - pnlScroll, h = o.h || 0;
    if (top < p.viewH + 8 && top + h > -8) drawPanelOp(o, p.iw);
  }
  sctx.restore();
  if (p.contentH > p.viewH) {
    const th = Math.max(30, p.viewH * p.viewH / p.contentH);
    const ty = p.y + p.headH + (p.viewH - 10 - th) * pnlScroll / (p.contentH - p.viewH);
    box(p.x + p.w - 7, ty, 4, th, 2, 'rgba(123,106,158,0.35)');
  }
}
function panelTap(x, y) {
  const p = pnl;
  if (!p) return;
  if (inside(x, y, { x: p.x + p.w - 54, y: p.y + 6, w: 50, h: 48 })) { closePanel(); return; }
  if (!inside(x, y, { x: p.x, y: p.y, w: p.w, h: p.h })) { closePanel(); return; }
  if (y < p.y + p.headH) return;
  const cx = x - p.x - p.pad, cy = y - p.y - p.headH + pnlScroll;
  let hit = null;
  for (const r of p.hits) if (inside(cx, cy, r)) hit = r; /* the last match is the one drawn on top */
  if (hit) hit.fn();
}

/* ---- splash: the mascot, the title and a loading bar while the game warms up ---- */
const bootAt = Date.now(), SPLASH_MS = 1700;
function drawSplash() {
  const age = Date.now() - bootAt;
  if (age > SPLASH_MS) return;
  const { sw, sh } = LAYOUT, cy = sh * 0.42;
  sctx.save();
  sctx.globalAlpha = clamp((SPLASH_MS - age) / 400, 0, 1);
  background();
  drawSpec(sctx, { c: hero.id, hat: P.hat }, sw / 2, cy - 62 + Math.sin(age / 160) * 4, 130);
  const t1 = t('title1'), t2 = t('title2'), gap = lang === 'en' ? 8 : 0, w1 = textW(t1, 36, 900), w2 = textW(t2, 36, 900);
  const x0 = (sw - w1 - gap - w2) / 2, ty = cy + 40;
  for (const [dy, c1, c2] of [[3, V('--night'), V('--night')], [0, V('--you'), V('--them')]]) {
    label(t1, x0, ty + dy, 36, c1, 900);
    label(t2, x0 + w1 + gap, ty + dy, 36, c2, 900);
  }
  const bw = 180, bx = (sw - bw) / 2, by = cy + 76;
  box(bx, by, bw, 10, 5, '#fff', V('--line'), 2);
  box(bx + 2, by + 2, Math.max(6, (bw - 4) * clamp(age / 1100, 0, 1)), 6, 3, V('--you'));
  label(t('loading'), sw / 2, by + 26, 12, V('--dim'), 800, 'center');
  const r = layoutRich(esc(t('health')), Math.min(sw - 48, 440), 11, V('--dim'), 600, 1.7);
  drawRich(r, (sw - Math.min(sw - 48, 440)) / 2, sh - Math.max(18, env.safeBottom + 12) - r.h, Math.min(sw - 48, 440));
  sctx.restore();
}

/* ---- touch: the card scrolls and takes taps; the scoreboard buttons take taps;
   everything else is a swipe or tap on the street ---- */
const emit = (type, e) => { for (const fn of listeners[type] || []) fn(e); };
let touch = null;
env.onTouch((type, e) => {
  const pt = type === 'end' ? (e.changedTouches[0] || e.touches[0]) : e.touches[0];
  if (Date.now() - bootAt < SPLASH_MS) { touch = null; return; }
  if (type === 'start') {
    if (!pt) return;
    if (touch && touch.where === 'game') return emit('touchstart', e);
    touch = { x0: pt.clientX, y0: pt.clientY, x: pt.clientX, y: pt.clientY, moved: false, s0: cardScroll, p0: pnlScroll, where: 'game' };
    if (pnl) touch.where = 'panel';
    else if (cardL && !$('card').hidden && inside(pt.clientX, pt.clientY, { x: cardL.x, y: cardL.y, w: cardL.cw, h: cardL.ch })) touch.where = 'card';
    else {
      const h = uiHits.find(r => inside(pt.clientX, pt.clientY, r));
      if (h) touch.where = h; else emit('touchstart', e);
    }
    return;
  }
  if (!touch) return;
  if (type === 'move') {
    if (!pt) return;
    touch.x = pt.clientX; touch.y = pt.clientY;
    if (Math.abs(touch.x - touch.x0) + Math.abs(touch.y - touch.y0) > 8) touch.moved = true;
    if (touch.where === 'game') emit('touchmove', e);
    else if (touch.where === 'panel' && touch.moved && pnl) pnlScroll = clamp(touch.p0 - (touch.y - touch.y0), 0, Math.max(0, pnl.contentH - pnl.viewH));
    else if (touch.where === 'card' && touch.moved && cardL) cardScroll = clamp(touch.s0 - (touch.y - touch.y0), 0, cardL.contentH - cardL.ch);
    return;
  }
  const t0 = touch;
  if (e.touches.length) return;
  touch = null;
  if (t0.where === 'game') return emit('touchend', e);
  if (t0.moved) return;
  if (t0.where === 'panel') { panelTap(t0.x, t0.y); return; }
  if (t0.where === 'card' && cardL) {
    const x = t0.x - cardL.x - cardL.pad, y = t0.y - cardL.y + cardScroll;
    const h = cardL.hits.find(r => inside(x, y, r));
    if (h) h.el.click();
  } else if (t0.where && t0.where.el) t0.where.el.click();
});

/* Quiet while WeChat is in the background, and a round in progress waits on the pause panel. */
env.onHide(() => { pauseGame(); try { if (ac && ac.suspend) ac.suspend(); } catch (e) {} });
env.onShow(() => { try { if (ac && ac.resume) ac.resume(); } catch (e) {} });
