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
    });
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
