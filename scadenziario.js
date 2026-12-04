/* Scadenziario semplice: scadenza fissa, ripetizione, tipo di allarme e anticipo. */
(function () {
'use strict';
var KEY = 'scadenziario_v1', S = window.SCAD;
var ANT = [[0, 'Il giorno stesso'], [1, '1 giorno prima'], [2, '2 giorni prima'], [3, '3 giorni prima'], [7, '1 settimana prima'], [15, '15 giorni prima'], [30, '1 mese prima'], [60, '2 mesi prima'], [90, '3 mesi prima']];
var D = { items: [] }, ui = { mostraFatte: false };
function $(s) { return document.querySelector(s); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function uid() { return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
var tt; function toast(m) { var t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(function () { t.hidden = true; }, 2400); }
function load() { D = { items: S.dati() }; }
function save() { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { toast('Non riesco a salvare'); } }
function fmt(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
function trova(id) { return D.items.filter(function (x) { return x.id === id; })[0]; }
function etAnt(n) { var k = ANT.filter(function (z) { return z[0] === n; })[0]; return k ? k[1].replace(' prima', '') : n + ' giorni'; }
function alText(x) { var a = x.allarmi || {}, o = []; if (a.home) o.push('Home'); if (a.notifica) o.push('notifica'); if (a.calendario) o.push('calendario'); return o.length ? o.join(' + ') + ' · ' + S.antic(x).map(etAnt).join(', ') + ' prima' : 'nessun allarme'; }

function render() {
  var att = D.items.filter(function (x) { return !x.fatta; }).sort(function (a, b) { return (a.data || '9') < (b.data || '9') ? -1 : 1; }), fat = D.items.filter(function (x) { return x.fatta; });
  var h = '<div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap"><button class="btn" data-act="nuova">+ Nuova scadenza</button><button class="btn sec2" data-act="ics">Aggiungi al calendario</button></div>';
  if (!att.length) h += '<div class="box"><p class="muted">Nessuna scadenza. Premi «+ Nuova scadenza».</p></div>';
  else h += '<div class="list">' + att.map(function (x) {
    var g = S.giorni(x.data), cls = g == null ? '' : g < 0 ? 'st-scaduto' : g <= Math.max.apply(null, S.antic(x)) ? 'st-urgente' : g <= 30 ? 'st-prossimo' : 'st-ok';
    if (x.sospeso) cls = ''; return '<div class="row ' + cls + '"' + (x.sospeso ? ' style="opacity:.7"' : '') + '><span class="bar"></span><div style="flex:1;min-width:0;cursor:pointer" data-act="modifica" data-v="' + x.id + '"><b>' + esc(x.titolo || 'Scadenza') + '</b><div class="small" style="color:#9db7ff">' + fmt(x.data) + (g == null ? '' : ' · ' + S.txt(g)) + (S.rip(x.rip) ? ' · ' + S.ripTxt(x.rip) : '') + '</div><div class="muted small">' + (x.sospeso ? '<b style="color:#e8a317">Allarme sospeso (già fatto)</b> · ' : '') + esc(alText(x)) + (x.note ? ' · ' + esc(x.note) : '') + '</div></div><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" data-act="fatto" data-v="' + x.id + '">Fatto</button><button class="btn sm sec2" data-act="sospendi" data-v="' + x.id + '">' + (x.sospeso ? 'Riattiva allarme' : 'Sospendi allarme') + '</button><button class="btn sm" data-act="wa" data-v="' + x.id + '" style="background:#25a85a;border-color:#25a85a;color:#fff">WhatsApp' + (x.chi ? ' a ' + esc(x.chi) : '') + '</button></div></div>';
  }).join('') + '</div>';
  if (fat.length) h += '<p style="margin:16px 0 6px"><a href="#" data-act="fatte" style="color:#9db7ff">' + (ui.mostraFatte ? 'Nascondi' : 'Mostra') + ' le scadenze fatte (' + fat.length + ')</a></p>' + (ui.mostraFatte ? '<div class="list">' + fat.map(function (x) { return '<div class="row"><span class="bar"></span><div style="flex:1"><b style="text-decoration:line-through;opacity:.7">' + esc(x.titolo) + '</b><div class="muted small">' + fmt(x.data) + '</div></div><button class="btn sm sec2" data-act="riapri" data-v="' + x.id + '">Riapri</button><button class="btn dng sm" data-act="elimina" data-v="' + x.id + '">Elimina</button></div>'; }).join('') + '</div>' : '');
  $('#main').innerHTML = h;
}

function form(x) {
  var nuovo = !x, v = x || { titolo: '', data: '', rip: 'no', anticipo: 7, allarmi: { home: true, notifica: true, calendario: false }, note: '' }, a = v.allarmi || {};
  var cr = S.rip(v.rip), rv = !cr ? 'no' : (S.RIP[v.rip] && v.rip !== 'no' ? v.rip : (S.RIP[cr.n + cr.u] ? cr.n + cr.u : '__c')), av = S.antic(v);
  var m = $('#modal');
  m.innerHTML = '<div class="sheet"><h2>' + (nuovo ? 'Nuova scadenza' : 'Modifica scadenza') + '</h2><form id="frm" novalidate>' +
    '<label>Cosa scade<input name="titolo" value="' + esc(v.titolo) + '" placeholder="Es. Revisione furgone" autocomplete="off"></label>' +
    '<label>Data<input name="data" type="date" value="' + esc(v.data) + '"></label>' +
    '<label>Si ripete?<select name="rip">' + Object.keys(S.RIP).map(function (k) { return '<option value="' + k + '"' + (k === rv ? ' selected' : '') + '>' + S.RIP[k] + '</option>'; }).join('') + '<option value="__c"' + (rv === '__c' ? ' selected' : '') + '>Altro (scelgo io)…</option></select></label>' +
    '<div id="ripc" class="fgrid"' + (rv === '__c' ? '' : ' hidden') + '><label>Ogni quanti<input name="rn" type="number" min="1" max="99" value="' + (cr ? cr.n : 1) + '"></label><label>Unità<select name="ru">' + ['d', 'w', 'm', 'y'].map(function (u) { return '<option value="' + u + '"' + (cr && cr.u === u ? ' selected' : '') + '>' + S.UN[u][1] + '</option>'; }).join('') + '</select></label></div>' +
    '<div style="margin-bottom:11px"><div style="font-size:13px;color:var(--mut);margin-bottom:6px">Che allarme vuoi?</div>' +
    '<label class="ck" style="display:flex;gap:8px;align-items:center;color:var(--tx);margin:0 0 6px"><input type="checkbox" name="home" style="width:20px;height:20px;margin:0"' + (a.home ? ' checked' : '') + '> Avviso nella Home (rosso/arancione)</label>' +
    '<label class="ck" style="display:flex;gap:8px;align-items:center;color:var(--tx);margin:0 0 6px"><input type="checkbox" name="notifica" style="width:20px;height:20px;margin:0"' + (a.notifica ? ' checked' : '') + '> Notifica sul telefono/PC (quando apri l\'app)</label>' +
    '<label class="ck" style="display:flex;gap:8px;align-items:center;color:var(--tx);margin:0"><input type="checkbox" name="calendario" style="width:20px;height:20px;margin:0"' + (a.calendario ? ' checked' : '') + '> Allarme nel calendario del telefono (suona anche ad app chiusa)</label></div>' +
    '<div style="margin-bottom:11px"><div style="font-size:13px;color:var(--mut);margin-bottom:6px">Quanto prima ti avviso (puoi sceglierne più di uno)</div><div style="display:flex;flex-wrap:wrap;gap:6px 14px">' + ANT.map(function (k) { return '<label class="ck" style="display:flex;gap:6px;align-items:center;color:var(--tx);margin:0;width:auto"><input type="checkbox" name="ant" value="' + k[0] + '" style="width:20px;height:20px;margin:0"' + (av.indexOf(k[0]) >= 0 ? ' checked' : '') + '> ' + k[1] + '</label>'; }).join('') + '</div></div>' +
    '<div class="fgrid"><label>A chi scrivere (nome)<input name="chi" value="' + esc(v.chi || '') + '" placeholder="Es. Mario" autocomplete="off"></label><label>Telefono WhatsApp<input name="tel" type="tel" inputmode="tel" value="' + esc(v.tel || '') + '" placeholder="Es. 333 1234567" autocomplete="off"></label></div>' +
    '<label>Note<input name="note" value="' + esc(v.note || '') + '" autocomplete="off"></label>' +
    '<div class="foot">' + (nuovo ? '' : '<button type="button" class="btn dng" data-act="elimina" data-v="' + v.id + '" style="margin-right:auto">Elimina</button>') + '<button type="button" class="btn sec2" data-act="chiudi">Annulla</button><button type="button" class="btn" data-act="salva" data-v="' + (nuovo ? '' : v.id) + '">Salva</button></div></form></div>';
  m.hidden = false; if (nuovo) $('#frm').elements.titolo.focus();
}
function csv(f) { return f; }
function ics() {
  var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Crocioni//Scadenziario//IT', 'CALSCALE:GREGORIAN'], n = 0, st = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  function e(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
  D.items.forEach(function (x) {
    if (x.fatta || x.sospeso || !x.allarmi || !x.allarmi.calendario || !x.data) return; n++;
    var a = x.data.replace(/-/g, ''), d = S.parse(x.data); d.setDate(d.getDate() + 1); var b = S.iso(d).replace(/-/g, ''), rp = S.rip(x.rip), rr = rp ? 'FREQ=' + { d: 'DAILY', w: 'WEEKLY', m: 'MONTHLY', y: 'YEARLY' }[rp.u] + (rp.n > 1 ? ';INTERVAL=' + rp.n : '') : '';
    L.push('BEGIN:VEVENT', 'UID:' + x.id + '@scadenziario-crocioni', 'DTSTAMP:' + st, 'DTSTART;VALUE=DATE:' + a, 'DTEND;VALUE=DATE:' + b, 'SUMMARY:' + e(x.titolo));
    if (rr) L.push('RRULE:' + rr); if (x.note) L.push('DESCRIPTION:' + e(x.note));
    S.antic(x).forEach(function (n) { L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + e((x.titolo || 'Scadenza') + (n ? ' tra ' + n + ' giorni' : ' oggi')), n ? 'TRIGGER:-P' + n + 'D' : 'TRIGGER:PT8H', 'END:VALARM'); });
    L.push('END:VEVENT');
  });
  if (!n) { toast('Nessuna scadenza con «allarme nel calendario» spuntato'); return; }
  L.push('END:VCALENDAR'); var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([L.join('\r\n')], { type: 'text/calendar' })); a.download = 'scadenziario-crocioni.ics'; document.body.appendChild(a); a.click(); a.remove(); toast('File calendario scaricato: aprilo per aggiungere ' + n + ' scadenze');
}
var A = {
  nuova: function () { form(null); },
  modifica: function (d) { form(trova(d.v)); },
  chiudi: function () { $('#modal').hidden = true; },
  salva: function (d) {
    var f = $('#frm').elements, t = f.titolo.value.trim(), dt = f.data.value;
    if (!t) { toast('Scrivi cosa scade'); return; } if (!dt) { toast('Scegli la data'); return; }
    var x = d.v ? trova(d.v) : { id: uid(), fatta: false }; if (!d.v) D.items.push(x);
    var ants = Array.prototype.filter.call($('#frm').querySelectorAll('input[name=ant]'), function (c) { return c.checked; }).map(function (c) { return +c.value; }).sort(function (p, q) { return q - p; }); if (!ants.length) ants = [0];
    x.titolo = t; x.data = dt; x.rip = f.rip.value === '__c' ? (Math.max(1, +f.rn.value || 1) + f.ru.value) : f.rip.value; x.anticipi = ants; x.anticipo = ants[0]; x.note = f.note.value.trim(); x.chi = f.chi.value.trim(); x.tel = f.tel.value.trim(); x.allarmi = { home: f.home.checked, notifica: f.notifica.checked, calendario: f.calendario.checked };
    save(); A.chiudi(); render(); toast('Salvata');
  },
  fatto: function (d) { var x = trova(d.v); if (!x) return; if (S.rip(x.rip)) { var g = x.data; do { g = S.avanza(g, x.rip); } while (S.giorni(g) < 0 && g !== x.data); x.ult = x.data; x.data = g; x.sospeso = false; toast('Fatto. Prossima scadenza: ' + fmt(g)); } else { x.fatta = true; toast('Fatto'); } save(); render(); },
  sospendi: function (d) { var x = trova(d.v); x.sospeso = !x.sospeso; save(); render(); toast(x.sospeso ? 'Allarme sospeso' + (S.rip(x.rip) ? ' fino a quando premi «Fatto» o «Riattiva»' : '') : 'Allarme riattivato'); },
  riapri: function (d) { var x = trova(d.v); x.fatta = false; save(); render(); },
  elimina: function (d) { var x = trova(d.v); window.confermaPass('Eliminare la scadenza «' + ((x && x.titolo) || 'senza nome') + '»?', function () { D.items = D.items.filter(function (y) { return y.id !== d.v; }); save(); A.chiudi(); render(); toast('Eliminata'); }); },
  wa: function (d) {
    var x = trova(d.v); if (!x) return;
    var n = String(x.tel || '').replace(/[^\d+]/g, ''); if (n.indexOf('+') === 0) n = n.slice(1); else if (n.indexOf('00') === 0) n = n.slice(2); else if (/^3\d{8,9}$/.test(n)) n = '39' + n;
    if (n.length < 9) { form(x); toast('Scrivi prima il telefono di ' + (x.chi || 'chi devi avvisare')); return; }
    var h = new Date().getHours(), sal = h < 13 ? 'Buongiorno' : h < 18 ? 'Buon pomeriggio' : 'Buonasera', g = S.giorni(x.data);
    var tx = sal + (x.chi ? ' ' + x.chi : '') + ', ti ricordo la scadenza «' + (x.titolo || 'scadenza') + '»: ' + fmt(x.data) + (g == null ? '' : ' (' + S.txt(g) + ')') + '.' + (x.note ? ' ' + x.note : '') + ' Grazie, Edilizia Crocioni.';
    var url = 'https://wa.me/' + n + '?text=' + encodeURIComponent(tx); var w = window.open(url, '_blank'); if (!w) location.href = url;
  },
  fatte: function () { ui.mostraFatte = !ui.mostraFatte; render(); },
  ics: ics
};
document.addEventListener('change', function (e) { if (e.target.name === 'rip') { var c = document.getElementById('ripc'); if (c) c.hidden = e.target.value !== '__c'; } });
document.addEventListener('click', function (e) { var t = e.target.closest('[data-act]'); if (!t || !A[t.dataset.act]) return; e.preventDefault(); A[t.dataset.act](t.dataset); });
window.addEventListener('storage', function (e) { if (e.key === KEY) { load(); render(); } });
load(); render();
var hv = /#s=(.+)$/.exec(location.hash || ''); if (hv && trova(hv[1])) form(trova(hv[1]));
if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(function () { });
})();
