'use strict';
/* CutStudio – shared helpers. Everything hangs off the global VE namespace. */
const VE = (window.VE = {});

VE.uid = (p = 'id') => p + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
VE.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
VE.lerp = (a, b, t) => a + (b - a) * t;
VE.round = (v, d = 3) => Math.round(v * 10 ** d) / 10 ** d;
VE.rad = (d) => (d * Math.PI) / 180;
VE.clone = (o) => JSON.parse(JSON.stringify(o));
VE.$ = (s, r = document) => r.querySelector(s);
VE.$$ = (s, r = document) => Array.from(r.querySelectorAll(s));

VE.ease = {
  linear: (t) => t,
  in: (t) => t * t,
  out: (t) => 1 - (1 - t) * (1 - t),
  inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  outBack: (t) => {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  hold: (t) => (t < 1 ? 0 : 1),
};
VE.EASE_LABELS = { linear: 'Linear', in: 'Ease In', out: 'Ease Out', inOut: 'Ease In/Out', outBack: 'Überschwingen', hold: 'Halten' };

/* deterministic pseudo random (for effects that must look identical in preview and export) */
VE.rand = (seed) => {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

VE.fmtTime = (t, fps = 30) => {
  t = Math.max(0, t || 0);
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = Math.floor(t % 60);
  const f = Math.floor((t % 1) * fps + 1e-6);
  const p = (n) => String(n).padStart(2, '0');
  return (h ? h + ':' : '') + p(m) + ':' + p(s) + ':' + p(f);
};
VE.fmtShort = (t) => {
  if (!isFinite(t)) return '–';
  t = Math.max(0, t);
  const m = Math.floor(t / 60), s = t % 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
};

/* tiny DOM builder: VE.h('div.cls#id', {attr}, children...) */
VE.h = (sel, attrs, ...kids) => {
  const m = sel.match(/^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i);
  const el = document.createElement((m && m[1]) || 'div');
  if (m && m[2]) m[2].replace(/([.#])([\w-]+)/g, (_, k, v) => (k === '.' ? el.classList.add(v) : (el.id = v)));
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
  for (const k in attrs || {}) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && k !== 'list' && k !== 'type') { try { el[k] = v; } catch { el.setAttribute(k, v); } }
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
};

/* simple event bus */
const listeners = {};
VE.on = (ev, fn) => (listeners[ev] = listeners[ev] || []).push(fn);
VE.emit = (ev, ...a) => (listeners[ev] || []).forEach((fn) => fn(...a));

VE.debounce = (fn, ms) => {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
};

VE.toast = (msg, type = 'info', ms = 3200) => {
  const root = VE.$('#toast');
  const el = VE.h('div.toast-item.' + type, msg);
  root.append(el);
  setTimeout(() => el.classList.add('out'), ms);
  setTimeout(() => el.remove(), ms + 400);
};

/* modal dialog. returns {close, el} */
VE.modal = ({ title, body, buttons = [], wide = false, onClose }) => {
  const root = VE.$('#modalRoot');
  const close = () => { wrap.remove(); onClose && onClose(); };
  const foot = VE.h('div.modal-foot', buttons.map((b) =>
    VE.h('button' + (b.primary ? '.primary' : '') + (b.danger ? '.danger' : ''), { onclick: () => b.onClick ? b.onClick(close) : close(), disabled: b.disabled }, b.label)));
  const box = VE.h('div.modal' + (wide ? '.wide' : ''),
    VE.h('div.modal-head', VE.h('h3', title), VE.h('button.icon-btn', { title: 'Schließen', onclick: close }, '✕')),
    VE.h('div.modal-body', body), foot);
  const wrap = VE.h('div.modal-wrap', { onpointerdown: (e) => { if (e.target === wrap) close(); } }, box);
  root.append(wrap);
  return { close, el: box, foot };
};
VE.confirm = (title, text, okLabel = 'OK') => new Promise((res) => {
  let ok = false;
  VE.modal({
    title, body: VE.h('p', text), onClose: () => res(ok),
    buttons: [{ label: 'Abbrechen' }, { label: okLabel, primary: true, onClick: (c) => { ok = true; c(); } }],
  });
});

/* inside a claude.ai artifact, files go through the platform's downloads capability */
VE.inArtifact = () => !!(window.claude && typeof window.claude.use === 'function');
VE.download = async (blob, name) => {
  if (VE.inArtifact()) {
    try {
      const d = await window.claude.use('downloads');
      if (d) {
        await d.save({ filename: name, data: blob });
        return true;
      }
    } catch (e) {
      if (e && e.code === 'declined') return false;
      VE.toast('Speichern nicht möglich: ' + ((e && (e.message || e.code)) || e), 'error', 6000);
      return false;
    }
  }
  const a = VE.h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  return true;
};
VE.prompt = (title, value = '') => new Promise((res) => {
  const inp = VE.h('input', { value, style: { width: '100%' } });
  let out = null;
  const m = VE.modal({
    title, body: inp, onClose: () => res(out),
    buttons: [{ label: 'Abbrechen' }, { label: 'OK', primary: true, onClick: (c) => { out = inp.value; c(); } }],
  });
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { out = inp.value; m.close(); } });
  setTimeout(() => { inp.focus(); inp.select(); }, 30);
});

VE.hexToRgb = (hex) => {
  hex = String(hex || '#000').replace('#', '');
  if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
  const n = parseInt(hex, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
VE.rgba = (hex, a) => { const [r, g, b] = VE.hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; };

/* Encode an AudioBuffer as 16-bit PCM WAV */
VE.encodeWAV = (buf) => {
  const ch = buf.numberOfChannels, sr = buf.sampleRate, len = buf.length;
  const data = new DataView(new ArrayBuffer(44 + len * ch * 2));
  const ws = (o, s) => { for (let i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); data.setUint32(4, 36 + len * ch * 2, true); ws(8, 'WAVE'); ws(12, 'fmt ');
  data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, ch, true);
  data.setUint32(24, sr, true); data.setUint32(28, sr * ch * 2, true); data.setUint16(32, ch * 2, true);
  data.setUint16(34, 16, true); ws(36, 'data'); data.setUint32(40, len * ch * 2, true);
  const chans = [];
  for (let c = 0; c < ch; c++) chans.push(buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) {
    const s = VE.clamp(chans[c][i], -1, 1);
    data.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    o += 2;
  }
  return new Blob([data], { type: 'audio/wav' });
};

/* SRT / VTT */
VE.parseSRT = (text) => {
  const toSec = (s) => {
    const m = s.trim().replace(',', '.').match(/(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)/);
    return m ? (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] : 0;
  };
  const out = [];
  for (const block of text.replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = block.split('\n').filter((l) => l.trim() !== '');
    const i = lines.findIndex((l) => l.includes('-->'));
    if (i < 0) continue;
    const [a, b] = lines[i].split('-->');
    const txt = lines.slice(i + 1).join('\n').replace(/<[^>]+>/g, '').trim();
    if (txt) out.push({ start: toSec(a), end: toSec(b.split(' ').filter(Boolean)[0]), text: txt });
  }
  return out;
};
VE.toSRT = (items) => {
  const ts = (t) => {
    const ms = Math.round(t * 1000), h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
    const s = Math.floor((ms % 60000) / 1000), r = ms % 1000, p = (n, l = 2) => String(n).padStart(l, '0');
    return `${p(h)}:${p(m)}:${p(s)},${p(r, 3)}`;
  };
  return items.map((it, i) => `${i + 1}\n${ts(it.start)} --> ${ts(it.end)}\n${it.text}\n`).join('\n');
};

/* canvas pool so we don't allocate every frame */
const pool = new Map();
VE.canvas = (key, w, h) => {
  let c = pool.get(key);
  if (!c) { c = document.createElement('canvas'); pool.set(key, c); }
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  if (c.width !== w) c.width = w;
  if (c.height !== h) c.height = h;
  return c;
};
VE.dropCanvas = (key) => pool.delete(key);
/* get a pooled canvas without touching its size (keeps cached content) */
VE.canvasGet = (key) => {
  let c = pool.get(key);
  if (!c) { c = document.createElement('canvas'); c.width = c.height = 1; pool.set(key, c); }
  return c;
};

VE.isTyping = () => {
  const a = document.activeElement;
  return a && (a.tagName === 'INPUT' && !['range', 'checkbox', 'button', 'color'].includes(a.type) || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
};
