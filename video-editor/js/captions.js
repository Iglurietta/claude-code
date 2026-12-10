'use strict';
/* Subtitles: automatic captions (Whisper in the browser), SRT/VTT import and export */
(() => {
  const S = VE.state, h = VE.h;
  const C = (VE.captions = {});

  const subtitleStyle = () => ({ size: Math.round(Math.min(S.project.width, S.project.height) * 0.05), bold: true, bg: '#000000', bgOpacity: 0.55, shadow: false, radius: 0.3 });

  C.addSubtitles = (items, trackName = 'Untertitel') => {
    if (!items.length) { VE.toast('Keine Untertitel gefunden.', 'warn'); return; }
    const tr = VE.addTrack('visual', { name: trackName });
    const st = subtitleStyle();
    for (const it of items) {
      const dur = Math.max(0.3, it.end - it.start);
      const c = VE.makeClip('text', { start: VE.round(it.start, 3), duration: VE.round(dur, 3), trackId: tr.id, name: 'Untertitel' });
      Object.assign(c.text, st, { content: it.text.trim() });
      c.y = Math.round(S.project.height * 0.38);
      c.animIn = { type: 'fade', duration: 0.12 };
      c.animOut = { type: 'fade', duration: 0.12 };
      // avoid overlaps between consecutive cues
      const prev = S.clips.filter((x) => x.trackId === tr.id).pop();
      if (prev && prev.start + prev.duration > c.start) prev.duration = Math.max(0.2, VE.round(c.start - prev.start, 3));
      S.clips.push(c);
    }
    VE.commit();
    VE.toast(`${items.length} Untertitel hinzugefügt.`, 'ok');
  };

  C.importFile = async (file) => {
    const items = VE.parseSRT(await file.text());
    C.addSubtitles(items);
  };

  C.exportSRT = () => {
    const items = S.clips.filter((c) => c.type === 'text').sort((a, b) => a.start - b.start)
      .map((c) => ({ start: c.start, end: c.start + c.duration, text: c.text.content }));
    if (!items.length) { VE.toast('Es gibt keine Textclips zum Exportieren.', 'warn'); return; }
    VE.download(new Blob([VE.toSRT(items)], { type: 'text/plain' }), `${S.project.name || 'untertitel'}.srt${VE.inArtifact() ? '.txt' : ''}`);
  };

  /* ---------- automatic captions ---------- */
  let asr = null;
  C.auto = () => {
    if (!S.clips.some((c) => c.type === 'video' || c.type === 'audio')) { VE.toast('Füge zuerst ein Video oder Audio mit Sprache hinzu.', 'warn'); return; }
    const lang = h('select', ...[['german', 'Deutsch'], ['english', 'Englisch'], ['french', 'Französisch'], ['italian', 'Italienisch'], ['spanish', 'Spanisch'], ['auto', 'Automatisch erkennen']].map(([v, l]) => h('option', { value: v }, l)));
    const model = h('select', h('option', { value: 'Xenova/whisper-tiny' }, 'Schnell (tiny, ~40 MB)'), h('option', { value: 'Xenova/whisper-base' }, 'Genauer (base, ~80 MB)'), h('option', { value: 'Xenova/whisper-small' }, 'Am genauesten (small, ~250 MB)'));
    model.value = 'Xenova/whisper-base';
    const status = h('p.progress-label', '');
    const bar = h('div.progress-bar', h('div.progress-fill'));
    let running = false;
    VE.modal({
      title: 'Automatische Untertitel',
      body: h('div.export-form',
        h('p', 'Der Ton der Zeitleiste wird lokal in deinem Browser transkribiert. Es werden keine Daten hochgeladen; nur das Sprachmodell wird beim ersten Mal heruntergeladen.'),
        h('div.grid2', h('label', 'Sprache', lang), h('label', 'Modell', model)), bar, status),
      buttons: [{ label: 'Schließen' }, {
        label: 'Erkennen starten', primary: true,
        onClick: async () => {
          if (running) return;
          running = true;
          const prog = (p, t) => { bar.firstChild.style.width = Math.round(p * 100) + '%'; status.textContent = t; };
          try {
            const items = await C.transcribe(lang.value, model.value, prog);
            prog(1, 'Fertig.');
            C.addSubtitles(items);
          } catch (e) {
            console.error(e);
            prog(0, 'Fehler: ' + (e.message || e) + ' – Prüfe die Internetverbindung (das Modell wird von huggingface.co geladen) oder importiere eine SRT-Datei.');
          }
          running = false;
        },
      }],
    });
  };

  C.transcribe = async (language, modelId, prog) => {
    prog(0.02, 'Ton wird gemischt …');
    const dur = VE.duration();
    const buf = await VE.renderAudio(0, dur, 16000, 1);
    const audio = buf.getChannelData(0);
    prog(0.08, 'Spracherkennung wird geladen …');
    const T = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.1');
    if (!asr || asr.modelId !== modelId) {
      const files = {};
      const pipe = await T.pipeline('automatic-speech-recognition', modelId, {
        progress_callback: (p) => {
          if (p.status === 'progress' && p.total) {
            files[p.file] = [p.loaded, p.total];
            const [l, t] = Object.values(files).reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]);
            prog(0.08 + 0.42 * (l / t), `Modell wird geladen … ${(l / 1e6).toFixed(0)} / ${(t / 1e6).toFixed(0)} MB`);
          }
        },
      });
      asr = { pipe, modelId };
    }
    prog(0.55, 'Sprache wird erkannt … (das kann etwas dauern)');
    const opts = { return_timestamps: true, chunk_length_s: 30, stride_length_s: 5, task: 'transcribe' };
    if (language !== 'auto') opts.language = language;
    const out = await asr.pipe(audio, opts);
    const chunks = out.chunks || [{ timestamp: [0, dur], text: out.text }];
    const items = [];
    for (const ch of chunks) {
      const [s, e] = ch.timestamp;
      const text = (ch.text || '').trim();
      if (!text) continue;
      const end = e == null ? Math.min(dur, s + 3) : e;
      // split long segments into readable pieces (~42 chars)
      const words = text.split(/\s+/);
      const parts = [];
      let cur = '';
      for (const w of words) { if ((cur + ' ' + w).trim().length > 42 && cur) { parts.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
      if (cur) parts.push(cur);
      const total = parts.reduce((n, p) => n + p.length, 0);
      let t = s;
      for (const p of parts) { const d = ((end - s) * p.length) / total; items.push({ start: t, end: t + d, text: p }); t += d; }
    }
    return items;
  };
})();
