'use strict';
/* Left-hand library: media, audio, text, stickers, effects, transitions, filters */
(() => {
  const S = VE.state, ui = VE.ui, h = VE.h;
  const L = (VE.library = {});
  let content;

  const TABS = [
    ['media', '🎬', 'Medien'], ['audio', '♪', 'Audio'], ['text', 'T', 'Text'], ['sticker', '☺', 'Sticker'],
    ['brand', '🏷', 'Marke'], ['effects', '✦', 'Effekte'], ['transitions', '⧖', 'Übergänge'], ['filters', '◐', 'Filter'],
  ];

  L.TEXT_PRESETS = [
    { name: 'Standard', t: {} },
    { name: 'Titel', t: { size: 140, bold: true, letterSpacing: 2 } },
    { name: 'Untertitel', t: { size: 54, bold: true, bg: '#000000', bgOpacity: 0.55, shadow: false }, y: 0.36 },
    { name: 'Kontur', t: { size: 120, color: '#ffffff', stroke: '#000000', strokeWidth: 8, shadow: false } },
    { name: 'Neon', t: { size: 120, color: '#ffffff', shadow: true, shadowColor: '#ff2bd6', font: 'Trebuchet MS' }, effect: 'glow' },
    { name: 'Gelb Comic', t: { size: 120, color: '#ffe100', stroke: '#000000', strokeWidth: 10, font: 'Impact', upper: true } },
    { name: 'Banner', t: { size: 72, color: '#111111', bg: '#ffffff', bgOpacity: 1, shadow: false, radius: 0.1 } },
    { name: 'Label Rot', t: { size: 64, color: '#ffffff', bg: '#e53935', bgOpacity: 1, shadow: false, radius: 0.6, upper: true } },
    { name: 'Elegant', t: { size: 110, font: 'Georgia', bold: false, italic: true, letterSpacing: 4 } },
    { name: 'Schreibmaschine', t: { size: 80, font: 'Courier New', bold: true }, animIn: { type: 'typewriter', duration: 1.5 } },
    { name: 'Retro', t: { size: 130, font: 'Impact', color: '#ff7b00', stroke: '#2b0057', strokeWidth: 6, upper: true }, effect: 'rgb' },
    { name: 'Minimal', t: { size: 70, bold: false, font: 'Helvetica', letterSpacing: 12, upper: true, shadow: false } },
  ];

  const STICKERS = {
    'Smileys': '😀 😂 🤣 😍 🥰 😎 🤩 😭 😱 🤯 😴 🤔 🙄 😇 🥳 😡 🤗 🙈 👻 💀',
    'Gesten': '👍 👎 👏 🙌 🙏 💪 👉 👈 👆 👇 ✌️ 🤞 👌 🤙 ✋ 👋 🫶 🤝',
    'Symbole': '❤️ 💔 💯 🔥 ✨ ⭐ 🌟 ⚡ 💥 💫 ✅ ❌ ❗ ❓ ⚠️ 🔔 🎵 💬 💭 🔴',
    'Pfeile & Formen': '⬆️ ⬇️ ⬅️ ➡️ ↗️ ↘️ 🔄 ⏩ ⏪ ▶️ ⏸️ ⏺️ 🔺 🔻 🔶 🔷 ⬛ ⬜ 🟥 🟩',
    'Feiern': '🎉 🎊 🎁 🎈 🎂 🏆 🥇 🎯 🎬 📸 🎮 🎤 🎧 🍾 🥂',
    'Natur & Essen': '🌈 ☀️ 🌙 ⛅ ❄️ 🌊 🌸 🌴 🍀 🍕 🍔 🍟 🍩 ☕ 🍓 🐶 🐱 🦄 🐻 🦋',
  };

  L.init = () => {
    const nav = VE.$('#libTabs');
    nav.innerHTML = '';
    for (const [id, ic, label] of TABS) nav.append(h('button', { title: label, onclick: () => L.setTab(id), 'data-tab': id }, h('span.ic', ic), h('span.lb', label)));
    content = VE.$('#libContent');
    L.setTab(ui.libTab);
  };
  L.setTab = (id) => {
    ui.libTab = id;
    VE.$$('#libTabs button').forEach((b) => b.classList.toggle('active', b.getAttribute('data-tab') === id));
    L.render();
  };
  L.render = () => {
    if (!content) return;
    content.innerHTML = '';
    ({ brand: () => VE.brand.renderTab(content), media: mediaTab, audio: audioTab, text: textTab, sticker: stickerTab, effects: effectsTab, transitions: transTab, filters: filterTab })[ui.libTab]();
  };
  VE.on('media', () => { if (ui.libTab === 'media' || ui.libTab === 'audio') L.render(); });
  VE.on('restore', () => L.render());
  VE.on('select', () => { if (['effects', 'transitions', 'filters'].includes(ui.libTab)) L.render(); });

  const dragData = (d) => ({ draggable: true, ondragstart: (e) => { e.dataTransfer.setData('application/x-cutstudio', JSON.stringify(d)); e.dataTransfer.effectAllowed = 'copy'; } });
  const title = (t, ...extra) => h('div.lib-title', h('h4', t), ...extra);

  /* add any library item to the timeline */
  L.addItem = async (d, at = ui.playhead, trackId = null) => {
    let c = null;
    if (d.kind === 'brandStyle') return VE.brand.addStyle(d.id, at);
    if (d.kind === 'media') { c = VE.addMediaToTimeline(d.id, at, trackId, false); }
    else if (d.kind === 'text') {
      const p = L.TEXT_PRESETS[d.preset] || L.TEXT_PRESETS[0];
      c = VE.makeClip('text', { duration: 3, name: p.name });
      Object.assign(c.text, p.t);
      if (p.y) c.y = Math.round(S.project.height * p.y);
      if (p.effect) { c.effect = p.effect; c.effectAmount = 0.4; }
      if (p.animIn) c.animIn = { ...p.animIn };
      else c.animIn = { type: 'fade', duration: 0.4 };
      VE.placeClip(c, { at, trackId });
    } else if (d.kind === 'sticker') {
      c = VE.makeClip('sticker', { duration: 3, name: d.emoji });
      Object.assign(c.text, { content: d.emoji, size: 220, shadow: false, bold: false });
      c.animIn = { type: 'bounce', duration: 0.4 };
      VE.placeClip(c, { at, trackId });
    } else if (d.kind === 'color') {
      c = VE.makeClip('color', { duration: 5, color: d.color || '#1e88e5', name: 'Farbfläche' });
      VE.placeClip(c, { at, trackId, main: !trackId });
    } else if (d.kind === 'sfx') {
      let id = S.library.find((x) => { const m = VE.media.get(x); return m && m.sfx === d.id; });
      if (!id) {
        const f = await VE.makeSFX(d.id);
        const m = await VE.createMedia(f, f.name);
        m.sfx = d.id;
        S.library.push(m.id);
        VE.db.putMedia(m);
        id = m.id;
      }
      c = VE.addMediaToTimeline(id, at, trackId, false);
    }
    if (c) { VE.select(c.id); VE.commit(); }
    return c;
  };

  /* ---------- tabs ---------- */
  const mediaTab = () => {
    const items = S.library.map((id) => VE.media.get(id)).filter((m) => m && !m.sfx);
    const drop = h('div.dropzone', { onclick: () => VE.$('#fileInput').click() }, h('div.dz-ic', '⬆'), h('b', 'Medien importieren'), h('span', 'Videos, Bilder, Audio – klicken oder Dateien hierher ziehen'));
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); VE.importFiles(e.dataTransfer.files); });
    content.append(
      title('Medien', h('span.muted', items.length + ' Elemente')),
      drop,
      h('div.media-grid', items.map(mediaCard)),
      title('Weitere Quellen'),
      h('div.chip-row',
        ...['#000000', '#ffffff', '#1e88e5', '#e53935', '#43a047', '#fdd835', '#8e24aa'].map((col) =>
          h('button.color-chip', { style: { background: col }, title: 'Farbfläche hinzufügen', onclick: () => L.addItem({ kind: 'color', color: col }), ...dragData({ kind: 'color', color: col }) }))),
      h('p.hint', 'Doppelklick oder „+“ fügt ein Medium am Abspielkopf ein. Fehlende Medien (nach dem Öffnen einer Projektdatei) werden durch erneuten Import derselben Datei wieder verknüpft.'));
  };

  const mediaCard = (m) => {
    const dur = m.type === 'image' ? 'Bild' : VE.fmtShort(m.duration);
    const card = h('div.media-card' + (m.missing ? '.missing' : '') + (m.loading ? '.loading' : ''), {
      title: m.name,
      ondblclick: () => !m.missing && L.addItem({ kind: 'media', id: m.id }),
      ...(m.missing || m.loading ? {} : dragData({ kind: 'media', id: m.id })),
    },
    h('div.mc-thumb', m.thumbs && m.thumbs.length ? h('img', { src: m.thumbs[Math.floor(m.thumbs.length / 3)], draggable: false }) : h('span.mc-ic', m.type === 'audio' ? '♪' : m.type === 'image' ? '🖼' : '🎬'),
      h('span.mc-dur', m.loading ? '…' : m.missing ? 'fehlt' : dur),
      !m.missing && !m.loading ? h('button.mc-add', { title: 'Zur Zeitleiste hinzufügen', onclick: (e) => { e.stopPropagation(); L.addItem({ kind: 'media', id: m.id }); } }, '+') : null,
      h('button.mc-del', { title: 'Aus Projekt entfernen', onclick: (e) => { e.stopPropagation(); VE.removeMedia(m.id); } }, '✕')),
    h('div.mc-name', m.name));
    return card;
  };

  let previewAudio = null;
  const audioTab = () => {
    const items = S.library.map((id) => VE.media.get(id)).filter((m) => m && m.type === 'audio' && !m.sfx);
    content.append(
      title('Audio'),
      h('div.insp-btns',
        h('button.primary', { onclick: () => { const i = VE.$('#fileInput'); i.accept = 'audio/*'; i.click(); i.accept = 'video/*,audio/*,image/*'; } }, '⬆ Audio importieren'),
        h('button' + (ui.recording ? '.rec' : ''), { onclick: () => VE.actions.voiceover() }, ui.recording ? '■ Aufnahme stoppen' : '🎙 Voiceover aufnehmen')),
      items.length ? h('div.list', items.map((m) => h('div.list-item', { ...dragData({ kind: 'media', id: m.id }), ondblclick: () => L.addItem({ kind: 'media', id: m.id }) },
        h('span.li-ic', '♪'), h('span.li-name', m.name), h('span.muted', VE.fmtShort(m.duration)),
        h('button.small', { onclick: () => L.addItem({ kind: 'media', id: m.id }) }, '+')))) : null,
      title('Soundeffekte & Musik'),
      h('p.hint', 'Lizenzfreie, im Browser erzeugte Klänge.'),
      h('div.list', VE.SFX.map((s) => h('div.list-item', { ...dragData({ kind: 'sfx', id: s.id }), ondblclick: () => L.addItem({ kind: 'sfx', id: s.id }) },
        h('button.small.play', {
          title: 'Anhören',
          onclick: async (e) => {
            e.stopPropagation();
            if (previewAudio) { previewAudio.pause(); URL.revokeObjectURL(previewAudio.src); }
            const f = await VE.makeSFX(s.id);
            previewAudio = new Audio(URL.createObjectURL(f));
            previewAudio.play();
          },
        }, '▶'),
        h('span.li-name', s.name), h('span.muted', s.dur + ' s'),
        h('button.small', { onclick: () => L.addItem({ kind: 'sfx', id: s.id }) }, '+')))));
  };

  const textTab = () => {
    content.append(
      title('Text'),
      h('div.text-grid', L.TEXT_PRESETS.map((p, i) => {
        const T = { ...VE.textDefaults(), ...p.t };
        const st = {
          fontFamily: T.font, fontWeight: T.bold ? '700' : '400', fontStyle: T.italic ? 'italic' : 'normal', color: T.color,
          background: T.bgOpacity ? VE.rgba(T.bg, T.bgOpacity) : 'transparent', textTransform: T.upper ? 'uppercase' : 'none',
          WebkitTextStroke: T.strokeWidth ? `${Math.min(1, T.strokeWidth / 8)}px ${T.stroke}` : '', paintOrder: 'stroke fill', letterSpacing: T.letterSpacing / 4 + 'px',
          textShadow: T.shadow ? `0 0 8px ${T.shadowColor || '#000'}` : 'none',
        };
        return h('div.text-card', { ...dragData({ kind: 'text', preset: i }), onclick: () => L.addItem({ kind: 'text', preset: i }), title: 'Klicken zum Einfügen' },
          h('span.tc-sample', { style: st }, p.name === 'Standard' ? 'Text' : p.name));
      })),
      title('Untertitel'),
      h('div.insp-btns.col',
        h('button.primary', { onclick: () => VE.captions.auto() }, '✨ Automatische Untertitel (KI)'),
        h('button', { onclick: () => VE.$('#srtInput').click() }, '⬆ SRT/VTT importieren'),
        h('button', { onclick: () => VE.captions.exportSRT() }, '⬇ Untertitel als SRT exportieren')),
      h('p.hint', 'Die automatische Spracherkennung läuft vollständig im Browser (Whisper-Modell, wird beim ersten Mal einmalig geladen).'));
  };

  const stickerTab = () => {
    content.append(title('Sticker'));
    for (const [cat, list] of Object.entries(STICKERS)) {
      content.append(h('div.sub-title', cat), h('div.sticker-grid', list.split(' ').filter(Boolean).map((e) =>
        h('button.sticker', { ...dragData({ kind: 'sticker', emoji: e }), onclick: () => L.addItem({ kind: 'sticker', emoji: e }) }, e))));
    }
  };

  const needSel = (fn, visualOnly = true) => {
    const sel = VE.selectedClips().filter((c) => !visualOnly || VE.VISUAL.has(c.type));
    if (!sel.length) { VE.toast('Wähle zuerst einen Clip in der Zeitleiste aus.', 'warn'); return; }
    sel.forEach(fn);
    VE.requestRender();
    VE.commit();
    L.render();
  };
  const selHint = () => {
    const c = VE.selectedClip();
    return h('p.hint', c ? `Anwenden auf: ${c.name || c.type}` : 'Wähle einen Clip aus und klicke auf ein Element.');
  };

  const effectsTab = () => {
    const c = VE.selectedClip();
    content.append(title('Videoeffekte'), selHint(),
      h('div.fx-grid.lib', Object.entries(VE.EFFECTS).map(([k, f]) => h('button.fx-chip' + (c && c.effect === k ? '.active' : ''), {
        onclick: () => needSel((x) => { x.effect = k; if (k !== 'none' && !x.effectAmount) x.effectAmount = 0.5; }),
      }, h('span', f.icon), f.name))),
      title('Animationen (Einblenden)'),
      h('div.fx-grid.lib', Object.entries(VE.ANIMS).map(([k, l]) => h('button.fx-chip' + (c && c.animIn.type === k ? '.active' : ''), {
        onclick: () => needSel((x) => { x.animIn.type = k; }),
      }, l))),
      title('Animationen (Ausblenden)'),
      h('div.fx-grid.lib', Object.entries(VE.ANIMS).filter(([k]) => k !== 'typewriter').map(([k, l]) => h('button.fx-chip' + (c && c.animOut.type === k ? '.active' : ''), {
        onclick: () => needSel((x) => { x.animOut.type = k; }),
      }, l))));
  };

  const transTab = () => {
    const c = VE.selectedClip();
    content.append(title('Übergänge'),
      h('p.hint', 'Wähle den zweiten von zwei aneinander liegenden Clips (oder klicke auf „+“ am Schnitt in der Zeitleiste) und dann einen Übergang.'),
      h('div.fx-grid.lib', Object.entries(VE.TRANSITIONS).map(([k, l]) => h('button.fx-chip.trans' + (c && c.transition.type === k ? '.active' : ''), {
        onclick: () => needSel((x) => {
          const cs = VE.trackClips(x.trackId), prev = cs[cs.indexOf(x) - 1];
          if (!prev || Math.abs(prev.start + prev.duration - x.start) > 0.02) { VE.toast('Kein direkt angrenzender Clip davor – Übergang wird wirksam, sobald die Clips aneinander liegen.', 'warn'); }
          x.transition.type = k;
        }),
      }, h('span.trans-ic.t-' + k), l))));
  };

  const filterTab = () => {
    const c = VE.selectedClip();
    content.append(title('Filter'), selHint(),
      h('div.filter-grid.lib', Object.entries(VE.FILTERS).map(([k, f]) => h('button.filter-chip' + (c && c.filter === k ? '.active' : ''), {
        onclick: () => needSel((x) => { x.filter = k; x.filterAmount = x.filterAmount || 1; }),
      }, h('span.filter-swatch.big', { style: { filter: f.css(1) || 'none' } }), f.name))));
  };
})();
