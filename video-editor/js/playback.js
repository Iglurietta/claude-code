'use strict';
/* Playback engine: one media element per clip, Web Audio graph, transport clock, offline audio mixdown */
(() => {
  const S = VE.state, ui = VE.ui;
  const players = (VE.players = new Map());
  const A = (VE.audio = { ctx: null, master: null, monitor: null, dest: null });

  VE.AUDIO_FX = {
    none: 'Keiner', telephone: 'Telefon', radio: 'Radio', echo: 'Echo', hall: 'Hall (Kathedrale)',
    bass: 'Bass-Boost', muffled: 'Gedämpft', bright: 'Hell', robot: 'Roboter', chipmunk: 'Höhen-Shift (Mini)',
  };

  /* builds an effect chain in any (offline) AudioContext. returns {input, output} */
  VE.buildFx = (ctx, type) => {
    const inp = ctx.createGain(), out = ctx.createGain();
    const bq = (t, f, q, g) => { const b = ctx.createBiquadFilter(); b.type = t; b.frequency.value = f; if (q != null) b.Q.value = q; if (g != null) b.gain.value = g; return b; };
    switch (type) {
      case 'telephone': inp.connect(bq('highpass', 400, 0.7)).connect(bq('lowpass', 3000, 0.7)).connect(out); break;
      case 'radio': { const ws = ctx.createWaveShaper(); const cv = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; cv[i] = Math.tanh(x * 3); } ws.curve = cv; inp.connect(bq('bandpass', 1500, 0.9)).connect(ws).connect(out); break; }
      case 'echo': { const d = ctx.createDelay(2), fb = ctx.createGain(); d.delayTime.value = 0.32; fb.gain.value = 0.42; inp.connect(out); inp.connect(d); d.connect(fb).connect(d); d.connect(out); break; }
      case 'hall': {
        const conv = ctx.createConvolver(), len = ctx.sampleRate * 3, ir = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
        conv.buffer = ir;
        const wet = ctx.createGain(); wet.gain.value = 0.55;
        inp.connect(out); inp.connect(conv).connect(wet).connect(out); break;
      }
      case 'bass': inp.connect(bq('lowshelf', 140, null, 12)).connect(out); break;
      case 'muffled': inp.connect(bq('lowpass', 700, 0.8)).connect(out); break;
      case 'bright': inp.connect(bq('highshelf', 3500, null, 9)).connect(out); break;
      case 'robot': {
        const osc = ctx.createOscillator(), mod = ctx.createGain();
        osc.frequency.value = 50; mod.gain.value = 0;
        osc.connect(mod.gain); osc.start();
        inp.connect(mod).connect(bq('bandpass', 1200, 0.5)).connect(out);
        const dry = ctx.createGain(); dry.gain.value = 0.3; inp.connect(dry).connect(out);
        break;
      }
      case 'chipmunk': inp.connect(bq('highpass', 900, 0.7)).connect(bq('peaking', 3000, 1, 8)).connect(out); break;
      default: inp.connect(out);
    }
    return { input: inp, output: out };
  };

  VE.ensureAudio = () => {
    if (A.ctx) return A.ctx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    A.ctx = new Ctx({ latencyHint: 'interactive' });
    A.master = A.ctx.createGain();
    A.monitor = A.ctx.createGain();
    A.dest = A.ctx.createMediaStreamDestination();
    A.master.connect(A.monitor).connect(A.ctx.destination);
    A.master.connect(A.dest);
    for (const p of players.values()) wire(p);
    return A.ctx;
  };

  const wire = (p) => {
    if (!A.ctx || p.source) return;
    try { p.source = A.ctx.createMediaElementSource(p.el); } catch (e) { console.warn(e); return; }
    p.gain = A.ctx.createGain();
    p.gain.connect(A.master);
    setFx(p, (VE.clip(p.clipId) || {}).audioFx || 'none');
  };
  const setFx = (p, type) => {
    if (!p.source) return;
    try { p.source.disconnect(); } catch { /* not connected */ }
    if (p.fx) try { p.fx.output.disconnect(); } catch { /* ignore */ }
    p.fx = VE.buildFx(A.ctx, type);
    p.fxType = type;
    p.source.connect(p.fx.input);
    p.fx.output.connect(p.gain);
  };

  const createPlayer = (c) => {
    const m = VE.mediaOf(c);
    if (!m || !m.url) return null;
    const el = document.createElement(c.type === 'video' ? 'video' : 'audio');
    el.preload = 'auto';
    el.playsInline = true;
    el.src = m.url;
    const p = { el, clipId: c.id, mediaId: c.mediaId, source: null, gain: null, fx: null, fxType: 'none' };
    el.addEventListener('seeked', () => VE.requestRender());
    el.addEventListener('loadeddata', () => VE.requestRender());
    players.set(c.id, p);
    wire(p);
    return p;
  };

  VE.syncPlayerSet = () => {
    for (const [id, p] of players) {
      const c = VE.clip(id);
      if (!c || c.mediaId !== p.mediaId || !VE.mediaOf(c) || VE.mediaOf(c).url !== p.el.src) {
        p.el.pause();
        try { p.source && p.source.disconnect(); p.gain && p.gain.disconnect(); } catch { /* ignore */ }
        p.el.removeAttribute('src'); p.el.load();
        players.delete(id);
      }
    }
    for (const c of S.clips) if ((c.type === 'video' || c.type === 'audio') && !players.has(c.id)) createPlayer(c);
    for (const p of players.values()) { const c = VE.clip(p.clipId); if (p.source && c && c.audioFx !== p.fxType) setFx(p, c.audioFx); }
  };

  /* volume of a clip at time t (keyframes, fades, transition crossfade, mutes) */
  VE.clipGain = (c, t, win) => {
    const tr = VE.track(c.trackId);
    if (!tr || tr.muted || c.muted || (c.type === 'video' && c.audioDetached)) return 0;
    let v = VE.getProp(c, 'volume', t);
    const lt = t - c.start;
    if (c.fadeIn > 0 && lt < c.fadeIn) v *= VE.clamp(lt / c.fadeIn, 0, 1);
    const rem = c.start + c.duration - t;
    if (c.fadeOut > 0 && rem < c.fadeOut) v *= VE.clamp(rem / c.fadeOut, 0, 1);
    if (win) {
      if (win.inT && t < win.inT.t1) v *= VE.clamp((t - win.inT.t0) / (win.inT.t1 - win.inT.t0), 0, 1);
      if (win.outT && t > win.outT.t0) v *= VE.clamp(1 - (t - win.outT.t0) / (win.outT.t1 - win.outT.t0), 0, 1);
    }
    return Math.max(0, v);
  };

  /* bring every media element in line with the playhead */
  VE.syncPlayers = (t = ui.playhead, playing = ui.playing, exporting = false) => {
    const trs = VE.render.transitions();
    const fps = S.project.fps;
    for (const p of players.values()) {
      const c = VE.clip(p.clipId);
      if (!c) continue;
      const w = VE.clipWindow(c, trs);
      const active = t >= w.from && t < w.to;
      if (!active) {
        if (!p.el.paused) p.el.pause();
        if (p.gain) p.gain.gain.value = 0;
        continue;
      }
      const want = VE.sourceTime(c, t);
      const rate = VE.clamp(c.speed, 0.0625, 16);
      if (p.el.playbackRate !== rate) p.el.playbackRate = rate;
      if ('preservesPitch' in p.el) p.el.preservesPitch = c.preservePitch;
      if (playing && !exporting) {
        if (p.el.paused) { p.el.currentTime = want; p.el.play().catch(() => {}); }
        else if (Math.abs(p.el.currentTime - want) > 0.3 * Math.max(1, rate)) p.el.currentTime = want;
      } else if (!exporting) {
        if (!p.el.paused) p.el.pause();
        if (Math.abs(p.el.currentTime - want) > 0.5 / fps && !p.el.seeking) p.el.currentTime = want;
      }
      const g = VE.clipGain(c, t, w);
      if (p.gain) p.gain.gain.setTargetAtTime(g, A.ctx.currentTime, 0.012);
      else p.el.volume = VE.clamp(g, 0, 1);
    }
  };
  VE.pauseAllPlayers = () => { for (const p of players.values()) if (!p.el.paused) p.el.pause(); };

  /* frame accurate: seek every visible video to exactly time t and wait */
  VE.prepareFrame = async (t) => {
    const trs = VE.render.transitions();
    const jobs = [];
    for (const p of players.values()) {
      const c = VE.clip(p.clipId);
      if (!c || c.type !== 'video') continue;
      const w = VE.clipWindow(c, trs);
      if (t < w.from || t >= w.to) continue;
      const want = VE.sourceTime(c, t);
      if (Math.abs(p.el.currentTime - want) > 0.001 || p.el.readyState < 2) jobs.push(VE.seekEl(p.el, want));
    }
    await Promise.all(jobs);
  };

  /* ---------- transport ---------- */
  let t0 = 0, perf0 = 0;
  VE.endTime = () => Math.max(VE.duration(), 0);
  VE.play = () => {
    if (ui.playing) return;
    const ctx = VE.ensureAudio();
    if (ctx.state === 'suspended') ctx.resume();
    if (ui.playhead >= VE.endTime() - 0.01) ui.playhead = 0;
    ui.playing = true;
    t0 = ui.playhead;
    perf0 = performance.now();
    VE.syncPlayers();
    VE.emit('playstate');
  };
  VE.pause = () => {
    if (!ui.playing) return;
    ui.playing = false;
    VE.pauseAllPlayers();
    VE.syncPlayers();
    VE.emit('playstate');
    VE.requestRender();
  };
  VE.togglePlay = () => (ui.playing ? VE.pause() : VE.play());
  VE.setTime = (t) => {
    ui.playhead = VE.clamp(t, 0, Math.max(VE.endTime(), 0));
    if (ui.playing) { t0 = ui.playhead; perf0 = performance.now(); }
    VE.syncPlayers();
    VE.emit('time');
    VE.requestRender();
  };
  VE.tick = () => {
    if (!ui.playing) return false;
    let t = t0 + (performance.now() - perf0) / 1000;
    const end = VE.endTime();
    if (t >= end) {
      if (ui.loop && end > 0) { t = 0; t0 = 0; perf0 = performance.now(); VE.pauseAllPlayers(); }
      else { ui.playhead = end; VE.pause(); VE.emit('time'); return true; }
    }
    ui.playhead = t;
    VE.syncPlayers();
    VE.emit('time');
    return true;
  };

  /* ---------- offline mixdown (export, captions, audio export) ---------- */
  VE.renderAudio = async (from, to, sampleRate = 48000, channels = 2, onProgress) => {
    const len = Math.max(1, Math.ceil((to - from) * sampleRate));
    const oac = new OfflineAudioContext(channels, len, sampleRate);
    const trs = VE.render.transitions();
    const clips = S.clips.filter((c) => c.type === 'video' || c.type === 'audio');
    let i = 0;
    for (const c of clips) {
      onProgress && onProgress(i++ / clips.length);
      const tr = VE.track(c.trackId);
      if (!tr || tr.muted || c.muted || (c.type === 'video' && c.audioDetached)) continue;
      const w = VE.clipWindow(c, trs);
      const a = Math.max(w.from, from), b = Math.min(w.to, to);
      if (b <= a) continue;
      const buf = await VE.decodeMedia(VE.mediaOf(c));
      if (!buf) continue;
      const src = oac.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = c.speed;
      const g = oac.createGain();
      const step = 1 / 40;
      g.gain.setValueAtTime(VE.clipGain(c, a, w), a - from);
      for (let t = a + step; t < b; t += step) g.gain.linearRampToValueAtTime(VE.clipGain(c, t, w), t - from);
      g.gain.linearRampToValueAtTime(VE.clipGain(c, b - 0.001, w), b - from);
      const fx = VE.buildFx(oac, c.audioFx);
      src.connect(fx.input); fx.output.connect(g).connect(oac.destination);
      const offset = VE.clamp(c.in + (a - c.start) * c.speed, 0, buf.duration);
      src.start(a - from, offset, (b - a) * c.speed);
    }
    return oac.startRendering();
  };
})();
