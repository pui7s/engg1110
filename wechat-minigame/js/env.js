/* WeChat mini-game adapter: screen and offscreen canvases, safe areas, touch,
   storage, sound and sharing. Everything WeChat-specific lives in this file. */
/* Newer WeChat splits screen info across getWindowInfo / getAppBaseInfo; older versions only have getSystemInfoSync. */
const info = Object.assign({},
  wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(),
  wx.getAppBaseInfo ? { language: wx.getAppBaseInfo().language } : {});
const dpr = Math.min(3, info.pixelRatio || 2);
const sw = info.windowWidth, sh = info.windowHeight;

/* The first canvas a mini-game creates is the one on screen; later ones are offscreen. */
const screen = wx.createCanvas();
screen.width = Math.round(sw * dpr);
screen.height = Math.round(sh * dpr);
const gameCanvas = wx.createCanvas();

/* The menu capsule (··· and ×) sits at the top right; the scoreboard starts beside and below it. */
let menu = null;
try {
  const m = wx.getMenuButtonBoundingClientRect();
  if (m && m.height) menu = { top: m.top, left: m.left, bottom: m.bottom, height: m.height };
} catch (e) {}
const safe = info.safeArea || { top: info.statusBarHeight || 20, bottom: sh };

const storage = {
  getItem(k) {
    try { const v = wx.getStorageSync(k); return v === '' || v === undefined || v === null ? null : String(v); } catch (e) { return null; }
  },
  setItem(k, v) { try { wx.setStorageSync(k, String(v)); } catch (e) {} },
  removeItem(k) { try { wx.removeStorageSync(k); } catch (e) {} }
};

function AudioContext() {
  return wx.createWebAudioContext();
}

function onTouch(handler) {
  const list = ts => Array.from(ts || []).map(t => ({ clientX: t.clientX, clientY: t.clientY }));
  const map = e => ({ touches: list(e.touches), changedTouches: list(e.changedTouches) });
  wx.onTouchStart(e => handler('start', map(e)));
  wx.onTouchMove(e => handler('move', map(e)));
  wx.onTouchEnd(e => handler('end', map(e)));
  wx.onTouchCancel(e => handler('end', map(e)));
}

const raf = cb => requestAnimationFrame(() => cb(Date.now()));

/* Let players share the game to a chat or to Moments from the ··· menu. */
const SHARE_TITLE = '噴墨大胃王：塗滿街道，吃掉對手！';
try {
  wx.showShareMenu({ withShareTicket: false, menus: ['shareAppMessage', 'shareTimeline'] });
  const share = () => ({ title: SHARE_TITLE });
  wx.onShareAppMessage(share);
  if (wx.onShareTimeline) wx.onShareTimeline(share);
} catch (e) {}

module.exports = {
  dpr, sw, sh, menu,
  safeTop: safe.top || 0,
  safeBottom: Math.max(0, sh - (safe.bottom || sh)),
  screen, gameCanvas,
  createCanvas: () => wx.createCanvas(),
  storage, AudioContext, onTouch, raf,
  language: String(info.language || 'zh_CN').replace('_', '-'),
  onHide: fn => { try { wx.onHide(fn); } catch (e) {} },
  /* A short buzz: light for a chomp, heavy when you get splatted. */
  vibrate: ms => { try { if (wx.vibrateShort) wx.vibrateShort({ type: ms > 20 ? 'heavy' : 'light' }); } catch (e) {} },
  share: () => { try { wx.shareAppMessage({ title: SHARE_TITLE }); } catch (e) {} },
  onShow: fn => { try { wx.onShow(fn); } catch (e) {} }
};
