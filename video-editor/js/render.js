'use strict';
/* Compositor: draws a frame of the timeline at time t onto a 2D canvas */
(() => {
  const S = VE.state;
  const R = (VE.render = {});
  const ease = VE.ease;

  /* ---------- catalogues (used by UI too) ---------- */
  VE.FILTERS = {
    none: { name: 'Original', css: () => '' },
    vivid: { name: 'Lebhaft', css: (a) => `saturate(${1 + 0.6 * a}) contrast(${1 + 0.12 * a})` },
    pop: { name: 'Pop', css: (a) => `saturate(${1 + 1.1 * a}) contrast(${1 + 0.25 * a})` },
    bw: { name: 'Schwarzweiß', css: (a) => `grayscale(${a}) contrast(${1 + 0.15 * a})` },
    noir: { name: 'Noir', css: (a) => `grayscale(${a}) contrast(${1 + 0.6 * a}) brightness(${1 - 0.1 * a})` },
    vintage: { name: 'Vintage', css: (a) => `sepia(${0.55 * a}) contrast(${1 - 0.1 * a}) saturate(${1 - 0.15 * a}) brightness(${1 + 0.05 * a})` },
    warm: { name: 'Warm', css: (a) => `sepia(${0.25 * a}) saturate(${1 + 0.3 * a}) hue-rotate(${-8 * a}deg)` },
    cool: { name: 'Kühl', css: (a) => `saturate(${1 - 0.1 * a}) hue-rotate(${18 * a}deg) brightness(${1 + 0.03 * a})` },
    cinema: { name: 'Kino', css: (a) => `contrast(${1 + 0.25 * a}) saturate(${1 - 0.25 * a}) brightness(${1 - 0.05 * a})` },
    fade: { name: 'Verblasst', css: (a) => `contrast(${1 - 0.25 * a}) brightness(${1 + 0.1 * a}) saturate(${1 - 0.3 * a})` },
    dramatic: { name: 'Dramatisch', css: (a) => `contrast(${1 + 0.5 * a}) saturate(${1 - 0.4 * a}) brightness(${1 - 0.1 * a})` },
    sunset: { name: 'Sonnenuntergang', css: (a) => `sepia(${0.3 * a}) saturate(${1 + 0.5 * a}) hue-rotate(${-20 * a}deg) contrast(${1 + 0.1 * a})` },
    film: { name: 'Film', css: (a) => `sepia(${0.2 * a}) contrast(${1 + 0.1 * a}) saturate(${1 - 0.1 * a})` },
    teal: { name: 'Teal & Orange', css: (a) => `contrast(${1 + 0.2 * a}) saturate(${1 + 0.3 * a}) hue-rotate(${-12 * a}deg)` },
    dream: { name: 'Traum', css: (a) => `brightness(${1 + 0.12 * a}) contrast(${1 - 0.15 * a}) saturate(${1 + 0.2 * a}) blur(${0.6 * a}px)` },
    invert: { name: 'Negativ', css: (a) => `invert(${a})` },
  };

  VE.EFFECTS = {
    none: { name: 'Kein Effekt', icon: '∅' },
    shake: { name: 'Wackeln', icon: '〰' },
    pulse: { name: 'Puls-Zoom', icon: '◎' },
    kenburns: { name: 'Ken Burns', icon: '⤢' },
    glitch: { name: 'Glitch', icon: '▦' },
    rgb: { name: 'RGB-Split', icon: '◑' },
    vhs: { name: 'VHS', icon: '📼' },
    oldfilm: { name: 'Alter Film', icon: '🎞' },
    pixelate: { name: 'Verpixeln', icon: '▩' },
    mirror: { name: 'Spiegel', icon: '⧓' },
    flash: { name: 'Blitz', icon: '⚡' },
    strobe: { name: 'Stroboskop', icon: '✺' },
    rainbow: { name: 'Regenbogen', icon: '🌈' },
    glow: { name: 'Leuchten', icon: '✧' },
    blurpulse: { name: 'Unschärfe-Puls', icon: '◌' },
    scanlines: { name: 'Scanlines', icon: '☰' },
  };

  VE.TRANSITIONS = {
    none: 'Keiner', fade: 'Überblenden', black: 'Über Schwarz', white: 'Über Weiß', 'slide-left': 'Schieben ←',
    'slide-right': 'Schieben →', 'slide-up': 'Schieben ↑', 'slide-down': 'Schieben ↓', 'cover-left': 'Überdecken ←',
    'wipe-left': 'Wischen ←', 'wipe-right': 'Wischen →', 'wipe-up': 'Wischen ↑', 'wipe-down': 'Wischen ↓',
    circle: 'Kreis öffnen', 'zoom-in': 'Zoom rein', 'zoom-out': 'Zoom raus', blur: 'Unschärfe', spin: 'Drehen',
    glitch: 'Glitch', pixel: 'Verpixeln',
  };

  VE.ANIMS = {
    none: 'Keine', fade: 'Einblenden', 'zoom-in': 'Zoom rein', 'zoom-out': 'Zoom raus', 'slide-left': 'Von rechts',
    'slide-right': 'Von links', 'slide-up': 'Von unten', 'slide-down': 'Von oben', rise: 'Aufsteigen', spin: 'Drehen',
    bounce: 'Federn', blur: 'Unschärfe', flip: 'Kippen', typewriter: 'Schreibmaschine (Text)', wave: 'Welle',
  };

  VE.MASKS = { none: 'Keine', circle: 'Kreis', rect: 'Rechteck', linear: 'Linear', mirror: 'Spiegel (Band)', heart: 'Herz', star: 'Stern' };
  VE.BLENDS = {
    'source-over': 'Normal', multiply: 'Multiplizieren', screen: 'Negativ multipl.', overlay: 'Überlagern', darken: 'Abdunkeln',
    lighten: 'Aufhellen', 'color-dodge': 'Farbig abwedeln', 'color-burn': 'Farbig nachbelichten', 'hard-light': 'Hartes Licht',
    'soft-light': 'Weiches Licht', difference: 'Differenz', exclusion: 'Ausschluss', hue: 'Farbton', color: 'Farbe', luminosity: 'Luminanz',
  };

  /* ---------- transitions between adjacent clips ---------- */
  R.transitions = () => {
    const list = [];
    for (const tr of S.tracks) {
      if (tr.kind !== 'visual') continue;
      const cs = VE.trackClips(tr.id);
      for (let i = 1; i < cs.length; i++) {
        const a = cs[i - 1], b = cs[i];
        if (!b.transition || b.transition.type === 'none') continue;
        if (Math.abs(a.start + a.duration - b.start) > 0.02) continue;
        const d = Math.min(b.transition.duration, a.duration, b.duration);
        list.push({ a, b, type: b.transition.type, t0: b.start - d / 2, t1: b.start + d / 2, track: tr });
      }
    }
    return list;
  };
  /* the time window during which a clip's media is needed (extended by transitions) */
  VE.clipWindow = (c, trs = R.transitions()) => {
    let from = c.start, to = c.start + c.duration, inT = null, outT = null;
    for (const x of trs) {
      if (x.b === c) { from = x.t0; inT = x; }
      if (x.a === c) { to = x.t1; outT = x; }
    }
    return { from, to, inT, outT };
  };
  VE.sourceTime = (c, t) => {
    const m = VE.mediaOf(c);
    const max = m && isFinite(m.duration) ? m.duration - 0.03 : Infinity;
    return VE.clamp(c.in + (t - c.start) * c.speed, 0, max);
  };

  /* ---------- sources ---------- */
  const colorCanvas = (c) => {
    const cv = VE.canvas('col_' + c.id, 8, 8);
    const x = cv.getContext('2d');
    if (cv._col !== c.color) { x.fillStyle = c.color; x.fillRect(0, 0, 8, 8); cv._col = c.color; }
    return cv;
  };

  const fontStr = (T, px) => `${T.italic ? 'italic ' : ''}${T.weight ? T.weight + ' ' : T.bold ? 'bold ' : ''}${px}px ${/[\s,]/.test(T.font) && !T.font.includes(',') ? `"${T.font}"` : T.font}`;
  R.fontStr = fontStr;
  /* renders text at pixel scale; returns canvas + logical size */
  R.renderText = (c, pxScale, frac = 1) => {
    const T = c.text;
    pxScale = Math.max(0.05, Math.round(pxScale * 40) / 40);
    const content = (T.upper ? T.content.toUpperCase() : T.content) || ' ';
    const shown = frac >= 1 ? content : content.slice(0, Math.round(content.length * frac));
    const key = JSON.stringify(T) + pxScale + '|' + shown.length + '|' + (R.fontEpoch || 0);
    const cv = VE.canvasGet('txt_' + c.id);
    if (cv._key === key) return { img: cv, w: cv.width / pxScale, h: cv.height / pxScale };
    const fpx = T.size * pxScale;
    const mctx = VE.canvas('measure', 1, 1).getContext('2d');
    mctx.font = fontStr(T, fpx);
    if ('letterSpacing' in mctx) mctx.letterSpacing = T.letterSpacing * pxScale + 'px';
    const lines = content.split('\n');
    const widths = lines.map((l) => mctx.measureText(l || ' ').width);
    const lh = fpx * T.lineHeight;
    const sw = T.strokeWidth * pxScale;
    const pad = (T.bgOpacity > 0 ? fpx * 0.35 : fpx * 0.12) + sw + (T.shadow ? fpx * 0.1 : 0);
    // brand accent stroke (−6°) in front of the first line
    const acc = T.accent ? fpx * 2.1 : 0;
    const W = Math.ceil(Math.max(...widths) + pad * 2 + acc), H = Math.ceil(lines.length * lh + pad * 2);
    VE.canvas('txt_' + c.id, W, H);
    const x = cv.getContext('2d');
    x.clearRect(0, 0, W, H);
    if (T.bgOpacity > 0) {
      x.fillStyle = VE.rgba(T.bg, T.bgOpacity);
      const r = Math.min(W, H) * T.radius * 0.5;
      x.beginPath();
      x.roundRect ? x.roundRect(sw, sw, W - sw * 2, H - sw * 2, r) : x.rect(0, 0, W, H);
      x.fill();
    }
    x.font = fontStr(T, fpx);
    if ('letterSpacing' in x) x.letterSpacing = T.letterSpacing * pxScale + 'px';
    x.textBaseline = 'middle';
    x.textAlign = T.align;
    x.lineJoin = 'round';
    if (acc) {
      x.save();
      x.translate(pad + fpx * 0.8, pad + lh / 2);
      x.rotate(VE.rad(-6));
      x.fillStyle = T.accent;
      x.fillRect(-fpx * 0.8, -Math.max(1, fpx * 0.21), fpx * 1.6, Math.max(2, fpx * 0.42));
      x.restore();
    }
    let shownLeft = shown.length;
    lines.forEach((l, i) => {
      const part = l.slice(0, Math.max(0, shownLeft));
      shownLeft -= l.length + 1;
      if (!part) return;
      const tx = T.align === 'left' ? pad + acc : T.align === 'right' ? W - pad : acc + (W - acc) / 2;
      const ty = pad + lh * i + lh / 2;
      if (T.shadow) { x.shadowColor = VE.rgba(T.shadowColor || '#000', 0.65); x.shadowBlur = fpx * 0.12; x.shadowOffsetY = fpx * 0.04; }
      if (sw > 0) { x.strokeStyle = T.stroke; x.lineWidth = sw * 2; x.strokeText(part, tx, ty); x.shadowColor = 'transparent'; }
      x.fillStyle = T.color;
      x.fillText(part, tx, ty);
      x.shadowColor = 'transparent';
      if (T.underline) {
        const w = mctx.measureText(part).width;
        const ux = T.align === 'left' ? tx : T.align === 'right' ? tx - w : tx - w / 2;
        x.fillRect(ux, ty + fpx * 0.42, w, Math.max(1, fpx * 0.06));
      }
    });
    cv._key = key;
    return { img: cv, w: W / pxScale, h: H / pxScale };
  };

  const getSource = (c, t, pxScale, frac) => {
    if (c.type === 'color') return { img: colorCanvas(c), w: 8, h: 8 };
    if (c.type === 'text' || c.type === 'sticker') return R.renderText(c, pxScale, frac);
    const m = VE.mediaOf(c);
    if (!m) return null;
    if (c.type === 'image') return m.el && m.el.complete ? { img: m.el, w: m.width, h: m.height } : null;
    if (c.type === 'video') {
      const p = VE.players && VE.players.get(c.id);
      if (!p || p.el.readyState < 2 || !p.el.videoWidth) return R.lastFrame(c);
      return { img: p.el, w: p.el.videoWidth, h: p.el.videoHeight };
    }
    return null;
  };
  /* keep the previous frame visible while a video is seeking/buffering */
  R.lastFrame = (c) => {
    const cv = VE.canvasGet('last_' + c.id);
    return cv._ok ? { img: cv, w: cv.width, h: cv.height } : null;
  };
  const remember = (c, src) => {
    if (c.type !== 'video' || src.img.tagName !== 'VIDEO') return;
    const w = Math.min(src.w, 640), h = Math.round((w * src.h) / src.w);
    const cv = VE.canvas('last_' + c.id, w, h);
    cv.getContext('2d').drawImage(src.img, 0, 0, w, h);
    cv._ok = true;
  };

  /* ---------- per-clip pixel processing ---------- */
  let noise;
  const noiseCanvas = () => {
    if (noise) return noise;
    noise = document.createElement('canvas');
    noise.width = noise.height = 256;
    const x = noise.getContext('2d'), d = x.createImageData(256, 256);
    for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0);
    return noise;
  };
  const tinted = (key, src, w, h, color) => {
    const cv = VE.canvas(key, w, h), x = cv.getContext('2d');
    x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, w, h); x.drawImage(src, 0, 0);
    x.globalCompositeOperation = 'multiply'; x.fillStyle = color; x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(src, 0, 0);
    x.globalCompositeOperation = 'source-over';
    return cv;
  };
  const rgbSplit = (L, x, w, h, d) => {
    const copy = VE.canvas('rgb_copy', w, h);
    const cx = copy.getContext('2d'); cx.clearRect(0, 0, w, h); cx.drawImage(L, 0, 0);
    const r = tinted('rgb_r', copy, w, h, '#ff0000'), gb = tinted('rgb_gb', copy, w, h, '#00ffff');
    x.clearRect(0, 0, w, h);
    x.drawImage(r, -d, 0);
    x.globalCompositeOperation = 'lighter';
    x.drawImage(gb, d, 0);
    x.globalCompositeOperation = 'source-over';
  };
  const chromaKey = (x, w, h, k) => {
    const img = x.getImageData(0, 0, w, h), d = img.data;
    const [kr, kg, kb] = VE.hexToRgb(k.color);
    // chroma (Cb/Cr) normalised by brightness, so a darker or lighter shade of the screen still matches
    const norm = (r, g, b) => {
      const v = Math.max(r, g, b, 1);
      return [(-0.168736 * r - 0.331264 * g + 0.5 * b) / v, (0.5 * r - 0.418688 * g - 0.081312 * b) / v];
    };
    const [kcb, kcr] = norm(kr, kg, kb);
    const sim = k.sim * 0.6, sm = Math.max(0.005, k.smooth * 0.6);
    const gk = kg >= kr && kg >= kb, bk = kb > kr && kb > kg;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (Math.max(r, g, b) < 24) continue; // near-black: chroma is just noise
      const [cb, cr] = norm(r, g, b);
      const dist = Math.hypot(cb - kcb, cr - kcr);
      if (dist < sim) { d[i + 3] = 0; continue; }
      if (dist < sim + sm) d[i + 3] *= (dist - sim) / sm;
      if (k.spill) {
        if (gk && g > Math.max(r, b)) d[i + 1] = Math.max(r, b) + (g - Math.max(r, b)) * Math.min(1, (dist - sim) / (sm * 3));
        else if (bk && b > Math.max(r, g)) d[i + 2] = Math.max(r, g) + (b - Math.max(r, g)) * Math.min(1, (dist - sim) / (sm * 3));
      }
    }
    x.putImageData(img, 0, 0);
  };
  const shapePath = (x, type, cx, cy, w, h) => {
    x.beginPath();
    if (type === 'circle') x.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
    else if (type === 'rect') x.rect(cx - w / 2, cy - h / 2, w, h);
    else if (type === 'heart') {
      const s = Math.min(w, h) / 2;
      x.moveTo(cx, cy + s * 0.9);
      x.bezierCurveTo(cx - s * 1.6, cy - s * 0.1, cx - s * 0.7, cy - s * 1.3, cx, cy - s * 0.45);
      x.bezierCurveTo(cx + s * 0.7, cy - s * 1.3, cx + s * 1.6, cy - s * 0.1, cx, cy + s * 0.9);
    } else if (type === 'star') {
      const R1 = Math.min(w, h) / 2, R2 = R1 * 0.45;
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? R2 : R1, a = -Math.PI / 2 + (i * Math.PI) / 5;
        x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      x.closePath();
    }
  };
  const applyMask = (L, x, w, h, m) => {
    const mc = VE.canvas('mask', w, h), mx = mc.getContext('2d');
    mx.setTransform(1, 0, 0, 1, 0, 0);
    mx.clearRect(0, 0, w, h);
    const f = m.feather * Math.max(w, h);
    mx.filter = f > 0.5 ? `blur(${f}px)` : 'none';
    mx.fillStyle = '#fff';
    mx.translate(w / 2 + m.x * w, h / 2 + m.y * h);
    mx.rotate(VE.rad(m.rotation));
    const big = Math.hypot(w, h) * 2;
    if (m.type === 'linear') mx.fillRect(-big, -big, big * 2, big + (m.size - 0.5) * h);
    else if (m.type === 'mirror') mx.fillRect(-big, (-m.size * h) / 2, big * 2, m.size * h);
    else { shapePath(mx, m.type, 0, 0, m.size * w, m.size * h); mx.fill(); }
    mx.filter = 'none';
    mx.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = m.invert ? 'destination-out' : 'destination-in';
    x.drawImage(mc, 0, 0);
    x.globalCompositeOperation = 'source-over';
  };

  const needsLayer = (c, o) => {
    const a = c.adjust;
    return c.chroma.on || c.mask.type !== 'none' || a.temperature || a.tint || a.vignette || a.grain || a.sharpen || o.pixel ||
      ['glitch', 'rgb', 'vhs', 'oldfilm', 'pixelate', 'mirror', 'flash', 'strobe', 'scanlines'].includes(c.effect);
  };

  const buildLayer = (c, src, sx, sy, sw, sh, outW, outH, t, o) => {
    const maxSide = c.chroma.on ? 1280 : 2560;
    const k = Math.min(1, maxSide / Math.max(outW, outH));
    const w = Math.max(2, Math.round(outW * k)), h = Math.max(2, Math.round(outH * k));
    const L = VE.canvas('L_' + c.id, w, h);
    const x = L.getContext('2d', { willReadFrequently: c.chroma.on });
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.filter = 'none'; x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, w, h);
    const amt = c.effectAmount;
    const lt = t - c.start;
    let pix = c.effect === 'pixelate' ? amt : 0;
    if (o.pixel) pix = Math.max(pix, o.pixel);
    if (pix > 0.01) {
      const bs = Math.max(2, Math.round(pix * Math.max(w, h) / 25));
      const sm = VE.canvas('pix_small', Math.ceil(w / bs), Math.ceil(h / bs));
      const sx2 = sm.getContext('2d');
      sx2.clearRect(0, 0, sm.width, sm.height);
      sx2.drawImage(src.img, sx, sy, sw, sh, 0, 0, sm.width, sm.height);
      x.imageSmoothingEnabled = false;
      x.drawImage(sm, 0, 0, w, h);
      x.imageSmoothingEnabled = true;
    } else x.drawImage(src.img, sx, sy, sw, sh, 0, 0, w, h);

    if (c.effect === 'mirror') {
      x.save(); x.translate(w, 0); x.scale(-1, 1);
      x.drawImage(L, 0, 0, w / 2, h, 0, 0, w / 2, h);
      x.restore();
    }
    if (c.chroma.on) chromaKey(x, w, h, c.chroma);
    const a = c.adjust;
    x.globalCompositeOperation = 'source-atop';
    if (a.temperature) { x.fillStyle = a.temperature > 0 ? `rgba(255,150,40,${a.temperature * 0.28})` : `rgba(40,130,255,${-a.temperature * 0.28})`; x.fillRect(0, 0, w, h); }
    if (a.tint) { x.fillStyle = a.tint > 0 ? `rgba(230,40,200,${a.tint * 0.22})` : `rgba(40,220,80,${-a.tint * 0.22})`; x.fillRect(0, 0, w, h); }
    if (a.sharpen > 0) {
      // unsharp-ish: overlay a high-contrast copy
      x.globalCompositeOperation = 'overlay'; x.globalAlpha = a.sharpen * 0.5;
      x.filter = 'contrast(1.6) grayscale(1)'; x.drawImage(L, 0, 0); x.filter = 'none'; x.globalAlpha = 1;
      x.globalCompositeOperation = 'destination-in';
      x.drawImage(L, 0, 0);
      x.globalCompositeOperation = 'source-atop';
    }
    const fx = c.effect;
    let vig = a.vignette, grain = a.grain;
    if (fx === 'vhs') grain = Math.max(grain, 0.25 * amt + 0.1);
    if (fx === 'oldfilm') { grain = Math.max(grain, 0.35 * amt + 0.1); vig = Math.max(vig, 0.6); }
    if (vig > 0) {
      const g = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) / 2);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${VE.clamp(vig, 0, 1) * 0.9})`);
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    }
    if (grain > 0) {
      const n = noiseCanvas();
      const seed = Math.floor(t * 24);
      x.globalAlpha = VE.clamp(grain, 0, 1) * 0.35;
      x.globalCompositeOperation = 'overlay';
      x.fillStyle = x.createPattern(n, 'repeat');
      x.save(); x.translate(-VE.rand(seed) * 256, -VE.rand(seed + 1) * 256); x.fillRect(0, 0, w + 256, h + 256); x.restore();
      x.globalAlpha = 1;
      x.globalCompositeOperation = 'destination-in'; x.drawImage(L, 0, 0); // keep alpha
      x.globalCompositeOperation = 'source-atop';
    }
    if (fx === 'oldfilm') {
      const seed = Math.floor(t * 12);
      x.fillStyle = 'rgba(30,20,10,0.5)';
      for (let i = 0; i < 3; i++) if (VE.rand(seed + i * 7) < 0.5) x.fillRect(VE.rand(seed * 3 + i) * w, 0, 1 + VE.rand(i + seed) * 2, h);
    }
    if (fx === 'scanlines' || fx === 'vhs') {
      x.fillStyle = `rgba(0,0,0,${0.12 + 0.25 * amt})`;
      const step = Math.max(2, Math.round(h / 270));
      for (let y = 0; y < h; y += step * 2) x.fillRect(0, y, w, step);
    }
    if (fx === 'flash') {
      const per = 1.2 - amt * 0.9, ph = (lt % per) / per;
      const al = Math.max(0, 1 - ph * 5) * 0.85;
      if (al > 0) { x.fillStyle = `rgba(255,255,255,${al})`; x.fillRect(0, 0, w, h); }
    }
    if (fx === 'strobe') {
      const on = Math.floor(lt * (4 + amt * 12)) % 2 === 0;
      if (on) { x.fillStyle = 'rgba(0,0,0,0.85)'; x.fillRect(0, 0, w, h); }
    }
    x.globalCompositeOperation = 'source-over';
    if (fx === 'rgb') rgbSplit(L, x, w, h, Math.max(1, amt * w * 0.02));
    if (fx === 'vhs') rgbSplit(L, x, w, h, Math.max(1, w * 0.004 * (0.5 + amt)));
    if (fx === 'glitch' || o.glitch) {
      const seed = Math.floor(t * 15);
      const strength = o.glitch || amt;
      if (VE.rand(seed) < 0.35 + strength * 0.5) {
        rgbSplit(L, x, w, h, VE.rand(seed + 3) * strength * w * 0.03 + 2);
        const copy = VE.canvas('glitch_copy', w, h), cx = copy.getContext('2d');
        cx.clearRect(0, 0, w, h); cx.drawImage(L, 0, 0);
        x.clearRect(0, 0, w, h); x.drawImage(copy, 0, 0);
        for (let i = 0; i < 6; i++) {
          const sy2 = VE.rand(seed * 5 + i) * h, sh2 = VE.rand(seed * 7 + i) * h * 0.08 + 2;
          const dx = (VE.rand(seed * 11 + i) - 0.5) * w * 0.12 * strength;
          x.clearRect(0, sy2, w, sh2);
          x.drawImage(copy, 0, sy2, w, sh2, dx, sy2, w, sh2);
        }
      }
    }
    if (c.mask.type !== 'none') applyMask(L, x, w, h, c.mask);
    return L;
  };

  const filterStr = (c, blur, t, sc) => {
    const a = c.adjust;
    let f = '';
    if (a.brightness) f += `brightness(${1 + a.brightness}) `;
    if (a.contrast) f += `contrast(${1 + a.contrast}) `;
    if (a.saturation) f += `saturate(${1 + a.saturation}) `;
    if (a.hue) f += `hue-rotate(${a.hue}deg) `;
    const F = VE.FILTERS[c.filter];
    if (F && c.filter !== 'none') f += F.css(c.filterAmount) + ' ';
    const lt = t - c.start;
    if (c.effect === 'oldfilm') f += `sepia(${0.5 + 0.4 * c.effectAmount}) brightness(${0.95 + 0.1 * VE.rand(Math.floor(t * 12))}) `;
    if (c.effect === 'vhs') f += `saturate(1.3) contrast(1.1) `;
    if (c.effect === 'rainbow') f += `hue-rotate(${(lt * 240 * (0.3 + c.effectAmount)) % 360}deg) saturate(1.4) `;
    if (c.effect === 'glow') f += `drop-shadow(0 0 ${(6 + 30 * c.effectAmount) * sc}px rgba(255,255,255,0.9)) brightness(1.08) `;
    if (c.effect === 'blurpulse') blur += (0.5 + 0.5 * Math.sin(lt * Math.PI * 2)) * 14 * c.effectAmount;
    if (blur > 0.05) f += `blur(${blur * sc}px)`;
    return f.trim() || 'none';
  };

  /* ---------- clip animation ---------- */
  const applyAnim = (st, an, q, dirIn, W, H) => {
    if (!an || an.type === 'none') return;
    q = VE.clamp(q, 0, 1);
    const eo = ease.out(q), e = 1 - eo, s = dirIn ? 1 : -1;
    switch (an.type) {
      case 'fade': st.alpha *= q; break;
      case 'zoom-in': st.scale *= VE.lerp(0.3, 1, eo); st.alpha *= q; break;
      case 'zoom-out': st.scale *= VE.lerp(1.8, 1, eo); st.alpha *= q; break;
      case 'slide-left': st.x += e * W * s; break;
      case 'slide-right': st.x -= e * W * s; break;
      case 'slide-up': st.y += e * H * s; break;
      case 'slide-down': st.y -= e * H * s; break;
      case 'rise': st.y += e * H * 0.12 * s; st.alpha *= q; break;
      case 'spin': st.rot += e * 360 * s; st.scale *= eo; break;
      case 'bounce': st.scale *= dirIn ? ease.outBack(q) : eo; break;
      case 'blur': st.blur += e * 30; st.alpha *= q; break;
      case 'flip': st.sx *= eo; break;
      case 'wave': st.rot += Math.sin(q * Math.PI * 3) * 12 * e; st.scale *= VE.lerp(0.6, 1, eo); st.alpha *= q; break;
      case 'typewriter': st.frac = Math.min(st.frac, dirIn ? q : q); break;
    }
  };

  /* draw one clip. o: {alpha, dx, dy, scaleMul, rot, blur, clipFn, pixel, glitch} */
  R.drawClip = (ctx, c, t, o = {}, geo) => {
    const P = S.project, W = P.width, H = P.height, sc = R.sc;
    const lt = t - c.start;
    const st = {
      x: VE.getProp(c, 'x', t), y: VE.getProp(c, 'y', t), scale: VE.getProp(c, 'scale', t), sx: 1,
      rot: VE.getProp(c, 'rotation', t), alpha: VE.getProp(c, 'opacity', t), blur: c.adjust.blur, frac: 1,
    };
    if (c.animIn.type !== 'none' && lt < c.animIn.duration) applyAnim(st, c.animIn, lt / c.animIn.duration, true, W, H);
    const rem = c.duration - lt;
    if (c.animOut.type !== 'none' && rem < c.animOut.duration) applyAnim(st, c.animOut, rem / c.animOut.duration, false, W, H);
    const amt = c.effectAmount;
    if (c.effect === 'shake') { st.x += (Math.sin(t * 47) + Math.sin(t * 29)) * 18 * amt; st.y += (Math.cos(t * 41) + Math.sin(t * 23)) * 14 * amt; st.scale *= 1 + 0.04 * amt; }
    if (c.effect === 'pulse') st.scale *= 1 + 0.08 * amt * (0.5 + 0.5 * Math.sin(lt * Math.PI * 4));
    if (c.effect === 'kenburns') { const p = VE.clamp(lt / c.duration, 0, 1); st.scale *= 1 + 0.3 * amt * p; st.x += 40 * amt * p; }
    if (o.alpha != null) st.alpha *= o.alpha;
    if (st.alpha <= 0.002) return;
    st.scale *= o.scaleMul || 1;
    st.rot += o.rot || 0;
    st.blur += o.blur || 0;

    const isText = c.type === 'text' || c.type === 'sticker';
    const src = getSource(c, t, sc * Math.abs(st.scale), st.frac);
    if (!src) return;
    if (c.type === 'video') remember(c, src);
    const cr = c.crop;
    const iw = src.img.videoWidth || src.img.naturalWidth || src.img.width, ih = src.img.videoHeight || src.img.naturalHeight || src.img.height;
    const csx = isText ? 0 : cr.l * iw, csy = isText ? 0 : cr.t * ih;
    const csw = isText ? iw : Math.max(1, iw * (1 - cr.l - cr.r)), csh = isText ? ih : Math.max(1, ih * (1 - cr.t - cr.b));
    // logical size before user scale
    let bw, bh;
    const lw = isText ? src.w : src.w * (1 - cr.l - cr.r), lh = isText ? src.h : src.h * (1 - cr.t - cr.b);
    const fit = c.type === 'color' ? 'stretch' : c.fit;
    if (isText) { bw = lw; bh = lh; }
    else if (fit === 'stretch') { bw = W; bh = H; }
    else { const k = fit === 'cover' ? Math.max(W / lw, H / lh) : Math.min(W / lw, H / lh); bw = lw * k; bh = lh * k; }
    const dw = bw * st.scale * st.sx, dh = bh * st.scale;

    let img = src.img, a0 = csx, b0 = csy, a1 = csw, b1 = csh;
    if (needsLayer(c, o)) {
      img = buildLayer(c, src, csx, csy, csw, csh, Math.abs(dw) * sc, Math.abs(dh) * sc, t, o);
      a0 = 0; b0 = 0; a1 = img.width; b1 = img.height;
    }
    const cx = W / 2 + st.x + (o.dx || 0), cy = H / 2 + st.y + (o.dy || 0);
    ctx.save();
    if (o.clipFn) o.clipFn(ctx);
    ctx.translate(cx, cy);
    ctx.rotate(VE.rad(st.rot));
    ctx.scale(c.flipH ? -1 : 1, c.flipV ? -1 : 1);
    ctx.globalAlpha = VE.clamp(st.alpha, 0, 1);
    ctx.globalCompositeOperation = c.blend || 'source-over';
    ctx.filter = filterStr(c, st.blur, t, sc);
    if (Math.abs(dw) > 0.5 && Math.abs(dh) > 0.5) ctx.drawImage(img, a0, b0, a1, b1, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
    if (geo) geo.push({ id: c.id, cx, cy, w: Math.abs(dw), h: Math.abs(dh), rot: st.rot });
  };

  const fillOver = (ctx, color, a) => {
    if (a <= 0) return;
    const P = S.project;
    ctx.save(); ctx.globalAlpha = VE.clamp(a, 0, 1); ctx.fillStyle = color; ctx.fillRect(0, 0, P.width, P.height); ctx.restore();
  };

  R.drawTransition = (ctx, tr, t, geo) => {
    const P = S.project, W = P.width, H = P.height;
    const p = VE.clamp((t - tr.t0) / (tr.t1 - tr.t0), 0, 1), e = ease.inOut(p);
    const { a, b } = tr;
    const A = (o) => R.drawClip(ctx, a, t, o, p < 0.5 ? geo : null);
    const B = (o) => R.drawClip(ctx, b, t, o, p >= 0.5 ? geo : null);
    switch (tr.type) {
      case 'fade': A({}); B({ alpha: e }); break;
      case 'black': case 'white': {
        const col = tr.type === 'black' ? '#000' : '#fff';
        if (p < 0.5) { A({}); fillOver(ctx, col, e * 2); } else { B({}); fillOver(ctx, col, (1 - e) * 2); }
        break;
      }
      case 'slide-left': A({ dx: -e * W }); B({ dx: (1 - e) * W }); break;
      case 'slide-right': A({ dx: e * W }); B({ dx: -(1 - e) * W }); break;
      case 'slide-up': A({ dy: -e * H }); B({ dy: (1 - e) * H }); break;
      case 'slide-down': A({ dy: e * H }); B({ dy: -(1 - e) * H }); break;
      case 'cover-left': A({}); B({ dx: (1 - e) * W }); break;
      case 'wipe-left': A({}); B({ clipFn: (x) => { x.beginPath(); x.rect(W * (1 - e), 0, W * e + 1, H); x.clip(); } }); break;
      case 'wipe-right': A({}); B({ clipFn: (x) => { x.beginPath(); x.rect(0, 0, W * e, H); x.clip(); } }); break;
      case 'wipe-up': A({}); B({ clipFn: (x) => { x.beginPath(); x.rect(0, H * (1 - e), W, H * e + 1); x.clip(); } }); break;
      case 'wipe-down': A({}); B({ clipFn: (x) => { x.beginPath(); x.rect(0, 0, W, H * e); x.clip(); } }); break;
      case 'circle': A({}); B({ clipFn: (x) => { x.beginPath(); x.arc(W / 2, H / 2, (e * Math.hypot(W, H)) / 2 + 0.5, 0, Math.PI * 2); x.clip(); } }); break;
      case 'zoom-in': A({ scaleMul: 1 + e * 0.6, alpha: 1 - e }); B({ scaleMul: 0.6 + 0.4 * e, alpha: e }); break;
      case 'zoom-out': A({ scaleMul: 1 - e * 0.4, alpha: 1 - e }); B({ scaleMul: 1.6 - 0.6 * e, alpha: e }); break;
      case 'blur': A({ blur: e * 40 }); B({ blur: (1 - e) * 40, alpha: e }); break;
      case 'spin': if (p < 0.5) A({ rot: e * 180, scaleMul: 1 - e }); else B({ rot: -(1 - e) * 180, scaleMul: e }); break;
      case 'glitch': if (p < 0.5) A({ glitch: 1 }); else B({ glitch: 1 }); break;
      case 'pixel': if (p < 0.5) A({ pixel: p * 2 }); else B({ pixel: (1 - p) * 2 }); break;
      default: if (p < 0.5) A({}); else B({});
    }
  };

  /* main entry: draw frame at time t. returns geometry list for hit-testing */
  R.drawFrame = (ctx, t, width, height) => {
    const P = S.project;
    R.sc = width / P.width;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = P.bgColor || '#000';
    ctx.fillRect(0, 0, width, height);
    ctx.setTransform(R.sc, 0, 0, R.sc, 0, 0);
    const geo = [];
    const trs = R.transitions();
    const vis = S.tracks.filter((tr) => tr.kind === 'visual' && !tr.hidden);
    if (P.bgType === 'blur') {
      // blurred, zoomed copy of the bottom-most picture as background
      for (let i = vis.length - 1; i >= 0; i--) {
        const c = S.clips.find((x) => x.trackId === vis[i].id && (x.type === 'video' || x.type === 'image') && t >= x.start && t < x.start + x.duration);
        if (!c) continue;
        const src = getSource(c, t, R.sc);
        if (src) {
          const k = Math.max(P.width / src.w, P.height / src.h) * 1.1;
          ctx.save();
          ctx.filter = `blur(${P.bgBlur * R.sc}px) brightness(0.85)`;
          ctx.drawImage(src.img, (P.width - src.w * k) / 2, (P.height - src.h * k) / 2, src.w * k, src.h * k);
          ctx.restore();
        }
        break;
      }
    }
    for (let i = vis.length - 1; i >= 0; i--) {
      const tr = vis[i];
      const x = trs.find((q) => q.track === tr && t >= q.t0 && t < q.t1);
      if (x) { R.drawTransition(ctx, x, t, geo); continue; }
      for (const c of S.clips) if (c.trackId === tr.id && t >= c.start && t < c.start + c.duration) R.drawClip(ctx, c, t, {}, geo);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return geo;
  };
})();
