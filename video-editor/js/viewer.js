'use strict';
/* Preview player: canvas sizing, render loop, on-canvas transform handles */
(() => {
  const S = VE.state, ui = VE.ui, h = VE.h;
  let stage, wrap, cv, ctx, ov, octx, geo = [], dirty = true, guides = null;
  const V = (VE.viewer = {});

  V.init = () => {
    stage = VE.$('#stage');
    wrap = VE.$('#canvasWrap');
    cv = VE.$('#preview');
    ov = VE.$('#overlay');
    ctx = cv.getContext('2d');
    octx = ov.getContext('2d');
    new ResizeObserver(V.layout).observe(stage);
    ov.addEventListener('pointerdown', onDown);
    ov.addEventListener('wheel', onWheel, { passive: false });
    ov.addEventListener('dblclick', () => { const c = VE.selectedClip(); if (c && (c.type === 'text' || c.type === 'sticker')) VE.inspector.focusText(); });
    stage.addEventListener('dragover', (e) => e.preventDefault());
    stage.addEventListener('drop', async (e) => {
      e.preventDefault();
      if (e.dataTransfer.files.length) return VE.importFiles(e.dataTransfer.files, { addToTimeline: true, at: ui.playhead });
      const raw = e.dataTransfer.getData('application/x-cutstudio');
      if (raw) VE.library.addItem(JSON.parse(raw), ui.playhead, null);
    });
    const loop = () => {
      const playing = VE.tick();
      if (playing) VE.timeline.followPlayhead();
      if (dirty || playing) { dirty = false; draw(); }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  };

  VE.requestRender = () => { dirty = true; };

  V.layout = () => {
    if (!stage) return;
    const P = S.project;
    const sw = stage.clientWidth - 16, sh = stage.clientHeight - 16;
    const k = Math.min(sw / P.width, sh / P.height);
    const w = Math.max(10, Math.floor(P.width * k)), hh = Math.max(10, Math.floor(P.height * k));
    wrap.style.width = w + 'px'; wrap.style.height = hh + 'px';
    const dpr = window.devicePixelRatio || 1;
    // preview resolution: quality * project resolution, but never more than the display needs
    const q = ui.previewQuality;
    const pw = Math.round(Math.min(P.width * q, w * dpr * 1.25)), ph = Math.round((pw * P.height) / P.width);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    ov.width = Math.round(w * dpr); ov.height = Math.round(hh * dpr);
    dirty = true;
  };

  const draw = () => {
    if (!S.project) return;
    geo = VE.render.drawFrame(ctx, ui.playhead, cv.width, cv.height);
    drawOverlay();
  };
  V.drawNow = draw;


  /* ---------- platform safe zones (9:16) ----------
     Areas the platform's own UI covers, as fractions of the frame (reference 1080 × 1920).
     Values follow the platforms' published guidance, rounded; they shift a little by device. */
  VE.SAFE_ZONES = {
    reels: {
      name: 'Instagram Reels',
      zones: [
        { id: 'top', x: 0, y: 0, w: 1, h: 0.12, label: 'Kopfzeile: „Reels“, Kamera' },
        { id: 'right', x: 0.86, y: 0.44, w: 0.14, h: 0.35, label: 'Like, Kommentar, Teilen, Audio' },
        { id: 'bottom', x: 0, y: 0.79, w: 1, h: 0.21, label: 'Profil, Bildunterschrift, Audio' },
      ],
      icons: ['♥', '💬', '➤', '⋯'], title: 'Reels', side: 0.04,
    },
    'hs-reels': {
      name: 'HUND SCHWEIZ CD (Reels)',
      zones: [
        { id: 'top', x: 0, y: 0, w: 1, h: 250 / 1920, label: 'Über y = 250: kein Text (Kopfzeile)' },
        { id: 'right', x: 1 - 140 / 1080, y: 250 / 1920, w: 140 / 1080, h: 1350 / 1920, label: 'Rechts 140 px frei: Buttons' },
        { id: 'bottom', x: 0, y: 1600 / 1920, w: 1, h: 320 / 1920, label: 'Unter y = 1600: kein Text (Profil, Text)' },
      ],
      icons: ['♥', '💬', '➤', '⋯'], title: 'Reels', side: 0.04,
    },
    tiktok: {
      name: 'TikTok',
      zones: [
        { id: 'top', x: 0, y: 0, w: 1, h: 0.08, label: 'Folge ich | Für dich, Suche' },
        { id: 'right', x: 0.85, y: 0.38, w: 0.15, h: 0.44, label: 'Profil, Like, Kommentar, Teilen' },
        { id: 'bottom', x: 0, y: 0.82, w: 1, h: 0.18, label: 'Name, Beschreibung, Sound, Navigation' },
      ],
      icons: ['♥', '💬', '🔖', '➤'], title: 'Für dich', side: 0.04,
    },
    shorts: {
      name: 'YouTube Shorts',
      zones: [
        { id: 'top', x: 0, y: 0, w: 1, h: 0.08, label: 'Suche, Menü' },
        { id: 'right', x: 0.86, y: 0.42, w: 0.14, h: 0.42, label: 'Like, Dislike, Kommentar, Teilen, Remix' },
        { id: 'bottom', x: 0, y: 0.84, w: 1, h: 0.16, label: 'Kanal, Titel, Abonnieren' },
      ],
      icons: ['👍', '👎', '💬', '➤'], title: 'Shorts', side: 0.04,
    },
  };
  let lastConflicts = 0;
  const loadPref = (k, d) => { try { const v = localStorage.getItem('cutstudio.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } };
  V.savePref = (k, v) => { try { localStorage.setItem('cutstudio.' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } };
  ui.safeZone = loadPref('safeZone', 'reels');        // platform preset
  ui.showSafeZones = loadPref('showSafeZones', false); // on / off
  ui.safeZoneMock = loadPref('safeZoneMock', true);    // draw a mock of the app's buttons and text

  /* clips whose box reaches into a blocked zone (only text and stickers: those must stay readable) */
  V.zoneConflicts = () => {
    const Z = VE.SAFE_ZONES[ui.safeZone];
    if (!ui.showSafeZones || !Z) return [];
    const P = S.project, out = [];
    for (const g of geo) {
      const c = VE.clip(g.id);
      if (!c || (c.type !== 'text' && c.type !== 'sticker')) continue;
      const a = VE.rad(g.rot), cw = Math.abs(Math.cos(a)), sw = Math.abs(Math.sin(a));
      const hw = (g.w * cw + g.h * sw) / 2, hh = (g.w * sw + g.h * cw) / 2;
      const box = { x0: (g.cx - hw) / P.width, x1: (g.cx + hw) / P.width, y0: (g.cy - hh) / P.height, y1: (g.cy + hh) / P.height };
      const hit = Z.zones.filter((z) => box.x0 < z.x + z.w && box.x1 > z.x && box.y0 < z.y + z.h && box.y1 > z.y);
      if (hit.length) out.push({ g, c, zones: hit });
    }
    return out;
  };

  const drawSafeZones = () => {
    const Z = VE.SAFE_ZONES[ui.safeZone];
    if (!ui.showSafeZones || !Z) {
      if (lastConflicts) { lastConflicts = 0; VE.emit('zones', 0); }
      return;
    }
    const W = ov.width, H = ov.height, dpr = window.devicePixelRatio || 1;
    const conflicts = V.zoneConflicts();
    const hot = new Set(conflicts.flatMap((x) => x.zones.map((z) => z.id)));
    const fs = Math.max(9, Math.round(Math.min(W, H * 0.5625) * 0.028));
    // hatch pattern for blocked areas
    const pc = VE.canvas('zone_hatch', 12 * dpr, 12 * dpr), px = pc.getContext('2d');
    px.clearRect(0, 0, pc.width, pc.height);
    px.strokeStyle = 'rgba(255,70,100,0.35)'; px.lineWidth = 2 * dpr;
    px.beginPath(); px.moveTo(0, pc.height); px.lineTo(pc.width, 0); px.stroke();
    const hatch = octx.createPattern(pc, 'repeat');
    octx.save();
    for (const z of Z.zones) {
      const x = z.x * W, y = z.y * H, w = z.w * W, h = z.h * H;
      octx.fillStyle = hot.has(z.id) ? 'rgba(255,40,70,0.32)' : 'rgba(255,40,70,0.14)';
      octx.fillRect(x, y, w, h);
      octx.fillStyle = hatch; octx.fillRect(x, y, w, h);
      octx.setLineDash([5 * dpr, 4 * dpr]);
      octx.strokeStyle = hot.has(z.id) ? '#ff3355' : 'rgba(255,80,110,0.85)';
      octx.lineWidth = (hot.has(z.id) ? 2 : 1.2) * dpr;
      octx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      octx.setLineDash([]);
      // label
      octx.font = `600 ${fs}px system-ui, sans-serif`;
      octx.textBaseline = 'top';
      // the button column is narrow: one short label above it, full description in the inspector
      const lines = [z.id === 'right' ? 'Buttons' : z.label];
      const pad = fs * 0.35;
      lines.forEach((ln, i) => {
        const tw = octx.measureText(ln).width;
        let lx = z.id === 'right' ? x + w - tw - pad * 2 - 2 * dpr : x + pad;
        let ly = z.id === 'bottom' ? y + h - (lines.length - i) * (fs + pad * 2) - pad : y + pad + i * (fs + pad * 2);
        if (z.id === 'right') ly = y - (lines.length - i) * (fs + pad * 2) - pad; // stacked above the button column
        lx = Math.max(2, lx); ly = Math.max(2, ly);
        octx.fillStyle = 'rgba(20,0,6,0.72)';
        octx.fillRect(lx, ly, tw + pad * 2, fs + pad * 1.6);
        octx.fillStyle = '#ffd7de';
        octx.fillText(ln, lx + pad, ly + pad * 0.8);
      });
    }
    // safe area outline
    const top = Math.max(...Z.zones.filter((z) => z.id === 'top').map((z) => z.y + z.h)) * H;
    const bottom = Math.min(...Z.zones.filter((z) => z.id === 'bottom').map((z) => z.y)) * H;
    const right = Math.min(...Z.zones.filter((z) => z.id === 'right').map((z) => z.x)) * W;
    const left = Z.side * W;
    octx.setLineDash([8 * dpr, 5 * dpr]);
    octx.strokeStyle = 'rgba(80,255,170,0.9)'; octx.lineWidth = 1.5 * dpr;
    octx.strokeRect(left, top, right - left, bottom - top);
    octx.setLineDash([]);
    octx.font = `600 ${fs}px system-ui, sans-serif`;
    octx.fillStyle = 'rgba(0,30,15,0.7)';
    const st = 'Sicherer Bereich für Text';
    octx.fillRect(left + 3 * dpr, top + 3 * dpr, octx.measureText(st).width + fs * 0.7, fs * 1.5);
    octx.fillStyle = '#8affc8';
    octx.fillText(st, left + 3 * dpr + fs * 0.35, top + 3 * dpr + fs * 0.25);

    // mock of the app's own buttons and text
    if (ui.safeZoneMock) {
      octx.globalAlpha = 0.85;
      octx.fillStyle = '#fff';
      octx.shadowColor = 'rgba(0,0,0,0.6)'; octx.shadowBlur = 4 * dpr;
      octx.textBaseline = 'middle';
      const zt = Z.zones.find((z) => z.id === 'top');
      octx.font = `700 ${fs * 1.5}px system-ui, sans-serif`;
      octx.textAlign = Z === VE.SAFE_ZONES.reels ? 'left' : 'center';
      octx.fillText(Z.title, Z === VE.SAFE_ZONES.reels ? W * 0.05 : W / 2, zt.h * H * 0.55);
      octx.textAlign = 'right';
      octx.fillText(Z === VE.SAFE_ZONES.reels ? '📷' : '⌕', W * 0.95, zt.h * H * 0.55);
      const zr = Z.zones.find((z) => z.id === 'right');
      const cx = (zr.x + zr.w / 2) * W, step = (zr.h * H) / Z.icons.length;
      octx.textAlign = 'center';
      Z.icons.forEach((ic, i) => {
        const cy = zr.y * H + step * (i + 0.45);
        octx.font = `${fs * 2}px system-ui, sans-serif`;
        octx.fillText(ic, cx, cy);
        octx.font = `600 ${fs * 0.85}px system-ui, sans-serif`;
        octx.fillText(['12,4K', '318', '1.024', ''][i] || '', cx, cy + fs * 1.6);
      });
      const zb = Z.zones.find((z) => z.id === 'bottom');
      const by = zb.y * H + fs * 1.4, ax = W * 0.05;
      octx.beginPath(); octx.arc(ax + fs * 1.1, by + fs * 0.6, fs * 1.1, 0, Math.PI * 2); octx.fill();
      octx.textAlign = 'left';
      octx.font = `700 ${fs * 1.1}px system-ui, sans-serif`;
      octx.fillText('deinkanal  · Folgen', ax + fs * 2.8, by + fs * 0.6);
      octx.shadowBlur = 0;
      octx.globalAlpha = 0.55;
      octx.fillRect(ax, by + fs * 2.4, W * 0.62, fs * 0.7);
      octx.fillRect(ax, by + fs * 3.6, W * 0.44, fs * 0.7);
      octx.globalAlpha = 0.85;
      octx.font = `${fs}px system-ui, sans-serif`;
      octx.fillText('♪ Originalton – deinkanal', ax, by + fs * 5.4);
      octx.globalAlpha = 1;
      octx.textAlign = 'left';
    }
    // warn about text/stickers inside blocked zones
    const k = toOv();
    for (const { g } of conflicts) {
      octx.save();
      octx.translate(g.cx * k, g.cy * k);
      octx.rotate(VE.rad(g.rot));
      octx.strokeStyle = '#ff3355'; octx.lineWidth = 2.5 * dpr; octx.setLineDash([6 * dpr, 4 * dpr]);
      octx.strokeRect((-g.w * k) / 2, (-g.h * k) / 2, g.w * k, g.h * k);
      octx.restore();
      const lbl = '⚠ Text in Sperrzone';
      octx.font = `700 ${fs}px system-ui, sans-serif`;
      octx.textBaseline = 'top';
      const tw = octx.measureText(lbl).width;
      const lx = VE.clamp(g.cx * k - tw / 2, 2, W - tw - fs), ly = VE.clamp((g.cy - g.h / 2) * k - fs * 1.8, 2, H - fs * 2);
      octx.fillStyle = '#ff3355'; octx.fillRect(lx - fs * 0.4, ly, tw + fs * 0.8, fs * 1.5);
      octx.fillStyle = '#fff'; octx.fillText(lbl, lx, ly + fs * 0.25);
    }
    // the zones only make sense in portrait
    if (Math.abs(S.project.width / S.project.height - 9 / 16) > 0.02) {
      const msg = 'Sperrzonen gelten für 9:16 – Format im Projekt auf 9:16 stellen';
      octx.font = `600 ${fs}px system-ui, sans-serif`;
      const tw = octx.measureText(msg).width;
      octx.fillStyle = 'rgba(0,0,0,0.75)'; octx.fillRect(W / 2 - tw / 2 - fs * 0.5, H / 2 - fs, tw + fs, fs * 2);
      octx.fillStyle = '#f5c542'; octx.textBaseline = 'middle'; octx.textAlign = 'center';
      octx.fillText(msg, W / 2, H / 2); octx.textAlign = 'left';
    }
    octx.restore();
    if (conflicts.length !== lastConflicts) { lastConflicts = conflicts.length; VE.emit('zones', lastConflicts); }
  };

  V.toggleSafeZones = (on = !ui.showSafeZones) => {
    ui.showSafeZones = on;
    V.savePref('showSafeZones', on);
    VE.emit('zonesToggled');
    VE.requestRender();
  };
  V.setSafeZone = (id) => {
    if (id === 'off') return V.toggleSafeZones(false);
    ui.safeZone = id;
    V.savePref('safeZone', id);
    V.toggleSafeZones(true);
  };

  /* ---------- overlay ---------- */
  const toOv = () => ov.width / S.project.width;
  const drawOverlay = () => {
    const k = toOv(), P = S.project;
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.clearRect(0, 0, ov.width, ov.height);
    if (ui.grid) {
      octx.strokeStyle = 'rgba(255,255,255,0.35)'; octx.lineWidth = 1;
      for (let i = 1; i < 3; i++) {
        octx.beginPath(); octx.moveTo((ov.width * i) / 3, 0); octx.lineTo((ov.width * i) / 3, ov.height); octx.stroke();
        octx.beginPath(); octx.moveTo(0, (ov.height * i) / 3); octx.lineTo(ov.width, (ov.height * i) / 3); octx.stroke();
      }
      octx.setLineDash([6, 6]); octx.strokeStyle = 'rgba(255,200,0,0.5)';
      octx.strokeRect(ov.width * 0.05, ov.height * 0.05, ov.width * 0.9, ov.height * 0.9);
      octx.setLineDash([]);
    }
    if (guides) {
      octx.strokeStyle = '#ff3d7f'; octx.lineWidth = 1;
      if (guides.v) { octx.beginPath(); octx.moveTo(ov.width / 2, 0); octx.lineTo(ov.width / 2, ov.height); octx.stroke(); }
      if (guides.h) { octx.beginPath(); octx.moveTo(0, ov.height / 2); octx.lineTo(ov.width, ov.height / 2); octx.stroke(); }
    }
    drawSafeZones();
    if (ui.playing) return;
    const dpr = window.devicePixelRatio || 1;
    for (const g of geo) {
      if (!ui.selected.has(g.id)) continue;
      octx.save();
      octx.translate(g.cx * k, g.cy * k);
      octx.rotate(VE.rad(g.rot));
      const w = g.w * k, hh = g.h * k;
      octx.strokeStyle = '#ffffff'; octx.lineWidth = 1.5 * dpr;
      octx.shadowColor = 'rgba(0,0,0,0.6)'; octx.shadowBlur = 3;
      octx.strokeRect(-w / 2, -hh / 2, w, hh);
      octx.shadowBlur = 0;
      if (ui.selected.size === 1) {
        const r = 6 * dpr;
        octx.fillStyle = '#fff';
        for (const [x, y] of [[-w / 2, -hh / 2], [w / 2, -hh / 2], [w / 2, hh / 2], [-w / 2, hh / 2]]) { octx.beginPath(); octx.arc(x, y, r, 0, 7); octx.fill(); }
        octx.beginPath(); octx.moveTo(0, -hh / 2); octx.lineTo(0, -hh / 2 - 26 * dpr); octx.stroke();
        octx.fillStyle = '#00d1c1';
        octx.beginPath(); octx.arc(0, -hh / 2 - 30 * dpr, r + 1, 0, 7); octx.fill();
      }
      octx.restore();
    }
    void P;
  };

  /* ---------- hit testing ---------- */
  const logical = (e) => {
    const r = ov.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * S.project.width, y: ((e.clientY - r.top) / r.height) * S.project.height };
  };
  const local = (g, p) => {
    const a = -VE.rad(g.rot), dx = p.x - g.cx, dy = p.y - g.cy;
    return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
  };
  const hitHandle = (g, p) => {
    const k = toOv(), dpr = window.devicePixelRatio || 1;
    const tol = (12 * dpr) / k;
    const l = local(g, p);
    if (Math.hypot(l.x, l.y + g.h / 2 + (30 * dpr) / k) < tol) return 'rot';
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) if (Math.hypot(l.x - (x * g.w) / 2, l.y - (y * g.h) / 2) < tol) return 'scale';
    return null;
  };
  const hit = (p) => {
    for (let i = geo.length - 1; i >= 0; i--) {
      const g = geo[i], l = local(g, p);
      const c = VE.clip(g.id);
      if (!c) continue;
      const t = VE.track(c.trackId);
      if (t && t.locked) continue;
      if (Math.abs(l.x) <= g.w / 2 && Math.abs(l.y) <= g.h / 2) return g;
    }
    return null;
  };

  const onDown = (e) => {
    if (e.button !== 0) return;
    const p = logical(e);
    const sel = VE.selectedClip();
    let g = sel && geo.find((x) => x.id === sel.id);
    let mode = g ? hitHandle(g, p) : null;
    if (!mode) {
      g = hit(p);
      if (!g) { VE.select([]); return; }
      if (!ui.selected.has(g.id)) VE.select(g.id);
      mode = 'move';
    }
    if (ui.playing) VE.pause();
    const c = VE.clip(g.id);
    const t = ui.playhead;
    const o = { x: VE.getProp(c, 'x', t), y: VE.getProp(c, 'y', t), scale: VE.getProp(c, 'scale', t), rot: VE.getProp(c, 'rotation', t) };
    const d0 = Math.hypot(p.x - g.cx, p.y - g.cy) || 1;
    const a0 = Math.atan2(p.y - g.cy, p.x - g.cx);
    let changed = false;
    const move = (ev) => {
      const q = logical(ev);
      changed = true;
      if (mode === 'move') {
        let nx = o.x + q.x - p.x, ny = o.y + q.y - p.y;
        guides = {};
        const thr = 12 / (toOv() / (window.devicePixelRatio || 1));
        if (!ev.altKey) {
          if (Math.abs(nx) < thr) { nx = 0; guides.v = true; }
          if (Math.abs(ny) < thr) { ny = 0; guides.h = true; }
        }
        VE.setProp(c, 'x', VE.round(nx, 1)); VE.setProp(c, 'y', VE.round(ny, 1));
      } else if (mode === 'scale') {
        const d = Math.hypot(q.x - g.cx, q.y - g.cy);
        VE.setProp(c, 'scale', VE.round(VE.clamp((o.scale * d) / d0, 0.02, 20), 3));
      } else {
        let r = o.rot + ((Math.atan2(q.y - g.cy, q.x - g.cx) - a0) * 180) / Math.PI;
        if (!ev.altKey) { const s = Math.round(r / 45) * 45; if (Math.abs(r - s) < 4) r = s; }
        VE.setProp(c, 'rotation', VE.round(r, 1));
      }
      VE.requestRender();
      VE.inspector.refresh();
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      guides = null;
      if (changed) VE.commit();
      VE.requestRender();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const commitWheel = VE.debounce(() => VE.commit(), 400);
  const onWheel = (e) => {
    const c = VE.selectedClip();
    if (!c || !VE.VISUAL.has(c.type)) return;
    e.preventDefault();
    const s = VE.getProp(c, 'scale', ui.playhead) * (e.deltaY < 0 ? 1.05 : 1 / 1.05);
    VE.setProp(c, 'scale', VE.round(VE.clamp(s, 0.02, 20), 3));
    VE.requestRender();
    VE.inspector.refresh();
    commitWheel();
  };

  V.snapshot = () => {
    const P = S.project;
    const c = document.createElement('canvas');
    c.width = P.width; c.height = P.height;
    VE.render.drawFrame(c.getContext('2d'), ui.playhead, P.width, P.height);
    c.toBlob((b) => VE.download(b, `${P.name || 'frame'}_${VE.fmtTime(ui.playhead, P.fps).replace(/:/g, '-')}.png`), 'image/png');
  };

  V.fullscreen = () => {
    const el = VE.$('#viewer');
    if (document.fullscreenElement) document.exitFullscreen();
    else el.requestFullscreen && el.requestFullscreen();
  };
})();
