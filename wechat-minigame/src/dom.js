/* A tiny stand-in for the browser DOM.
   The web game writes its HUD, cards and buttons into HTML elements. Here those
   elements are plain objects: the game writes into them exactly as it does on the
   web, and ui.js reads them back and paints them onto the WeChat canvas. */

const ROOT_VARS = /*ROOT_VARS*/{};

const listeners = {};
function addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); }

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unesc = s => String(s).replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const stripTags = s => unesc(String(s).replace(/<br\s*\/?>/g, '\n').replace(/<[^>]*>/g, ''));

class Style {
  setProperty(k, v) { this[k] = String(v); }
  getPropertyValue(k) { return this[k] || ''; }
  removeProperty(k) { delete this[k]; }
}
class ClassList {
  constructor() { this.set = new Set(); }
  add(...c) { c.forEach(x => this.set.add(x)); }
  remove(...c) { c.forEach(x => this.set.delete(x)); }
  contains(c) { return this.set.has(c); }
  toggle(c, force) {
    const on = force === undefined ? !this.set.has(c) : !!force;
    if (on) this.set.add(c); else this.set.delete(c);
    return on;
  }
}
class El {
  constructor(tag, id) {
    this.tagName = String(tag).toUpperCase();
    this.id = id || '';
    this.children = [];
    this.html = '';
    this.hidden = false;
    this.disabled = false;
    this.dataset = {};
    this.attrs = {};
    this.style = new Style();
    this.classList = new ClassList();
    this.handlers = {};
    this.title = '';
    this.type = '';
  }
  get textContent() { return stripTags(this.html) + this.children.map(c => c.textContent || '').join(''); }
  set textContent(v) { this.html = esc(v); this.children = []; }
  get innerHTML() { return this.html; }
  set innerHTML(v) { this.html = String(v); this.children = []; }
  appendChild(c) { this.children.push(c); return c; }
  append(...cs) { cs.forEach(c => this.appendChild(c)); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); }
  click() {
    if (this.disabled) return;
    for (const fn of this.handlers.click || []) fn({ target: this, preventDefault() {} });
  }
  focus() {}
  blur() {}
}

/* Where everything sits on the phone screen, in CSS pixels. Worked out before the
   game boots because the game sizes its maze from the stage. */
const LAYOUT = (() => {
  const sw = env.sw, sh = env.sh;
  const m = env.menu;
  const titleY = m ? m.top : Math.max(env.safeTop, 8) + 4;
  const titleH = m ? m.height : 32;
  const titleR = m ? m.left - 10 : sw - 12;
  const metaY = titleY + titleH + 8;
  const barY = metaY + 34;
  const scoreY = barY + 20;
  const stageY = scoreY + 34;
  const stageB = sh - Math.max(10, env.safeBottom + 6);
  return { sw, sh, pad: 12, titleY, titleH, titleR, metaY, barY, scoreY,
           stage: { x: 12, y: stageY, w: sw - 24, h: Math.max(120, stageB - stageY) } };
})();

const document = {
  els: {},
  getElementById(id) {
    if (!this.els[id]) {
      if (id === 'c') this.els[id] = gameCanvasStub();
      else this.els[id] = new El('div', id);
    }
    return this.els[id];
  },
  createElement(tag) { return tag === 'canvas' ? env.createCanvas() : new El(tag); },
  querySelectorAll(sel) {
    const m = /^#(\w+)\s+(\w+)$/.exec(sel);
    if (!m) return [];
    const tag = m[2].toUpperCase();
    return document.getElementById(m[1]).children.filter(c => c.tagName === tag);
  },
  documentElement: new El('html'),
  body: new El('body')
};
/* The game draws into its own offscreen canvas; ui.js copies it onto the screen. */
function gameCanvasStub() {
  const c = env.gameCanvas;
  return {
    real: c,
    style: new Style(),
    getContext: (...a) => c.getContext(...a),
    get width() { return c.width; }, set width(v) { c.width = v; },
    get height() { return c.height; }, set height(v) { c.height = v; },
    setAttribute() {}, getAttribute() { return null; }
  };
}
/* Buttons that exist in the page's HTML before the game script runs. */
(() => {
  const stage = document.getElementById('stage');
  stage.clientWidth = LAYOUT.stage.w;
  stage.clientHeight = LAYOUT.stage.h;
  const langs = document.getElementById('langs');
  for (const [k, label] of [['en', 'English'], ['hant', '繁體中文'], ['hans', '简体中文']]) {
    const b = new El('button'); b.dataset.lang = k; b.textContent = label; langs.appendChild(b);
  }
  const modes = document.getElementById('modes');
  for (const k of ['adv', 'classic']) { const b = new El('button'); b.dataset.mode = k; modes.appendChild(b); }
  document.getElementById('coach').hidden = true;
})();

const window = { devicePixelRatio: env.dpr, AudioContext: env.AudioContext };
const navigator = { language: env.language, languages: [env.language] };
const localStorage = env.storage;
const matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
const getComputedStyle = () => ({
  getPropertyValue: n => document.documentElement.style.getPropertyValue(n) || ROOT_VARS[n] || ''
});
/* Each animation frame runs the game first, then paints the interface on top. */
const requestAnimationFrame = cb => env.raf(ts => { cb(ts); uiFrame(); });
/* The game chains audio connections (a.connect(b).connect(c)); spelled out here so it
   does not depend on connect() returning its target. */
const chain = (...ns) => { for (let i = 0; i < ns.length - 1; i++) ns[i].connect(ns[i + 1]); return ns[ns.length - 1]; };
/* ctx.ellipse() with a fallback for canvases that lack it. */
function ELL(g, x, y, rx, ry, rot, a0, a1, ccw) {
  if (g.ellipse) return g.ellipse(x, y, rx, ry, rot, a0, a1, ccw);
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(Math.max(1e-4, rx), Math.max(1e-4, ry));
  g.arc(0, 0, 1, a0, a1, ccw); g.restore();
}
