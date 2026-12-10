/* Mmaah Plakat Editor (Sorry Serie). Ohne Parameter: Übersicht. Mit ?a=p01: Editor für dieses Plakat. Kern aus Projekt 152. */
(function () {
  'use strict';
  const MA = window.MmaahAnpassen;
  const $ = s => document.querySelector(s);
  const SPEICHER = 'mmaah-edit:';
  const HTML2IMG = 'vendor/html-to-image-1.11.13.js';
  const KEYS = ['x', 'y', 'skala', 'dreh', 'schrift', 'deck'];

  let assets = [];
  let asset = null, doc = null, win = null, liste = [], nachId = new Map(), nachEl = new Map();
  let zustand = {};            // id -> Werte (nur geänderte)
  let gewaehlt = null;         // id
  let skala = 1, zoom100 = false, linienAn = false, grund = 0;
  const GRUENDE = [['karo', 'Karo'], ['dunkel', 'Dunkel'], ['hell', 'Hell']];
  let verlauf = [], zukunft = [], letzteGruppe = null, letzteZeit = 0;

  // ---------- Hilfen ----------
  function melden(text) {
    const s = $('#status');
    s.textContent = text; s.classList.add('an');
    clearTimeout(melden.t); melden.t = setTimeout(() => s.classList.remove('an'), 2600);
  }
  function runden(v, n = 2) { return Math.round(v * 10 ** n) / 10 ** n; }
  function istStandard(w) {
    return !w || Object.keys(MA.STANDARD).every(k => (w[k] ?? MA.STANDARD[k]) === MA.STANDARD[k]);
  }
  function werteVon(id) { return Object.assign({}, MA.STANDARD, zustand[id] || {}); }
  function herunterladen(name, blobOderUrl) {
    const a = document.createElement('a');
    const url = typeof blobOderUrl === 'string' ? blobOderUrl : URL.createObjectURL(blobOderUrl);
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    if (typeof blobOderUrl !== 'string') setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  function dateiname() { return `${asset.version}_${asset.name}`; }

  // ---------- Start ----------
  fetch('assets.json', { cache: 'no-store' }).then(r => r.json()).then(d => {
    assets = d.assets;
    const a = new URLSearchParams(location.search).get('a');
    if (a) editorStarten(a); else uebersicht();
  }).catch(() => {
    document.body.insertAdjacentHTML('beforeend', '<p class="hinweis" style="margin:40px">assets.json fehlt. Bitte <code>python3.14 -I tools/editor_bauen.py</code> laufen lassen.</p>');
  });

  // ---------- Übersicht ----------
  function uebersicht() {
    $('#uebersicht').hidden = false;
    document.title = 'Plakat Editor · Mmaah Sorry Kampagne';
    const namen = { v1: 'Variante 1 · Klassisch', v2: 'Variante 2 · Food in Szene', v3: 'Variante 3 · Der Trennungsbrief' };
    const gruppen = {};
    assets.forEach(a => (gruppen[a.version] = gruppen[a.version] || []).push(a));
    $('#ue-liste').innerHTML = Object.entries(gruppen).map(([v, l]) => `
      <section class="version" aria-labelledby="h-${v}">
        <h2 id="h-${v}">${namen[v] || v}<small>${l.length} Plakate</small></h2>
        <ul class="raster">${l.map(a => {
          const gespeichert = localStorage.getItem(SPEICHER + a.id);
          const n = gespeichert ? (JSON.parse(gespeichert).elemente || []).length : 0;
          return `<li><a class="kachel" href="?a=${encodeURIComponent(a.id).replace('%2F', '/')}">
            <span class="bild">${a.vorschau ? `<img src="${a.vorschau}" alt="" loading="lazy">` : ''}</span>
            <span class="txt"><b>${a.titel}</b><span>${a.untertitel || ''}</span>
            ${n ? `<span class="geaendert">${n} geändert</span>` : ''}</span></a></li>`;
        }).join('')}</ul>
      </section>`).join('');
  }

  // ---------- Editor ----------
  function editorStarten(id) {
    asset = assets.find(a => a.id === id);
    if (!asset) { uebersicht(); melden('Plakat nicht gefunden: ' + id); return; }
    $('#editor').hidden = false;
    document.title = `${asset.titel} · Plakat Editor`;
    $('#ed-titel').textContent = asset.titel;
    $('#ed-meta').textContent = `${asset.untertitel} · A1 Hochformat`;
    const f = $('#vorschau');
    f.style.width = asset.breite + 'px'; f.style.height = asset.hoehe + 'px';
    f.addEventListener('load', vorschauGeladen, { once: true });
    f.src = asset.html;
    reglerVorbereiten();
    knoepfeVerbinden();
    rahmenGroesse();
    new ResizeObserver(rahmenGroesse).observe($('#scroll'));
  }

  function vorschauGeladen() {
    win = $('#vorschau').contentWindow; doc = win.document;
    const fertig = () => doc.body && doc.body.dataset.fertig;
    const warten = (n = 0) => {
      if (fertig() || n > 200) return los();
      setTimeout(() => warten(n + 1), 50);
    };
    warten();
  }

  function los() {
    const st = doc.createElement('style');
    st.id = 'mm-edit';
    st.textContent = 'html,body{overflow:hidden} .art,.art *{user-select:none;-webkit-user-drag:none}';
    doc.head.appendChild(st);
    liste = MA.elemente(doc);
    nachId = new Map(liste.map(e => [e.id, e]));
    nachEl = new Map(liste.map(e => [e.el, e]));
    laden();
    listeZeichnen();
    vorschauEreignisse();
    linienZeichnen();
    $('#laden').hidden = true;
    rahmenGroesse();
    melden(`${liste.length} Elemente gefunden`);
  }

  // ---------- Speichern ----------
  function exportDaten() {
    return {
      format: 'mmaah-anpassung', version: 1, asset: asset.id,
      breite: asset.breite, hoehe: asset.hoehe, gespeichert: new Date().toISOString(),
      elemente: Object.entries(zustand).filter(([, w]) => !istStandard(w)).map(([id, w]) => ({
        id, name: nachId.get(id) ? nachId.get(id).name : (w._name || ''),
        werte: Object.fromEntries(Object.keys(MA.STANDARD).map(k => [k, w[k] ?? MA.STANDARD[k]]))
      }))
    };
  }
  function sichern() {
    const d = exportDaten();
    if (d.elemente.length) localStorage.setItem(SPEICHER + asset.id, JSON.stringify(d));
    else localStorage.removeItem(SPEICHER + asset.id);
  }
  function laden() {
    const roh = localStorage.getItem(SPEICHER + asset.id);
    if (roh) uebernehmen(JSON.parse(roh), false);
  }
  function uebernehmen(daten, imVerlauf = true) {
    if (imVerlauf) merken(null);
    alleZuruecksetzen(false);
    // gleiche Zuordnung wie im Render Skript (Id, sonst Kurzname)
    const bericht = MA.anwenden(doc, daten);
    zustand = bericht.werte;
    if (bericht.fehlt.length) melden(`${bericht.fehlt.length} Elemente nicht gefunden: ${bericht.fehlt.join(', ')}`);
    return bericht;
  }

  // ---------- Verlauf ----------
  function merken(gruppe) {
    const jetzt = Date.now();
    if (gruppe && gruppe === letzteGruppe && jetzt - letzteZeit < 900) { letzteZeit = jetzt; return; }
    verlauf.push(JSON.stringify(zustand)); if (verlauf.length > 200) verlauf.shift();
    zukunft = []; letzteGruppe = gruppe; letzteZeit = jetzt;
    verlaufKnoepfe();
  }
  function zustandSetzen(json) {
    const neu = JSON.parse(json);
    liste.forEach(e => { if (zustand[e.id] || neu[e.id]) MA.setze(e, neu[e.id]); });
    zustand = neu; sichern(); listeZeichnen(); felderFuellen(); wahlZeichnen();
  }
  function rueckgaengig() {
    if (!verlauf.length) return;
    zukunft.push(JSON.stringify(zustand)); zustandSetzen(verlauf.pop()); letzteGruppe = null; verlaufKnoepfe(); melden('Rückgängig');
  }
  function wiederholen() {
    if (!zukunft.length) return;
    verlauf.push(JSON.stringify(zustand)); zustandSetzen(zukunft.pop()); letzteGruppe = null; verlaufKnoepfe(); melden('Wiederholt');
  }
  function verlaufKnoepfe() { $('#b-undo').disabled = !verlauf.length; $('#b-redo').disabled = !zukunft.length; }

  // ---------- Werte ändern ----------
  function aendern(id, patch, gruppe) {
    const e = nachId.get(id); if (!e) return;
    merken(gruppe || null);
    const w = Object.assign(werteVon(id), patch);
    if (istStandard(w)) delete zustand[id]; else zustand[id] = w;
    MA.setze(e, w);
    sichern(); felderFuellen(); wahlZeichnen(); listeEintrag(id);
  }

  function alleZuruecksetzen(imVerlauf = true) {
    if (imVerlauf) merken(null);
    liste.forEach(e => { if (zustand[e.id]) MA.setze(e, null); });
    zustand = {};
    if (imVerlauf) { sichern(); listeZeichnen(); felderFuellen(); wahlZeichnen(); }
  }

  // ---------- Liste ----------
  function listeZeichnen() {
    $('#liste').innerHTML = liste.map(e => `<li><button type="button" data-id="${e.id}" style="padding-left:${8 + e.tiefe * 16}px"
      aria-current="${e.id === gewaehlt}">${eintragHtml(e)}</button></li>`).join('');
  }
  function eintragHtml(e) {
    const w = zustand[e.id];
    const aus = w && w.sichtbar === false;
    return `<span class="nr">${e.id.replace(/^e/, '')}</span><span class="nm${aus ? ' aus' : ''}">${e.name.replace(/</g, '&lt;')}</span>${w ? '<span class="punkt" aria-hidden="true"></span><span class="unsichtbar">geändert</span>' : ''}`;
  }
  function listeEintrag(id) {
    const b = $(`#liste button[data-id="${CSS.escape(id)}"]`);
    if (b) b.innerHTML = eintragHtml(nachId.get(id));
  }

  function waehlen(id, fokusListe = false) {
    gewaehlt = id && nachId.has(id) ? id : null;
    document.querySelectorAll('#liste button').forEach(b => b.setAttribute('aria-current', String(b.dataset.id === gewaehlt)));
    const b = gewaehlt && $(`#liste button[data-id="${CSS.escape(gewaehlt)}"]`);
    if (b) { b.scrollIntoView({ block: 'nearest' }); if (fokusListe) b.focus(); }
    felderFuellen(); wahlZeichnen();
  }

  // ---------- Regler ----------
  function reglerVorbereiten() {
    const w = asset.breite, h = asset.hoehe;
    const grenzen = { x: [-Math.round(w / 2), Math.round(w / 2)], y: [-Math.round(h / 2), Math.round(h / 2)] };
    for (const k of ['x', 'y']) for (const p of ['r', 'n']) { const i = $(`#${p}-${k}`); i.min = grenzen[k][0]; i.max = grenzen[k][1]; }
    for (const k of KEYS) {
      const r = $(`#r-${k}`), n = $(`#n-${k}`);
      r.addEventListener('input', () => { if (gewaehlt) aendern(gewaehlt, { [k]: Number(r.value) }, k + gewaehlt); });
      n.addEventListener('change', () => {
        if (!gewaehlt || n.value === '') return;
        const v = Math.min(Number(n.max), Math.max(Number(n.min), Number(n.value)));
        aendern(gewaehlt, { [k]: v }, k + gewaehlt);
      });
    }
    $('#n-ebene').addEventListener('change', e => gewaehlt && aendern(gewaehlt, { ebene: e.target.value === '' ? null : Math.round(Number(e.target.value)) }));
    $('#b-vorn').addEventListener('click', () => ebeneSchritt(1));
    $('#b-hinten').addEventListener('click', () => ebeneSchritt(-1));
    $('#c-sichtbar').addEventListener('change', e => gewaehlt && aendern(gewaehlt, { sichtbar: e.target.checked }));
    $('#b-reset').addEventListener('click', () => { if (!gewaehlt) return; merken(null); delete zustand[gewaehlt]; MA.setze(nachId.get(gewaehlt), null); sichern(); listeEintrag(gewaehlt); felderFuellen(); wahlZeichnen(); melden('Element zurückgesetzt'); });
    $('#b-eltern').addEventListener('click', () => { const e = nachId.get(gewaehlt); if (e && e.eltern) waehlen(e.eltern, true); });
  }
  function ebeneSchritt(d) {
    if (!gewaehlt) return;
    const w = werteVon(gewaehlt);
    let basis = w.ebene;
    if (basis === null) { const z = parseInt(win.getComputedStyle(nachId.get(gewaehlt).el).zIndex, 10); basis = Number.isFinite(z) ? z : 0; }
    aendern(gewaehlt, { ebene: basis + d });
  }
  function hatText(el) { return /\S/.test(el.textContent || ''); }
  function felderFuellen() {
    const e = gewaehlt && nachId.get(gewaehlt);
    $('#felder').hidden = !e; $('#kein').hidden = !!e;
    if (!e) return;
    const w = werteVon(gewaehlt);
    const r = e.el.getBoundingClientRect();
    $('#gewaehlt').innerHTML = `${e.name.replace(/</g, '&lt;')}<small>${e.id} · ${Math.round(r.width)} × ${Math.round(r.height)} px</small>`;
    for (const k of KEYS) {
      const rr = $(`#r-${k}`), n = $(`#n-${k}`);
      rr.value = w[k]; if (document.activeElement !== n) n.value = runden(w[k]);
      const p = (w[k] - rr.min) / (rr.max - rr.min) * 100;
      rr.style.setProperty('--p', p + '%');
    }
    const text = hatText(e.el);
    $('.feld[data-k="schrift"]').classList.toggle('aus', !text);
    $('#r-schrift').disabled = $('#n-schrift').disabled = !text;
    $('#n-ebene').value = w.ebene === null ? '' : w.ebene;
    $('#c-sichtbar').checked = w.sichtbar !== false;
    $('#b-eltern').disabled = !e.eltern;
  }

  // ---------- Vorschau: Größe, Auswahl, Ziehen ----------
  function rahmenGroesse() {
    if (!asset) return;
    const sc = $('#scroll');
    const pw = sc.clientWidth - 56, ph = sc.clientHeight - 56;
    skala = zoom100 ? 1 : Math.min(pw / asset.breite, ph / asset.hoehe, 1);
    if (!(skala > 0)) skala = 0.2;
    const r = $('#rahmen');
    r.style.width = asset.breite * skala + 'px'; r.style.height = asset.hoehe * skala + 'px';
    r.className = 'rahmen ' + GRUENDE[grund][0];
    $('#vorschau').style.transform = `scale(${skala})`;
    wahlZeichnen(); linienZeichnen();
  }

  function boxSetzen(div, el) {
    if (!el) { div.style.display = 'none'; return; }
    const r = el.getBoundingClientRect();
    Object.assign(div.style, { display: 'block', left: r.left * skala + 'px', top: r.top * skala + 'px', width: r.width * skala + 'px', height: r.height * skala + 'px' });
    return r;
  }
  function wahlZeichnen() {
    const e = gewaehlt && nachId.get(gewaehlt);
    const r = boxSetzen($('#wahl'), e && e.el);
    if (e) {
      const w = werteVon(gewaehlt);
      $('#wahl-tag').textContent = `${e.name}  ·  x ${runden(w.x, 0)}  y ${runden(w.y, 0)}`;
      $('#wahl').classList.toggle('unten', r.top * skala < 30);
    }
  }

  function zuEintrag(ziel) {
    for (let n = ziel; n && n !== doc.body; n = n.parentElement) { const e = nachEl.get(n); if (e) return e; }
    return null;
  }

  function vorschauEreignisse() {
    let zug = null;
    doc.addEventListener('pointerdown', ev => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      const e = zuEintrag(ev.target);
      if (!e) { waehlen(null); return; }
      waehlen(e.id);
      const w = werteVon(e.id);
      zug = { id: e.id, sx: ev.clientX, sy: ev.clientY, x0: w.x, y0: w.y, bewegt: false };
      doc.documentElement.setPointerCapture?.(ev.pointerId);
      $('#scroll').focus({ preventScroll: true });
    });
    doc.addEventListener('pointermove', ev => {
      if (zug) {
        // Ereignisse im iframe liegen in Asset Pixeln, die Skalierung der Vorschau spielt keine Rolle
        const dx = ev.clientX - zug.sx, dy = ev.clientY - zug.sy;
        if (!zug.bewegt && Math.hypot(dx, dy) < 3) return;
        zug.bewegt = true;
        aendern(zug.id, { x: Math.round(zug.x0 + dx), y: Math.round(zug.y0 + dy) }, 'zug' + zug.id);
        return;
      }
      const e = zuEintrag(ev.target);
      boxSetzen($('#schwebe'), e && e.id !== gewaehlt ? e.el : null);
    });
    const ende = () => { if (zug) { zug = null; letzteGruppe = null; } };
    doc.addEventListener('pointerup', ende);
    doc.addEventListener('pointercancel', ende);
    doc.addEventListener('pointerleave', () => boxSetzen($('#schwebe'), null));
    doc.addEventListener('keydown', tasten);
  }

  // ---------- Tastatur ----------
  function tasten(ev) {
    const mod = ev.metaKey || ev.ctrlKey;
    const ziel = ev.target;
    const inFeld = ziel && /^(INPUT|TEXTAREA|SELECT)$/.test(ziel.tagName) && ziel.type !== 'checkbox';
    if (mod && ev.key.toLowerCase() === 'z' && !inFeld) { ev.preventDefault(); ev.shiftKey ? wiederholen() : rueckgaengig(); return; }
    if (mod && ev.key.toLowerCase() === 'y' && !inFeld) { ev.preventDefault(); wiederholen(); return; }
    if (inFeld || mod) return;
    if (ev.key === 'Escape') {
      const e = nachId.get(gewaehlt);
      if (e && e.eltern) waehlen(e.eltern); else waehlen(null);
      return;
    }
    const pfeile = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (pfeile[ev.key] && gewaehlt && !(ziel && ziel.closest && ziel.closest('#liste'))) {
      ev.preventDefault();
      const s = ev.shiftKey ? 10 : 1, w = werteVon(gewaehlt);
      aendern(gewaehlt, { x: w.x + pfeile[ev.key][0] * s, y: w.y + pfeile[ev.key][1] * s }, 'pfeil' + gewaehlt);
    }
  }

  // ---------- Hilfslinien ----------
  function linienZeichnen() {
    const l = $('#linien');
    l.classList.toggle('an', linienAn);
    if (!asset) return;
    const s = skala, w = asset.breite, h = asset.hoehe, rand = Math.round(w * 0.06);
    let html = '<div class="m v"></div><div class="m h"></div>';
    html += `<div class="rand" style="left:${rand * s}px;top:${rand * s}px;right:${rand * s}px;bottom:${rand * s}px"><span>Rand 6 %</span></div>`;
    if (w === 1080 && h === 1920) {
      html += `<div class="zone" style="top:0;height:${250 * s}px"><span>Schutzzone 250 px</span></div>`;
      html += `<div class="zone" style="bottom:0;height:${250 * s}px"><span>Schutzzone 250 px</span></div>`;
    }
    l.innerHTML = html;
  }

  // ---------- Export ----------
  function jsonExport() {
    const d = exportDaten();
    herunterladen(dateiname() + '.json', new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }));
    melden(`JSON gespeichert: ${dateiname()}.json (${d.elemente.length} Elemente)`);
  }
  function jsonImport(datei) {
    datei.text().then(t => {
      const d = JSON.parse(t);
      if (d.format !== 'mmaah-anpassung') throw new Error('Keine Mmaah Anpassung');
      if (d.asset && d.asset !== asset.id && !confirm(`Die Datei gehört zu ${d.asset}. Trotzdem auf ${asset.id} anwenden?`)) return;
      const b = uebernehmen(d, true);
      sichern(); listeZeichnen(); felderFuellen(); wahlZeichnen();
      if (!b.fehlt.length) melden(`${b.angewendet.length} Elemente übernommen`);
    }).catch(err => melden('Import fehlgeschlagen: ' + err.message));
  }

  function html2imgLaden() {
    if (win.htmlToImage) return Promise.resolve(win.htmlToImage);
    return new Promise((ok, fehler) => {
      const s = doc.createElement('script');
      s.src = new URL(HTML2IMG, location.href).href;
      s.onload = () => ok(win.htmlToImage); s.onerror = () => fehler(new Error('html-to-image nicht geladen'));
      doc.head.appendChild(s);
    });
  }
  async function pngExport() {
    const knopf = $('#b-png');
    knopf.disabled = true; knopf.textContent = 'Wird gerechnet…';
    try {
      const h2i = await html2imgLaden();
      const art = doc.querySelector('.art');
      const dichte = 3;
      // Die Bibliothek läuft im iframe: so löst sie Schriften und Bilder relativ zur Asset Seite auf
      const url = await h2i.toPng(art, { pixelRatio: dichte, width: asset.breite, height: asset.hoehe, cacheBust: false });
      herunterladen(dateiname() + '_edit.png', url);
      melden(`PNG gespeichert: ${asset.breite * dichte} × ${asset.hoehe * dichte} px`);
    } catch (err) {
      console.error(err); melden('PNG fehlgeschlagen: ' + err.message);
    } finally { knopf.disabled = false; knopf.textContent = 'Als PNG speichern'; }
  }

  // ---------- Knöpfe ----------
  function knoepfeVerbinden() {
    $('#liste').addEventListener('click', ev => { const b = ev.target.closest('button[data-id]'); if (b) waehlen(b.dataset.id); });
    $('#liste').addEventListener('keydown', ev => {
      const b = ev.target.closest('button[data-id]'); if (!b) return;
      const alle = [...document.querySelectorAll('#liste button')]; const i = alle.indexOf(b);
      if (ev.key === 'ArrowDown' && alle[i + 1]) { ev.preventDefault(); alle[i + 1].focus(); waehlen(alle[i + 1].dataset.id); }
      if (ev.key === 'ArrowUp' && alle[i - 1]) { ev.preventDefault(); alle[i - 1].focus(); waehlen(alle[i - 1].dataset.id); }
    });
    $('#b-undo').addEventListener('click', rueckgaengig);
    $('#b-redo').addEventListener('click', wiederholen);
    $('#b-linien').addEventListener('click', e => { linienAn = !linienAn; e.currentTarget.setAttribute('aria-pressed', linienAn); linienZeichnen(); });
    $('#b-grund').addEventListener('click', e => { grund = (grund + 1) % GRUENDE.length; e.currentTarget.textContent = 'Grund: ' + GRUENDE[grund][1]; rahmenGroesse(); });
    $('#b-zoom').addEventListener('click', e => { zoom100 = !zoom100; e.currentTarget.setAttribute('aria-pressed', zoom100); rahmenGroesse(); });
    $('#b-json').addEventListener('click', jsonExport);
    $('#f-json').addEventListener('change', e => { if (e.target.files[0]) jsonImport(e.target.files[0]); e.target.value = ''; });
    $('#b-png').addEventListener('click', pngExport);
    $('#b-alles').addEventListener('click', () => { if (confirm('Alle Änderungen an diesem Plakat zurücksetzen?')) { alleZuruecksetzen(true); melden('Alles zurückgesetzt'); } });
    $('#scroll').tabIndex = 0;
    $('#scroll').setAttribute('aria-label', 'Vorschau. Pfeiltasten verschieben das gewählte Element.');
    document.addEventListener('keydown', tasten);
    verlaufKnoepfe();
  }
})();
