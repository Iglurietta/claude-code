'use strict';
/* State, clip model, editing operations, undo/redo and persistence */
(() => {
  const S = (VE.state = { project: null, tracks: [], clips: [], markers: [], library: [] });
  VE.media = new Map(); // id -> media object (kept even after removal from library so undo works)
  VE.ui = {
    selected: new Set(), playhead: 0, playing: false, zoom: 60, snap: true, magnet: true,
    previewQuality: 0.5, grid: false, loop: false, libTab: 'media', inspTab: {}, recording: false,
  };

  VE.VISUAL = new Set(['video', 'image', 'text', 'sticker', 'color']);
  VE.kindOf = (type) => (type === 'audio' ? 'audio' : 'visual');

  VE.RATIOS = {
    '16:9': [1920, 1080], '9:16': [1080, 1920], '1:1': [1080, 1080], '4:3': [1440, 1080],
    '3:4': [1080, 1440], '4:5': [1080, 1350], '21:9': [2520, 1080], '2:1': [2160, 1080],
  };

  VE.defaultProject = () => ({
    name: 'Mein Projekt', width: 1920, height: 1080, fps: 30, ratio: '16:9',
    bgType: 'color', bgColor: '#000000', bgBlur: 40,
  });

  VE.newTrack = (kind, opts = {}) => {
    const n = S.tracks.filter((t) => t.kind === kind).length + 1;
    return Object.assign({ id: VE.uid('t'), kind, name: (kind === 'audio' ? 'Audio ' : 'Spur ') + n, muted: false, hidden: false, locked: false, main: false }, opts);
  };

  VE.textDefaults = () => ({
    content: 'Text eingeben', font: 'Arial', size: 96, color: '#ffffff', bold: true, italic: false, underline: false,
    align: 'center', stroke: '#000000', strokeWidth: 0, bg: '#000000', bgOpacity: 0, shadow: true,
    shadowColor: '#000000', lineHeight: 1.2, letterSpacing: 0, upper: false, radius: 0.25,
    weight: 0, accent: '',
  });

  VE.clipDefaults = () => ({
    in: 0, speed: 1, preservePitch: true, volume: 1, fadeIn: 0, fadeOut: 0, muted: false, audioFx: 'none', audioDetached: false,
    x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, flipH: false, flipV: false, fit: 'contain', blend: 'source-over',
    crop: { l: 0, t: 0, r: 0, b: 0 },
    adjust: { brightness: 0, contrast: 0, saturation: 0, hue: 0, blur: 0, temperature: 0, tint: 0, vignette: 0, grain: 0, sharpen: 0 },
    filter: 'none', filterAmount: 1, effect: 'none', effectAmount: 0.5,
    chroma: { on: false, color: '#00ff00', sim: 0.35, smooth: 0.12, spill: true },
    mask: { type: 'none', size: 0.6, feather: 0.05, invert: false, x: 0, y: 0, rotation: 0 },
    transition: { type: 'none', duration: 0.6 },
    animIn: { type: 'none', duration: 0.5 }, animOut: { type: 'none', duration: 0.5 },
    keyframes: {},
  });

  VE.makeClip = (type, props = {}) => {
    const c = Object.assign({ id: VE.uid('c'), type, trackId: null, start: 0, duration: 5, name: '' }, VE.clipDefaults(), props);
    if ((type === 'text' || type === 'sticker') && !c.text) c.text = VE.textDefaults();
    if (type === 'color' && !c.color) c.color = '#1e88e5';
    return c;
  };

  /* ---------- lookups ---------- */
  VE.clip = (id) => S.clips.find((c) => c.id === id);
  VE.track = (id) => S.tracks.find((t) => t.id === id);
  VE.mainTrack = () => S.tracks.find((t) => t.main) || S.tracks.find((t) => t.kind === 'visual');
  VE.trackClips = (tid) => S.clips.filter((c) => c.trackId === tid).sort((a, b) => a.start - b.start);
  VE.clipEnd = (c) => c.start + c.duration;
  VE.duration = () => S.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0);
  VE.selectedClips = () => [...VE.ui.selected].map(VE.clip).filter(Boolean);
  VE.selectedClip = () => (VE.ui.selected.size === 1 ? VE.clip([...VE.ui.selected][0]) : null);
  VE.mediaOf = (c) => (c && c.mediaId ? VE.media.get(c.mediaId) : null);
  VE.maxSourceDur = (c) => {
    const m = VE.mediaOf(c);
    return (c.type === 'video' || c.type === 'audio') && m && isFinite(m.duration) ? m.duration : Infinity;
  };

  VE.select = (ids, add = false) => {
    if (!add) VE.ui.selected.clear();
    for (const id of [].concat(ids || [])) {
      if (add && VE.ui.selected.has(id)) VE.ui.selected.delete(id);
      else VE.ui.selected.add(id);
    }
    VE.emit('select');
  };

  /* ---------- placement helpers ---------- */
  const overlaps = (c, tid, start, dur, ignore) =>
    S.clips.some((o) => o.trackId === tid && o !== c && !(ignore && ignore.has(o.id)) && o.start < start + dur - 1e-4 && o.start + o.duration > start + 1e-4);
  VE.overlaps = overlaps;

  VE.addTrack = (kind, opts = {}, index) => {
    const t = VE.newTrack(kind, opts);
    if (index != null) S.tracks.splice(index, 0, t);
    else if (kind === 'visual') {
      // new visual tracks go on top of the topmost visual track
      const i = S.tracks.findIndex((x) => x.kind === 'visual');
      S.tracks.splice(i < 0 ? 0 : i, 0, t);
    } else S.tracks.push(t);
    return t;
  };

  /* find a track of the given kind where [start, start+dur) is free; prefer `prefer`. creates one if needed */
  VE.freeTrack = (kind, start, dur, prefer, clip, ignore) => {
    const cand = S.tracks.filter((t) => t.kind === kind && !t.locked);
    if (prefer) {
      const p = VE.track(prefer);
      if (p && p.kind === kind && !p.locked && !overlaps(clip, p.id, start, dur, ignore)) return p;
    }
    // search nearest tracks around preferred
    const pi = prefer ? cand.findIndex((t) => t.id === prefer) : -1;
    const order = pi < 0 ? (kind === 'visual' ? [...cand].reverse() : cand) : cand.map((t, i) => [Math.abs(i - pi) + (i > pi ? 0.1 : 0), t]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    for (const t of order) if (!t.main && !overlaps(clip, t.id, start, dur, ignore)) return t;
    return VE.addTrack(kind);
  };

  /* main-track magnet: close all gaps, ordered by position. Moved clips are ordered by their start, others by their centre */
  VE.pack = (movedIds = new Set()) => {
    const mt = VE.mainTrack();
    if (!mt || !VE.ui.magnet) return;
    const cs = S.clips.filter((c) => c.trackId === mt.id);
    cs.sort((a, b) => (movedIds.has(a.id) ? a.start : a.start + a.duration / 2) - (movedIds.has(b.id) ? b.start : b.start + b.duration / 2));
    let t = 0;
    for (const c of cs) { c.start = VE.round(t, 4); t += c.duration; }
  };

  /* after moving/adding clips: push clips that overlap others onto free tracks */
  VE.resolve = (moved) => {
    const ids = new Set(moved.map((c) => c.id));
    const mt = VE.mainTrack();
    for (const c of moved) {
      c.start = Math.max(0, c.start);
      if (mt && c.trackId === mt.id && VE.ui.magnet) continue;
      if (overlaps(c, c.trackId, c.start, c.duration)) {
        const t = VE.freeTrack(VE.kindOf(c.type), c.start, c.duration, c.trackId, c);
        c.trackId = t.id;
      }
    }
    VE.pack(ids);
    VE.cleanupTracks();
  };

  /* remove empty, non-main tracks that were auto-created, keep at least one of each kind */
  VE.cleanupTracks = () => {
    for (const kind of ['visual', 'audio']) {
      const ts = S.tracks.filter((t) => t.kind === kind);
      for (const t of ts) {
        const left = S.tracks.filter((x) => x.kind === kind).length;
        if (!t.main && left > 1 && !S.clips.some((c) => c.trackId === t.id)) S.tracks.splice(S.tracks.indexOf(t), 1);
      }
    }
  };

  /* add a clip to the timeline at a sensible place */
  VE.placeClip = (c, { at = VE.ui.playhead, trackId = null, main = false } = {}) => {
    c.start = Math.max(0, at);
    const kind = VE.kindOf(c.type);
    const mt = VE.mainTrack();
    const toMain = mt && kind === 'visual' && ((!trackId && main) || trackId === mt.id);
    if (toMain && VE.ui.magnet) {
      // magnetic main track: insert at the position and close gaps
      c.trackId = mt.id;
      S.clips.push(c);
      VE.pack(new Set([c.id]));
      return c;
    }
    if (toMain && !trackId && !overlaps(c, mt.id, c.start, c.duration)) trackId = mt.id;
    const t = VE.freeTrack(kind, c.start, c.duration, trackId, c);
    c.trackId = t.id;
    S.clips.push(c);
    return c;
  };

  /* ---------- editing operations ---------- */
  VE.splitClip = (c, t) => {
    if (t <= c.start + 0.03 || t >= c.start + c.duration - 0.03) return null;
    const off = t - c.start;
    const b = VE.clone(c);
    b.id = VE.uid('c');
    b.start = t;
    b.duration = c.duration - off;
    b.in = c.in + off * c.speed;
    b.transition = { type: 'none', duration: c.transition.duration };
    b.animIn = { type: 'none', duration: c.animIn.duration };
    c.animOut = { type: 'none', duration: c.animOut.duration };
    c.fadeOut = 0; b.fadeIn = 0;
    c.duration = off;
    // split keyframes, keeping interpolated values at the cut
    for (const p in c.keyframes) {
      const kfs = c.keyframes[p];
      if (!kfs.length) continue;
      const v = VE.getProp(c, p, t);
      c.keyframes[p] = kfs.filter((k) => k.t < off).concat([{ t: VE.round(off, 3), v, ease: 'linear' }]);
      b.keyframes[p] = [{ t: 0, v, ease: 'linear' }].concat(kfs.filter((k) => k.t > off).map((k) => ({ ...k, t: VE.round(k.t - off, 3) })));
    }
    S.clips.push(b);
    return b;
  };

  VE.deleteClips = (clips, ripple = false) => {
    for (const c of clips) {
      const i = S.clips.indexOf(c);
      if (i < 0) continue;
      S.clips.splice(i, 1);
      VE.ui.selected.delete(c.id);
      if (ripple) for (const o of S.clips) if (o.trackId === c.trackId && o.start >= c.start + c.duration - 1e-3) o.start = VE.round(o.start - c.duration, 4);
    }
    VE.pack();
    VE.cleanupTracks();
  };

  VE.duplicateClips = (clips) => {
    const out = [];
    for (const c of clips) {
      const d = VE.clone(c);
      d.id = VE.uid('c');
      d.start = c.start + c.duration;
      S.clips.push(d);
      out.push(d);
    }
    VE.resolve(out);
    return out;
  };

  VE.setSpeed = (c, sp) => {
    sp = VE.clamp(sp, 0.1, 16);
    const srcLen = c.duration * c.speed;
    const old = c.duration;
    c.speed = sp;
    c.duration = VE.round(srcLen / sp, 4);
    const f = c.duration / old;
    for (const p in c.keyframes) c.keyframes[p].forEach((k) => (k.t = VE.round(k.t * f, 3)));
  };

  /* ---------- keyframed properties ---------- */
  VE.KF_PROPS = { x: 'Position X', y: 'Position Y', scale: 'Skalierung', rotation: 'Drehung', opacity: 'Deckkraft', volume: 'Lautstärke' };
  VE.getProp = (c, p, t) => {
    const k = c.keyframes && c.keyframes[p];
    if (!k || !k.length) return c[p];
    const lt = t - c.start;
    if (lt <= k[0].t) return k[0].v;
    const last = k[k.length - 1];
    if (lt >= last.t) return last.v;
    for (let i = 0; i < k.length - 1; i++) {
      if (lt < k[i + 1].t) {
        const a = k[i], b = k[i + 1];
        const e = VE.ease[a.ease || 'linear'] || VE.ease.linear;
        return VE.lerp(a.v, b.v, e((lt - a.t) / (b.t - a.t)));
      }
    }
    return last.v;
  };
  VE.setProp = (c, p, v, t = VE.ui.playhead) => {
    const k = c.keyframes && c.keyframes[p];
    if (k && k.length) {
      const lt = VE.round(VE.clamp(t - c.start, 0, c.duration), 3);
      const f = k.find((x) => Math.abs(x.t - lt) < 0.02);
      if (f) f.v = v;
      else { k.push({ t: lt, v, ease: 'inOut' }); k.sort((a, b) => a.t - b.t); }
    } else c[p] = v;
  };
  VE.keyframeAt = (c, p, t = VE.ui.playhead) => {
    const k = c.keyframes && c.keyframes[p];
    const lt = t - c.start;
    return k ? k.find((x) => Math.abs(x.t - lt) < 0.02) : null;
  };
  VE.toggleKeyframe = (c, p, t = VE.ui.playhead) => {
    if (t < c.start || t > c.start + c.duration) { VE.toast('Abspielkopf muss im Clip liegen, um einen Keyframe zu setzen.', 'warn'); return; }
    c.keyframes[p] = c.keyframes[p] || [];
    const ex = VE.keyframeAt(c, p, t);
    if (ex) {
      c.keyframes[p].splice(c.keyframes[p].indexOf(ex), 1);
      if (!c.keyframes[p].length) { delete c.keyframes[p]; }
    } else {
      const v = VE.getProp(c, p, t);
      c.keyframes[p].push({ t: VE.round(t - c.start, 3), v, ease: 'inOut' });
      c.keyframes[p].sort((a, b) => a.t - b.t);
      if (c.keyframes[p].length === 1) c[p] = v;
    }
  };

  /* ---------- history ---------- */
  const H = { past: [], future: [], present: null };
  const snap = () => JSON.stringify({ project: S.project, tracks: S.tracks, clips: S.clips, markers: S.markers, library: S.library });
  VE.snapshot = snap;
  const restore = (s) => {
    const o = JSON.parse(s);
    Object.assign(S, o);
    for (const id of [...VE.ui.selected]) if (!VE.clip(id)) VE.ui.selected.delete(id);
    VE.emit('restore');
    VE.emit('change');
    VE.save();
  };
  VE.loadSnapshot = (s) => { restore(s); VE.resetHistory(); };
  VE.resetHistory = () => { H.past = []; H.future = []; H.present = snap(); VE.emit('history'); };
  VE.commit = () => {
    const s = snap();
    if (s === H.present) { VE.emit('change'); return; }
    H.past.push(H.present);
    if (H.past.length > 150) H.past.shift();
    H.present = s;
    H.future = [];
    VE.emit('change');
    VE.emit('history');
    VE.save();
  };
  VE.undo = () => { if (!H.past.length) return; H.future.push(H.present); H.present = H.past.pop(); restore(H.present); VE.emit('history'); };
  VE.redo = () => { if (!H.future.length) return; H.past.push(H.present); H.present = H.future.pop(); restore(H.present); VE.emit('history'); };
  VE.canUndo = () => H.past.length > 0;
  VE.canRedo = () => H.future.length > 0;

  /* ---------- persistence (IndexedDB: media blobs + project json) ---------- */
  let dbp;
  const db = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('cutstudio', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('media', { keyPath: 'id' }); r.result.createObjectStore('kv'); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const tx = async (store, mode, fn) => {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode);
      const r = fn(t.objectStore(store));
      t.oncomplete = () => res(r && r.result);
      t.onerror = () => rej(t.error);
    });
  };
  VE.db = {
    putMedia: (m) => tx('media', 'readwrite', (s) => s.put({ id: m.id, name: m.name, type: m.type, blob: m.blob, duration: m.duration, width: m.width, height: m.height, thumbs: m.thumbs, hasAudio: m.hasAudio, sfx: m.sfx || null, generated: !!m.generated })).catch((e) => console.warn('IDB', e)),
    allMedia: () => tx('media', 'readonly', (s) => s.getAll()).catch(() => []),
    clear: () => Promise.all([tx('media', 'readwrite', (s) => s.clear()), tx('kv', 'readwrite', (s) => s.clear())]).catch(() => {}),
    deleteMedia: (id) => tx('media', 'readwrite', (s) => s.delete(id)).catch(() => {}),
    set: (k, v) => tx('kv', 'readwrite', (s) => s.put(v, k)).catch(() => {}),
    get: (k) => tx('kv', 'readonly', (s) => s.get(k)).catch(() => null),
  };
  const doSave = VE.debounce(async () => {
    await VE.db.set('project', H.present || snap());
    VE.emit('saved');
  }, 700);
  VE.save = () => { VE.emit('saving'); doSave(); };

  VE.newProject = () => {
    S.project = VE.defaultProject();
    S.tracks = [VE.newTrack('visual', { name: 'Hauptspur', main: true }), VE.newTrack('audio', { name: 'Audio 1' })];
    S.clips = [];
    S.markers = [];
    S.library = [];
    VE.ui.selected.clear();
    VE.ui.playhead = 0;
  };
})();
