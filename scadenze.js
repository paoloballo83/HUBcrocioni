/* Scadenze – elenco di tutte le scadenze dell'Archivio Ditta, con invio per e-mail e calendario. */
(function () {
'use strict';
var AK = 'archivio_ditta_v1', EK = 'piattaforma_email';
var FILTRI = [['avviso', 'Da controllare'], ['scaduti', 'Scaduti'], ['30', 'Entro 30 giorni'], ['90', 'Entro 90 giorni'], ['tutte', 'Tutte']];
var ui = { f: 'avviso' };

function $(s) { return document.querySelector(s); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function pad(n) { return (n < 10 ? '0' : '') + n; }
function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function parse(s) { if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null; var p = s.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]); return isNaN(d) ? null : d; }
function today() { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function fmt(s) { var d = parse(s); return d ? pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() : '-'; }
function days(s) { var d = parse(s); return d ? Math.round((d - today()) / 86400000) : null; }
var toastT;
function toast(m) { var t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 2600); }
function giorniTxt(g) { if (g < 0) return 'scaduto da ' + (-g) + (g === -1 ? ' giorno' : ' giorni'); if (g === 0) return 'scade oggi'; return 'tra ' + g + (g === 1 ? ' giorno' : ' giorni'); }

function dati() {
  try { var a = JSON.parse(localStorage.getItem(AK)) || {}; return { docs: Array.isArray(a.docs) ? a.docs : [], avviso: a.settings && +a.settings.avviso > 0 ? +a.settings.avviso : 60 }; }
  catch (e) { return { docs: [], avviso: 60 }; }
}
function lista() {
  var A = dati();
  var l = A.docs.filter(function (d) { return parse(d.scadenza); }).map(function (d) {
    var g = days(d.scadenza);
    return { d: d, g: g, st: g < 0 ? 'scaduto' : g <= A.avviso ? 'urgente' : 'valido', t: (d.tipo || d.titolo || 'Documento') + (d.intestatario ? ' - ' + d.intestatario : '') };
  }).sort(function (a, b) { return a.g - b.g; });
  var f = ui.f;
  l = l.filter(function (x) {
    if (f === 'avviso') return x.g <= A.avviso;
    if (f === 'scaduti') return x.g < 0;
    if (f === '30') return x.g <= 30;
    if (f === '90') return x.g <= 90;
    return true;
  });
  return { items: l, avviso: A.avviso, senza: A.docs.filter(function (d) { return !parse(d.scadenza); }).length, tot: A.docs.length };
}
function testo(L) {
  var o = new Date(), h = 'Scadenze Edilizia Crocioni al ' + fmt(iso(o)) + '\n';
  var sc = L.items.filter(function (x) { return x.st === 'scaduto'; }), ur = L.items.filter(function (x) { return x.st !== 'scaduto'; });
  var riga = function (x) { return '- ' + x.t + ': ' + fmt(x.d.scadenza) + ' (' + giorniTxt(x.g) + ')'; };
  if (sc.length) h += '\nSCADUTI\n' + sc.map(riga).join('\n') + '\n';
  if (ur.length) h += '\nIN SCADENZA\n' + ur.map(riga).join('\n') + '\n';
  if (!L.items.length) h += '\nNessuna scadenza in questo elenco.\n';
  return h;
}
function render() {
  var L = lista(), em = ''; try { em = localStorage.getItem(EK) || ''; } catch (e) { }
  var h = '<div class="dhead" style="align-items:center"><h1 style="flex:1">Scadenze</h1></div>';
  h += '<div class="chips">' + FILTRI.map(function (f) { return '<button class="chip' + (ui.f === f[0] ? ' on' : '') + '" data-act="f" data-v="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>';
  if (!L.tot) h += '<div class="empty"><h3>Nessun documento in archivio</h3><p>Carica gli attestati nell\'Archivio Ditta: le scadenze compaiono qui.</p><a class="btn" href="archivio.html">Vai all\'Archivio</a></div>';
  else if (!L.items.length) h += '<div class="empty"><h3>Nessuna scadenza in questo elenco</h3><p>Prova un altro filtro in alto.</p></div>';
  else h += '<div class="list">' + L.items.map(function (x) {
    var cls = { scaduto: 'st-scaduto', urgente: 'st-urgente', valido: 'st-ok' }[x.st];
    return '<a class="row ' + cls + '" href="archivio.html" style="color:inherit"><div class="bar"></div><div class="rmain"><div class="rt">' + esc(x.t) + '</div><div class="rs">' + esc([x.d.numero ? 'N. ' + x.d.numero : '', x.d.ente].filter(Boolean).join(' - ') || esc(x.d.categoria || '')) + '</div></div><div class="rd"><b>' + fmt(x.d.scadenza) + '</b><span>' + giorniTxt(x.g) + '</span></div></a>';
  }).join('') + '</div>';
  if (L.senza) h += '<p class="muted small" style="margin-top:10px">' + L.senza + (L.senza === 1 ? ' documento senza scadenza non compare' : ' documenti senza scadenza non compaiono') + ' in questo elenco.</p>';
  h += '<div class="box" style="margin-top:16px"><h3>Invia l\'elenco per e-mail</h3><p class="muted small">Prepara un messaggio con le scadenze che vedi qui sopra. Scrivi l\'indirizzo a cui mandarlo, anche il tuo.</p>' +
    '<label>Indirizzo e-mail<input id="em" type="email" inputmode="email" autocomplete="email" placeholder="nome@esempio.it" value="' + esc(em) + '"></label>' +
    '<div class="bar-actions"><button class="btn sm" data-act="gmail">Apri in Gmail</button><button class="btn sm sec2" data-act="posta">Apri nella posta</button><button class="btn sm sec2" data-act="copia">Copia il testo</button></div>' +
    '<p class="hint" style="margin-top:0">L\'e-mail parte quando premi Invia nella tua posta. Per averla in automatico serve la sincronizzazione online: la facciamo dopo.</p></div>';
  h += '<div class="box"><h3>Promemoria nel calendario</h3><p class="muted small">Scarica un file che aggiunge le scadenze al calendario del telefono o del PC, con avviso ' + L.avviso + ' giorni prima, 7 giorni prima e il giorno stesso alle 8 del mattino. Sarà il calendario del telefono a mandarti la notifica.</p><button class="btn sm sec2" data-act="ics">Scarica per il calendario</button></div>';
  $('#main').innerHTML = h;
}
function email() { var e = $('#em') ? $('#em').value.trim() : ''; try { localStorage.setItem(EK, e); } catch (x) { } return e; }
function oggetto() { return 'Scadenze Edilizia Crocioni al ' + fmt(iso(new Date())); }
function corto(t) { return t.length > 1700 ? t.slice(0, 1650) + '\n...\n(elenco completo nell\'app)' : t; }
function icsEsc(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
function ics() {
  var A = dati(), l = A.docs.filter(function (d) { return parse(d.scadenza); });
  if (!l.length) { toast('Nessuna scadenza da esportare'); return; }
  var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Edilizia Crocioni//Scadenze//IT', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Scadenze Edilizia Crocioni'];
  var stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  l.forEach(function (d) {
    var a = d.scadenza.replace(/-/g, ''), b = iso(new Date(parse(d.scadenza).getTime() + 90000000)).replace(/-/g, ''), t = d.titolo || d.tipo || 'Documento';
    L.push('BEGIN:VEVENT', 'UID:' + (d.id || a) + '@archivio-ditta', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + a, 'DTEND;VALUE=DATE:' + b, 'SUMMARY:' + icsEsc('Scade: ' + t),
      'DESCRIPTION:' + icsEsc([d.tipo, d.numero ? 'N. ' + d.numero : '', d.ente].filter(Boolean).join(' - ')),
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc('Scadenza tra ' + A.avviso + ' giorni: ' + t), 'TRIGGER:-P' + A.avviso + 'D', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc('Scadenza tra 7 giorni: ' + t), 'TRIGGER:-P7D', 'END:VALARM',
      (function(){var m='';try{m=localStorage.getItem('piattaforma_email')||''}catch(e){}return m?['BEGIN:VALARM','ACTION:EMAIL','SUMMARY:'+icsEsc('Scadenza tra '+A.avviso+' giorni: '+t),'DESCRIPTION:'+icsEsc('Promemoria scadenza'),'ATTENDEE:mailto:'+m,'TRIGGER:-P'+A.avviso+'','END:VALARM'].join('\r\n'):'BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Scadenza\r\nTRIGGER:-P1D\r\nEND:VALARM'})(),
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc('Scade oggi: ' + t), 'TRIGGER:PT8H', 'END:VALARM', 'END:VEVENT');
  });
  L.push('END:VCALENDAR');
  var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([L.join('\r\n')], { type: 'text/calendar' })); a.download = 'scadenze-crocioni.ics';
  document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500); toast(l.length + ' scadenze nel calendario');
}
var ACT = {
  f: function (d) { ui.f = d.v; render(); },
  gmail: function () { var e = email(), t = corto(testo(lista())); window.open('https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(e) + '&su=' + encodeURIComponent(oggetto()) + '&body=' + encodeURIComponent(t), '_blank'); },
  posta: function () { var e = email(), t = corto(testo(lista())); location.href = 'mailto:' + encodeURIComponent(e).replace(/%40/g, '@') + '?subject=' + encodeURIComponent(oggetto()) + '&body=' + encodeURIComponent(t); },
  copia: function () {
    var t = testo(lista());
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { toast('Testo copiato'); }, function () { toast('Copia non riuscita'); }); else toast('Copia non riuscita');
  },
  ics: ics
};
document.addEventListener('click', function (ev) {
  var t = ev.target.closest('[data-act]'); if (!t) return;
  var a = ACT[t.getAttribute('data-act')]; if (!a) return; ev.preventDefault(); a({ v: t.getAttribute('data-v') });
});
document.addEventListener('change', function (ev) { if (ev.target.id === 'em') email(); });
render();
if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(function () { });
})();
