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
  var arc = leggi('archivio'), cn = arc.cn || { scaduto: 0, urgente: 0, valido: 0, senza: 0 }, pr = arc.pross || [];
  var am = window.MODULI.filter(function (m) { return m.id === 'archivio'; })[0] || { url: 'archivio.html' };
  var tile = function (n, l, c) { return '<a class="stile ' + c + '" href="scadenze.html"><b>' + n + '</b><span>' + l + '</span></a>'; };
  var righe = pr.length ? pr.map(function (i) {
    return '<a class="alert ' + esc(i.s) + '" href="scadenze.html"><div class="am"><div class="at">' + esc(i.t) + '</div><div class="as">Scade il ' + esc((i.d || '').split('-').reverse().join('/')) + '</div></div><span class="pill ' + (i.s === 'scaduto' ? 'red' : i.s === 'urgente' ? 'org' : 'ok') + '">' + esc(i.g) + '</span></a>';
  }).join('') : '<div class="empty"><h3>Nessuna scadenza inserita</h3>Carica i documenti nell\'Archivio ditta e compaiono qui.</div>';
  var altri = alerts.filter(function (i) { return i.m.id !== 'archivio'; });
  var al2 = altri.length ? altri.map(function (i) { return '<a class="alert ' + esc(i.s) + '" href="' + esc(i.m.url) + '"><div class="am"><div class="at">' + esc(i.t) + '</div><div class="as">' + esc(i.m.nome) + '</div></div><span class="pill ' + (i.s === 'scaduto' ? 'red' : 'org') + '">' + esc(i.g) + '</span></a>'; }).join('') : '';
  document.getElementById('main').innerHTML =
    '<div class="hero"><img src="logo.png" alt="Edilizia Crocioni"><div><h1>Buongiorno</h1><div class="muted">Edilizia Crocioni snc</div></div></div>' +
    '<div class="sec"><h2>Scadenze documenti</h2><div class="stiles">' + tile(cn.scaduto, 'Scaduti', 'red') + tile(cn.urgente, 'In scadenza', 'org') + tile(cn.valido, 'Validi', 'ok') + '</div>' + righe +
    '<a class="btn sm sec2" href="scadenze.html" style="margin-top:4px">Vedi tutte le scadenze</a></div>' +
    (al2 ? '<div class="sec"><h2>Altri avvisi</h2>' + al2 + '</div>' : '') +
    '<div class="sec"><h2>Programmi</h2><div class="mods">' + mods + '</div></div>';
  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(function () { });
})();

/* notifica di sistema all'apertura (una volta al giorno) */
(function () {
  try {
    if (!('Notification' in window)) return;
    var urg = []; ['archivio'].forEach(function (id) { try { urg = urg.concat((JSON.parse(localStorage.getItem('piattaforma_alert_' + id)) || { items: [] }).items); } catch (e) { } });
    var box = document.querySelector('.sec');
    if (Notification.permission === 'default' && urg.length && box) {
      var b = document.createElement('button'); b.className = 'btn sm sec2'; b.textContent = 'Attiva le notifiche sul dispositivo'; b.style.margin = '0 0 12px';
      b.onclick = function () { Notification.requestPermission().then(function () { location.reload(); }); }; box.insertBefore(b, box.children[1] || null);
    }
    var oggi = new Date().toISOString().slice(0, 10);
    if (Notification.permission === 'granted' && urg.length && localStorage.getItem('piattaforma_notif_day') !== oggi) {
      localStorage.setItem('piattaforma_notif_day', oggi);
      var sc = urg.filter(function (i) { return i.s === 'scaduto'; }).length;
      new Notification('Crocioni: ' + urg.length + ' scadenze da controllare', { body: (sc ? sc + ' già scadute. ' : '') + urg.slice(0, 3).map(function (i) { return i.t; }).join(' · '), icon: 'icon-192.png' });
    }
  } catch (e) { }
})();
