/* Verbindet die Sorry Plakate in v1 mit dem Plakat Editor (site/edit/).
   Jedes Plakat in #serie bekommt eine feste Nummer p01, p02, ... in Seitenreihenfolge.
   ?plakat=p03  zeigt nur dieses Plakat, 840 px breit, für den Editor im iframe.
   Ohne Parameter werden die Anpassungen angewendet: erst die veröffentlichten aus anpassungen.json,
   darüber die eigenen aus diesem Browser (localStorage mmaah-edit:pNN). */
(function () {
  'use strict';
  const MA = window.MmaahAnpassen;
  const plakate = [...document.querySelectorAll('#serie .plakat.neu')];
  // Version B (enger Zeilenabstand) hat feste Nummern b01 bis b05 im HTML und zählt nicht mit
  plakate.filter(p => !p.dataset.pid).forEach((p, i) => { p.dataset.pid = 'p' + String(i + 1).padStart(2, '0'); });
  const nur = new URLSearchParams(location.search).get('plakat');

  function fertig() {
    return (document.fonts ? document.fonts.ready : Promise.resolve())
      .then(() => new Promise(r => setTimeout(r, 120)))
      .then(() => { if (window.mmaahBlocksatz) window.mmaahBlocksatz(); });
  }

  if (nur) {
    const p = plakate.find(x => x.dataset.pid === nur);
    if (!p) return;
    const st = document.createElement('style');
    st.textContent = 'html,body{margin:0;padding:0;background:transparent!important;overflow:hidden}' +
      '.art{width:840px!important;height:1188px!important;max-width:none!important;margin:0!important;box-shadow:none!important;border-radius:0!important}';
    document.head.appendChild(st);
    document.body.innerHTML = '';
    p.classList.add('art');
    document.body.appendChild(p);
    fertig().then(() => { document.body.dataset.fertig = '1'; });
    return;
  }

  // Seite: Anpassungen anwenden
  let veroeffentlicht = {};
  function anwenden(neu) {
    if (neu) {
      // alte Werte lösen, Ausgangszustand vergessen, Blocksatz neu rechnen
      plakate.forEach(p => MA.elemente(p).forEach(e => MA.setze(e, null)));
      plakate.forEach(p => p.querySelectorAll('*').forEach(n => { delete n._mmBasis; }));
      if (window.mmaahBlocksatz) window.mmaahBlocksatz();
    }
    plakate.forEach(p => {
      const id = p.dataset.pid;
      let daten = veroeffentlicht[id] || null;
      try { const lokal = localStorage.getItem('mmaah-edit:' + id); if (lokal) daten = JSON.parse(lokal); } catch (e) { /* privat */ }
      MA.elemente(p).forEach(e => MA.setze(e, null));
      if (daten && daten.elemente && daten.elemente.length) MA.anwenden(p, daten);
    });
  }
  fetch('../edit/anpassungen.json', { cache: 'no-store' })
    .then(r => r.ok ? r.json() : {}).catch(() => ({}))
    .then(d => { veroeffentlicht = d || {}; return fertig(); })
    .then(() => anwenden(false));
  // Blocksatz rechnet bei Größenänderung neu, danach Anpassungen erneut setzen
  let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => anwenden(true), 220); });
  addEventListener('storage', ev => { if (ev.key && ev.key.startsWith('mmaah-edit:')) anwenden(false); });
})();
