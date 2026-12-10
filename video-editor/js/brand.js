'use strict';
/* Brand kit: colours, fonts, text styles, logos and templates of a corporate design.
   Built in: HUND SCHWEIZ – CD 2027 («Editorial Modern»). */
(() => {
  const S = VE.state, h = VE.h;
  const B = (VE.brand = {});

  const pref = (k, d) => { try { const v = localStorage.getItem('cutstudio.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } };
  const savePref = (k, v) => { try { localStorage.setItem('cutstudio.' + k, JSON.stringify(v)); return true; } catch { return false; } };

  /* ---------- kit data (from the design system «HUND SCHWEIZ – CD 2027», tokens v5) ---------- */
  const D = 'Schibsted Grotesk', SANS = 'Inter', SERIF = 'Newsreader';
  B.KITS = {
    'hund-schweiz': {
      id: 'hund-schweiz',
      name: 'HUND SCHWEIZ – CD 2027',
      claim: 'Farbfläche, fetter Titel, ein runder Button.',
      url: 'hundschweiz.ch',
      colors: [
        { id: 'gold', name: 'Gold', hex: '#d69900', use: 'Markenfarbe, mind. 1× pro Ansicht. Text darauf: Ink' },
        { id: 'gold-deep', name: 'Gold dunkel', hex: '#8a6300', use: 'Kleiner Gold-Text auf Hell' },
        { id: 'gold-light', name: 'Gold hell', hex: '#e8b53a', use: 'Kleiner Gold-Text auf Night' },
        { id: 'night', name: 'Night', hex: '#141414', use: 'Einzige dunkle Fläche. Text darauf: Weiss' },
        { id: 'ink', name: 'Ink', hex: '#111111', use: 'Titel, Text auf Gold und Sand' },
        { id: 'text', name: 'Text', hex: '#3d3d3d', use: 'Fliesstext auf Hell' },
        { id: 'sand', name: 'Sand', hex: '#e9e2d3', use: 'Warme helle Fläche' },
        { id: 'paper', name: 'Paper', hex: '#f4f1ea', use: 'Off-White, ruhige Zwischenfläche' },
        { id: 'stone', name: 'Stone', hex: '#d6cfc0', use: 'Fläche hinter Freistellern – nie für Text' },
        { id: 'surface', name: 'Weiss', hex: '#ffffff', use: 'Grundfläche, Text auf Night' },
        { id: 'swiss-red', name: 'Swiss Red', hex: '#ed1e24', use: 'Nur Logo-Kreuz – nie Fläche oder Text' },
      ],
      fonts: [
        { family: D, role: 'Titel & Display', weights: '700 / 800', sample: 'Spürnasen am Berg.' },
        { family: SANS, role: 'Text, Kicker, Bauchbinde, Untertitel', weights: '400 / 500 / 600', sample: 'Eine Reportage über Lawinenhunde' },
        { family: SERIF, role: 'Nur Zitate, kursiv', weights: '400 kursiv', sample: '«Ein Hund lernt ein Leben lang.»', italic: true },
      ],
      logos: [
        { id: 'color', name: 'Farbe', hint: 'auf Weiss, Paper, Sand' },
        { id: 'white', name: 'Weiss', hint: 'auf Night und Fotos' },
        { id: 'black', name: 'Schwarz', hint: 'auf Gold' },
      ],
      rules: [
        'Pro Ansicht höchstens eine kräftige Fläche (Gold oder Night), Gold kommt mindestens einmal vor.',
        'Bewährte Paare: Gold + Paper, Night + Sand, Night + Gold. Auf Gold und Sand Text in Ink, auf Night in Weiss.',
        'Keine Schatten, keine Verläufe, keine Glitches oder Zooms – Flächen wischen 400 ms, Text folgt 100 ms später.',
        'Bauchbinden eckig, Buttons und Karten 20 px gerundet. Akzentstrich um −6° gekippt.',
        'Swiss Red nur im Logo-Kreuz. Schweizer Schreibweise: ss, « », 1\'250.',
      ],
    },
  };
  const C = (id) => (B.kit() ? (B.kit().colors.find((c) => c.id === id) || {}).hex : null) || '#000000';

  B.activeId = () => pref('brandKit', 'hund-schweiz');
  B.kit = () => B.KITS[B.activeId()] || null;
  B.setActive = (id) => { savePref('brandKit', id); VE.emit('brand'); };
  B.colors = () => (B.kit() ? B.kit().colors : []);
  B.FONTS = [D, SANS, SERIF];

  /* fonts ship with the editor (fonts/*.woff2, SIL OFL) – wait for them before measuring text */
  B.fontsReady = () => Promise.all([
    `800 40px "${D}"`, `700 40px "${D}"`, `400 40px "${SANS}"`, `600 40px "${SANS}"`, `italic 400 40px "${SERIF}"`,
  ].map((f) => document.fonts.load(f).catch(() => null)));
  if (document.fonts) document.fonts.addEventListener('loadingdone', () => { VE.render.fontEpoch = (VE.render.fontEpoch || 0) + 1; VE.requestRender(); });

  /* ---------- text styles ---------- */
  /* sizes are the video tokens for 1920 × 1080; they scale with the short side of the project */
  const k = () => Math.min(S.project.width, S.project.height) / 1080;
  const base = { shadow: false, strokeWidth: 0, bold: false, italic: false, upper: false, underline: false, bgOpacity: 0, radius: 0, accent: '' };
  B.STYLES = [
    { id: 'title', name: 'Video-Titel', hint: 'Schibsted 800 · Weiss', t: () => ({ font: D, weight: 800, size: 132, lineHeight: 0.92, ls: -0.04, color: C('surface'), content: 'Spürnasen am Berg.', align: 'left' }) },
    { id: 'title-gold', name: 'Titel auf Gold', hint: 'Ink auf Gold-Fläche', t: () => ({ font: D, weight: 800, size: 110, lineHeight: 0.95, ls: -0.04, color: C('ink'), bg: C('gold'), bgOpacity: 1, content: 'Die ersten zwölf Wochen.', align: 'left' }) },
    { id: 'subtitle', name: 'Unterzeile', hint: 'Inter 400 · 40 px', t: () => ({ font: SANS, weight: 400, size: 40, lineHeight: 1.3, color: C('surface'), content: 'Eine Reportage über Lawinenhunde', align: 'left' }) },
    { id: 'kicker', name: 'Kicker', hint: 'VERSALIEN mit Akzentstrich', t: () => ({ font: SANS, weight: 600, size: 24, lineHeight: 1.2, ls: 0.16, upper: true, color: C('gold-light'), accent: C('gold'), content: 'Hunde im Einsatz', align: 'left' }) },
    { id: 'captions', name: 'Untertitel', hint: 'Weiss auf 60 % Night', y: () => (portrait() ? 1480 / 1920 - 0.5 : 0.38), t: () => ({ font: SANS, weight: 500, size: 42, lineHeight: 1.3, color: C('surface'), bg: C('night'), bgOpacity: 0.6, content: 'Ruhe muss ein Hund zuerst lernen.', align: 'center' }) },
    { id: 'quote', name: 'Zitat', hint: 'Newsreader kursiv auf Sand', t: () => ({ font: SERIF, weight: 400, italic: true, size: 64, lineHeight: 1.25, color: C('ink'), bg: C('sand'), bgOpacity: 1, radius: 0.22, content: '«Ein Hund lernt ein Leben lang –\nwir auch.»', align: 'left' }) },
    { id: 'sticker', name: 'Sticker «Neu!»', hint: 'um −6° gedreht', rot: -6, t: () => ({ font: D, weight: 800, size: 54, lineHeight: 1, ls: -0.02, color: C('ink'), bg: C('gold'), bgOpacity: 1, radius: 0.45, content: 'Neu!', align: 'center' }) },
    { id: 'button', name: 'Button', hint: 'Pill, Inter 600', t: () => ({ font: SANS, weight: 600, size: 34, lineHeight: 1, color: C('surface'), bg: C('ink'), bgOpacity: 1, radius: 1, content: 'Jetzt lesen', align: 'center' }) },
  ];
  B.styleText = (st) => {
    const t = st.t(), s = k();
    const out = { ...VE.textDefaults(), ...base, ...t, size: Math.round(t.size * s) };
    out.letterSpacing = VE.round((t.ls || 0) * out.size, 1);
    delete out.ls;
    return out;
  };

  /* measure a text clip at project scale */
  const measure = (c) => { const r = VE.render.renderText(c, 1); return { w: r.w, h: r.h }; };
  const anim = (type, duration = 0.4) => ({ type, duration });

  B.addStyle = async (id, at = VE.ui.playhead) => {
    const st = B.STYLES.find((x) => x.id === id);
    if (!st) return null;
    await B.fontsReady();
    const c = VE.makeClip('text', { duration: 4, name: st.name });
    c.text = B.styleText(st);
    if (st.y) c.y = Math.round(S.project.height * st.y());
    if (st.rot) c.rotation = st.rot;
    c.animIn = anim(id === 'sticker' ? 'zoom-in' : id === 'captions' ? 'fade' : 'slide-right', id === 'captions' ? 0.2 : 0.4);
    if (c.text.align === 'left') { const m = measure(c); c.x = Math.round(-S.project.width / 2 + safeX() + m.w / 2); }
    VE.placeClip(c, { at });
    VE.select(c.id);
    VE.commit();
    return c;
  };

  /* safe margins: video-safe-action 5 % (16:9); Reels: 64 px left, text between y 250 and y 1600 */
  const portrait = () => S.project.height > S.project.width;
  const safeX = () => (portrait() ? 64 / 1080 * S.project.width : 0.05 * S.project.width);
  const safeBottom = () => (portrait() ? (1 - 1600 / 1920) * S.project.height + 24 * k() : 120 / 1080 * S.project.height);

  /* ---------- logos (stored in this browser) ---------- */
  B.logos = () => pref('brandLogos.' + B.activeId(), {});
  B.setLogo = async (slot, file) => {
    if (!file) return;
    if (!/^image\//.test(file.type)) { VE.toast('Bitte eine Bilddatei (PNG oder SVG) wählen.', 'warn'); return; }
    if (file.size > 1.5e6) { VE.toast('Logo ist zu gross (max. 1,5 MB). Bitte als PNG oder SVG exportieren.', 'warn'); return; }
    const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
    const all = B.logos();
    all[slot] = { url, name: file.name };
    if (!savePref('brandLogos.' + B.activeId(), all)) { VE.toast('Logo konnte nicht gespeichert werden (Speicher voll).', 'error'); return; }
    VE.toast('Logo hinterlegt: ' + file.name);
    VE.emit('brand');
  };
  B.removeLogo = (slot) => { const all = B.logos(); delete all[slot]; savePref('brandLogos.' + B.activeId(), all); VE.emit('brand'); };
  B.pickLogo = (slot) => {
    const i = h('input', { type: 'file', accept: 'image/png,image/svg+xml,image/webp,image/jpeg' });
    i.addEventListener('change', () => B.setLogo(slot, i.files[0]));
    i.click();
  };

  /* get (or create) the project media item for a stored logo */
  const logoMedia = async (slot) => {
    const L = B.logos()[slot];
    if (!L) return null;
    const tag = B.activeId() + ':' + slot + ':' + L.url.length;
    let m = S.library.map((id) => VE.media.get(id)).find((x) => x && x.brandLogo === tag && !x.missing);
    if (m) return m;
    const [head, b64] = L.url.split(',');
    const bin = atob(b64), arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const blob = new Blob([arr], { type: (head.match(/data:([^;]+)/) || [])[1] || 'image/png' });
    m = await VE.createMedia(blob, L.name || 'Logo ' + slot);
    m.brandLogo = tag;
    m.generated = true;
    S.library.push(m.id);
    VE.db.putMedia(m);
    VE.emit('media');
    return m;
  };
  /* best logo version for a background: dark → white, gold → black, else colour */
  const logoSlotFor = (bg) => {
    const have = B.logos();
    const order = bg === 'dark' ? ['white', 'color', 'black'] : bg === 'gold' ? ['black', 'color', 'white'] : ['color', 'black', 'white'];
    return order.find((s) => have[s]) || null;
  };

  /* place a logo; pos 'corner' (top left, safe margin) or 'center' */
  B.addLogo = async ({ slot, bg = 'light', pos = 'corner', at = VE.ui.playhead, duration = 5, commit = true } = {}) => {
    slot = slot || logoSlotFor(bg);
    if (!slot) { VE.toast('Noch kein Logo hinterlegt – im Tab «Marke» unter Logos hochladen.', 'warn', 4500); return null; }
    const m = await logoMedia(slot);
    if (!m || !m.ready) return null;
    const P = S.project, W = P.width, H = P.height;
    const c = VE.makeClip('image', { mediaId: m.id, duration, name: 'Logo ' + slot });
    c.fit = 'contain';
    const fitK = Math.min(W / m.width, H / m.height);
    const targetW = Math.min(W, H) * (pos === 'center' ? 0.6 : portrait() ? 0.3 : 0.2);
    c.scale = VE.round(targetW / (m.width * fitK), 4);
    const tw = m.width * fitK * c.scale, th = m.height * fitK * c.scale;
    if (pos === 'corner') {
      const mx = portrait() ? 64 / 1080 * W : 0.05 * W, my = portrait() ? 64 / 1080 * W : 0.05 * H;
      c.x = Math.round(-W / 2 + mx + tw / 2);
      c.y = Math.round(-H / 2 + my + th / 2);
    }
    c.animIn = anim('fade', 0.3);
    VE.placeClip(c, { at });
    if (commit) { VE.select(c.id); VE.commit(); }
    return c;
  };

  /* ---------- templates ---------- */
  const textClip = (st, over, at, duration) => {
    const c = VE.makeClip('text', { duration, name: st.name });
    c.text = { ...B.styleText(st), ...over };
    c.start = at;
    return c;
  };
  const style = (id) => B.STYLES.find((x) => x.id === id);

  /* lower third: name on gold, role on night – two square bars, bottom left */
  B.lowerThird = async (name = 'Anna Müller', role = 'Ausbildnerin Nationales Hundehalter Brevet', at = VE.ui.playhead) => {
    await B.fontsReady();
    const W = S.project.width, H = S.project.height, s = k();
    const n = textClip({ name: 'Bauchbinde Name', t: () => ({}) }, { font: D, weight: 800, size: Math.round(46 * s), lineHeight: 1.05, letterSpacing: VE.round(-0.02 * 46 * s, 1), color: C('ink'), bg: C('gold'), bgOpacity: 1, radius: 0, content: name, align: 'left' }, at, 5);
    const r = textClip({ name: 'Bauchbinde Funktion', t: () => ({}) }, { font: SANS, weight: 500, size: Math.round(28 * s), lineHeight: 1.2, color: C('surface'), bg: C('night'), bgOpacity: 1, radius: 0, content: role, align: 'left' }, at + 0.1, 4.9);
    const mn = measure(n), mr = measure(r);
    const x0 = -W / 2 + safeX(), yb = H / 2 - safeBottom();
    r.x = Math.round(x0 + mr.w / 2); r.y = Math.round(yb - mr.h / 2);
    n.x = Math.round(x0 + mn.w / 2); n.y = Math.round(yb - mr.h - mn.h / 2);
    n.animIn = anim('slide-right', 0.4); r.animIn = anim('slide-right', 0.4);
    n.animOut = anim('fade', 0.3); r.animOut = anim('fade', 0.3);
    VE.placeClip(r, { at: r.start });
    VE.placeClip(n, { at: n.start });
    VE.select(n.id);
    VE.commit();
    return [n, r];
  };

  /* intro (3 s): gold wipes in from the left, logo appears */
  B.intro = async (at = VE.ui.playhead) => {
    await B.fontsReady();
    const bgc = VE.makeClip('color', { duration: 3, color: C('gold'), name: 'Intro Gold' });
    bgc.animIn = anim('slide-right', 0.4);
    VE.placeClip(bgc, { at, main: true });
    const logo = await B.addLogo({ bg: 'gold', pos: 'center', at: bgc.start + 0.4, duration: 2.6, commit: false });
    if (!logo) {
      const t = textClip(style('title'), { content: 'HUND SCHWEIZ', color: C('ink'), align: 'center' }, bgc.start + 0.5, 2.5);
      t.animIn = anim('fade', 0.3);
      VE.placeClip(t, { at: t.start });
    }
    VE.select(bgc.id);
    VE.commit();
  };

  /* outro (5 s): night, logo, «hundschweiz.ch», accent stroke in gold */
  B.outro = async (at = VE.ui.playhead) => {
    await B.fontsReady();
    const kit = B.kit();
    const H = S.project.height;
    const bgc = VE.makeClip('color', { duration: 5, color: C('night'), name: 'Outro Night' });
    bgc.animIn = anim('slide-right', 0.4);
    VE.placeClip(bgc, { at, main: true });
    const logo = await B.addLogo({ bg: 'dark', pos: 'center', at: bgc.start + 0.4, duration: 4.6, commit: false });
    if (logo) logo.y = Math.round(-H * 0.06);
    else {
      const t = textClip(style('title'), { content: 'HUND SCHWEIZ', align: 'center' }, bgc.start + 0.4, 4.6);
      t.y = Math.round(-H * 0.06); t.animIn = anim('fade', 0.3);
      VE.placeClip(t, { at: t.start });
    }
    const u = textClip(style('kicker'), { content: kit ? kit.url : '', upper: false, size: Math.round(40 * k()), letterSpacing: VE.round(0.04 * 40 * k(), 1), color: C('surface'), align: 'left' }, bgc.start + 0.5, 4.5);
    u.text.align = 'center';
    u.y = Math.round(H * 0.12);
    u.animIn = anim('fade', 0.3);
    VE.placeClip(u, { at: u.start });
    VE.select(bgc.id);
    VE.commit();
  };

  /* title card: kicker + title + subtitle on night, left aligned */
  B.titleCard = async (at = VE.ui.playhead) => {
    await B.fontsReady();
    const H = S.project.height, W = S.project.width;
    const bgc = VE.makeClip('color', { duration: 5, color: C('night'), name: 'Titelkarte Night' });
    bgc.animIn = anim('slide-right', 0.4);
    VE.placeClip(bgc, { at, main: true });
    const kk = textClip(style('kicker'), {}, bgc.start + 0.4, 4.6);
    const tt = textClip(style('title'), { content: portrait() ? 'Spürnasen\nam Berg.' : 'Spürnasen am Berg.' }, bgc.start + 0.5, 4.5);
    const ss = textClip(style('subtitle'), {}, bgc.start + 0.6, 4.4);
    const ms = [kk, tt, ss].map(measure);
    const total = ms[0].h + ms[1].h + ms[2].h;
    let y = -total / 2;
    [kk, tt, ss].forEach((c, i) => {
      c.x = Math.round(-W / 2 + (portrait() ? safeX() : 0.1 * W) + ms[i].w / 2);
      c.y = Math.round(y + ms[i].h / 2);
      y += ms[i].h;
      c.animIn = anim('slide-right', 0.4);
      VE.placeClip(c, { at: c.start });
    });
    VE.select(tt.id);
    VE.commit();
  };

  B.TEMPLATES = [
    { id: 'intro', name: 'Intro (3 s)', hint: 'Gold wischt ein, Logo erscheint', run: () => B.intro() },
    { id: 'title', name: 'Titelkarte', hint: 'Kicker, Titel, Unterzeile auf Night', run: () => B.titleCard() },
    { id: 'lower', name: 'Bauchbinde', hint: 'Name auf Gold, Funktion auf Night', run: () => B.lowerThird() },
    { id: 'outro', name: 'Outro (5 s)', hint: 'Night, Logo, hundschweiz.ch', run: () => B.outro() },
  ];

  /* ---------- library tab ---------- */
  const dragData = (d) => ({ draggable: true, ondragstart: (e) => { e.dataTransfer.setData('application/x-cutstudio', JSON.stringify(d)); e.dataTransfer.effectAllowed = 'copy'; } });
  B.renderTab = (content) => {
    const kit = B.kit();
    const kitSel = h('select', [h('option', { value: 'none' }, 'Kein Markenkit'), ...Object.values(B.KITS).map((x) => h('option', { value: x.id }, x.name))]);
    kitSel.value = kit ? kit.id : 'none';
    kitSel.addEventListener('change', () => B.setActive(kitSel.value));
    content.append(h('div.lib-title', h('h4', 'Markenkit')), h('div.brand-kit-sel', kitSel));
    if (!kit) { content.append(h('p.hint', 'Mit einem aktiven Markenkit erscheinen die Markenfarben in allen Farbfeldern und die Textstile hier im Tab.')); return; }
    content.append(h('p.brand-claim', kit.claim));

    /* colours */
    content.append(h('div.lib-title', h('h4', 'Farben'), h('span.muted', 'Klick = Farbfläche')),
      h('div.brand-colors', kit.colors.map((c) => h('button.brand-color', {
        title: `${c.name} ${c.hex}\n${c.use}\nKlick: Farbfläche hinzufügen · Rechtsklick: Hex kopieren`,
        onclick: () => VE.library.addItem({ kind: 'color', color: c.hex }),
        oncontextmenu: (e) => { e.preventDefault(); navigator.clipboard && navigator.clipboard.writeText(c.hex).then(() => VE.toast(c.hex + ' kopiert'), () => {}); },
        ...dragData({ kind: 'color', color: c.hex }),
      }, h('span.bc-sw', { style: { background: c.hex } }), h('span.bc-name', c.name), h('span.bc-hex', c.hex)))));

    /* fonts */
    content.append(h('div.lib-title', h('h4', 'Schriften')),
      h('div.brand-fonts', kit.fonts.map((f) => h('div.brand-font',
        h('div.bf-sample', { style: { fontFamily: `"${f.family}"`, fontWeight: f.family === D ? 800 : 400, fontStyle: f.italic ? 'italic' : 'normal' } }, f.sample),
        h('div.bf-meta', h('b', f.family), ' · ', f.weights, h('br'), h('span.muted', f.role))))));

    /* text styles */
    content.append(h('div.lib-title', h('h4', 'Textstile')),
      h('div.text-grid.brand-styles', B.STYLES.map((st) => {
        const T = B.styleText(st);
        const sample = h('span', {
          style: {
            fontFamily: `"${T.font}"`, fontWeight: String(T.weight || (T.bold ? 700 : 400)), fontStyle: T.italic ? 'italic' : 'normal', color: T.color,
            background: T.bgOpacity ? VE.rgba(T.bg, T.bgOpacity) : 'transparent', padding: T.bgOpacity ? '2px 7px' : '0',
            borderRadius: T.radius >= 1 ? '99px' : T.radius ? '6px' : '0', textTransform: T.upper ? 'uppercase' : 'none',
            letterSpacing: T.upper ? '.12em' : '0', display: 'inline-block', transform: st.rot ? `rotate(${st.rot}deg)` : '',
          },
        }, T.accent ? h('i.bs-stroke', { style: { background: T.accent } }) : null, st.id === 'quote' ? '«Zitat»' : st.id === 'kicker' ? 'Kicker' : st.id === 'captions' ? 'Untertitel' : st.id === 'button' ? 'Button' : st.id === 'sticker' ? 'Neu!' : st.name);
        return h('button.text-preset.brand-style', { title: st.hint, onclick: () => B.addStyle(st.id), ...dragData({ kind: 'brandStyle', id: st.id }) },
          h('div.bs-prev', { style: { background: /^#(ffffff|e8b53a)$/i.test(T.color) || T.color === C('surface') ? C('night') : C('paper') } }, sample),
          h('small', st.name));
      })));

    /* templates */
    content.append(h('div.lib-title', h('h4', 'Vorlagen')),
      h('div.list', B.TEMPLATES.map((tp) => h('div.list-item.brand-tpl', { onclick: () => tp.run(), title: 'Am Abspielkopf einfügen' },
        h('span.li-ic', '▣'), h('span.li-name', tp.name, h('br'), h('small.muted', tp.hint)), h('span.muted', '+')))));

    /* logos */
    const have = B.logos();
    content.append(h('div.lib-title', h('h4', 'Logos'), h('span.muted', 'in diesem Browser gespeichert')),
      h('div.brand-logos', kit.logos.map((l) => {
        const L = have[l.id];
        return h('div.brand-logo' + (L ? '' : '.empty'),
          h('div.bl-prev', { style: { background: l.id === 'white' ? C('night') : l.id === 'black' ? C('gold') : C('paper') } },
            L ? h('img', { src: L.url, alt: 'Logo ' + l.name, draggable: false }) : h('span.muted', 'leer')),
          h('div.bl-meta', h('b', l.name), h('small.muted', l.hint)),
          h('div.bl-btns',
            L ? h('button.primary', { onclick: () => B.addLogo({ slot: l.id }) }, 'Einfügen') : null,
            h('button', { onclick: () => B.pickLogo(l.id) }, L ? 'Ersetzen' : 'Hochladen'),
            L ? h('button', { title: 'Logo entfernen', onclick: () => B.removeLogo(l.id) }, '✕') : null));
      })),
      h('p.hint', 'Logo-Dateien (PNG mit transparentem Hintergrund oder SVG) einmal hochladen – Intro, Outro und «Einfügen» setzen dann automatisch die passende Version mit Schutzabstand.'));

    /* rules */
    content.append(h('div.lib-title', h('h4', 'Regeln')), h('ul.brand-rules', kit.rules.map((r) => h('li', r))));
  };

  VE.on('brand', () => { if (VE.ui.libTab === 'brand') VE.library.render(); if (VE.inspector) VE.inspector.render(); });
})();
