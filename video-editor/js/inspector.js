'use strict';
/* Right-hand properties panel */
(() => {
  const S = VE.state, ui = VE.ui, h = VE.h;
  const I = (VE.inspector = {});
  let root, refreshers = [];

  I.init = () => { root = VE.$('#inspector'); };
  I.refresh = () => refreshers.forEach((f) => f());
  I.focusText = () => { const ta = VE.$('#inspector textarea'); if (ta) { ta.focus(); ta.select(); } };
  I.setTab = (c, tab) => { ui.inspTab[c.type] = tab; I.render(); };

  const live = () => { VE.requestRender(); VE.syncPlayers(); };
  const commit = () => VE.commit();

  /* ---------- field builders ---------- */
  const section = (title, ...kids) => h('div.insp-section', title ? h('div.insp-title', title) : null, ...kids);
  const row = (label, ...ctrl) => h('div.insp-row', h('label', label), h('div.insp-ctrl', ...ctrl));

  const slider = (label, o) => {
    const { get, set, min, max, step = 0.01, kf, clip, unit = '', fmt } = o;
    const r = h('input', { type: 'range', min, max, step });
    const n = h('input.num', { type: 'number', min: o.numMin ?? min, max: o.numMax ?? max, step });
    let kfBtn = null;
    const upd = () => {
      const v = get();
      if (document.activeElement !== r) r.value = v;
      if (document.activeElement !== n) n.value = fmt ? fmt(v) : VE.round(v, step < 0.1 ? 2 : step < 1 ? 1 : 0);
      if (kfBtn) {
        const has = clip.keyframes[kf] && clip.keyframes[kf].length;
        const at = VE.keyframeAt(clip, kf);
        kfBtn.className = 'kf-btn' + (at ? ' on' : has ? ' has' : '');
      }
    };
    const apply = (v, done) => { v = +v; if (isNaN(v)) return; set(v); upd(); live(); if (done) commit(); };
    r.addEventListener('input', () => apply(r.value));
    r.addEventListener('change', () => commit());
    n.addEventListener('change', () => apply(n.value, true));
    r.addEventListener('dblclick', () => { if (o.def !== undefined) apply(o.def, true); });
    if (kf) {
      kfBtn = h('button.kf-btn', { title: 'Keyframe setzen/entfernen', onclick: () => { VE.toggleKeyframe(clip, kf); commit(); } }, '◆');
    }
    refreshers.push(upd);
    upd();
    return h('div.insp-row', h('label', { title: o.def !== undefined ? 'Doppelklick auf den Regler setzt zurück' : '' }, label, unit ? h('small', ' ' + unit) : null), h('div.insp-ctrl.slider', kfBtn, r, n));
  };

  const select = (label, opts, get, set) => {
    const s = h('select', Object.entries(opts).map(([k, v]) => h('option', { value: k }, v)));
    s.value = get();
    s.addEventListener('change', () => { set(s.value); live(); commit(); });
    refreshers.push(() => { if (document.activeElement !== s) s.value = get(); });
    return row(label, s);
  };
  const color = (label, get, set) => {
    const i = h('input', { type: 'color' });
    i.value = get();
    i.addEventListener('input', () => { set(i.value); live(); });
    i.addEventListener('change', commit);
    const brand = VE.brand ? VE.brand.colors() : [];
    if (!brand.length) return row(label, i);
    const sw = h('div.brand-swatches', brand.map((c) => h('button.sw', {
      style: { background: c.hex }, title: `${c.name} ${c.hex} – ${c.use}`,
      onclick: () => { set(c.hex); i.value = c.hex; live(); commit(); },
    })));
    refreshers.push(() => { if (document.activeElement !== i) i.value = get(); });
    return h('div', row(label, i), sw);
  };
  const check = (label, get, set) => {
    const i = h('input', { type: 'checkbox' });
    i.checked = get();
    i.addEventListener('change', () => { set(i.checked); live(); commit(); });
    return h('label.insp-check', i, ' ', label);
  };
  const btns = (...list) => h('div.insp-btns', list.map(([l, fn, title, cls]) => h('button' + (cls ? '.' + cls : ''), { onclick: fn, title: title || '' }, l)));
  const tabs = (c, list) => {
    let cur = ui.inspTab[c.type];
    if (!list.find((x) => x[0] === cur)) cur = list[0][0];
    ui.inspTab[c.type] = cur;
    const bar = h('div.insp-tabs', list.map(([id, label]) => h('button' + (id === cur ? '.active' : ''), { onclick: () => I.setTab(c, id) }, label)));
    const body = list.find((x) => x[0] === cur)[2]();
    return [bar, h('div.insp-body', body)];
  };

  /* ---------- main ---------- */
  I.render = () => {
    if (!root) return;
    refreshers = [];
    root.innerHTML = '';
    const sel = VE.selectedClips();
    if (!sel.length) root.append(projectPanel());
    else if (sel.length > 1) root.append(multiPanel(sel));
    else root.append(clipPanel(sel[0]));
  };

  const projectPanel = () => {
    const P = S.project;
    const res = Math.min(P.width, P.height);
    return h('div',
      h('div.insp-header', h('h3', 'Projekt'), h('span.muted', 'Kein Clip ausgewählt')),
      h('div.insp-body',
        section('Allgemein',
          row('Name', (() => { const i = h('input', { value: P.name }); i.addEventListener('change', () => { P.name = i.value; VE.$('#projectName').value = i.value; commit(); }); return i; })()),
          select('Format', Object.fromEntries(Object.keys(VE.RATIOS).map((k) => [k, k + ' ' + ({ '16:9': 'YouTube', '9:16': 'TikTok/Reels', '1:1': 'Instagram', '4:5': 'Instagram Hoch', '21:9': 'Kino' }[k] || '')])),
            () => P.ratio, (v) => VE.actions.setRatio(v, res)),
          select('Auflösung', { 480: '480p', 720: '720p (HD)', 1080: '1080p (Full HD)', 1440: '1440p (2K)', 2160: '2160p (4K)' }, () => String(res), (v) => VE.actions.setRatio(P.ratio, +v)),
          select('Bildrate', { 24: '24 fps', 25: '25 fps', 30: '30 fps', 50: '50 fps', 60: '60 fps' }, () => String(P.fps), (v) => { P.fps = +v; })),
        section('Hintergrund',
          select('Typ', { color: 'Farbe', blur: 'Unscharfes Video' }, () => P.bgType, (v) => { P.bgType = v; }),
          color('Farbe', () => P.bgColor, (v) => { P.bgColor = v; }),
          slider('Unschärfe', { get: () => P.bgBlur, set: (v) => { P.bgBlur = v; }, min: 0, max: 120, step: 1 })),
        section('Sperrzonen (Social Media)',
          select('Plattform', Object.fromEntries(Object.entries(VE.SAFE_ZONES).map(([k, z]) => [k, z.name])), () => ui.safeZone, (v) => { ui.safeZone = v; VE.viewer.savePref('safeZone', v); VE.emit('zonesToggled'); }),
          check('Sperrzonen anzeigen (Z)', () => ui.showSafeZones, (v) => VE.viewer.toggleSafeZones(v)),
          check('Bedienelemente der App andeuten', () => ui.safeZoneMock, (v) => { ui.safeZoneMock = v; VE.viewer.savePref('safeZoneMock', v); }),
          h('p.hint', 'Rot schraffiert: Bereiche, die Titelzeile, Buttons (Like, Kommentar, Teilen, Audio) und Bildunterschrift der App überdecken. Grün: sicherer Bereich für Text. Texte und Sticker in einer Sperrzone werden rot markiert. Die Hilfslinien erscheinen nur in der Vorschau, nicht im Export.')),
        section('Vorschau',
          select('Qualität', { 1: 'Voll', 0.5: 'Halb (schneller)', 0.25: 'Viertel (am schnellsten)' }, () => String(ui.previewQuality), (v) => { ui.previewQuality = +v; VE.viewer.layout(); })),
        section('Info',
          h('div.info-grid',
            h('span', 'Dauer'), h('b', VE.fmtTime(VE.duration(), P.fps)),
            h('span', 'Clips'), h('b', S.clips.length),
            h('span', 'Spuren'), h('b', S.tracks.length),
            h('span', 'Größe'), h('b', `${P.width} × ${P.height}`))),
        h('p.hint', 'Tipp: Medien in die Zeitleiste ziehen, mit S teilen, mit Leertaste abspielen. Alle Tastenkürzel unter „?“.')));
  };

  const multiPanel = (sel) => h('div',
    h('div.insp-header', h('h3', `${sel.length} Clips ausgewählt`)),
    h('div.insp-body',
      section('Aktionen', btns(['Löschen', () => VE.actions.del(false)], ['Duplizieren', () => VE.actions.duplicate()], ['Teilen', () => VE.actions.split()])),
      section('Gemeinsam bearbeiten',
        slider('Deckkraft', { get: () => sel[0].opacity, set: (v) => sel.forEach((c) => (c.opacity = v)), min: 0, max: 1, step: 0.01 }),
        slider('Lautstärke', { get: () => sel[0].volume, set: (v) => sel.forEach((c) => (c.volume = v)), min: 0, max: 2, step: 0.01 }),
        select('Filter', Object.fromEntries(Object.entries(VE.FILTERS).map(([k, v]) => [k, v.name])), () => sel[0].filter, (v) => sel.forEach((c) => (c.filter = v))),
        btns(['Am Abspielkopf ausrichten', () => { const m = Math.min(...sel.map((c) => c.start)); sel.forEach((c) => (c.start = ui.playhead + c.start - m)); VE.resolve(sel); commit(); }]))));

  const clipPanel = (c) => {
    const m = VE.mediaOf(c);
    const typeName = { video: 'Video', image: 'Bild', audio: 'Audio', text: 'Text', sticker: 'Sticker', color: 'Farbfläche' }[c.type];
    const list = [];
    if (c.type === 'text') list.push(['text', 'Text', () => textTab(c)]);
    if (VE.VISUAL.has(c.type)) list.push(['basic', 'Basis', () => basicTab(c)]);
    if (c.type === 'video' || c.type === 'image' || c.type === 'color') list.push(['adjust', 'Anpassen', () => adjustTab(c)]);
    if (VE.VISUAL.has(c.type)) list.push(['fx', 'Effekte', () => fxTab(c)]);
    if (VE.VISUAL.has(c.type)) list.push(['anim', 'Animation', () => animTab(c)]);
    if (c.type === 'video' || c.type === 'audio') list.push(['speed', 'Tempo', () => speedTab(c)]);
    if (c.type === 'video' || c.type === 'audio') list.push(['audio', 'Audio', () => audioTab(c)]);
    return h('div',
      h('div.insp-header', h('h3', typeName), h('span.muted', { title: (m && m.name) || '' }, c.name || (m && m.name) || '')),
      timingRow(c),
      ...tabs(c, list));
  };

  const timingRow = (c) => {
    const mk = (label, get, set) => {
      const i = h('input.num.wide', { type: 'number', step: 0.01, min: 0 });
      const u = () => { if (document.activeElement !== i) i.value = VE.round(get(), 2); };
      i.addEventListener('change', () => { set(Math.max(0, +i.value)); VE.resolve([c]); commit(); });
      refreshers.push(u); u();
      return h('label.timing', label, i);
    };
    return h('div.insp-timing',
      mk('Start (s)', () => c.start, (v) => { c.start = v; }),
      mk('Dauer (s)', () => c.duration, (v) => {
        const maxD = (VE.maxSourceDur(c) - c.in) / c.speed;
        c.duration = VE.clamp(v, 0.1, maxD);
      }));
  };

  /* ---------- tabs ---------- */
  const basicTab = (c) => {
    const P = S.project;
    const kfp = (p) => ({ get: () => VE.getProp(c, p, ui.playhead), set: (v) => VE.setProp(c, p, v), kf: p, clip: c });
    const out = [
      section('Transformieren',
        slider('Position X', { ...kfp('x'), min: -P.width, max: P.width, step: 1, def: 0 }),
        slider('Position Y', { ...kfp('y'), min: -P.height, max: P.height, step: 1, def: 0 }),
        slider('Skalierung', { ...kfp('scale'), min: 0.05, max: 5, step: 0.01, def: 1, numMax: 20, fmt: (v) => Math.round(v * 100) / 100 }),
        slider('Drehung', { ...kfp('rotation'), min: -360, max: 360, step: 1, def: 0, unit: '°' }),
        slider('Deckkraft', { ...kfp('opacity'), min: 0, max: 1, step: 0.01, def: 1 }),
        btns(
          ['⊕ Zentrieren', () => { VE.setProp(c, 'x', 0); VE.setProp(c, 'y', 0); live(); commit(); }],
          ['⇋ Horiz.', () => { c.flipH = !c.flipH; live(); commit(); }, 'Horizontal spiegeln'],
          ['⇵ Vert.', () => { c.flipV = !c.flipV; live(); commit(); }, 'Vertikal spiegeln'],
          ['⟳ 90°', () => { VE.setProp(c, 'rotation', (VE.getProp(c, 'rotation', ui.playhead) + 90) % 360); live(); commit(); }],
          ['↺ Reset', () => { Object.assign(c, { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, flipH: false, flipV: false, keyframes: {} }); live(); commit(); }])),
    ];
    if (c.type === 'video' || c.type === 'image') {
      out.push(section('Einpassen',
        h('div.seg', [['contain', 'Einpassen'], ['cover', 'Füllen'], ['stretch', 'Strecken']].map(([k, l]) =>
          h('button' + (c.fit === k ? '.active' : ''), { onclick: () => { c.fit = k; live(); commit(); I.render(); } }, l)))));
      out.push(section('Zuschneiden',
        ...[['l', 'Links'], ['r', 'Rechts'], ['t', 'Oben'], ['b', 'Unten']].map(([k, l]) =>
          slider(l, { get: () => c.crop[k], set: (v) => { c.crop[k] = VE.clamp(v, 0, 0.95 - (k === 'l' ? c.crop.r : k === 'r' ? c.crop.l : k === 't' ? c.crop.b : c.crop.t)); }, min: 0, max: 0.9, step: 0.005, def: 0 })),
        btns(['Zuschnitt zurücksetzen', () => { c.crop = { l: 0, t: 0, r: 0, b: 0 }; live(); commit(); I.render(); }])));
    }
    if (c.type === 'color') out.push(section('Farbe', color('Farbe', () => c.color, (v) => { c.color = v; })));
    out.push(section('Mischmodus', select('Modus', VE.BLENDS, () => c.blend, (v) => { c.blend = v; })));
    out.push(keyframeSection(c));
    return out;
  };

  const keyframeSection = (c) => {
    const props = Object.keys(c.keyframes).filter((p) => c.keyframes[p].length);
    const nav = (dir) => {
      const lt = ui.playhead - c.start;
      const ts = [...new Set(props.flatMap((p) => c.keyframes[p].map((k) => k.t)))].sort((a, b) => a - b);
      const t = dir > 0 ? ts.find((x) => x > lt + 0.01) : [...ts].reverse().find((x) => x < lt - 0.01);
      if (t != null) VE.setTime(c.start + t);
    };
    return section('Keyframes',
      h('p.hint', 'Klicke ◆ neben einer Eigenschaft, um am Abspielkopf einen Keyframe zu setzen. Änderungen erzeugen dann automatisch weitere Keyframes.'),
      props.length ? h('div',
        btns(['◀ Vorheriger', () => nav(-1)], ['Nächster ▶', () => nav(1)], ['Alle löschen', () => { c.keyframes = {}; commit(); }, '', 'danger']),
        ...props.map((p) => row(`${VE.KF_PROPS[p] || p} (${c.keyframes[p].length})`,
          (() => {
            const s = h('select', Object.entries(VE.EASE_LABELS).map(([k, v]) => h('option', { value: k }, v)));
            s.value = c.keyframes[p][0].ease || 'inOut';
            s.addEventListener('change', () => { c.keyframes[p].forEach((k) => (k.ease = s.value)); live(); commit(); });
            return s;
          })(),
          h('button.small', { title: 'Keyframes dieser Eigenschaft entfernen', onclick: () => { c[p] = VE.getProp(c, p, ui.playhead); delete c.keyframes[p]; commit(); } }, '✕')))) : h('p.muted', 'Keine Keyframes.'));
  };

  const adjustTab = (c) => {
    const a = c.adjust;
    const adj = (k, label, min, max, step = 0.01, unit) => slider(label, { get: () => a[k], set: (v) => { a[k] = v; }, min, max, step, def: 0, unit });
    return [
      section('Filter',
        h('div.filter-grid', Object.entries(VE.FILTERS).map(([k, f]) => h('button.filter-chip' + (c.filter === k ? '.active' : ''), {
          onclick: () => { c.filter = k; live(); commit(); I.render(); },
        }, h('span.filter-swatch', { style: { filter: f.css(1) || 'none' } }), f.name))),
        c.filter !== 'none' ? slider('Intensität', { get: () => c.filterAmount, set: (v) => { c.filterAmount = v; }, min: 0, max: 1, step: 0.01, def: 1 }) : null),
      section('Anpassen',
        adj('brightness', 'Helligkeit', -1, 1),
        adj('contrast', 'Kontrast', -1, 1),
        adj('saturation', 'Sättigung', -1, 1.5),
        adj('hue', 'Farbton', -180, 180, 1, '°'),
        adj('temperature', 'Temperatur', -1, 1),
        adj('tint', 'Tönung', -1, 1),
        adj('sharpen', 'Schärfe', 0, 1),
        adj('vignette', 'Vignette', 0, 1),
        adj('grain', 'Körnung', 0, 1),
        adj('blur', 'Weichzeichnen', 0, 40, 0.5),
        btns(['Alles zurücksetzen', () => { for (const k in a) a[k] = 0; c.filter = 'none'; live(); commit(); I.render(); }])),
    ];
  };

  const fxTab = (c) => {
    const ck = c.chroma, mk = c.mask;
    const out = [
      section('Videoeffekt',
        h('div.fx-grid', Object.entries(VE.EFFECTS).map(([k, f]) => h('button.fx-chip' + (c.effect === k ? '.active' : ''), { onclick: () => { c.effect = k; live(); commit(); I.render(); } }, h('span', f.icon), f.name))),
        c.effect !== 'none' ? slider('Stärke', { get: () => c.effectAmount, set: (v) => { c.effectAmount = v; }, min: 0, max: 1, step: 0.01, def: 0.5 }) : null),
    ];
    if (c.type === 'video' || c.type === 'image') {
      out.push(section('Chroma Key (Green Screen)',
        check('Aktiv', () => ck.on, (v) => { ck.on = v; I.render(); }),
        ck.on ? h('div',
          color('Schlüsselfarbe', () => ck.color, (v) => { ck.color = v; }),
          btns(['Grün', () => { ck.color = '#00ff00'; live(); commit(); I.render(); }], ['Blau', () => { ck.color = '#0047ff'; live(); commit(); I.render(); }], ['🎯 Aus Vorschau', () => pickColor(c)]),
          slider('Toleranz', { get: () => ck.sim, set: (v) => { ck.sim = v; }, min: 0, max: 1, step: 0.01, def: 0.35 }),
          slider('Weichheit', { get: () => ck.smooth, set: (v) => { ck.smooth = v; }, min: 0, max: 1, step: 0.01, def: 0.12 }),
          check('Farbsaum entfernen', () => ck.spill, (v) => { ck.spill = v; })) : null));
    }
    out.push(section('Maske',
      select('Form', VE.MASKS, () => mk.type, (v) => { mk.type = v; I.render(); }),
      mk.type !== 'none' ? h('div',
        slider('Größe', { get: () => mk.size, set: (v) => { mk.size = v; }, min: 0.02, max: 1.5, step: 0.01, def: 0.6 }),
        slider('Weiche Kante', { get: () => mk.feather, set: (v) => { mk.feather = v; }, min: 0, max: 0.3, step: 0.005, def: 0.05 }),
        slider('Versatz X', { get: () => mk.x, set: (v) => { mk.x = v; }, min: -0.5, max: 0.5, step: 0.01, def: 0 }),
        slider('Versatz Y', { get: () => mk.y, set: (v) => { mk.y = v; }, min: -0.5, max: 0.5, step: 0.01, def: 0 }),
        slider('Drehung', { get: () => mk.rotation, set: (v) => { mk.rotation = v; }, min: -180, max: 180, step: 1, def: 0, unit: '°' }),
        check('Umkehren', () => mk.invert, (v) => { mk.invert = v; })) : null));
    return out;
  };

  /* eyedropper on the preview canvas */
  const pickColor = (c) => {
    VE.toast('Klicke in die Vorschau, um die Farbe aufzunehmen.');
    const ov = VE.$('#overlay');
    ov.style.cursor = 'crosshair';
    const fn = (e) => {
      e.stopPropagation(); e.preventDefault();
      ov.removeEventListener('pointerdown', fn, true);
      ov.style.cursor = '';
      const was = c.chroma.on;
      c.chroma.on = false;
      VE.viewer.drawNow();
      const pv = VE.$('#preview'), r = pv.getBoundingClientRect();
      const x = Math.floor(((e.clientX - r.left) / r.width) * pv.width), y = Math.floor(((e.clientY - r.top) / r.height) * pv.height);
      const d = pv.getContext('2d').getImageData(x, y, 1, 1).data;
      c.chroma.on = was;
      c.chroma.color = '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
      live(); commit(); I.render();
    };
    ov.addEventListener('pointerdown', fn, true);
  };

  const animTab = (c) => {
    const isTxt = c.type === 'text' || c.type === 'sticker';
    const animOpts = Object.fromEntries(Object.entries(VE.ANIMS).filter(([k]) => isTxt || k !== 'typewriter'));
    const cs = VE.trackClips(c.trackId);
    const prev = cs[cs.indexOf(c) - 1];
    const adjacent = prev && Math.abs(prev.start + prev.duration - c.start) < 0.02;
    return [
      section('Einblenden (In)',
        select('Animation', animOpts, () => c.animIn.type, (v) => { c.animIn.type = v; }),
        slider('Dauer', { get: () => c.animIn.duration, set: (v) => { c.animIn.duration = v; }, min: 0.1, max: Math.max(0.2, Math.min(5, c.duration)), step: 0.05, unit: 's' })),
      section('Ausblenden (Out)',
        select('Animation', animOpts, () => c.animOut.type, (v) => { c.animOut.type = v; }),
        slider('Dauer', { get: () => c.animOut.duration, set: (v) => { c.animOut.duration = v; }, min: 0.1, max: Math.max(0.2, Math.min(5, c.duration)), step: 0.05, unit: 's' })),
      section('Übergang vom vorherigen Clip',
        adjacent ? h('div',
          h('div.fx-grid', Object.entries(VE.TRANSITIONS).map(([k, l]) => h('button.fx-chip' + (c.transition.type === k ? '.active' : ''), { onclick: () => { c.transition.type = k; live(); commit(); I.render(); } }, l))),
          slider('Dauer', { get: () => c.transition.duration, set: (v) => { c.transition.duration = v; }, min: 0.1, max: 3, step: 0.05, unit: 's' }),
          btns(['Auf alle Schnitte der Spur anwenden', () => {
            for (const x of VE.trackClips(c.trackId)) x.transition = { ...c.transition };
            live(); commit(); VE.toast('Übergang auf alle Clips der Spur angewendet.', 'ok');
          }])) : h('p.muted', 'Übergänge wirken zwischen zwei direkt aneinander liegenden Clips derselben Spur. Schiebe diesen Clip direkt an einen anderen heran.')),
    ];
  };

  const speedTab = (c) => [
    section('Geschwindigkeit',
      slider('Tempo', {
        get: () => c.speed,
        set: (v) => { VE.setSpeed(c, v); VE.resolve([c]); VE.timeline.render(); },
        min: 0.1, max: 10, step: 0.05, unit: '×', def: 1,
      }),
      h('div.seg', [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 5].map((s) => h('button' + (Math.abs(c.speed - s) < 1e-3 ? '.active' : ''), { onclick: () => { VE.setSpeed(c, s); VE.resolve([c]); live(); commit(); I.render(); } }, s + '×'))),
      check('Tonhöhe beibehalten', () => c.preservePitch, (v) => { c.preservePitch = v; }),
      h('p.hint', 'Die Clipdauer passt sich dem Tempo an. Beim Export wird die Tonhöhe mit dem Tempo verändert, wenn die Tonhöhenkorrektur nicht unterstützt wird.')),
  ];

  const audioTab = (c) => {
    const out = [
      section('Lautstärke',
        slider('Lautstärke', { get: () => VE.getProp(c, 'volume', ui.playhead), set: (v) => VE.setProp(c, 'volume', v), kf: 'volume', clip: c, min: 0, max: 2, step: 0.01, def: 1, fmt: (v) => Math.round(v * 100) }),
        slider('Einblenden', { get: () => c.fadeIn, set: (v) => { c.fadeIn = Math.min(v, c.duration); }, min: 0, max: Math.min(10, c.duration), step: 0.05, unit: 's', def: 0 }),
        slider('Ausblenden', { get: () => c.fadeOut, set: (v) => { c.fadeOut = Math.min(v, c.duration); }, min: 0, max: Math.min(10, c.duration), step: 0.05, unit: 's', def: 0 }),
        check('Stummschalten', () => c.muted, (v) => { c.muted = v; })),
      section('Stimm- & Klangeffekt', select('Effekt', VE.AUDIO_FX, () => c.audioFx, (v) => { c.audioFx = v; VE.syncPlayerSet(); })),
    ];
    if (c.type === 'video') {
      out.push(section('Ton des Videos',
        c.audioDetached ? h('p.muted', 'Der Ton wurde in eine eigene Audiospur extrahiert.') : null,
        btns(c.audioDetached ? ['Ton wieder aktivieren', () => { c.audioDetached = false; live(); commit(); I.render(); }] : ['♪ Audio extrahieren', () => VE.actions.extractAudio()])));
    }
    if (c.type === 'audio') out.push(section('Analyse', btns(['🥁 Beats erkennen', () => VE.actions.beats()]), h('p.hint', 'Setzt Marker auf erkannte Beats – Clips rasten beim Verschieben daran ein.')));
    return out;
  };

  const BASE_FONTS = ['Arial', 'Helvetica', 'Verdana', 'Trebuchet MS', 'Georgia', 'Times New Roman', 'Courier New', 'Impact', 'Comic Sans MS', 'Palatino', 'Garamond', 'Brush Script MT', 'system-ui', 'monospace', 'serif', 'cursive', 'fantasy'];
  const WEIGHTS = { 0: 'Automatisch (B)', 300: 'Light 300', 400: 'Regular 400', 500: 'Medium 500', 600: 'Semibold 600', 700: 'Bold 700', 800: 'Extrabold 800', 900: 'Black 900' };
  const textTab = (c) => {
    const T = c.text;
    const ta = h('textarea', { rows: 3, value: T.content });
    ta.addEventListener('input', () => { T.content = ta.value; live(); VE.timeline.render(); });
    ta.addEventListener('change', commit);
    const tog = (k, l, title) => h('button.tog' + ((k === 'bold' ? (T.weight ? T.weight >= 600 : T.bold) : T[k]) ? '.active' : ''), { title, onclick: () => {
      if (k === 'bold' && T.weight) { T.bold = T.weight < 600; T.weight = 0; } else T[k] = !T[k];
      live(); commit(); I.render();
    } }, l);
    const brandFonts = VE.brand ? VE.brand.FONTS : [];
    const fonts = { ...Object.fromEntries(brandFonts.map((f) => [f, f + ' (Marke)'])), ...Object.fromEntries(BASE_FONTS.map((f) => [f, f])) };
    if (!(T.font in fonts)) fonts[T.font] = T.font;
    return [
      section('Inhalt', ta,
        h('div.insp-btns',
          tog('bold', 'B', 'Fett'), tog('italic', 'I', 'Kursiv'), tog('underline', 'U', 'Unterstrichen'), tog('upper', 'AA', 'Großbuchstaben'),
          ...[['left', '⯇'], ['center', '≡'], ['right', '⯈']].map(([k, l]) => h('button.tog' + (T.align === k ? '.active' : ''), { onclick: () => { T.align = k; live(); commit(); I.render(); } }, l)))),
      section('Schrift',
        select('Schriftart', fonts, () => T.font, (v) => { T.font = v; }),
        select('Stärke', WEIGHTS, () => String(T.weight || 0), (v) => { T.weight = +v; I.render(); }),
        slider('Größe', { get: () => T.size, set: (v) => { T.size = v; }, min: 8, max: 400, step: 1, def: 96 }),
        color('Farbe', () => T.color, (v) => { T.color = v; }),
        slider('Zeichenabstand', { get: () => T.letterSpacing, set: (v) => { T.letterSpacing = v; }, min: -10, max: 60, step: 0.5, def: 0 }),
        slider('Zeilenhöhe', { get: () => T.lineHeight, set: (v) => { T.lineHeight = v; }, min: 0.7, max: 3, step: 0.05, def: 1.2 })),
      section('Kontur',
        color('Farbe', () => T.stroke, (v) => { T.stroke = v; }),
        slider('Stärke', { get: () => T.strokeWidth, set: (v) => { T.strokeWidth = v; }, min: 0, max: 30, step: 0.5, def: 0 })),
      section('Hintergrund',
        color('Farbe', () => T.bg, (v) => { T.bg = v; }),
        slider('Deckkraft', { get: () => T.bgOpacity, set: (v) => { T.bgOpacity = v; }, min: 0, max: 1, step: 0.01, def: 0 }),
        slider('Rundung', { get: () => T.radius, set: (v) => { T.radius = v; }, min: 0, max: 1, step: 0.01, def: 0.25 })),
      section('Akzentstrich',
        check('Schräger Strich (−6°) vor der ersten Zeile', () => !!T.accent, (v) => { T.accent = v ? (VE.brand && VE.brand.kit() ? VE.brand.kit().colors[0].hex : '#d69900') : ''; I.render(); }),
        T.accent ? color('Farbe', () => T.accent, (v) => { T.accent = v; }) : null),
      section('Schatten',
        check('Schatten', () => T.shadow, (v) => { T.shadow = v; }),
        color('Farbe', () => T.shadowColor || '#000000', (v) => { T.shadowColor = v; })),
    ];
  };

  VE.on('select', () => I.render());
  VE.on('zonesToggled', () => { if (!ui.selected.size) I.render(); });
  VE.on('change', () => I.render());
  VE.on('time', () => { if (!ui.playing) I.refresh(); });
  VE.on('trim', () => I.refresh());
})();
