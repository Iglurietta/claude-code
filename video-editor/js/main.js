'use strict';
/* App wiring: actions, toolbar, shortcuts, project files, startup */
(() => {
  const S = VE.state, ui = VE.ui, h = VE.h;
  const A = (VE.actions = {});
  let clipboard = [];

  const editable = (c) => { const t = VE.track(c.trackId); return t && !t.locked; };

  A.split = () => {
    let targets = VE.selectedClips().filter(editable);
    const t = ui.playhead;
    if (!targets.length) {
      // nothing selected: split whatever lies under the playhead on unlocked tracks
      targets = S.clips.filter((c) => editable(c) && t > c.start && t < c.start + c.duration);
    }
    const made = [];
    for (const c of targets) { const b = VE.splitClip(c, t); if (b) made.push(b); }
    if (!made.length) { VE.toast('Der Abspielkopf liegt in keinem Clip.', 'warn'); return; }
    VE.select(made.map((b) => b.id));
    VE.commit();
  };
  A.del = (ripple) => {
    const sel = VE.selectedClips().filter(editable);
    if (!sel.length) return;
    VE.deleteClips(sel, ripple);
    VE.commit();
  };
  A.duplicate = () => {
    const sel = VE.selectedClips().filter(editable);
    if (!sel.length) return;
    const d = VE.duplicateClips(sel);
    VE.select(d.map((c) => c.id));
    VE.commit();
  };
  A.copy = () => {
    const sel = VE.selectedClips();
    if (!sel.length) return;
    const m = Math.min(...sel.map((c) => c.start));
    clipboard = sel.map((c) => ({ ...VE.clone(c), _off: c.start - m }));
    VE.toast(`${sel.length} Clip(s) kopiert.`);
  };
  A.cut = () => { A.copy(); A.del(false); };
  A.paste = () => {
    if (!clipboard.length) return;
    const out = clipboard.map((c) => {
      const d = VE.clone(c);
      d.id = VE.uid('c');
      d.start = ui.playhead + d._off;
      delete d._off;
      if (!VE.track(d.trackId)) d.trackId = VE.freeTrack(VE.kindOf(d.type), d.start, d.duration).id;
      S.clips.push(d);
      return d;
    });
    VE.resolve(out);
    VE.select(out.map((c) => c.id));
    VE.commit();
  };
  A.selectAll = () => VE.select(S.clips.map((c) => c.id));

  A.freeze = async () => {
    const c = VE.selectedClip();
    if (!c || c.type !== 'video') { VE.toast('Wähle einen Videoclip aus.', 'warn'); return; }
    const t = ui.playhead;
    if (t < c.start || t >= c.start + c.duration) { VE.toast('Der Abspielkopf muss im Clip liegen.', 'warn'); return; }
    const p = VE.players.get(c.id);
    if (!p) return;
    VE.pause();
    await VE.seekEl(p.el, VE.sourceTime(c, t));
    const f = await VE.frameToFile(p.el, p.el.videoWidth, p.el.videoHeight, `Standbild ${VE.fmtTime(t, S.project.fps).replace(/:/g, '-')}.png`);
    const m = await VE.createMedia(f, f.name);
    m.generated = true;
    S.library.push(m.id);
    VE.db.putMedia(m);
    const FREEZE = 3;
    const b = VE.splitClip(c, t);
    // shift everything after the cut on this track
    for (const o of S.clips) if (o.trackId === c.trackId && o !== c && o.start >= t - 1e-3) o.start = VE.round(o.start + FREEZE, 4);
    const fr = VE.makeClip('image', {
      mediaId: m.id, start: t, duration: FREEZE, trackId: c.trackId, name: 'Standbild',
      ...VE.clone({ x: c.x, y: c.y, scale: c.scale, rotation: c.rotation, opacity: c.opacity, flipH: c.flipH, flipV: c.flipV, fit: c.fit, crop: c.crop, adjust: c.adjust, filter: c.filter, filterAmount: c.filterAmount, blend: c.blend }),
    });
    S.clips.push(fr);
    void b;
    VE.pack();
    VE.select(fr.id);
    VE.commit();
    VE.toast('Standbild (3 s) eingefügt.', 'ok');
  };

  A.extractAudio = () => {
    const sel = VE.selectedClips().filter((c) => c.type === 'video' && !c.audioDetached);
    if (!sel.length) { VE.toast('Wähle einen Videoclip aus.', 'warn'); return; }
    const made = [];
    for (const c of sel) {
      const a = VE.makeClip('audio', {
        mediaId: c.mediaId, start: c.start, duration: c.duration, in: c.in, speed: c.speed, preservePitch: c.preservePitch,
        volume: c.volume, fadeIn: c.fadeIn, fadeOut: c.fadeOut, audioFx: c.audioFx, name: (c.name || 'Audio') + ' (Ton)',
        keyframes: c.keyframes.volume ? { volume: VE.clone(c.keyframes.volume) } : {},
      });
      a.trackId = VE.freeTrack('audio', a.start, a.duration, null, a).id;
      S.clips.push(a);
      c.audioDetached = true;
      made.push(a);
    }
    VE.select(made.map((x) => x.id));
    VE.commit();
    VE.toast('Audio extrahiert – der Ton liegt jetzt auf einer eigenen Spur.', 'ok');
  };

  A.beats = async () => {
    const c = VE.selectedClip();
    if (!c || (c.type !== 'audio' && c.type !== 'video')) { VE.toast('Wähle einen Audioclip aus.', 'warn'); return; }
    VE.toast('Beats werden analysiert …');
    const n = await VE.detectBeats(c);
    VE.toast(`${n} Beat-Marker gesetzt.`, 'ok');
  };

  A.marker = () => {
    const t = VE.round(ui.playhead, 3);
    const ex = S.markers.find((m) => Math.abs(m.time - t) < 0.02);
    if (ex) S.markers.splice(S.markers.indexOf(ex), 1);
    else S.markers.push({ id: VE.uid('mk'), time: t, color: '#4fc3f7', label: '' }), S.markers.sort((a, b) => a.time - b.time);
    VE.commit();
  };
  A.jumpMarker = (dir) => {
    const pts = [0, VE.duration(), ...S.markers.map((m) => m.time), ...S.clips.flatMap((c) => [c.start, c.start + c.duration])].sort((a, b) => a - b);
    const t = dir > 0 ? pts.find((p) => p > ui.playhead + 0.005) : [...pts].reverse().find((p) => p < ui.playhead - 0.005);
    if (t != null) VE.setTime(t);
  };

  A.setRatio = (ratio, short) => {
    const [w, hgt] = VE.RATIOS[ratio];
    const k = short / Math.min(w, hgt);
    const P = S.project;
    const ow = P.width, oh = P.height;
    P.ratio = ratio;
    P.width = Math.round((w * k) / 2) * 2;
    P.height = Math.round((hgt * k) / 2) * 2;
    // keep text / positions proportional
    const sx = P.width / ow, sy = P.height / oh, ss = Math.min(P.width, P.height) / Math.min(ow, oh);
    for (const c of S.clips) {
      c.x = VE.round(c.x * sx, 1); c.y = VE.round(c.y * sy, 1);
      if (c.keyframes.x) c.keyframes.x.forEach((q) => (q.v *= sx));
      if (c.keyframes.y) c.keyframes.y.forEach((q) => (q.v *= sy));
      if (c.text) c.text.size = Math.round(c.text.size * ss);
    }
    VE.$('#ratioSelect').value = ratio;
    VE.viewer.layout();
  };

  /* ---------- voiceover ---------- */
  let rec = null;
  A.voiceover = async () => {
    if (rec) { rec.stop(); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch (e) {
      VE.toast('Kein Mikrofonzugriff: ' + (e.message || e), 'error'); return;
    }
    const start = ui.playhead;
    const parts = [];
    rec = new MediaRecorder(stream);
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    rec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      rec = null;
      ui.recording = false;
      VE.pause();
      VE.emit('recording');
      const n = S.library.filter((id) => (VE.media.get(id) || {}).name?.startsWith('Voiceover')).length + 1;
      const type = parts[0] ? parts[0].type : 'audio/webm';
      const f = new File(parts, `Voiceover ${n}.${type.includes('ogg') ? 'ogg' : type.includes('mp4') ? 'm4a' : 'webm'}`, { type });
      const [m] = await VE.importFiles([f]);
      if (m) {
        const c = VE.makeClip('audio', { mediaId: m.id, duration: VE.round(m.duration, 3), name: m.name });
        VE.placeClip(c, { at: start });
        VE.select(c.id);
        VE.commit();
      }
    };
    rec.start(250);
    ui.recording = true;
    VE.emit('recording');
    VE.toast('Aufnahme läuft … erneut klicken zum Beenden. (Kopfhörer empfohlen)', 'info', 4000);
    VE.play();
  };

  /* ---------- project files ---------- */
  const toDataURL = (blob) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
  A.saveProjectFile = async () => {
    const data = JSON.parse(VE.snapshot());
    data.format = 'cutstudio-project';
    data.version = 1;
    data.mediaInfo = {};
    for (const id of S.library) {
      const m = VE.media.get(id) || {};
      const info = { name: m.name, type: m.type, duration: isFinite(m.duration) ? m.duration : null, width: m.width, height: m.height, sfx: m.sfx || null, generated: !!m.generated };
      // media created inside the editor cannot be re-imported from disk, so embed it
      if ((m.sfx || m.generated) && m.blob && m.blob.size < 25e6) info.data = await toDataURL(m.blob);
      data.mediaInfo[id] = info;
    }
    VE.download(new Blob([JSON.stringify(data)], { type: 'application/json' }), `${S.project.name || 'projekt'}.cutproj.json`);
    VE.toast('Projektdatei gespeichert. Importierte Medien sind nicht enthalten – beim Öffnen werden sie per Dateiname wieder verknüpft.', 'info', 6000);
  };
  A.openProjectFile = async (file) => {
    try {
      const data = JSON.parse(await file.text());
      if (data.format !== 'cutstudio-project') throw new Error('Keine CutStudio-Projektdatei');
      for (const [id, info] of Object.entries(data.mediaInfo || {})) {
        if (VE.media.has(id) && !VE.media.get(id).missing) continue;
        if (info.data) {
          try {
            const blob = await (await fetch(info.data)).blob();
            const m = await VE.createMedia(blob, info.name, id);
            m.sfx = info.sfx || undefined; m.generated = info.generated;
            VE.db.putMedia(m);
            continue;
          } catch (e) { console.warn(e); }
        }
        VE.media.set(id, { id, ...info, data: undefined, duration: info.duration ?? Infinity, missing: true, thumbs: [] });
      }
      VE.loadSnapshot(JSON.stringify({ project: data.project, tracks: data.tracks, clips: data.clips, markers: data.markers || [], library: data.library || [] }));
      const missing = (data.library || []).filter((id) => VE.media.get(id).missing).length;
      if (missing) VE.toast(`${missing} Medium/Medien fehlen. Importiere die Originaldateien, um sie zu verknüpfen.`, 'warn', 7000);
      VE.timeline.zoomFit();
    } catch (e) { VE.toast('Projekt konnte nicht geöffnet werden: ' + e.message, 'error'); }
  };
  A.newProject = async () => {
    if (S.clips.length && !(await VE.confirm('Neues Projekt', 'Das aktuelle Projekt wird verworfen (auch aus dem Browser-Speicher). Fortfahren?', 'Neues Projekt'))) return;
    VE.pause();
    await VE.db.clear();
    VE.newProject();
    VE.media.clear();
    VE.loadSnapshot(VE.snapshot());
    VE.$('#projectName').value = S.project.name;
    VE.viewer.layout();
  };

  /* ---------- keyboard ---------- */
  const keys = (e) => {
    if (VE.isTyping() || document.querySelector('.modal-wrap')) return;
    const k = e.key, ctrl = e.ctrlKey || e.metaKey;
    const fps = S.project.fps;
    const run = (fn) => { e.preventDefault(); fn(); };
    if (k === ' ') return run(VE.togglePlay);
    if (ctrl && k.toLowerCase() === 'z') return run(e.shiftKey ? VE.redo : VE.undo);
    if (ctrl && k.toLowerCase() === 'y') return run(VE.redo);
    if (ctrl && k.toLowerCase() === 'c') return run(A.copy);
    if (ctrl && k.toLowerCase() === 'x') return run(A.cut);
    if (ctrl && k.toLowerCase() === 'v') return run(A.paste);
    if (ctrl && k.toLowerCase() === 'd') return run(A.duplicate);
    if (ctrl && k.toLowerCase() === 'a') return run(A.selectAll);
    if (ctrl && k.toLowerCase() === 'b') return run(A.split);
    if (ctrl && k.toLowerCase() === 's') return run(A.saveProjectFile);
    if (ctrl && k.toLowerCase() === 'e') return run(VE.exporter.open);
    if (ctrl && (k === '+' || k === '=')) return run(() => VE.timeline.setZoom(ui.zoom * 1.25));
    if (ctrl && k === '-') return run(() => VE.timeline.setZoom(ui.zoom / 1.25));
    if (ctrl) return;
    if (k === 's' || k === 'S') return run(A.split);
    if (k === 'Delete' || k === 'Backspace') return run(() => A.del(e.shiftKey));
    if (k === 'ArrowLeft') return run(() => VE.setTime(ui.playhead - (e.shiftKey ? 1 : 1 / fps)));
    if (k === 'ArrowRight') return run(() => VE.setTime(ui.playhead + (e.shiftKey ? 1 : 1 / fps)));
    if (k === 'ArrowUp') return run(() => A.jumpMarker(-1));
    if (k === 'ArrowDown') return run(() => A.jumpMarker(1));
    if (k === 'Home') return run(() => VE.setTime(0));
    if (k === 'End') return run(() => VE.setTime(VE.duration()));
    if (k === 'm' || k === 'M') return run(A.marker);
    if (k === 'n' || k === 'N') return run(() => toggle('snap'));
    if (k === 'j' || k === 'J') return run(() => VE.setTime(ui.playhead - 2));
    if (k === 'l' || k === 'L') return run(() => VE.setTime(ui.playhead + 2));
    if (k === 'k' || k === 'K') return run(VE.pause);
    if (k === 'f' || k === 'F') return run(VE.viewer.fullscreen);
    if (k === 'z' || k === 'Z') return run(() => VE.viewer.toggleSafeZones());
    if (k === 'Escape') return run(() => VE.select([]));
    if (k === '+' ) return run(() => VE.timeline.setZoom(ui.zoom * 1.25));
    if (k === '-') return run(() => VE.timeline.setZoom(ui.zoom / 1.25));
    if (k === '?') return run(showShortcuts);
  };

  const SHORTCUTS = [
    ['Leertaste', 'Abspielen / Pause'], ['← / →', 'Ein Bild zurück / vor'], ['Umschalt + ← / →', 'Eine Sekunde zurück / vor'],
    ['J / K / L', '2 s zurück / Pause / 2 s vor'], ['↑ / ↓', 'Zum vorherigen / nächsten Schnitt oder Marker'], ['Pos1 / Ende', 'Anfang / Ende'],
    ['S oder Strg+B', 'Teilen am Abspielkopf'], ['Entf', 'Löschen'], ['Umschalt + Entf', 'Löschen & Lücke schließen'],
    ['Strg+C / X / V', 'Kopieren / Ausschneiden / Einfügen'], ['Strg+D', 'Duplizieren'], ['Strg+A', 'Alles auswählen'],
    ['Strg+Z / Strg+Y', 'Rückgängig / Wiederholen'], ['M', 'Marker setzen / entfernen'], ['N', 'Einrasten an/aus'],
    ['+ / − oder Strg+Mausrad', 'Zeitleiste zoomen'], ['F', 'Vollbild-Vorschau'], ['Z', 'Sperrzonen (Reels, TikTok, Shorts) ein/aus'], ['Strg+S', 'Projektdatei speichern'], ['Strg+E', 'Exportieren'],
    ['Umschalt/Strg + Klick', 'Mehrfachauswahl'], ['Alt beim Ziehen (Vorschau)', 'Einrasten aus'], ['Esc', 'Auswahl aufheben'],
  ];
  const showShortcuts = () => VE.modal({
    title: 'Tastenkürzel',
    body: h('div.shortcut-grid', SHORTCUTS.flatMap(([a, b]) => [h('kbd', a), h('span', b)])),
    buttons: [{ label: 'OK', primary: true }],
  });

  /* ---------- toolbar ---------- */
  const toggle = (k) => { ui[k] = !ui[k]; updateToolbar(); if (k === 'magnet' && ui.magnet) { VE.pack(); VE.commit(); } VE.toast(({ snap: 'Einrasten', magnet: 'Magnetische Hauptspur', loop: 'Wiederholen' })[k] + (ui[k] ? ' an' : ' aus')); };
  const updateToolbar = () => {
    VE.$('#tbSnap').classList.toggle('active', ui.snap);
    VE.$('#tbMagnet').classList.toggle('active', ui.magnet);
    VE.$('#btnLoop').classList.toggle('active', ui.loop);
    VE.$('#btnGrid').classList.toggle('active', ui.grid);
    VE.$('#btnZones').classList.toggle('active', ui.showSafeZones);
    VE.$('#zoneSelect').value = ui.showSafeZones ? ui.safeZone : 'off';
    VE.$('#tbVoice').classList.toggle('rec', ui.recording);
    VE.$('#btnUndo').disabled = !VE.canUndo();
    VE.$('#btnRedo').disabled = !VE.canRedo();
    const sel = VE.selectedClips();
    const one = sel.length === 1 ? sel[0] : null;
    VE.$('#tbFreeze').disabled = !(one && one.type === 'video');
    VE.$('#tbExtract').disabled = !sel.some((c) => c.type === 'video' && !c.audioDetached);
    VE.$('#tbDelete').disabled = VE.$('#tbDup').disabled = !sel.length;
  };

  const buildToolbar = () => {
    const tb = VE.$('#toolbar');
    const b = (id, ic, title, fn) => h('button.tb-btn', { id, title, onclick: fn }, ic);
    tb.append(
      h('div.tb-group',
        b('tbSplit', '✂', 'Teilen (S)', A.split),
        b('tbDelete', '🗑', 'Löschen (Entf)', () => A.del(false)),
        b('tbDup', '⧉', 'Duplizieren (Strg+D)', A.duplicate),
        b('tbFreeze', '❄', 'Standbild einfügen', A.freeze),
        b('tbExtract', '♪↓', 'Audio extrahieren', A.extractAudio),
        b('tbFlip', '⇋', 'Spiegeln', () => { const s = VE.selectedClips().filter((c) => VE.VISUAL.has(c.type)); s.forEach((c) => (c.flipH = !c.flipH)); if (s.length) VE.commit(); }),
        b('tbRotate', '⟳', 'Um 90° drehen', () => { const s = VE.selectedClips().filter((c) => VE.VISUAL.has(c.type)); s.forEach((c) => (c.rotation = (c.rotation + 90) % 360)); if (s.length) VE.commit(); }),
        b('tbMarker', '⚑', 'Marker (M)', A.marker),
        b('tbVoice', '🎙', 'Voiceover aufnehmen', A.voiceover),
        b('tbText', 'T+', 'Text hinzufügen', () => VE.library.addItem({ kind: 'text', preset: 0 }))),
      h('div.tb-spacer'),
      h('div.tb-group',
        b('tbSnap', '⌁', 'Einrasten (N)', () => toggle('snap')),
        b('tbMagnet', '🧲', 'Magnetische Hauptspur (Lücken automatisch schließen)', () => toggle('magnet')),
        b('tbZoomOut', '−', 'Herauszoomen', () => VE.timeline.setZoom(ui.zoom / 1.25)),
        h('input#zoomSlider', { type: 'range', min: Math.log(4), max: Math.log(600), step: 0.01, value: Math.log(ui.zoom), oninput: (e) => VE.timeline.setZoom(Math.exp(+e.target.value)) }),
        b('tbZoomIn', '+', 'Hineinzoomen', () => VE.timeline.setZoom(ui.zoom * 1.25)),
        b('tbFit', '⤢', 'Zeitleiste einpassen', () => VE.timeline.zoomFit())));
  };

  const buildTransport = () => {
    const t = VE.$('#transport');
    const timeEl = h('div.tp-time', h('span#tpCur', '00:00:00'), h('span.muted', ' / '), h('span#tpDur.muted', '00:00:00'));
    const b = (id, ic, title, fn) => h('button.tp-btn', { id, title, onclick: fn }, ic);
    const ratio = h('select#ratioSelect', { title: 'Seitenverhältnis' }, Object.keys(VE.RATIOS).map((k) => h('option', { value: k }, k)));
    ratio.addEventListener('change', () => { A.setRatio(ratio.value, Math.min(S.project.width, S.project.height)); VE.commit(); });
    const q = h('select', { title: 'Vorschauqualität' }, h('option', { value: 1 }, 'Voll'), h('option', { value: 0.5 }, '1/2'), h('option', { value: 0.25 }, '1/4'));
    q.value = String(ui.previewQuality);
    q.addEventListener('change', () => { ui.previewQuality = +q.value; VE.viewer.layout(); });
    const zoneSel = h('select#zoneSelect', { title: 'Sperrzonen: Bereiche, die Text und Bedienelemente der App überdecken' },
      h('option', { value: 'off' }, 'Zonen aus'),
      ...Object.entries(VE.SAFE_ZONES).map(([k, z]) => h('option', { value: k }, z.name)));
    zoneSel.addEventListener('change', () => VE.viewer.setSafeZone(zoneSel.value));
    t.append(
      timeEl,
      h('div.tp-center',
        b('btnStart', '⏮', 'Zum Anfang (Pos1)', () => VE.setTime(0)),
        b('btnPrev', '◁', 'Bild zurück (←)', () => VE.setTime(ui.playhead - 1 / S.project.fps)),
        b('btnPlay', '▶', 'Abspielen (Leertaste)', VE.togglePlay),
        b('btnNext', '▷', 'Bild vor (→)', () => VE.setTime(ui.playhead + 1 / S.project.fps)),
        b('btnEnd', '⏭', 'Zum Ende (Ende)', () => VE.setTime(VE.duration())),
        b('btnLoop', '🔁', 'Wiederholen', () => toggle('loop'))),
      h('div.tp-right', ratio, q,
        zoneSel,
        b('btnZones', '▯', 'Sperrzonen ein-/ausblenden (Z)', () => VE.viewer.toggleSafeZones()),
        b('btnGrid', '#', 'Raster & sichere Bereiche', () => { ui.grid = !ui.grid; updateToolbar(); VE.requestRender(); }),
        b('btnSnap', '📷', 'Bild speichern (PNG)', () => VE.viewer.snapshot()),
        b('btnFull', '⛶', 'Vollbild (F)', () => VE.viewer.fullscreen())));
  };

  const updateTime = () => {
    VE.$('#tpCur').textContent = VE.fmtTime(ui.playhead, S.project.fps);
    VE.$('#tpDur').textContent = VE.fmtTime(VE.duration(), S.project.fps);
    VE.timeline.updatePlayhead();
  };

  /* resizable timeline */
  const initResizer = () => {
    const r = VE.$('#resizer'), panel = VE.$('#timelinePanel');
    r.addEventListener('pointerdown', (e) => {
      const y0 = e.clientY, h0 = panel.offsetHeight;
      const mv = (ev) => { panel.style.height = VE.clamp(h0 - (ev.clientY - y0), 160, innerHeight - 260) + 'px'; };
      const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); VE.timeline.render(); VE.viewer.layout(); };
      addEventListener('pointermove', mv);
      addEventListener('pointerup', up);
    });
  };

  /* ---------- startup ---------- */
  const init = async () => {
    VE.newProject();
    buildToolbar();
    buildTransport();
    VE.timeline.init();
    VE.viewer.init();
    VE.inspector.init();
    VE.library.init();
    initResizer();

    VE.on('change', () => { VE.syncPlayerSet(); VE.syncPlayers(); VE.timeline.render(); VE.requestRender(); updateTime(); updateToolbar(); VE.$('#ratioSelect').value = S.project.ratio; });
    VE.on('restore', () => { VE.viewer.layout(); VE.$('#projectName').value = S.project.name; });
    VE.on('select', () => { VE.timeline.render(); VE.requestRender(); updateToolbar(); });
    VE.on('time', updateTime);
    VE.on('history', updateToolbar);
    VE.on('zonesToggled', updateToolbar);
    VE.on('zones', (n) => { const bz = VE.$('#btnZones'); bz.classList.toggle('alert', n > 0); bz.title = n ? `${n} Text-/Sticker-Clip(s) liegen in einer Sperrzone` : 'Sperrzonen ein-/ausblenden (Z)'; });
    VE.on('recording', () => { updateToolbar(); VE.library.render(); });
    VE.on('playstate', () => { VE.$('#btnPlay').textContent = ui.playing ? '❚❚' : '▶'; VE.requestRender(); });
    VE.on('saving', () => (VE.$('#saveState').textContent = 'Speichert …'));
    VE.on('saved', () => (VE.$('#saveState').textContent = '✓ Gespeichert'));
    const mediaChanged = VE.debounce(() => { VE.timeline.render(); VE.requestRender(); }, 150);
    VE.on('media', mediaChanged);

    VE.$('#btnUndo').onclick = VE.undo;
    VE.$('#btnRedo').onclick = VE.redo;
    VE.$('#btnExport').onclick = () => VE.exporter.open();
    VE.$('#btnShortcuts').onclick = showShortcuts;
    VE.$('#btnNew').onclick = A.newProject;
    VE.$('#btnSave').onclick = A.saveProjectFile;
    VE.$('#btnOpen').onclick = () => VE.$('#projectInput').click();
    VE.$('#projectName').addEventListener('change', (e) => { S.project.name = e.target.value || 'Mein Projekt'; VE.commit(); });
    VE.$('#fileInput').addEventListener('change', (e) => { VE.importFiles(e.target.files); e.target.value = ''; });
    VE.$('#projectInput').addEventListener('change', (e) => { if (e.target.files[0]) A.openProjectFile(e.target.files[0]); e.target.value = ''; });
    VE.$('#srtInput').addEventListener('change', (e) => { if (e.target.files[0]) VE.captions.importFile(e.target.files[0]); e.target.value = ''; });
    document.addEventListener('keydown', keys);
    // files dropped anywhere else go to the library
    document.addEventListener('dragover', (e) => e.preventDefault());
    document.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files.length && !e.target.closest('#timeline,#stage,.dropzone')) VE.importFiles(e.dataTransfer.files); });
    window.addEventListener('beforeunload', () => VE.db.set('project', VE.snapshot()));

    // restore last session
    try {
      const saved = await VE.db.get('project');
      if (saved) {
        await VE.restoreMedia();
        const o = JSON.parse(saved);
        for (const id of o.library || []) if (!VE.media.has(id)) VE.media.set(id, { id, name: '(fehlendes Medium)', type: 'video', missing: true, thumbs: [], duration: Infinity });
        VE.loadSnapshot(saved);
        if (S.clips.length) VE.toast('Letztes Projekt wiederhergestellt.', 'ok');
      } else VE.resetHistory();
    } catch (e) { console.warn(e); VE.resetHistory(); }
    VE.$('#projectName').value = S.project.name;
    VE.$('#ratioSelect').value = S.project.ratio;
    VE.emit('change');
    VE.library.render();
    VE.inspector.render();
    VE.viewer.layout();
    if (S.clips.length) VE.timeline.zoomFit();
    document.body.classList.add('ready');
  };
  window.addEventListener('DOMContentLoaded', init);
})();
