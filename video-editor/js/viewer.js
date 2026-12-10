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
