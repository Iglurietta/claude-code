'use strict';
/* Media import: probing, thumbnails, waveforms, decoding, generated sound effects */
(() => {
  const S = VE.state;

  const typeOf = (file) => {
    const t = file.type || '';
    if (t.startsWith('video/')) return 'video';
    if (t.startsWith('audio/')) return 'audio';
    if (t.startsWith('image/')) return 'image';
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (['mp4', 'webm', 'mov', 'mkv', 'm4v', 'ogv', 'avi'].includes(ext)) return 'video';
    if (['mp3', 'wav', 'ogg', 'oga', 'm4a', 'aac', 'flac', 'opus', 'weba'].includes(ext)) return 'audio';
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'avif'].includes(ext)) return 'image';
    return null;
  };

  const once = (el, ev, ms = 8000) => new Promise((res, rej) => {
    const ok = () => { clean(); res(); };
    const bad = () => { clean(); rej(new Error('Medium konnte nicht gelesen werden')); };
    const to = setTimeout(() => { clean(); ev === 'seeked' ? res() : rej(new Error('Zeitüberschreitung beim Laden')); }, ms);
    const clean = () => { clearTimeout(to); el.removeEventListener(ev, ok); el.removeEventListener('error', bad); };
    el.addEventListener(ev, ok);
    el.addEventListener('error', bad);
  });

  /* MediaRecorder webm files report Infinity duration until we seek to the end */
  const fixDuration = async (el) => {
    if (isFinite(el.duration) && el.duration > 0) return;
    const p = new Promise((r) => { const f = () => { if (isFinite(el.duration)) { el.removeEventListener('durationchange', f); r(); } }; el.addEventListener('durationchange', f); setTimeout(r, 4000); });
    el.currentTime = 1e7;
    await p;
    el.currentTime = 0;
  };

  VE.seekEl = async (el, t) => {
    if (el.readyState < 1) await once(el, 'loadedmetadata').catch(() => {});
    if (Math.abs(el.currentTime - t) < 0.001 && el.readyState >= 2) return;
    const p = once(el, 'seeked', 4000).catch(() => {});
    el.currentTime = t;
    await p;
  };

  const thumbOf = (src, w, h, tw = 160) => {
    const th = Math.round((tw * h) / w) || 90;
    const c = document.createElement('canvas');
    c.width = tw; c.height = th;
    c.getContext('2d').drawImage(src, 0, 0, tw, th);
    return c.toDataURL('image/jpeg', 0.65);
  };

  const probeVideo = async (m) => {
    const v = document.createElement('video');
    v.muted = true; v.preload = 'auto'; v.playsInline = true; v.src = m.url;
    await once(v, 'loadedmetadata');
    await fixDuration(v);
    m.duration = v.duration; m.width = v.videoWidth; m.height = v.videoHeight;
    m.hasAudio = v.mozHasAudio ?? (v.webkitAudioDecodedByteCount === undefined ? true : null);
    const n = VE.clamp(Math.ceil(m.duration / 2), 4, 24);
    m.thumbs = [];
    for (let i = 0; i < n; i++) {
      await VE.seekEl(v, Math.min(m.duration - 0.05, (m.duration * (i + 0.5)) / n));
      try { m.thumbs.push(thumbOf(v, m.width, m.height, 120)); } catch { /* ignore */ }
      VE.emit('media');
    }
    v.removeAttribute('src'); v.load();
  };

  const probeAudio = async (m) => {
    const a = document.createElement('audio');
    a.preload = 'metadata'; a.src = m.url;
    await once(a, 'loadedmetadata');
    await fixDuration(a);
    m.duration = a.duration; m.hasAudio = true;
    a.removeAttribute('src');
  };

  const loadImage = (m) => new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => { m.el = img; m.width = img.naturalWidth || 1000; m.height = img.naturalHeight || 1000; res(); };
    img.onerror = () => rej(new Error('Bild konnte nicht geladen werden'));
    img.src = m.url;
  });

  /* create a runtime media object from a blob */
  VE.createMedia = async (blob, name, id = VE.uid('m'), stored = null) => {
    const type = stored ? stored.type : typeOf({ name, type: blob.type });
    if (!type) throw new Error(`Nicht unterstütztes Format: ${name}`);
    const m = { id, name, type, blob, url: URL.createObjectURL(blob), duration: type === 'image' ? Infinity : 0, width: 0, height: 0, thumbs: [], peaks: null, ready: false };
    VE.media.set(id, m);
    if (stored) Object.assign(m, { duration: stored.duration ?? m.duration, width: stored.width, height: stored.height, thumbs: stored.thumbs || [], hasAudio: stored.hasAudio, sfx: stored.sfx || undefined, generated: stored.generated });
    if (type === 'image') {
      await loadImage(m);
      if (!m.thumbs.length) m.thumbs = [thumbOf(m.el, m.width, m.height)];
    } else if (!stored) {
      if (type === 'video') await probeVideo(m);
      else await probeAudio(m);
    }
    if (m.duration === null || m.duration === undefined) m.duration = Infinity;
    m.ready = true;
    return m;
  };

  VE.importFiles = async (files, { addToTimeline = false, at, trackId } = {}) => {
    const out = [];
    for (const f of Array.from(files)) {
      const type = typeOf(f);
      if (!type) { VE.toast(`„${f.name}“ wird nicht unterstützt.`, 'warn'); continue; }
      // relink missing media with the same name
      const missing = S.library.map((id) => VE.media.get(id)).find((m) => m && m.missing && m.name === f.name);
      const id = missing ? missing.id : VE.uid('m');
      const placeholder = { id, name: f.name, type, loading: true, thumbs: [], duration: 0 };
      if (!missing) { VE.media.set(id, placeholder); S.library.push(id); }
      VE.emit('media');
      try {
        const m = await VE.createMedia(f, f.name, id);
        VE.db.putMedia(m);
        out.push(m);
        if (missing) VE.toast(`„${f.name}“ wurde wieder verknüpft.`, 'ok');
        if (addToTimeline) {
          VE.addMediaToTimeline(m.id, at, trackId, false);
          if (at !== undefined) at += isFinite(m.duration) ? m.duration : 5;
        }
      } catch (e) {
        console.error(e);
        VE.toast(e.message || String(e), 'error');
        if (!missing) { S.library.splice(S.library.indexOf(id), 1); VE.media.delete(id); }
      }
      VE.emit('media');
    }
    VE.commit();
    return out;
  };

  VE.addMediaToTimeline = (id, at = VE.ui.playhead, trackId = null, commit = true) => {
    const m = VE.media.get(id);
    if (!m || !m.ready) { VE.toast('Medium wird noch geladen …', 'warn'); return null; }
    const dur = isFinite(m.duration) && m.duration > 0 ? m.duration : 5;
    const c = VE.makeClip(m.type, { mediaId: id, duration: VE.round(dur, 4), name: m.name });
    if (m.type === 'image' && m.width && m.height) {
      const P = S.project;
      // photos that roughly match the canvas fill it, like most editors do
      if (Math.abs(m.width / m.height - P.width / P.height) < 0.15) c.fit = 'cover';
    }
    VE.placeClip(c, { at, trackId, main: !trackId && c.type !== 'audio' });
    if (commit) { VE.select(c.id); VE.commit(); }
    return c;
  };

  VE.removeMedia = async (id) => {
    const used = S.clips.filter((c) => c.mediaId === id);
    if (used.length && !(await VE.confirm('Medium entfernen', `Das Medium wird in ${used.length} Clip(s) verwendet. Diese Clips werden ebenfalls entfernt.`, 'Entfernen'))) return;
    VE.deleteClips(used);
    S.library = S.library.filter((x) => x !== id);
    VE.commit();
  };

  /* ---------- decoding / waveforms ---------- */
  const decoded = new Map();
  let decodeCtx;
  VE.decodeMedia = (m) => {
    if (!m || !m.blob) return Promise.resolve(null);
    if (decoded.has(m.id)) return decoded.get(m.id);
    decodeCtx = decodeCtx || new OfflineAudioContext(2, 1, 48000);
    const p = m.blob.arrayBuffer().then((ab) => decodeCtx.decodeAudioData(ab)).catch(() => null);
    decoded.set(m.id, p);
    return p;
  };

  VE.getPeaks = (m) => {
    if (!m) return null;
    if (m.peaks || m.peaksLoading) return m.peaks;
    m.peaksLoading = true;
    VE.decodeMedia(m).then((buf) => {
      if (!buf) { m.peaks = new Float32Array(0); return; }
      const rate = 100; // peaks per second
      const n = Math.ceil(buf.duration * rate);
      const step = buf.sampleRate / rate;
      const pk = new Float32Array(n);
      const chs = [];
      for (let c = 0; c < buf.numberOfChannels; c++) chs.push(buf.getChannelData(c));
      for (let i = 0; i < n; i++) {
        let mx = 0;
        const a = Math.floor(i * step), b = Math.min(buf.length, Math.floor((i + 1) * step));
        for (const d of chs) for (let j = a; j < b; j += 4) { const v = Math.abs(d[j]); if (v > mx) mx = v; }
        pk[i] = mx;
      }
      m.peaks = pk;
      m.peakRate = rate;
      VE.emit('peaks');
    });
    return null;
  };

  /* ---------- beat detection (energy onset) ---------- */
  VE.detectBeats = async (c) => {
    const m = VE.mediaOf(c);
    const buf = await VE.decodeMedia(m);
    if (!buf) { VE.toast('Audio konnte nicht analysiert werden.', 'error'); return 0; }
    const d = buf.getChannelData(0), sr = buf.sampleRate, hop = 1024;
    const n = Math.floor(d.length / hop);
    const e = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < hop; j++) { const v = d[i * hop + j]; s += v * v; } e[i] = Math.sqrt(s / hop); }
    const flux = new Float32Array(n);
    for (let i = 1; i < n; i++) flux[i] = Math.max(0, e[i] - e[i - 1]);
    const win = Math.round((sr / hop) * 0.5);
    const beats = [];
    let last = -1;
    for (let i = 1; i < n - 1; i++) {
      let mean = 0, cnt = 0;
      for (let j = Math.max(0, i - win); j < Math.min(n, i + win); j++) { mean += flux[j]; cnt++; }
      mean /= cnt;
      const t = (i * hop) / sr;
      if (flux[i] > mean * 1.8 + 0.01 && flux[i] >= flux[i - 1] && flux[i] >= flux[i + 1] && t - last > 0.28) { beats.push(t); last = t; }
    }
    const srcEnd = c.in + c.duration * c.speed;
    let added = 0;
    for (const bt of beats) {
      if (bt < c.in || bt > srcEnd) continue;
      const tt = VE.round(c.start + (bt - c.in) / c.speed, 3);
      if (!S.markers.some((mk) => Math.abs(mk.time - tt) < 0.05)) { S.markers.push({ id: VE.uid('mk'), time: tt, color: '#f5c542', label: 'Beat' }); added++; }
      if (added > 400) break;
    }
    S.markers.sort((a, b) => a.time - b.time);
    VE.commit();
    return added;
  };

  /* ---------- generated sound effects ---------- */
  VE.SFX = [
    { id: 'beep', name: 'Piep', dur: 0.35 },
    { id: 'ding', name: 'Ding', dur: 1.4 },
    { id: 'pop', name: 'Pop', dur: 0.15 },
    { id: 'click', name: 'Klick', dur: 0.06 },
    { id: 'whoosh', name: 'Whoosh', dur: 0.9 },
    { id: 'boom', name: 'Bass-Boom', dur: 1.2 },
    { id: 'riser', name: 'Riser', dur: 3 },
    { id: 'glitch', name: 'Glitch', dur: 0.5 },
    { id: 'beat', name: 'Beat-Loop 120 BPM', dur: 8 },
    { id: 'ambient', name: 'Ambient-Fläche', dur: 12 },
  ];
  const noiseBuf = (ctx, dur) => {
    const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  };
  const env = (ctx, g, t0, a, peak, dec, end) => {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + dec);
    if (end) g.gain.setValueAtTime(0, end);
  };
  const tone = (ctx, out, type, f0, f1, t0, dur, peak = 0.6, a = 0.005) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    env(ctx, g, t0, a, peak, dur);
    o.connect(g).connect(out);
    o.start(t0); o.stop(t0 + a + dur + 0.05);
  };
  const noise = (ctx, out, t0, dur, peak, filter) => {
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = noiseBuf(ctx, dur + 0.1);
    let node = s;
    if (filter) { node.connect(filter); node = filter; }
    env(ctx, g, t0, 0.003, peak, dur);
    node.connect(g).connect(out);
    s.start(t0);
  };
  VE.makeSFX = async (id) => {
    const def = VE.SFX.find((s) => s.id === id);
    const sr = 44100;
    const ctx = new OfflineAudioContext(2, Math.ceil(sr * def.dur), sr);
    const out = ctx.createGain();
    out.gain.value = 0.9;
    out.connect(ctx.destination);
    switch (id) {
      case 'beep': tone(ctx, out, 'sine', 1000, 1000, 0, 0.3, 0.5); break;
      case 'ding': tone(ctx, out, 'sine', 1320, 1320, 0, 1.3, 0.5); tone(ctx, out, 'sine', 2640, 2640, 0, 0.8, 0.2); break;
      case 'pop': tone(ctx, out, 'sine', 380, 950, 0, 0.1, 0.8); break;
      case 'click': noise(ctx, out, 0, 0.03, 0.7); break;
      case 'whoosh': {
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass'; f.Q.value = 2;
        f.frequency.setValueAtTime(250, 0); f.frequency.exponentialRampToValueAtTime(4000, 0.45); f.frequency.exponentialRampToValueAtTime(600, 0.9);
        const s = ctx.createBufferSource(), g = ctx.createGain();
        s.buffer = noiseBuf(ctx, 1);
        g.gain.setValueAtTime(0.0001, 0); g.gain.exponentialRampToValueAtTime(0.9, 0.4); g.gain.exponentialRampToValueAtTime(0.0001, 0.88);
        s.connect(f).connect(g).connect(out); s.start(0); break;
      }
      case 'boom': tone(ctx, out, 'sine', 120, 35, 0, 1.1, 1, 0.01); noise(ctx, out, 0, 0.15, 0.3); break;
      case 'riser': {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(110, 0); o.frequency.exponentialRampToValueAtTime(1760, 3);
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(400, 0); f.frequency.exponentialRampToValueAtTime(8000, 3);
        g.gain.setValueAtTime(0.0001, 0); g.gain.exponentialRampToValueAtTime(0.35, 2.9); g.gain.setValueAtTime(0, 3);
        o.connect(f).connect(g).connect(out); o.start(0); o.stop(3); break;
      }
      case 'glitch': for (let i = 0; i < 8; i++) tone(ctx, out, 'square', 200 + Math.random() * 2000, 100 + Math.random() * 3000, i * 0.06, 0.05, 0.25); break;
      case 'beat':
        for (let b = 0; b < 16; b++) {
          const t = b * 0.5;
          tone(ctx, out, 'sine', 150, 40, t, 0.35, 1, 0.003);
          if (b % 2 === 1) { const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1200; noise(ctx, out, t, 0.18, 0.4, f); }
          const fh = ctx.createBiquadFilter(); fh.type = 'highpass'; fh.frequency.value = 7000;
          noise(ctx, out, t + 0.25, 0.04, 0.25, fh);
        }
        break;
      case 'ambient': {
        const chords = [[220, 277.2, 329.6], [196, 246.9, 293.7], [174.6, 220, 261.6], [196, 246.9, 329.6]];
        chords.forEach((ch, i) => ch.forEach((f) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'triangle'; o.frequency.value = f; o.detune.value = (Math.random() - 0.5) * 12;
          const t0 = i * 3;
          g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.12, t0 + 1.2); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 3.4);
          o.connect(g).connect(out); o.start(t0); o.stop(Math.min(def.dur, t0 + 3.5));
        }));
        break;
      }
    }
    const buf = await ctx.startRendering();
    return new File([VE.encodeWAV(buf)], `SFX – ${def.name}.wav`, { type: 'audio/wav' });
  };

  /* ---------- restore persisted media ---------- */
  VE.restoreMedia = async () => {
    const rows = await VE.db.allMedia();
    for (const r of rows || []) {
      try { await VE.createMedia(r.blob, r.name, r.id, r); } catch (e) { console.warn(e); }
    }
  };
  VE.markMissing = () => {
    for (const id of S.library) {
      if (!VE.media.has(id)) VE.media.set(id, { id, name: '(fehlt)', type: 'video', missing: true, thumbs: [], duration: 0 });
    }
  };

  /* grab the current frame of a clip as an image file */
  VE.frameToFile = (src, w, h, name) => new Promise((res) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(src, 0, 0, w, h);
    c.toBlob((b) => res(new File([b], name, { type: 'image/png' })), 'image/png');
  });
})();
