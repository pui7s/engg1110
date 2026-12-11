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
  /* sound, level, clock */
  const my = L.metaY + 15;
  const mute = $('mute'), mt = caps(mute.textContent), mw = textW(mt, 12, 800) + 24;
  box(p, my - 13, mw, 26, 13, '#fff', V('--line'), 2);
  label(mt, p + mw / 2, my, 12, V('--dim'), 800, 'center');
  uiHits.push({ x: p - 4, y: my - 18, w: mw + 8, h: 36, el: mute });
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
const CARD_IDS = ['langs', 'modes', 'mAdv', 'mAdvSub', 'mCl', 'mClSub', 'cardTitle', 'cardText', 'cardTip', 'chars', 'perk', 'go', 'tutBtn', 'levels', 'cardFoot'];
function sigOf(el) {
  if (!el || !el.attrs) return '#';
  return el.html + '|' + el.hidden + '|' + el.disabled + '|' + JSON.stringify(el.attrs) + '|' + [...el.classList.set].join(',') + '[' + el.children.map(sigOf).join(';') + ']';
}
let cardL = null, cardSig = '', cardScroll = 0;
function layoutCard() {
  const s = LAYOUT.stage, cw = Math.min(s.w, 380), pad = 16, iw = cw - pad * 2, gap = 9;
  const ops = [], hits = [];
  let y = pad;
  /* language pills */
  {
    const bs = $('langs').children, ws = bs.map(b => textW(b.textContent, 12, 800) + 24);
    let x = (iw - ws.reduce((a, b) => a + b, 0) - 6 * (bs.length - 1)) / 2;
    bs.forEach((b, i) => {
      const r = { x, y, w: ws[i], h: 26 };
      ops.push(Object.assign({ k: 'pill', sel: b.getAttribute('aria-pressed') === 'true', t: b.textContent }, r));
      hits.push(Object.assign({ el: b }, r, { y: y - 6, h: 38 }));
      x += ws[i] + 6;
    });
    y += 26 + gap;
  }
  /* mode tabs */
  {
    const bs = $('modes').children, w = (iw - 8) / 2;
    bs.forEach((b, i) => {
      const cl = b.dataset.mode === 'classic', r = { x: i * (w + 8), y, w, h: 50 };
      ops.push(Object.assign({ k: 'tab', cl, sel: b.getAttribute('aria-selected') === 'true',
        t: $(cl ? 'mCl' : 'mAdv').textContent, sub: $(cl ? 'mClSub' : 'mAdvSub').textContent }, r));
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
    const bs = $('chars').children, bw = (iw - 6 * (bs.length - 1)) / bs.length, bh = 64;
    bs.forEach((b, i) => {
      const r = { x: i * (bw + 6), y, w: bw, h: bh };
      const cv = b.children.find(c => !c.attrs), nm = b.children.find(c => c.tagName === 'SPAN');
      ops.push(Object.assign({ k: 'char', sel: b.getAttribute('aria-checked') === 'true', cv, t: nm ? nm.textContent : '' }, r));
      hits.push(Object.assign({ el: b }, r));
    });
    y += bh + 3 + gap;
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
  if (o.k === 'pill') {
    box(o.x, o.y, o.w, o.h, o.h / 2, o.sel ? V('--you') : '#fff', o.sel ? null : V('--line'), 2);
    label(o.t, o.x + o.w / 2, o.y + o.h / 2, 12, o.sel ? '#fff' : V('--dim'), 800, 'center');
  } else if (o.k === 'tab') {
    let bg = '#fff', bd = V('--line'), sh = null, tc = V('--chalk'), sc = V('--dim');
    if (o.sel && o.cl) { bg = '#1c1544'; bd = '#3b2f7a'; sh = '#0a0720'; tc = '#ff8a1f'; sc = '#a79fd6'; }
    else if (o.sel) { bg = V('--you-lite'); bd = V('--you'); sh = V('--you-deep'); sc = V('--chalk'); }
    if (sh) box(o.x, o.y + 3, o.w, o.h, 16, sh);
    box(o.x, o.y, o.w, o.h, 16, bg, bd, 2);
    label(o.t, o.x + o.w / 2, o.y + 18, 16, tc, 900, 'center');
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
  const sig = CARD_IDS.map(id => sigOf($(id))).join('/') + lang + V('--you');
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
}

/* ---- touch: the card scrolls and takes taps; the scoreboard buttons take taps;
   everything else is a swipe or tap on the street ---- */
const emit = (type, e) => { for (const fn of listeners[type] || []) fn(e); };
let touch = null;
env.onTouch((type, e) => {
  const pt = type === 'end' ? (e.changedTouches[0] || e.touches[0]) : e.touches[0];
  if (type === 'start') {
    if (!pt) return;
    if (touch && touch.where === 'game') return emit('touchstart', e);
    touch = { x0: pt.clientX, y0: pt.clientY, x: pt.clientX, y: pt.clientY, moved: false, s0: cardScroll, where: 'game' };
    if (cardL && !$('card').hidden && inside(pt.clientX, pt.clientY, { x: cardL.x, y: cardL.y, w: cardL.cw, h: cardL.ch })) touch.where = 'card';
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
    else if (touch.where === 'card' && touch.moved && cardL) cardScroll = clamp(touch.s0 - (touch.y - touch.y0), 0, cardL.contentH - cardL.ch);
    return;
  }
  const t0 = touch;
  if (e.touches.length) return;
  touch = null;
  if (t0.where === 'game') return emit('touchend', e);
  if (t0.moved) return;
  if (t0.where === 'card' && cardL) {
    const x = t0.x - cardL.x - cardL.pad, y = t0.y - cardL.y + cardScroll;
    const h = cardL.hits.find(r => inside(x, y, r));
    if (h) h.el.click();
  } else if (t0.where && t0.where.el) t0.where.el.click();
});

/* Quiet while WeChat is in the background. */
env.onHide(() => { try { if (ac && ac.suspend) ac.suspend(); } catch (e) {} });
env.onShow(() => { try { if (ac && ac.resume) ac.resume(); } catch (e) {} });
