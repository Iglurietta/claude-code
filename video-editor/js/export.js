'use strict';
/* Export: frame-accurate WebCodecs encoder (WebM muxer built in, MP4 via mp4-muxer), real-time fallback, audio/PNG/SRT */
(() => {
  const S = VE.state, ui = VE.ui, h = VE.h;
  const X = (VE.exporter = {});

  /* ---------- minimal WebM (Matroska) muxer ---------- */
  const cat = (arrs) => {
    let n = 0;
    for (const a of arrs) n += a.length;
    const o = new Uint8Array(n);
    let p = 0;
    for (const a of arrs) { o.set(a, p); p += a.length; }
    return o;
  };
  const idB = (id) => { const b = []; while (id > 0) { b.unshift(id & 255); id = Math.floor(id / 256); } return new Uint8Array(b); };
  const sizeB = (n) => { const b = new Uint8Array(8); b[0] = 1; for (let i = 7; i >= 1; i--) { b[i] = n & 255; n = Math.floor(n / 256); } return b; };
  const uintB = (n, len) => {
    const b = [];
    do { b.unshift(n & 255); n = Math.floor(n / 256); } while (n > 0);
    while (len && b.length < len) b.unshift(0);
    return new Uint8Array(b);
  };
  const floatB = (f) => { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, f); return b; };
  const strB = (s) => new TextEncoder().encode(s);
  const E = (id, ...kids) => { const body = cat(kids.flat()); return cat([idB(id), sizeB(body.length), body]); };
  const U = (id, n, len) => E(id, uintB(n, len));

  X.muxWebM = ({ width, height, videoCodec, video, audio, audioCfg, durationMs }) => {
    const info = E(0x1549a966, U(0x2ad7b1, 1000000), E(0x4489, floatB(durationMs)), E(0x4d80, strB('CutStudio')), E(0x5741, strB('CutStudio')));
    const tracksArr = video.length ? [E(0xae, U(0xd7, 1), U(0x73c5, 1), U(0x83, 1), U(0x9c, 0), E(0x86, strB(videoCodec)), E(0xe0, U(0xb0, width), U(0xba, height)))] : [];
    if (audio && audio.length) {
      let priv = audioCfg.description;
      const preskip = 312;
      if (!priv) {
        priv = new Uint8Array(19);
        priv.set(strB('OpusHead'), 0);
        const dv = new DataView(priv.buffer);
        dv.setUint8(8, 1); dv.setUint8(9, audioCfg.channels); dv.setUint16(10, preskip, true); dv.setUint32(12, audioCfg.sampleRate, true);
      }
      tracksArr.push(E(0xae, U(0xd7, 2), U(0x73c5, 2), U(0x83, 2), E(0x86, strB('A_OPUS')), E(0x63a2, new Uint8Array(priv)),
        U(0x56aa, Math.round((preskip * 1e9) / 48000)), U(0x56bb, 80000000), E(0xe1, E(0xb5, floatB(audioCfg.sampleRate)), U(0x9f, audioCfg.channels))));
    }
    const tracks = E(0x1654ae6b, ...tracksArr);
    // interleave
    const blocks = video.map((v) => ({ tr: 1, ...v })).concat((audio || []).map((a) => ({ tr: 2, key: true, ...a })));
    blocks.sort((a, b) => a.ts - b.ts || a.tr - b.tr);
    const clusters = [];
    let cur = null;
    for (const b of blocks) {
      const ms = Math.round(b.ts / 1000);
      if (!cur || (b.tr === 1 && b.key && cur.blocks.length) || ms - cur.ts > 20000) { cur = { ts: ms, blocks: [], key: (b.tr === 1 && b.key) || !video.length }; clusters.push(cur); }
      const hdr = new Uint8Array(4);
      hdr[0] = 0x80 | b.tr;
      new DataView(hdr.buffer).setInt16(1, ms - cur.ts);
      hdr[3] = b.key ? 0x80 : 0;
      cur.blocks.push(E(0xa3, hdr, b.data));
    }
    const clusterBytes = clusters.map((c) => E(0x1f43b675, U(0xe7, c.ts), ...c.blocks));
    const seekEntry = (id, pos) => E(0x4dbb, E(0x53ab, idB(id)), U(0x53ac, pos, 8));
    const shLen = E(0x114d9b74, seekEntry(0x1549a966, 0), seekEntry(0x1654ae6b, 0), seekEntry(0x1c53bb6b, 0)).length;
    let pos = shLen + info.length + tracks.length;
    const cuePoints = [];
    clusterBytes.forEach((cb, i) => {
      if (clusters[i].key) cuePoints.push(E(0xbb, U(0xb3, clusters[i].ts), E(0xb7, U(0xf7, video.length ? 1 : 2), U(0xf1, pos))));
      pos += cb.length;
    });
    const cues = E(0x1c53bb6b, ...cuePoints);
    const seekHead = E(0x114d9b74, seekEntry(0x1549a966, shLen), seekEntry(0x1654ae6b, shLen + info.length), seekEntry(0x1c53bb6b, pos));
    const segBody = [seekHead, info, tracks, ...clusterBytes, cues];
    const ebml = E(0x1a45dfa3, U(0x4286, 1), U(0x42f7, 1), U(0x42f2, 4), U(0x42f3, 8), E(0x4282, strB('webm')), U(0x4287, 4), U(0x4285, 2));
    const segLen = segBody.reduce((n, a) => n + a.length, 0);
    return new Blob([ebml, idB(0x18538067), sizeB(segLen), ...segBody], { type: 'video/webm' });
  };

  /* ---------- helpers ---------- */
  const even = (n) => Math.max(2, Math.round(n / 2) * 2);
  const dims = (short) => {
    const P = S.project;
    const k = short / Math.min(P.width, P.height);
    return [even(P.width * k), even(P.height * k)];
  };
  const firstSupported = async (list, base) => {
    if (!window.VideoEncoder) return null;
    for (const codec of list) {
      try { const r = await VideoEncoder.isConfigSupported({ ...base, codec }); if (r.supported) return codec; } catch { /* next */ }
    }
    return null;
  };
  const audioSupported = async (codec) => {
    if (!window.AudioEncoder) return false;
    try { return (await AudioEncoder.isConfigSupported({ codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 160000 })).supported; } catch { return false; }
  };
  const hasAudio = () => S.clips.some((c) => (c.type === 'audio' || (c.type === 'video' && !c.audioDetached)) && !c.muted);

  /* ---------- WebCodecs export ---------- */
  const encodeAudio = async (from, to, codec, onChunk, progress, isCancelled) => {
    const buf = await VE.renderAudio(from, to, 48000, 2, (p) => progress(p * 0.5));
    let err = null, cfgOut = {};
    const enc = new AudioEncoder({ output: (chunk, meta) => { if (meta && meta.decoderConfig) cfgOut = meta.decoderConfig; onChunk(chunk, meta); }, error: (e) => (err = e) });
    enc.configure({ codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 160000 });
    const L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
    const N = 4800;
    for (let i = 0; i < buf.length; i += N) {
      if (isCancelled()) break;
      const n = Math.min(N, buf.length - i);
      const data = new Float32Array(n * 2);
      data.set(L.subarray(i, i + n), 0);
      data.set(R.subarray(i, i + n), n);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / 48000) * 1e6), data });
      enc.encode(ad);
      ad.close();
      if (enc.encodeQueueSize > 20) await new Promise((r) => setTimeout(r, 1));
      progress(0.5 + (0.5 * i) / buf.length);
    }
    await enc.flush();
    enc.close();
    if (err) throw err;
    return { description: cfgOut.description ? new Uint8Array(cfgOut.description.buffer || cfgOut.description) : null };
  };

  X.exportPrecise = async (o, ui2) => {
    const [W, H] = dims(o.res);
    const fps = o.fps, from = o.from, to = o.to;
    const frames = Math.max(1, Math.round((to - from) * fps));
    const bitrate = Math.round(W * H * fps * o.bpp);
    const mp4 = o.format === 'mp4';
    let Mp4 = null;
    if (mp4) {
      try { Mp4 = await import('https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.1/+esm'); } catch (e) {
        VE.toast('MP4-Modul konnte nicht geladen werden (offline?). Es wird WebM exportiert.', 'warn', 6000);
      }
    }
    const base = { width: W, height: H, bitrate, framerate: fps };
    let vcodec, muxCodec;
    if (Mp4) {
      vcodec = await firstSupported(['avc1.640034', 'avc1.640033', 'avc1.4d0034', 'avc1.42003e', 'avc1.42002a'], base);
      muxCodec = 'avc';
      if (!vcodec) { vcodec = await firstSupported(['vp09.00.51.08', 'vp09.00.41.08', 'vp09.00.10.08'], base); muxCodec = 'vp9'; }
    } else {
      vcodec = await firstSupported(['vp09.00.51.08', 'vp09.00.41.08', 'vp09.00.10.08'], base);
      muxCodec = 'V_VP9';
      if (!vcodec) { vcodec = await firstSupported(['vp8'], base); muxCodec = 'V_VP8'; }
    }
    if (!vcodec) throw new Error('Kein passender Video-Encoder verfügbar.');
    const withAudio = o.audio && hasAudio();
    let acodec = null;
    if (withAudio) {
      if (Mp4 && (await audioSupported('mp4a.40.2'))) acodec = 'mp4a.40.2';
      else if (await audioSupported('opus')) acodec = 'opus';
    }

    let muxer = null;
    if (Mp4) {
      muxer = new Mp4.Muxer({
        target: new Mp4.ArrayBufferTarget(),
        video: { codec: muxCodec, width: W, height: H, frameRate: fps },
        audio: acodec ? { codec: acodec === 'opus' ? 'opus' : 'aac', numberOfChannels: 2, sampleRate: 48000 } : undefined,
        fastStart: 'in-memory', firstTimestampBehavior: 'offset',
      });
    }
    const vChunks = [], aChunks = [];
    let err = null;
    const venc = new VideoEncoder({
      output: (chunk, meta) => {
        if (muxer) muxer.addVideoChunk(chunk, meta);
        else { const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); vChunks.push({ ts: chunk.timestamp, key: chunk.type === 'key', data: d }); }
      },
      error: (e) => (err = e),
    });
    venc.configure({ ...base, codec: vcodec, latencyMode: 'quality', ...(muxCodec === 'avc' ? { avc: { format: 'avc' } } : {}) });

    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    VE.pause();
    VE.pauseAllPlayers();
    const t0 = performance.now();
    for (let i = 0; i < frames; i++) {
      if (ui2.cancelled) break;
      if (err) throw err;
      const t = from + i / fps;
      await VE.prepareFrame(t);
      VE.render.drawFrame(ctx, t, W, H);
      const vf = new VideoFrame(cv, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
      venc.encode(vf, { keyFrame: i % (fps * 2) === 0 });
      vf.close();
      while (venc.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 2));
      if (i % 3 === 0) {
        const el = (performance.now() - t0) / 1000, p = (i + 1) / frames;
        ui2.progress(p * (withAudio ? 0.85 : 1), `Bild ${i + 1} / ${frames} · noch ca. ${Math.max(0, Math.round((el / p) * (1 - p)))} s`);
        if (i % 30 === 0) ui2.preview(cv);
      }
    }
    await venc.flush();
    venc.close();
    if (err) throw err;
    if (ui2.cancelled) return null;

    let aCfg = {};
    if (acodec) {
      ui2.progress(0.85, 'Audio wird gemischt und kodiert …');
      aCfg = await encodeAudio(from, to, acodec, (chunk, meta) => {
        if (muxer) muxer.addAudioChunk(chunk, meta);
        else { const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); aChunks.push({ ts: chunk.timestamp, data: d }); }
      }, (p) => ui2.progress(0.85 + p * 0.14, 'Audio wird kodiert …'), () => ui2.cancelled);
    }
    if (ui2.cancelled) return null;
    ui2.progress(0.99, 'Datei wird geschrieben …');
    if (muxer) {
      muxer.finalize();
      return new Blob([muxer.target.buffer], { type: 'video/mp4' });
    }
    return X.muxWebM({ width: W, height: H, videoCodec: muxCodec, video: vChunks, audio: aChunks, audioCfg: { ...aCfg, channels: 2, sampleRate: 48000 }, durationMs: (to - from) * 1000 });
  };

  /* ---------- real-time fallback (MediaRecorder) ---------- */
  X.exportRealtime = (o, ui2) => new Promise((resolve, reject) => {
    const [W, H] = dims(o.res);
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    const ac = VE.ensureAudio();
    ac.resume();
    const stream = cv.captureStream(o.fps);
    if (o.audio) VE.audio.dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    const types = o.format === 'mp4' ? ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4'] : [];
    types.push('video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm');
    const mime = types.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
    if (!mime) { reject(new Error('MediaRecorder wird nicht unterstützt.')); return; }
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: Math.round(W * H * o.fps * o.bpp), audioBitsPerSecond: 160000 });
    const parts = [];
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    rec.onstop = () => {
      VE.audio.monitor.gain.value = 1;
      resolve(ui2.cancelled ? null : new Blob(parts, { type: mime.split(';')[0] }));
    };
    VE.audio.monitor.gain.value = o.monitor ? 1 : 0;
    VE.pause();
    VE.setTime(o.from);
    // give the players a moment to seek
    setTimeout(() => {
      rec.start(500);
      VE.play();
      const loop = () => {
        if (ui2.cancelled || !ui.playing || ui.playhead >= o.to - 0.001) {
          VE.pause();
          rec.stop();
          return;
        }
        VE.render.drawFrame(ctx, ui.playhead, W, H);
        ui2.progress((ui.playhead - o.from) / (o.to - o.from), `Echtzeit-Aufnahme: ${VE.fmtShort(ui.playhead - o.from)} / ${VE.fmtShort(o.to - o.from)}`);
        requestAnimationFrame(loop);
      };
      loop();
    }, 600);
  });

  /* ---------- dialog ---------- */
  X.open = async () => {
    if (!S.clips.length) { VE.toast('Die Zeitleiste ist leer – füge zuerst Medien hinzu.', 'warn'); return; }
    const P = S.project;
    const precise = !!(window.VideoEncoder && window.VideoFrame);
    const sel = VE.selectedClips();
    const opt = (v, l) => h('option', { value: v }, l);
    const f = {
      name: h('input', { value: P.name || 'Export' }),
      format: h('select', opt('mp4', 'MP4 (H.264 / AAC)'), opt('webm', 'WebM (VP9 / Opus)')),
      res: h('select', ...[480, 720, 1080, 1440, 2160].map((r) => opt(r, r + 'p'))),
      fps: h('select', ...[24, 25, 30, 50, 60].map((r) => opt(r, r + ' fps'))),
      quality: h('select', opt(0.04, 'Niedrig (kleine Datei)'), opt(0.08, 'Empfohlen'), opt(0.14, 'Hoch'), opt(0.24, 'Sehr hoch')),
      range: h('select', opt('all', 'Gesamtes Projekt'), sel.length ? opt('sel', 'Ausgewählte Clips') : null),
      engine: h('select', precise ? opt('precise', 'Bildgenau (WebCodecs, schneller als Echtzeit möglich)') : null, opt('realtime', 'Echtzeit-Aufnahme (Kompatibilitätsmodus)')),
      audio: h('input', { type: 'checkbox', checked: true }),
    };
    f.res.value = String(Math.min(P.width, P.height) >= 1080 ? 1080 : 720);
    f.fps.value = String(P.fps);
    f.quality.value = '0.08';
    const sizeInfo = h('p.hint');
    const upd = () => {
      const [W, H] = dims(+f.res.value);
      const range = f.range.value === 'sel' ? sel : S.clips;
      const dur = Math.max(...range.map((c) => c.start + c.duration)) - (f.range.value === 'sel' ? Math.min(...sel.map((c) => c.start)) : 0);
      const mb = ((W * H * +f.fps.value * +f.quality.value + 160000) * dur) / 8 / 1e6;
      sizeInfo.textContent = `${W} × ${H} · Dauer ${VE.fmtShort(dur)} · geschätzte Größe ≈ ${mb.toFixed(1)} MB`;
    };
    Object.values(f).forEach((e) => e.addEventListener('change', upd));
    upd();
    const form = h('div.export-form',
      h('label', 'Dateiname', f.name),
      h('div.grid2', h('label', 'Format', f.format), h('label', 'Auflösung', f.res), h('label', 'Bildrate', f.fps), h('label', 'Qualität', f.quality), h('label', 'Bereich', f.range), h('label', 'Verfahren', f.engine)),
      h('label.insp-check', f.audio, ' Ton exportieren'),
      sizeInfo,
      !precise ? h('p.warn', 'Dein Browser unterstützt WebCodecs nicht – der Export läuft in Echtzeit. Für beste Ergebnisse Chrome oder Edge verwenden.') : null,
      h('div.export-extra',
        h('b', 'Weitere Exporte'),
        h('div.insp-btns',
          h('button', { onclick: () => X.exportAudio(f.name.value) }, VE.inArtifact() ? '♪ Nur Audio' : '♪ Nur Audio (WAV)'),
          h('button', { onclick: () => VE.viewer.snapshot() }, '🖼 Aktuelles Bild (PNG)'),
          h('button', { onclick: () => VE.captions.exportSRT() }, '💬 Untertitel (SRT)'),
          h('button', { onclick: () => VE.actions.saveProjectFile() }, '💾 Projektdatei'))));
    const m = VE.modal({
      title: 'Exportieren', body: form, wide: true,
      buttons: [{ label: 'Abbrechen' }, {
        label: 'Video exportieren', primary: true,
        onClick: (close) => {
          close();
          let from = 0, to = VE.duration();
          if (f.range.value === 'sel') { from = Math.min(...sel.map((c) => c.start)); to = Math.max(...sel.map((c) => c.start + c.duration)); }
          X.run({ name: f.name.value || 'Export', format: f.format.value, res: +f.res.value, fps: +f.fps.value, bpp: +f.quality.value, from, to, audio: f.audio.checked, engine: f.engine.value });
        },
      }],
    });
    void m;
  };

  X.run = async (o) => {
    const bar = h('div.progress-bar', h('div.progress-fill'));
    const label = h('p.progress-label', 'Vorbereitung …');
    const prevImg = h('canvas.export-preview');
    const ui2 = { cancelled: false };
    const m = VE.modal({
      title: 'Export läuft …', body: h('div', prevImg, bar, label, h('p.hint', 'Bitte diesen Tab im Vordergrund lassen.')),
      buttons: [{ label: 'Abbrechen', danger: true, onClick: (close) => { ui2.cancelled = true; close(); } }],
      onClose: () => { ui2.cancelled = true; },
    });
    ui2.progress = (p, txt) => { bar.firstChild.style.width = (p * 100).toFixed(1) + '%'; if (txt) label.textContent = txt; };
    ui2.preview = (cv) => {
      prevImg.width = 320; prevImg.height = Math.round((320 * cv.height) / cv.width);
      prevImg.getContext('2d').drawImage(cv, 0, 0, prevImg.width, prevImg.height);
    };
    document.body.classList.add('exporting');
    const keep = ui.playhead;
    const t0 = performance.now();
    try {
      let blob = null;
      if (o.engine === 'precise') {
        try { blob = await X.exportPrecise(o, ui2); } catch (e) {
          console.error(e);
          if (ui2.cancelled) throw e;
          VE.toast('Bildgenauer Export fehlgeschlagen (' + (e.message || e) + '). Wechsle auf Echtzeit-Aufnahme.', 'warn', 7000);
          blob = await X.exportRealtime(o, ui2);
        }
      } else blob = await X.exportRealtime(o, ui2);
      if (blob && !ui2.cancelled) {
        const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
        VE.download(blob, `${o.name}.${ext}`);
        m.close();
        const secs = ((performance.now() - t0) / 1000).toFixed(1);
        VE.modal({
          title: 'Export abgeschlossen',
          body: h('div', h('p', `„${o.name}.${ext}“ wurde gespeichert (${(blob.size / 1e6).toFixed(1)} MB, ${secs} s).`),
            h('video.export-result', { src: URL.createObjectURL(blob), controls: true })),
          buttons: [{ label: 'Schließen', primary: true }],
        });
      }
    } catch (e) {
      console.error(e);
      if (!ui2.cancelled) VE.toast('Export fehlgeschlagen: ' + (e.message || e), 'error', 8000);
      m.close();
    } finally {
      document.body.classList.remove('exporting');
      VE.setTime(keep);
    }
  };

  X.exportAudio = async (name = S.project.name) => {
    const d = VE.duration();
    if (!d) return;
    VE.toast('Audio wird gemischt …');
    // the claude.ai artifact frame does not accept .wav: write Opus in WebM there
    if (VE.inArtifact() && (await audioSupported('opus'))) {
      const chunks = [];
      const cfg = await encodeAudio(0, d, 'opus', (chunk) => { const b = new Uint8Array(chunk.byteLength); chunk.copyTo(b); chunks.push({ ts: chunk.timestamp, data: b }); }, () => {}, () => false);
      const blob = X.muxWebM({ width: 0, height: 0, videoCodec: '', video: [], audio: chunks, audioCfg: { ...cfg, channels: 2, sampleRate: 48000 }, durationMs: d * 1000 });
      VE.download(new Blob([blob], { type: 'audio/webm' }), `${name}-audio.webm`);
      return;
    }
    const buf = await VE.renderAudio(0, d, 48000, 2);
    VE.download(VE.encodeWAV(buf), `${name}.wav`);
  };
})();
