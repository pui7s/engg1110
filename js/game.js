'use strict';
/* 桃花源耕讀 —— 規則與互動：選農具、在田上點或拖；其餘的事都在畫裏點 */
(function () {
  const KEY = 'taohuayuan-save-v2', KEY1 = 'taohuayuan-save-v1';
  const $ = s => document.querySelector(s), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), reduce = FX.reduce;
  const I = (t, id, px = 48) => Art.icon(t, id, px), pic = (t, id, px = 48, alt = '') => `<img src="${I(t, id, px)}" width="${px}" height="${px}" alt="${alt}" draggable="false">`;
  const WX = { sun: ['晴', 'sun'], rain: ['雨', 'rain'], storm: ['暴雨', 'rain'], wind: ['大風', 'wind'], frost: ['霜', 'cold'], snow: ['雪', 'cold'], scorch: ['烈日', 'sun'] };
  const CATS = { sun: ['晴', 'sun'], rain: ['雨', 'rain'], wind: ['風', 'wind'], cold: ['霜雪', 'frost'] };
  const TOOLS = [['hoe', '鋤地'], ['seed', '播種'], ['water', '澆水'], ['fert', '施肥'], ['straw', '覆草'], ['sickle', '收成']];
  const RES = { coins: '錢', wood: '木', stone: '石' }, RED = '#ab3527', GREEN = '#2f6148', BLUE = '#2f627c';
  const BSHORT = { hut: '體力 +2', well: '一次澆一排', compost: '自動漚肥', fence: '擋大風', ditch: '排積水', coop: '下蛋捉蟲', granary: '賣價更高', wheel: '田不乾・種稻', house: '體力 +2', study: '農識更快', pavilion: '賞花', tree: '年年結桃' };
  const GRACE = 9, MAX_TREES = 6, SAPLING = 30, TREE_RANK = 1;
  let S = null, tool = null, seed = 'radish', mode = null, site = null, taps = 0, busy = false, sheet = null, tab = 'crops', sel = null, stroke = null, queue = [], modalOn = false, tipT = 0;

  /* ---------- 存檔 ---------- */
  const blank = () => ({ s: 0, crop: null, prog: 0, q: 100, m: 1, weeds: 0, bugs: 0, cover: 0, fert: 0, nfix: 0, last: null, vern: 0, ripeT: 0, dead: 0, sweet: 0 });
  const fresh = () => ({ v: 2, turn: 0, t: 6, year: 1, coins: 20, wood: 0, stone: 0, fert: 1, sta: 10, know: 0, hungry: false, inv: {}, seeds: { radish: 6 }, plots: Array.from({ length: 12 }, blank), built: {}, trees: [], weather: 'sun', next: 'rain', sign: 'yanzi', guess: null, learned: {}, terms: { 2: 1 }, asked: -1, firsts: {}, harvested: {}, goals: {}, ended: false, intro: false, mute: false });
  const okSave = d => d && (d.v === 2 || d.v === 1) && Array.isArray(d.plots) && d.plots.length === 12;
  const migrate = d => Object.assign(fresh(), d, { v: 2, intro: d.v === 2 && d.intro, plots: d.plots.map(p => Object.assign(blank(), p, { weeds: +p.weeds || 0, bugs: +p.bugs || 0 })) });
  function load() { for (const k of [KEY, KEY1]) try { const d = JSON.parse(localStorage.getItem(k)); if (okSave(d)) return migrate(d); } catch (e) { /* 讀不到就重新開始 */ } return null; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 存不了也照常玩 */ } }

  /* ---------- 推算 ---------- */
  const term = () => S.t / 3 | 0, hou = () => S.t % 3, temp = () => TEMP[term()];
  const rankIdx = () => { let r = 0; RANKS.forEach((k, i) => { if (S.know >= k.at) r = i; }); return r; };
  const maxSta = () => 10 + (S.built.hut ? 2 : 0) + (S.built.house ? 2 : 0) - (S.hungry ? 3 : 0);
  const inRange = (t, a, b) => a <= b ? t >= a && t <= b : t >= a || t <= b;
  const inSeason = (id, t = term()) => CROPS[id].sow.some(([a, b]) => inRange(t, a, b));
  const unlocked = id => rankIdx() >= CROPS[id].rank && (!CROPS[id].needs || !!S.built[CROPS[id].needs]);
  const item = id => CROPS[id] || GOODS[id], itemPic = (id, px) => CROPS[id] ? pic('crop', id, px) : pic('res', id, px), itemSrc = id => CROPS[id] ? I('crop', id) : I('res', id);
  const foodCount = () => Object.values(S.inv).reduce((a, b) => a + b, 0), sign = () => SIGNS.find(s => s.id === S.sign) || SIGNS[0], quizKey = () => S.year * 24 + term();
  const ALL = CROP_ORDER.concat(Object.keys(GOODS));
  const price = id => { const h = Math.abs(Math.sin((term() + 1) * 12.9898 + ALL.indexOf(id) * 78.233 + S.year * 3.7) * 43758.5453) % 1; return Math.max(1, Math.round(item(id).price * (.85 + h * .4) * (S.built.granary ? 1.15 : 1))); };
  const ripe = p => p.crop && !p.dead && p.prog >= CROPS[p.crop].grow;
  const stageOf = p => { if (!p.crop) return 0; const f = p.prog / CROPS[p.crop].grow; return f >= 1 ? 4 : f >= .68 ? 3 : f >= .34 ? 2 : f >= .1 ? 1 : 0; };
  const rateOf = (p, T) => { const k = CROPS[p.crop].kind; return (k === 'cool' ? [0, 1, 1, .5] : k === 'warm' ? [0, .5, 1, 1] : [.25, 1, 1, .5])[T]; };
  function rollWeather(tm) {
    let w = { sun: 50, rain: 25, wind: 10 };
    if (tm <= 2) { w.frost = [18, 12, 8][tm]; if (tm === 0) w.snow = 8; } else if (tm <= 5) { w.rain = 32; if (tm <= 4) w.frost = tm === 3 ? 4 : 2; }
    else if (tm <= 12) w = { sun: 34, scorch: tm >= 8 ? 20 : 8, rain: 22, storm: tm >= 8 ? 14 : 6, wind: 8 };
    else if (tm <= 15) { w = { sun: 55, rain: 20, wind: 12 }; if (tm === 13) w.storm = 6; } else if (tm === 16) w = { sun: 52, rain: 18, wind: 12, frost: 8 };
    else if (tm === 17) w = { sun: 46, rain: 14, wind: 12, frost: 24 }; else w = { sun: 42, wind: 12, frost: 22, snow: tm >= 19 ? 22 : 10, rain: tm === 18 ? 10 : 3 };
    let r = Math.random() * Object.values(w).reduce((a, b) => a + b, 0); for (const k in w) if ((r -= w[k]) <= 0) return k; return 'sun';
  }
  function pickSign(wx, tm) {
    const cat = WX[wx][1], ok = SIGNS.filter(s => (s.wx ? s.wx.includes(wx) : (s.accept || [s.cat]).includes(cat)) && (!s.terms || inRange(tm, s.terms[0], s.terms[1])) && s.id !== S.sign);
    const nu = ok.filter(s => !S.learned[s.id]), pool = nu.length && Math.random() < .65 ? nu : ok; return (pool[Math.random() * pool.length | 0] || SIGNS.find(s => s.cat === cat)).id;
  }

  /* ---------- 位置 ---------- */
  const stageBox = () => $('#scene').getBoundingClientRect();
  const polyAt = i => { const L = Scene.layout(), b = stageBox(); return L && L.polys[i].map(p => [p[0] + b.left, p[1] + b.top]); };
  const mid = i => { const p = polyAt(i); return [(p[0][0] + p[1][0] + p[2][0] + p[3][0]) / 4, (p[0][1] + p[2][1]) / 2]; };
  function plotAt(x, y) { for (let i = 0; i < 12; i++) { const p = polyAt(i); let inn = true; for (let k = 0; k < 4 && inn; k++) { const a = p[k], b = p[(k + 1) % 4]; if ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) < 0) inn = false; } if (inn) return i; } return -1; }
  const center = el => { const b = el.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };
  const wiggle = el => { if (!el) return; el.classList.remove('wiggle'); void el.offsetWidth; el.classList.add('wiggle'); };

  /* ---------- 農識 ---------- */
  function gain(n, x, y) {
    const a = rankIdx(); S.know += Math.ceil(n * (S.built.study ? 1.5 : 1)); const b = rankIdx();
    if (x !== undefined) FX.fly(I('res', 'know'), x, y, $('#bookBtn'), Math.min(4, n));
    if (b > a) { const got = CROP_ORDER.filter(id => CROPS[id].rank > a && CROPS[id].rank <= b); later(() => modal(`<div class="big-seal">${RANKS[b].n}</div><div class="pics">${got.map(id => `<figure>${pic('crop', id, 76)}<figcaption>${CROPS[id].name}</figcaption></figure>`).join('')}${a < TREE_RANK && b >= TREE_RANK ? `<figure>${pic('bld', 'tree', 76)}<figcaption>桃樹</figcaption></figure>` : ''}</div>`, '好', 'petal')); }
  }
  const first = (k, n, x, y) => { if (S.firsts[k]) return; S.firsts[k] = 1; gain(n, x, y); };

  /* ---------- 田裏的手工 ---------- */
  function resetCrop(p) { Object.assign(p, { crop: null, prog: 0, q: 100, weeds: 0, bugs: 0, cover: 0, fert: 0, vern: 0, ripeT: 0, dead: 0, sweet: 0 }); }
  function reason(a, i) {
    const p = S.plots[i];
    if (a === 'hoe') return p.s === 0 || p.dead ? '' : p.crop ? '有莊稼' : '翻好了';
    if (p.s === 0) return '先鋤地';
    if (a === 'sickle' && p.dead) return '';
    if (a === 'seed') return p.crop ? '種了' : !unlocked(seed) ? '還不能種' : S.seeds[seed] > 0 || S.coins >= CROPS[seed].seed ? '' : '沒種子';
    if (!p.crop) return '先播種'; if (p.dead) return '枯了';
    if (a === 'water') return p.m >= 3 ? '夠濕了' : '';
    if (a === 'fert') return p.fert ? '施過了' : S.fert > 0 ? '' : '沒肥料';
    if (a === 'straw') return p.cover > 0 ? '蓋好了' : '';
    return ripe(p) ? '' : '還沒熟';
  }
  function pull(i) { const p = S.plots[i], [x, y] = mid(i); p.weeds--; FX.burst('weed', x, y, 20); Sound.sfx('pull'); Scene.work(i); first('weed', 2, x, y); refresh(); }
  function useTool(i, down) {
    if (busy || modalOn || mode === 'build') return;
    const p = S.plots[i], [x, y] = mid(i);
    if (p.weeds > 0 && (down ? !(tool === 'sickle' && ripe(p)) : !tool)) return pull(i);
    if (!tool) { if (down) showTip(i); return; }
    const why = reason(tool, i); if (why) { if (down) { FX.pop(why, x, y, RED); Sound.sfx('no'); } return; }
    const free = p.dead, cost = free ? 0 : tool === 'hoe' ? 2 : 1;
    if (S.sta < cost) { FX.pop('沒力氣了', x, y, RED); Sound.sfx('no'); wiggle($('#rest')); stroke = null; return; }
    S.sta -= cost; FX.swing(); Scene.work(i);
    if (tool === 'hoe') {
      FX.burst('soil', x, y, 22); Sound.sfx('dig');
      if (free) { p.last = p.crop; resetCrop(p); } else { p.s = 1; p.m = 1; for (const [k, r] of [['wood', .7], ['stone', .5]]) if (Math.random() < r) { S[k]++; FX.fly(I('res', k), x, y, $('#r-' + k)); } first('till', 2, x, y); }
    } else if (tool === 'seed') {
      const c = CROPS[seed]; if (S.seeds[seed] > 0) S.seeds[seed]--; else { S.coins -= c.seed; FX.pop('−' + c.seed, ...center($('#r-coins')), RED); }
      const nf = p.nfix, rep = p.last === seed && !c.perennial && !c.paddy; resetCrop(p); p.crop = seed; FX.burst('seed', x, y, 16); Sound.sfx('seed');
      if (nf) { p.q = 115; p.nfix = 0; FX.pop('豆茬肥田！', x, y - 20, GREEN); } else if (rep) { p.q = 85; FX.pop('該輪作了', x, y - 20, RED); } else if (!inSeason(seed)) FX.pop('不合時令', x, y - 20, RED);
      first('sow', 2, x, y);
    } else if (tool === 'water') {
      const list = S.built.well ? [0, 1, 2, 3].map(k => (i / 4 | 0) * 4 + k).filter(k => S.plots[k].s === 1) : [i]; list.forEach(k => { S.plots[k].m = 3; FX.burst('water', ...mid(k), 22); }); Sound.sfx('water'); first('water', 1, x, y);
    } else if (tool === 'fert') { p.fert = 1; S.fert--; FX.burst('fert', x, y, 18); Sound.sfx('dig'); first('fert', 2, x, y); }
    else if (tool === 'straw') { p.cover = 3; FX.burst('straw', x, y, 22); Sound.sfx('pull'); first('cover', 2, x, y); }
    else if (p.dead) { p.last = p.crop; resetCrop(p); FX.burst('weed', x, y, 12); }
    else harvest(i, x, y);
    refresh();
  }
  function harvest(i, x, y) {
    const p = S.plots[i], c = CROPS[p.crop]; let n = Math.max(1, Math.round(c.yield * p.q / 100 * (p.fert ? 1.25 : 1)));
    if (c.vern && p.vern < 3) { FX.pop('沒過冬，不抽穗', x, y, RED); n = 0; }
    else {
      S.inv[c.id] = (S.inv[c.id] || 0) + n; FX.burst('spark', x, y, 26); FX.fly(I('crop', c.id), x, y, $('#r-food'), n); FX.pop('+' + n, x, y, p.q >= 110 ? RED : GREEN); if (p.sweet) FX.pop('經霜更甜', x, y - 28, BLUE); Sound.sfx('win');
      if (!S.harvested[c.id]) { S.harvested[c.id] = 1; gain(5, x, y); } else gain(1);
    }
    p.last = c.id; if (c.perennial) { p.prog = c.grow - c.regrow; p.ripeT = 0; p.fert = 0; p.q = Math.max(p.q, 80); } else { resetCrop(p); if (c.nfix) p.nfix = 1; }
  }
  function showTip(i) {
    const p = S.plots[i], el = $('#tip'), b = stageBox(), [x] = mid(i), y = polyAt(i)[0][1]; let h;
    if (p.s === 0) h = pic('tool', 'hoe', 40); else if (!p.crop) h = pic('crop', seed, 40) + '<b>？</b>'; else if (p.dead) h = pic('sprout', 'x', 40) + '<b class="no">枯</b>' + pic('tool', 'hoe', 30);
    else { const c = CROPS[p.crop], f = clamp(p.prog / c.grow, 0, 1), q = p.q >= 105 ? 3 : p.q >= 70 ? 2 : 1; h = `${pic('crop', p.crop, 46)}<div><b>${c.name}</b><span class="stars" aria-label="長勢 ${q}/3">${'★'.repeat(q)}<i>${'★'.repeat(3 - q)}</i></span><span class="grow"><i style="width:${f * 100}%"></i></span><span class="drops" aria-label="水分 ${p.m}/3">${[1, 2, 3].map(k => `<i class="${p.m >= k ? 'on' : ''}"></i>`).join('')}</span></div>`; }
    el.innerHTML = h; el.hidden = false; const w = el.offsetWidth; el.style.left = clamp(x - b.left - w / 2, 6, b.width - w - 6) + 'px'; el.style.top = Math.max(6, y - b.top - el.offsetHeight - 4) + 'px'; clearTimeout(tipT); tipT = setTimeout(() => { el.hidden = true; }, 2600);
  }

  /* ---------- 畫中可點之處 ---------- */
  const HOTS = [['sky', '看天象', 'tool', 'look'], ['elder', '問田翁', 'res', 'know'], ['market', '市集', 'res', 'coins'], ['wood', '砍柴', 'tool', 'axe'], ['stone', '拾石', 'res', 'stone'], ['fish', '釣魚', 'tool', 'rod']];
  function onHot(id) {
    if (busy || modalOn || Mini.active()) return; hideTip(); if (mode) setMode(null);
    if (id === 'sky') return skyModal(); if (id === 'elder') return elder(); if (id === 'market') return openSheet('market');
    const el = $(`[data-hot=${id}]`), [x, y] = center(el);
    if (S.sta < 2) { FX.pop('沒力氣了', x, y, RED); Sound.sfx('no'); wiggle($('#rest')); return; }
    S.sta -= 2; Scene.go({ wood: 'hill', stone: 'rock', fish: 'river' }[id]); refresh();
    Mini.open(id, $('#app'), (n, cx, cy) => {
      if (id === 'fish') { S.inv.fish = (S.inv.fish || 0) + n; } else S[id] += n;
      if (n) { FX.fly(I('res', id), cx, cy, $(id === 'fish' ? '#r-food' : '#r-' + id), n); FX.pop('+' + n, cx, cy, GREEN); Sound.sfx('win'); first(id, 1); } else FX.pop('空手而歸', cx, cy, RED); refresh();
    });
  }
  let vigStop = null;
  function runVig(cv, id) { if (!cv) return; const c = cv.getContext('2d'), n = cv.width; let on = true; vigStop && vigStop(); vigStop = () => { on = false; }; const t0 = performance.now(); (function f(now) { if (!on || !cv.isConnected) return; Art.vig(c, n, id, reduce ? 2 : (now - t0) / 1000); if (!reduce) requestAnimationFrame(f); })(t0); }
  function skyModal() {
    const sg = sign();
    modal(`<canvas class="vig" width="480" height="480" role="img" aria-label="${sg.obs}"></canvas><p class="ask">接下來是什麼天？</p><div class="pick four">${Object.entries(CATS).map(([k, [n, ic]]) => `<button type="button" data-guess="${k}" class="${S.guess === k ? 'on' : ''}">${pic('wx', ic, 60)}<span>${n}</span></button>`).join('')}</div>`, null, null, true); runVig($('#over .vig'), sg.id);
  }
  function elder() {
    if (S.asked === quizKey()) { // 今天問過了：指點眼下可種之物
      const now = CROP_ORDER.filter(id => inSeason(id) && unlocked(id));
      modal(`<p class="ask">${TERMS[term()].n}，種什麼好？</p><div class="pick">${now.length ? now.map(id => `<button type="button" data-seed="${id}">${pic('crop', id, 72)}<span>${CROPS[id].name}</span></button>`).join('') : ['axe', 'rod', 'hammer'].map(k => `<span class="cell">${pic('tool', k, 64)}</span>`).join('')}</div>`, null, null, true); return;
    }
    const pickN = (a, n) => a.slice().sort(() => Math.random() - .5).slice(0, n), kinds = ['sign', 'frost']; if (CROP_ORDER.some(id => inSeason(id))) kinds.push('sow', 'sow');
    const k = kinds[Math.random() * kinds.length | 0]; let q, opts, right, why, vid = null;
    if (k === 'sow') { const r = pickN(CROP_ORDER.filter(id => inSeason(id)), 1)[0]; right = r; opts = pickN([r, ...pickN(CROP_ORDER.filter(id => !inSeason(id)), 2)], 3).map(id => [id, pic('crop', id, 84), CROPS[id].name]); q = `${TERMS[term()].n}種哪個？`; why = CROPS[r].how; }
    else if (k === 'frost') { const r = pickN(CROP_ORDER.filter(id => CROPS[id].frost === 'kill'), 1)[0]; right = r; opts = pickN([r, ...pickN(CROP_ORDER.filter(id => CROPS[id].frost !== 'kill'), 2)], 3).map(id => [id, pic('crop', id, 84), CROPS[id].name]); q = '哪個最怕霜？'; why = `${CROPS[r].name}一遇霜就凍死，霜降前要收。`; }
    else { const s = pickN(SIGNS.filter(x => !x.accept), 1)[0]; vid = s.id; right = s.cat; opts = Object.entries(CATS).map(([c, [n, ic]]) => [c, pic('wx', ic, 60), n]); q = '看這天象，會變什麼天？'; why = s.say; }
    modal(`${vid ? '<canvas class="vig sm" width="360" height="360"></canvas>' : ''}<p class="ask">${q}</p><div class="pick ${opts.length === 4 ? 'four' : ''}">${opts.map(([id, h, n]) => `<button type="button" data-quiz="${id}">${h}<span>${n}</span></button>`).join('')}</div><p class="why" hidden></p>`, null, null, true);
    if (vid) runVig($('#over .vig'), vid);
    $('#over').querySelectorAll('[data-quiz]').forEach(b => b.addEventListener('click', () => {
      if (S.asked === quizKey()) return; S.asked = quizKey(); const ok = b.dataset.quiz === right, [x, y] = center(b);
      $('#over').querySelectorAll('[data-quiz]').forEach(o => { o.classList.add(o.dataset.quiz === right ? 'yes' : 'dim'); o.disabled = true; });
      const w = $('#over .why'); w.textContent = why; w.hidden = false; if (ok) { FX.burst('spark', x, y, 30); Sound.sfx('win'); } else { FX.pop('再想想', x, y, RED); Sound.sfx('no'); } S.firsts.elder = 1; gain(ok ? 4 : 1, x, y); refresh();
    }));
  }

  /* ---------- 彈出的一張畫 ---------- */
  function modal(html, btn, fx, closable) {
    modalOn = true; hideTip(); const o = $('#over'); o.innerHTML = `<div class="card" role="dialog" aria-modal="true">${closable ? '<button type="button" class="x" data-close aria-label="關閉">×</button>' : ''}${html}${btn ? `<button type="button" class="ok" data-close>${btn}</button>` : ''}</div>`; o.hidden = false; o.dataset.soft = closable ? 1 : '';
    const f = o.querySelector('.ok,.pick button'); if (f) f.focus({ preventScroll: true }); if (fx) for (let k = 0; k < 6; k++) setTimeout(() => FX.burst(fx, innerWidth * (.2 + Math.random() * .6), innerHeight * (.2 + Math.random() * .3), 16), k * 130); tutor();
  }
  function closeModal() { if (!modalOn) return; modalOn = false; $('#over').hidden = true; $('#over').innerHTML = ''; vigStop && vigStop(); next(); tutor(); }
  function later(fn) { queue.push(fn); if (!modalOn && !busy && !sheet) setTimeout(next, 500); }
  function next() { if (!modalOn && !busy && !sheet && !Mini.active() && queue.length) queue.shift()(); }

  /* ---------- 歇息：過一候 ---------- */
  function endTurn() {
    if (busy || modalOn || Mini.active()) return; busy = true; closeSheet(true); setMode(null); hideTip(); Sound.sfx('night');
    const T0 = temp(), pe = [], bad = (i, ic, t) => pe.push([i, I(...ic), t, RED]), good = (i, ic, t) => pe.push([i, I(...ic), t, GREEN]);
    S.plots.forEach((p, i) => {
      if (p.s !== 1 || !p.crop || p.dead) return; const c = CROPS[p.crop]; let r = rateOf(p, T0);
      if (c.kind === 'cool' && T0 === 3) p.q -= 6; if (c.kind === 'warm' && T0 === 0) p.q -= 30; if (c.kind === 'cool' && T0 === 0 && !c.perennial) p.q -= 8;
      if (!c.drought && T0 > 0) { const need = c.thirsty ? 2 : 1; if (p.m < need) { r *= p.m === 0 ? 0 : .5; p.q -= p.m === 0 ? 12 : 5; } }
      r *= 1 - .18 * p.weeds; p.q -= p.weeds * (c.weedy ? 5 : 3) + p.bugs * 5; if (p.fert) r *= 1.25; if (c.vern && T0 === 0) p.vern++;
      const was = ripe(p); if (was) { p.ripeT++; if (p.ripeT > c.hold) p.q -= 9; } else { p.prog = Math.min(c.grow, p.prog + r); if (ripe(p)) good(i, ['crop', c.id], '熟了！'); }
      if (p.cover > 0) p.cover--; if (p.q <= 0) { p.dead = 1; bad(i, ['dead', 'x'], '枯了'); }
    });
    S.turn++; S.t++; if (S.t >= 72) { S.t = 0; S.year++; }
    const wx = S.weather = S.next, tm = term(), T = TEMP[tm], newTerm = S.t % 3 === 0, wet = wx === 'rain' || wx === 'storm';
    S.plots.forEach((p, i) => {
      if (p.s !== 1) return;
      if (wet || wx === 'snow') p.m = 3; else if (wx === 'scorch') p.m = Math.max(0, p.m - 2); else if ((wx === 'sun' || wx === 'wind') && T > 0) p.m = Math.max(0, p.m - 1); if (S.built.wheel) p.m = Math.max(p.m, 2);
      if (!p.crop || p.dead) return; const c = CROPS[p.crop], f = p.prog / c.grow;
      if (wx === 'frost' || wx === 'snow') { if (c.frost === 'kill') { if (p.cover > 0) good(i, ['tool', 'straw'], '保住了'); else { p.dead = 1; bad(i, ['wx', 'frost'], '凍死了'); } } else if (c.frost === 'sweet' && f >= .5 && !p.sweet) { p.sweet = 1; p.q = Math.min(130, p.q + 20); good(i, ['wx', 'frost'], '更甜了'); } if (wx === 'snow' && c.kind === 'winter') { p.q = Math.min(130, p.q + 8); good(i, ['wx', 'snow'], '雪被'); } }
      if (wx === 'storm' && !S.built.ditch && !c.paddy && Math.random() < .35) { if (f < .3 && Math.random() < .5) { p.dead = 1; bad(i, ['wx', 'storm'], '沖走了'); } else { p.q -= 22; bad(i, ['wx', 'storm'], '積水'); } }
      if (wx === 'wind' && !S.built.fence && c.tall && f > .4 && Math.random() < .35) { p.q -= 18; bad(i, ['wx', 'wind'], '吹倒了'); }
      if (wx === 'scorch' && c.kind === 'cool') p.q -= 6; if (wet && c.id === 'wheat' && f >= 1) { p.q -= 25; bad(i, ['wx', 'rain'], '發芽了'); }
      if (p.q <= 0 && !p.dead) { p.dead = 1; bad(i, ['dead', 'x'], '枯了'); } if (p.dead) return;
      if (S.turn >= 2 && T > 0 && p.weeds < 3 && Math.random() < .16 * (T >= 2 ? 1.5 : 1) * (wet ? 1.5 : 1)) p.weeds += p.weeds < 2 && Math.random() < .4 ? 2 : 1;
      if (S.turn >= 3 && T >= 2 && p.bugs < 3 && Math.random() < .15 * (S.built.coop ? .25 : 1)) p.bugs++;
    });
    const gifts = []; if (S.built.coop) { S.inv.egg = (S.inv.egg || 0) + 1; gifts.push(['egg', 1, '#r-food', 'coop']); }
    if (newTerm) { const f = (S.built.compost ? 1 : 0) + (S.built.coop ? 1 : 0); if (f) { S.fert += f; gifts.push(['fert', f, '#r-fert', S.built.compost ? 'compost' : 'coop']); } }
    if (S.t === 30 && S.trees.length) { const n = S.trees.filter(x => S.turn - x >= 18).length; if (n) { S.inv.peach = (S.inv.peach || 0) + n * 6; gifts.push(['peach', n * 6, '#r-food', 'study']); } }
    let ate = false; if (S.turn >= GRACE) { const ids = Object.keys(S.inv).filter(k => S.inv[k] > 0).sort((a, b) => item(a).price - item(b).price); if (ids.length) { S.inv[ids[0]]--; S.hungry = false; ate = true; } else S.hungry = true; }
    const sg = sign(), cat = WX[wx][1], guess = S.guess;
    if (guess) { const ok = guess === cat || !!(sg.accept && sg.accept.includes(guess) && sg.accept.includes(cat)), nu = !S.learned[sg.id]; S.learned[sg.id] = 1;
      queue.unshift(() => { modal(`<canvas class="vig sm" width="360" height="360"></canvas><div class="verdict">${pic('wx', CATS[guess][1], 58, '猜' + CATS[guess][0])}<b class="stamp ${ok ? '' : 'miss'}">${ok ? '準' : '差'}</b>${pic('wx', wx, 58, '來了' + WX[wx][0])}</div><p class="say">${sg.say}</p><details><summary>為什麼？</summary><p>${sg.why}</p></details>`, '記下了', ok ? 'spark' : null); runVig($('#over .vig'), sg.id); Sound.sfx(ok ? 'win' : 'no'); gain(ok ? (nu ? 3 : 2) : nu ? 1 : 0, innerWidth / 2, innerHeight / 2); refresh(); }); }
    if (newTerm && !S.terms[tm]) { S.terms[tm] = 1; S.know++; }
    S.next = rollWeather((((S.t + 1) % 72) / 3) | 0); S.sign = pickSign(S.next, tm); S.guess = null; S.sta = maxSta(); save();
    // 天黑天亮
    const v = $('#veil'), dur = reduce ? 500 : newTerm ? 1900 : 1050; $('#vTerm').textContent = TERMS[tm].n; $('#vHou').textContent = newTerm ? TERMS[tm].say : HOU_NAME[hou()]; drawRing($('#vRing'), true); $('#vWx').src = I('wx', wx, 72); v.classList.toggle('long', newTerm); v.classList.add('on');
    setTimeout(() => { refresh(); Scene.go('home'); }, 380);
    setTimeout(() => { v.classList.remove('on'); }, dur);
    setTimeout(() => {
      busy = false; pe.forEach(([i, src, t, col], k) => setTimeout(() => { const [x, y] = mid(i); FX.float(src, x, y, 44); FX.pop(t, x, y + 26, col); }, k * 90));
      const L = Scene.layout(), b = stageBox(); gifts.forEach(([id, n, el, st], k) => setTimeout(() => FX.fly(I('res', id), L.site[st][0] + b.left, L.site[st][1] + b.top - 10, $(el), n), 250 + k * 250));
      if (wx === 'storm' || wx === 'wind') { $('#stage').classList.add('shake'); setTimeout(() => $('#stage').classList.remove('shake'), 600); }
      if (S.hungry) FX.pop('肚子餓了', ...center($('#r-food')).map((q, k) => k ? q + 60 : q), RED); else if (ate) FX.pop('−1', ...center($('#r-food')).map((q, k) => k ? q + 56 : q), BLUE);
      goals(); refresh(); setTimeout(next, pe.length ? 900 : 250);
    }, dur + 260);
  }

  /* ---------- 心願 ---------- */
  const tilled = () => S.plots.filter(p => p.s === 1).length, cnt = o => Object.keys(o).length;
  const GP = { home: () => [S.built.hut ? 1 : 0, 1], land: () => [Math.min(10, tilled()) + (S.built.wheel ? 2 : 0), 12], peach: () => [S.trees.length, 4], fowl: () => [S.built.coop ? 1 : 0, 1], store: () => [Math.min(40, foodCount()) + (S.built.granary ? 10 : 0), 50], wise: () => [Math.min(24, cnt(S.terms)) + Math.min(12, cnt(S.learned)), 36], joy: () => [(S.built.study ? 1 : 0) + (S.built.pavilion ? 1 : 0), 2] };
  const GI = { home: ['bld', 'hut'], land: ['bld', 'wheel'], peach: ['bld', 'tree'], fowl: ['bld', 'coop'], store: ['bld', 'granary'], wise: ['res', 'know'], joy: ['bld', 'pavilion'] };
  function goals() {
    GOALS.forEach(g => { const [a, b] = GP[g.id](); if (!S.goals[g.id] && a >= b) { S.goals[g.id] = 1; S.know += 5; later(() => modal(`${pic(...GI[g.id], 150)}<div class="big-seal">${g.n}</div><p class="say">${g.quote}</p>`, '好', 'petal')); } });
    if (!S.ended && GOALS.every(g => S.goals[g.id])) { S.ended = true; later(() => modal(`<div class="pics">${GOALS.map(g => pic(...GI[g.id], 64)).join('')}</div><div class="big-seal">得償所願</div><p class="say">從一無所有，到良田美池。</p>`, '繼續耕讀', 'petal')); }
  }

  /* ---------- 工具列與托盤 ---------- */
  function setTool(id) { if (mode) setMode(null); tool = tool === id ? null : id; hideTip(); Sound.sfx('tick'); tray(); dock(); cursor(); tutor(); }
  function setMode(m) { mode = m; site = null; taps = 0; if (m) tool = null; tray(); dock(); marker(); cursor(); }
  const cursor = () => FX.cursor(tool ? tool === 'seed' ? I('crop', seed) : I('tool', tool) : null);
  function dock() {
    $('#tools').innerHTML = TOOLS.map(([id, n], k) => `<button type="button" data-tool="${id}" class="${tool === id ? 'on' : ''}" aria-pressed="${tool === id}" title="${n}（${k + 1}）">${id === 'seed' ? pic('crop', seed, 46) : pic('tool', id, 46)}<span>${n}</span></button>`).join('');
    $('#buildBtn').classList.toggle('on', mode === 'build'); $('#buildBtn').setAttribute('aria-pressed', mode === 'build');
  }
  const cal = id => `<span class="cal" aria-hidden="true">${TERMS.map((_, t) => `<i class="${inSeason(id, t) ? 's' : ''}${t === term() ? ' n' : ''}"></i>`).join('')}</span>`;
  const costHtml = c => Object.entries(c).map(([k, n]) => `<span class="${S[k] < n ? 'no' : ''}">${pic('res', k, 18, RES[k])}${n}</span>`).join('');
  function tray() {
    const el = $('#tray'), sc = el.scrollLeft;
    if (tool === 'seed') el.innerHTML = CROP_ORDER.map(id => { const c = CROPS[id], ok = unlocked(id), n = S.seeds[id] || 0; return ok ? `<button type="button" data-seedpick="${id}" class="${seed === id ? 'on ' : ''}${inSeason(id) ? 'season' : ''}">${pic('crop', id, 52)}<b>${c.name}</b>${cal(id)}<span class="cost">${n ? '×' + n : pic('res', 'coins', 16, '錢') + c.seed}</span></button>` : `<span class="lock" title="${c.name}">${pic('crop', id, 52)}<b>？</b><span class="cost">${c.needs && rankIdx() >= c.rank ? pic('bld', c.needs, 22) : RANKS[c.rank].n}</span></span>`; }).join('');
    else if (mode === 'build') el.innerHTML = BUILDINGS.filter(b => !S.built[b.id]).map(b => { const lk = b.req && !S.built[b.req]; return `<button type="button" data-build="${b.id}" class="${site === b.id ? 'on' : ''}" ${lk ? 'disabled' : ''}>${pic('bld', b.id, 62)}<b>${b.name}</b><small>${BSHORT[b.id]}</small><span class="cost">${costHtml(b.cost)}</span></button>`; }).join('') + (S.trees.length < MAX_TREES ? `<button type="button" data-build="tree" class="${site === 'tree' ? 'on' : ''}" ${rankIdx() < TREE_RANK ? 'disabled' : ''}>${pic('bld', 'tree', 62)}<b>桃樹</b><small>${BSHORT.tree}</small><span class="cost">${costHtml({ coins: SAPLING })}</span></button>` : '');
    else el.innerHTML = ''; el.hidden = !el.innerHTML; el.scrollLeft = sc;
  }
  const costOf = id => id === 'tree' ? { coins: SAPLING } : BUILDINGS.find(b => b.id === id).cost;
  const lack = id => Object.entries(costOf(id)).find(([k, n]) => S[k] < n);
  function pickBuild(id, el) { const l = lack(id); if (l) { FX.pop(RES[l[0]] + '不夠', ...center(el), RED); Sound.sfx('no'); wiggle($('#r-' + l[0])); site = null; } else { site = id; taps = 0; Sound.sfx('tick'); } tray(); marker(); }
  function marker() {
    const m = $('#marker'); if (!site) { m.hidden = true; return; } const L = Scene.layout(), p = site === 'tree' ? L.orchard[S.trees.length] : L.site[site];
    m.innerHTML = `${pic('bld', site, 96)}<span class="ham">${pic('tool', 'hammer', 34)}</span><span class="tapbar"><i style="width:${taps * 25}%"></i></span>`; m.style.left = clamp(p[0], 50, L.w - 50) + 'px'; m.style.top = clamp(p[1], 100, L.h - 4) + 'px'; m.hidden = false;
  }
  function hammer() {
    if (!site || busy) return; if (lack(site)) return setMode(null); const m = $('#marker'), [x, y] = center(m); taps++; FX.burst('chip', x, y + 20, 14); Sound.sfx('chop'); wiggle(m); m.querySelector('.tapbar i').style.width = taps * 25 + '%';
    if (taps < 4) return; const id = site; Object.entries(costOf(id)).forEach(([k, n]) => { S[k] -= n; }); if (id === 'tree') S.trees.push(S.turn); else S.built[id] = 1; if (id === 'hut' || id === 'house') S.sta += 2;
    FX.burst('dust', x, y + 30, 26); FX.burst(id === 'tree' ? 'petal' : 'spark', x, y, 34); FX.pop(BSHORT[id], x, y - 30, GREEN); Sound.sfx('win'); setMode(null); gain(3, x, y); goals(); refresh();
  }

  /* ---------- 市集與農書 ---------- */
  function openSheet(k) { if (busy || modalOn) return; hideTip(); setMode(null); tool = null; dock(); tray(); cursor(); sheet = k; sel = null; drawSheet(); $('#sheet').hidden = false; tutor(); }
  function closeSheet(q) { if (!sheet) return; sheet = null; $('#sheet').hidden = true; if (!q) { next(); tutor(); } }
  function drawSheet() {
    const B = $('#sheetBody'), T = $('#sheetTitle'), sc = B.scrollTop; B.dataset.tab = '';
    if (sheet === 'market') {
      T.innerHTML = '市集'; const own = ALL.filter(id => S.inv[id] > 0);
      B.innerHTML = `<h3>賣</h3><div class="grid">${own.length ? own.map(id => `<div class="tile"><button type="button" data-sell="${id}" aria-label="賣一份${item(id).name}">${itemPic(id, 66)}<em>${S.inv[id]}</em><span class="cost">${pic('res', 'coins', 18, '錢')}${price(id)}</span></button><button type="button" class="all" data-sellall="${id}">全賣</button></div>`).join('') : `<p class="empty">${pic('res', 'food', 60)}還沒有收成</p>`}</div><h3>買</h3><div class="grid">${CROP_ORDER.map(id => { const c = CROPS[id], ok = unlocked(id); return `<div class="tile ${inSeason(id) ? 'season' : ''} ${ok ? '' : 'lock'}"><button type="button" data-buy="${id}" ${ok ? '' : 'disabled'} aria-label="買${c.name}種子">${pic('crop', id, 66)}${S.seeds[id] ? `<em>${S.seeds[id]}</em>` : ''}<b>${ok ? c.name : RANKS[c.rank].n}</b>${cal(id)}<span class="cost">${pic('res', 'coins', 18, '錢')}${c.seed}</span></button></div>`; }).join('')}</div>`;
    } else {
      T.innerHTML = [['crops', '作物'], ['signs', '天象'], ['goals', '心願'], ['more', '其他']].map(([k, n]) => `<button type="button" data-tab="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join(''); B.dataset.tab = tab;
      if (tab === 'crops') { const c = CROPS[sel || seed]; B.innerHTML = `<div class="feature">${pic('crop', c.id, 130)}<div><h3>${c.name}</h3>${cal(c.id)}<div class="traits">${pic('wx', c.kind === 'warm' ? 'sun' : 'frost', 34, c.kind === 'warm' ? '喜溫' : '喜涼')}<span>${{ cool: '喜涼', warm: '喜暖', winter: '越冬' }[c.kind]}</span>${pic('wx', 'snow', 34, '霜')}<span>${{ kill: '怕霜', ok: '耐霜', sweet: '霜後更甜' }[c.frost]}</span>${c.thirsty ? `${pic('tool', 'water', 34)}<span>愛水</span>` : c.drought ? `${pic('wx', 'scorch', 34)}<span>耐旱</span>` : ''}${c.nfix ? `${pic('res', 'fert', 34)}<span>肥田</span>` : ''}</div><details><summary>細說</summary><p>${c.lore}</p></details></div></div><div class="grid">${CROP_ORDER.map(id => `<div class="tile ${id === c.id ? 'on' : ''} ${S.harvested[id] ? '' : 'faint'}"><button type="button" data-sel="${id}" aria-label="${CROPS[id].name}">${pic('crop', id, 60)}</button></div>`).join('')}</div>`; }
      else if (tab === 'signs') { B.innerHTML = `${sel ? `<div class="feature"><canvas class="vig" width="360" height="360"></canvas><div>${pic('wx', CATS[SIGNS.find(s => s.id === sel).cat][1], 54)}<p class="say">${SIGNS.find(s => s.id === sel).say}</p><p>${SIGNS.find(s => s.id === sel).why}</p></div></div>` : ''}<div class="grid vigs">${SIGNS.map(s => S.learned[s.id] ? `<button type="button" data-sel="${s.id}" aria-label="${s.say}"><canvas width="140" height="140" data-v="${s.id}"></canvas>${pic('wx', CATS[s.cat][1], 26)}</button>` : '<span class="unk">？</span>').join('')}</div>`; B.querySelectorAll('[data-v]').forEach(c => Art.vig(c.getContext('2d'), 140, c.dataset.v, 2)); if (sel) runVig(B.querySelector('.vig'), sel); }
      else if (tab === 'goals') B.innerHTML = `<div class="grid goals">${GOALS.map(g => { const [a, b] = GP[g.id](), d = S.goals[g.id]; return `<div class="goal ${d ? 'done' : ''}">${pic(...GI[g.id], 84)}<b>${g.n}</b><small>${g.d}</small><span class="grow"><i style="width:${(d ? 1 : a / b) * 100}%"></i></span></div>`; }).join('')}</div>`;
      else B.innerHTML = `<div class="more"><p>${pic('res', 'know', 40)} ${RANKS[rankIdx()].n}・農識 ${S.know}</p><button type="button" class="ok ghost" data-reset>重新開始</button></div>`;
    }
    B.scrollTop = sc;
  }
  function sheetClick(e) {
    const b = e.target.closest('button'); if (!b) { if (e.target.id === 'sheet') closeSheet(); return; } const d = b.dataset, [x, y] = center(b);
    if (b.id === 'sheetX') return closeSheet(); if (d.tab) { tab = d.tab; sel = null; return drawSheet(); } if (d.sel) { sel = d.sel; if (tab === 'crops') return drawSheet(); drawSheet(); $('#sheetBody').scrollTop = 0; return; }
    if (d.sell || d.sellall) { const id = d.sell || d.sellall, n = d.sell ? 1 : S.inv[id]; if (!S.inv[id]) return; S.inv[id] -= n; S.coins += n * price(id); FX.fly(I('res', 'coins'), x, y, $('#r-coins'), n); FX.pop('+' + n * price(id), x, y, GREEN); Sound.sfx('coin'); S.firsts.sold = 1; }
    else if (d.buy) { const c = CROPS[d.buy]; if (S.coins < c.seed) { FX.pop('錢不夠', x, y, RED); Sound.sfx('no'); return; } S.coins -= c.seed; S.seeds[c.id] = (S.seeds[c.id] || 0) + 1; seed = c.id; FX.pop('+1', x, y, GREEN); FX.burst('seed', x, y, 10); Sound.sfx('coin'); }
    else if ('reset' in d) { if (b.dataset.sure) { const m = S.mute; S = fresh(); S.mute = m; seed = 'radish'; closeSheet(); refresh(); intro(); return; } b.dataset.sure = 1; b.textContent = '再按一次，全部重來'; return; }
    else return; refresh(); drawSheet();
  }

  /* ---------- 畫面 ---------- */
  function drawRing(cv, big) {
    const c = cv.getContext('2d'), n = cv.width, r = n / 2, TAU = Math.PI * 2, col = ['#7fa66a', '#c9567a', '#cf8a32', '#7d93a6']; c.clearRect(0, 0, n, n);
    for (let k = 0; k < 24; k++) { const a = k / 24 * TAU - Math.PI / 2, now = k === term(); c.beginPath(); c.arc(r, r, r * (now ? .97 : .88), a + .02, a + TAU / 24 - .02); c.arc(r, r, r * .62, a + TAU / 24 - .02, a + .02, true); c.closePath(); c.globalAlpha = now ? 1 : S.terms[k] ? .62 : .26; c.fillStyle = now ? '#ab3527' : col[k / 6 | 0]; c.fill(); }
    c.globalAlpha = 1; const a = (S.t + .5) / 72 * TAU - Math.PI / 2; c.strokeStyle = '#1f1c18'; c.lineWidth = n * .026; c.beginPath(); c.arc(r, r, r * .56, 0, TAU); c.stroke(); c.fillStyle = '#1f1c18'; c.beginPath(); c.arc(r + Math.cos(a) * r * .56, r + Math.sin(a) * r * .56, n * .05, 0, TAU); c.fill(); void big;
  }
  function plotName(p, i) { return `第 ${i + 1} 塊田：${p.s === 0 ? '荒地' : !p.crop ? '空田' : CROPS[p.crop].name + (p.dead ? '（枯）' : ripe(p) ? '（熟了）' : '') + (p.weeds ? '，有草' : '') + (p.bugs ? '，有蟲' : '')}`; }
  function refresh() {
    save(); Scene.update({ term: term(), weather: S.weather, built: S.built, trees: S.trees.length, sign: S.sign, plots: S.plots.map(p => ({ s: p.s, crop: p.crop, dead: !!p.dead, st: stageOf(p), m: p.m, weeds: p.weeds, cover: p.cover > 0, water: p.crop === 'rice' && !p.dead })) });
    $('#hTerm').textContent = TERMS[term()].n; $('#hHou').textContent = `${YEAR_NAME[S.year] || S.year + '年'}・${SEASONS[term() / 6 | 0]}`; drawRing($('#hRing')); $('#hWx').src = I('wx', S.weather, 44); $('#hWx').alt = WX[S.weather][0];
    for (const [k, v] of [['coins', S.coins], ['food', foodCount()], ['wood', S.wood], ['stone', S.stone], ['fert', S.fert]]) $('#r-' + k + ' b').textContent = v;
    const mx = Math.max(maxSta(), S.sta); $('#hPips').innerHTML = Array.from({ length: mx }, (_, k) => `<i class="${k < S.sta ? 'on' : ''}"></i>`).join(''); $('#hPips').setAttribute('aria-label', `體力 ${S.sta}/${mx}`); $('#rest').classList.toggle('glow', S.sta < 1);
    const r = rankIdx(), a = RANKS[r].at, z = RANKS[r + 1] ? RANKS[r + 1].at : a + 1; $('#hRank').textContent = RANKS[r].n; $('#hBar').style.width = (RANKS[r + 1] ? (S.know - a) / (z - a) : 1) * 100 + '%';
    $('[data-hot=sky] img').src = S.guess ? I('wx', CATS[S.guess][1]) : I('tool', 'look'); $('[data-hot=sky]').classList.toggle('call', !S.guess); $('[data-hot=elder]').classList.toggle('call', S.asked !== quizKey());
    $('#muteBtn').classList.toggle('off', S.mute); $('#muteBtn').setAttribute('aria-pressed', !S.mute);
    FX.setBugs(S.plots.map(p => p.bugs), polyAt); tray(); dock(); place(); tutor();
  }
  function place() {
    const L = Scene.layout(); if (!L) return; const b = stageBox();
    HOTS.forEach(([id]) => { const el = $(`[data-hot=${id}]`), p = L.hot[id]; el.style.left = clamp(p[0], 30, L.w - 30) + 'px'; el.style.top = clamp(p[1], 30, L.h - 30) + 'px'; });
    document.querySelectorAll('.plot').forEach((el, i) => { const q = L.plots[i]; el.style.cssText = `left:${q.x}px;top:${q.y}px;width:${q.w}px;height:${q.h}px`; el.setAttribute('aria-label', plotName(S.plots[i], i)); });
    const bb = []; S.plots.forEach((p, i) => { if (!p.crop) return; const y = L.polys[i][0][1] + b.top + 2, x = (L.polys[i][0][0] + L.polys[i][1][0]) / 2 + b.left, r = clamp(L.plots[i].h * .3, 12, 19); if (ripe(p)) bb.push({ x, y, r: r + 2, src: I('tool', 'sickle'), hot: true }); else if (p.dead) bb.push({ x, y, r, src: I('tool', 'hoe') }); else if (temp() > 0 && p.m < (CROPS[p.crop].thirsty ? 2 : 1) && !CROPS[p.crop].drought) bb.push({ x, y, r, src: I('tool', 'water') }); }); FX.setBubbles(bb); marker();
  }
  const hideTip = () => { $('#tip').hidden = true; };

  /* ---------- 會動的手指：只在需要時指路 ---------- */
  function step() {
    const f = S.firsts, P0 = S.plots, need = (t, fn, w) => tool === t ? [fn, w] : [`[data-tool=${t}]`, TOOLS.find(x => x[0] === t)[1]];
    if (modalOn || busy || sheet || mode || Mini.active() || !S.intro) return null;
    if (!f.till) return need('hoe', 4, '點荒地'); if (!f.sow) return need('seed', P0.findIndex(p => p.s === 1 && !p.crop), '種下去'); if (!f.water) return need('water', P0.findIndex(p => p.crop && p.m < 3), '澆透它');
    if (S.turn === 0 && !S.guess) return ['[data-hot=sky]', '猜天氣']; if (S.turn === 0 && S.sta >= 2 && !f.wood) return ['[data-hot=wood]', '去砍柴']; if (S.turn === 0) return ['#rest', '過一候'];
    const rp = P0.findIndex(ripe); if (rp >= 0 && !cnt(S.harvested)) return need('sickle', rp, '收成！'); if (!f.weed) { const w = P0.findIndex(p => p.weeds); if (w >= 0) return [w, '拔草']; }
    if (!f.bug) { const w = P0.findIndex(p => p.bugs); if (w >= 0) return ['bug' + w, '捉蟲']; } if (!f.elder && S.turn >= 1) return ['[data-hot=elder]', '聊聊']; if (!f.sold && foodCount() > 3 && cnt(S.harvested)) return ['[data-hot=market]', '賣菜'];
    if (!S.built.hut && !lack('hut')) return ['#buildBtn', '蓋茅屋']; return null;
  }
  function tutor() {
    const el = $('#hand'), s = step(); if (!s || s[0] === -1) { el.hidden = true; return; } let p;
    if (typeof s[0] === 'number') p = mid(s[0]); else if (s[0].startsWith('bug')) p = FX.bugAt(+s[0].slice(3)); else { const t = $(s[0]); p = t && center(t); } if (!p) { el.hidden = true; return; }
    el.querySelector('span').textContent = s[1]; el.hidden = false; const up = p[1] > innerHeight - 150; el.classList.toggle('up', up); el.classList.toggle('left', p[0] > innerWidth - 110); el.style.left = p[0] + 'px'; el.style.top = p[1] + 'px';
  }

  /* ---------- 琴與聲 ---------- */
  const Sound = (() => {
    let ac = null, timer = null, idx = 4; const scale = [196, 220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33];
    function pluck(f, when, vol) { const t = ac.currentTime + (when || 0), o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter(); o.type = 'triangle'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.setValueAtTime(2400, t); lp.frequency.exponentialRampToValueAtTime(420, t + 1.4); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0006, t + 2.2); o.connect(lp); lp.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 2.3); }
    function noise(d, f, vol, q = 1) { const n = ac.sampleRate * d | 0, b = ac.createBuffer(1, n, ac.sampleRate), a = b.getChannelData(0); for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2; const s = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; g.gain.value = vol; s.connect(bp); bp.connect(g); g.connect(ac.destination); s.start(); }
    const M = { dig: () => noise(.16, 420, .7), pull: () => noise(.2, 1500, .4), seed: () => noise(.12, 3200, .3), water: () => noise(.55, 1100, .4, .6), chop: () => { noise(.09, 900, .9, 2); pluck(150, 0, .12); }, tick: () => pluck(660, 0, .05), coin: () => { pluck(1318, 0, .07); pluck(1760, .07, .07); }, no: () => pluck(130, 0, .14), win: () => [392, 523.25, 587.33, 784].forEach((f, k) => pluck(f, k * .08, .1)), night: () => [440, 329.63, 220].forEach((f, k) => pluck(f, k * .14, .08)), squish: () => noise(.08, 700, .7, 3) };
    function loop() { idx = clamp(idx + [-2, -1, -1, 1, 1, 2][Math.random() * 6 | 0], 0, 8); pluck(scale[idx], 0, .09); if (Math.random() < .3) pluck(scale[Math.max(0, idx - 4)], .14, .05); timer = setTimeout(loop, 1000 + Math.random() * 2400); }
    return { on() { if (S.mute) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); if (!timer) loop(); } catch (e) { /* 沒有聲音也能玩 */ } }, off() { clearTimeout(timer); timer = null; }, sfx(k) { if (ac && !S.mute) try { M[k](); } catch (e) { /* 略 */ } } };
  })();

  /* ---------- 開局 ---------- */
  function intro() { modal(`<h1>桃花源</h1><div class="pics flow">${pic('sprout', 'x', 74)}<i>→</i>${pic('crop', 'radish', 74)}<i>→</i>${pic('bld', 'hut', 74)}<i>→</i>${pic('bld', 'pavilion', 74)}</div><p class="say">種菜、看天、蓋房子。</p>`, '入林', null); $('#over .ok').addEventListener('click', () => { S.intro = true; Sound.on(); for (let k = 0; k < 8; k++) setTimeout(() => FX.burst('petal', innerWidth * Math.random(), innerHeight * .3 * Math.random(), 14), k * 110); refresh(); }); }
  function start(data) {
    S = okSave(data) ? migrate(data) : load() || fresh();
    $('#plots').innerHTML = S.plots.map((_, i) => `<button type="button" class="plot" data-i="${i}"></button>`).join(''); $('#hots').innerHTML = HOTS.map(([id, n, t, ic]) => `<button type="button" class="hot" data-hot="${id}" aria-label="${n}" title="${n}">${pic(t, ic, 40)}<span>${n}</span></button>`).join('');
    ['coins', 'food', 'wood', 'stone', 'fert'].forEach(k => { $('#r-' + k + ' img').src = I('res', k, 30); }); $('#buildBtn img').src = I('tool', 'hammer', 46); $('#bookBtn img').src = I('res', 'know', 40);
    const st = $('#stage'), at = e => plotAt(e.clientX, e.clientY), swat = e => { const i = FX.hitBug(e.clientX, e.clientY); if (i < 0) return false; S.plots[i].bugs = Math.max(0, S.plots[i].bugs - 1); Sound.sfx('squish'); first('bug', 2, e.clientX, e.clientY); refresh(); return true; };
    st.addEventListener('pointerdown', e => { if (e.button || e.target.closest('button,#tray') || busy || modalOn) return; hideTip(); FX.move(e.clientX, e.clientY, e.pointerType === 'mouse'); if (swat(e)) return; const i = at(e); stroke = { id: e.pointerId, seen: new Set([i]) }; if (i >= 0) useTool(i, true); });
    addEventListener('pointermove', e => { FX.move(e.clientX, e.clientY, e.pointerType === 'mouse' && !!e.target.closest && !!e.target.closest('#stage') && !e.target.closest('button')); if (!stroke || stroke.id !== e.pointerId) return; const i = at(e); if (i >= 0 && !stroke.seen.has(i)) { stroke.seen.add(i); useTool(i, false); } });
    ['pointerup', 'pointercancel'].forEach(n => addEventListener(n, () => { stroke = null; }));
    $('#plots').addEventListener('click', e => { const b = e.target.closest('.plot'); if (!b || e.detail) return; const i = +b.dataset.i; if (S.plots[i].bugs) { const p = FX.bugAt(i); if (p) { FX.hitBug(...p); S.plots[i].bugs--; refresh(); return; } } useTool(i, true); });
    $('#hots').addEventListener('click', e => { const b = e.target.closest('[data-hot]'); if (b) { Sound.sfx('tick'); onHot(b.dataset.hot); } });
    $('#marker').addEventListener('click', hammer); $('#tools').addEventListener('click', e => { const b = e.target.closest('[data-tool]'); if (b && !busy) setTool(b.dataset.tool); });
    $('#tray').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.seedpick) { seed = b.dataset.seedpick; Sound.sfx('tick'); tray(); dock(); cursor(); tutor(); } else pickBuild(b.dataset.build, b); });
    $('#buildBtn').addEventListener('click', () => { if (!busy) { Sound.sfx('tick'); setMode(mode ? null : 'build'); tutor(); } }); $('#rest').addEventListener('click', endTurn); $('#bookBtn').addEventListener('click', () => openSheet('book')); $('#sheet').addEventListener('click', sheetClick);
    $('#muteBtn').addEventListener('click', () => { S.mute = !S.mute; S.mute ? Sound.off() : Sound.on(); refresh(); }); addEventListener('pointerdown', () => { if (S.intro) Sound.on(); }, { once: true });
    $('#over').addEventListener('click', e => {
      const g = e.target.closest('[data-guess]'), s = e.target.closest('[data-seed]'); if (g) { S.guess = g.dataset.guess; Sound.sfx('coin'); FX.burst('spark', ...center(g), 16); closeModal(); refresh(); return; } if (s) { seed = s.dataset.seed; closeModal(); tool = null; setTool('seed'); return; }
      if (e.target.closest('[data-close]') || (e.target.id === 'over' && e.currentTarget.dataset.soft)) closeModal();
    });
    addEventListener('keydown', e => { if (e.key === 'Escape') { if (modalOn && $('#over').dataset.soft) closeModal(); else if (sheet) closeSheet(); else if (mode) setMode(null); else if (tool) setTool(tool); } else if (!modalOn && !sheet && !Mini.active() && /^[1-6]$/.test(e.key)) setTool(TOOLS[e.key - 1][0]); });
    Scene.onLayout = () => { place(); tutor(); }; FX.init($('#fx'), $('#fxlow')); Scene.update({ term: term(), weather: S.weather, built: S.built, trees: S.trees.length, sign: S.sign, plots: S.plots.map(() => ({ s: 0 })) }); Scene.init($('#scene')); refresh(); setInterval(tutor, 400);
    if (!S.intro) intro();
  }
  const hot = window.claude && window.claude.hot; if (hot && typeof hot.snapshot === 'function') hot.snapshot(() => S);
  if (hot && typeof hot.ready === 'function') hot.ready(start); else start((hot && hot.data) || {});
})();
