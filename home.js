(function () {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function leggi(id) { try { return JSON.parse(localStorage.getItem('piattaforma_alert_' + id)) || { items: [] }; } catch (e) { return { items: [] }; } }
  var alerts = [];
  var mods = window.MODULI.map(function (m) {
    var a = leggi(m.id), items = (a.items || []).map(function (i) { i.m = m; return i; });
    alerts = alerts.concat(items);
    return '<a class="mod' + (m.presto ? ' soon' : '') + '"' + (m.url ? ' href="' + esc(m.url) + '"' : '') + '>' +
      (items.length ? '<span class="badge">' + items.length + '</span>' : '') +
      '<svg viewBox="0 0 24 24" aria-hidden="true">' + m.icon + '</svg><div><b>' + esc(m.nome) + '</b><small>' + (m.presto ? 'In arrivo' : esc(m.desc)) + '</small></div></a>';
  }).join('');
  alerts.sort(function (a, b) { return (a.d || '9') < (b.d || '9') ? -1 : 1; });
  var al = alerts.length ? alerts.map(function (i) {
    return '<a class="alert ' + esc(i.s) + '" href="' + esc(i.m.url) + '"><div class="am"><div class="at">' + esc(i.t) + '</div><div class="as">' + esc(i.m.nome) + '</div></div><span class="pill ' + (i.s === 'scaduto' ? 'red' : 'org') + '">' + esc(i.g) + '</span></a>';
  }).join('') : '<div class="empty"><h3>Nessuna scadenza in arrivo</h3>Qui compaiono gli avvisi di tutti i moduli.</div>';
  document.getElementById('main').innerHTML =
    '<div class="hero"><img src="logo.png" alt="Edilizia Crocioni"><div><h1>Buongiorno</h1><div class="muted">Edilizia Crocioni snc</div></div></div>' +
    '<div class="sec"><h2>Da controllare' + (alerts.length ? ' (' + alerts.length + ')' : '') + '</h2>' + al + '</div>' +
    '<div class="sec"><h2>Programmi</h2><div class="mods">' + mods + '</div></div>';
  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(function () { });
})();
