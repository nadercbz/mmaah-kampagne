/* Mmaah Blocksatz: jede Headline Zeile füllt exakt die volle Breite (wie die echten Mmaah Plakate).
   Ziel: alle Elemente mit [data-block] und die Standard Selektoren unten. Zeilen werden an <br> getrennt,
   Farben und Auszeichnungen bleiben erhalten. Neu berechnet bei Resize und nach dem Laden der Schrift. */
(() => {
  const SEL = '.plakat .zeile, .gf .zeile, .pk .z, [data-block]';
  const NICHT = '.unterzeile, .karte, [data-noblock]';
  function teilen(el) {
    if (el.dataset.geteilt) return;
    const zeilen = [[]];
    (function lauf(knoten, huelle) {
      [...knoten.childNodes].forEach(n => {
        if (n.nodeName === 'BR') { zeilen.push([]); return; }
        if (n.nodeType === 3) { if (n.textContent.trim() || zeilen[zeilen.length - 1].length) zeilen[zeilen.length - 1].push(huelle(document.createTextNode(n.textContent))); return; }
        if (n.nodeType === 1) lauf(n, x => { const c = n.cloneNode(false); c.appendChild(x); return huelle(c); });
      });
    })(el, x => x);
    el.innerHTML = '';
    zeilen.filter(z => z.length).forEach(z => { const s = document.createElement('span'); s.className = 'bz'; z.forEach(x => s.appendChild(x)); el.appendChild(s); });
    el.dataset.geteilt = '1';
  }
  function setzen() {
    document.querySelectorAll(SEL).forEach(el => {
      if (el.closest(NICHT)) return;
      teilen(el);
      const W = el.clientWidth; if (!W) return;
      el.querySelectorAll(':scope > .bz').forEach(s => {
        s.style.fontSize = '100px';
        const w = s.getBoundingClientRect().width;
        const ls = parseFloat(getComputedStyle(s).letterSpacing) || 0;
        if (w) s.style.fontSize = (100 * W / (w - Math.min(ls, 0))).toFixed(2) + 'px';
      });
      abstand(el, W);
    });
  }
  // Sorry Plakate (.plakat.neu): überall derselbe sichtbare Abstand zwischen Grundlinie und nächster Oberkante,
  // so groß, dass Komma (hängt nach unten) und Ö Punkte (stehen nach oben) nichts berühren.
  const GAP = .058; // Anteil der Zeilenbreite
  let masse;
  function abstand(el, W) {
    if (!el.closest('.plakat.neu')) return;
    const z = [...el.querySelectorAll(':scope > .bz')];
    if (z.length < 2) return;
    if (!masse) {
      const c = document.createElement('canvas').getContext('2d');
      c.font = '900 1000px ' + getComputedStyle(z[0]).fontFamily;
      const h = c.measureText('H'), k = c.measureText(','), o = c.measureText('\u00d6');
      masse = { A: h.fontBoundingBoxAscent / 1000, D: h.fontBoundingBoxDescent / 1000, cap: h.actualBoundingBoxAscent / 1000, komma: k.actualBoundingBoxDescent / 1000, oe: o.actualBoundingBoxAscent / 1000 };
      window.mmaahMasse = masse;
    }
    const L = .86, b = (L + masse.A - masse.D) / 2;
    for (let i = 1; i < z.length; i++) {
      const f0 = parseFloat(z[i - 1].style.fontSize), f1 = parseFloat(z[i].style.fontSize);
      z[i].style.marginTop = ((parseFloat(el.closest('.plakat').dataset.gap) || GAP) * W - (L - b) * f0 - (b - masse.cap) * f1).toFixed(2) + 'px';
    }
  }
  const st = document.createElement('style');
  st.textContent = '.bz{display:block;width:max-content;white-space:nowrap;line-height:.86}';
  document.head.appendChild(st);
  let t; const neu = () => { clearTimeout(t); t = setTimeout(setzen, 60); };
  addEventListener('resize', neu);
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(setzen);
  setzen();
  window.mmaahBlocksatz = setzen;
})();
