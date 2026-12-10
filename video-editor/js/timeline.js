'use strict';
/* Multi-track timeline */
(() => {
  const S = VE.state, ui = VE.ui, h = VE.h;
  const HEAD = 150;
  const TL = (VE.timeline = {});
  let scroller, content, tracksEl, rulerCv, playheadEl, newTrackEl, timeLabel;
  let drag = null;

  const laneH = (t) => (t.kind === 'audio' ? 46 : t.main ? 66 : 54);
  const timeAt = (clientX) => (clientX - content.getBoundingClientRect().left - HEAD) / ui.zoom;

  TL.init = () => {
    const root = VE.$('#timeline');
    root.innerHTML = '';
    timeLabel = h('span.tl-timelabel');
    rulerCv = h('canvas.tl-ruler');
    tracksEl = h('div.tl-tracks');
    newTrackEl = h('div.tl-newtrack', h('div.track-head', '+'), h('div.tl-newtrack-lane', 'Hierher ziehen, um eine neue Spur anzulegen'));
    playheadEl = h('div.tl-playhead', h('div.ph-knob'));
    content = h('div.tl-content', h('div.tl-ruler-row', h('div.track-head.ruler-head', timeLabel), rulerCv), tracksEl, newTrackEl, playheadEl);
    scroller = h('div.tl-scroll', content);
    root.append(scroller);

    scroller.addEventListener('scroll', () => { drawRuler(); updatePlayhead(); });
    scroller.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const tAt = timeAt(e.clientX);
        const before = e.clientX - scroller.getBoundingClientRect().left;
        TL.setZoom(ui.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
        scroller.scrollLeft = HEAD + tAt * ui.zoom - before;
      } else if (e.shiftKey) { scroller.scrollLeft += e.deltaY; e.preventDefault(); }
    }, { passive: false });
    scroller.addEventListener('pointerdown', onDown);
    scroller.addEventListener('dblclick', (e) => {
      const ce = e.target.closest('.clip');
      if (ce) { const c = VE.clip(ce.dataset.id); if (c && (c.type === 'text' || c.type === 'sticker')) VE.inspector.focusText(); }
    });
    scroller.addEventListener('contextmenu', onContext);
    // drag & drop from library / OS
    scroller.addEventListener('dragover', (e) => { e.preventDefault(); markDrop(e); });
    scroller.addEventListener('dragleave', () => VE.$$('.drop-hint').forEach((x) => x.classList.remove('drop-hint')));
    scroller.addEventListener('drop', onDrop);
    new ResizeObserver(() => { TL.render(); }).observe(scroller);
  };

  TL.setZoom = (z) => {
    ui.zoom = VE.clamp(z, 4, 600);
    VE.$('#zoomSlider') && (VE.$('#zoomSlider').value = Math.log(ui.zoom));
    TL.render();
  };
  TL.zoomFit = () => {
    const d = Math.max(5, VE.duration());
    TL.setZoom((scroller.clientWidth - HEAD - 40) / d);
    scroller.scrollLeft = 0;
  };

  /* ---------- rendering ---------- */
  TL.render = () => {
    if (!content) return;
    const dur = VE.duration();
    const visSec = (scroller.clientWidth - HEAD) / ui.zoom;
    const total = Math.max(dur + Math.max(10, visSec * 0.5), visSec);
    content.style.width = HEAD + total * ui.zoom + 'px';
    tracksEl.innerHTML = '';
    const trs = VE.render.transitions();
    for (const t of S.tracks) tracksEl.append(trackRow(t, trs));
    drawRuler();
    updatePlayhead();
  };

  const iconBtn = (sym, title, on, active) => h('button.th-btn' + (active ? '.active' : ''), { title, onclick: (e) => { e.stopPropagation(); on(); } }, sym);

  const trackRow = (t, trs) => {
    const head = h('div.track-head' + (t.main ? '.main' : ''),
      h('div.th-name', { title: 'Doppelklick zum Umbenennen', ondblclick: async () => { const n = await VE.prompt('Spur umbenennen', t.name); if (n) { t.name = n; VE.commit(); } } },
        h('span.th-kind', t.kind === 'audio' ? '♪' : t.main ? '★' : '▣'), t.name),
      h('div.th-btns',
        t.kind === 'visual' ? iconBtn(t.hidden ? '◌' : '◉', t.hidden ? 'Spur einblenden' : 'Spur ausblenden', () => { t.hidden = !t.hidden; VE.commit(); }, t.hidden) : null,
        iconBtn(t.muted ? '🔇' : '🔊', t.muted ? 'Ton an' : 'Stummschalten', () => { t.muted = !t.muted; VE.commit(); }, t.muted),
        iconBtn(t.locked ? '🔒' : '🔓', t.locked ? 'Entsperren' : 'Sperren', () => { t.locked = !t.locked; VE.commit(); }, t.locked),
        !t.main ? iconBtn('🗑', 'Spur löschen', async () => {
          const n = S.clips.filter((c) => c.trackId === t.id);
          if (n.length && !(await VE.confirm('Spur löschen', `Die Spur enthält ${n.length} Clip(s). Wirklich löschen?`, 'Löschen'))) return;
          S.clips = S.clips.filter((c) => c.trackId !== t.id);
          S.tracks.splice(S.tracks.indexOf(t), 1);
          VE.commit();
        }) : null));
    const lane = h('div.track-lane' + (t.locked ? '.locked' : '') + (t.hidden ? '.hidden-track' : ''));
    lane.dataset.track = t.id;
    const cs = VE.trackClips(t.id);
    for (const c of cs) lane.append(clipEl(c));
    // cut buttons between adjacent clips (transitions)
    if (t.kind === 'visual') {
      for (let i = 1; i < cs.length; i++) {
        const a = cs[i - 1], b = cs[i];
        if (Math.abs(a.start + a.duration - b.start) > 0.02) continue;
        const has = trs.find((x) => x.b === b);
        lane.append(h('button.cut-btn' + (has ? '.has' : ''), {
          style: { left: b.start * ui.zoom + 'px' },
          title: has ? 'Übergang: ' + VE.TRANSITIONS[b.transition.type] : 'Übergang hinzufügen',
          onpointerdown: (e) => e.stopPropagation(),
          onclick: (e) => { e.stopPropagation(); VE.select(b.id); VE.library.setTab('transitions'); VE.inspector.setTab(b, 'anim'); },
        }, has ? '⧖' : '+'));
      }
    }
    return h('div.track-row', { style: { height: laneH(t) + 'px' } }, head, lane);
  };

  const clipEl = (c) => {
    const m = VE.mediaOf(c);
    const w = Math.max(2, c.duration * ui.zoom);
    const el = h('div.clip.clip-' + c.type + (ui.selected.has(c.id) ? '.selected' : '') + (m && m.missing ? '.missing' : ''), {
      style: { left: c.start * ui.zoom + 'px', width: w + 'px' },
    });
    el.dataset.id = c.id;
    const body = h('div.clip-body');
    if (c.type === 'video' || c.type === 'image') {
      const strip = h('div.clip-strip');
      if (m && m.thumbs && m.thumbs.length) {
        const tw = 60, n = Math.min(80, Math.ceil(w / tw));
        for (let i = 0; i < n; i++) {
          let idx = 0;
          if (c.type === 'video' && isFinite(m.duration) && m.duration > 0) {
            const st = c.in + ((i + 0.5) * tw / ui.zoom) * c.speed;
            idx = VE.clamp(Math.floor((st / m.duration) * m.thumbs.length), 0, m.thumbs.length - 1);
          }
          strip.append(h('img', { src: m.thumbs[idx], draggable: false }));
        }
      }
      body.append(strip);
    } else if (c.type === 'audio') {
      const cv = h('canvas.clip-wave');
      cv.width = Math.min(4000, Math.ceil(w)); cv.height = 30;
      drawWave(cv, c, m);
      body.append(cv);
    } else if (c.type === 'color') body.style.background = c.color;
    const label = c.type === 'text' || c.type === 'sticker' ? (c.type === 'sticker' ? c.text.content : 'T  ' + c.text.content.split('\n')[0]) : (c.name || (m && m.name) || c.type);
    const badges = [];
    if (c.speed !== 1) badges.push(c.speed + '×');
    if (c.effect !== 'none') badges.push('✦');
    if (c.filter !== 'none') badges.push('◐');
    if (c.chroma.on) badges.push('🟩');
    if (c.type === 'video' && c.audioDetached) badges.push('🔇');
    if (c.audioFx !== 'none') badges.push('🎚');
    body.append(h('div.clip-label', h('span', label), badges.length ? h('span.clip-badges', badges.join(' ')) : null));
    if (c.fadeIn > 0) body.append(h('div.fade-in', { style: { width: c.fadeIn * ui.zoom + 'px' } }));
    if (c.fadeOut > 0) body.append(h('div.fade-out', { style: { width: c.fadeOut * ui.zoom + 'px' } }));
    // keyframe diamonds
    const kt = new Set();
    for (const p in c.keyframes) for (const k of c.keyframes[p]) kt.add(k.t);
    for (const t of kt) body.append(h('div.kf-dot', { style: { left: t * ui.zoom + 'px' }, title: 'Keyframe', onpointerdown: (e) => { e.stopPropagation(); VE.setTime(c.start + t); } }));
    el.append(body, h('div.clip-handle.l'), h('div.clip-handle.r'));
    return el;
  };

  const drawWave = (cv, c, m) => {
    const x = cv.getContext('2d');
    x.clearRect(0, 0, cv.width, cv.height);
    const pk = VE.getPeaks(m);
    x.fillStyle = 'rgba(255,255,255,0.7)';
    if (!pk || !pk.length) { x.fillRect(0, cv.height / 2, cv.width, 1); return; }
    const scale = cv.width / (c.duration * ui.zoom);
    for (let px = 0; px < cv.width; px++) {
      const t = px / scale / ui.zoom;
      const st = c.in + t * c.speed, st2 = c.in + (t + 1 / scale / ui.zoom) * c.speed;
      let mx = 0;
      for (let i = Math.floor(st * m.peakRate); i <= Math.floor(st2 * m.peakRate) && i < pk.length; i++) mx = Math.max(mx, pk[i] || 0);
      const v = Math.min(1, mx * c.volume) * cv.height * 0.95;
      x.fillRect(px, (cv.height - v) / 2, 1, Math.max(1, v));
    }
  };
  VE.on('peaks', () => TL.render());

  const drawRuler = () => {
    if (!rulerCv) return;
    const w = Math.max(10, scroller.clientWidth - HEAD), H = 26, dpr = window.devicePixelRatio || 1;
    rulerCv.width = w * dpr; rulerCv.height = H * dpr;
    rulerCv.style.width = w + 'px'; rulerCv.style.height = H + 'px';
    const x = rulerCv.getContext('2d');
    x.scale(dpr, dpr);
    x.clearRect(0, 0, w, H);
    const t0 = scroller.scrollLeft / ui.zoom, t1 = t0 + w / ui.zoom;
    const steps = [1 / 30, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
    const major = steps.find((s) => s * ui.zoom >= 70) || 600;
    const minor = major / (major >= 1 ? 5 : 2);
    x.fillStyle = '#7d8590'; x.font = '10px system-ui'; x.textBaseline = 'top';
    for (let t = Math.floor(t0 / minor) * minor; t <= t1; t += minor) {
      const px = (t - t0) * ui.zoom;
      const isMaj = Math.abs(t / major - Math.round(t / major)) < 1e-6;
      x.fillRect(px, isMaj ? 14 : 19, 1, isMaj ? 12 : 7);
      if (isMaj) x.fillText(major < 1 ? VE.fmtTime(t, S.project.fps) : VE.fmtShort(t).replace(/\.0$/, ''), px + 3, 2);
    }
    for (const mk of S.markers) {
      const px = (mk.time - t0) * ui.zoom;
      if (px < -6 || px > w + 6) continue;
      x.fillStyle = mk.color || '#f5c542';
      x.beginPath(); x.moveTo(px - 5, 12); x.lineTo(px + 5, 12); x.lineTo(px, 20); x.fill();
    }
  };
  TL.drawRuler = drawRuler;

  const updatePlayhead = () => {
    if (!playheadEl) return;
    const px = HEAD + ui.playhead * ui.zoom;
    playheadEl.style.left = px + 'px';
    playheadEl.style.visibility = px < scroller.scrollLeft + HEAD - 1 ? 'hidden' : 'visible';
    timeLabel.textContent = VE.fmtTime(ui.playhead, S.project.fps);
  };
  TL.updatePlayhead = updatePlayhead;
  TL.followPlayhead = () => {
    const px = HEAD + ui.playhead * ui.zoom;
    const vw = scroller.clientWidth;
    if (px > scroller.scrollLeft + vw - 40) scroller.scrollLeft = px - HEAD - 40;
    else if (px < scroller.scrollLeft + HEAD) scroller.scrollLeft = Math.max(0, px - HEAD - 40);
  };

  /* ---------- snapping ---------- */
  const snapPoints = (ignore) => {
    const pts = [0, ui.playhead];
    for (const c of S.clips) if (!ignore.has(c.id)) pts.push(c.start, c.start + c.duration);
    for (const m of S.markers) pts.push(m.time);
    return pts;
  };
  const snap = (t, pts, enabled = ui.snap) => {
    if (!enabled) return { t, hit: null };
    const thr = 8 / ui.zoom;
    let best = null;
    for (const p of pts) if (Math.abs(p - t) < thr && (best === null || Math.abs(p - t) < Math.abs(best - t))) best = p;
    return best === null ? { t, hit: null } : { t: best, hit: best };
  };
  const showSnap = (t) => {
    let line = VE.$('.snap-line', content);
    if (t == null) { line && line.remove(); return; }
    if (!line) { line = h('div.snap-line'); content.append(line); }
    line.style.left = HEAD + t * ui.zoom + 'px';
  };

  /* ---------- pointer interactions ---------- */
  const onDown = (e) => {
    if (e.button !== 0) return;
    VE.$('#ctxMenu').classList.remove('open');
    const handle = e.target.closest('.clip-handle');
    const ce = e.target.closest('.clip');
    const ruler = e.target.closest('.tl-ruler-row') || e.target.closest('.tl-playhead');
    if (e.target.closest('.track-head') && !ruler) return;
    if (ruler) {
      // marker click?
      const t = timeAt(e.clientX);
      const mk = S.markers.find((m) => Math.abs(m.time - t) * ui.zoom < 6);
      if (mk && e.target === rulerCv && e.offsetY < 22) { VE.setTime(mk.time); return; }
      return startScrub(e);
    }
    if (ce) {
      const c = VE.clip(ce.dataset.id);
      if (!c) return;
      const tr = VE.track(c.trackId);
      if (e.shiftKey || e.ctrlKey || e.metaKey) { VE.select(c.id, true); return; }
      if (!ui.selected.has(c.id)) VE.select(c.id);
      if (tr && tr.locked) return;
      if (handle) return startTrim(e, c, handle.classList.contains('l') ? 'l' : 'r');
      return startMove(e, c);
    }
    if (e.target.closest('.track-lane')) {
      if (!e.shiftKey) VE.select([]);
      startScrub(e);
    }
  };

  const startScrub = (e) => {
    const wasPlaying = ui.playing;
    if (wasPlaying) VE.pause();
    const move = (ev) => {
      let t = Math.max(0, timeAt(ev.clientX));
      if (ui.snap && ev.shiftKey) t = snap(t, snapPoints(new Set())).t;
      VE.setTime(t);
    };
    move(e);
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); if (wasPlaying) VE.play(); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const laneUnder = (x, y) => {
    const el = document.elementFromPoint(x, y);
    if (!el) return null;
    if (el.closest('.tl-newtrack')) return 'new';
    const lane = el.closest('.track-lane') || (el.closest('.track-row') && el.closest('.track-row').querySelector('.track-lane'));
    return lane ? VE.track(lane.dataset.track) : null;
  };

  const startMove = (e, c) => {
    const sel = VE.selectedClips().filter((x) => { const t = VE.track(x.trackId); return t && !t.locked; });
    const orig = sel.map((x) => ({ c: x, start: x.start, trackId: x.trackId }));
    const ignore = new Set(sel.map((x) => x.id));
    const pts = snapPoints(ignore);
    const x0 = e.clientX, y0 = e.clientY;
    let moved = false, target = null;
    const minStart = Math.min(...orig.map((o) => o.start));
    const move = (ev) => {
      if (!moved && Math.abs(ev.clientX - x0) < 3 && Math.abs(ev.clientY - y0) < 3) return;
      moved = true;
      document.body.classList.add('dragging');
      let dt = (ev.clientX - x0) / ui.zoom;
      dt = Math.max(dt, -minStart);
      const prim = orig.find((o) => o.c === c);
      const s1 = snap(prim.start + dt, pts), s2 = snap(prim.start + c.duration + dt, pts);
      let hit = null;
      if (s1.hit !== null) { dt = s1.t - prim.start; hit = s1.hit; }
      else if (s2.hit !== null) { dt = s2.t - prim.start - c.duration; hit = s2.hit; }
      showSnap(hit);
      for (const o of orig) o.c.start = Math.max(0, o.start + dt);
      target = sel.length === 1 ? laneUnder(ev.clientX, ev.clientY) : null;
      VE.$$('.drop-hint').forEach((x) => x.classList.remove('drop-hint'));
      if (target === 'new') newTrackEl.classList.add('drop-hint');
      else if (target && target.kind === VE.kindOf(c.type)) {
        if (c.trackId !== target.id) c.trackId = target.id;
      }
      for (const o of orig) {
        const el = VE.$(`.clip[data-id="${o.c.id}"]`, tracksEl);
        if (!el) continue;
        el.style.left = o.c.start * ui.zoom + 'px';
        const lane = VE.$(`.track-lane[data-track="${o.c.trackId}"]`, tracksEl);
        if (lane && el.parentNode !== lane) lane.append(el);
        el.classList.add('moving');
      }
      VE.requestRender();
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('dragging');
      showSnap(null);
      newTrackEl.classList.remove('drop-hint');
      if (!moved) { if (!e.shiftKey) VE.select(c.id); return; }
      if (target === 'new') {
        const nt = VE.addTrack(VE.kindOf(c.type));
        c.trackId = nt.id;
      }
      VE.resolve(orig.map((o) => o.c));
      VE.commit();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const startTrim = (e, c, side) => {
    const o = { start: c.start, duration: c.duration, in: c.in };
    const ignore = new Set([c.id]);
    const pts = snapPoints(ignore);
    const neighbours = VE.trackClips(c.trackId).filter((x) => x !== c);
    const mt = VE.mainTrack();
    const packing = mt && c.trackId === mt.id && ui.magnet;
    const prevEnd = Math.max(0, ...neighbours.filter((x) => x.start + x.duration <= o.start + 1e-3).map((x) => x.start + x.duration));
    const nextStart = Math.min(Infinity, ...neighbours.filter((x) => x.start >= o.start + o.duration - 1e-3).map((x) => x.start));
    const maxSrc = VE.maxSourceDur(c);
    const x0 = e.clientX;
    document.body.classList.add('dragging-ew');
    const move = (ev) => {
      let dt = (ev.clientX - x0) / ui.zoom;
      let hit = null;
      if (side === 'l') {
        let ns = o.start + dt;
        const s = snap(ns, pts); if (s.hit !== null) { ns = s.t; hit = s.hit; }
        dt = ns - o.start;
        const minDt = Math.max(-o.in / c.speed, packing ? -Infinity : prevEnd - o.start, -o.start);
        dt = VE.clamp(dt, minDt, o.duration - 0.1);
        c.start = VE.round(o.start + dt, 4);
        c.in = VE.round(o.in + dt * c.speed, 4);
        c.duration = VE.round(o.duration - dt, 4);
      } else {
        let ne = o.start + o.duration + dt;
        const s = snap(ne, pts); if (s.hit !== null) { ne = s.t; hit = s.hit; }
        let nd = ne - o.start;
        const maxD = Math.min((maxSrc - o.in) / c.speed, packing ? Infinity : nextStart - o.start);
        nd = VE.clamp(nd, 0.1, maxD);
        c.duration = VE.round(nd, 4);
      }
      showSnap(hit);
      const el = VE.$(`.clip[data-id="${c.id}"]`, tracksEl);
      if (el) { el.style.left = c.start * ui.zoom + 'px'; el.style.width = c.duration * ui.zoom + 'px'; }
      VE.requestRender();
      VE.emit('trim', c);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('dragging-ew');
      showSnap(null);
      // keep keyframes relative to the content
      if (side === 'l' && c.start !== o.start) {
        const sh = c.start - o.start;
        for (const p in c.keyframes) c.keyframes[p] = c.keyframes[p].map((k) => ({ ...k, t: VE.round(k.t - sh, 3) })).filter((k) => k.t >= -0.001 && k.t <= c.duration + 0.001);
      }
      if (packing) {
        // left-trim on the magnetic track keeps the clip in place
        VE.pack();
      }
      VE.commit();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  /* ---------- drop from library / files ---------- */
  const markDrop = (e) => {
    VE.$$('.drop-hint').forEach((x) => x.classList.remove('drop-hint'));
    const tgt = laneUnder(e.clientX, e.clientY);
    if (tgt === 'new') newTrackEl.classList.add('drop-hint');
    else if (tgt) { const l = VE.$(`.track-lane[data-track="${tgt.id}"]`, tracksEl); l && l.classList.add('drop-hint'); }
  };
  const onDrop = async (e) => {
    e.preventDefault();
    VE.$$('.drop-hint').forEach((x) => x.classList.remove('drop-hint'));
    const t = Math.max(0, timeAt(e.clientX));
    let tgt = laneUnder(e.clientX, e.clientY);
    if (e.dataTransfer.files && e.dataTransfer.files.length) {
      VE.importFiles(e.dataTransfer.files, { addToTimeline: true, at: t, trackId: tgt && tgt !== 'new' ? tgt.id : null });
      return;
    }
    const raw = e.dataTransfer.getData('application/x-cutstudio');
    if (!raw) return;
    const d = JSON.parse(raw);
    const kind = d.kind === 'media' ? VE.kindOf((VE.media.get(d.id) || {}).type) : d.kind === 'sfx' ? 'audio' : 'visual';
    if (tgt === 'new') tgt = VE.addTrack(kind);
    const trackId = tgt && tgt.kind === kind ? tgt.id : null;
    await VE.library.addItem(d, t, trackId);
  };

  /* ---------- context menu ---------- */
  const onContext = (e) => {
    e.preventDefault();
    const ce = e.target.closest('.clip');
    const t = timeAt(e.clientX);
    const items = [];
    if (ce) {
      const c = VE.clip(ce.dataset.id);
      if (!ui.selected.has(c.id)) VE.select(c.id);
      items.push(
        ['✂ Teilen am Abspielkopf', 'S', () => VE.actions.split()],
        ['⧉ Duplizieren', 'Strg+D', () => VE.actions.duplicate()],
        ['⎘ Kopieren', 'Strg+C', () => VE.actions.copy()],
        ['📋 Einfügen', 'Strg+V', () => VE.actions.paste()],
        null,
        ['🗑 Löschen', 'Entf', () => VE.actions.del(false)],
        ['⇤ Löschen & Lücke schließen', 'Umschalt+Entf', () => VE.actions.del(true)],
        null);
      if (c.type === 'video') items.push(['❄ Standbild einfügen', '', () => VE.actions.freeze()], ['♪ Audio extrahieren', '', () => VE.actions.extractAudio()]);
      if (c.type === 'audio') items.push(['🥁 Beats erkennen (Marker)', '', () => VE.actions.beats()]);
      if (VE.VISUAL.has(c.type)) items.push(['⟲ Transformation zurücksetzen', '', () => { for (const x of VE.selectedClips()) Object.assign(x, { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, keyframes: {} }); VE.commit(); }]);
    } else {
      const mk = S.markers.find((m) => Math.abs(m.time - t) * ui.zoom < 8);
      if (mk) items.push(['✕ Marker entfernen', '', () => { S.markers.splice(S.markers.indexOf(mk), 1); VE.commit(); }]);
      items.push(['📋 Einfügen', 'Strg+V', () => VE.actions.paste()], ['⚑ Marker hier setzen', 'M', () => { S.markers.push({ id: VE.uid('mk'), time: VE.round(t, 3), color: '#4fc3f7', label: '' }); VE.commit(); }]);
      if (S.markers.length) items.push(['✕ Alle Marker entfernen', '', () => { S.markers = []; VE.commit(); }]);
    }
    VE.showMenu(e.clientX, e.clientY, items);
  };

  VE.showMenu = (x, y, items) => {
    const m = VE.$('#ctxMenu');
    m.innerHTML = '';
    for (const it of items) {
      if (!it) { m.append(h('div.menu-sep')); continue; }
      m.append(h('div.menu-item', { onclick: () => { m.classList.remove('open'); it[2](); } }, h('span', it[0]), it[1] ? h('kbd', it[1]) : null));
    }
    m.classList.add('open');
    const r = m.getBoundingClientRect();
    m.style.left = Math.min(x, innerWidth - r.width - 8) + 'px';
    m.style.top = Math.min(y, innerHeight - r.height - 8) + 'px';
  };
  window.addEventListener('pointerdown', (e) => { if (!e.target.closest('#ctxMenu')) VE.$('#ctxMenu').classList.remove('open'); });
})();
