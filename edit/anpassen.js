/* Mmaah Asset Anpassungen
   Gemeinsamer Kern für den Editor (site/edit/) und tools/anpassen_rendern.py.
   Findet die bearbeitbaren Elemente einer Asset Seite und wendet Werte an.
   Erst aufrufen, wenn die Seite fertig ist (body[data-fertig]), weil der Blocksatz die Zeilen erst beim Laden baut.

   API (global window.MmaahAnpassen):
     elemente(doc)                 Liste [{id, name, el, tiefe, eltern}] in DOM Reihenfolge
     setze(eintrag, werte)         Werte auf ein Element anwenden (fehlende Werte = Standard)
     anwenden(doc, json)           komplette Anpassung anwenden, gibt Bericht {angewendet, fehlt}
     STANDARD                      Standardwerte
*/
(function (glob) {
  'use strict';

  const STANDARD = Object.freeze({ x: 0, y: 0, skala: 1, dreh: 0, schrift: 1, deck: 1, ebene: null, sichtbar: true });

  // Behälter, deren Kinder einzeln wählbar sind (Headline Zeilen, Stapel Zeilen, Cups)
  const BEHAELTER = '.zeile,.prod,.ps,.brief,.k-raster,.k-zelle,.unter';
  const NIE = new Set(['SCRIPT', 'STYLE', 'BR', 'svg', 'SVG', 'TEMPLATE']);

  const TYPEN = [
    ['zeile', 'Headline'], ['bz', 'Zeile'], ['prod', 'Produkt'], ['ps', 'Preis Stempel'], ['f', 'Essen'], ['unter', 'Unterzeile'], ['brief', 'Brief'], ['kreuz', 'Kreuz'], ['k-raster', 'Raster'], ['k-zelle', 'Feld'], ['k-alt', 'Klassiker'], ['k-neu', 'Mmaah'], ['k-frage', 'Frage'],
    ['head', 'Headline'], ['angebot', 'Angebot'], ['bz', 'Zeile'], ['z', 'Zeile'], ['reihe', 'Zeile'],
    ['band', 'Band'], ['siegel', 'Siegel'], ['welle', 'Siegel'], ['cups', 'Cups'], ['stapel', 'Stapel'],
    ['spalte', 'Spalte'], ['panel', 'Panel'], ['foto', 'Foto'], ['logo', 'Logo'], ['food', 'Food'],
    ['sticker', 'Sticker'], ['klein', 'Pflichtzeile'], ['pflicht', 'Pflichtzeile'], ['info', 'Info'],
    ['datum', 'Datum'], ['ki', 'KI Hinweis'], ['label', 'Label'], ['tag', 'Tag']
  ];

  function sichtbar(el) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const cs = el.ownerDocument.defaultView.getComputedStyle(el);
    return cs.display !== 'none';
  }

  function textKurz(el) {
    const t = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    return t.length > 26 ? t.slice(0, 25).trim() + '…' : t;
  }

  function datei(src) {
    const s = (src || '').split('/').pop().split('?')[0];
    return s.replace(/\.(png|webp|jpe?g|svg|gif)$/i, '');
  }

  function kurzname(el) {
    const kl = [...el.classList];
    let typ = null;
    for (const [k, n] of TYPEN) if (kl.includes(k)) { typ = n; break; }
    const img = el.tagName === 'IMG' ? el : (el.children.length === 1 && el.firstElementChild.tagName === 'IMG' ? el.firstElementChild : null);
    if (!typ) typ = img ? 'Bild' : (el.querySelector('svg') && !textKurz(el) ? 'Form' : 'Text');
    let detail = img && !textKurz(el) ? datei(img.getAttribute('src')) : textKurz(el);
    if (!detail && el.tagName !== 'IMG') {
      const bg = el.ownerDocument.defaultView.getComputedStyle(el).backgroundColor;
      detail = bg && bg !== 'rgba(0, 0, 0, 0)' ? 'Fläche' : '';
    }
    return detail ? `${typ}: ${detail}` : typ;
  }

  function kinder(el) {
    return [...el.children].filter(k => !NIE.has(k.tagName) && sichtbar(k));
  }

  function elemente(doc) {
    const art = doc.nodeType === 9 ? doc.querySelector('.art') : doc;
    if (!art) return [];
    const liste = [];
    const nr = i => String(i + 1).padStart(2, '0');
    const sammeln = (eltern, praefix, tiefe, elternId) => {
      kinder(eltern).forEach((el, i) => {
        const id = praefix + nr(i);
        liste.push({ id, name: kurzname(el), el, tiefe, eltern: elternId });
        if (el.matches(BEHAELTER)) {
          // reine Hüllen mit nur einem Kind überspringen (z. B. .welle > .in)
          let innen = el;
          while (kinder(innen).length === 1 && kinder(kinder(innen)[0]).length > 1) innen = kinder(innen)[0];
          if (kinder(innen).length > 1) sammeln(innen, id + '.', tiefe + 1, id);
        }
      });
    };
    sammeln(art, 'e', 0, null);
    liste.forEach(e => basis(e.el));  // Ausgangszustand vor jeder Änderung festhalten
    return liste;
  }

  // Ausgangszustand eines Elements merken, damit Zurücksetzen exakt zurückführt
  function basis(el) {
    if (el._mmBasis) return el._mmBasis;
    const win = el.ownerDocument.defaultView;
    const cs = win.getComputedStyle(el);
    const schrift = [el, ...el.querySelectorAll('*')]
      .filter((n, i) => i === 0 || n.style.fontSize)
      .map(n => ({ n, inline: n.style.fontSize, px: parseFloat(win.getComputedStyle(n).fontSize) }));
    el._mmBasis = {
      translate: el.style.translate, scale: el.style.scale, rotate: el.style.rotate,
      opacity: el.style.opacity, deck: parseFloat(cs.opacity), zIndex: el.style.zIndex, position: el.style.position,
      statisch: cs.position === 'static', visibility: el.style.visibility, schrift
    };
    return el._mmBasis;
  }

  // Editor Koordinaten beziehen sich auf ein 840 px breites Plakat
  const BASIS = 840;
  function plakatBreite(el) { const p = el.closest('.plakat'); return (p && p.clientWidth) || BASIS; }

  function zahl(v, std) { const n = Number(v); return Number.isFinite(n) ? n : std; }

  function setze(eintrag, werte) {
    const el = eintrag.el || eintrag;
    const b = basis(el);
    const w = Object.assign({}, STANDARD, werte || {});
    const x = zahl(w.x, 0), y = zahl(w.y, 0), s = zahl(w.skala, 1), d = zahl(w.dreh, 0), f = zahl(w.schrift, 1), o = zahl(w.deck, 1);
    el.style.translate = (x || y) ? `${(x / BASIS * 100).toFixed(3)}cqi ${(y / BASIS * 100).toFixed(3)}cqi` : b.translate;
    el.style.scale = s !== 1 ? String(s) : b.scale;
    el.style.rotate = d ? `${d}deg` : b.rotate;
    el.style.opacity = o !== 1 ? String(Math.max(0, Math.min(1, b.deck * o))) : b.opacity;
    if (w.ebene === null || w.ebene === '' || w.ebene === undefined) {
      el.style.zIndex = b.zIndex; el.style.position = b.position;
    } else {
      el.style.zIndex = String(Math.round(zahl(w.ebene, 0)));
      if (b.statisch) el.style.position = 'relative';
    }
    el.style.visibility = w.sichtbar === false ? 'hidden' : b.visibility;
    b.schrift.forEach(({ n, inline, px }) => {
      n.style.fontSize = f !== 1 ? (px / plakatBreite(el) * 100 * f).toFixed(3) + 'cqi' : inline;
    });
  }

  function norm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(); }

  function anwenden(doc, json) {
    const daten = typeof json === 'string' ? JSON.parse(json) : json;
    const liste = elemente(doc);
    const nachId = new Map(liste.map(e => [e.id, e]));
    const benutzt = new Set();
    const bericht = { angewendet: [], umgeleitet: [], fehlt: [], werte: {} };
    (daten.elemente || []).forEach(z => {
      let e = nachId.get(z.id);
      if (e && z.name && norm(e.name) !== norm(z.name)) {
        const ersatz = liste.find(k => !benutzt.has(k.id) && norm(k.name) === norm(z.name));
        if (ersatz) { bericht.umgeleitet.push(`${z.id} -> ${ersatz.id}`); e = ersatz; }
      }
      if (!e && z.name) e = liste.find(k => !benutzt.has(k.id) && norm(k.name) === norm(z.name));
      if (!e) { bericht.fehlt.push(`${z.id} ${z.name || ''}`.trim()); return; }
      benutzt.add(e.id);
      setze(e, z.werte);
      bericht.angewendet.push(e.id);
      bericht.werte[e.id] = Object.assign({}, STANDARD, z.werte || {});
    });
    return bericht;
  }

  glob.MmaahAnpassen = { STANDARD, BASIS, elemente, setze, anwenden, kurzname };
})(typeof window !== 'undefined' ? window : globalThis);
