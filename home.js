function saluto() { var h = new Date().getHours(); return h >= 5 && h < 13 ? 'Buongiorno' : h >= 13 && h < 18 ? 'Buon pomeriggio' : 'Buonasera'; }
(function () {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function leggi(id) { try { return JSON.parse(localStorage.getItem('piattaforma_alert_' + id)) || { items: [] }; } catch (e) { return { items: [] }; } }
  var alerts = [];
  var utenteSync = (localStorage.getItem('sync_user') || '').toLowerCase();
  function archAlerts() {
    var A; try { A = JSON.parse(localStorage.getItem('archivio_ditta_v1')) || {}; } catch (e) { A = {}; }
    var av = A.settings && +A.settings.avviso > 0 ? +A.settings.avviso : 60, it = [];
    (Array.isArray(A.docs) ? A.docs : []).forEach(function (d) {
      var g = window.SCAD.giorni(d.scadenza); if (g == null || g > av) return;
      it.push({ t: d.manuale ? d.titolo : (d.tipo || d.titolo || 'Documento') + (d.intestatario ? ' – ' + d.intestatario : ''), s: g < 0 ? 'scaduto' : 'urgente', g: window.SCAD.txt(g), d: d.scadenza, u: 'scadenze.html' });
    });
    return { items: it };
  }
  var mods = window.MODULI.filter(function (m) { return !(m.id === 'pos' && localStorage.getItem('sync_nopos') === '1') && m.id !== 'whatsapp'; }).map(function (m) {
    var a = m.id === 'scadenziario' ? { items: window.SCAD.alerts() } : m.id === 'archivio' ? archAlerts() : leggi(m.id), items = (a.items || []).map(function (i) { i.m = m; return i; });
    alerts = alerts.concat(items);
    if (m.sotto) return '';
    if (m.id === 'scadenziario') items = items.concat(window.MODULI.filter(function (z) { return z.sotto === 'scadenziario'; }).reduce(function (t, z) { return t.concat(leggi(z.id).items || []); }, []));
    return '<a class="mod' + (m.cls ? ' ' + m.cls : '') + (m.presto ? ' soon' : '') + '"' + (m.col ? ' style="--mc:' + m.col + '"' : '') + (m.url ? ' href="' + esc(m.url) + '"' + (m.blank ? ' target="_blank" rel="noopener"' : '') : '') + '>' +
      (items.length ? '<span class="badge">' + items.length + '</span>' : '') +
      '<svg viewBox="0 0 24 24" aria-hidden="true">' + m.icon + '</svg><div><b>' + esc(m.nome) + '</b><small>' + (m.presto ? 'In arrivo' : esc(m.desc)) + '</small></div></a>';
  }).join('');
  alerts.sort(function (a, b) { return (a.d || '9') < (b.d || '9') ? -1 : 1; });
  function tutte() {
    var S = window.SCAD, o = [], P, A;
    try { A = JSON.parse(localStorage.getItem('archivio_ditta_v1')) || {}; } catch (e) { A = {}; } try { P = JSON.parse(localStorage.getItem('personale_v1')) || {}; } catch (e) { P = {}; }
    function add(t, fonte, data, url, sosp) { var g = S.giorni(data); if (g == null) return; o.push({ t: t, f: fonte, d: data, g: g, u: url, sosp: sosp }); }
    S.dati().forEach(function (x) { if (!x.fatta) add(x.titolo || 'Scadenza', 'Scadenziario', x.data, 'scadenziario.html#s=' + x.id, x.sospeso); });
    (Array.isArray(A.docs) ? A.docs : []).forEach(function (d) { add((d.manuale ? d.titolo : (d.tipo || d.titolo || 'Documento')) + (d.intestatario ? ' – ' + d.intestatario : ''), 'Archivio Ditta', d.scadenza, 'scadenze.html'); });
    [['autonomi', 'Autonomo'], ['ditte', 'Ditta esterna']].forEach(function (k) { (Array.isArray(P[k[0]]) ? P[k[0]] : []).forEach(function (so) { (Array.isArray(so.docs) ? so.docs : []).forEach(function (d) { add((so.nome || '?') + ' – ' + (d.tipo || 'Documento'), k[1], d.scadenza, 'personale.html?v=' + (k[0] === 'autonomi' ? 'aut' : 'dit')); }); }); });
    o.sort(function (a, b) { return a.g - b.g; });
    if (!o.length) return '';
    return '<div class="sec"><h2>Tutte le scadenze (' + o.length + ')</h2>' + o.map(function (i) { var c = i.sosp ? 'org' : i.g < 0 ? 'red' : i.g <= 30 ? 'org' : 'grn'; return '<a class="alert ' + (i.g < 0 ? 'scaduto' : i.g <= 30 ? 'urgente' : '') + '" href="' + esc(i.u) + '"><div class="am"><div class="at">' + esc(i.t) + '</div><div class="as">' + esc(i.f) + ' · ' + i.d.split('-').reverse().join('/') + (i.sosp ? ' · allarme sospeso' : '') + '</div></div><span class="pill ' + c + '">' + esc(S.txt(i.g)) + '</span></a>'; }).join('') + '</div>';
  }
  var altri = alerts.filter(function (i) { return i.m.id !== 'attestati'; });
  var al2 = altri.length ? altri.map(function (i) { return '<a class="alert ' + esc(i.s) + '" href="' + esc(i.u || i.m.url) + '"><div class="am"><div class="at">' + esc(i.t) + '</div><div class="as">' + esc(i.m.nome) + '</div></div><span class="pill ' + (i.s === 'scaduto' ? 'red' : 'org') + '">' + esc(i.g) + '</span></a>'; }).join('') : '';
  document.getElementById('main').innerHTML =
    '<div class="hero"><img src="logo_bianco.png" alt="Edilizia Crocioni"><div><h1>' + saluto() + '</h1><div class="muted">Edilizia Crocioni snc</div></div>' + (true ? '<a class="wa-mini" href="https://web.whatsapp.com/" target="_blank" rel="noopener" title="Apri WhatsApp Web" aria-label="Apri WhatsApp Web"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.2-4A8 8 0 1 1 8.200 18.800z"/><path d="M9 9.500c0 3 2.500 5.500 5.500 5.500l1-1.500-2-1-.8.800c-1-.4-1.800-1.200-2.200-2.200l.8-.8-1-2z"/></svg>WhatsApp</a>' : '') + '</div><div id="syncbox"></div>' +
    (al2 ? '<div class="sec"><h2>Altri avvisi</h2>' + al2 + '</div>' : '') +
    tutte() +
    '<div class="sec"><h2>Programmi</h2><div class="mods">' + mods + '</div></div>';
  if (window.HubSync) window.HubSync.mostra();
  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(function () { });
})();

/* notifica di sistema all'apertura (una volta al giorno) */
(function () {
  try {
    if (!('Notification' in window)) return;
    var urg = []; ['archivio', 'esterni'].forEach(function (id) { try { urg = urg.concat((JSON.parse(localStorage.getItem('piattaforma_alert_' + id)) || { items: [] }).items); } catch (e) { } }); try { urg = urg.concat(window.SCAD.alerts().filter(function (i) { return i.n; })); } catch (e) { }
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

/* tornando alla Home (da un'altra pagina o scheda) rilegge gli avvisi aggiornati */
(function () {
  var nascosta = 0;
  window.addEventListener('pageshow', function (e) { if (e.persisted) location.reload(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { nascosta = Date.now(); return; }
    var a = document.activeElement; if (nascosta && Date.now() - nascosta > 3000 && !(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) location.reload();
  });
})();
